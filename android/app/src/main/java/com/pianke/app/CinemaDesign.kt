package com.pianke.app

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.shape.CornerSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// 光音 2.0 uses logical pixels. Keep margins and gutters fixed as columns flex.
internal val pageMargin = DesignTokens.pageMargin
internal val gridGap = DesignTokens.gridGap
internal val sectionGap = 24.dp
internal val fieldGap = 20.dp
internal val fieldHeight = DesignTokens.fieldHeight
internal val dockClearance = 112.dp
internal val mainPad = PaddingValues(start = pageMargin,end = pageMargin,bottom = dockClearance)
internal val small = RoundedCornerShape(DesignTokens.radius)
internal val round = RoundedCornerShape(12.dp)
internal val modalShade = Color.Black.copy(alpha = DesignTokens.modalShade)
internal fun selectedTabBackground(dark: Boolean) =
    Color(0xFFEDEDED).copy(alpha = if (dark) .10f else .60f)
internal val filledButtonContent = Color.White

private object CardCorner : CornerSize {
    override fun toPx(shapeSize: Size, density: Density): Float = with(density) {
        (shapeSize.width * .04f).coerceIn(2.dp.toPx(),16.dp.toPx())
    }
}
internal val cardShape = RoundedCornerShape(CardCorner)

@Composable
internal fun currentPosterColumns(): Int {
    val density = LocalDensity.current
    val width = LocalWindowInfo.current.containerSize.width / density.density
    return posterColumns(width,density.fontScale)
}

// Four of twelve tracks per poster on phones. Use wider cells with large text.
internal fun posterColumns(widthDp: Float, fontScale: Float): Int {
    val usable = (widthDp - 2 * pageMargin.value + gridGap.value) / fontScale.coerceIn(1f,1.6f)
    return when {
        usable >= 792 -> 6
        usable >= 528 -> 4
        usable >= 288 -> 3
        else -> 2
    }
}

// Static faces combine Sarasa UI SC and Geist even on devices before Android 10.
internal val PianKeFont = FontFamily(
    Font(R.font.pianke_ui_regular, FontWeight.Normal),
    Font(R.font.pianke_ui_semibold, FontWeight.SemiBold),
    Font(R.font.pianke_ui_bold, FontWeight.Bold)
)

private fun type(size: Int, height: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = PianKeFont,fontWeight = weight,fontSize = size.sp,
        lineHeight = height.sp,letterSpacing = 0.sp)

private val defaults = Typography()
internal val cinemaType = Typography(
    displayLarge = defaults.displayLarge.copy(fontFamily = PianKeFont),
    displayMedium = defaults.displayMedium.copy(fontFamily = PianKeFont),
    displaySmall = defaults.displaySmall.copy(fontFamily = PianKeFont),
    headlineLarge = defaults.headlineLarge.copy(fontFamily = PianKeFont),
    headlineMedium = type(28,36,FontWeight.Bold),
    headlineSmall = type(24,32,FontWeight.Medium),
    titleLarge = type(20,28,FontWeight.Medium),
    titleMedium = type(18,26,FontWeight.Medium),
    titleSmall = type(16,24,FontWeight.Medium),
    bodyLarge = type(16,24),
    bodyMedium = type(DesignTokens.bodySize,DesignTokens.bodyLine),
    bodySmall = type(12,20),
    labelLarge = type(14,22,FontWeight.Medium),
    labelMedium = type(12,20,FontWeight.Medium),
    labelSmall = type(10,16,FontWeight.Medium)
)

internal fun Typography.forSize(size: Int) = when {
    size <= 10 -> labelSmall
    size <= 13 -> bodySmall
    size <= 15 -> bodyMedium
    size <= 16 -> bodyLarge
    size <= 18 -> titleMedium
    size <= 22 -> titleLarge
    else -> headlineSmall
}
