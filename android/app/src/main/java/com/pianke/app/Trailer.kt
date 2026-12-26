package com.pianke.app

import android.content.Intent
import android.content.pm.ActivityInfo
import androidx.activity.compose.LocalActivity
import androidx.core.net.toUri
import androidx.compose.runtime.LongState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import kotlinx.coroutines.withTimeoutOrNull
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.key
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.isActive
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlinx.coroutines.delay

// Poll only while this page is resumed. No JavaScript bridge or background timer
// remains attached to a third-party document after leaving the player.
private const val READ_VIDEO = """(function(){
  var v = document.querySelector('video');
  if (!v) return null;
  if (v.error) return ['error'];
  if (!isFinite(v.duration) || v.duration <= 0 || v.readyState < 1) return null;
  if (!v.__pianke) {
    v.__pianke = true;
    v.muted = false;
    var play = v.play();
    if (play) play.catch(function(){});
  }
  return [v.currentTime * 1000, v.duration * 1000, v.paused || v.ended];
})()"""

internal fun trailerSeekMs(position: Float, width: Float, durationMs: Long): Long {
    if (durationMs <= 0 || width <= 0 || !position.isFinite() || !width.isFinite()) return 0
    return ((position / width).coerceIn(0f, 1f) * durationMs.toDouble()).toLong()
}

private class TrailerView(context: android.content.Context) : WebView(context) {
    var released = false
    var rendererGone = false

    fun videoJs(body: String) {
        if (!released && !rendererGone) evaluateJavascript(
            "(function(){var v=document.querySelector('video'); if(v){$body}})()", null
        )
    }

    fun suspendPlayback() {
        if (released || rendererGone) return
        videoJs("v.pause();")
        onPause()
    }

    fun release() {
        if (!rendererGone) {
            suspendPlayback()
            stopLoading()
        }
        released = true
        destroy()
    }
}

@Composable
fun Trailer(vm: PianKe, f: Film, video: FilmVideo) {
    val activity = LocalActivity.current as? ComponentActivity
    val view = LocalView.current
    DisposableEffect(activity) {
        val previous = activity?.requestedOrientation
        val bars = activity?.window?.let { WindowCompat.getInsetsController(it, view) }
        val behavior = bars?.systemBarsBehavior
        activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        bars?.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        bars?.hide(WindowInsetsCompat.Type.systemBars())
        onDispose {
            bars?.show(WindowInsetsCompat.Type.systemBars())
            if (behavior != null) bars.systemBarsBehavior = behavior
            if (previous != null) activity.requestedOrientation = previous
        }
    }
    var attempt by remember(video) { mutableIntStateOf(0) }
    key(video, attempt) {
        TrailerPlayer(vm, f, video, activity) { attempt++ }
    }
}

@Composable
private fun TrailerPlayer(vm: PianKe, f: Film, video: FilmVideo, activity: ComponentActivity?, retry: () -> Unit) {
    val context = LocalContext.current
    var webView by remember { mutableStateOf<TrailerView?>(null) }
    var ready by remember { mutableStateOf(false) }
    var playing by remember { mutableStateOf(false) }
    var durationMs by remember { mutableLongStateOf(vm.trailerDurations[video.key] ?: 0L) }
    val position = remember { mutableLongStateOf(0L) }
    var positionMs by position
    var loadError by remember { mutableStateOf<String?>(null) }
    var muted by remember { mutableStateOf(false) }
    var rateIndex by remember { mutableIntStateOf(0) }
    var controlsVisible by remember { mutableStateOf(true) }
    var controlTick by remember { mutableIntStateOf(0) }
    var scrubbing by remember { mutableStateOf(false) }
    val rates = remember { listOf("1.0", "1.25", "1.5", "2.0", "0.75") }
    val url = videoWatchUrl(video)
    fun wakeControls() { controlsVisible = true; controlTick++ }
    fun togglePlay() {
        if (!ready) return
        wakeControls()
        webView?.videoJs("if(v.paused||v.ended){v.play().catch(function(){});}else{v.pause();}")
    }
    fun seek(target: Long) {
        wakeControls()
        positionMs = target.coerceIn(0L, durationMs)
        webView?.videoJs("v.currentTime=${positionMs / 1000.0};")
    }
    fun seekBy(seconds: Int) = seek(positionMs + seconds * 1000L)
    fun toggleMute() { wakeControls(); muted = !muted; webView?.videoJs("v.muted=$muted;") }
    fun cycleRate() {
        wakeControls()
        rateIndex = (rateIndex + 1) % rates.size
        webView?.videoJs("v.playbackRate=${rates[rateIndex]};")
    }
    fun leave() {
        if (vm.current.video != video) return
        webView?.suspendPlayback()
        vm.back()
    }
    fun share() {
        val text = listOf(videoDisplayTitle(f, video), url).filter { it.isNotBlank() }.joinToString("\n")
        val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }
        runCatching { context.startActivity(Intent.createChooser(send, "分享预告")) }
            .onFailure { vm.message("无法打开分享面板") }
    }
    BackHandler { leave() }
    LaunchedEffect(controlsVisible, playing, controlTick, scrubbing, loadError) {
        if (controlsVisible && playing && !scrubbing && loadError == null) {
            delay(3500)
            controlsVisible = false
        }
    }
    DisposableEffect(activity, webView) {
        val player = webView
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_PAUSE) {
                player?.suspendPlayback()
                playing = false
                wakeControls()
            } else if (event == Lifecycle.Event.ON_RESUME && player != null && !player.released && !player.rendererGone) {
                player.onResume()
            }
        }
        activity?.lifecycle?.addObserver(observer)
        onDispose { activity?.lifecycle?.removeObserver(observer) }
    }
    LaunchedEffect(webView, activity, loadError) {
        val player = webView ?: return@LaunchedEffect
        if (loadError != null) return@LaunchedEffect
        activity?.lifecycle?.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            var lastProgress = android.os.SystemClock.elapsedRealtime()
            while (isActive && !player.released && !player.rendererGone && loadError == null) {
                // A stalled renderer can also stop returning JS callbacks. Bound that wait
                // independently from the playback-progress watchdog.
                val raw = withTimeoutOrNull(if (ready) 5000L else 1500L) {
                    suspendCancellableCoroutine<String> { continuation ->
                        player.evaluateJavascript(READ_VIDEO) {
                            if (continuation.isActive) continuation.resume(it ?: "null")
                        }
                    }
                } ?: "null"
                val now = android.os.SystemClock.elapsedRealtime()
                val data = if (raw.startsWith("[")) runCatching { org.json.JSONArray(raw) }.getOrNull() else null
                if (data?.optString(0) == "error") {
                    loadError = "预告片播放失败"
                } else if (data != null && data.optLong(1) > 0) {
                    val duration = data.getLong(1)
                    val position = data.optLong(0).coerceIn(0L, duration)
                    val paused = data.optBoolean(2, true)
                    if (!ready || durationMs != duration) {
                        durationMs = duration
                        vm.trailerDurations[video.key] = duration
                        ready = true
                        lastProgress = now
                    }
                    if (paused || position != positionMs || scrubbing) lastProgress = now
                    if (!scrubbing) positionMs = position
                    if (playing && paused) wakeControls()
                    playing = !paused
                }
                val timeout = if (ready) 20000L else 8000L
                if (now - lastProgress > timeout) loadError = if (ready) "预告片播放中断" else "当前网络无法加载预告片"
                delay(if (ready && !playing && !scrubbing) 500L else 250L)
            }
        }
    }

    Box(Modifier.fillMaxSize().background(Color.Black)) {
        if (loadError == null) AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                TrailerView(ctx).apply {
                    setBackgroundColor(android.graphics.Color.BLACK)
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?) = true
                        override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                            if (request?.isForMainFrame == true) loadError = "预告片加载失败"
                        }
                        override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                            rendererGone = true
                            loadError = "预告片播放中断"
                            return true
                        }
                    }
                    webChromeClient = WebChromeClient()
                    if (video.site.equals("Asset", ignoreCase = true)) {
                        loadUrl("file:///android_asset/demo_trailer.html")
                    } else {
                        loadUrl(
                            "${videoEmbedUrl(video)}?autoplay=1&playsinline=1&controls=0&rel=0&fs=0&disablekb=1",
                            mapOf("Referer" to "https://pianke.app/")
                        )
                    }
                    webView = this
                }
            },
            onRelease = { it.release() }
        )
        if (loadError == null) Box(Modifier.matchParentSize().pointerInput(video.key) {
            detectTapGestures(onDoubleTap = { togglePlay() }) {
                if (!ready) return@detectTapGestures
                controlsVisible = !controlsVisible
                controlTick++
            }
        })
        if (controlsVisible || loadError != null) {
            Box(Modifier.fillMaxWidth().height(132.dp).background(Brush.verticalGradient(
                0f to MovieScrim.copy(.85f), .55f to MovieScrim.copy(.38f), 1f to MovieScrim.copy(0f))))
            Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(196.dp).background(Brush.verticalGradient(
                0f to MovieScrim.copy(0f), .50f to MovieScrim.copy(.62f), .82f to MovieScrim.copy(.92f), 1f to MovieScrim.copy(.97f))))
            TrailerTopBar(videoDisplayTitle(f, video),
                modifier = Modifier.align(Alignment.TopCenter).fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 16.dp).height(36.dp),
                onBack = { leave() }, onShare = { share() })
            if (ready && loadError == null) {
                CenterPlayButton(playing, 64.dp, 24.dp, Modifier.align(Alignment.Center)) { togglePlay() }
                Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(start = 24.dp, end = 24.dp, bottom = 12.dp)) {
                    TrailerTimeline(position, durationMs, onScrub = { scrubbing = it }, onSeek = ::seek)
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth().height(32.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TrailerControlText("-10s") { seekBy(-10) }
                        TrailerControlText("+10s") { seekBy(10) }
                        Box(Modifier.size(28.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = if (muted) "取消静音" else "静音") { toggleMute() }, contentAlignment = Alignment.Center) {
                            Icon(UiIcon.Volume2, null, Modifier.size(20.dp), if (muted) MovieTextMuted else MovieTextPrimary)
                        }
                        Spacer(Modifier.weight(1f))
                        TrailerControlText(rates[rateIndex] + "x") { cycleRate() }
                        Box(Modifier.size(28.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "退出全屏") { leave() }, contentAlignment = Alignment.Center) {
                            Icon(UiIcon.Minimize2, "退出全屏", Modifier.size(20.dp), MovieTextPrimary)
                        }
                    }
                }
            }
        }
        if (!ready && loadError == null) {
            CircularProgressIndicator(Modifier.size(32.dp).align(Alignment.Center), color = MovieTextPrimary, strokeWidth = 2.dp)
        }
        loadError?.let { message ->
            Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                EText(message, 14, 20, MovieTextPrimary, FontWeight.Medium)
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    TrailerControlText("重试", retry)
                    if (url.isNotBlank()) TrailerControlText("在浏览器打开") {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }
                            .onFailure { vm.message("无法打开浏览器") }
                    }
                    if (url.isNotBlank()) TrailerControlText("在 B 站搜预告") {
                        val query = android.net.Uri.encode("${f.title} ${f.release.take(4)} 预告片")
                        val search = "https://search.bilibili.com/all?keyword=$query".toUri()
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, search)) }
                            .onFailure { vm.message("无法打开浏览器") }
                    }
                }
            }
        }
    }
}

@Composable
private fun CenterPlayButton(playing: Boolean, size: Dp, iconSize: Dp, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.size(size).clip(CircleShape).background(MovieScrim.copy(alpha = .52f))
        .border(if (size > 50.dp) 1.5.dp else 1.2.dp, MovieTextPrimary.copy(alpha = .55f), CircleShape)
        .clickable(role = Role.Button, onClickLabel = if (playing) "暂停" else "播放", onClick = onClick),
        contentAlignment = Alignment.Center) {
        Icon(if (playing) UiIcon.Pause else UiIcon.Play, if (playing) "暂停" else "播放", Modifier.size(iconSize), MovieTextPrimary)
    }
}

@Composable
private fun TrailerTimeline(position: LongState, durationMs: Long, onScrub: (Boolean) -> Unit, onSeek: (Long) -> Unit) {
    var preview by remember(durationMs) { mutableStateOf<Long?>(null) }
    val seconds by remember(position, durationMs) {
        derivedStateOf { (preview ?: position.longValue) / 1000 }
    }
    val elapsed = remember(seconds) { trailerClock(seconds * 1000) }
    val total = remember(durationMs) { trailerClock(durationMs) }
    Row(Modifier.fillMaxWidth().height(32.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        EText(elapsed, 12, 18, MovieTextPrimary, FontWeight.Medium, Modifier.widthIn(min = 38.dp), maxLines = 1)
        Spacer(Modifier.weight(1f).height(32.dp).semantics {
            progressBarRangeInfo = ProgressBarRangeInfo((preview ?: position.longValue).toFloat(), 0f..durationMs.toFloat())
            setProgress { target -> onSeek(target.toLong().coerceIn(0L, durationMs)); true }
        }.pointerInput(durationMs) {
            awaitEachGesture {
                val down = awaitFirstDown()
                down.consume()
                onScrub(true)
                try {
                    preview = trailerSeekMs(down.position.x, size.width.toFloat(), durationMs)
                    while (true) {
                        val change = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                        if (change.isConsumed) break
                        val target = trailerSeekMs(change.position.x, size.width.toFloat(), durationMs)
                        preview = target
                        change.consume()
                        if (!change.pressed) {
                            onSeek(target)
                            break
                        }
                    }
                } finally {
                    onScrub(false)
                    preview = null
                }
            }
        }.drawBehind {
            // Sub-second updates invalidate only the track, not the WebView or its controls.
            val fraction = ((preview ?: position.longValue).toFloat() / durationMs.coerceAtLeast(1)).coerceIn(0f, 1f)
            val radius = minOf(5.dp.toPx(), size.width / 2)
            val start = Offset(radius, center.y)
            val end = Offset(size.width - radius, center.y)
            val thumb = Offset(radius + (size.width - 2 * radius) * fraction, center.y)
            drawLine(MovieTextPrimary.copy(alpha = .22f), start, end, 4.dp.toPx(), StrokeCap.Round)
            drawLine(MovieAccent, start, thumb, 4.dp.toPx(), StrokeCap.Round)
            drawCircle(MovieTextPrimary, radius, thumb)
        })
        EText(total, 12, 18, MovieTextMuted, FontWeight.Medium, Modifier.widthIn(min = 38.dp), maxLines = 1, align = TextAlign.End)
    }
}

@Composable
private fun TrailerControlText(label: String, onClick: () -> Unit) {
    Box(Modifier.height(32.dp).clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 3.dp),
        contentAlignment = Alignment.Center) {
        EText(label, 12, 18, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
    }
}

@Composable
private fun TrailerCircleButton(icon: UiIcon, desc: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.size(36.dp).clip(CircleShape)
        .background(MovieScrim.copy(alpha = .45f))
        .border(1.dp, MovieTextPrimary.copy(alpha = .25f), CircleShape)
        .clickable(role = Role.Button, onClickLabel = desc, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, desc, Modifier.size(18.dp), MovieTextPrimary)
    }
}

@Composable
private fun TrailerTopBar(
    title: String, modifier: Modifier, onBack: () -> Unit, onShare: () -> Unit
) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        TrailerCircleButton(UiIcon.ChevronLeft, "返回") { onBack() }
        EText(title, 18, 26, MovieTextPrimary, FontWeight.Medium, Modifier.weight(1f), maxLines = 1)
        TrailerCircleButton(UiIcon.Share2, "分享预告") { onShare() }
    }
}
