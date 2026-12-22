package com.pianke.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class CinemaThemeTest {
    @Test fun smallTextContrastInBothThemes() {
        fun check(foreground: Color, background: Color, minimum: Float = 4.5f) {
            val a = foreground.luminance() + .05f
            val b = background.luminance() + .05f
            val ratio = maxOf(a,b) / minOf(a,b)
            assertTrue("Contrast $ratio for $foreground on $background",ratio >= minimum)
        }
        for (scheme in listOf(LightCinemaColors,DarkCinemaColors)) with(scheme) {
            check(onPrimary,primary)
            check(primary,primaryContainer)
            check(onPrimaryContainer,primaryContainer)
            check(onSecondaryContainer,secondaryContainer)
            check(onError,error)
            check(onTertiary,tertiary,3f) // Floating action button icon
            for (background in listOf(surface,surfaceContainer)) {
                check(primary,background)
                check(onSurface,background)
                check(onSurfaceVariant,background)
            }
        }
    }
}
