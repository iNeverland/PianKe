package com.pianke.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import androidx.compose.ui.zIndex
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun AnnualSummary(vm: PianKe) {
    val library = vm.library
    val shelf by produceState<YearbookShelf?>(null, library) {
        value = withContext(Dispatchers.Default) { library.yearbookShelf() }
    }
    var selected by rememberSaveable { mutableIntStateOf(0) }
    var all by rememberSaveable { mutableStateOf(false) }
    var source by remember { mutableStateOf(Rect.Zero) }
    val shelfScroll = rememberLazyListState()
    val data = shelf
    val book = data?.books?.firstOrNull { it.year == selected }
    Box(Modifier.fillMaxSize().systemBarsPadding(), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 560.dp).fillMaxSize().padding(horizontal = pageMargin)) {
            when {
                data == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = HomeAccent)
                }
                book != null -> key(book.year) {
                    BookReader(library, book, data.books.indexOf(book), source) { selected = 0 }
                }
                all -> {
                    BackHandler { all = false }
                    BookTopBar("全部观影日记", { all = false })
                    JournalList(library, data.entries, true)
                }
                else -> {
                    BookTopBar("年度总结", { vm.back() })
                    BookShelf(library, data, shelfScroll, { all = true }) { year, origin ->
                        source = origin
                        selected = year
                    }
                }
            }
        }
    }
}

@Composable
private fun BookTopBar(title: String, back: () -> Unit, reader: Boolean = false) {
    Row(Modifier.fillMaxWidth().height(62.dp), verticalAlignment = Alignment.CenterVertically) {
        BookButton(UiIcon.ChevronLeft, "返回", back)
        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = ink)
            if (reader) Label("01 JAN  —  31 DEC", 10, muted)
        }
        if (reader) BookButton(UiIcon.BookOpen, "合上手账", back) else Spacer(Modifier.size(48.dp))
    }
}

@Composable
private fun BookButton(icon: UiIcon, description: String, action: () -> Unit) {
    Box(Modifier.size(48.dp).clickable(role = Role.Button, onClick = action), contentAlignment = Alignment.Center) {
        Box(Modifier.size(40.dp).background(soft, CircleShape), contentAlignment = Alignment.Center) {
            Icon(icon, description, Modifier.size(20.dp), ink)
        }
    }
}

@Composable
private fun BookShelf(
    db: Library, shelf: YearbookShelf, scroll: LazyListState,
    seeAll: () -> Unit, open: (Int, Rect) -> Unit
) {
    LazyColumn(state = scroll, contentPadding = PaddingValues(bottom = 28.dp)) {
        item(key = "summary", contentType = "summary") {
            Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Label("一起看过的影视", 13, muted)
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(shelf.watched.toString(), color = ink, fontSize = 48.sp, fontWeight = FontWeight.Bold)
                        Label("部", 16, bold = true, modifier = Modifier.padding(start = 6.dp, bottom = 9.dp))
                    }
                    Label("${shelf.days} 个观影日  ·  ${shelf.entries.size} 篇日记", 12, muted, lines = 2)
                }
                Box(Modifier.width(128.dp).height(110.dp), contentAlignment = Alignment.Center) {
                    for (i in shelf.featured.indices.reversed()) {
                        val offset = when (i) { 1 -> -23; 2 -> 23; else -> 0 }
                        Art(shelf.featured[i].poster, Modifier.offset(x = offset.dp)
                            .rotate(offset * .55f).size(68.dp, 100.dp)
                            .shadow(6.dp, RoundedCornerShape(7.dp)).background(Color.White)
                            .padding(3.dp).clip(RoundedCornerShape(5.dp)))
                    }
                }
            }
            Spacer(Modifier.fillMaxWidth().height(1.dp).background(line))
            Spacer(Modifier.height(20.dp))
            Heading("年度手账") { Label("共 ${shelf.books.size} 本", 12, muted) }
        }
        if (shelf.books.isEmpty()) item(key = "empty", contentType = "empty") {
            Label("添加影片或写下日记后，这里就有你的第一本手账。", 14, muted,
                modifier = Modifier.padding(vertical = 32.dp), lines = 3)
        }
        items((shelf.books.size + 1) / 2, key = { shelf.books[it * 2].year }, contentType = { "covers" }) { row ->
            Row(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                repeat(2) { column ->
                    val i = row * 2 + column
                    val year = shelf.books.getOrNull(i)
                    if (year == null) Spacer(Modifier.weight(1f)) else {
                        var bounds by remember(year.year) { mutableStateOf(Rect.Zero) }
                        Column(Modifier.weight(1f).clickable(role = Role.Button) { open(year.year, bounds) },
                            horizontalAlignment = Alignment.CenterHorizontally) {
                            NoteCover(i, Modifier.fillMaxWidth().aspectRatio(1f).onGloballyPositioned {
                                bounds = Rect(it.positionInRoot(), androidx.compose.ui.geometry.Size(
                                    it.size.width.toFloat(), it.size.height.toFloat()))
                            })
                            Label("${year.year} 年", 18, bold = true, modifier = Modifier.padding(top = 6.dp))
                            Label("${year.watched} 部影视  ·  ${year.entries.size} 篇日记", 12, muted)
                        }
                    }
                }
            }
        }
        if (shelf.entries.isNotEmpty()) {
            item(key = "recent", contentType = "heading") {
                Box(Modifier.padding(top = 20.dp, bottom = 10.dp)) {
                    Heading("最近的日记") {
                        Row(Modifier.background(soft, CircleShape).clickable(role = Role.Button, onClick = seeAll)
                            .padding(horizontal = 12.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                            Label("查看全部", 12)
                            Icon(UiIcon.ChevronRight, null, Modifier.size(15.dp), ink)
                        }
                    }
                }
            }
            entries(db, shelf.entries.take(3), true)
        }
    }
}

@Composable
internal fun NoteCover(style: Int, modifier: Modifier) {
    val blue = style % 2 == 1
    val filter = remember(style) {
        if (style < 2) null else ColorFilter.colorMatrix(ColorMatrix().apply {
            // Cycle the cover hue without tinting the white page edges or metal badges.
            val angle = (style / 2) * 2.4
            val c = kotlin.math.cos(angle).toFloat()
            val s = kotlin.math.sin(angle).toFloat() / 1.73205f
            val k = (1 - c) / 3
            for (r in 0..2) for (col in 0..2) this[r, col] = k + when ((col - r + 3) % 3) {
                0 -> c
                1 -> -s
                else -> s
            }
        })
    }
    Image(painterResource(if (blue) R.drawable.annual_notebook_blue else R.drawable.annual_notebook),
        null, modifier, colorFilter = filter)
}

@Composable
private fun BookReader(db: Library, year: Yearbook, style: Int, source: Rect, onClose: () -> Unit) {
    var opened by rememberSaveable { mutableStateOf(false) }
    var page by rememberSaveable { mutableIntStateOf(0) }
    val motion = remember { BookMotion(opened) }
    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var closing by remember { mutableStateOf(false) }
    fun close() {
        if (closing) return
        closing = true
        scope.launch {
            list.scrollToItem(0)
            motion.close()
            onClose()
        }
    }
    BackHandler { close() }
    LaunchedEffect(closing) {
        if (!closing && !opened) {
            motion.open()
            opened = true
        }
    }
    BookTopBar("${year.year} 年度总结", ::close, reader = true)
    JournalList(db, year.entries, false, list, motion) {
        YearbookPages(year, style, source, page, motion, enabled = opened && !closing) { page = it }
    }
}

@Composable
private fun JournalList(
    db: Library, entries: List<Entry>, all: Boolean, scroll: LazyListState = rememberLazyListState(),
    motion: BookMotion? = null, book: (@Composable () -> Unit)? = null
) {
    var ascending by rememberSaveable { mutableStateOf(false) }
    val sorted = remember(entries, ascending) { if (ascending) entries.asReversed() else entries }
    LazyColumn(state = scroll, contentPadding = PaddingValues(bottom = 32.dp),
        userScrollEnabled = motion == null || motion.ready) {
        if (book != null) item(key = "book", contentType = "book") {
            // Keep the travelling cover above diary cards when opening a lower shelf.
            Column(Modifier.zIndex(1f)) { book() }
        }
        item(key = "order", contentType = "heading") {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Label(if (all) "所有年份" else "观影日记", 20, bold = true)
                Label("${entries.size} 篇", 12, muted, modifier = Modifier.padding(start = 7.dp).weight(1f))
                if (entries.size > 1) Row(Modifier.background(soft, CircleShape)
                    .clickable(role = Role.Button) { ascending = !ascending }
                    .padding(horizontal = 11.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
                    Label(if (ascending) "最早优先" else "最新优先", 12)
                    Spacer(Modifier.width(5.dp))
                    Icon(UiIcon.ArrowUpDown, null, Modifier.size(14.dp), ink)
                }
            }
        }
        if (entries.isEmpty()) item(key = "empty", contentType = "empty") {
            Label("这一年还没有写下观影日记。", 14, muted, modifier = Modifier.padding(vertical = 16.dp))
        }
        entries(db, sorted, all)
    }
}

private fun LazyListScope.entries(db: Library, list: List<Entry>, fullDate: Boolean) {
    items(list, key = { "entry-${it.manual}-${it.id}" }, contentType = { "journal" }) { e ->
        var expanded by rememberSaveable(e.id) { mutableStateOf(false) }
        val film = db.film(e.movie)
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(cardShape).background(soft)
            .clickable(role = Role.Button, onClickLabel = if (expanded) "收起日记" else "展开日记") { expanded = !expanded }
            .padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Art(film?.poster.orEmpty(), Modifier.size(42.dp, 60.dp).clip(RoundedCornerShape(6.dp)).background(paper))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Label(film?.title ?: "未关联影片", 15, bold = true, modifier = Modifier.weight(1f))
                    Label((if (fullDate || expanded) e.day else e.day.drop(5)).replace('-', '.'), 11, muted)
                }
                Spacer(Modifier.height(5.dp))
                Text(e.text.ifBlank { if (e.stars > 0) "评分 ${e.stars} 分" else "观影记录" },
                    color = if (expanded) ink else muted, fontSize = 13.sp, lineHeight = 20.sp,
                    maxLines = if (expanded) Int.MAX_VALUE else 1, overflow = TextOverflow.Ellipsis)
                if (expanded) {
                    Label(listOfNotNull(e.time.take(5).ifBlank { null }, if (e.stars > 0) "${e.stars} 分" else null)
                        .joinToString("  ·  "), 12, muted, modifier = Modifier.padding(top = 6.dp))
                }
            }
            Icon(if (expanded) UiIcon.ChevronDown else UiIcon.ChevronRight,
                null, Modifier.padding(start = 6.dp).size(15.dp), muted)
        }
    }
}

