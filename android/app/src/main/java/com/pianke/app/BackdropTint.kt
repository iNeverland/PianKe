package com.pianke.app

import android.graphics.Bitmap
import androidx.core.graphics.get
import androidx.compose.ui.graphics.Color
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

internal val neutralBackdropTint = Color(0xFF4F6462)

// Sample the backdrop sparsely and derive a representative mid-tone from it.
// Near-black shadows and clipped highlights are ignored, saturated pixels get
// more say, and hue is averaged on a circle so it never crosses through grey.
internal fun backdropTint(bitmap: Bitmap): Color {
    val width = bitmap.width
    val height = bitmap.height
    if (width <= 0 || height <= 0) return neutralBackdropTint
    // Coil may hand us a Config#HARDWARE bitmap, which does not allow getPixel().
    val readable = if (bitmap.config == Bitmap.Config.HARDWARE) {
        bitmap.copy(Bitmap.Config.ARGB_8888,false) ?: return neutralBackdropTint
    } else bitmap
    try {
        // Keep the sample count bounded even for panoramic or very tall artwork.
        val stepX = max(1, max(min(width, height) / 36, width / 96))
        val stepY = max(1, max(min(width, height) / 36, height / 96))
        val columns = (width + stepX - 1 - stepX / 2) / stepX
        val rows = (height + stepY - 1 - stepY / 2) / stepY
        val samples = IntArray(columns * rows)
        var index = 0
        for (y in stepY / 2 until height step stepY) {
            for (x in stepX / 2 until width step stepX) {
                samples[index++] = readable[x, y]
            }
        }
        return backdropTint(samples)
    } finally {
        if (readable !== bitmap) readable.recycle()
    }
}

internal fun backdropTint(samples: IntArray): Color {
    var hueX = 0f
    var hueY = 0f
    var saturationSum = 0f
    var valueSum = 0f
    var total = 0f
    for (pixel in samples) {
        if ((pixel ushr 24) < 128) continue
        val r = ((pixel shr 16) and 0xFF) / 255f
        val g = ((pixel shr 8) and 0xFF) / 255f
        val b = (pixel and 0xFF) / 255f
        val high = max(r,max(g,b))
        val low = min(r,min(g,b))
        if (high < .16f || high > .94f) continue
        val delta = high - low
        val saturation = if (high > 0f) delta / high else 0f
        val weight = .4f + saturation * 1.6f
        val hue = when {
            delta == 0f -> 0f
            high == r -> (((g - b) / delta) % 6f + 6f) % 6f
            high == g -> (b - r) / delta + 2f
            else -> (r - g) / delta + 4f
        } / 6f
        val angle = (hue * 2.0 * PI).toFloat()
        hueX += cos(angle) * weight
        hueY += sin(angle) * weight
        saturationSum += saturation * weight
        valueSum += high * weight
        total += weight
    }
    if (total <= 0f) return neutralBackdropTint
    val hue = ((atan2(hueY,hueX) / (2f * PI.toFloat())) + 1f) % 1f
    // A mild saturation/value lift keeps the gradient visibly tied to the
    // artwork instead of turning into a flat grey wash.
    val saturation = (saturationSum / total * 1.16f).coerceIn(0f,.72f)
    val value = (valueSum / total * 1.06f).coerceIn(.24f,.74f)
    return hsvColor(hue,saturation,value)
}

private fun hsvColor(hue: Float,saturation: Float,value: Float): Color {
    val chroma = value * saturation
    val sector = hue * 6f
    val second = chroma * (1f - abs(sector % 2f - 1f))
    val (r,g,b) = when (sector.toInt()) {
        0 -> Triple(chroma,second,0f)
        1 -> Triple(second,chroma,0f)
        2 -> Triple(0f,chroma,second)
        3 -> Triple(0f,second,chroma)
        4 -> Triple(second,0f,chroma)
        else -> Triple(chroma,0f,second)
    }
    val lift = value - chroma
    return Color(r + lift,g + lift,b + lift,1f)
}
