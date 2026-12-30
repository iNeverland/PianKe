package com.pianke.app

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.math.abs

internal val homeSortLabels = listOf("最近添加", "最近观看", "公众评分", "上映年份", "片名排序")
internal val HomeAccent = Color(0xFFFF4F00)
internal val HomeAccentText @Composable get() = if (cinemaDark) MovieAccentText else LightAccentText
internal val HomeInk @Composable get() = if (cinemaDark) MovieTextPrimary else LightInk
internal val HomeBody @Composable get() = if (cinemaDark) MovieTextSecondary else LightBody
private val HomeMuted @Composable get() = if (cinemaDark) MovieTextSecondary else LightMuted
private val HomeSoft @Composable get() = if (cinemaDark) soft else LightSurface
private val HomeArtworkBase @Composable get() = if (cinemaDark) soft else Color(0xFFF7F7F8)
private val HomeStar = Color(0xFFE8BE5A)
private val HomeDotIdle @Composable get() = if (cinemaDark) Color(0xFF545459) else LightBorder
private val HomeOverlay = Color(0xFF101012)
internal val homeRatingOptions = listOf("不限", "2", "4", "6", "8", "10")
internal fun homeRatingThreshold(option: Int) = if (option <= 0) 0 else option * 2
internal fun homeHeaderColor(tint: Color, canvas: Color, dark: Boolean): Color =
    if (dark) lerp(canvas, tint, .26f) else lerp(canvas, tint, .42f)

internal fun emptyHomeHeaderColor(orange: Color, canvas: Color, dark: Boolean): Color =
    lerp(canvas, orange, if (dark) .16f else .26f)

/**
 * Hero artwork priority: selected/collection backdrop → screenshot → poster.
 * `custom` is the user's chosen cover, `landscape` the TMDB backdrop, and
 * `fallback` a chosen still. Any other still can also stand in automatically.
 */
internal fun homeHeroSource(film: Film, photos: List<Photo>): String {
    if (film.custom.isNotBlank()) return film.custom
    if (film.landscape.isNotBlank()) return film.landscape
    if (film.fallback.isNotBlank()) return film.fallback
    val still = photos.firstOrNull { it.movie == film.id && it.image.isNotBlank() }?.image
    if (!still.isNullOrBlank()) return still
    return film.poster
}

internal fun homeRecentSource(film: Film, photos: List<Photo>): String {
    val still = photos.firstOrNull { it.movie == film.id && it.image.isNotBlank() }?.image
    return still?.takeIf { it.isNotBlank() } ?: homeHeroSource(film, photos)
}

internal fun homeProgressText(film: Film): String = when {
    film.total > 0 -> "已看 ${film.ep} / ${film.total} ${film.unit}"
    film.runtime > 0 -> "已看 ${film.runtime} 分钟"
    film.status == "已看完" -> "已看完"
    else -> film.status
}

internal fun homeProgressFraction(film: Film): Float = when {
    film.total > 0 -> film.fraction
    film.status == "已看完" -> 1f
    else -> 0f
}

@Composable
fun HomeDesign(vm: PianKe) {
    val db = vm.library
    var category by rememberSaveable { mutableIntStateOf(0) }
    var status by rememberSaveable { mutableIntStateOf(0) }
    var score by rememberSaveable { mutableIntStateOf(0) }
    var filtersOpen by rememberSaveable { mutableStateOf(false) }
    var showSort by rememberSaveable { mutableStateOf(false) }
    val recent = remember(db) { db.recent() }
    val heroes = remember(db) { db.heroFilms() }
    val heroSources = remember(heroes, db.photos) { heroes.associate { it.id to homeHeroSource(it, db.photos) } }
    val heroTints = vm.heroTints
    val tintRequests = vm.heroTintRequests
    val tintScope = rememberCoroutineScope()
    val center = heroes.size / 2
    val latest = heroes.getOrNull(center)
    val heroPager = key(center, latest?.id, latest?.updated) {
        rememberPagerState(initialPage = center, pageCount = { heroes.size })
    }
    val activeFilm = heroes.getOrNull(heroPager.currentPage)
    val activeKey = activeFilm?.let { "${it.id}|${heroSources[it.id].orEmpty()}" }
    val dominantTint = activeKey?.let { heroTints[it] } ?: neutralBackdropTint
    val animatedTint by animateColorAsState(dominantTint, tween(480), label = "首页背景主色")
    val orders = homeSortLabels
    val categoryTypes = listOf(null) + types
    val filters = (if (status != 0) 1 else 0) + (if (score != 0) 1 else 0)
    val films = remember(db, category, status, score, vm.homeSort) {
        val wantedType = categoryTypes[category]
        val result = db.films.filter { film ->
            val sameType = wantedType == null || film.type == wantedType
            sameType && (status == 0 || film.status == states[status - 1]) &&
                film.rating >= homeRatingThreshold(score)
        }
        when (vm.homeSort) {
            1 -> {
                val order = db.activity().map { it.movie }.distinct().withIndex().associate { it.value to it.index }
                result.sortedBy { order[it.id] ?: Int.MAX_VALUE }
            }
            2 -> result.sortedByDescending { it.rating }
            3 -> result.sortedByDescending { it.release }
            4 -> result.sortedWith(compareBy(java.text.Collator.getInstance(Locale.CHINA)) { it.title })
            else -> result
        }
    }
    val columns = currentPosterColumns()
    val rows = remember(films, columns) { films.chunked(columns) }

    val dark = cinemaDark
    val canvas = paper
    val orange = brandOrange
    Box(Modifier.fillMaxSize().drawWithCache {
        val top = if (db.films.isEmpty()) emptyHomeHeaderColor(orange, canvas, dark)
            else homeHeaderColor(animatedTint, canvas, dark)
        val brush = Brush.verticalGradient(0f to top, .3706f to canvas, 1f to canvas)
        onDrawBehind { drawRect(brush) }
    }) {
        Column(Modifier.fillMaxSize().statusBarsPadding()) {
            HomeHeader(vm, Modifier.padding(horizontal = pageMargin))
            if (db.films.isEmpty()) {
                HomeEmptyLibrary { vm.show("添加") }
            } else {
                LazyColumn(
                    Modifier.fillMaxSize().weight(1f),
                    contentPadding = PaddingValues(bottom = 152.dp)
                ) {
                    item(key = "hero") {
                        HomeHeroSection(
                            heroes, heroSources, heroPager,
                            onArtworkBitmap = { key, bitmap ->
                                if (key !in heroTints && tintRequests.add(key)) {
                                    tintScope.launch {
                                        try {
                                            val sampled = withContext(Dispatchers.Default) { backdropTint(bitmap.asAndroidBitmap()) }
                                            if (heroTints.size >= 64) heroTints.remove(heroTints.keys.firstOrNull())
                                            heroTints[key] = sampled
                                        } finally {
                                            tintRequests.remove(key)
                                        }
                                    }
                                }
                            },
                            onOpen = { vm.show("详情", it.id) }
                        )
                    }
                    item(key = "categories") {
                        HomeCategoryBar(
                            category,
                            filterActive = filters > 0,
                            filterOpen = filtersOpen,
                            modifier = Modifier.padding(top = 8.dp),
                            onSelect = { category = it },
                            onFilter = { filtersOpen = !filtersOpen }
                        )
                    }
                    if (filtersOpen) {
                        item(key = "filters") {
                            HomeFilterPanel(
                                status, score,
                                onStatus = { status = it }, onScore = { score = it }
                            )
                        }
                    }
                    item(key = "recent") {
                        HomeRecentSection(
                            recent, db.photos, Modifier.padding(top = 8.dp),
                            onOpen = { vm.show("详情", it.id) },
                            onViewAll = { vm.tab = 2 }
                        )
                    }
                    item(key = "library-heading") {
                        HomeLibraryHeading(
                            count = films.size,
                            modifier = Modifier.padding(top = 16.dp, bottom = 4.dp),
                            onSort = { showSort = true }
                        )
                    }
                    if (films.isEmpty()) {
                        item(key = "no-results") {
                            HomeNoResults(reset = {
                                category = 0
                                status = 0
                                score = 0
                            })
                        }
                    } else {
                        items(
                            rows, key = { row -> "row:" + row.first().id }, contentType = { "posters" }
                        ) { row ->
                            HomePosterRow(vm, row, columns)
                        }
                    }
                }
            }
        }
    }
    if (showSort) SortSheet(orders, vm.homeSort, onDismiss = { showSort = false }) { vm.chooseHomeSort(it) }
}

// Same-day additions keep the server's newest-first order (local inserts prepend).
internal fun Library.homeSearchHint(): String =
    films.asSequence().filter { it.title.isNotBlank() }.maxByOrNull { it.added }
        ?.title?.trim() ?: "搜索影视"

@Composable
internal fun HomeHeader(vm: PianKe, modifier: Modifier = Modifier) {
    val db = vm.library
    val hint = remember(db.films) { db.homeSearchHint() }
    val glass = Color.White.copy(alpha = if (cinemaDark) .15f else .55f)
    Row(
        modifier.fillMaxWidth().padding(top = 12.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        // Keep the touch targets independent of the slimmer artwork.
        Box(
            Modifier.weight(1f).heightIn(min = 48.dp)
                .clickable(role = Role.Button, onClickLabel = "搜索影视") { vm.show("搜索影视") },
            contentAlignment = Alignment.CenterStart
        ) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 38.dp).background(glass, CircleShape)
                    .padding(horizontal = 14.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(UiIcon.Search, null, Modifier.size(19.dp), HomeBody)
                Text(hint, color = HomeBody, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Box(Modifier.size(48.dp).clickable(role = Role.Button) { vm.show("年度总结") },
            contentAlignment = Alignment.Center) {
            Image(painterResource(R.drawable.annual_notebook), "年度总结", Modifier.size(36.dp))
        }
    }
}

@Composable
private fun HomeHeroSection(
    heroes: List<Film>, heroSources: Map<String, String>, pager: PagerState,
    onArtworkBitmap: (String, ImageBitmap) -> Unit, onOpen: (Film) -> Unit
) {
    val heroHeight = 184.dp
    val pageInset = 32.dp
    val pageSpacing = 8.dp
    Box(Modifier.fillMaxWidth().height(210.dp)) {
        val scope = rememberCoroutineScope()
        HorizontalPager(
            state = pager, modifier = Modifier.fillMaxWidth().height(heroHeight).offset(y = 4.dp),
            contentPadding = PaddingValues(horizontal = pageInset), pageSpacing = pageSpacing,
            beyondViewportPageCount = 1, key = { heroes[it].id }
        ) { page ->
            val film = heroes[page]
            val image = heroSources[film.id].orEmpty()
            Box(
                Modifier.fillMaxSize().graphicsLayer {
                    val pagePosition = pager.currentPage + pager.currentPageOffsetFraction
                    val distance = abs(page - pagePosition).coerceIn(0f, 1f)
                    shape = RoundedCornerShape((18f - 2f * distance).dp)
                    clip = true
                    scaleX = 1f - .06918f * distance
                    scaleY = 1f - .10345f * distance
                    transformOrigin = TransformOrigin(if (page < pagePosition) 1f else 0f, .5f)
                }.background(HomeArtworkBase).clickable {
                    if (abs(pager.getOffsetDistanceInPages(page)) < .5f) onOpen(film) else scope.launch { pager.animateScrollToPage(page) }
                }
            ) {
                Art(image, Modifier.fillMaxSize(), size = if (image == film.poster) ArtSize.Preview else ArtSize.Backdrop,
                    onBitmap = { bitmap -> onArtworkBitmap("${film.id}|$image", bitmap) })
                Spacer(Modifier.matchParentSize().drawBehind {
                    val distance = abs(pager.getOffsetDistanceInPages(page)).coerceAtMost(1f)
                    if (distance > 0f) drawRect(HomeOverlay, alpha = .23f * distance)
                })
                Box(
                    Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(105.dp).background(
                        Brush.verticalGradient(0f to HomeOverlay.copy(alpha = 0f), 1f to HomeOverlay.copy(alpha = .85f))
                    )
                )
                Column(Modifier.align(Alignment.BottomStart).padding(start = 17.dp, end = 15.dp, bottom = 14.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            film.title, color = Color.White, fontSize = 20.sp, lineHeight = 28.sp,
                            fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif, maxLines = 1
                        )
                        if (film.original.isNotBlank() && !film.original.equals(film.title, ignoreCase = true)) {
                            Spacer(Modifier.width(8.dp))
                            Text(
                                film.original, color = Color.White, fontSize = 13.sp, lineHeight = 20.sp,
                                fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif,
                                maxLines = 1, overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(bottom = 2.dp).weight(1f, fill = false)
                            )
                        }
                    }
                    Spacer(Modifier.height(3.dp))
                    val meta = buildList {
                        film.release.take(4).takeIf { it.isNotBlank() }?.let { add(it) }
                        film.genre.split('、', ',', '/', '，').map { it.trim() }.firstOrNull { it.isNotBlank() }?.let { add(it) }
                        film.type.takeIf { it.isNotBlank() }?.let { add(it) }
                    }.joinToString("  ·  ")
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (film.rating > 0) {
                            Icon(UiIcon.Star, null, Modifier.size(13.dp), HomeStar)
                            Spacer(Modifier.width(4.dp))
                            Text(
                                ratingText(film.rating), color = Color.White, fontSize = 13.sp, lineHeight = 20.sp,
                                fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif
                            )
                            if (meta.isNotBlank()) Spacer(Modifier.width(7.dp))
                        }
                        if (meta.isNotBlank()) {
                            Text(
                                (if (film.rating > 0) "·  " else "") + meta, color = Color.White.copy(alpha = .92f),
                                fontSize = 12.sp, lineHeight = 18.sp, fontWeight = FontWeight.Normal,
                                fontFamily = FontFamily.SansSerif, maxLines = 1
                            )
                        }
                    }
                }
            }
        }
        Row(
            Modifier.align(Alignment.BottomCenter).padding(bottom = 3.dp).height(6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically
        ) {
            repeat(heroes.size) { index ->
                val active = index == pager.currentPage
                val width by animateDpAsState(if (active) 17.dp else 5.dp, tween(180), label = "轮播位置")
                Box(Modifier.width(width).height(5.dp).clip(RoundedCornerShape(3.dp)).background(if (active) HomeAccent else HomeDotIdle))
            }
        }
    }
}

@Composable
private fun HomeCategoryBar(
    selected: Int,
    filterActive: Boolean,
    filterOpen: Boolean,
    modifier: Modifier = Modifier,
    onSelect: (Int) -> Unit,
    onFilter: () -> Unit
) {
    val labels = listOf("全部") + types
    Row(
        modifier.fillMaxWidth().padding(start = pageMargin, end = 8.dp).heightIn(min = 40.dp),
        verticalAlignment = Alignment.Top
    ) {
        LazyRow(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top
        ) {
            items(labels.size) { index ->
                val title = labels[index]
                val active = index == selected
                Column(
                    Modifier.heightIn(min = 40.dp).widthIn(min = 36.dp).clip(RoundedCornerShape(6.dp)).clickable(
                        role = Role.Tab
                    ) { onSelect(index) },
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        title, Modifier.padding(horizontal = 2.dp), color = if (active) HomeAccentText else HomeMuted, fontSize = 16.sp, lineHeight = 24.sp,
                        fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1
                    )
                    Spacer(Modifier.height(5.dp))
                    if (active) Box(Modifier.width(20.dp).height(3.5.dp).background(HomeAccent, RoundedCornerShape(2.dp)))
                }
            }
        }
        Spacer(Modifier.width(4.dp))
        Box(
            Modifier.size(44.dp, 40.dp).clip(RoundedCornerShape(10.dp)).clickable(
                role = Role.Button, onClick = onFilter
            ),
            contentAlignment = Alignment.TopCenter
        ) {
            Box(Modifier.height(25.dp).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Icon(
                    UiIcon.SlidersHorizontal, "筛选", Modifier.size(20.dp),
                    if (filterActive || filterOpen) HomeAccent else HomeBody
                )
            }
        }
    }
}

@Composable
private fun HomeRecentSection(
    recent: List<Film>, photos: List<Photo>, modifier: Modifier = Modifier,
    onOpen: (Film) -> Unit, onViewAll: () -> Unit
) {
    Column(modifier.fillMaxWidth()) {
        Box(Modifier.fillMaxWidth().heightIn(min = 28.dp)) {
            Text(
                "最近观看", color = HomeInk, fontSize = 20.sp, lineHeight = 28.sp,
                fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif,
                modifier = Modifier.align(Alignment.CenterStart).padding(start = pageMargin).semantics { heading() }
            )
            Row(
                Modifier.align(Alignment.CenterEnd).padding(end = pageMargin).heightIn(min = 28.dp).clip(RoundedCornerShape(6.dp))
                    .clickable(
                        role = Role.Button, onClick = onViewAll
                    ),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("查看全部", Modifier.centerLabel("查看全部", 12.sp), color = HomeMuted, fontSize = 12.sp, lineHeight = 18.sp, fontFamily = FontFamily.SansSerif)
                Spacer(Modifier.width(4.dp))
                Icon(UiIcon.ChevronRight, null, Modifier.size(16.dp), HomeMuted)
            }
        }
        Spacer(Modifier.height(8.dp))
        if (recent.isEmpty()) {
            Box(Modifier.fillMaxWidth().padding(horizontal = pageMargin)) {
                Box(
                    Modifier.fillMaxWidth().height(104.dp).clip(RoundedCornerShape(12.dp)).background(HomeArtworkBase),
                    contentAlignment = Alignment.Center
                ) {
                    Text("还没有最近观看记录", color = HomeMuted, fontSize = 12.sp, lineHeight = 18.sp, fontFamily = FontFamily.SansSerif)
                }
            }
        } else {
            LazyRow(
                Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = pageMargin), horizontalArrangement = Arrangement.spacedBy(gridGap)
            ) {
                items(recent, key = { it.id }, contentType = { "recent" }) { film ->
                    val image = remember(film, photos) { homeRecentSource(film, photos) }
                    HomeRecentCard(film, image) { onOpen(film) }
                }
            }
        }
    }
}

@Composable
internal fun HomeRecentCard(film: Film, image: String, onClick: () -> Unit) {
    Column(Modifier.width(190.dp).clickable(
        onClick = onClick
    )) {
        Box(Modifier.width(190.dp).height(104.dp).clip(RoundedCornerShape(12.dp)).background(HomeArtworkBase)) {
            Art(image, Modifier.fillMaxSize(), size = if (image == film.poster) ArtSize.Preview else ArtSize.Backdrop)
            Box(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(58.dp).background(
                    Brush.verticalGradient(0f to HomeOverlay.copy(alpha = 0f), 1f to HomeOverlay.copy(alpha = .80f))
                )
            )
            Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 11.dp, end = 11.dp, bottom = 10.5.dp)) {
                Text(
                    homeProgressText(film), color = Color.White, fontSize = 12.sp, lineHeight = 18.sp,
                    fontFamily = FontFamily.SansSerif, maxLines = 1
                )
                Spacer(Modifier.height(6.dp))
                val fraction = homeProgressFraction(film)
                Box(
                    Modifier.fillMaxWidth().height(3.5.dp).clip(RoundedCornerShape(3.dp)).background(Color.White.copy(alpha = .39f))
                ) {
                    if (fraction > 0f) {
                        Box(Modifier.fillMaxHeight().fillMaxWidth(fraction).clip(RoundedCornerShape(3.dp)).background(HomeAccent))
                    }
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            film.title, color = HomeInk, fontSize = 13.sp, lineHeight = 20.sp,
            fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1, overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun HomeLibraryHeading(
    count: Int, modifier: Modifier = Modifier, onSort: () -> Unit
) {
    Box(modifier.fillMaxWidth().heightIn(min = 28.dp)) {
        Row(
            Modifier.align(Alignment.CenterStart).padding(start = pageMargin), verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                "全部影视", color = HomeInk, fontSize = 20.sp, lineHeight = 28.sp,
                fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif, modifier = Modifier.semantics { heading() }
            )
            Spacer(Modifier.width(8.dp))
            Text("$count 部", color = HomeMuted, fontSize = 13.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif)
        }
        Box(
            Modifier.align(Alignment.CenterEnd).padding(end = 8.dp).size(44.dp, 28.dp)
                .clip(RoundedCornerShape(10.dp)).clickable(
                    role = Role.Button, onClick = onSort
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(UiIcon.ArrowUpDown, "排序影视", Modifier.size(21.dp), HomeBody)
        }
    }
}

@Composable
private fun HomeFilterPanel(
    status: Int, score: Int,
    onStatus: (Int) -> Unit, onScore: (Int) -> Unit
) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = pageMargin, vertical = 4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Choices(listOf("全部") + states, status, "状态", onStatus)
        Choices(homeRatingOptions, score, "评分", onScore)
    }
}

@Composable
private fun HomePosterRow(vm: PianKe, row: List<Film>, columns: Int) {
    Row(
        Modifier.fillMaxWidth().padding(start = pageMargin, end = pageMargin, top = 4.dp, bottom = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(gridGap)
    ) {
        row.forEach { film ->
            HomePosterCard(film, vm.rounded, Modifier.weight(1f)) { vm.show("详情", film.id) }
        }
        repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
    }
}

@Composable
private fun HomePosterCard(film: Film, rounded: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val shape = if (rounded) RoundedCornerShape(10.dp) else RoundedCornerShape(0.dp)
    Column(modifier.clickable(
        onClick = onClick
    )) {
        Box(Modifier.fillMaxWidth().aspectRatio(112f / 148f).clip(shape).background(HomeSoft)) {
            Art(film.poster.ifBlank { film.backdrop }, Modifier.fillMaxSize(), size = ArtSize.Preview)
            Box(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(48.dp).background(
                    Brush.verticalGradient(0f to HomeOverlay.copy(alpha = 0f), 1f to HomeOverlay.copy(alpha = .36f))
                )
            )
            if (film.rating > 0) {
                Row(
                    Modifier.align(Alignment.BottomEnd).padding(6.dp).heightIn(min = 21.dp).clip(RoundedCornerShape(7.dp))
                        .background(HomeOverlay.copy(alpha = .77f)).padding(start = 3.5.dp, end = 4.5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(UiIcon.Star, null, Modifier.size(12.dp), HomeStar)
                    Spacer(Modifier.width(2.dp))
                    Text(
                        ratingText(film.rating), color = Color.White, fontSize = 13.sp, lineHeight = 20.sp,
                        fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif, maxLines = 1
                    )
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(
            film.title, color = HomeInk, fontSize = 13.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium,
            fontFamily = FontFamily.SansSerif, maxLines = 1, overflow = TextOverflow.Ellipsis
        )
        Spacer(Modifier.height(1.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(movieStatusColor(film.status)))
            Spacer(Modifier.width(5.dp))
            Text(
                "${film.status}  ·  ${film.type}", color = HomeMuted, fontSize = 12.sp, lineHeight = 18.sp,
                fontFamily = FontFamily.SansSerif, maxLines = 1, overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun HomeNoResults(reset: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = pageMargin, vertical = 40.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Icon(UiIcon.Film, null, Modifier.size(36.dp), HomeMuted.copy(alpha = .55f))
        Text("没有符合筛选条件的影视", color = HomeMuted, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif)
        Box(
            Modifier.clip(RoundedCornerShape(16.dp)).background(HomeAccent).clickable(
                role = Role.Button, onClick = reset
            ).padding(horizontal = 20.dp, vertical = 10.dp)
        ) {
            Text("清除筛选", color = Color.White, fontSize = 14.sp, lineHeight = 22.sp, fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif)
        }
    }
}

@Composable
internal fun HomeEmptyLibrary(add: () -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 30.dp, end = 30.dp, top = 118.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(
            Modifier.size(76.dp).clip(CircleShape).background(HomeSoft),
            contentAlignment = Alignment.Center
        ) { Icon(UiIcon.Clapperboard, null, Modifier.size(38.dp), HomeAccent) }
        Spacer(Modifier.height(4.dp))
        Text("影院里还没有影视", color = HomeInk, fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.SansSerif)
        Text("把想看和看过的作品收藏在这里", color = HomeMuted, fontSize = 14.sp, lineHeight = 22.sp, fontFamily = FontFamily.SansSerif)
        Spacer(Modifier.height(4.dp))
        Row(
            Modifier.height(52.dp).clip(RoundedCornerShape(16.dp)).background(HomeAccent).clickable(
                role = Role.Button, onClick = add
            ).padding(horizontal = 22.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center
        ) {
            Icon(UiIcon.Plus, null, Modifier.size(22.dp), Color.White)
            Spacer(Modifier.width(8.dp))
            Text("添加第一部影视", Modifier.centerLabel("添加第一部影视", 16.sp), color = Color.White, fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.Medium, fontFamily = FontFamily.SansSerif)
        }
    }
}

private fun ratingText(value: Double) = String.format(Locale.ROOT, "%.1f", value)
