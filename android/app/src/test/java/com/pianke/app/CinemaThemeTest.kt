package com.pianke.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CinemaThemeTest {
    @Test fun darkHeaderKeepsBrightArtworkBehindLightText() {
        val canvas = DarkCinemaColors.surface
        val bright = homeHeaderColor(Color.White, canvas, dark = true)
        assertTrue(bright.luminance() > canvas.luminance())
        assertTrue((MovieTextPrimary.luminance() + .05f) / (bright.luminance() + .05f) >= 4.5f)
        assertEquals(Color.White, homeHeaderColor(Color.White, Color.White, dark = false))
    }

    @Test fun dockKeepsPulsoMotionForBothSelectionStates() {
        for ((normal, selected) in listOf(
            UiIcon.Clapperboard to UiIcon.ClapperboardFilled,
            UiIcon.TvMinimalPlay to UiIcon.TvMinimalPlayFilled,
            UiIcon.BookOpen to UiIcon.BookOpenFilled,
            UiIcon.UserRound to UiIcon.UserRoundFilled
        )) {
            assertEquals(normal.spec.key, selected.spec.key)
            assertTrue(!normal.solid && selected.solid)
            assertTrue(normal.spec.duration(false) > 0f)
            assertTrue(selected.spec.duration(true) > 0f)
        }
    }

    @Test fun posterGridAdaptsToWidthAndFontScale() {
        assertEquals(2, posterColumns(300f, 1f))
        assertEquals(3, posterColumns(360f, 1f))
        assertEquals(2, posterColumns(360f, 1.3f))
        assertEquals(4, posterColumns(600f, 1f))
        assertEquals(6, posterColumns(840f, 1f))
    }

    @Test fun brandTintsFollowTheTheme() {
        assertEquals(Color(0xFFEF7800),LightCinemaColors.primary)
        assertEquals(Color(0xFFFF912A),DarkCinemaColors.primary)
        assertEquals(Color(0xFFEDEDED).copy(alpha = .60f),selectedTabBackground(dark = false))
        assertEquals(Color(0xFFEDEDED).copy(alpha = .10f),selectedTabBackground(dark = true))
        assertEquals(Color.White,filledButtonContent)
        for (scheme in listOf(LightCinemaColors,DarkCinemaColors)) with(scheme) {
            assertEquals(primary.copy(alpha = .10f),primaryContainer)
            assertEquals(primaryContainer,secondaryContainer)
        }
    }

    @Test fun smallTextContrastInBothThemes() {
        fun check(foreground: Color, background: Color) {
            val a = foreground.luminance() + .05f
            val b = background.luminance() + .05f
            val ratio = maxOf(a,b) / minOf(a,b)
            assertTrue("Contrast $ratio for $foreground on $background",ratio >= 4.5f)
        }
        check(LightCinemaColors.onPrimaryContainer,selectedTabBackground(dark = false))
        check(DarkCinemaColors.onPrimaryContainer,selectedTabBackground(dark = true).compositeOver(DarkCinemaColors.surfaceContainerHigh))
        for (scheme in listOf(LightCinemaColors,DarkCinemaColors)) with(scheme) {
            check(onPrimary,primary)
            check(onError,error)
            for (background in listOf(surface,surfaceContainer,surfaceContainerHigh,surfaceContainerHighest)) {
                check(onPrimaryContainer,background)
                check(onPrimaryContainer,primaryContainer.compositeOver(background))
                check(onSecondaryContainer,secondaryContainer.compositeOver(background))
                check(onSurface,background)
                check(onSurfaceVariant,background)
            }
        }
    }
}
