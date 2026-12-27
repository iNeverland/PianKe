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
    val tint = f.detailTint(vm.detailTints) ?: neutralBackdropTint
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
    val cast = rememberGallery(vm, f).credits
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
                    items(cast.chunked(2), contentType = { "cast-row" }) { pair ->
                        Row(
                            Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            pair.forEach { credit ->
                                CastCard(credit, p, Modifier.weight(1f).fillMaxHeight())
                            }
                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CastCard(credit: CastCredit, p: MoviePalette, modifier: Modifier) {
    val shape = RoundedCornerShape(16.dp)
    Column(modifier.clip(shape).background(p.surface).border(1.dp, p.borderSoft, shape)) {
        Box(
            Modifier.fillMaxWidth().aspectRatio(4f / 5f)
                .background(Brush.verticalGradient(listOf(p.surface2, p.backdrop4))),
            contentAlignment = Alignment.Center
        ) {
            EText(castInitials(credit.name), 32, 42, MovieGold, FontWeight.Bold, maxLines = 1)
            if (credit.photo.isNotBlank()) {
                Art(credit.photo, Modifier.matchParentSize(), size = ArtSize.Backdrop)
            }
        }
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            EText(credit.name, 16, 24, MovieTextPrimary, FontWeight.Medium, maxLines = 2)
            EText(credit.role, 12, 18, MovieTextSecondary, maxLines = 2)
        }
    }
}

@Composable
fun FilmStillsPage(vm: PianKe, f: Film) {
    val p = detailPagePalette(vm, f)
    val gallery = rememberGallery(vm, f)
    Box(Modifier.fillMaxSize().background(movieGradient(p))) {
        Column(Modifier.fillMaxSize()) {
            DetailPageBar("剧照", p) { vm.back() }
            if (gallery.stills.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    EText("暂无剧照", 14, 22, MovieTextMuted, maxLines = 1)
                }
            } else {
                LazyColumn(
                    Modifier.fillMaxSize().navigationBarsPadding(),
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 36.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    itemsIndexed(gallery.stills, key = { _, source -> source }) { index, _ ->
                        StillCard(vm, gallery.stills, index, p, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
                    }
                }
            }
        }
    }
}
