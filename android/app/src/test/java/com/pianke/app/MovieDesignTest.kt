package com.pianke.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONArray
import org.json.JSONObject

class MovieDesignTest {
    @Test fun backgroundCanArriveFirstButNeverReplaceThePoster() {
        val film = Film(id = "film", poster = "poster", landscape = "backdrop")
        val colors = mutableMapOf(film.backdropTintKey to Color.Blue)
        assertEquals(Color.Blue, film.detailTint(colors))
        colors[film.posterTintKey] = Color.Red
        colors[film.backdropTintKey] = Color.Green
        assertEquals(Color.Red, film.detailTint(colors))
        assertEquals(Color.Green, film.copy(poster = "").detailTint(colors))
        assertEquals(Color.Green, film.copy(poster = "replacement").detailTint(colors))
        assertNull(film.copy(poster = "", landscape = "").detailTint(colors))
    }

    @Test fun galleriesValidatePathsAndCapStillsWithoutRequiringVideo() {
        val raw = JSONObject().put("stills", JSONArray(
            listOf("https://invalid.test/x.jpg", "/../x.jpg", "/1.jpg") + (1..15).map { "/$it.jpg" }
        )).put("credits", JSONArray("""[{"name":"A","profile":"/head.jpg"},{"name":"B","profile":"bad"}]"""))
        val gallery = raw.gallery()
        assertEquals(10, gallery.stills.size)
        assertEquals((1..10).map { "still:/$it.jpg" }, gallery.stills)
        assertEquals(listOf("profile:/head.jpg", ""), gallery.credits.map { it.photo })
    }

    @Test fun seasonalGalleriesKeepProtectedPhotosAndOnlyRequestImages() {
        val stored = listOf(CastCredit("A", "主演", "protected"), CastCredit("B", "主演"))
        val film = Film(tmdbId = 42, tmdbType = "tv", media = FilmMedia(stored, 2))
        assertEquals("tv/42?videos=0&season=2", film.mediaRoute)
        assertEquals("tv/42?videos=0", film.copy(media = null).mediaRoute)
        assertNull(film.copy(tmdbId = 0).mediaRoute)
        val remote = Gallery(listOf(CastCredit("A", "", "profile:/a.jpg"), CastCredit("B", "", "profile:/b.jpg")),
            listOf("still:/1.jpg"))
        val combined = film.galleryWith(remote)
        assertEquals(listOf("protected", "profile:/b.jpg"), combined.credits.map { it.photo })
        assertEquals(listOf("still:/1.jpg"), combined.stills)
        assertTrue(film.galleryWith(null).stills.isEmpty())
    }

    @Test fun statusColorsMatchDesktopAndKeepLabelsReadable() {
        assertEquals(Color(0xFF40BCF4), movieStatusColor("想看"))
        assertEquals(Color(0xFFEF7800), movieStatusColor("在看"))
        assertEquals(Color(0xFF68DFAF), movieStatusColor("已看完"))
        for (status in states) {
            val contrast = (movieStatusColor(status).luminance() + .05f) / (MovieOnStatus.luminance() + .05f)
            assertTrue(contrast >= 4.5f)
        }
    }

    @Test fun paletteStaysDarkAndKeepsThePosterHue() {
        val palette = moviePalette(neutralBackdropTint)
        assertTrue(palette.backdrop1.green > palette.backdrop1.red)
        assertTrue(palette.backdrop1.blue > palette.backdrop1.red)
        // All backgrounds stay dark enough for the fixed light text.
        for (color in listOf(palette.backdrop1, palette.backdrop2, palette.backdrop3,
            palette.backdrop4, palette.backdrop5, palette.surface, palette.surface2, palette.surface3)) {
            val max = maxOf(color.red, color.green, color.blue)
            assertTrue("background too bright: $color", max <= .47f)
        }
        val warm = moviePalette(androidx.compose.ui.graphics.Color(0xFFA8593C))
        assertTrue(warm.backdrop1.red > warm.backdrop1.blue)
    }

    @Test fun statusLineUsesLatestCompletionLogOnly() {
        val film = Film(id = "f", title = "测试", status = "已看完")
        val logs = listOf(
            Entry(movie = "f", day = "2026-01-01", text = FINISHED),
            Entry(movie = "f", day = "2026-12-22", text = FINISHED),
            Entry(movie = "other", day = "2026-12-25", text = FINISHED),
            Entry(movie = "f", day = "2026-12-24", text = "手写记录")
        )
        assertEquals("已看完 · 2026-12-22", detailStatusLine(film, logs))
        assertEquals("已看完", detailStatusLine(film, emptyList()))
        assertEquals("在看 · 第 6 集", detailStatusLine(film.copy(status = "在看", ep = 6, total = 12, type = "剧集"), logs))
        assertEquals("想看", detailStatusLine(film.copy(status = "想看"), logs))
    }

    @Test fun metaLinesCombineRealFieldsAndSkipBlanks() {
        val film = Film(title = "暗黑", original = "Dark", type = "剧集", release = "2017-12-01",
            country = "德国", genre = "犯罪 / 剧情", total = 26, runtime = 60)
        assertEquals("Dark · 2017", detailSubtitle(film))
        assertEquals("德国 · 犯罪 / 剧情", detailGenreLine(film))
        assertEquals("剧集 · 共 26 集", detailMetaLine(film))
        assertEquals("电影 · 118 分钟", detailMetaLine(film.copy(type = "电影", total = 0, runtime = 118)))
        assertEquals("电影详情", detailPageTitle(film.copy(type = "电影")))
        assertEquals("8.4", detailRatingText(8.4))
    }

    @Test fun castSplitsBothChineseAndSlashSeparatorsAndKeepsRoles() {
        val film = Film(director = "巴兰·博·奥达尔、扬特耶·弗里泽", actors = "路易斯·霍夫曼 / 伊藤遥")
        val cast = filmCast(film)
        assertEquals(4, cast.size)
        assertEquals(CastCredit("巴兰·博·奥达尔", "导演"), cast[0])
        assertEquals(CastCredit("路易斯·霍夫曼", "主演"), cast[2])
        assertEquals("巴奥", castInitials("巴兰·博·奥达尔"))
        assertEquals("BO", castInitials("Baran bo Odar"))
        assertEquals("LH", castInitials("Louis Hofmann"))
        assertTrue(filmCast(Film()).isEmpty())
    }

    @Test fun oldVideoMetadataDoesNotProduceStills() {
        val raw = JSONObject("""{"videos":[{"site":"YouTube","type":"Trailer","official":true,"key":"abcdefghijk"}]}""")
        assertTrue(raw.gallery().stills.isEmpty())
        assertEquals("全部 3 张", stillCountLabel(3))
    }

    @Test fun editingStatusPreservesCastPhotos() {
        val credit = CastCredit("主演甲", "主演", "portrait.jpg")
        val film = Film(actors = "主演甲", media = FilmMedia(listOf(credit)))
        assertEquals(listOf(credit), filmCast(film.copy(status = "在看")))
    }
}
