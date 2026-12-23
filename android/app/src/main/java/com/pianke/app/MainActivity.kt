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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*

import android.os.Build
import android.os.Bundle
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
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
val soft @Composable get() = MaterialTheme.colorScheme.surfaceContainer
val LocalModel = staticCompositionLocalOf<PianKe> { error("Missing model") }
val model @Composable get() = LocalModel.current
val LocalLayer = compositionLocalOf<GraphicsLayer?> { null }
val LocalOrigin = compositionLocalOf { Offset.Zero }
private val LocalPagePosition = compositionLocalOf { Offset.Zero }
@Composable
fun App(vm: PianKe) {
    val updates = (vm.app as PianKeApp).updates
    val showUpdate = updates.visible && vm.ready && vm.panel == null && !vm.dateOpen &&
        (updates.release?.required == true || vm.current.name in listOf("main","关于片刻","设置"))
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
    val overlay = vm.current.name == "照片"
    val detail = vm.current.name == "详情"
    SideEffect {
        val ctrl = WindowCompat.getInsetsController((view.context as ComponentActivity).window, view)
        if (!detail) ctrl.isAppearanceLightStatusBars = !dark && !overlay
        ctrl.isAppearanceLightNavigationBars = !dark && !overlay
    }
    CompositionLocalProvider(LocalModel provides vm) {
        PianKeTheme(colors) {
            Surface(Modifier.fillMaxSize()) {
                BackHandler(vm.stack.isNotEmpty() || vm.tab != 0) { vm.back() }
                if (vm.ready) key(vm.mode) {
                    val state = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
                    AnimatedContent(vm.current to vm.stack.size, Modifier.behindDialog(vm.panel != null || vm.dateOpen || showUpdate),
                        label = "页面", transitionSpec = {
                        val direction = if (targetState.second < initialState.second)
                            AnimatedContentTransitionScope.SlideDirection.Right else AnimatedContentTransitionScope.SlideDirection.Left
                        (slideIntoContainer(direction,CinemaMotion.slowSpatial()) { it/8 } +
                            fadeIn(CinemaMotion.slowEffects())) togetherWith
                            (fadeOut(CinemaMotion.effects()) + slideOutOfContainer(direction,CinemaMotion.spatial()) { it/12 })
                    }) { (p,_) ->
                        state.SaveableStateProvider(vm.mode + p.name + p.id) {
                            Box(Modifier.fillMaxSize().background(if (p.name == "照片") Color(0xFF131313) else paper).imePadding()) {
                                val f = vm.library.film(p.id)
                                when (p.name) {
                                    "main" -> MainTabs(vm,dark)
                                    "详情" -> if (f != null) Detail(vm, f)
                                    "编辑" -> Editor(vm, f)
                                    "添加" -> Add(vm)
                                    "照片" -> Viewer(vm, p.id)
                                    "照片墙" -> Wall(vm)
                                    "数据统计" -> Stats(vm)
                                    "添加剧照" -> AddPhoto(vm,p.id)
                                    "搜索影视","搜索日记" -> Search(vm, p.name)
                                    "统计片单" -> FilmList(vm, p)
                                    else -> Account(vm, p.name)
                                }
                            }
                        }
                    }
                    vm.panel?.let { key(it) { Panels(vm, it) } }
                    if (showUpdate) UpdateDialog(updates)
                }
                if (!vm.ready && vm.startupError) Column(Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Label("无法打开片库，原文件已保留",15,muted)
                    Action("重新读取") { vm.switch(vm.mode) }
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

// Capture only the scrolling page. The controls remain sharp above the blurred layer.
@Composable
fun Layered(content: @Composable () -> Unit, controls: @Composable BoxScope.() -> Unit) {
    val layer = rememberGraphicsLayer()
    var origin by remember { mutableStateOf(Offset.Zero) }
    var screen by remember { mutableStateOf(Offset.Zero) }
    Box(Modifier.fillMaxSize().onGloballyPositioned {
        origin = it.positionInWindow()
        screen = it.positionOnScreen()
    }) {
        Box(Modifier.fillMaxSize().drawWithContent {
            layer.record { this@drawWithContent.drawContent() }
            drawLayer(layer)
        }.background(paper)) {
            CompositionLocalProvider(LocalLayer provides layer,LocalPagePosition provides screen) { content() }
        }
        CompositionLocalProvider(LocalLayer provides layer, LocalOrigin provides origin) { controls() }
    }
}

// A dropdown lives in its own window. Sample the page at the popup's screen coordinates.
@Composable
fun Modifier.menuSurface(): Modifier {
    val page = LocalLayer.current
    val origin = LocalPagePosition.current
    val shade = MaterialTheme.colorScheme.surfaceContainerHigh
    if (page == null || Build.VERSION.SDK_INT < 31) return background(shade.copy(.97f))
    val blur = rememberGraphicsLayer()
    val radius = with(LocalDensity.current) { 18.dp.toPx() }
    val effect = remember(radius) { BlurEffect(radius,radius,TileMode.Clamp) }
    var point by remember { mutableStateOf(Offset.Zero) }
    return onGloballyPositioned { point = it.positionOnScreen() - origin }.drawBehind {
        blur.renderEffect = effect
        blur.record {
            translate(-point.x,-point.y) { drawLayer(page) }
        }
        drawLayer(blur)
        drawRect(shade.copy(.92f))
    }
}

@Composable
fun Glass(modifier: Modifier = Modifier, shape: Shape = CircleShape, body: @Composable () -> Unit) {
    val layer = LocalLayer.current
    val origin = LocalOrigin.current
    var pos by remember { mutableStateOf(Offset.Zero) }
    val blur = Build.VERSION.SDK_INT >= 31 && layer != null
    val fill = MaterialTheme.colorScheme.surfaceContainerHigh.copy(if (blur) .75f else .97f)
    Box(modifier.shadow(if (paper.red > .5f) 8.dp else 0.dp, shape, ambientColor = Color.Black.copy(.16f), spotColor = Color.Black.copy(.16f))
        .clip(shape).onGloballyPositioned { pos = it.positionInWindow() - origin }) {
        if (blur) Box(Modifier.matchParentSize().blur(22.dp).drawBehind {
            translate(-pos.x, -pos.y) { drawLayer(layer!!) }
        })
        Box(Modifier.matchParentSize().background(fill)
            .border(1.dp, Color.White.copy(if (paper.red > .5f) .7f else .16f), shape))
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
    val bg = paper
    Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Brush.verticalGradient(
        0f to bg.copy(0f), .4f to bg.copy(.16f), .62f to bg.copy(.52f), .80f to bg
     )).dockInsets().height(89.dp))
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
        state.SaveableStateProvider(tab) {
            when(tab) { 0 -> Home(vm); 1 -> Watching(vm); 2 -> Diary(vm); else -> Me(vm) }
        }
    }) {
        DockShade()
        Row(Modifier.align(Alignment.BottomCenter).dockInsets().padding(horizontal = pageMargin),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Glass(Modifier.weight(1f)) {
                val selectedBackground = selectedTabBackground(dark)
                val inactive = ink.copy(.88f)
                Row(Modifier.padding(4.dp).selectableGroup()) {
                    tabs.forEachIndexed { i,title ->
                        val selected = i == vm.tab
                        val bg = if (selected) selectedBackground else Color.Transparent
                        Column(Modifier.weight(1f).heightIn(min = 56.dp)
                            .selectable(selected,role = Role.Tab) {
                                view.performHapticFeedback(if (Build.VERSION.SDK_INT >= 34)
                                    HapticFeedbackConstants.SEGMENT_TICK else HapticFeedbackConstants.CLOCK_TICK)
                                vm.tab = i
                            }.background(bg,CircleShape).padding(vertical = 4.dp),
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                            Icon(icons[i], null, Modifier.size(24.dp), tint = if (selected) brandOrange else inactive)
                            Spacer(Modifier.height(4.dp))
                            Label(title,12,if (selected) accentText else inactive,selected)
                        }
                    }
                }
            }
            val addPress = rememberPressSource()
            FloatingActionButton(onClick = { vm.show("添加") }, Modifier.size(56.dp).pressScale(addPress), interactionSource = addPress,
                shape = CircleShape, containerColor = brandOrange, contentColor = filledButtonContent) {
                Icon(UiIcon.Plus, "添加影视", Modifier.size(28.dp))
            }
        }
    }
}

@Composable
fun Label(s: String, size: Int = 14, color: Color = ink, bold: Boolean = false,
          modifier: Modifier = Modifier, lines: Int = 1) {
    Text(s,modifier,color = color,style = MaterialTheme.typography.forSize(size),
        fontWeight = if (bold) FontWeight.Medium else FontWeight.Normal,
        maxLines = lines,overflow = TextOverflow.Ellipsis)
}
@Composable
fun Tool(icon: ImageVector, text: String, color: Color = ink, action: () -> Unit) {
    PressIconButton(onClick = action) { Icon(icon, text, Modifier.size(24.dp), color) }
}
@Composable
fun Action(text: String, modifier: Modifier = Modifier, primary: Boolean = true, icon: ImageVector? = null,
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
fun Bar(title: String, back: Boolean = true, onBack: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val vm = model
    Box(Modifier.fillMaxWidth().heightIn(min = 60.dp)) {
        if (back) {
            Box(Modifier.align(Alignment.CenterStart).offset(x = (-12).dp)) {
                Tool(UiIcon.ChevronLeft,"返回") { if (onBack == null) vm.back() else onBack() }
            }
            Box(Modifier.align(Alignment.Center).padding(horizontal = 64.dp)) {
                Label(title,18,bold = true,modifier = Modifier.semantics { heading() })
            }
        } else {
            Label(title,24,bold = true,modifier = Modifier.align(Alignment.CenterStart).padding(end = 96.dp).semantics { heading() })
        }
        Row(Modifier.align(Alignment.CenterEnd).offset(x = 12.dp),verticalAlignment = Alignment.CenterVertically,content = trailing)
    }
}
@Composable
fun Heading(text: String, sub: String = "", trailing: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        FlowRow(Modifier.weight(1f),horizontalArrangement = Arrangement.spacedBy(gridGap)) {
            Label(text,18,bold = true,modifier = Modifier.align(Alignment.CenterVertically).semantics { heading() })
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
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(top = 16.dp,bottom = 48.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp), content = body)
    }
}
@Composable
fun Empty(text: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 42.dp), contentAlignment = Alignment.Center) { Label(text, 14, muted) }
}

@Composable
fun Art(source: String, modifier: Modifier, desc: String? = null, fit: ContentScale = ContentScale.Crop,
        size: ArtSize = ArtSize.Preview, onRatio: ((Float) -> Unit)? = null,
        onBitmap: ((ImageBitmap) -> Unit)? = null) {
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
            val bitmap = Edition.exampleBitmap(source) ?: return
            if (onRatio != null) SideEffect { if (bitmap.height > 0) onRatio(bitmap.width.toFloat()/bitmap.height) }
            Image(bitmap, desc, modifier, contentScale = fit)
            if (onBitmap != null) SideEffect { onBitmap(bitmap) }
        }
        source.startsWith("https://") -> {
            val vm = model
            val cloud = vm.session
            val context = LocalContext.current
            var previewOnly by remember(source,cloud?.id,size) { mutableStateOf(false) }
            val request = remember(context,source,cloud,size,previewOnly) {
                cloud?.let { imageRequest(context,it,source,if (previewOnly) ArtSize.Preview else size) }
            }
            AsyncImage(request,desc,vm.cloudImages,modifier,contentScale = fit,onSuccess = ::measured,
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
            AsyncImage(data,desc,modifier,contentScale = fit,onSuccess = ::measured)
        }
    }
}
