package com.pianke.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BackdropTintTest {
    @Test fun postersKeepBrightAndDarkColoursSurroundedByGrey() {
        val grey = IntArray(100) { 0xff868686.toInt() }
        val blue = posterTint(grey + IntArray(10) { 0xff006aff.toInt() })!!
        assertTrue(blue.blue > blue.green && blue.green > blue.red)
        val amber = posterTint(grey + IntArray(12) { 0xff281803.toInt() })!!
        assertTrue(amber.red > amber.green && amber.green > amber.blue)
    }

    @Test fun dominantHueSurvivesOppositeAccentAndMonochromeStaysNeutral() {
        val pixels = IntArray(70) { 0xff00ffff.toInt() } + IntArray(30) { 0xffff0000.toInt() }
        val cyan = posterTint(pixels)!!
        assertTrue(cyan.green > cyan.red && cyan.blue > cyan.red)
        val grey = moviePalette(posterTint(IntArray(32) { 0xff808080.toInt() })!!).backdrop3
        assertEquals(grey.red, grey.green)
        assertEquals(grey.green, grey.blue)
        assertEquals(null, posterTint(intArrayOf(0x00ff0000)))
    }

    @Test fun tintKeepsTheBackdropHue() {
        val teal = backdropTint(IntArray(32) { 0xFF2E7670.toInt() })
        assertTrue(teal.green > teal.red + .2f)
        assertTrue(teal.blue > teal.red + .2f)
        assertTrue(teal.green - teal.red > teal.green - teal.blue)

        val warm = backdropTint(IntArray(32) { 0xFFA8593C.toInt() })
        assertTrue(warm.red > warm.green + .15f)
        assertTrue(warm.green > warm.blue + .05f)
    }

    @Test fun blankOrClippedSamplesUseNeutralFallback() {
        assertEquals(neutralBackdropTint, backdropTint(IntArray(0)))
        assertEquals(neutralBackdropTint, backdropTint(IntArray(16) { 0xFF000000.toInt() }))
        assertEquals(neutralBackdropTint, backdropTint(IntArray(16) { 0xFFFFFFFF.toInt() }))
    }
}
