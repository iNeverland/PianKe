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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*

import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.ui.text.input.*
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.window.DialogWindowProvider
import android.os.Build
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics

@Composable
fun photoPicker(vm: PianKe, done: (String) -> Unit): () -> Unit {
    val picker = rememberLauncherForActivityResult(PickVisualMedia()) { uri -> if (uri != null) vm.image(uri,done) }
    return { picker.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }
}

private data class FormInputLook(
    val light: Boolean, val text: Color, val secondary: Color, val muted: Color, val accent: Color,
    val background: Color, val radius: Dp, val height: Dp, val style: TextStyle
)

@Composable
private fun formInputLook(): FormInputLook {
    val light = paper.red > .5f
    return if (light) FormInputLook(
        light = true, text = LightInk, secondary = LightBody, muted = LightMuted, accent = LightAccentText,
        background = LightCard, radius = 16.dp, height = 56.dp,
        style = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
            fontSize = 14.sp, lineHeight = 22.sp, letterSpacing = 0.sp)
    ) else FormInputLook(
        light = false, text = MovieTextPrimary, secondary = MovieTextSecondary, muted = MovieTextMuted,
        accent = MovieAccentText, background = soft.copy(alpha = .70f), radius = 12.dp, height = 44.dp,
        style = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium,
            fontSize = 15.sp, lineHeight = 22.sp, letterSpacing = 0.sp)
    )
}

private fun Modifier.formInputSurface(look: FormInputLook): Modifier {
    val shape = RoundedCornerShape(look.radius)
    return this.then(
        if (look.light) Modifier.shadow(InputShadowElevation, shape, clip = false,
            ambientColor = InputShadowColor, spotColor = InputShadowColor) else Modifier
    ).clip(shape).background(look.background)
}

@Composable
fun SearchField(hint: String, value: String, submit: (() -> Unit)? = null,
                autoFocus: Boolean = false, modifier: Modifier = Modifier, change: (String) -> Unit) {
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val requester = remember { FocusRequester() }
    var requested by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(autoFocus) {
        if (autoFocus && !requested) {
            requester.requestFocus()
            requested = true
        }
    }
    val look = formInputLook()
    val interaction = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    fun search() { focus.clearFocus(); if (value.isNotBlank()) submit?.invoke() }
    BasicTextField(value, change, modifier.fillMaxWidth().focusRequester(requester).formInputSurface(look)
        .semantics { contentDescription = hint }, singleLine = true,
        interactionSource = interaction, cursorBrush = SolidColor(MovieAccent),
        textStyle = look.style.copy(color = look.text),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { search() }),
        decorationBox = { field ->
            Row(Modifier.fillMaxWidth().height(look.height)
                .padding(start = if (look.light) 16.dp else 14.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Icon(UiIcon.Search, null, Modifier.size(20.dp), if (focused) look.accent else look.secondary)
                Box(Modifier.weight(1f).padding(start = if (look.light) 12.dp else 10.dp, end = 4.dp),
                    contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) Text(hint, color = look.muted, style = look.style.copy(color = look.muted), maxLines = 1)
                    field()
                }
                if (value.isNotEmpty()) {
                    Tool(UiIcon.X, "清空搜索", look.muted) {
                        change("")
                        requester.requestFocus()
                        keyboard?.show()
                    }
                    if (submit != null) PressTextButton({ search() }, enabled = value.isNotBlank()) { Text("搜索") }
                }
            }
        }
    )
}

@Composable
fun Field(title: String, value: String, modifier: Modifier = Modifier, multi: Boolean = false,
          secret: Boolean = false, numeric: Boolean = false, search: (() -> Unit)? = null, update: (String) -> Unit) {
    val placeholder = when (title) {
        "标题 *" -> "输入影片名称"
        "原始标题" -> "输入原始标题"
        "导演" -> "导演姓名"
        "观后感" -> "写下你的感受…"
        "邮箱" -> "输入邮箱地址"
        "邮箱验证码" -> "输入验证码"
        "昵称" -> "选填"
        "当前密码" -> "输入当前密码"
        "新密码" -> "输入新密码"
        "确认新密码" -> "再次输入新密码"
        "密码" -> "输入密码"
        else -> ""
    }
    val interaction = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    var reveal by remember { mutableStateOf(false) }
    val look = formInputLook()
    val hPad = if (look.light) 16.dp else 14.dp
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, color = if (focused) look.accent else look.secondary, maxLines = 2,
            style = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium,
                fontSize = 12.sp, lineHeight = 18.sp, letterSpacing = 0.sp))
        BasicTextField(value, update, Modifier.fillMaxWidth().formInputSurface(look)
            .semantics { contentDescription = title },
            interactionSource = interaction, textStyle = look.style.copy(color = look.text),
            singleLine = !multi, maxLines = if (multi) 8 else 1,
            decorationBox = { field ->
                Row(Modifier.fillMaxWidth().then(if (multi) Modifier.heightIn(min = 104.dp) else Modifier.height(look.height))
                    .padding(start = hPad, end = if (secret) 0.dp else hPad,
                        top = if (multi) 14.dp else 0.dp, bottom = if (multi) 14.dp else 0.dp),
                    verticalAlignment = if (multi) Alignment.Top else Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = if (multi) Alignment.TopStart else Alignment.CenterStart) {
                        if (value.isEmpty() && placeholder.isNotEmpty()) {
                            Text(placeholder, color = look.muted, style = look.style.copy(color = look.muted), maxLines = if (multi) 3 else 1)
                        }
                        field()
                    }
                    if (secret) Tool(if (reveal) UiIcon.EyeOff else UiIcon.Eye,
                        if (reveal) "隐藏密码" else "显示密码", look.secondary) { reveal = !reveal }
                }
            },
            cursorBrush = SolidColor(MovieAccent),
            visualTransformation = if (secret && !reveal) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardActions = KeyboardActions(onSearch = { search?.invoke() }),
            keyboardOptions = KeyboardOptions(imeAction = if (search != null) ImeAction.Search else ImeAction.Default, keyboardType = when {
                secret -> KeyboardType.Password
                title == "邮箱" -> KeyboardType.Email
                numeric -> KeyboardType.Decimal
                else -> KeyboardType.Text
            }))
    }
}
@Composable
fun Modifier.behindDialog(visible: Boolean): Modifier {
    if (Build.VERSION.SDK_INT < 31) return this
    val radius by androidx.compose.animation.core.animateDpAsState(if (visible) 4.dp else 0.dp,CinemaMotion.effects(), label = "弹窗背景")
    return blur(radius)
}
val dialogPaper @Composable get() = MaterialTheme.colorScheme.surfaceContainerHighest.copy(if (Build.VERSION.SDK_INT >= 31) .965f else .99f)

@Composable
fun GlassWindow() {
    val window = (LocalView.current.parent as? DialogWindowProvider)?.window
    if (Build.VERSION.SDK_INT >= 31) DisposableEffect(window) {
        window?.setBackgroundBlurRadius(45)
        onDispose { window?.setBackgroundBlurRadius(0) }
    }
}
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateField(label: String, date: String, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val look = formInputLook()
    val hPad = if (look.light) 16.dp else 14.dp
    Column(Modifier.fillMaxWidth().clickable(onClick = { open = true }), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, color = look.secondary, maxLines = 2,
            style = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium,
                fontSize = 12.sp, lineHeight = 18.sp, letterSpacing = 0.sp))
        Row(Modifier.fillMaxWidth().formInputSurface(look).height(look.height).padding(start = hPad, end = hPad),
            verticalAlignment = Alignment.CenterVertically) {
            Text(date.replace("-", "/").ifBlank { "选择日期" }, color = if (date.isBlank()) look.muted else look.text,
                modifier = Modifier.weight(1f), maxLines = 1, style = look.style.copy(color = if (date.isBlank()) look.muted else look.text))
            Icon(UiIcon.CalendarDays, null, Modifier.size(16.dp), look.secondary)
        }
    }
    if (open) {
        val vm = model
        DisposableEffect(vm) {
            vm.dateOpen = true
            onDispose { vm.dateOpen = false }
        }
        val state = remember {
            val initial = runCatching { LocalDate.parse(date) }.getOrDefault(LocalDate.now())
            DatePickerState(locale = java.util.Locale.SIMPLIFIED_CHINESE,
                initialSelectedDateMillis = initial.toEpochDay()*86400000L,
                yearRange = minOf(1888,initial.year)..maxOf(2100,initial.year))
        }
        DatePickerDialog(onDismissRequest = { open = false },shape = round,
            colors = DatePickerDefaults.colors(containerColor = dialogPaper), confirmButton = {
                PressTextButton({
                    state.selectedDateMillis?.let { change(LocalDate.ofEpochDay(it/86400000L).toString()) }
                    open = false
                }, enabled = state.selectedDateMillis != null) { Text("确定") }
            }, dismissButton = {
                PressTextButton({ open = false }) { Text("取消") }
                PressTextButton({ change(today()); open = false }) { Text("今天") }
            }) {
            GlassWindow()
            DatePicker(state, title = null, headline = null, showModeToggle = false,
                colors = DatePickerDefaults.colors(containerColor = Color.Transparent,todayContentColor = accentText,currentYearContentColor = accentText))
        }
    }
}

@Composable
fun Add(vm: PianKe) {
    var q by rememberSaveable { mutableStateOf("") }
    var results by remember { mutableStateOf<List<Hit>?>(null) }
    var token by remember { mutableStateOf("") }
    var pairing by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    fun search() {
        val query = q.trim()
        focus.clearFocus()
        if (query.isBlank()) return
        if (!vm.api.paired) { pairing = true; return }
        vm.task({ vm.api.search(query) }) { if (query == q.trim()) results = it }
    }
    if (pairing) {
        val dismiss = { pairing = false; token = "" }
        AlertDialog(onDismissRequest = dismiss, containerColor = dialogPaper,
            title = { GlassWindow(); Label("连接片刻片源服务",19,bold = true) },
            text = {
                Column {
                    Label("登录片刻账号后可直接搜索 TMDB，片库会切换到云端。也可以使用已有的设备注册口令。",14,muted,lines = 5)
                    Action("登录片刻账号",Modifier.fillMaxWidth()) { dismiss(); vm.show("登录") }
                    Field("设备注册口令（可选）",token,secret = true) { token = it }
                }
            }, dismissButton = { PressTextButton({ dismiss() }) { Text("取消") } },
            confirmButton = {
                PressTextButton({
                    val code = token.trim()
                    vm.task({ vm.api.register(code) }) {
                        dismiss()
                        search()
                    }
                },enabled = token.isNotBlank() && !vm.busy) { Text("连接并搜索") }
            })
    }
    Column(Modifier.fillMaxSize().systemBarsPadding().behindDialog(pairing)) {
        Box(Modifier.padding(horizontal = pageMargin)) { Bar("添加影视") }
        // Keep the search field aligned with results while leaving room to draw its shadow.
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(horizontal = pageMargin, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(gridGap)) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Heading("从 TMDB 导入")
                    SearchField("输入片名搜索",q,{ search() }) { q = it; results = null }
                    if (Edition.hasExamples && q.isBlank()) {
                        Heading("搜索示例")
                        Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("夏日","潮汐","沙海","夜曲").forEach { term ->
                                Action(term,primary = false) { q = term }
                            }
                        }
                    } else if (Edition.hasExamples && vm.sample && results == null) {
                        val examples = vm.library.films.filter { it.id.startsWith("sample") &&
                            (it.title.contains(q.trim()) || it.original.contains(q.trim(),true)) }
                        if (examples.isNotEmpty()) Label("示例片库 · 本地搜索结果",12,subtle,modifier = Modifier.padding(top = 8.dp))
                        examples.forEach { f ->
                            Row(Modifier.fillMaxWidth().clip(small).clickable(onClick = {
                                vm.draft = f.copy(id = newId(),added = "",status = "想看",ep = 0,pin = false,
                                    segments = f.segments.map { it.copy(label = "") })
                                vm.show("编辑")
                            }).padding(vertical = 12.dp),verticalAlignment = Alignment.CenterVertically) {
                                Art(f.poster,Modifier.size(72.dp,108.dp).clip(cardShape))
                                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                                    Label(f.title,16,bold = true)
                                    Label("${f.original} · ${f.release.take(4)}",13,muted)
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Label("${f.type}   ",13,muted)
                                        Rating(f)
                                    }
                                }
                                Icon(UiIcon.Plus,"导入",Modifier.size(19.dp))
                            }
                        }
                    }
                }
            }
            if (results?.isEmpty() == true) item { Empty("未找到影视") }
            items(results.orEmpty(), key = { "hit:" + it.format + ":" + it.id }, contentType = { "hit" }) { hit ->
                val existing = vm.library.imported(hit.format, hit.id)
                val poster by produceState<coil.request.ImageRequest?>(null,hit.poster,vm.session) {
                    value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                        runCatching { vm.api.thumbnail(hit.poster) }.getOrNull()
                    }
                }
                Row(Modifier.fillMaxWidth().clip(small).clickable(onClick = {
                    if (existing != null) vm.show("详情",existing.id)
                    else {
                        val origin = vm.current
                        vm.task({ vm.api.detail(hit) }) {
                            if (vm.current === origin) { vm.draft = it; vm.show("编辑") }
                        }
                    }
                }).padding(vertical = 12.dp),verticalAlignment = Alignment.CenterVertically) {
                    val cover = Modifier.size(72.dp,108.dp).clip(cardShape)
                    if (poster != null) coil.compose.AsyncImage(poster,null,vm.api.posters,cover,contentScale = ContentScale.Crop)
                    else Art("",cover)
                    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                        Label(hit.title,16,bold = true)
                        Label("${hit.type} · ${hit.year}   ${hit.original}",13,muted)
                        if (hit.rating > 0) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(UiIcon.Star, "评分", Modifier.size(12.dp), accentText)
                            Label(hit.rating.toString(),12,accentText)
                        }
                    }
                    if (existing != null) {
                        Label("已在片库",13,accentText)
                        Icon(UiIcon.ChevronRight, null, Modifier.size(16.dp), accentText)
                    } else Icon(UiIcon.Plus,"导入",Modifier.size(19.dp))
                }
            }
        }
        Action("手动添加影视",Modifier.fillMaxWidth().padding(start = pageMargin, end = pageMargin, top = 12.dp, bottom = 18.dp),icon = UiIcon.Pencil) {
            vm.draft = Film(title = q.trim()); vm.show("编辑")
        }
    }
}

@Composable
fun Editor(vm: PianKe, existing: Film?) {
    val source = remember { existing ?: vm.draft }
    var f by remember { mutableStateOf(source) }
    var rating by remember { mutableStateOf(f.rating.takeIf { it != 0.0 }?.toString().orEmpty()) }
    var total by remember { mutableStateOf(f.total.takeIf { it > 0 }?.toString().orEmpty()) }
    var duration by remember { mutableStateOf(f.runtime.takeIf { it > 0 }?.toString().orEmpty()) }
    val poster = photoPicker(vm) { f = f.copy(poster = it) }
    var editingSegments by remember { mutableStateOf(false) }
    var editingCover by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    fun leave() {
        if (f != source || (rating.toDoubleOrNull() ?: 0.0) != source.rating ||
            (total.toIntOrNull() ?: 0) != source.total || (duration.toIntOrNull() ?: 0) != source.runtime) vm.sheet("放弃修改")
        else vm.back()
    }
    BackHandler { if (editingCover) editingCover = false else leave() }
    if (editingCover) {
        CoverEditor(vm,f,{ editingCover = false }) { f = it; editingCover = false }
        return
    }
    if (editingSegments) SegmentEditor(f.segments,{ editingSegments = false }) {
        f = f.copy(segments = it)
        editingSegments = false
    }
    Column(Modifier.systemBarsPadding().padding(horizontal = pageMargin).behindDialog(editingSegments)) {
        Bar(if (existing == null) "添加影视" else "编辑影视",onBack = { leave() }) {
            PressTextButton({
                val score = rating.ifBlank { "0" }.toDoubleOrNull()
                val count = total.ifBlank { "0" }.toIntOrNull()
                val runtime = duration.ifBlank { "0" }.toIntOrNull()
                when {
                    f.title.isBlank() -> vm.message("请输入片名")
                    score == null || score !in 0.0..10.0 -> vm.message("评分需在 0 到 10 之间")
                    count == null || count !in 0..100000 || runtime == null || runtime !in 0..99999 -> vm.message("请检查集数和时长")
                    else -> {
                        val grouped = f.type == "综艺" && f.segments.isNotEmpty()
                        val size = if (grouped) f.segments.size else count
                        val episode = if (grouped) f.segments.count { it.label.isNotBlank() } else f.ep.coerceAtMost(size)
                        val updated = f.copy(title = f.title.trim(), rating = score, runtime = runtime, total = size,
                            ep = if (f.status == "已看完") size else episode, segments = if (grouped) f.segments else emptyList())
                        vm.commit(vm.library.save(updated), feedback = true) {
                            vm.back()
                            if (existing == null) { vm.back(); vm.show("详情",updated.id) }
                        }
                    }
                }
            }, enabled = !vm.busy) { Text("保存") }
        }
        Column(Modifier.verticalScroll(scroll).padding(top = sectionGap,bottom = 40.dp),
            verticalArrangement = Arrangement.spacedBy(sectionGap)) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                BoxWithConstraints(Modifier.fillMaxWidth()) {
                    val posterWidth = minOf(maxWidth / 3,120.dp)
                    Row(horizontalArrangement = Arrangement.spacedBy(20.dp),verticalAlignment = Alignment.CenterVertically) {
                        Art(f.poster,Modifier.width(posterWidth).aspectRatio(2f/3f).clip(cardShape)
                            .clickable(onClick = { poster() }),"更换海报")
                        Column(Modifier.weight(1f),verticalArrangement = Arrangement.spacedBy(fieldGap)) {
                            Field("标题 *",f.title) { f = f.copy(title = it) }
                            Field("原始标题",f.original) { f = f.copy(original = it) }
                        }
                    }
                }
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp),horizontalArrangement = Arrangement.SpaceBetween) {
                    PressTextButton({ poster() },contentPadding = PaddingValues(0.dp)) {
                        Icon(UiIcon.ImagePlus,null,Modifier.size(16.dp),brandOrange)
                        Label("  选择海报",13,accentText)
                    }
                    if (f.poster.isNotBlank()) PressTextButton({ f = f.copy(poster = "") },contentPadding = PaddingValues(0.dp)) {
                        Label("移除海报",13,subtle)
                    }
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.heightIn(min = 48.dp),verticalAlignment = Alignment.CenterVertically) {
                    Label("横版背景图",16,bold = true,modifier = Modifier.weight(1f))
                    PressTextButton({ editingCover = true },contentPadding = PaddingValues(0.dp)) {
                        Icon(UiIcon.Pencil,null,Modifier.size(15.dp),brandOrange)
                        Label(" 设置",13,accentText,true)
                    }
                }
                CoverPreview(f,Modifier.clickable { editingCover = true })
            }
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Label("影视类型",16,bold = true)
                Choices(types,types.indexOf(f.type)) { f = f.copy(type = types[it]) }
            }
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Label("观看状态",16,bold = true)
                Segments(states,states.indexOf(f.status)) { f = f.copy(status = states[it]) }
            }
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val compact = maxWidth < 300.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
                Column(verticalArrangement = Arrangement.spacedBy(fieldGap)) {
                    FlowRow(maxItemsInEachRow = if (compact) 1 else 2,
                        horizontalArrangement = Arrangement.spacedBy(16.dp),verticalArrangement = Arrangement.spacedBy(fieldGap)) {
                        Field("导演",f.director,Modifier.weight(1f)) { f = f.copy(director = it) }
                        Box(Modifier.weight(1f)) { DateField("上映日期",f.release) { f = f.copy(release = it) } }
                    }
                    FlowRow(maxItemsInEachRow = if (compact) 2 else 3,
                        horizontalArrangement = Arrangement.spacedBy(gridGap),verticalArrangement = Arrangement.spacedBy(fieldGap)) {
                        Field("时长（分钟）",duration,Modifier.weight(1f),numeric = true) { duration = it }
                        Field("总集数",total,Modifier.weight(1f),numeric = true) { total = it }
                        Field("公众评分",rating,Modifier.weight(1f),numeric = true) { rating = it }
                    }
                    if (f.type == "综艺") Option(UiIcon.LayoutGrid,"分段设置","${f.segments.size} 段") { editingSegments = true }
                    Field("国家 / 地区",f.country) { f = f.copy(country = it) }
                    Field("类型",f.genre) { f = f.copy(genre = it) }
                    Field("主演",f.actors) { f = f.copy(actors = it) }
                    Field("标签",f.tags) { f = f.copy(tags = it) }
                    Field("剧情简介",f.synopsis,multi = true) { f = f.copy(synopsis = it) }
                }
            }
        }
    }
}

@Composable
internal fun CoverPreview(f: Film, modifier: Modifier = Modifier) {
    Box(Modifier.fillMaxWidth().aspectRatio(1.78f).clip(round).then(modifier)) {
        Art(f.backdrop,Modifier.fillMaxSize().then(if (f.backdrop == f.poster && f.poster.isNotBlank()) Modifier.blur(18.dp) else Modifier),
            size = f.backdropSize)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Transparent,Color.Transparent,Color.Black.copy(.60f)))))
        Row(Modifier.align(Alignment.BottomStart).padding(14.dp),verticalAlignment = Alignment.CenterVertically) {
            Icon(UiIcon.Image,null,Modifier.size(16.dp),Color.White)
            Label("  " + when {
                f.custom.isNotEmpty() -> "自定义背景"
                Edition.hasExamples && f.landscape.startsWith("s:") -> "TMDB 横图 · 示例"
                f.landscape.isNotEmpty() -> "TMDB 横图"
                f.fallback.isNotEmpty() -> "备用剧照"
                f.poster.isNotEmpty() -> "模糊海报"
                else -> "设置横版背景图"
            },12,Color.White,true,Modifier.weight(1f))
            if (f.custom.isEmpty()) Label("自动",11,Color.White,true,
                Modifier.clip(CircleShape).background(Color.White.copy(.22f)).padding(9.dp,3.dp))
        }
    }
}

@Composable
internal fun CoverEditor(vm: PianKe, film: Film, close: () -> Unit, save: (Film) -> Unit) {
    var draft by remember { mutableStateOf(film) }
    val cover = photoPicker(vm) { draft = draft.copy(custom = it) }
    val pics = vm.library.photos.filter { it.movie == film.id }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = pageMargin)) {
        Bar("横版背景图",onBack = close) { PressTextButton({ save(draft) }) { Text("完成") } }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(vertical = 20.dp),verticalArrangement = Arrangement.spacedBy(16.dp)) {
            CoverPreview(draft)
            val auto = draft.custom.isEmpty()
            Row(Modifier.fillMaxWidth().clickable { draft = draft.copy(custom = "") }
                .clip(round).background(if (auto) brandTint else paper).border(1.dp,if (auto) brandOrange else line,round)
                .padding(14.dp),verticalAlignment = Alignment.CenterVertically) {
                Icon(UiIcon.RefreshCw,null,Modifier.size(20.dp),brandOrange)
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    Label("自动选择",14,bold = true)
                    Label("优先使用 TMDB 横图，其次使用备用剧照，两者都没有时模糊填充海报。",12,muted,lines = 4)
                }
                if (auto) Icon(UiIcon.CircleCheck,null,Modifier.size(19.dp),brandOrange)
            }
            Option(UiIcon.ImagePlus,"从相册选择","建议使用 16∶9 横图") { cover() }
            Heading("选择备用剧照","${pics.size} 张")
            pics.chunked(2).forEach { pair ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { pic ->
                        val selected = draft.fallback == pic.image
                        Shot(pic,Modifier.weight(1f).border(2.dp,if (selected) brandOrange else Color.Transparent,small)) {
                            draft = draft.copy(custom = "",fallback = if (selected) "" else pic.image)
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            Label("选好后点「完成」，并在编辑页保存。再次点选可取消备用剧照。",12,subtle,lines = 3)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SegmentEditor(initial: List<Segment>,dismiss: () -> Unit,save: (List<Segment>) -> Unit) {
    val draft = remember { initial.toMutableStateList() }
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val maxHeight = with(androidx.compose.ui.platform.LocalDensity.current) { LocalView.current.rootView.height.toDp() * .85f }
    PianKeSheet(onDismissRequest = dismiss, sheetState = sheet) {
        Column(Modifier.fillMaxWidth().heightIn(max = maxHeight).imePadding().padding(start = pageMargin,end = pageMargin,bottom = 28.dp)) {
            Heading("分段设置") { Tool(UiIcon.X,"关闭",action = dismiss) }
            Label("填入分段名表示已看，留空表示未看",12,muted)
            Column(Modifier.weight(1f,fill = false).verticalScroll(rememberScrollState()).padding(vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)) {
                draft.forEachIndexed { i,segment ->
                    Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Field("期号",segment.period,Modifier.weight(1f)) { draft[i] = segment.copy(period = it) }
                        Field("第 ${i+1} 段",segment.label,Modifier.weight(1f)) { draft[i] = segment.copy(label = it) }
                        Tool(UiIcon.Minus,"移除分段") { draft.removeAt(i) }
                    }
                }
                PressTextButton({ draft.add(Segment("第 ${draft.size+1} 期")) }) { Icon(UiIcon.Plus, null, Modifier.size(16.dp)); Text(" 添加分段") }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Action("取消",Modifier.weight(1f),false,action = dismiss)
                Action("保存分段",Modifier.weight(1f)) { save(draft.toList()) }
            }
        }
    }
}
