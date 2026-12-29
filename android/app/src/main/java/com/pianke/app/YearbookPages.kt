package com.pianke.app

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.*
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs
import androidx.compose.ui.zIndex

// Lives above the lazy list: recycling a page or scrolling back cannot replay the seal.
internal class BookMotion(opened: Boolean) {
    val flight = Animatable(if (opened) 1f else 0f)
    val angle = Animatable(if (opened) 1f else 0f)
    private val stamp = Animatable(if (opened) 1f else 0f)
    fun stampProgress(page: Int) = if (page == 0) stamp.value else 1f
    var ready by mutableStateOf(opened)
        private set

    suspend fun open() {
        flight.animateTo(1f, tween(460))
        delay(160)
        angle.animateTo(1f, tween(620))
        ready = true
        stamp.animateTo(1f, tween(370))
    }

    suspend fun close() {
        ready = false
        stamp.snapTo(1f)
        angle.animateTo(0f, tween(400))
        flight.animateTo(0f, tween(330))
    }
}

internal fun shouldTurn(fraction: Float, forwardSpeed: Float) =
    fraction >= .29f || (fraction >= .05f && forwardSpeed > 450f)

private val bookInk = Color(0xFF202126)
private val bookMuted = Color(0xFF68686E)

@Composable
internal fun YearbookPages(
    year: Yearbook, style: Int, source: Rect, page: Int, motion: BookMotion,
    enabled: Boolean, select: (Int) -> Unit
) {
    val blue = style % 2 != 0
    val accent = if (blue) Color(0xFF3268D6) else Color(0xFFE95717)
    val scope = rememberCoroutineScope()
    var target by remember { mutableIntStateOf(-1) }
    var amount by remember { mutableFloatStateOf(0f) }
    var settling by remember { mutableStateOf(false) }
    var distance by remember { mutableFloatStateOf(0f) }
    var width by remember { mutableFloatStateOf(1f) }
    var origin by remember { mutableStateOf(Offset.Zero) }
    val density = LocalDensity.current.density
    fun settle(commit: Boolean) {
        if (target < 0 || settling) return
        settling = true
        scope.launch {
            val end = if (commit) 1f else 0f
            animate(amount, end, animationSpec = tween((abs(end - amount) * 510).toInt().coerceAtLeast(120))) { v, _ ->
                amount = v
            }
            if (commit) select(target)
            amount = 0f
            target = -1
            settling = false
        }
    }
    fun jump(to: Int) {
        if (!enabled || settling || target != -1 || to !in year.pages.indices || to == page) return
        target = to
        settle(true)
    }
    val drag = rememberDraggableState { delta ->
        distance += delta
        val next = page + if (distance < 0) 1 else -1
        target = if (next in year.pages.indices) next else -1
        amount = if (target == -1) 0f else (abs(distance) / (.74f * width)).coerceIn(0f, 1f)
    }
    // Use the visible artwork (excluding transparent PNG padding) as the page height.
    val height = if (blue) 188 else 186
    val canTurn = enabled && !settling
    BoxWithConstraints(Modifier.zIndex(1f).fillMaxWidth().padding(top = 8.dp)
        .onGloballyPositioned { origin = it.positionInRoot(); width = it.size.width.toFloat() }
        .semantics {
            contentDescription = "手账第 ${page + 1} 页，共 ${year.pages.size} 页"
            customActions = listOf(
                CustomAccessibilityAction("上一页") { if (page > 0) { jump(page - 1); true } else false },
                CustomAccessibilityAction("下一页") { if (page < year.pages.lastIndex) { jump(page + 1); true } else false }
            )
        }
        .draggable(drag, Orientation.Horizontal, enabled = canTurn,
            onDragStarted = { distance = 0f },
            onDragStopped = { velocity ->
                settle(shouldTurn(amount, (if (target > page) -velocity else velocity) / density))
            })
        .pointerInput(canTurn, page) {
            if (canTurn) detectTapGestures { pos -> jump(page + if (pos.x < size.width / 2) -1 else 1) }
        }) {
        // Artwork coordinates are shared with the 362-wide design. Keep both pages
        // on the same scale even on narrow phones and in split-screen mode.
        val scale = constraints.maxWidth / 362f
        CompositionLocalProvider(LocalDensity provides Density(scale, 1f)) {
            Box(Modifier.fillMaxWidth().height(height.dp)) {
                val moving = target >= 0 && enabled
                val from = if (moving) minOf(target, page) else page
                val to = if (moving) maxOf(target, page) else page
                val fraction = { if (target > page) amount else 1f - amount }
                if (motion.ready) {
                    DataPage(year, from, accent, motion, Modifier.align(Alignment.CenterStart))
                }
                PosterPage(year, to, Modifier.align(Alignment.CenterEnd).graphicsLayer {
                    alpha = (motion.angle.value * 2.5f).coerceIn(0f, 1f)
                })
                if (moving) {
                    PosterPage(year, from, Modifier.align(Alignment.CenterEnd).turn(false, fraction))
                    DataPage(year, to, accent, motion, Modifier.align(Alignment.CenterStart).turn(true, fraction))
                }
                if (!motion.ready) {
                    DataPage(year, page, accent, motion,
                        Modifier.align(Alignment.CenterStart).turn(true) { motion.angle.value })
                    Box(Modifier.align(Alignment.CenterEnd).width(181.dp).fillMaxHeight()
                        .graphicsLayer {
                            val f = motion.flight.value
                            val start = if (source == Rect.Zero) .8f else source.width / (204.dp.toPx())
                            val k = start + (1f - start) * f
                            transformOrigin = TransformOrigin(0f, .5f)
                            scaleX = k
                            scaleY = k
                            if (source != Rect.Zero) {
                                translationX = (source.center.x - origin.x - size.width * (1f + start / 2f)) * (1f - f)
                                translationY = (source.center.y - origin.y - size.height / 2f) * (1f - f)
                            }
                            cameraDistance = 1500.dp.toPx()
                            rotationY = -180f * motion.angle.value
                            alpha = if (motion.angle.value < .5f) 1f else 0f
                        }, contentAlignment = Alignment.Center) {
                        NoteCover(style, Modifier.requiredSize(204.dp).offset(y = (-1).dp))
                    }
                }
            }
        }
    }
    Row(Modifier.fillMaxWidth().height(50.dp), horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically) {
        TurnButton(false, enabled && page > 0) { jump(page - 1) }
        year.pages.indices.forEach { i ->
            Box(Modifier.size(21.dp, 44.dp).clickable(enabled = enabled, role = Role.Button,
                onClickLabel = "第 ${i + 1} 页") { jump(i) }, contentAlignment = Alignment.Center) {
                Spacer(Modifier.size(if (page == i) 14.dp else 6.dp, 6.dp)
                    .background(if (page == i) accent else muted.copy(.32f), CircleShape))
            }
        }
        TurnButton(true, enabled && page < year.pages.lastIndex) { jump(page + 1) }
    }
    Row(Modifier.fillMaxWidth().background(soft, cardShape).padding(vertical = 15.dp),
        verticalAlignment = Alignment.CenterVertically) {
        listOf(year.watched.toString() to "观看 · 部", year.days.toString() to "观影 · 天",
            year.hours to "估算 · 小时").forEachIndexed { i, (value, label) ->
            if (i > 0) Spacer(Modifier.size(1.dp, 40.dp).background(line))
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Label(value, 21, bold = true)
                Label(label, 12, muted)
            }
        }
    }
}

@Composable
private fun TurnButton(next: Boolean, enabled: Boolean, onClick: () -> Unit) {
    Box(Modifier.size(48.dp).clickable(enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center) {
        Icon(if (next) UiIcon.ChevronRight else UiIcon.ChevronLeft, if (next) "下一页" else "上一页",
            Modifier.size(19.dp), if (enabled) ink else muted.copy(.3f))
    }
}

// The two faces share a hinge. Never render a mirrored back face.
private fun Modifier.turn(back: Boolean, fraction: () -> Float) = graphicsLayer {
    val f = fraction()
    transformOrigin = TransformOrigin(if (back) 1f else 0f, .5f)
    cameraDistance = 1500.dp.toPx()
    rotationY = if (back) 180f * (1f - f) else -180f * f
    alpha = if ((f >= .5f) == back) 1f else 0f
}.drawWithContent {
    drawContent()
    drawRect(Color.Black.copy(alpha = .14f * (1f - abs(2f * fraction() - 1f))))
}

@Composable
private fun PaperText(
    text: String, size: Int, modifier: Modifier = Modifier, color: Color = bookInk,
    weight: FontWeight = FontWeight.Medium
) {
    Text(text, modifier, color = color, fontSize = size.sp, fontWeight = weight, maxLines = 1,
        overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center, lineHeight = (size * 1.22f).sp)
}

@Composable
private fun DataPage(year: Yearbook, index: Int, accent: Color, motion: BookMotion, modifier: Modifier) {
    val stat = year.pages[index]
    val shape = RoundedCornerShape(topStart = 16.dp, bottomStart = 16.dp)
    Box(modifier.width(181.dp).fillMaxHeight().shadow(5.dp, shape).background(accent, shape)
        .padding(start = 3.dp, bottom = 4.dp).background(Brush.horizontalGradient(
            0f to Color(0xFFFFFEFB), .86f to Color(0xFFFFFDFA), 1f to Color(0xFFD9CFC4)), shape)) {
        Column(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 11.dp)) {
            PaperText("PIANKE    /    0${index + 1}", 10, color = accent, weight = FontWeight.Bold)
            Spacer(Modifier.height(11.dp))
            PaperText(stat.title, 15, weight = FontWeight.Bold)
            Row(verticalAlignment = Alignment.Bottom) {
                val font = when (stat.value.length) { in 1..4 -> 41; 5 -> 35; else -> 27 }
                PaperText(stat.value, font, Modifier.weight(1f, fill = false), weight = FontWeight.Bold)
                PaperText(stat.unit, 13, Modifier.padding(start = 5.dp, bottom = 6.dp))
            }
            Spacer(Modifier.height(4.dp))
            PaperText(stat.label, 12, color = bookMuted)
            Spacer(Modifier.weight(1f))
            Spacer(Modifier.fillMaxWidth().height(1.dp).background(Color(0xFFE6DED5)))
            Spacer(Modifier.height(6.dp))
            PaperText(stat.note, 11, color = bookMuted)
        }
        Box(Modifier.align(Alignment.BottomEnd).padding(end = 12.dp, bottom = 38.dp)
            .size(44.dp).graphicsLayer {
                val t = motion.stampProgress(index)
                val scale = if (t < .6f) 1.78f - 1.45f * t else .91f + .225f * (t - .6f)
                scaleX = scale
                scaleY = scale
                rotationZ = -16f
                alpha = (t * 2f).coerceAtMost(.8f)
            }.border(1.5.dp, accent, CircleShape).padding(3.dp).border(.6.dp, accent, CircleShape)
            .clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                PaperText("PIANKE", 7, color = accent, weight = FontWeight.Bold)
                PaperText(year.year.toString(), 11, color = accent, weight = FontWeight.Bold)
                PaperText("◆ ◆ ◆", 6, color = accent)
            }
        }
    }
}

@Composable
private fun PosterPage(year: Yearbook, index: Int, modifier: Modifier) {
    val film = if (year.posters.isEmpty()) null else year.posters[index % year.posters.size]
    val shape = RoundedCornerShape(topEnd = 16.dp, bottomEnd = 16.dp)
    Column(modifier.width(181.dp).fillMaxHeight().shadow(5.dp, shape).background(Color(0xFFDBCBB6), shape)
        .padding(end = 2.dp, bottom = 4.dp).background(Brush.horizontalGradient(
            0f to Color(0xFFD7CCBF), .07f to Color(0xFFF7F4EF), .17f to Color.White), shape)
        .padding(horizontal = 10.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center) {
        Box(Modifier.rotate(3f).shadow(4.dp, RoundedCornerShape(2.dp), clip = false)
            .background(Color.White).padding(4.dp, 4.dp, 4.dp, 6.dp)) {
            Box(Modifier.size(72.dp, 108.dp).clip(RoundedCornerShape(2.dp))
                .background(Color(0xFFECE5DD)), contentAlignment = Alignment.Center) {
                Icon(UiIcon.Clapperboard, null, Modifier.size(28.dp), bookMuted)
                if (film != null && film.poster.isNotBlank()) Art(film.poster, Modifier.fillMaxSize())
            }
            Spacer(Modifier.align(Alignment.TopCenter).offset(y = (-8).dp).rotate(-8f)
                .size(44.dp, 10.dp).background(Color(0xC5EADFC7)))
        }
        Spacer(Modifier.height(7.dp))
        PaperText(film?.title ?: "我的观影日记", 14, weight = FontWeight.Bold)
        if (film != null) PaperText(listOf(film.original, film.type).filter { it.isNotBlank() }.joinToString("  ·  "),
            11, color = bookMuted)
    }
}

