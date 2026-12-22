package com.pianke.app

import androidx.compose.animation.core.animate
import androidx.compose.foundation.gestures.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.unit.IntSize
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

internal class ShotZoom(private val viewport: IntSize, ratio: Float) {
    private val width = minOf(viewport.width.toFloat(), viewport.height * ratio)
    private val height = minOf(viewport.height.toFloat(), viewport.width / ratio)
    private val center = Offset(viewport.width / 2f, viewport.height / 2f)
    var scale by mutableFloatStateOf(1f)
        private set
    var offset by mutableStateOf(Offset.Zero)
        private set

    // Keep the timestamp just below the photo until it fills the viewport.
    val bottomGap get() = ((viewport.height - height * scale) / 2f).coerceAtLeast(0f).roundToInt()

    fun transform(focus: Offset, factor: Float, pan: Offset = Offset.Zero) {
        val next = (scale * factor).coerceIn(1f,5f)
        // Keep the point under the fingers stationary, then constrain the fitted image.
        val target = offset + (center + offset - focus) * (next / scale - 1f) + pan
        val maxX = ((width * next - viewport.width) / 2f).coerceAtLeast(0f)
        val maxY = ((height * next - viewport.height) / 2f).coerceAtLeast(0f)
        offset = Offset(if (maxX > 0) target.x.coerceIn(-maxX,maxX) else 0f,
            if (maxY > 0) target.y.coerceIn(-maxY,maxY) else 0f)
        scale = next
    }
}

internal fun Modifier.zoomableShot(zoom: ShotZoom) = pointerInput(zoom) {
    coroutineScope {
        var animation: Job? = null
        launch {
            detectTapGestures(onDoubleTap = { point ->
                animation = launch {
                    val target = if (zoom.scale > 1f) 1f else 2.5f
                    animate(zoom.scale,target,animationSpec = CinemaMotion.slowEffects()) { value,_ ->
                        zoom.transform(point,value / zoom.scale)
                    }
                }
            })
        }
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false)
            animation?.cancel()
            var transforming = false
            do {
                val event = awaitPointerEvent()
                val fingers = event.changes.count { it.pressed }
                if (fingers == 0 || event.changes.any { it.isConsumed }) break
                // Leave single-finger swipes at fit size to HorizontalPager.
                if (!transforming) {
                    val drag = (event.changes.first().position - down.position).getDistance()
                    transforming = fingers > 1 || (zoom.scale > 1f && drag > viewConfiguration.touchSlop)
                }
                if (transforming) {
                    val focus = event.calculateCentroid(useCurrent = false)
                    if (focus != Offset.Unspecified) zoom.transform(focus,event.calculateZoom(),event.calculatePan())
                    event.changes.forEach { if (it.positionChanged()) it.consume() }
                }
            } while (true)
        }
    }
}
