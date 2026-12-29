package com.pianke.app

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.TraversableNode
import androidx.compose.ui.node.traverseChildren
import androidx.compose.ui.platform.InspectorInfo
import androidx.compose.runtime.withFrameNanos
import com.citypulso.pulsoicon.PulsoIconHandle
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

// Solid controls and icons share the same orange. Text on light surfaces needs more contrast.
private fun ColorScheme.withBrand(orange: Color, text: Color): ColorScheme {
    val tint = orange.copy(alpha = .10f)
    return copy(
        primary = orange, onPrimary = DesignTokens.onBrand, surfaceTint = orange,
        primaryContainer = tint, onPrimaryContainer = text,
        secondaryContainer = tint, onSecondaryContainer = text
    )
}

internal val LightCinemaColors = lightColorScheme(
    background = PageLight, surface = PageLight,
    surfaceContainer = Color(0xFFF5F5F5), onSurface = Color(0xFF262626),
    surfaceContainerHigh = Color.White, surfaceContainerHighest = Color.White,
    onSurfaceVariant = Color(0xFF595959), outline = Color(0xFF858585), outlineVariant = Color(0xFFE0E0E0)
).withBrand(orange = DesignTokens.brandLight,text = DesignTokens.textLight)
internal val DarkCinemaColors = darkColorScheme(
    // 8%, 12% and 14% white overlays on the dark canvas for cards, dock and sheets.
    surface = DesignTokens.surfaceDark, surfaceContainer = Color(0xFF272727), onSurface = Color(0xFFDCDCDC),
    surfaceContainerHigh = Color(0xFF303030), surfaceContainerHighest = Color(0xFF353535),
    onSurfaceVariant = Color(0xFFADADAD), outline = Color(0xFF999999), outlineVariant = Color(0xFF303030)
).withBrand(orange = DesignTokens.brandDark,text = DesignTokens.textDark)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PianKeTheme(colors: ColorScheme, content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors,typography = cinemaType) {
        CompositionLocalProvider(
            LocalRippleConfiguration provides null,
            LocalIndication provides PressScale,
            content = content
        )
    }
}

private data object PressScale : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource) = ScaleNode(interactionSource)
}

private object ControlKey

// Both controls and icons are boundaries. A row tap reaches its own icons, never nested buttons.
private class IconTarget(var handle: PulsoIconHandle) : Modifier.Node(), TraversableNode {
    override val traverseKey = ControlKey
    fun play() {
        coroutineScope.launch {
            // Toggling a tab or revealing a password swaps the underlying drawing on this frame.
            withFrameNanos { }
            handle.startAnimation()
        }
    }
}

private data class IconTargetElement(val handle: PulsoIconHandle) : ModifierNodeElement<IconTarget>() {
    override fun create() = IconTarget(handle)
    override fun update(node: IconTarget) { node.handle = handle }
    override fun InspectorInfo.inspectableProperties() { name = "pulsoTarget" }
}

internal fun Modifier.pulsoTarget(handle: PulsoIconHandle) = then(IconTargetElement(handle))

// Observe the existing interactions without adding another gesture recognizer.
private class ScaleNode(private val source: InteractionSource) : Modifier.Node(), DrawModifierNode, TraversableNode {
    override val traverseKey = ControlKey
    private val factor = Animatable(1f, visibilityThreshold = .0005f)

    override fun onAttach() {
        coroutineScope.launch {
            factor.snapTo(1f)
            var active: PressInteraction.Press? = null
            var down: Job? = null
            var rebound: Job? = null
            source.interactions.collect { event ->
                when (event) {
                    is PressInteraction.Press -> {
                        active = event
                        rebound?.cancel()
                        down = launch { factor.animateTo(.97f, CinemaMotion.fastEffects()) }
                    }
                    is PressInteraction.Release -> if (event.press == active) {
                        active = null
                        if (isAttached) traverseChildren(ControlKey) { child ->
                            if (child is IconTarget) child.play()
                            true
                        }
                        // A quick tap may deliver both events in a single frame.
                        val press = down
                        rebound = launch {
                            press?.join()
                            factor.animateTo(1f, CinemaMotion.fastSpatial())
                        }
                    }
                    is PressInteraction.Cancel -> if (event.press == active) {
                        active = null
                        down?.cancel()
                        rebound = launch { factor.animateTo(1f, CinemaMotion.fastEffects()) }
                    }
                }
            }
        }
    }

    override fun ContentDrawScope.draw() {
        // Cap the travel of poster grids and full-width rows without weakening icon presses.
        val travel = minOf(1f, 160.dp.toPx() / size.maxDimension.coerceAtLeast(1f))
        scale(1f + (factor.value - 1f) * travel) { this@draw.drawContent() }
    }
}

// Material controls install their own indication. Observe the same interactions
// on the outside of each control so its background and icon scale together.
@Composable
internal fun rememberPressSource() = remember { MutableInteractionSource() }

internal fun Modifier.pressScale(source: InteractionSource) = indication(source, PressScale)

@Composable
internal fun PressTextButton(
    onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true,
    shape: Shape = ButtonDefaults.textShape, colors: ButtonColors = ButtonDefaults.textButtonColors(contentColor = accentText),
    contentPadding: PaddingValues = ButtonDefaults.TextButtonContentPadding,
    content: @Composable RowScope.() -> Unit
) {
    val source = rememberPressSource()
    TextButton(onClick, modifier.pressScale(source), enabled = enabled, shape = shape, colors = colors,
        contentPadding = contentPadding, interactionSource = source, content = content)
}

@Composable
internal fun PressIconButton(
    onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true,
    colors: IconButtonColors = IconButtonDefaults.iconButtonColors(), content: @Composable () -> Unit
) {
    val source = rememberPressSource()
    IconButton(onClick, modifier.pressScale(source), enabled = enabled, colors = colors,
        interactionSource = source, content = content)
}

@Composable
internal fun PressMenuItem(
    text: @Composable () -> Unit, onClick: () -> Unit, modifier: Modifier = Modifier,
    trailingIcon: (@Composable () -> Unit)? = null,
    contentPadding: PaddingValues = MenuDefaults.DropdownMenuItemContentPadding
) {
    val source = rememberPressSource()
    DropdownMenuItem(text, onClick, Modifier.pressScale(source).then(modifier), trailingIcon = trailingIcon,
        contentPadding = contentPadding, interactionSource = source)
}
