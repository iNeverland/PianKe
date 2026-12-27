package com.pianke.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale
import coil.compose.rememberAsyncImagePainter

internal data class Gallery(
    val credits: List<CastCredit>,
    val stills: List<String>
)

internal val Film.mediaRoute: String?
    get() {
        if (tmdbId <= 0 || tmdbType !in setOf("movie", "tv")) return null
        val season = media?.season?.takeIf { tmdbType == "tv" && it in 0..9999 }
        return "$tmdbType/$tmdbId?videos=0" + (season?.let { "&season=$it" } ?: "")
    }

internal fun Film.galleryWith(remote: Gallery?): Gallery {
    // Keep curated, record-specific credits and protected photos when present.
    val credits = when {
        !media?.credits.isNullOrEmpty() -> filmCast(this).map { credit ->
            if (credit.photo.isNotEmpty()) credit else {
                val photo = remote?.credits?.find { it.name == credit.name }?.photo.orEmpty()
                credit.copy(photo = photo)
            }
        }
        remote != null && remote.credits.isNotEmpty() -> remote.credits
        else -> filmCast(this)
    }
    return Gallery(credits, remote?.stills.orEmpty())
}

@Composable
internal fun rememberGallery(vm: PianKe, film: Film): Gallery {
    val route = film.mediaRoute
    val remote = route?.let { vm.details.gallery(it) }
    LaunchedEffect(route, film.id, vm.session?.id) { vm.loadGallery(film) }
    return remember(film, remote) { film.galleryWith(remote) }
}

// Create painters above the lazy list. The cards reuse these requests even mid-download.
@Composable
internal fun rememberPortrait(vm: PianKe, source: String): Painter? {
    if (source.isBlank()) return null
    val catalog = source.startsWith("profile:")
    val cloud = vm.session
    val request = remember(source, cloud) {
        if (catalog) vm.api.artwork(source)
        else cloud?.let { imageRequest(vm.app, it, source, ArtSize.Backdrop)?.newBuilder()?.size(360, 432)?.build() }
    }
    return rememberAsyncImagePainter(request, if (catalog) vm.api.posters else vm.cloudImages,
        contentScale = ContentScale.Crop)
}
