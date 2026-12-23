package com.pianke.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BackdropTintTest {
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
