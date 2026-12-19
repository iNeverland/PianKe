package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*
import kotlinx.coroutines.launch

import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.graphics.Brush
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.semantics.*

val mainPad = PaddingValues(start = 20.dp, end = 20.dp, top = 0.dp, bottom = 110.dp)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Home(vm: PianKe) {
    if (vm.session == null) {
        HomeContent(vm)
    } else {
        PullToRefreshBox(isRefreshing = vm.refreshing, onRefresh = { vm.refresh() },
            modifier = Modifier.fillMaxSize().statusBarsPadding()) { HomeContent(vm) }
    }
}

@Composable
private fun HomeContent(vm: PianKe) {
    val db = vm.library
    var type by rememberSaveable { mutableIntStateOf(0) }
    var status by rememberSaveable { mutableIntStateOf(0) }
    var score by rememberSaveable { mutableIntStateOf(0) }
    var sort by rememberSaveable { mutableIntStateOf(0) }
    var filter by rememberSaveable { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    val recent = remember(db) { db.recent() }
    val films = remember(db, type, status, score, sort) {
        val result = db.films.filter {
            (type == 0 || it.type == types[type-1]) && (status == 0 || it.status == states[status-1]) &&
                (score == 0 || it.rating >= score + 6)
        }
        when (sort) {
            1 -> {
                val order = db.activity().map { it.movie }.distinct().withIndex().associate { it.value to it.index }
                result.sortedBy { order[it.id] ?: Int.MAX_VALUE }
            }
            2 -> result.sortedByDescending { it.rating }
            3 -> result.sortedByDescending { it.release }
            4 -> result.sortedWith(compareBy(java.text.Collator.getInstance(java.util.Locale.CHINA)) { it.title })
            else -> result
        }
    }
    LazyColumn(Modifier.fillMaxSize().systemBarsPadding(), contentPadding = mainPad) {
        item {
            Bar("我的影院", false) { Tool(UiIcon.Search,"搜索影视") { vm.show("搜索影视") } }
            Spacer(Modifier.height(8.dp))
            if (recent.isNotEmpty()) Hero(vm, recent)
            Spacer(Modifier.height(9.dp))
            if (db.films.isNotEmpty()) Heading("全部影视", films.size.toString()) {
                val active = filter || type + status + score > 0
                IconButton({ filter = !filter },colors = IconButtonDefaults.iconButtonColors(
                    containerColor = if (active) peach else Color.Transparent, contentColor = if (active) accent else ink
                )) { Icon(UiIcon.SlidersHorizontal,"筛选",Modifier.size(20.dp)) }
                Box {
                    IconButton({ menu = true },colors = IconButtonDefaults.iconButtonColors(
                        containerColor = if (menu) peach else Color.Transparent, contentColor = if (menu) accent else ink
                    )) { Icon(UiIcon.ArrowUpDown,"排序",Modifier.size(20.dp)) }
                    DropdownMenu(menu,{ menu = false },modifier = Modifier.width(156.dp).menuSurface(),
                        shape = RoundedCornerShape(20.dp),containerColor = Color.Transparent,shadowElevation = 8.dp) {
                        listOf("最近添加","最近观看","公众评分","上映年份","片名排序").forEachIndexed { i,t ->
                            DropdownMenuItem(text = { Label(t,14,if (sort == i) accent else ink,sort == i) },
                                modifier = Modifier.padding(horizontal = 5.dp).height(43.dp).clip(round)
                                    .background(if (sort == i) Color(0xFFAAAAAE).copy(alpha = .22f) else Color.Transparent),
                                contentPadding = PaddingValues(horizontal = 12.dp),
                                trailingIcon = { if (i == sort) Icon(UiIcon.Check,null,Modifier.size(17.dp),accent) },
                                onClick = { sort = i; menu = false })
                        }
                    }
                }
            }
            AnimatedVisibility(filter) {
                Column {
                    Choices(listOf("全部") + types,type,"类型") { type = it }
                    Choices(listOf("全部") + states,status,"状态") { status = it }
                    Choices(listOf("不限","7 分以上","8 分以上","9 分以上"),score,"评分") { score = it }
                }
            }
            Spacer(Modifier.height(7.dp))
            if (db.films.isEmpty()) {
                Column(Modifier.fillMaxWidth().padding(top = 64.dp), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Icon(UiIcon.Film,null,Modifier.size(40.dp),Orange)
                    Label("影院里还没有影视",18,bold = true)
                    Label("把想看和看过的作品收藏在这里",14,muted)
                    Action("添加第一部影视", icon = UiIcon.Plus) { vm.show("添加") }
                    if (vm.session == null) {
                        TextButton({ vm.show("登录") }) { Text("登录片刻账号") }
                        if (Edition.hasExamples && !vm.sample) Edition.LibraryButton(vm)
                    }
                }
            } else if (films.isEmpty()) Empty("没有符合筛选条件的影视")
        }
        grid(vm, films)
    }
}

@Composable
fun Choices(labels: List<String>, value: Int, title: String = "", change: (Int) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        if (title.isNotEmpty()) Label(title,12,muted,modifier = Modifier.width(35.dp))
        labels.forEachIndexed { i,t ->
            val selected = i == value
            val bg by animateColorAsState(if (selected) MaterialTheme.colorScheme.primaryContainer else if (title.isBlank()) soft else Color.Transparent)
            Label(t, 13, if (selected) MaterialTheme.colorScheme.primary else muted, selected,
                Modifier.clip(small).background(bg).clickable(onClick = { change(i) }).padding(if (title.isBlank()) 12.dp else 7.dp,8.dp))
        }
    }
}
@Composable
fun Hero(vm: PianKe, films: List<Film>) {
    val pager = rememberPagerState { films.size }
    Box(Modifier.fillMaxWidth().aspectRatio(1.78f).clip(round)) {
        HorizontalPager(pager, Modifier.fillMaxSize(), key = { films[it].id }) { i ->
            val f = films[i]
            Box(Modifier.fillMaxSize().background(Color.DarkGray).clickable(onClick = { vm.show("详情",f.id) })) {
                val image = if (Edition.hasExamples && f.id == "sample0" && f.custom.isBlank()) "s:1" else f.backdrop
                Art(image, Modifier.fillMaxSize())
                Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(Color(0x80091717),Color.Transparent)))
                    .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(.10f), Color(0xD9061311)))))
                Row(Modifier.padding(16.dp,14.dp),verticalAlignment = Alignment.CenterVertically) {
                    Icon(UiIcon.History, null, Modifier.size(15.dp),Color.White)
                    Label("  最近观看",12,Color.White,true)
                }
                Column(Modifier.align(Alignment.BottomStart).padding(start = 16.dp,end = 16.dp,bottom = 30.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Label(f.title,25,Color.White,true,modifier = Modifier.padding(end = 6.dp))
                            Label(if (f.total > 0) "已看 ${f.ep} ${f.unit}   /   共 ${f.total} ${f.unit}" else f.status,12,Color.White,true)
                        }
                        if (f.status != "已看完") FilledTonalButton({ vm.step(f) },Modifier.height(34.dp),
                            border = BorderStroke(1.dp,Color.White.copy(.32f)),
                            colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color.White.copy(.25f)),
                            contentPadding = PaddingValues(13.dp,4.dp)) {
                            Label(stepTitle(f),13,Color.White,true)
                        }
                    }
                    Spacer(Modifier.height(9.dp))
                    Progress(f, Color.White.copy(.25f),3.dp)
                }
            }
        }
        val scope = rememberCoroutineScope()
        Row(Modifier.align(Alignment.BottomCenter)) {
            repeat(films.size) { i ->
                val active = i == pager.currentPage
                val width by androidx.compose.animation.core.animateDpAsState(if (active) 16.dp else 5.dp)
                Box(Modifier.size(22.dp,30.dp).semantics { contentDescription = "最近观看第 ${i+1} 部"; selected = active }
                    .clickable { scope.launch { pager.animateScrollToPage(i) } },contentAlignment = Alignment.Center) {
                    Box(Modifier.height(5.dp).width(width).clip(CircleShape).background(Color.White.copy(if (active) 1f else .5f)))
                }
            }
        }
    }
}

fun stepTitle(f: Film) = when {
    f.type == "综艺" && f.segments.isNotEmpty() -> "更新进度"
    f.ep + 1 >= f.total -> "标记看完"
    else -> "＋ 下一${f.unit}"
}
@Composable
fun Progress(f: Film, track: Color = line, thickness: Dp = 5.dp) {
    val ratio by animateFloatAsState(if (f.status == "已看完") 1f else f.fraction)
    Box(Modifier.fillMaxWidth().height(thickness).clip(CircleShape).background(track)) {
        Box(Modifier.fillMaxWidth(ratio).fillMaxHeight().clip(CircleShape).background(Orange))
    }
}
fun LazyListScope.grid(vm: PianKe, films: List<Film>, postersOnly: Boolean = false) {
    items(films.chunked(3)) { trio ->
        Row(Modifier.fillMaxWidth().padding(bottom = 18.dp),horizontalArrangement = Arrangement.spacedBy(11.dp)) {
            trio.forEach { f ->
                Column(Modifier.weight(1f).clip(RoundedCornerShape(if (vm.rounded) 10.dp else 0.dp))
                    .clickable(onClick = { vm.show("详情", f.id) })) {
                    Box(Modifier.fillMaxWidth().aspectRatio(.67f).clip(RoundedCornerShape(if (vm.rounded) 10.dp else 0.dp))) {
                        Art(f.poster, Modifier.fillMaxSize())
                        if (!postersOnly && f.rating > 0) Row(Modifier.align(Alignment.BottomEnd).padding(4.dp).clip(RoundedCornerShape(5.dp))
                            .background(Color.Black.copy(.68f)).padding(5.dp,2.dp),verticalAlignment = Alignment.CenterVertically) {
                            Icon(UiIcon.Star,null,Modifier.size(13.dp),Color(0xFFFFBE40))
                            Label(" ${f.rating}",11,Color.White,true)
                        }
                    }
                    Label(f.title,14,bold = true,modifier = Modifier.padding(top = 6.dp,bottom = 2.dp))
                    if (!postersOnly) Row(verticalAlignment = Alignment.CenterVertically) {
                        val dot = when (f.status) { "在看" -> Orange; "已看完" -> Color(0xFF39B784); else -> Color(0xFF80ABCE) }
                        Box(Modifier.size(6.dp).clip(CircleShape).background(dot))
                        Label(" ${f.status} · ${f.type}",12,subtle)
                    }
                }
            }
            repeat(3-trio.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}
@Composable
fun Rating(f: Film) {
    if (f.rating > 0) Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(UiIcon.Star,null,Modifier.size(13.dp),accent)
        Label(" ${f.rating}",13,accent,true)
    }
}

@Composable
fun Watching(vm: PianKe) {
    val tab = vm.watchTab
    val watching = tab == 0
    val films = vm.library.films.filter { it.status == states[1-tab] }.sortedByDescending { it.pin }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp)) {
        Bar(if (watching) "追剧中" else "想看清单",false) { Tool(UiIcon.Search,"搜索") { vm.show("搜索影视") } }
        Segments(listOf("在看","想看"),tab) { vm.watchTab = it }
        key(tab) {
            LazyColumn(contentPadding = PaddingValues(bottom = 110.dp)) {
                if (films.isEmpty()) item { Empty("清单暂时为空") }
                itemsIndexed(films, key = { _, f -> f.id }) { index, f ->
                    Column(Modifier.animateItem()) {
                        if (index > 0) HorizontalDivider(color = line)
                        Row(Modifier.fillMaxWidth().clickable { vm.show("详情",f.id) }.padding(vertical = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(15.dp)) {
                            Art(f.poster,Modifier.size(85.dp,128.dp).clip(RoundedCornerShape(8.dp)))
                            Column(Modifier.weight(1f).heightIn(min = 128.dp).padding(bottom = if (watching) 0.dp else 5.dp),verticalArrangement = Arrangement.SpaceBetween) {
                                Row(Modifier.heightIn(min = 39.dp),verticalAlignment = Alignment.CenterVertically) {
                                    Label(f.title,17,bold = true,modifier = Modifier.weight(1f))
                                    if (watching) Rating(f)
                                    else Tool(if (f.pin) UiIcon.PinOff else UiIcon.Pin,if (f.pin) "取消置顶" else "置顶") {
                                        vm.commit(vm.library.save(f.copy(pin = !f.pin)))
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Label(listOf(f.type,f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "),13,muted)
                                    Spacer(Modifier.width(12.dp))
                                    if (!watching) Rating(f)
                                    else if (f.total > 0) Label("已看 ${f.progress}",13,muted)
                                }
                                if (watching && f.total > 0) Progress(f)
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    if (watching && f.total > 0) TextButton({ vm.sheet("进度",f.id) },contentPadding = PaddingValues(0.dp)) {
                                        Label("更新进度",12,muted)
                                    } else if (f.pin) Label("已置顶",12,accent)
                                    Spacer(Modifier.weight(1f))
                                    FilledTonalButton({
                                        if (watching) vm.step(f) else vm.commit(vm.library.save(f.copy(status = "在看")))
                                    },Modifier.height(34.dp),shape = RoundedCornerShape(9.dp), contentPadding = PaddingValues(12.dp,4.dp)) {
                                        Label(if (watching) stepTitle(f) else "开始观看",13,accent,true)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun Search(vm: PianKe, title: String) {
    var q by rememberSaveable { mutableStateOf("") }
    val db = vm.library
    val filmSearch = title == "搜索影视"
    val query = q.trim()
    val hits = db.films.filter { listOf(it.title,it.original,it.director,it.release,it.actors,it.tags).any { s -> s.contains(query,true) } }
    val ids = hits.map { it.id }.toSet()
    val entries = db.logs.filter { e -> e.text.contains(query,true) || e.movie in ids }
    val history = vm.searchHistory
    Column(Modifier.systemBarsPadding().padding(horizontal = 20.dp)) {
        Bar(title)
        SearchField(if (filmSearch) "片名、年份、标签" else "搜索片名或日记内容",q,{
            if (filmSearch && query.isNotEmpty()) {
                history.remove(query)
                history.add(0,query)
                if (history.size > 5) history.removeAt(5)
            }
        }) { q = it }
        LazyColumn(Modifier.padding(top = 12.dp)) {
            if (query.isBlank() && filmSearch) {
                val examples = if (Edition.hasExamples && history.isEmpty() && vm.sample) listOf("夏日","潮汐","沙海","夜曲") else history
                if (examples.isNotEmpty()) item {
                    Heading(if (Edition.hasExamples && history.isEmpty()) "搜索示例" else "最近搜索")
                    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                        examples.forEach { word -> Action(word,primary = false) { q = word } }
                    }
                }
                val recent = db.recent().take(3)
                item { Heading(if (recent.isEmpty()) "最近添加" else "最近观看") }
                grid(vm,recent.ifEmpty { hits.take(3) })
            } else if (filmSearch) grid(vm,hits) else timeline(vm,entries)
            if (if (filmSearch) hits.isEmpty() else entries.isEmpty()) item { Empty("没有匹配的结果") }
        }
    }
}

@Composable
fun FilmList(vm: PianKe, p: Page) {
    LazyColumn(Modifier.systemBarsPadding(), contentPadding = mainPad) {
        val films = p.filter.mapNotNull { vm.library.film(it) }
        item {
            Bar(p.id)
            Label("共 ${films.size} 部",14,muted,modifier = Modifier.padding(top = 8.dp,bottom = 15.dp))
        }
        grid(vm,films)
    }
}
