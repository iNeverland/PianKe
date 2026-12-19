package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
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
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.semantics.selected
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
    override fun onStart() { super.onStart(); model.onForeground() }
    override fun onStop() { model.onBackground(); super.onStop() }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { App(model) }
    }
}

val Orange @Composable get() = if (paper.red > .5f) Color(0xFFEF7800) else Color(0xFFFF912A)
val subtle @Composable get() = if (paper.red > .5f) Color(0xFF868681) else Color(0xFFA29F99)
val line @Composable get() = if (paper.red > .5f) Color(0xFFEAE9E6) else Color(0xFF3D3B37)
val accent @Composable get() = MaterialTheme.colorScheme.primary
val peach @Composable get() = MaterialTheme.colorScheme.primaryContainer
@OptIn(ExperimentalTextApi::class)
val geist = FontFamily(*listOf(400,500,600,700).map { weight ->
    Font(R.font.geist, weight = FontWeight(weight), variationSettings = FontVariation.Settings(FontVariation.weight(weight)))
}.toTypedArray())
val ink @Composable get() = MaterialTheme.colorScheme.onSurface
val muted @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val paper @Composable get() = MaterialTheme.colorScheme.surface
val soft @Composable get() = MaterialTheme.colorScheme.surfaceContainer
val round = RoundedCornerShape(15.dp)
val small = RoundedCornerShape(11.dp)
val LocalModel = staticCompositionLocalOf<PianKe> { error("Missing model") }
val model @Composable get() = LocalModel.current
val LocalLayer = compositionLocalOf<GraphicsLayer?> { null }
val LocalOrigin = compositionLocalOf { Offset.Zero }
private val LocalPagePosition = compositionLocalOf { Offset.Zero }
@Composable
fun App(vm: PianKe) {
    val dark = when (vm.theme) { 1 -> false; 2 -> true; else -> isSystemInDarkTheme() }
    val colors = if (dark) darkColorScheme(primary = Color(0xFFFFA555), onPrimary = Color.Black,
        surface = Color(0xFF20201F), surfaceContainer = Color(0xFF2D2C2A), onSurface = Color(0xFFF7F5EF),
        onSurfaceVariant = Color(0xFFC2BFB9), secondaryContainer = Color(0xFF482E18), primaryContainer = Color(0xFF482E18))
    else lightColorScheme(primary = Color(0xFFC85F00), onPrimary = Color.White,
        surface = Color.White, surfaceContainer = Color(0xFFF7F7F5), onSurface = Color(0xFF22221F),
        onSurfaceVariant = Color(0xFF676762), secondaryContainer = Color(0xFFFFF1DF), primaryContainer = Color(0xFFFFF1DF))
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
        MaterialTheme(colorScheme = colors) {
            Surface(Modifier.fillMaxSize()) {
                BackHandler(vm.stack.isNotEmpty() || vm.tab != 0) { vm.back() }
                if (vm.ready) key(vm.mode) {
                    val state = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
                    AnimatedContent(vm.current to vm.stack.size, Modifier.behindDialog(vm.panel != null || vm.dateOpen),
                        label = "页面", transitionSpec = {
                        val direction = if (targetState.second < initialState.second)
                            AnimatedContentTransitionScope.SlideDirection.Right else AnimatedContentTransitionScope.SlideDirection.Left
                        (slideIntoContainer(direction) { it/5 } + fadeIn()) togetherWith
                            (fadeOut() + slideOutOfContainer(direction) { it/6 })
                    }) { (p,_) ->
                        state.SaveableStateProvider(vm.mode + p.name + p.id) {
                            Box(Modifier.fillMaxSize().background(if (p.name == "照片") Color(0xFF131313) else paper).imePadding()) {
                                val f = vm.library.film(p.id)
                                when (p.name) {
                                    "main" -> MainTabs(vm)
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
                }
                if (!vm.ready && vm.startupError) Column(Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Label("无法打开片库，原文件已保留",15,muted)
                    Action("重新读取") { vm.switch(vm.mode) }
                    if (Edition.hasExamples) Edition.LibraryButton(vm)
                }
                if (vm.busy) Box(Modifier.fillMaxSize().statusBarsPadding()) {
                    LinearProgressIndicator(Modifier.fillMaxWidth(), color = Orange, trackColor = soft)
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
    val shade = paper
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
        drawRect(shade.copy(.8f))
    }
}

@Composable
fun Glass(modifier: Modifier = Modifier, shape: Shape = CircleShape, body: @Composable () -> Unit) {
    val layer = LocalLayer.current
    val origin = LocalOrigin.current
    var pos by remember { mutableStateOf(Offset.Zero) }
    val blur = Build.VERSION.SDK_INT >= 31 && layer != null
    Box(modifier.shadow(9.dp, shape, ambientColor = ink.copy(.18f), spotColor = ink.copy(.18f))
        .clip(shape).onGloballyPositioned { pos = it.positionInWindow() - origin }) {
        if (blur) Box(Modifier.matchParentSize().blur(22.dp).drawBehind {
            translate(-pos.x, -pos.y) { drawLayer(layer!!) }
        })
        Box(Modifier.matchParentSize().background((if (paper.red > .5f) Color.White else Color(0xFF2A2927)).copy(if (blur) .75f else .97f))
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
fun MainTabs(vm: PianKe) {
    val tabs = listOf("影院","追剧","日记","我的")
    val icons = listOf(UiIcon.Clapperboard, UiIcon.TvMinimalPlay, UiIcon.BookOpen, UiIcon.UserRound)
    val state = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
    Layered({
        Crossfade(vm.tab, label = "切换栏目") { i ->
            state.SaveableStateProvider(i) {
                when(i) { 0 -> Home(vm); 1 -> Watching(vm); 2 -> Diary(vm); else -> Me(vm) }
            }
        }
    }) {
        DockShade()
        Row(Modifier.align(Alignment.BottomCenter).dockInsets().padding(horizontal = 17.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Glass(Modifier.weight(1f)) {
                Row(Modifier.padding(5.dp,4.dp)) {
                    tabs.forEachIndexed { i,title ->
                        val selected = i == vm.tab
                        val bg by animateColorAsState(if (selected) (if (paper.red > .5f) Color(0xABFFE0BD) else Color(0x26FF9625)) else Color.Transparent)
                        val color by animateColorAsState(if (selected) MaterialTheme.colorScheme.primary else ink.copy(.8f))
                        Column(Modifier.weight(1f).height(56.dp).clip(CircleShape).background(bg).semantics { this.selected = selected }
                            .clickable(role = Role.Tab, onClick = { vm.tab = i }),
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                            Icon(icons[i], null, Modifier.size(22.dp), tint = if (selected) Orange else color)
                            Spacer(Modifier.height(2.dp))
                            Label(title, 11, color, selected)
                        }
                    }
                }
            }
            FloatingActionButton(onClick = { vm.show("添加") }, Modifier.size(64.dp),
                shape = CircleShape, containerColor = Orange, contentColor = Color.White) {
                Box(Modifier.fillMaxSize().background(Brush.linearGradient(listOf(Color(0xFFFF9932),Color(0xFFF47700))))
                    .border(1.dp,Color.White.copy(.33f),CircleShape),contentAlignment = Alignment.Center) {
                    Icon(UiIcon.Plus, "添加影视", Modifier.size(31.dp))
                }
            }
        }
    }
}

@Composable
fun Label(s: String, size: Int = 14, color: Color = ink, bold: Boolean = false,
          modifier: Modifier = Modifier, lines: Int = 1) {
    Text(s, modifier, color = color, fontSize = size.sp, lineHeight = (size * 1.46).sp,
        fontFamily = geist, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal, maxLines = lines,
        overflow = TextOverflow.Ellipsis, letterSpacing = 0.sp)
}
@Composable
fun Tool(icon: ImageVector, text: String, color: Color = ink, action: () -> Unit) {
    IconButton(onClick = action) { Icon(icon, text, Modifier.size(21.dp), color) }
}
@Composable
fun Action(text: String, modifier: Modifier = Modifier, primary: Boolean = true, icon: ImageVector? = null,
           shape: Shape = small, enabled: Boolean = true, action: () -> Unit) {
    Button(onClick = action, modifier, enabled = enabled, shape = shape, contentPadding = PaddingValues(12.dp, 6.dp),
        colors = ButtonDefaults.buttonColors(containerColor = if (primary) Orange else soft, contentColor = if (primary) Color.White else ink)) {
        if (icon != null) { Icon(icon,null,Modifier.size(17.dp)); Spacer(Modifier.width(5.dp)) }
        Label(text, 14, LocalContentColor.current, true)
    }
}
@Composable
fun Bar(title: String, back: Boolean = true, onBack: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val vm = model
    Box(Modifier.fillMaxWidth().heightIn(min = if (back) 54.dp else 62.dp)) {
        if (back) {
            Box(Modifier.align(Alignment.CenterStart).offset(x = (-12).dp)) {
                Tool(UiIcon.ChevronLeft,"返回") { if (onBack == null) vm.back() else onBack() }
            }
            Box(Modifier.align(Alignment.Center).padding(horizontal = 62.dp)) {
                Label(title,17,bold = true)
            }
        } else {
            Label(title,26,bold = true,modifier = Modifier.align(Alignment.CenterStart))
        }
        Row(Modifier.align(Alignment.CenterEnd).offset(x = 9.dp),verticalAlignment = Alignment.CenterVertically,content = trailing)
    }
}
@Composable
fun Heading(text: String, sub: String = "", trailing: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 46.dp), verticalAlignment = Alignment.CenterVertically) {
        Label(text, 18, bold = true)
        if (sub.isNotBlank()) Label("  $sub", 12, muted)
        Spacer(Modifier.weight(1f))
        trailing()
    }
}
@Composable
fun Segments(labels: List<String>, value: Int, change: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth().clip(small).background(soft).padding(4.dp)) {
        labels.forEachIndexed { i,t ->
            val selected = i == value
            val bg by animateColorAsState(if (selected) paper else Color.Transparent)
            Box(Modifier.weight(1f).height(34.dp).shadow(if (selected) 2.dp else 0.dp, RoundedCornerShape(9.dp))
                .background(bg).clickable(onClick = { change(i) }), contentAlignment = Alignment.Center) {
                Label(t, 13, if (selected) ink else muted, selected)
            }
        }
    }
}
@Composable
fun Screen(title: String, tools: @Composable RowScope.() -> Unit = {}, body: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp)) {
        Bar(title, trailing = tools)
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 30.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp), content = body)
    }
}
@Composable
fun Empty(text: String) {
    Box(Modifier.fillMaxWidth().padding(vertical = 42.dp), contentAlignment = Alignment.Center) { Label(text, 14, muted) }
}

@Composable
fun Art(source: String, modifier: Modifier, desc: String? = null, fit: ContentScale = ContentScale.Crop, onRatio: ((Float) -> Unit)? = null) {
    fun measured(result: coil.compose.AsyncImagePainter.State.Success) {
        val image = result.result.drawable
        if (image.intrinsicHeight > 0 && image.intrinsicWidth > 0) onRatio?.invoke(image.intrinsicWidth.toFloat()/image.intrinsicHeight)
    }
    when {
        source.isBlank() -> Box(modifier.background(soft), contentAlignment = Alignment.Center) {
            Icon(UiIcon.Film, desc, Modifier.size(34.dp), muted)
        }
        Edition.hasExamples && (source.startsWith("p:") || source.startsWith("s:")) -> {
            val bitmap = Edition.examplePainter(source) ?: return
            if (onRatio != null) SideEffect { onRatio(bitmap.intrinsicSize.width/bitmap.intrinsicSize.height) }
            Image(bitmap, desc, modifier, contentScale = fit)
        }
        source.startsWith("https://") -> {
            val cloud = model.session
            val signed by produceState<String?>(null, source, cloud) {
                value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    runCatching { cloud?.signed(source) }.getOrNull()
                }
            }
            AsyncImage(coil.request.ImageRequest.Builder(LocalContext.current)
                .data(signed).memoryCacheKey(source).diskCachePolicy(coil.request.CachePolicy.DISABLED).build(),
                desc,modifier,contentScale = fit,onSuccess = ::measured)
        }
        else -> AsyncImage(when {
            source == "avatar" -> R.drawable.avatar
            source.startsWith("/") -> File(source)
            else -> source
        }, desc, modifier, contentScale = fit,onSuccess = ::measured)
    }
}
