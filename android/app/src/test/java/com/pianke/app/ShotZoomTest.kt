package com.pianke.app

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.unit.IntSize
import org.junit.Assert.assertEquals
import org.junit.Test

class ShotZoomTest {
    @Test fun landscapeShotKeepsFocusAndClampsPanToPhoto() {
        val zoom = ShotZoom(IntSize(1000,1800),2f)
        assertEquals(650,zoom.bottomGap)
        zoom.transform(Offset(750f,900f),2f)
        assertEquals(Offset(-250f,0f),zoom.offset)
        assertEquals(400,zoom.bottomGap)
        zoom.transform(Offset.Zero,1f,Offset(2000f,2000f))
        assertEquals(Offset(500f,0f),zoom.offset)
    }

    @Test fun portraitShotBoundsAndReset() {
        val zoom = ShotZoom(IntSize(1000,1000),.5f)
        zoom.transform(Offset(500f,500f),10f,Offset(-3000f,3000f))
        assertEquals(5f,zoom.scale,0f)
        assertEquals(Offset(-750f,2000f),zoom.offset)
        zoom.transform(Offset(100f,250f),.05f)
        assertEquals(1f,zoom.scale,0f)
        assertEquals(Offset.Zero,zoom.offset)
        assertEquals(0,zoom.bottomGap)
    }
}
