package com.pianke.app

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidthIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
private fun MovieText(
    text: String,
    size: Int,
    line: Int,
    color: Color,
    weight: FontWeight = FontWeight.Normal,
    modifier: Modifier = Modifier,
    maxLines: Int = Int.MAX_VALUE,
    overflow: TextOverflow = TextOverflow.Ellipsis,
    textAlign: TextAlign = TextAlign.Start,
) {
    Text(
        text = text, modifier = modifier, color = color, maxLines = maxLines, overflow = overflow,
        textAlign = textAlign,
        style = TextStyle(
            fontFamily = FontFamily.SansSerif, fontWeight = weight, fontSize = size.sp,
            lineHeight = line.sp, letterSpacing = 0.sp
        )
    )
}

@Composable
internal fun movieGradient(p: MoviePalette): Brush = Brush.verticalGradient(
    0f to p.backdrop1, .17f to p.backdrop2, .38f to p.backdrop3, .68f to p.backdrop4, 1f to p.backdrop5
)

@Composable
fun Detail(vm: PianKe, f: Film) {
    val db = vm.library
    val photos = remember(db.photos, f.id) { db.photos.filter { it.movie == f.id } }
    val records = remember(db.logs, f.id) {
        db.logs.filter { it.movie == f.id && it.manual }.sortedByDescending { it.moment }
    }
    val scroll = rememberLazyListState()
    val scrolled by remember { derivedStateOf {
        scroll.firstVisibleItemIndex > 0 || scroll.firstVisibleItemScrollOffset > 10
    } }
    val tintKey = f.id + "|" + f.poster.ifBlank { f.backdrop }
    val sampledTone = vm.detailTints[tintKey]
    val requestTone: (ImageBitmap) -> Unit = { vm.sampleDetailTint(tintKey, it.asAndroidBitmap()) }
    val animatedTone by animateColorAsState(sampledTone ?: neutralBackdropTint, CinemaMotion.slowEffects(), label = "影片主题")
    val p = remember(animatedTone) { moviePalette(animatedTone) }
    val navBottom = with(LocalDensity.current) { WindowInsets.navigationBars.getBottom(this).toDp() }

    // Synced metadata is per record, so different seasons never share trailers.
    val videoKey = f.tmdbType + ":" + f.tmdbId
    val fetchedVideos = f.media?.videos ?: vm.trailerCache[videoKey] ?: Edition.demoVideos(f)
    LaunchedEffect(videoKey, f.media != null) {
        if (f.media == null && f.tmdbId > 0 && (f.tmdbType == "tv" || f.tmdbType == "movie") && vm.trailerCache[videoKey] == null) {
            val loaded = withContext(Dispatchers.IO) { runCatching { vm.api.videos(f) }.getOrNull() }
            if (loaded != null) vm.trailerCache[videoKey] = loaded
        }
    }
    val videos = remember(fetchedVideos) { playableVideos(fetchedVideos.orEmpty()) }

    Layered(
        content = {
            LazyColumn(
                Modifier.fillMaxSize().background(movieGradient(p)), state = scroll,
                contentPadding = PaddingValues(bottom = 124.dp + navBottom)
            ) {
                item("hero") { DetailHero(f, p, requestTone) }
                item("status") {
                    Spacer(Modifier.height(sectionGap))
                    StatusPills(f.status, p) { i ->
                        val next = states.getOrNull(i) ?: return@StatusPills
                        if (next == f.status) return@StatusPills
                        if (i == 2) vm.sheet("完成观看", f.id)
                        else vm.commit(db.save(f.copy(status = next, ep = if (f.status == "已看完") 0 else f.ep)))
                    }
                }
                if (f.total > 0) item("progress") {
                    Spacer(Modifier.height(sectionGap))
                    ProgressCard(vm, f, p)
                }
                item("intro") {
                    Spacer(Modifier.height(sectionGap))
                    IntroSection(f, p)
                }
                item("photos") {
                    Spacer(Modifier.height(sectionGap))
                    ScreenshotsSection(f, photos, p) { vm.show("添加剧照", f.id) }
                }
                if (!f.media?.credits.isNullOrEmpty() || f.director.isNotBlank() || f.actors.isNotBlank()) item("cast") {
                    Spacer(Modifier.height(sectionGap))
                    CastSection(vm, f, p)
                }
                if (videos.isNotEmpty()) item("videos") {
                    Spacer(Modifier.height(sectionGap))
                    MediaSection(vm, f, videos, p)
                }
                item("records") {
                    Column(Modifier.padding(start = pageMargin, end = pageMargin, top = sectionGap)) {
                        MovieText("追剧记录", 20, 28, MovieTextPrimary, FontWeight.SemiBold,
                            Modifier.semantics { heading() }, maxLines = 1)
                        if (records.isEmpty()) MovieText("还没有记录，点击下方「写记录」写下第一条。",
                            12, 18, MovieTextMuted, modifier = Modifier.padding(top = 12.dp), maxLines = 2)
                    }
                }
                items(records, key = { "log:" + it.id }, contentType = { "record" }) { record ->
                    Box(Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp)) {
                        RecordCard(vm, record, p) { vm.sheet("编辑记录", f.id, record.id) }
                    }
                }
            }
        },
        controls = {
            // Once scrolled, return to the frosted-glass bar with transparent, icon-only buttons.
            if (scrolled) {
                Glass(
                    Modifier.fillMaxWidth(), shape = androidx.compose.ui.graphics.RectangleShape,
                    fillColor = p.deep, blurRadius = 24.dp,
                    outlineColor = Color.Transparent, outlineWidth = 0.dp, elevation = 0.dp
                ) {
                    Spacer(Modifier.fillMaxWidth().statusBarsPadding().height(44.dp))
                }
            }
            DetailTopBar(vm, f, p, scrolled)
            DetailBottomBar(vm, f, p, Modifier.align(Alignment.BottomCenter))
        }
    )
}

@Composable
private fun DetailHero(f: Film, p: MoviePalette, onArtwork: (ImageBitmap) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val compact = maxWidth < 360.dp
        // Blend the artwork into the page gradient, including when it scrolls behind the poster.
        Box(Modifier.fillMaxWidth().height(312.dp)
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithCache {
                val mask = Brush.verticalGradient(0f to Color.Black, .48f to Color.Black,
                    .76f to Color.Black.copy(alpha = .46f), 1f to Color.Transparent)
                onDrawWithContent {
                    drawContent()
                    drawRect(mask, blendMode = BlendMode.DstIn)
                }
            }) {
            Art(
                f.backdrop, Modifier.fillMaxSize(), null, fit = ContentScale.Crop, size = f.backdropSize,
                onBitmap = if (f.poster.isBlank()) onArtwork else null
            )
            Box(Modifier.matchParentSize().background(
                Brush.verticalGradient(0f to MovieScrim.copy(alpha = .90f), .5f to MovieScrim.copy(alpha = .45f), 1f to MovieScrim.copy(alpha = 0f))
            ))
            Box(Modifier.matchParentSize().background(p.glow.copy(alpha = .05f)))
        }
        Row(
            Modifier.fillMaxWidth().padding(start = pageMargin, end = pageMargin, top = 168.dp, bottom = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) gridGap else pageMargin)
        ) {
            Art(
                f.poster, Modifier.size(104.dp, 160.dp).shadow(14.dp, RoundedCornerShape(8.dp), clip = false)
                    .clip(RoundedCornerShape(8.dp)).border(1.5.dp, MovieTextPrimary, RoundedCornerShape(8.dp)),
                "海报", onBitmap = if (f.poster.isNotBlank()) onArtwork else null
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (compact) 8.dp else gridGap)) {
                    MovieText(f.title.ifBlank { "未命名影片" }, if (compact) 26 else 32, if (compact) 34 else 42,
                        MovieTextPrimary, FontWeight.Bold,
                        Modifier.weight(1f, fill = false), maxLines = 2)
                    if (f.rating > 0) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                            Icon(UiIcon.Star, "评分", Modifier.size(14.dp), MovieGold)
                            MovieText(detailRatingText(f.rating), if (compact) 16 else 18, 26, MovieGold, FontWeight.Bold, maxLines = 1)
                        }
                    }
                }
                val sub = detailSubtitle(f)
                if (sub.isNotBlank()) MovieText(sub, 15, 22, MovieTextSecondary, FontWeight.Medium, maxLines = 1)
                val genre = detailGenreLine(f)
                if (genre.isNotBlank()) MovieText(genre, 12, 18, MovieTextSecondary, maxLines = 2)
                MovieText(detailMetaLine(f), 12, 18, MovieTextMuted, maxLines = 1)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    val statusColor = movieStatusColor(f.status)
                    Icon(statusIcon(f.status), null, Modifier.size(13.dp), statusColor)
                    MovieText(detailStatusLine(f, model.library.logs), 12, 18, statusColor, FontWeight.Medium, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun DetailTopBar(vm: PianKe, f: Film, p: MoviePalette, scrolled: Boolean) {
    Box(Modifier.fillMaxWidth().statusBarsPadding().height(44.dp).padding(start = 12.dp, end = 16.dp)) {
        MovieCircleAction(UiIcon.ChevronLeft, "返回", p, Modifier.align(Alignment.CenterStart), filled = !scrolled) { vm.back() }
        if (scrolled) {
            MovieText(f.title.ifBlank { "影片详情" }, 17, 24, MovieTextPrimary, FontWeight.Bold,
                Modifier.align(Alignment.Center).padding(horizontal = 88.dp), maxLines = 1)
        }
        Row(Modifier.align(Alignment.CenterEnd), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            MovieCircleAction(UiIcon.SquarePen, "编辑影片", p, filled = !scrolled) { vm.show("编辑", f.id) }
            MovieCircleAction(UiIcon.Trash2, "删除影片", p, filled = !scrolled) { vm.sheet("删除影视", f.id) }
        }
    }
}

@Composable
private fun MovieCircleAction(icon: UiIcon, desc: String, p: MoviePalette, modifier: Modifier = Modifier,
                              filled: Boolean = true, onClick: () -> Unit) {
    val shape = CircleShape
    Box(
        modifier.size(36.dp).clip(shape)
            .then(if (filled) Modifier.background(p.surface2).border(1.dp, p.borderSoft, shape) else Modifier)
            .clickable(role = Role.Button, onClickLabel = desc, onClick = onClick),
        contentAlignment = Alignment.Center
    ) { Icon(icon, desc, Modifier.size(22.dp), MovieTextPrimary) }
}

private fun statusIcon(status: String) = when (status) {
    "在看" -> UiIcon.Play
    "已看完" -> UiIcon.Check
    else -> UiIcon.Heart
}

@Composable
private fun StatusPills(status: String, p: MoviePalette, onSelect: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        states.forEachIndexed { i, label ->
            val selected = label == status
            val contentColor = if (selected) MovieOnStatus else MovieTextPrimary
            val shape = CircleShape
            Row(
                Modifier.weight(1f).height(44.dp).clip(shape)
                    .background(if (selected) movieStatusColor(label) else p.surface2)
                    .then(if (selected) Modifier else Modifier.border(1.dp, p.borderSoft, shape))
                    .clickable(role = Role.Tab, onClickLabel = "切换为$label") { onSelect(i) },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(statusIcon(label), null, Modifier.size(15.dp), contentColor)
                Spacer(Modifier.width(4.dp))
                MovieText(label, 13, 20, contentColor, FontWeight.Medium, maxLines = 1)
            }
        }
    }
}

@Composable
private fun ProgressCard(vm: PianKe, f: Film, p: MoviePalette) {
    val shape = RoundedCornerShape(16.dp)
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 20.dp).clip(shape).background(p.surface)
            .border(1.dp, p.borderSoft, shape)
            .clickable(onClickLabel = "更新观看进度") { vm.sheet("进度", f.id) }
            .padding(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 24.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MovieText("观看进度", 16, 24, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
            MovieText(f.progress, 13, 18, MovieTextSecondary, maxLines = 1, modifier = Modifier.weight(1f))
            if (f.status != "已看完") {
                QuickStepButton(f) { vm.step(f) }
            }
            Icon(UiIcon.ChevronRight, "进入观看进度", Modifier.size(18.dp), MovieTextMuted)
        }
        Box(Modifier.fillMaxWidth().height(4.dp).clip(CircleShape).background(Color.White.copy(alpha = .14f))) {
            Box(Modifier.fillMaxWidth(f.fraction.coerceIn(0f, 1f)).fillMaxHeight().clip(CircleShape).background(MovieAccent))
        }
        if (f.type == "综艺" && f.segments.isNotEmpty()) {
            val active = f.segments.lastOrNull { it.label.isNotBlank() } ?: f.segments.first()
            val parts = f.segments.filter { it.period == active.period }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    MovieText("本期分段", 14, 22, MovieTextPrimary, FontWeight.Medium, Modifier.weight(1f))
                    SectionLink("编辑", MovieAccentText)
                }
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    parts.forEachIndexed { i, part ->
                        MovieText(
                            part.label.ifBlank { "第 ${i + 1} 段 · 未看" }, 12, 18,
                            if (part.label.isBlank()) MovieTextMuted else MovieTextPrimary, FontWeight.Medium,
                            Modifier.clip(RoundedCornerShape(10.dp)).background(p.surface2)
                                .border(1.dp, p.borderSoft, RoundedCornerShape(10.dp)).padding(horizontal = 12.dp, vertical = 7.dp),
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun QuickStepButton(f: Film, onClick: () -> Unit) {
    val label = stepTitle(f)
    Box(
        Modifier.height(30.dp).clip(CircleShape).background(MovieAccent)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).padding(horizontal = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (f.canStepForward) Icon(UiIcon.Plus, null, Modifier.size(13.dp), MovieOnAccent)
            MovieText(label, 12, 18, MovieOnAccent, FontWeight.Medium, maxLines = 1)
        }
    }
}

@Composable
private fun IntroSection(f: Film, p: MoviePalette) {
    var expanded by rememberSaveable(f.id) { mutableStateOf(false) }
    var overflow by remember(f.synopsis) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = pageMargin), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        MovieText("简介", 20, 28, MovieTextPrimary, FontWeight.SemiBold, Modifier.semantics { heading() })
        Text(
            f.synopsis.ifBlank { "暂无简介" },
            Modifier.fillMaxWidth().animateContentSize(CinemaMotion.spatial(), Alignment.TopCenter),
            color = MovieTextPrimary, maxLines = if (expanded) Int.MAX_VALUE else 6,
            overflow = TextOverflow.Ellipsis,
            onTextLayout = { if (!expanded) overflow = it.hasVisualOverflow },
            style = TextStyle(
                fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
                fontSize = 14.sp, lineHeight = 22.sp, letterSpacing = 0.sp
            )
        )
        if (overflow || expanded) {
            MovieText(if (expanded) "收起简介" else "展开完整简介", 12, 18, MovieAccentText, FontWeight.Medium,
                Modifier.clickable(onClickLabel = if (expanded) "收起简介" else "展开完整简介") { expanded = !expanded }
                    .padding(top = 4.dp, bottom = 2.dp), maxLines = 1)
        }
        if (f.tags.isNotBlank()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                splitCreditNames(f.tags).forEach { tag ->
                    MovieText(tag, 11, 16, MovieTextSecondary, FontWeight.Medium,
                        Modifier.clip(RoundedCornerShape(8.dp)).background(p.surface2).padding(horizontal = 9.dp, vertical = 4.dp), maxLines = 1)
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ScreenshotsSection(f: Film, photos: List<Photo>, p: MoviePalette, onUpload: () -> Unit) {
    val vm = model
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp).heightIn(min = 28.dp), verticalAlignment = Alignment.CenterVertically) {
            MovieText("我的截图", 20, 28, MovieTextPrimary, FontWeight.SemiBold, Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            Row(
                Modifier.height(28.dp).clip(CircleShape).background(p.surface2).border(1.dp, p.borderSoft, CircleShape)
                    .clickable(role = Role.Button, onClickLabel = "上传截图", onClick = onUpload).padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(UiIcon.Plus, null, Modifier.size(13.dp), MovieTextPrimary)
                MovieText("上传截图", 12, 18, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
            }
        }
        if (photos.isEmpty()) {
            Box(Modifier.padding(horizontal = 20.dp).fillMaxWidth().aspectRatio(240f / 146f).clip(RoundedCornerShape(16.dp)).background(p.surface.copy(alpha = .55f)).border(1.dp, p.borderSoft, RoundedCornerShape(16.dp)),
                contentAlignment = Alignment.Center) {
                MovieText("还没有截图，点击「上传截图」添加", 12, 18, MovieTextMuted, maxLines = 2, textAlign = TextAlign.Center)
            }
        } else {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = PaddingValues(horizontal = 20.dp)) {
                items(photos, key = { it.id }, contentType = { "screenshot" }) { photo ->
                    Box(Modifier.size(240.dp, 146.dp).clip(RoundedCornerShape(16.dp)).clickable(onClickLabel = "查看截图") {
                        vm.show("照片", photo.id)
                    }) { Art(photo.image, Modifier.fillMaxSize(), "查看截图") }
                }
            }
        }
    }
}

@Composable
private fun SectionLink(text: String, color: Color, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        MovieText(text, 12, 18, color, maxLines = 1)
        Icon(UiIcon.ChevronRight, null, Modifier.size(16.dp), color)
    }
}

@Composable
private fun CastSection(vm: PianKe, f: Film, p: MoviePalette) {
    val cast = remember(f.director, f.actors, f.media) { filmCast(f) }
    if (cast.isEmpty()) return
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 28.dp), verticalAlignment = Alignment.CenterVertically) {
            MovieText("演职员", 20, 28, MovieTextPrimary, FontWeight.SemiBold, Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            SectionLink("全部 ${cast.size} 人", MovieTextMuted, modifier = Modifier.clickable(onClickLabel = "查看全部演职员") { vm.show("演职员", f.id) })
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            cast.take(3).forEach { credit ->
                Column(Modifier.width(110.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.size(110.dp, 132.dp).clip(RoundedCornerShape(16.dp)).background(
                        Brush.verticalGradient(listOf(p.surface2, p.backdrop4))
                    ), contentAlignment = Alignment.Center) {
                        MovieText(castInitials(credit.name), 32, 42, MovieGold, FontWeight.Bold, maxLines = 1, textAlign = TextAlign.Center)
                        if (credit.photo.isNotBlank()) Art(credit.photo, Modifier.matchParentSize(), size = ArtSize.Backdrop)
                    }
                    MovieText(credit.name, 13, 20, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
                    MovieText(credit.role, 12, 18, MovieTextMuted, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun MediaSection(vm: PianKe, f: Film, videos: List<FilmVideo>, p: MoviePalette) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp).heightIn(min = 28.dp), verticalAlignment = Alignment.CenterVertically) {
            MovieText("视频 / 剧照", 20, 28, MovieTextPrimary, FontWeight.SemiBold, Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            SectionLink(mediaCountLabel(videos.size), MovieTextMuted, modifier = Modifier.clickable(onClickLabel = "查看全部视频") { vm.show("视频剧照", f.id) })
        }
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = PaddingValues(horizontal = 20.dp)) {
            itemsIndexed(videos, key = { _, v -> v.key }, contentType = { _, _ -> "video" }) { index, video ->
                VideoCard(f, video, p, primary = index == 0, duration = vm.trailerDurations[video.key],
                    modifier = Modifier.size(260.dp, 146.dp)) {
                    openTrailerFullscreen(vm, f, video)
                }
            }
        }
    }
}

@Composable
internal fun VideoCard(f: Film, video: FilmVideo, p: MoviePalette, primary: Boolean, duration: Long?,
                       modifier: Modifier = Modifier, onClick: () -> Unit) {
    val tag = if (video.official && videoTypeRank(video.type) == 0) "预告片" else videoTypeLabel(video.type)
    Box(modifier.clip(RoundedCornerShape(16.dp)).background(p.surface).clickable(onClickLabel = "播放$tag", onClick = onClick)) {
        Art(f.backdrop, Modifier.fillMaxSize(), size = f.backdropSize)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = .18f), Color.Transparent, Color.Black.copy(alpha = .40f)))))
        Box(Modifier.padding(12.dp).align(Alignment.TopStart).height(22.dp).clip(RoundedCornerShape(8.dp))
            .background(if (primary) MovieAccent else p.deep.copy(alpha = .68f)).padding(horizontal = 10.dp),
            contentAlignment = Alignment.Center) {
            MovieText(tag, 11, 18, if (primary) MovieOnAccent else MovieTextPrimary, FontWeight.Medium, maxLines = 1)
        }
        Box(Modifier.align(Alignment.Center).size(46.dp).clip(CircleShape).background(p.deep.copy(alpha = .50f))
            .border(1.2.dp, MovieTextPrimary.copy(alpha = .60f), CircleShape), contentAlignment = Alignment.Center) {
            Icon(UiIcon.Play, "播放", Modifier.size(18.dp), MovieTextPrimary)
        }
        if (video.name.isNotBlank()) MovieText(video.name, 12, 18, MovieTextPrimary, FontWeight.Medium,
            Modifier.align(Alignment.BottomStart).padding(start = 12.dp, end = if (duration != null) 66.dp else 12.dp, bottom = 10.dp),
            maxLines = 1)
        if (duration != null && duration > 0) {
            Box(Modifier.align(Alignment.BottomEnd).padding(12.dp).height(22.dp).clip(RoundedCornerShape(8.dp))
                .background(p.deep.copy(alpha = .70f)).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) {
                MovieText(trailerShortClock(duration), 10, 18, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
            }
        }
    }
}

private fun trailerShortClock(millis: Long): String {
    val seconds = millis.coerceAtLeast(0) / 1000
    return String.format(java.util.Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60)
}

@Composable
private fun RecordCard(vm: PianKe, e: Entry, p: MoviePalette, onEdit: () -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Column(
        Modifier.fillMaxWidth().clip(shape).background(p.surface).border(1.dp, p.borderSoft, shape)
            .clickable(onClickLabel = "编辑追剧记录", onClick = onEdit)
            .padding(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 20.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MovieText(e.day, 12, 18, MovieTextMuted, maxLines = 1)
            if (e.stars > 0) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(UiIcon.Star, "评分", Modifier.size(13.dp), MovieGold)
                MovieText("${e.stars}.0", 13, 20, MovieGold, FontWeight.Medium, maxLines = 1)
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.size(26.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "编辑记录") { onEdit() }, contentAlignment = Alignment.Center) {
                Icon(UiIcon.SquarePen, "编辑记录", Modifier.size(18.dp), MovieTextMuted)
            }
            Box(Modifier.size(26.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "删除记录") {
                vm.sheet("删除记录", e.movie, e.id)
            }, contentAlignment = Alignment.Center) {
                Icon(UiIcon.Trash2, "删除记录", Modifier.size(18.dp), MovieTextMuted)
            }
        }
        if (e.text.isNotBlank()) MovieText(e.text, 15, 24, MovieTextPrimary, maxLines = Int.MAX_VALUE)
    }
}

@Composable
private fun DetailBottomBar(vm: PianKe, f: Film, p: MoviePalette, modifier: Modifier = Modifier) {
    val db = vm.library
    Box(modifier.fillMaxWidth().background(Brush.verticalGradient(
        0f to p.deep.copy(alpha = 0f), .50f to p.deep.copy(alpha = .90f), .65f to p.deep, 1f to p.deep
    ))) {
        Row(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 12.dp).height(48.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                Modifier.width(120.dp).fillMaxHeight().clip(CircleShape).background(p.surface2)
                    .border(1.dp, p.borderSoft, CircleShape)
                    .clickable(role = Role.Button, onClickLabel = "写记录") { vm.sheet("写记录", f.id) },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(UiIcon.SquarePen, null, Modifier.size(18.dp), MovieTextPrimary)
                Spacer(Modifier.width(5.dp))
                MovieText("写记录", 15, 24, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
            }
            val complete = f.status == "已看完"
            Row(
                Modifier.weight(1f).fillMaxHeight().clip(CircleShape).background(MovieAccent)
                    .clickable(role = Role.Button, onClickLabel = if (complete) "重新观看" else "标记看完") {
                        if (complete) vm.commit(db.save(f.copy(status = "在看", ep = 0, segments = f.segments.map { it.copy(label = "") })))
                        else vm.sheet("完成观看", f.id)
                    },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(if (complete) UiIcon.RotateCcw else UiIcon.CircleCheck, null, Modifier.size(20.dp), MovieOnAccent)
                Spacer(Modifier.width(8.dp))
                MovieText(if (complete) "重新观看" else "标记看完", 15, 24, MovieOnAccent, FontWeight.Medium, maxLines = 1)
            }
        }
    }
}
