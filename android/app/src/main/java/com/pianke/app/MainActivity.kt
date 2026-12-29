package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*

import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.HapticFeedbackConstants
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.Role
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.positionOnScreen
import androidx.compose.ui.platform.*
import androidx.core.view.WindowCompat
import coil.compose.AsyncImage
import java.io.File

class MainActivity : ComponentActivity() {
    private val model by viewModels<PianKe>()
    override fun onStart() {
        super.onStart()
        model.onForeground()
        (application as PianKeApp).updates.foreground()
    }
    override fun onStop() { model.onBackground(); super.onStop() }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { App(model) }
    }
}

val brandOrange @Composable get() = MaterialTheme.colorScheme.primary
val subtle @Composable get() = if (paper.red > .5f) Color(0xFF6D6D6D) else Color(0xFFA3A3A3)
val line @Composable get() = MaterialTheme.colorScheme.outlineVariant
val accentText @Composable get() = MaterialTheme.colorScheme.onPrimaryContainer
val brandTint @Composable get() = MaterialTheme.colorScheme.primaryContainer
val ink @Composable get() = MaterialTheme.colorScheme.onSurface
val muted @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val paper @Composable get() = MaterialTheme.colorScheme.surface
internal val cinemaDark @Composable get() = paper.red < .5f
val soft @Composable get() = MaterialTheme.colorScheme.surfaceContainer
val LocalModel = staticCompositionLocalOf<PianKe> { error("Missing model") }
val model @Composable get() = LocalModel.current
val LocalLayer = compositionLocalOf<GraphicsLayer?> { null }
// Keep coordinates stable while the entire page slides. Only moving controls need a new offset.
private class PageCoordinates { var root: LayoutCoordinates? = null }
private val LocalPageCoordinates = compositionLocalOf<PageCoordinates?> { null }
@Composable
fun App(vm: PianKe) {
    val updates = (vm.app as PianKeApp).updates
    val showUpdate = updates.visible && (updates.release?.required == true ||
        (vm.ready && vm.signedIn && vm.panel == null && !vm.dateOpen && vm.current.name in listOf("main","关于片刻","设置")))
    val dark = when (vm.theme) { 1 -> false; 2 -> true; else -> isSystemInDarkTheme() }
    val colors = if (dark) DarkCinemaColors else LightCinemaColors
    val view = LocalView.current
    LaunchedEffect(vm,view) {
        vm.confirmations.collect {
            if (view.isAttachedToWindow) {
                view.performHapticFeedback(if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY)
            }
        }
    }
    val overlay = vm.current.name in listOf("照片", "影片剧照")
    val darkPages = listOf("详情", "照片", "影片剧照", "演职员", "全部剧照")
    val detail = vm.current.name in darkPages
    val signedOut = !vm.signedIn
    val auth = signedOut || vm.current.name == "登录"
    SideEffect {
        val ctrl = WindowCompat.getInsetsController((view.context as ComponentActivity).window, view)
        if (!auth) {
            val lightBars = !detail && !dark
            ctrl.isAppearanceLightStatusBars = lightBars && !overlay
            ctrl.isAppearanceLightNavigationBars = lightBars && !overlay
        }
    }
    CompositionLocalProvider(LocalModel provides vm) {
        PianKeTheme(colors) {
            Surface(Modifier.fillMaxSize(), color = if (detail) Color(0xFF131313) else MaterialTheme.colorScheme.surface) {
                BackHandler(vm.stack.isNotEmpty() || vm.tab != 0) { vm.back() }
                if (vm.ready) {
                    if (signedOut) {
                        AuthFlow(vm)
                    } else key(vm.mode) {
                        val state = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
                        val pages = updateTransition(vm.current to vm.stack.size, label = "页面")
                        val atRoot = pages.targetState.second == 0
                        val moving = pages.currentState != pages.targetState
                        Box(Modifier.fillMaxSize().behindDialog(vm.panel != null || vm.dateOpen || showUpdate)) {
                            // Returning to the library should not rebuild the pager and every visible poster.
                            RetainedPage(atRoot || pages.currentState.second == 0, moving) { MainTabs(vm, dark) }
                            pages.AnimatedContent(Modifier.fillMaxSize(), transitionSpec = {
                                val back = targetState.second < initialState.second
                                val direction = if (back) AnimatedContentTransitionScope.SlideDirection.Right
                                    else AnimatedContentTransitionScope.SlideDirection.Left
                                val root = initialState.second == 0 || targetState.second == 0
                                (slideIntoContainer(direction, tween(240)) { if (root) it else it / 8 } togetherWith
                                    slideOutOfContainer(direction, tween(240)) { if (root) it else it / 12 }).using(null)
                            }) { (p, depth) ->
                                if (depth == 0) return@AnimatedContent Spacer(Modifier.fillMaxSize())
                                val pageKey = vm.mode + ":" + depth + ":" + p.name + ":" + p.id
                                DisposableEffect(pageKey) {
                                    onDispose {
                                        // Preserve scroll while visiting a child, discard it after a real pop.
                                        if (vm.stack.getOrNull(depth - 1) != p) state.removeState(pageKey)
                                    }
                                }
                                state.SaveableStateProvider(pageKey) {
                                    Box(Modifier.fillMaxSize().pageLayer(moving)
                                        .background(if (p.name in darkPages) Color(0xFF131313) else paper).imePadding()) {
                                        val f = if (p.id.isEmpty()) null else vm.library.film(p.id)
                                        when (p.name) {
                                            "详情" -> if (f != null) Detail(vm, f)
                                            "编辑" -> EditorDesign(vm, f)
                                            "添加" -> Add(vm)
                                            "照片" -> Viewer(vm, p.id)
                                            "影片剧照" -> Viewer(vm, p.id, p.filter)
                                            "照片墙" -> Wall(vm)
                                            "数据统计" -> Stats(vm)
                                            "年度总结" -> AnnualSummary(vm)
                                            "添加剧照" -> AddPhoto(vm,p.id)
                                            "演职员" -> if (f != null) CastPage(vm, f)
                                            "全部剧照" -> if (f != null) FilmStillsPage(vm, f)
                                            "搜索影视","搜索日记" -> Search(vm, p.name)
                                            "统计片单" -> FilmList(vm, p)
                                            "登录" -> AuthFlow(vm)
                                            else -> Account(vm, p.name)
                                        }
                                    }
                                }
                            }
                        }
                        vm.panel?.let { key(it) { Panels(vm, it) } }
                    }
                }
                if (showUpdate) UpdateDialog(updates)
                if (!vm.ready && vm.startupError) Column(Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Label("无法打开片库，原文件已保留",15,muted)
                    Action("重新读取") { vm.startup() }
                    if (Edition.hasExamples) Edition.LibraryButton(vm)
                }
                if (vm.showTaskProgress) {
                    var visible by remember { mutableStateOf(false) }
                    LaunchedEffect(Unit) { kotlinx.coroutines.delay(200); visible = true }
                    // Surface propagates its full-screen minimum height to direct children.
                    if (visible) Box(Modifier.statusBarsPadding()) {
                        LinearProgressIndicator(Modifier.fillMaxWidth().height(4.dp),
                            color = brandOrange, trackColor = soft)
                    }
                }
            }
        }
    }
}

// During a slide both pages are translated as units. Reuse their rendered layers
// instead of rasterizing images, shadows and blur on every animation frame.
private fun Modifier.pageLayer(moving: Boolean) = graphicsLayer {
    compositingStrategy = if (moving) CompositingStrategy.Offscreen else CompositingStrategy.Auto
}

@Composable
private fun RetainedPage(visible: Boolean, moving: Boolean, content: @Composable () -> Unit) {
    Layout(content = { Box(Modifier.fillMaxSize().pageLayer(moving && visible)) { content() } },
        modifier = Modifier.fillMaxSize()) { children, constraints ->
        // An unplaced subtree does not draw or receive taps.
        val page = if (visible) children.single().measure(constraints) else null
        layout(constraints.maxWidth, constraints.maxHeight) { page?.place(0, 0) }
    }
}

// Capture only the scrolling page. The controls remain sharp above the blurred layer.
@Composable
fun Layered(content: @Composable () -> Unit, controls: @Composable BoxScope.() -> Unit) {
    val layer = rememberGraphicsLayer()
    val coordinates = remember { PageCoordinates() }
    CompositionLocalProvider(LocalLayer provides layer, LocalPageCoordinates provides coordinates) {
        Box(Modifier.fillMaxSize().onGloballyPositioned { coordinates.root = it }) {
            Box(Modifier.fillMaxSize().drawWithContent {
                layer.record { this@drawWithContent.drawContent() }
                drawLayer(layer)
            }.background(paper)) { content() }
            controls()
        }
    }
}

// A dropdown lives in its own window. Sample the page at the popup's screen coordinates.
@Composable
fun Modifier.menuSurface(): Modifier {
    val page = LocalLayer.current
    val coordinates = LocalPageCoordinates.current
    val shade = MaterialTheme.colorScheme.surfaceContainerHigh
    if (page == null || Build.VERSION.SDK_INT < 31) return background(shade.copy(.97f))
    val blur = rememberGraphicsLayer()
    val radius = with(LocalDensity.current) { 18.dp.toPx() }
    val effect = remember(radius) { BlurEffect(radius,radius,TileMode.Clamp) }
    var point by remember { mutableStateOf(Offset.Zero) }
    return onGloballyPositioned { point = it.positionOnScreen() - (coordinates?.root?.takeIf { r -> r.isAttached }?.positionOnScreen() ?: Offset.Zero) }.drawBehind {
        blur.renderEffect = effect
        blur.record {
            translate(-point.x,-point.y) { drawLayer(page) }
        }
        drawLayer(blur)
        drawRect(shade.copy(.92f))
    }
}

@Composable
fun Glass(
    modifier: Modifier = Modifier,
    shape: Shape = CircleShape,
    fillColor: Color? = null,
    blurRadius: Dp = 22.dp,
    outlineColor: Color? = null,
    outlineWidth: Dp = 1.dp,
    elevation: Dp? = null,
    body: @Composable () -> Unit
) {
    val layer = LocalLayer.current
    val coordinates = LocalPageCoordinates.current
    var pos by remember { mutableStateOf(Offset.Zero) }
    val blur = Build.VERSION.SDK_INT >= 31 && layer != null
    val fill = (fillColor ?: MaterialTheme.colorScheme.surfaceContainerHigh).copy(if (blur) .75f else .97f)
    val outline = outlineColor ?: Color.White.copy(if (paper.red > .5f) .7f else .16f)
    val lift = elevation ?: if (paper.red > .5f) 8.dp else 0.dp
    Box(modifier.shadow(lift, shape, ambientColor = Color.Black.copy(.16f), spotColor = Color.Black.copy(.16f))
        .clip(shape).onGloballyPositioned { child ->
            coordinates?.root?.takeIf { it.isAttached }?.let { pos = it.localPositionOf(child, Offset.Zero) }
         }) {
        if (blur) Box(Modifier.matchParentSize().blur(blurRadius).drawBehind {
            translate(-pos.x, -pos.y) { drawLayer(layer!!) }
        })
        Box(Modifier.matchParentSize().background(fill)
            .then(if (outlineWidth > 0.dp) Modifier.border(outlineWidth, outline, shape) else Modifier))
        body()
    }
}

// Gesture navigation on some phones reports zero system bar insets.
@Composable
fun Modifier.dockInsets(): Modifier {
    val density = LocalDensity.current
    val safe = with(density) { WindowInsets.navigationBars.getBottom(density).toDp() }
    return navigationBarsPadding().padding(bottom = maxOf(8.dp,24.dp-safe))
}

@Composable
fun BoxScope.DockShade() {
    val surface = paper
    Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(136.dp).background(Brush.verticalGradient(
        0f to surface.copy(0f), .47f to surface.copy(0f), .66f to surface.copy(.10f),
        .81f to surface.copy(.58f), 1f to surface
    )))
}

@Composable
fun MainTabs(vm: PianKe, dark: Boolean) {
    val view = LocalView.current
    val tabs = listOf("影院","追剧","日记","我的")
    val icons = listOf(
        if (vm.tab == 0) UiIcon.ClapperboardFilled else UiIcon.Clapperboard,
        if (vm.tab == 1) UiIcon.TvMinimalPlayFilled else UiIcon.TvMinimalPlay,
        if (vm.tab == 2) UiIcon.BookOpenFilled else UiIcon.BookOpen,
        if (vm.tab == 3) UiIcon.UserRoundFilled else UiIcon.UserRound
    )
    val state = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
    Layered({
        val tab = vm.tab
        Box(Modifier.fillMaxSize()) {
            RetainedPage(tab == 0, moving = false) { Home(vm) }
            if (tab != 0) state.SaveableStateProvider(tab) {
                when (tab) { 1 -> Watching(vm); 2 -> Diary(vm); else -> Me(vm) }
            }
        }
    }) {
        DockShade()
        HomeTabDock(vm, tabs, icons, view, dark)
    }
}

@Composable
private fun BoxScope.HomeTabDock(vm: PianKe, tabs: List<String>, icons: List<UiIcon>, view: View, dark: Boolean) {
    BoxWithConstraints(Modifier.align(Alignment.BottomCenter).fillMaxWidth()) {
        val k = maxWidth.value / 402f
        val safe = with(LocalDensity.current) { WindowInsets.navigationBars.getBottom(this).toDp() }
        val bottomGap = maxOf(0.dp, 24.dp - safe)
        Row(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(bottom = bottomGap)
                .padding(start = 21.dp * k, end = 21.dp * k).height(68.dp * k),
            horizontalArrangement = Arrangement.spacedBy(14.dp * k), verticalAlignment = Alignment.CenterVertically
        ) {
            val capsule = RoundedCornerShape(34.dp * k)
            Box(
                Modifier.width(286.dp * k).height(68.dp * k)
                    .shadow(18.dp, capsule, clip = false,
                        ambientColor = Color(0xFF1C2B3A).copy(alpha = .28f),
                        spotColor = Color(0xFF1C2B3A).copy(alpha = .34f))
            ) {
                Glass(
                    Modifier.matchParentSize(), shape = capsule,
                    fillColor = if (dark) Color(0xFF242428) else Color.White, blurRadius = 36.dp,
                    outlineColor = Color.White.copy(.14f),
                    outlineWidth = if (dark) 1.3.dp else 0.dp, elevation = 0.dp
                ) {
                    Row(Modifier.fillMaxSize().padding(4.dp * k).selectableGroup()) {
                    tabs.forEachIndexed { i, title ->
                        val selected = i == vm.tab
                        Column(
                            Modifier.weight(1f).fillMaxHeight().clip(CircleShape)
                                .then(if (selected) Modifier.background(Color.White.copy(alpha = if (dark) .10f else .42f), CircleShape)
                                    .border(.75.dp, Color.White.copy(alpha = if (dark) .08f else .4f), CircleShape) else Modifier)
                                .selectable(selected, role = Role.Tab) {
                                    view.performHapticFeedback(if (Build.VERSION.SDK_INT >= 34)
                                        HapticFeedbackConstants.SEGMENT_TICK else HapticFeedbackConstants.CLOCK_TICK)
                                    vm.tab = i
                                },
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center
                        ) {
                            Icon(icons[i], null, Modifier.size(24.dp * k), tint = if (selected) HomeAccent else HomeBody)
                            Spacer(Modifier.height(1.dp * k))
                            Text(title, color = if (selected) HomeAccentText else HomeBody, fontSize = (12f * k).sp,
                                lineHeight = (18f * k).sp, fontWeight = FontWeight.Normal, fontFamily = FontFamily.SansSerif, maxLines = 1)
                        }
                    }
                    }
                }
            }
            val addPress = rememberPressSource()
            Box(
                Modifier.size(60.dp * k).pressScale(addPress)
                    .shadow(12.dp, CircleShape, clip = false, ambientColor = Color.Black.copy(alpha = .22f), spotColor = Color.Black.copy(alpha = .22f))
                    .clip(CircleShape).background(HomeAccent).clickable(
                        interactionSource = addPress, indication = null, role = Role.Button
                    ) { vm.show("添加") },
                contentAlignment = Alignment.Center
            ) {
                Icon(UiIcon.Plus, "添加影视", Modifier.size(30.dp * k), Color.White)
            }
        }
    }
}

@Composable
fun Label(s: String, size: Int = 14, color: Color = ink, bold: Boolean = false,
          modifier: Modifier = Modifier, lines: Int = 1) {
    val style = MaterialTheme.typography.forSize(size)
    Text(s,modifier.centerLabel(s, style.fontSize),color = color,style = style,
        fontWeight = if (bold) FontWeight.Medium else FontWeight.Normal,
        maxLines = lines,overflow = TextOverflow.Ellipsis)
}
@Composable
fun Tool(icon: UiIcon, text: String, color: Color = ink, action: () -> Unit) {
    PressIconButton(onClick = action) { Icon(icon, text, Modifier.size(24.dp), color) }
}
@Composable
fun Action(text: String, modifier: Modifier = Modifier, primary: Boolean = true, icon: UiIcon? = null,
           shape: Shape = small, enabled: Boolean = true, action: () -> Unit) {
    val press = rememberPressSource()
    Button(onClick = action, modifier.heightIn(min = if (primary) 52.dp else 48.dp).pressScale(press), interactionSource = press, enabled = enabled, shape = shape, contentPadding = PaddingValues(16.dp, 8.dp),
        colors = if (primary) ButtonDefaults.buttonColors(contentColor = filledButtonContent)
            else ButtonDefaults.buttonColors(containerColor = soft, contentColor = ink)) {
        if (icon != null) { Icon(icon,null,Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Label(text, 14, LocalContentColor.current, true)
    }
}
// Compact primary action for dense rows: a 36.dp pill inside a full-size 48.dp touch target.
@Composable
fun CompactAction(text: String, modifier: Modifier = Modifier, action: () -> Unit) {
    val press = rememberPressSource()
    Box(modifier.heightIn(min = 48.dp).pressScale(press)
        .clickable(interactionSource = press, indication = null, role = Role.Button, onClick = action),
        contentAlignment = Alignment.Center) {
        Box(Modifier.height(36.dp).clip(small).background(brandOrange).padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center) {
            Label(text, 14, filledButtonContent, true)
        }
    }
}
@Composable
internal fun TabHeader(title: String, color: Color = ink, trailing: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 66.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f).semantics { heading() }, color = color,
            style = MaterialTheme.typography.headlineMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        // Align the 24dp glyph to the content edge, keeping the full 48dp button.
        Row(Modifier.offset(x = 12.dp), verticalAlignment = Alignment.CenterVertically, content = trailing)
    }
}

@Composable
fun Bar(title: String, onBack: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val vm = model
    Box(Modifier.fillMaxWidth().heightIn(min = 60.dp)) {
        Box(Modifier.align(Alignment.CenterStart).offset(x = (-12).dp)) {
            Tool(UiIcon.ChevronLeft,"返回") { if (onBack == null) vm.back() else onBack() }
        }
        Box(Modifier.align(Alignment.Center).padding(horizontal = 64.dp)) {
            Label(title,18,bold = true,modifier = Modifier.semantics { heading() })
        }
        Row(Modifier.align(Alignment.CenterEnd).offset(x = 12.dp),verticalAlignment = Alignment.CenterVertically,content = trailing)
    }
}
@Composable
fun Heading(text: String, sub: String = "", trailing: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        FlowRow(Modifier.weight(1f),horizontalArrangement = Arrangement.spacedBy(gridGap)) {
            Text(text, Modifier.align(Alignment.CenterVertically).semantics { heading() }, color = ink,
                style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold, maxLines = 1,
                overflow = TextOverflow.Ellipsis)
            if (sub.isNotBlank()) Label(sub,12,muted,modifier = Modifier.align(Alignment.CenterVertically))
        }
        trailing()
    }
}
@Composable
fun ExpandFromTop(visible: Boolean, content: @Composable () -> Unit) {
    AnimatedVisibility(
        visible = visible,
        enter = expandVertically(expandFrom = Alignment.Top, animationSpec = CinemaMotion.spatial()),
        exit = shrinkVertically(shrinkTowards = Alignment.Top, animationSpec = CinemaMotion.spatial())
    ) { content() }
}

@Composable
fun Segments(labels: List<String>, value: Int, change: (Int) -> Unit) {
    if (labels.isEmpty()) return
    BoxWithConstraints(Modifier.fillMaxWidth().clip(small).border(1.dp,line,small).padding(horizontal = 4.dp)) {
        val width = maxWidth / labels.size
        val left by animateDpAsState(width * value.coerceAtLeast(0),CinemaMotion.spatial(),label = "分段选中位置")
        if (value in labels.indices) Box(Modifier.matchParentSize().padding(vertical = 4.dp)
            .wrapContentWidth(Alignment.Start).offset { IntOffset(left.roundToPx(),0) }
            .width(width).background(brandTint,RoundedCornerShape(4.dp)))
        Row(Modifier.fillMaxWidth().selectableGroup()) {
            labels.forEachIndexed { i,t ->
                val selected = i == value
                Box(Modifier.weight(1f).heightIn(min = 48.dp)
                    .selectable(selected,role = Role.Tab) { change(i) }.padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center) {
                    Label(t, 14, if (selected) accentText else muted, selected)
                }
            }
        }
    }
}
@Composable
fun Screen(title: String, tools: @Composable RowScope.() -> Unit = {}, body: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = pageMargin)) {
        Bar(title, trailing = tools)
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(top = 12.dp,bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp), content = body)
    }
}
@Composable
fun Empty(text: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 42.dp), contentAlignment = Alignment.Center) { Label(text, 14, muted) }
}

@Composable
fun Art(source: String, modifier: Modifier, desc: String? = null, fit: ContentScale = ContentScale.Crop,
        size: ArtSize = ArtSize.Preview, onRatio: ((Float) -> Unit)? = null,
        fallback: Painter? = null, onBitmap: ((ImageBitmap) -> Unit)? = null) {
    fun measured(result: coil.compose.AsyncImagePainter.State.Success) {
        val image = result.result.drawable
        if (image.intrinsicHeight > 0 && image.intrinsicWidth > 0) onRatio?.invoke(image.intrinsicWidth.toFloat()/image.intrinsicHeight)
        (image as? android.graphics.drawable.BitmapDrawable)?.bitmap?.let { onBitmap?.invoke(it.asImageBitmap()) }
    }
    when {
        source.isBlank() -> Box(modifier.background(soft), contentAlignment = Alignment.Center) {
            Icon(UiIcon.Film, desc, Modifier.size(34.dp), muted)
        }
        Edition.hasExamples && (source.startsWith("p:") || source.startsWith("s:")) -> {
            val bitmap = Edition.exampleBitmap(source) ?: return Box(modifier)
            if (onRatio != null) SideEffect { if (bitmap.height > 0) onRatio(bitmap.width.toFloat()/bitmap.height) }
            Image(bitmap, desc, modifier, contentScale = fit)
            if (onBitmap != null) SideEffect { onBitmap(bitmap) }
        }
        source.startsWith("profile:") || source.startsWith("still:") -> {
            val api = model.api
            var previewOnly by remember(source, size) { mutableStateOf(false) }
            val request = remember(api, source, size, previewOnly) {
                api.artwork(source, size == ArtSize.Original && !previewOnly)
            }
            AsyncImage(request, desc, api.posters, modifier, contentScale = fit, placeholder = fallback,
                error = fallback, onSuccess = ::measured, onError = { if (size == ArtSize.Original) previewOnly = true })
        }
        source.startsWith("https://") -> {
            val vm = model
            val cloud = vm.session
            val context = LocalContext.current
            var previewOnly by remember(source,cloud?.id,size) { mutableStateOf(false) }
            val request = remember(context,source,cloud,size,previewOnly) {
                cloud?.let { imageRequest(context,it,source,if (previewOnly) ArtSize.Preview else size) }
            }
            AsyncImage(request,desc,vm.cloudImages,modifier,contentScale = fit, placeholder = fallback, error = fallback, onSuccess = ::measured,
                onError = { if (size == ArtSize.Original) previewOnly = true })
        }
        else -> {
            val context = LocalContext.current
            val data = remember(context,source,size) {
                val local = when {
                    source == "avatar" -> R.drawable.avatar
                    source.startsWith("/") -> File(source)
                    else -> source
                }
                if (size == ArtSize.Original) coil.request.ImageRequest.Builder(context)
                    .data(local).viewerSize().build() else local
            }
            AsyncImage(data,desc,modifier,contentScale = fit, placeholder = fallback, error = fallback, onSuccess = ::measured)
        }
    }
}
