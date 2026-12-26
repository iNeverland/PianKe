package com.pianke.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MovieDesignTest {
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

    @Test fun onlyRealYouTubeEntriesArePlayableAndOfficialTrailerWins() {
        val videos = listOf(
            FilmVideo(key = "openingcred", site = "YouTube", type = "Opening Credits", official = true, language = "en", name = "Credits", size = 1080, publishedAt = "2020-06-28"),
            FilmVideo(key = "teaserkey12", site = "YouTube", type = "Teaser", official = true, language = "en", name = "Date", size = 1080, publishedAt = "2017-10-04"),
            FilmVideo(key = "trailerkey1", site = "YouTube", type = "Trailer", official = true, language = "en", name = "Official", size = 1080, publishedAt = "2017-03-01"),
            FilmVideo(key = "trailerkey1", site = "YouTube", type = "Trailer", official = true, language = "zh-CN", name = "官方", size = 1080, publishedAt = "2017-04-01"),
            FilmVideo(key = "not Youtube", site = "Vimeo", type = "Trailer", official = true),
            FilmVideo(key = "x", site = "YouTube", type = "Trailer", official = true)
        )
        val ordered = playableVideos(videos)
        assertEquals(listOf("trailerkey1", "teaserkey12"), ordered.map { it.key })
        assertEquals("zh-CN", primaryVideo(videos)?.language)
        assertEquals("预告片", videoTypeLabel("Trailer"))
        assertEquals("先导预告", videoTypeLabel("Teaser"))
        assertEquals("幕后花絮", videoTypeLabel("Behind the Scenes"))
        assertNull(primaryVideo(videos.filter { it.site == "Vimeo" }))
        assertTrue(playableVideos(emptyList()).isEmpty())
        assertFalse(videoWatchUrl(FilmVideo(key = "abc12345", site = "YouTube")).isBlank())
        assertEquals("暗黑 · 官方预告片",
            videoDisplayTitle(Film(title = "暗黑"), FilmVideo(type = "Trailer", official = true)))
    }

    @Test fun clipsAndMissingTrailersDoNotCreateCards() {
        val clip = FilmVideo(key = "abcdefghijk", site = "YouTube", type = "Clip")
        assertTrue(playableVideos(listOf(clip, clip.copy(type = "Featurette"),
            clip.copy(type = "Trailer", key = "short"), clip.copy(type = ""))).isEmpty())
        val credit = CastCredit("主演甲", "主演", "portrait.jpg")
        val film = Film(actors = "主演甲", media = FilmMedia(listOf(credit), emptyList()))
        assertEquals(listOf(credit), filmCast(film))
        assertTrue(film.copy(status = "在看").media!!.videos.isEmpty())
    }

    @Test fun trailerClockAndMediaCountUseStableFormatting() {
        assertEquals("00:00", trailerClock(0))
        assertEquals("00:12", trailerClock(12_900))
        assertEquals("01:05", trailerClock(65_000))
        assertEquals("全部 3 个", mediaCountLabel(3))
    }

    @Test fun seekingClampsFingerPositionToTheTrack() {
        assertEquals(0L, trailerSeekMs(-12f, 200f, 5000L))
        assertEquals(2500L, trailerSeekMs(100f, 200f, 5000L))
        assertEquals(5000L, trailerSeekMs(250f, 200f, 5000L))
        assertEquals(0L, trailerSeekMs(100f, 0f, 5000L))
        assertEquals(0L, trailerSeekMs(100f, 100f, 0L))
    }

    @Test fun bundledDebugClipIsAcceptedButHasNoExternalLink() {
        val clip = FilmVideo(key = "demo_trailer.html", site = "Asset", type = "Trailer", official = true, language = "zh-CN")
        assertEquals(listOf(clip), playableVideos(listOf(clip, clip.copy(key = "other.html"))))
        assertEquals("", videoWatchUrl(clip))
    }
}
