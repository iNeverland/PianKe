package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshState
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*
import kotlinx.coroutines.launch

import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Home(vm: PianKe) {
    if (vm.session == null && !vm.sample) {
        HomeContent(vm)
        return
    }
    // Gesture state belongs to this visit to Home, never to a background sync.
    val state = remember { PullToRefreshState() }
    val scope = rememberCoroutineScope()
    var pulling by remember { mutableStateOf(false) }
    PullToRefreshBox(
        state = state, isRefreshing = pulling, modifier = Modifier.fillMaxSize().statusBarsPadding(),
        onRefresh = {
            if (!pulling) scope.launch {
                pulling = true
                try {
                    // The debug sample library previews the gesture without a cloud account.
                    if (Edition.hasExamples && vm.sample) kotlinx.coroutines.delay(900)
                    else vm.refresh()?.join()
                } finally { pulling = false }
            }
        },
        indicator = { FilmRefreshIndicator(state,pulling,Modifier.align(Alignment.TopCenter)) }
    ) { HomeContent(vm) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FilmRefreshIndicator(state: PullToRefreshState, refreshing: Boolean, modifier: Modifier) {
    PullToRefreshDefaults.IndicatorBox(state,refreshing,modifier,containerColor = Color.White) {
        val orange = brandOrange
        val angle = if (refreshing) rememberInfiniteTransition(label = "刷新片库").animateFloat(
            initialValue = 0f, targetValue = 360f,
            animationSpec = infiniteRepeatable(tween(820,easing = LinearEasing)), label = "刷新进度"
        ) else null
        Canvas(Modifier.align(Alignment.Center).size(23.dp).semantics {
            contentDescription = if (refreshing) "正在刷新片库" else "下拉刷新"
        }) {
            val pull = state.distanceFraction.coerceIn(0f,1f)
            val stroke = Stroke(2.5.dp.toPx(),cap = StrokeCap.Round)
            drawArc(orange,(angle?.value ?: 0f) - 90f,if (refreshing) 270f else 270f * pull,
                useCenter = false,style = stroke)
        }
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
    var showSort by rememberSaveable { mutableStateOf(false) }
    val filters = listOf(type,status,score).count { it != 0 }
    fun clearFilters() { type = 0; status = 0; score = 0 }
    val orders = listOf("最近添加","最近观看","公众评分","上映年份","片名排序")
    val recent = remember(db) { db.recent() }
    val columns = currentPosterColumns()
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
            TabHeader("我的影院") { Tool(UiIcon.Search,"搜索影视") { vm.show("搜索影视") } }
            if (recent.isNotEmpty()) {
                Spacer(Modifier.height(12.dp))
                Hero(vm, recent)
                Spacer(Modifier.height(20.dp))
            }
            if (db.films.isNotEmpty()) Heading(if (filters == 0) "全部影视" else "筛选结果", "${films.size} 部") {
                val active = filter || filters > 0
                if (filters > 0) PressTextButton({ clearFilters() },contentPadding = PaddingValues(horizontal = 8.dp)) {
                    Label("重置",14,accentText,true)
                }
                PressIconButton({ filter = !filter },Modifier.semantics {
                    stateDescription = (if (filter) "已展开" else "已收起") + "，已选 $filters 项"
                },colors = IconButtonDefaults.iconButtonColors(
                    containerColor = if (active) brandTint else Color.Transparent, contentColor = if (active) brandOrange else ink
                )) { Icon(UiIcon.SlidersHorizontal,"筛选",Modifier.size(20.dp)) }
                PressIconButton({ showSort = true },Modifier.semantics { stateDescription = orders[sort] }) {
                    Icon(UiIcon.ArrowUpDown,"排序",Modifier.size(20.dp),if (showSort || sort != 0) brandOrange else ink)
                }
            }
            ExpandFromTop(filter) {
                Column(Modifier.padding(top = 8.dp,bottom = 12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Choices(listOf("全部") + types,type,"类型") { type = it }
                    Choices(listOf("全部") + states,status,"状态") { status = it }
                    Choices(listOf("不限","7 分以上","8 分以上","9 分以上"),score,"评分") { score = it }
                }
            }
            Spacer(Modifier.height(4.dp))
            if (db.films.isEmpty()) {
                Column(Modifier.fillMaxWidth().padding(top = 64.dp), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Icon(UiIcon.Film,null,Modifier.size(40.dp),brandOrange)
                    Label("影院里还没有影视",18,bold = true)
                    Label("把想看和看过的作品收藏在这里",14,muted)
                    Action("添加第一部影视", icon = UiIcon.Plus) { vm.show("添加") }
                    if (!vm.signedIn) {
                        PressTextButton({ vm.show("登录") }) { Text("登录片刻账号") }
                        if (Edition.hasExamples && !vm.sample) Edition.LibraryButton(vm)
                    }
                }
            } else if (films.isEmpty()) Empty("没有符合筛选条件的影视")
        }
        grid(vm,films,columns)
    }
    if (showSort) SortSheet(orders,sort,onDismiss = { showSort = false }) { sort = it }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SortSheet(orders: List<String>, sort: Int, onDismiss: () -> Unit, onSelect: (Int) -> Unit) {
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    fun close() {
        scope.launch { sheet.hide(); onDismiss() }
    }
    PianKeSheet(
        onDismissRequest = onDismiss,
        sheetState = sheet,
        backgroundColor = MaterialTheme.colorScheme.surfaceContainerHighest,
        blurWindow = false
    ) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
            .padding(start = pageMargin,end = pageMargin,bottom = 24.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Label("排序方式",20,bold = true,modifier = Modifier.weight(1f).semantics { heading() })
                Tool(UiIcon.X,"关闭") { close() }
            }
            Column(Modifier.padding(top = 8.dp).selectableGroup()) {
                orders.forEachIndexed { index,order ->
                    if (index > 0) HorizontalDivider(thickness = 0.5.dp,color = line)
                    val active = index == sort
                    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp)
                        .selectable(active,role = Role.RadioButton) { onSelect(index); close() }
                        .padding(end = 12.dp),verticalAlignment = Alignment.CenterVertically) {
                        Label(order,16,if (active) accentText else ink,active,Modifier.weight(1f))
                        if (active) Icon(UiIcon.Check,null,Modifier.size(24.dp),brandOrange)
                    }
                }
            }
        }
    }
}

@Composable
fun Choices(labels: List<String>, value: Int, title: String = "", change: (Int) -> Unit) {
    val scroll = rememberLazyListState(initialFirstVisibleItemIndex = value.coerceAtLeast(0))
    LaunchedEffect(value) {
        if (value in labels.indices) scroll.animateScrollToItem(value)
    }
    Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
        if (title.isNotEmpty()) Label(title,12,muted,true,Modifier.padding(end = 12.dp))
        LazyRow(Modifier.weight(1f).selectableGroup(),state = scroll,horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            itemsIndexed(labels) { i,t ->
                val active = i == value
                Box(Modifier.selectable(active,role = Role.RadioButton) { change(i) }
                    .sizeIn(minWidth = 48.dp,minHeight = 48.dp),contentAlignment = Alignment.Center) {
                    Row(Modifier.background(if (active) brandTint else Color.Transparent,CircleShape)
                        .padding(horizontal = if (active) 7.dp else 6.dp,vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        if (active) {
                            Icon(UiIcon.Check,null,Modifier.size(14.dp),brandOrange)
                            Spacer(Modifier.width(2.dp))
                        }
                        Label(t,14,if (active) accentText else muted,active)
                    }
                }
            }
        }
    }
}
@Composable
fun Hero(vm: PianKe, films: List<Film>) {
    val minHeight = (176 + 80 * (LocalDensity.current.fontScale - 1).coerceIn(0f,1f)).dp
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val height = (maxWidth * 5 / 8).coerceIn(minHeight,340.dp)
        HeroPages(vm,films,Modifier.fillMaxWidth().height(height).clip(cardShape))
    }
}

@Composable
private fun HeroPages(vm: PianKe, films: List<Film>, modifier: Modifier) {
    val pager = rememberPagerState { films.size }
    Box(modifier) {
        HorizontalPager(pager, Modifier.fillMaxSize(), key = { films[it].id }) { i ->
            val f = films[i]
            Box(Modifier.fillMaxSize().clickable(onClick = { vm.show("详情",f.id) }).background(Color.DarkGray)) {
                val image = if (Edition.hasExamples && f.id == "sample0" && f.custom.isBlank()) "s:1" else f.backdrop
                Art(image, Modifier.fillMaxSize(),size = f.backdropSize)
                Box(Modifier.fillMaxSize().background(Brush.horizontalGradient(listOf(Color(0x66091717),Color.Transparent)))
                    .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(.18f), Color(0xEB061311)))))
                Row(Modifier.padding(16.dp).background(Color.Black.copy(.48f),CircleShape)
                    .padding(8.dp,4.dp),verticalAlignment = Alignment.CenterVertically) {
                    Icon(UiIcon.History, null, Modifier.size(16.dp),Color.White)
                    Spacer(Modifier.width(4.dp))
                    Label("最近观看",12,Color.White,true)
                }
                Column(Modifier.align(Alignment.BottomStart).padding(start = pageMargin,end = pageMargin,
                    bottom = if (films.size > 1) 40.dp else 16.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Label(f.title,16,Color.White,true)
                    Label(if (f.total > 0) "已看 ${f.ep} ${f.unit}  /  共 ${f.total} ${f.unit}" else f.status,10,Color.White)
                }
            }
        }
        val scope = rememberCoroutineScope()
        if (films.size > 1) Row(Modifier.align(Alignment.BottomCenter).selectableGroup()) {
            repeat(films.size) { i ->
                val active = i == pager.currentPage
                val distance = kotlin.math.abs(pager.currentPage - i + pager.currentPageOffsetFraction).coerceAtMost(1f)
                val width = (20f - 14f * distance).dp
                Box(Modifier.semantics { contentDescription = "最近观看第 ${i+1} 部，${films[i].title}" }
                    .selectable(active,role = Role.Tab) { scope.launch { pager.animateScrollToPage(i,animationSpec = CinemaMotion.spatial()) } }
                    .height(40.dp).padding(horizontal = 6.dp),contentAlignment = Alignment.Center) {
                    Box(Modifier.height(6.dp).width(width).clip(CircleShape).background(Color.White.copy(1f - .5f * distance)))
                }
            }
        }
    }
}

private val Film.hasEpisodeSegments get() = type == "综艺" && segments.isNotEmpty()

internal val Film.canStepForward get() = !hasEpisodeSegments && ep + 1 < total

fun stepTitle(f: Film) = when {
    f.hasEpisodeSegments -> "更新进度"
    f.ep + 1 >= f.total -> "标记看完"
    else -> "下一${f.unit}"
}
@Composable
fun Progress(f: Film) {
    val target = if (f.status == "已看完") 1f else f.fraction
    val ratio by animateFloatAsState(target,CinemaMotion.slowEffects(),label = "观看进度")
    Box(Modifier.fillMaxWidth().height(4.dp).progressSemantics(target).clip(CircleShape).background(line)) {
        Box(Modifier.fillMaxWidth(ratio).fillMaxHeight().clip(CircleShape).background(brandOrange))
    }
}
private val posterRowGap = 16.dp
private val posterColumnGap = 10.dp
fun LazyListScope.grid(vm: PianKe, films: List<Film>, columns: Int, postersOnly: Boolean = false) {
    items(films.chunked(columns)) { row ->
        Row(Modifier.fillMaxWidth().padding(bottom = posterRowGap),horizontalArrangement = Arrangement.spacedBy(posterColumnGap)) {
            row.forEach { f ->
                Column(Modifier.weight(1f).clickable(onClickLabel = "打开影片详情",onClick = { vm.show("详情", f.id) })) {
                    Box(Modifier.fillMaxWidth().aspectRatio(2f/3).clip(if (vm.rounded) cardShape else androidx.compose.ui.graphics.RectangleShape).background(soft)) {
                        Art(f.poster, Modifier.fillMaxSize())
                        if (!postersOnly && f.rating > 0) Row(Modifier.align(Alignment.BottomEnd).padding(4.dp).clip(RoundedCornerShape(4.dp))
                            .background(Color.Black.copy(.68f)).padding(horizontal = 4.dp),verticalAlignment = Alignment.CenterVertically) {
                            Icon(UiIcon.Star,null,Modifier.size(12.dp),brandOrange)
                            Label(" ${f.rating}",12,Color.White,true)
                        }
                    }
                    Label(f.title,14,bold = true,modifier = Modifier.padding(top = 10.dp,bottom = 2.dp))
                    if (!postersOnly) Row(verticalAlignment = Alignment.CenterVertically) {
                        val dot = when (f.status) { "在看" -> brandOrange; "已看完" -> Color(0xFF3FBD6B); else -> Color(0xFF45A2D3) }
                        Box(Modifier.size(6.dp).clip(CircleShape).background(dot))
                        Label("${f.status} · ${f.type}",12,subtle,modifier = Modifier.padding(start = 4.dp))
                    }
                }
            }
            repeat(columns-row.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}
@Composable
fun Rating(f: Film) {
    if (f.rating > 0) Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(UiIcon.Star,null,Modifier.size(16.dp),brandOrange)
        Label(" ${f.rating}",13,accentText,true)
    }
}

@Composable
fun Watching(vm: PianKe) {
    val tab = vm.watchTab
    val watching = tab == 0
    val db = vm.library
    val films = remember(db,tab) { db.films.filter { it.status == states[1-tab] }.sortedByDescending { it.pin } }
    val lists = rememberSaveableStateHolder()
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = pageMargin)) {
        TabHeader(if (watching) "追剧中" else "想看清单") { Tool(UiIcon.Search,"搜索") { vm.show("搜索影视") } }
        Spacer(Modifier.height(8.dp))
        Segments(listOf("在看","想看"),tab) { vm.watchTab = it }
        lists.SaveableStateProvider(tab) {
            LazyColumn(contentPadding = PaddingValues(bottom = dockClearance)) {
                if (films.isEmpty()) item {
                    Column(Modifier.fillMaxWidth().padding(top = 56.dp),horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(if (watching) UiIcon.TvMinimalPlay else UiIcon.Bookmark,null,Modifier.size(36.dp),brandOrange)
                        Label(if (watching) "还没有在看的影视" else "想看清单还是空的",16,bold = true,
                            modifier = Modifier.padding(vertical = 16.dp))
                        Action("添加影视",icon = UiIcon.Plus) { vm.show("添加") }
                    }
                }
                itemsIndexed(films, key = { _, f -> f.id }) { index, f ->
                    Column(Modifier.animateItem(fadeInSpec = null, placementSpec = CinemaMotion.spatial(), fadeOutSpec = null)) {
                        if (index > 0) HorizontalDivider(color = line)
                        Row(Modifier.fillMaxWidth().clickable { vm.show("详情",f.id) }.padding(vertical = 16.dp),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Art(f.poster,Modifier.size(88.dp,132.dp).clip(cardShape).background(soft))
                            Column(Modifier.weight(1f).heightIn(min = 132.dp).padding(bottom = if (watching) 0.dp else 4.dp),verticalArrangement = Arrangement.SpaceBetween) {
                                Row(Modifier.heightIn(min = 36.dp),verticalAlignment = Alignment.CenterVertically) {
                                    Label(f.title,16,bold = true,modifier = Modifier.weight(1f).padding(end = 8.dp),lines = 2)
                                    if (watching) Rating(f)
                                    else Tool(if (f.pin) UiIcon.PinOff else UiIcon.Pin,if (f.pin) "取消置顶" else "置顶") {
                                        vm.commit(vm.library.save(f.copy(pin = !f.pin)))
                                    }
                                }
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Label(listOf(f.type,f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "),14,muted)
                                    if (!watching) Rating(f)
                                    else if (f.total > 0) Label("已看 ${f.progress}",13,muted)
                                }
                                if (watching && f.total > 0) {
                                    Spacer(Modifier.height(12.dp))
                                    Progress(f)
                                }
                                val editProgress = watching && f.total > 0 && !f.hasEpisodeSegments
                                FlowRow(Modifier.fillMaxWidth().padding(top = 8.dp),
                                    horizontalArrangement = if (editProgress || (!watching && f.pin)) Arrangement.SpaceBetween else Arrangement.End) {
                                    if (editProgress) PressTextButton({ vm.sheet("进度",f.id) },contentPadding = PaddingValues(0.dp)) {
                                        Label("更新进度",14,muted)
                                    } else if (!watching && f.pin) Label("已置顶",12,accentText,modifier = Modifier.padding(vertical = 14.dp))
                                    val stepPress = rememberPressSource()
                                    FilledTonalButton({
                                        if (watching) vm.step(f) else vm.commit(vm.library.save(f.copy(status = "在看")))
                                    },Modifier.pressScale(stepPress),interactionSource = stepPress,
                                        shape = small, contentPadding = PaddingValues(16.dp,8.dp)) {
                                        if (watching && f.canStepForward) {
                                            Icon(UiIcon.Plus, null, Modifier.size(14.dp), accentText)
                                            Spacer(Modifier.width(4.dp))
                                        }
                                        Label(if (watching) stepTitle(f) else "开始观看",14,accentText,true)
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
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    val query = q.trim()
    val hits = remember(db,query) {
        if (query.isEmpty()) db.films else db.films.filter {
            listOf(it.title,it.original,it.director,it.release,it.actors,it.tags).any { s -> s.contains(query,true) }
        }
    }
    val entries = remember(db,query,filmSearch) {
        if (filmSearch) emptyList() else {
            val ids = hits.map { it.id }.toSet()
            db.logs.filter { e -> e.text.contains(query,true) || e.movie in ids }
        }
    }
    val diaryDays = remember(entries) { entries.byDiaryDay() }
    val history = vm.searchHistory
    val results = rememberLazyListState()
    val columns = currentPosterColumns()
    var lastQuery by rememberSaveable { mutableStateOf(query) }
    LaunchedEffect(query) {
        if (lastQuery != query) results.scrollToItem(0)
        lastQuery = query
    }
    val searchBackground: Brush = if (paper.red > .5f)
        Brush.verticalGradient(0f to Color.White, .32f to PageLight, 1f to LightSurface)
    else Brush.verticalGradient(listOf(paper, paper))
    Column(Modifier.fillMaxSize().background(searchBackground).systemBarsPadding().padding(horizontal = pageMargin)) {
        Bar(title)
        Spacer(Modifier.height(12.dp))
        SearchField(if (filmSearch) "片名、年份、标签" else "搜索片名或日记内容",q,{
            if (filmSearch && query.isNotEmpty()) {
                history.remove(query)
                history.add(0,query)
                if (history.size > 5) history.removeAt(5)
            }
        },autoFocus = true) { q = it }
        LazyColumn(Modifier.weight(1f).padding(top = 16.dp),state = results,contentPadding = PaddingValues(bottom = 32.dp)) {
            if (query.isBlank() && filmSearch) {
                val examples = if (Edition.hasExamples && history.isEmpty() && vm.sample) listOf("夏日","潮汐","沙海","夜曲") else history
                if (examples.isNotEmpty()) item {
                    Heading(if (Edition.hasExamples && history.isEmpty()) "搜索示例" else "最近搜索") {
                        if (history.isNotEmpty()) PressTextButton({ history.clear() }) { Text("清空") }
                    }
                    Row(Modifier.padding(top = 8.dp,bottom = 16.dp).horizontalScroll(rememberScrollState()),horizontalArrangement = Arrangement.spacedBy(gridGap)) {
                        examples.forEach { word -> Action(word,primary = false) { focus.clearFocus(); q = word } }
                    }
                }
                val recent = db.recent().take(columns)
                item {
                    Heading(if (recent.isEmpty()) "最近添加" else "最近观看")
                    Spacer(Modifier.height(8.dp))
                }
                grid(vm,recent.ifEmpty { hits.take(columns) },columns)
            } else {
                val count = if (filmSearch) hits.size else entries.size
                if (count > 0 && query.isNotEmpty()) item {
                    Heading("搜索结果",if (filmSearch) "$count 部" else "$count 条")
                    Spacer(Modifier.height(8.dp))
                }
                if (filmSearch) grid(vm,hits,columns) else timeline(vm,diaryDays)
            }
            if (if (filmSearch) hits.isEmpty() else entries.isEmpty()) item {
                Empty(if (query.isBlank()) "暂无记录" else "未找到匹配结果，试试其他关键词")
            }
        }
    }
}

@Composable
fun FilmList(vm: PianKe, p: Page) {
    val columns = currentPosterColumns()
    LazyColumn(Modifier.systemBarsPadding(), contentPadding = PaddingValues(horizontal = pageMargin,vertical = 8.dp)) {
        val films = p.filter.mapNotNull { vm.library.film(it) }
        item {
            Bar(p.id)
            Label("共 ${films.size} 部",14,muted,modifier = Modifier.padding(top = 12.dp,bottom = sectionGap))
        }
        grid(vm,films,columns)
    }
}
