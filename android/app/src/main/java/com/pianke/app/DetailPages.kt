package com.pianke.app

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

@Composable
private fun detailPagePalette(vm: PianKe, f: Film): MoviePalette {
    val tint = vm.detailTints[f.id + "|" + f.poster.ifBlank { f.backdrop }] ?: neutralBackdropTint
    return remember(tint) { moviePalette(tint) }
}

@Composable
private fun DetailPageBar(title: String, palette: MoviePalette, onBack: () -> Unit) {
    Box(Modifier.fillMaxWidth().statusBarsPadding().height(44.dp).padding(horizontal = 12.dp)) {
        Box(
            Modifier.align(Alignment.CenterStart).size(36.dp).clip(CircleShape)
                .background(palette.surface2).border(1.dp, palette.borderSoft, CircleShape)
                .clickable(role = Role.Button, onClickLabel = "返回", onClick = onBack),
            contentAlignment = Alignment.Center
        ) { Icon(UiIcon.ChevronLeft, "返回", Modifier.size(22.dp), MovieTextPrimary) }
        EText(title, 16, 24, MovieTextPrimary, FontWeight.Medium,
            Modifier.align(Alignment.Center), maxLines = 1)
    }
}

@Composable
fun CastPage(vm: PianKe, f: Film) {
    val p = detailPagePalette(vm, f)
    val cast = remember(f.director, f.actors, f.media) { filmCast(f) }
    Box(Modifier.fillMaxSize().background(movieGradient(p))) {
        Column(Modifier.fillMaxSize()) {
            DetailPageBar("演职员表", p) { vm.back() }
            if (cast.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    EText("暂无演职员信息", 14, 22, MovieTextMuted, maxLines = 1)
                }
            } else {
                LazyColumn(
                    Modifier.fillMaxSize().navigationBarsPadding(),
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 36.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item { EText("全部 ${cast.size} 人", 12, 18, MovieTextMuted, maxLines = 1) }
                    items(cast, contentType = { "credit" }) { credit ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(p.surface)
                                .border(1.dp, p.borderSoft, RoundedCornerShape(16.dp)).padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Box(
                                Modifier.size(48.dp).clip(RoundedCornerShape(14.dp))
                                    .background(Brush.verticalGradient(listOf(p.surface2, p.backdrop4))),
                                contentAlignment = Alignment.Center
                            ) {
                                EText(castInitials(credit.name), 18, 24, MovieGold, FontWeight.Bold, maxLines = 1)
                                if (credit.photo.isNotBlank()) Art(credit.photo, Modifier.matchParentSize(), size = ArtSize.Backdrop)
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                EText(credit.name, 16, 24, MovieTextPrimary, FontWeight.Medium, maxLines = 2)
                                EText(credit.role, 12, 18, MovieTextMuted, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun FilmVideosPage(vm: PianKe, f: Film) {
    val p = detailPagePalette(vm, f)
    val key = f.tmdbType + ":" + f.tmdbId
    val videos = remember(vm.trailerCache[key], f.id, f.media) {
        playableVideos(f.media?.videos ?: vm.trailerCache[key] ?: Edition.demoVideos(f))
    }
    Box(Modifier.fillMaxSize().background(movieGradient(p))) {
        Column(Modifier.fillMaxSize()) {
            DetailPageBar("视频 / 剧照", p) { vm.back() }
            if (videos.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    EText("暂无可播放的预告片", 14, 22, MovieTextMuted, maxLines = 1)
                }
            } else {
                LazyColumn(
                    Modifier.fillMaxSize().navigationBarsPadding(),
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 36.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    item { EText("全部 ${videos.size} 个", 12, 18, MovieTextMuted, maxLines = 1) }
                    itemsIndexed(videos, key = { _, v -> v.key }, contentType = { _, _ -> "video" }) { index, video ->
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            VideoCard(
                                f, video, p, primary = index == 0, duration = vm.trailerDurations[video.key],
                                modifier = Modifier.fillMaxWidth().aspectRatio(260f / 146f)
                            ) { openTrailerFullscreen(vm, f, video) }
                            EText(videoDisplayTitle(f, video), 14, 22, MovieTextPrimary, FontWeight.Medium, maxLines = 2)
                            EText(videoMetaLine(f, video), 12, 18, MovieTextMuted, maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}
