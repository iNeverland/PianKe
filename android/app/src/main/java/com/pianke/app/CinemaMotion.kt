package com.pianke.app

import androidx.compose.animation.core.spring

// M3 Expressive spring pairs from the project's Material 3 1.4.0. The scheme
// factories are internal in this version. Use Compose springs for custom UI.
internal object CinemaMotion {
    fun <T> fastSpatial() = spring<T>(dampingRatio = .6f, stiffness = 800f)
    fun <T> spatial() = spring<T>(dampingRatio = .8f, stiffness = 380f)
    fun <T> slowSpatial() = spring<T>(dampingRatio = .8f, stiffness = 200f)

    // Color, opacity and bounded values should settle without overshooting.
    fun <T> fastEffects() = spring<T>(dampingRatio = 1f, stiffness = 3800f)
    fun <T> effects() = spring<T>(dampingRatio = 1f, stiffness = 1600f)
    fun <T> slowEffects() = spring<T>(dampingRatio = 1f, stiffness = 800f)
}
