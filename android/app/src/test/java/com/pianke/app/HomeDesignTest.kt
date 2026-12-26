package com.pianke.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HomeDesignTest {
    private val film = Film(id = "a", title = "测试影片", status = "在看", ep = 7, total = 8, runtime = 118, poster = "poster")
    private val stills = listOf(Photo(movie = "other", image = "other-shot"), Photo(movie = "a", image = "mine"))

    @Test fun heroPrefersChosenCoverThenMetadataLandscape() {
        assertEquals("custom", homeHeroSource(film.copy(custom = "custom", landscape = "landscape", fallback = "fallback"), stills))
        assertEquals("landscape", homeHeroSource(film.copy(landscape = "landscape", fallback = "fallback"), stills))
    }

    @Test fun heroFallsBackFromWallToStillToPoster() {
        assertEquals("fallback", homeHeroSource(film.copy(fallback = "fallback"), stills))
        assertEquals("mine", homeHeroSource(film, stills))
        assertEquals("poster", homeHeroSource(film, emptyList()))
        assertEquals("", homeHeroSource(film.copy(poster = ""), emptyList()))
    }

    @Test fun recentCoverPrefersScreenshotOverWallpaper() {
        assertEquals("mine", homeRecentSource(film.copy(landscape = "landscape"), stills))
        assertEquals("landscape", homeRecentSource(film.copy(landscape = "landscape"), emptyList()))
    }

    @Test fun recentProgressUsesEpisodesOrRuntime() {
        assertEquals("已看 7 / 8 集", homeProgressText(film))
        assertEquals(.875f, homeProgressFraction(film), .0001f)
        assertEquals("已看 118 分钟", homeProgressText(film.copy(total = 0, ep = 0, status = "已看完")))
        assertEquals(1f, homeProgressFraction(film.copy(total = 0, ep = 0, status = "已看完")), .0001f)
        assertTrue(homeProgressText(film.copy(total = 0, runtime = 0, status = "想看")) == "想看")
    }

    @Test fun ratingFilterUsesEvenThresholdsFromTwoToTen() {
        assertEquals(listOf("不限", "2", "4", "6", "8", "10"), homeRatingOptions)
        assertEquals(listOf(0, 2, 4, 6, 8, 10), homeRatingOptions.indices.map(::homeRatingThreshold))
    }
}
