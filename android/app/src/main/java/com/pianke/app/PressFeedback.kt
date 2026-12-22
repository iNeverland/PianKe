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
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

// Keep the bright brand orange for accents and use stronger contrast for text and actions.
internal val LightCinemaColors = lightColorScheme(
    primary = Color(0xFFAE4900), onPrimary = Color.White,
    tertiary = Color(0xFFE86B00), onTertiary = Color.White,
    primaryContainer = Color(0xFFFFF1DF), onPrimaryContainer = Color(0xFF923C00),
    secondaryContainer = Color(0xFFFFF1DF), onSecondaryContainer = Color(0xFF923C00),
    surface = Color.White, surfaceContainer = Color(0xFFF6F5F2), onSurface = Color(0xFF22221F),
    onSurfaceVariant = Color(0xFF605E59), outline = Color(0xFF85817A), outlineVariant = Color(0xFFE6E3DD)
)
internal val DarkCinemaColors = darkColorScheme(
    primary = Color(0xFFFFAC65), onPrimary = Color(0xFF4C2100),
    tertiary = Color(0xFFFF9D45), onTertiary = Color(0xFF4C2100),
    primaryContainer = Color(0xFF482E18), onPrimaryContainer = Color(0xFFFFC28C),
    secondaryContainer = Color(0xFF482E18), onSecondaryContainer = Color(0xFFFFC28C),
    surface = Color(0xFF1C1B19), surfaceContainer = Color(0xFF2B2A27), onSurface = Color(0xFFF7F5EF),
    onSurfaceVariant = Color(0xFFC7C3BB), outline = Color(0xFFA19B91), outlineVariant = Color(0xFF45423E)
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PianKeTheme(colors: ColorScheme, content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors) {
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

// Draw only: keep hit targets, layout, and gesture arbitration with scroll containers intact.
private class ScaleNode(private val source: InteractionSource) : Modifier.Node(), DrawModifierNode {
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
    shape: Shape = ButtonDefaults.textShape, colors: ButtonColors = ButtonDefaults.textButtonColors(),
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
