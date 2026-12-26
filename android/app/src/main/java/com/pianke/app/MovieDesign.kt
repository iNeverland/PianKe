package com.pianke.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Colour language of the redesigned film pages. The detail page and the dark
 * editor sample a seed colour from the poster and turn it into this restrained
 * dark palette. The fixed accent and text colours mirror PianKe / Color (Dark).
 */
internal val MovieGold = Color(0xFFE8BE5A)
internal val MovieAccent = Color(0xFFFF4F00)
internal val MovieAccentText = Color(0xFFFF9D77)
internal val MovieTextPrimary = Color(0xFFF7F7F8)
internal val MovieTextSecondary = Color(0xFFC3C3CA)
internal val MovieTextMuted = Color(0xFFA5A5AE)
internal val MovieOnBright = Color(0xFF121212)
internal val MovieOnAccent = Color(0xFFFFFFFF)
internal val MovieScrim = Color(0xFF101821)

// Match the desktop --status-* and --on-accent tokens in src/index.css.
internal val MovieOnStatus = Color(0xFF12100C)
internal fun movieStatusColor(status: String): Color = when (status) {
    "在看" -> Color(0xFFEF7800)
    "已看完" -> Color(0xFF68DFAF)
    else -> Color(0xFF40BCF4)
}

// Soft but clearly visible lift for white inputs on PianKe's white/off-white pages.
internal val InputShadowColor = Color(0x3D182230)
internal val InputShadowElevation = 12.dp

internal val LightInk = Color(0xFF242426)
internal val LightBody = Color(0xFF424247)
internal val LightMuted = Color(0xFF58585E)
internal val LightAccentText = Color(0xFF9C3100)
internal val LightAccentSoft = Color(0xFFFFECE4)
internal val LightBorder = Color(0xFFD9D9DD)
internal val LightSurface = Color(0xFFEFEFF1)
internal val LightCard = Color(0xFFFFFFFF)
internal val PageLight = Color(0xFFF7F7F8)

internal data class MoviePalette(
    val backdrop1: Color,
    val backdrop2: Color,
    val backdrop3: Color,
    val backdrop4: Color,
    val backdrop5: Color,
    val surface: Color,
    val surface2: Color,
    val surface3: Color,
    val borderSoft: Color,
    val deep: Color,
    val glow: Color,
    val highlight: Color,
)

private data class MovieHsv(val hue: Float, val saturation: Float, val value: Float)

private fun movieRgbToHsv(color: Color): MovieHsv {
    val r = color.red; val g = color.green; val b = color.blue
    val high = max(r, max(g, b)); val low = min(r, min(g, b))
    val delta = high - low
    val hue = when {
        delta == 0f -> 0f
        high == r -> (((g - b) / delta) % 6f + 6f) % 6f
        high == g -> (b - r) / delta + 2f
        else -> (r - g) / delta + 4f
    } / 6f
    return MovieHsv(hue, if (high == 0f) 0f else delta / high, high)
}

private fun movieHsvColor(hue: Float, saturation: Float, value: Float): Color {
    val h = ((hue % 1f) + 1f) % 1f
    val s = saturation.coerceIn(0f, 1f); val v = value.coerceIn(0f, 1f)
    val sector = h * 6f
    val chroma = v * s
    val second = chroma * (1f - abs(sector % 2f - 1f))
    val (r, g, b) = when (sector.toInt()) {
        0 -> Triple(chroma, second, 0f)
        1 -> Triple(second, chroma, 0f)
        2 -> Triple(0f, chroma, second)
        3 -> Triple(0f, second, chroma)
        4 -> Triple(second, 0f, chroma)
        else -> Triple(chroma, 0f, second)
    }
    val lift = v - chroma
    return Color(r + lift, g + lift, b + lift, 1f)
}

/**
 * Turn any poster's representative colour into a dark, readable movie theme.
 * Saturation and brightness are deliberately bounded so a vivid poster still
 * produces a calm background and WCAG-friendly light text.
 */
internal fun moviePalette(seed: Color): MoviePalette {
    val hsv = movieRgbToHsv(seed)
    val hue = hsv.hue
    val sat = hsv.saturation.coerceIn(.18f, .38f)
    val value = hsv.value.coerceIn(.30f, .46f)
    fun tone(satFactor: Float, valueFactor: Float, maxSat: Float = .72f) =
        movieHsvColor(hue, (sat * satFactor).coerceAtMost(maxSat), value * valueFactor)
    val backdrop2 = tone(1.02f, .76f)
    val backdrop5 = tone(1.25f, .32f)
    return MoviePalette(
        backdrop1 = tone(1f, 1f),
        backdrop2 = backdrop2,
        backdrop3 = tone(1.3f, .68f),
        backdrop4 = tone(1.34f, .43f),
        backdrop5 = backdrop5,
        surface = tone(.78f, .51f),
        surface2 = backdrop2,
        surface3 = tone(.9f, .62f),
        borderSoft = tone(.95f, .72f),
        deep = backdrop5,
        glow = movieHsvColor(hue, (sat * .3f).coerceAtMost(.25f), .65f),
        highlight = movieHsvColor(hue, (sat * .2f).coerceAtMost(.2f), .8f),
    )
}

internal fun detailPageTitle(f: Film): String = f.type.trim().ifBlank { "影片" } + "详情"

internal fun detailRatingText(value: Double): String = String.format(Locale.ROOT, "%.1f", value)

internal fun detailMetaLine(f: Film): String {
    val type = f.type.ifBlank { "影视" }
    return when {
        f.total > 0 -> "$type · 共 ${f.total} ${f.unit}"
        f.runtime > 0 -> "$type · ${f.runtime} 分钟"
        else -> type
    }
}

internal fun detailSubtitle(f: Film): String =
    listOf(f.original, f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · ")

internal fun detailGenreLine(f: Film): String =
    listOf(f.country, f.genre).filter { it.isNotBlank() }.joinToString(" · ")

/** "已看完 · 2026-12-22" uses the latest real completion log; no invented date. */
internal fun detailStatusLine(f: Film, logs: List<Entry>): String = when (f.status) {
    "已看完" -> {
        val day = logs.asSequence().filter { it.movie == f.id && it.text == FINISHED }
            .maxByOrNull { it.moment }?.day?.takeIf { it.isNotBlank() }
        if (day == null) "已看完" else "已看完 · $day"
    }
    "在看" -> if (f.ep > 0) "在看 · 第 ${f.ep} ${f.unit}" else "在看"
    else -> f.status.ifBlank { "想看" }
}

internal fun splitCreditNames(raw: String): List<String> =
    raw.split(Regex("""\s*(?:、|/|,|，|\|)\s*""")).map { it.trim() }.filter { it.isNotBlank() }

internal fun filmCast(f: Film): List<CastCredit> {
    val credits = f.media?.credits.orEmpty()
    if (credits.isNotEmpty()) {
        val missingDirectors = if (credits.any { it.role == "导演" || it.role == "主创" }) emptyList()
            else splitCreditNames(f.director).distinct().filter { name -> credits.none { it.name == name } }
        return credits + missingDirectors.map { CastCredit(it, "导演") }
    }
    val roles = LinkedHashMap<String, MutableList<String>>()
    for (name in splitCreditNames(f.director)) {
        val list = roles.getOrPut(name) { mutableListOf() }
        if ("导演" !in list) list += "导演"
    }
    for (name in splitCreditNames(f.actors)) {
        val list = roles.getOrPut(name) { mutableListOf() }
        if ("主演" !in list) list += "主演"
    }
    return roles.map { (name, values) -> CastCredit(name, values.joinToString(" / ")) }
}

internal fun castInitials(name: String): String {
    val latinWords = Regex("[A-Za-z]+").findAll(name).map { it.value }.toList()
    val hasCjk = name.any { it.code >= 0x3400 }
    if (latinWords.isNotEmpty() && !hasCjk) {
        val text = if (latinWords.size == 1) latinWords[0].take(2) else
            latinWords.first().take(1) + latinWords.last().take(1)
        return text.uppercase(Locale.ROOT)
    }
    val parts = name.trim().split(Regex("""[\s·•・.．\-]+""")).filter { it.isNotBlank() }
    if (parts.size >= 2) return parts.first().take(1) + parts.last().take(1)
    return name.trim().take(2).uppercase(Locale.ROOT)
}

internal fun videoTypeLabel(type: String): String = when (type.trim().lowercase(Locale.ROOT)) {
    "trailer" -> "预告片"
    "teaser" -> "先导预告"
    "clip" -> "片段"
    "featurette" -> "幕后花絮"
    "behind the scenes" -> "幕后花絮"
    "interview" -> "采访"
    "bloopers" -> "花絮"
    "opening credits" -> "片头"
    "recap" -> "回顾"
    "" -> "预告片"
    else -> type.trim()
}

internal fun videoTypeRank(type: String): Int = when (type.trim().lowercase(Locale.ROOT)) {
    "trailer" -> 0
    "teaser" -> 1
    "clip" -> 2
    "featurette" -> 3
    "behind the scenes" -> 4
    "interview" -> 5
    "bloopers" -> 6
    "opening credits" -> 7
    else -> 8
}

private val youtubeKeyPattern = Regex("^[A-Za-z0-9_-]{11}$")

/** Only real, embeddable YouTube entries (and the debug build's bundled clip) reach the player. */
internal fun playableVideos(videos: List<FilmVideo>): List<FilmVideo> =
    videos.filter {
        (it.site.equals("YouTube", ignoreCase = true) && youtubeKeyPattern.matches(it.key) && videoTypeRank(it.type) <= 1) ||
            (Edition.hasExamples && it.site.equals("Asset", ignoreCase = true) && it.key == "demo_trailer.html")
    }
        .sortedWith(compareBy<FilmVideo>({ !it.official }, { videoTypeRank(it.type) },
            { if (it.language.startsWith("zh")) 0 else if (it.language.startsWith("en")) 1 else 2 })
            .thenByDescending { it.publishedAt })
        .distinctBy { it.key }

internal fun primaryVideo(videos: List<FilmVideo>): FilmVideo? = playableVideos(videos).firstOrNull()

internal fun videoDisplayTitle(f: Film, video: FilmVideo): String {
    val label = videoTypeLabel(video.type)
    return f.title + " · " + if (video.official) "官方$label" else label
}

internal fun videoMetaLine(f: Film, video: FilmVideo): String =
    listOf(f.original, f.release.take(4), f.type, videoTypeLabel(video.type))
        .filter { it.isNotBlank() }.joinToString(" · ")

internal fun videoWatchUrl(video: FilmVideo): String = when {
    video.site.equals("Asset", ignoreCase = true) -> ""
    video.site.equals("YouTube", ignoreCase = true) -> "https://www.youtube.com/watch?v=${video.key}"
    video.site.equals("Vimeo", ignoreCase = true) -> "https://vimeo.com/${video.key}"
    else -> "https://www.youtube.com/watch?v=${video.key}"
}

internal fun videoEmbedUrl(video: FilmVideo): String = when {
    video.site.equals("YouTube", ignoreCase = true) -> "https://www.youtube.com/embed/${video.key}"
    video.site.equals("Vimeo", ignoreCase = true) -> "https://player.vimeo.com/video/${video.key}"
    else -> ""
}

internal fun trailerClock(millis: Long): String {
    val seconds = (millis.coerceAtLeast(0) / 1000)
    return String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
}

internal fun mediaCountLabel(count: Int): String = "全部 $count 个"

/** Trailers always open straight into the full-screen landscape player. */
internal fun openTrailerFullscreen(vm: PianKe, film: Film, video: FilmVideo) {
    if (vm.current.name != "预告片") vm.show("预告片", film.id, video = video)
}
