package com.pianke.app

import androidx.compose.animation.core.spring

// M3 Expressive spring pairs from the project's Material 3 1.4.0. The scheme
// factories are internal in this version. Use Compose springs for custom UI.
internal object CinemaMotion {
    fun <T> fastSpatial() = spring<T>(dampingRatio = DesignTokens.fastSpatialRatio, stiffness = DesignTokens.fastSpatialStiffness)
    fun <T> spatial() = spring<T>(dampingRatio = DesignTokens.spatialRatio, stiffness = DesignTokens.spatialStiffness)
    fun <T> slowSpatial() = spring<T>(dampingRatio = DesignTokens.slowSpatialRatio, stiffness = DesignTokens.slowSpatialStiffness)

    // Color, opacity and bounded values should settle without overshooting.
    fun <T> fastEffects() = spring<T>(dampingRatio = DesignTokens.fastEffectsRatio, stiffness = DesignTokens.fastEffectsStiffness)
    fun <T> effects() = spring<T>(dampingRatio = DesignTokens.effectsRatio, stiffness = DesignTokens.effectsStiffness)
    fun <T> slowEffects() = spring<T>(dampingRatio = DesignTokens.slowEffectsRatio, stiffness = DesignTokens.slowEffectsStiffness)
}
