package com.pianke.app

import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.LastBaseline
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

// A centered line box can leave Chinese glyphs above or below an adjacent icon.
// Measure with the same bundled typeface used by the label.
@Composable
internal fun Modifier.centerLabel(text: String, size: TextUnit): Modifier {
    if (text.length !in 1..48 || text.none { it.isLetterOrDigit() }) return this
    val px = with(LocalDensity.current) { size.toPx() }
    val face = LocalFontFamilyResolver.current.resolve(PianKeFont).value as Typeface
    val inkCenter = remember(text, px, face) {
        val bounds = Rect()
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = face
            textSize = px
        }.getTextBounds(text, 0, text.length, bounds)
        bounds.exactCenterY()
    }
    return layout { measurable, constraints ->
        val child = measurable.measure(constraints)
        val baseline = child[FirstBaseline]
        val maxShift = 2.dp.roundToPx()
        val shift = if (baseline == AlignmentLine.Unspecified || baseline != child[LastBaseline]) 0
            else (child.height / 2f - baseline - inkCenter).roundToInt().coerceIn(-maxShift, maxShift)
        layout(child.width, child.height) { child.placeRelative(0, shift) }
    }
}
