package com.pianke.app

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DatePickerState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import androidx.activity.compose.rememberLauncherForActivityResult

private data class EditStyle(
    val dark: Boolean,
    val primary: Color,
    val secondary: Color,
    val muted: Color,
    val accentText: Color,
    val chipBg: Color,
    val chipText: Color,
    val selectedBg: Color,
    val selectedText: Color,
    val inputBg: Color,
    val inputRadius: Dp,
    val inputHeight: Dp,
    val inputPadH: Dp,
    val inputTextStyle: TextStyle,
    val shadowInputs: Boolean,
    val borderSoft: Color,
    val backBg: Color,
    val posterBorder: Color,
)

private fun editStyle(dark: Boolean, p: MoviePalette): EditStyle = if (dark) EditStyle(
    dark = true, primary = MovieTextPrimary, secondary = MovieTextSecondary, muted = MovieTextMuted,
    accentText = MovieAccentText, chipBg = p.surface2, chipText = MovieTextPrimary,
    selectedBg = MovieTextPrimary, selectedText = MovieOnBright,
    inputBg = p.surface.copy(alpha = .70f), inputRadius = 12.dp, inputHeight = 44.dp, inputPadH = 14.dp,
    inputTextStyle = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Medium,
        fontSize = 15.sp, lineHeight = 22.sp, letterSpacing = 0.sp),
    shadowInputs = false, borderSoft = p.borderSoft, backBg = p.surface2, posterBorder = p.borderSoft
) else EditStyle(
    dark = false, primary = LightInk, secondary = LightBody, muted = LightMuted,
    accentText = LightAccentText, chipBg = LightSurface, chipText = LightInk,
    selectedBg = LightAccentSoft, selectedText = LightAccentText,
    inputBg = LightCard, inputRadius = 16.dp, inputHeight = 56.dp, inputPadH = 16.dp,
    inputTextStyle = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
        fontSize = 14.sp, lineHeight = 22.sp, letterSpacing = 0.sp),
    shadowInputs = true, borderSoft = LightBorder, backBg = LightSurface, posterBorder = LightBorder
)

@Composable
internal fun EText(text: String, size: Int, line: Int, color: Color, weight: FontWeight = FontWeight.Normal,
                  modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE,
                  align: TextAlign = TextAlign.Start) {
    Text(text, modifier, color = color, maxLines = maxLines, overflow = TextOverflow.Ellipsis, textAlign = align,
        style = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = weight, fontSize = size.sp,
            lineHeight = line.sp, letterSpacing = 0.sp))
}

@Composable
fun EditorDesign(vm: PianKe, existing: Film?) {
    val source = remember { existing ?: vm.draft }
    var f by remember { mutableStateOf(source) }
    var rating by remember { mutableStateOf(f.rating.takeIf { it != 0.0 }?.toString().orEmpty()) }
    var total by remember { mutableStateOf(f.total.takeIf { it > 0 }?.toString().orEmpty()) }
    var duration by remember { mutableStateOf(f.runtime.takeIf { it > 0 }?.toString().orEmpty()) }
    val poster = photoPicker(vm) { f = f.copy(poster = it) }
    var editingSegments by remember { mutableStateOf(false) }
    var editingCover by remember { mutableStateOf(false) }
    val scroll = rememberScrollState()
    val dark = when (vm.theme) { 1 -> false; 2 -> true; else -> androidx.compose.foundation.isSystemInDarkTheme() }

    // The dark editor follows the film's poster-derived palette just like the detail page.
    val tintKey = f.id + "|" + f.poster.ifBlank { f.backdrop }
    val sampledTone = vm.detailTints[tintKey]
    val requestTone: (ImageBitmap) -> Unit = { vm.sampleDetailTint(tintKey, it.asAndroidBitmap()) }
    val tone by animateColorAsState(sampledTone ?: neutralBackdropTint, CinemaMotion.slowEffects(), label = "编辑主题")
    val p = remember(tone) { moviePalette(tone) }
    val style = remember(dark, p) { editStyle(dark, p) }
    val rootBrush = if (dark) Brush.verticalGradient(
        0f to p.backdrop1, .17f to p.backdrop2, .38f to p.backdrop3, .68f to p.backdrop4, 1f to p.backdrop5
    ) else Brush.verticalGradient(0f to Color.White, .32f to PageLight, 1f to LightSurface)

    fun leave() {
        if (f != source || (rating.toDoubleOrNull() ?: 0.0) != source.rating ||
            (total.toIntOrNull() ?: 0) != source.total || (duration.toIntOrNull() ?: 0) != source.runtime) vm.sheet("放弃修改")
        else vm.back()
    }
    fun save() {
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
                    ep = if (f.status == "已看完") size else episode, genre = f.genre, segments = if (grouped) f.segments else emptyList())
                vm.commit(vm.library.save(updated), feedback = true) {
                    vm.back()
                    if (existing == null) { vm.back(); vm.show("详情", updated.id) }
                }
            }
        }
    }

    BackHandler { if (editingCover) editingCover = false else leave() }
    if (editingCover) {
        CoverEditor(vm, f, { editingCover = false }) { f = it; editingCover = false }
        return
    }
    if (editingSegments) {
        SegmentEditor(f.segments, { editingSegments = false }) { f = f.copy(segments = it); editingSegments = false }
    }

    Box(Modifier.fillMaxSize().background(rootBrush)) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxWidth().statusBarsPadding().height(44.dp).padding(horizontal = 16.dp)) {
                Box(Modifier.align(Alignment.CenterStart)) { EditorCircleButton(style, UiIcon.ChevronLeft, "返回") { leave() } }
                EText(if (existing == null) "添加影视" else "编辑影视", 16, 24, style.primary, FontWeight.Medium,
                    Modifier.align(Alignment.Center), maxLines = 1)
                Box(
                    Modifier.align(Alignment.CenterEnd).width(44.dp).height(30.dp).clip(RoundedCornerShape(15.dp))
                        .background(MovieAccent.copy(alpha = if (vm.busy) .5f else 1f))
                        .clickable(enabled = !vm.busy, role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "保存") { save() },
                    contentAlignment = Alignment.Center
                ) { EText("保存", 13, 20, MovieOnAccent, FontWeight.Medium, maxLines = 1) }
            }
            Column(
                Modifier.weight(1f).verticalScroll(scroll).navigationBarsPadding()
                    .padding(start = pageMargin, end = pageMargin, top = 16.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(sectionGap)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalAlignment = Alignment.Top) {
                        Art(
                            f.poster, Modifier.size(104.dp, 160.dp).clip(RoundedCornerShape(16.dp))
                                .border(1.dp, style.posterBorder, RoundedCornerShape(16.dp))
                                .clickable(onClickLabel = "更换海报") { poster() },
                            "海报", onBitmap = if (dark) requestTone else null
                        )
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            EditorField("标题 *", f.title, style) { f = f.copy(title = it) }
                            EditorField("原始标题", f.original, style) { f = f.copy(original = it) }
                        }
                    }
                    Row(Modifier.fillMaxWidth().heightIn(min = 24.dp), verticalAlignment = Alignment.CenterVertically) {
                        Row(Modifier.clickable(onClickLabel = "选择海报", onClick = poster),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(UiIcon.Plus, null, Modifier.size(14.dp), style.accentText)
                            EText("选择海报", 12, 18, style.accentText, FontWeight.Medium, maxLines = 1)
                        }
                        Spacer(Modifier.weight(1f))
                        if (f.poster.isNotBlank()) EText("移除海报", 12, 18, style.muted,
                            modifier = Modifier.clickable(onClickLabel = "移除海报") { f = f.copy(poster = "") }, maxLines = 1)
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth().heightIn(min = 28.dp), verticalAlignment = Alignment.CenterVertically) {
                        EText("横版背景图", 20, 28, style.primary, FontWeight.Bold, Modifier.weight(1f), maxLines = 1)
                        EText("设置", 13, 20, style.accentText, FontWeight.Medium,
                            Modifier.clickable(onClickLabel = "设置横版背景图") { editingCover = true }, maxLines = 1)
                    }
                    EditorCoverPreview(f, style, Modifier.clickable(onClickLabel = "设置横版背景图") { editingCover = true })
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    EText("影视类型", 20, 28, style.primary, FontWeight.Bold, maxLines = 1)
                    EditorTypeChips(f.type, style) { f = f.copy(type = it) }
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    EText("观看状态", 20, 28, style.primary, FontWeight.Bold, maxLines = 1)
                    EditorStatusPills(f.status, style) { f = f.copy(status = it) }
                }

                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    EditorField("导演", f.director, style) { f = f.copy(director = it) }
                    EditorDateField("上映日期", f.release, style) { f = f.copy(release = it) }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        EditorField("时长（分钟）", duration, style, Modifier.weight(1f), numeric = true) { duration = it }
                        EditorField("总集数", total, style, Modifier.weight(1f), numeric = true) { total = it }
                        EditorField("公众评分", rating, style, Modifier.weight(1f), numeric = true) { rating = it }
                    }
                    if (f.type == "综艺") {
                        EditorSegmentsRow(style, f.segments.size) { editingSegments = true }
                    }
                    EditorField("国家 / 地区", f.country, style) { f = f.copy(country = it) }
                    EditorField("类型", f.genre, style) { f = f.copy(genre = it) }
                    EditorField("主演", f.actors, style) { f = f.copy(actors = it) }
                    EditorField("标签", f.tags, style) { f = f.copy(tags = it) }
                    EditorField("剧情简介", f.synopsis, style, multi = true) { f = f.copy(synopsis = it) }
                }
            }
        }
    }
}

@Composable
private fun EditorCircleButton(style: EditStyle, icon: UiIcon, desc: String, onClick: () -> Unit) {
    Box(Modifier.size(36.dp).clip(CircleShape).background(style.backBg).border(1.dp, style.borderSoft, CircleShape)
        .clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = desc, onClick = onClick),
        contentAlignment = Alignment.Center) {
        Icon(icon, desc, Modifier.size(22.dp), style.primary)
    }
}

@Composable
private fun EditorField(
    title: String, value: String, style: EditStyle, modifier: Modifier = Modifier,
    multi: Boolean = false, numeric: Boolean = false, center: Boolean = false, update: (String) -> Unit
) {
    val shape = RoundedCornerShape(style.inputRadius)
    val placeholder = when (title) {
        "标题 *" -> "输入影片名称"
        "原始标题" -> "输入原始标题"
        "导演" -> "导演姓名"
        else -> ""
    }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        EText(title, 12, 18, style.secondary, FontWeight.Medium, maxLines = 2)
        var base = Modifier.fillMaxWidth()
            .then(if (style.shadowInputs) Modifier.shadow(InputShadowElevation, shape, clip = false,
                ambientColor = InputShadowColor, spotColor = InputShadowColor) else Modifier)
            .clip(shape).background(style.inputBg)
            .then(if (multi) Modifier.heightIn(min = 104.dp) else Modifier.height(style.inputHeight))
            .padding(horizontal = style.inputPadH, vertical = if (multi) 14.dp else 0.dp)
        BasicTextField(
            value, update, modifier = base,
            singleLine = !multi, maxLines = if (multi) 8 else 1,
            textStyle = style.inputTextStyle.copy(color = style.primary, textAlign = if (center) TextAlign.Center else TextAlign.Start),
            cursorBrush = SolidColor(MovieAccent),
            keyboardOptions = KeyboardOptions(keyboardType = if (numeric) KeyboardType.Decimal else KeyboardType.Text),
            decorationBox = { inner ->
                Box(
                    Modifier.fillMaxWidth().then(if (multi) Modifier else Modifier.fillMaxHeight()),
                    contentAlignment = if (multi) Alignment.TopStart else if (center) Alignment.Center else Alignment.CenterStart
                ) {
                    if (value.isEmpty() && placeholder.isNotEmpty()) {
                        Text(placeholder, color = style.muted, style = style.inputTextStyle.copy(
                            fontSize = if (style.dark) 15.sp else 14.sp, textAlign = if (center) TextAlign.Center else TextAlign.Start))
                    }
                    inner()
                }
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EditorTypeChips(type: String, style: EditStyle, onChange: (String) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        types.forEach { label ->
            val selected = label == type
            Row(
                Modifier.heightIn(min = 32.dp).clip(CircleShape)
                    .background(if (selected) style.selectedBg else style.chipBg)
                    .clickable(role = androidx.compose.ui.semantics.Role.RadioButton, onClickLabel = "选择$label") { onChange(label) }
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                if (selected) Icon(UiIcon.Check, null, Modifier.size(10.dp), style.selectedText)
                EText(label, 12, 18, if (selected) style.selectedText else style.chipText, FontWeight.Medium, maxLines = 1)
            }
        }
    }
}

@Composable
private fun EditorStatusPills(status: String, style: EditStyle, onChange: (String) -> Unit) {
    val icons = listOf(UiIcon.Heart, UiIcon.Play, UiIcon.Check)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        states.forEachIndexed { i, label ->
            val selected = label == status
            Row(
                Modifier.weight(1f).height(44.dp).clip(CircleShape)
                    .background(if (selected) style.selectedBg else style.chipBg)
                    .then(if (selected) Modifier else Modifier.border(1.dp, style.borderSoft, CircleShape))
                    .clickable(role = androidx.compose.ui.semantics.Role.Tab, onClickLabel = "设为$label") { onChange(label) },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(icons[i], null, Modifier.size(15.dp), if (selected) style.selectedText else style.chipText)
                Spacer(Modifier.width(4.dp))
                EText(label, 13, 20, if (selected) style.selectedText else style.chipText, FontWeight.Medium, maxLines = 1)
            }
        }
    }
}

@Composable
private fun EditorCoverPreview(f: Film, style: EditStyle, modifier: Modifier = Modifier) {
    Box(Modifier.fillMaxWidth().aspectRatio(1.775f).clip(RoundedCornerShape(16.dp)).then(modifier)) {
        Art(f.backdrop, Modifier.fillMaxSize().then(if (f.backdrop == f.poster && f.poster.isNotBlank()) Modifier.blur(18.dp) else Modifier),
            size = f.backdropSize)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Transparent, Color.Black.copy(.45f)))))
        Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            val source = when {
                f.custom.isNotEmpty() -> "自定义背景"
                Edition.hasExamples && f.landscape.startsWith("s:") -> "TMDB 横图 · 示例"
                f.landscape.isNotEmpty() -> "TMDB 横图"
                f.fallback.isNotEmpty() -> "备用剧照"
                f.poster.isNotEmpty() -> "模糊海报"
                else -> "设置横版背景图"
            }
            Box(Modifier.height(22.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xFF101821).copy(alpha = .62f)).padding(horizontal = 10.dp),
                contentAlignment = Alignment.Center) {
                EText(source, 10, 16, MovieTextPrimary, FontWeight.Medium, maxLines = 1)
            }
            Spacer(Modifier.weight(1f))
            if (f.custom.isEmpty()) {
                Box(Modifier.height(22.dp).clip(RoundedCornerShape(6.dp)).background(Color(0xFF101821).copy(alpha = .62f)).padding(horizontal = 10.dp),
                    contentAlignment = Alignment.Center) { EText("自动", 10, 16, MovieTextPrimary, FontWeight.Medium, maxLines = 1) }
            }
        }
    }
}

@Composable
private fun EditorSegmentsRow(style: EditStyle, count: Int, onClick: () -> Unit) {
    val shape = RoundedCornerShape(style.inputRadius)
    Row(
        Modifier.fillMaxWidth().then(if (style.shadowInputs) Modifier.shadow(InputShadowElevation, shape, clip = false,
            ambientColor = InputShadowColor, spotColor = InputShadowColor) else Modifier)
            .clip(shape).background(style.inputBg).clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "分段设置", onClick = onClick)
            .padding(horizontal = style.inputPadH).height(style.inputHeight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(UiIcon.LayoutGrid, null, Modifier.size(18.dp), style.secondary)
        EText("分段设置", 15, 22, style.primary, FontWeight.Medium, Modifier.weight(1f), maxLines = 1)
        EText("$count 段", 12, 18, style.muted, maxLines = 1)
        Icon(UiIcon.ChevronRight, null, Modifier.size(16.dp), style.muted)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EditorDateField(title: String, date: String, style: EditStyle, change: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(style.inputRadius)
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        EText(title, 12, 18, style.secondary, FontWeight.Medium, maxLines = 2)
        Row(
            Modifier.fillMaxWidth()
                .then(if (style.shadowInputs) Modifier.shadow(InputShadowElevation, shape, clip = false,
                    ambientColor = InputShadowColor, spotColor = InputShadowColor) else Modifier)
                .clip(shape).background(style.inputBg).clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "选择上映日期") { open = true }
                .padding(start = style.inputPadH, end = 14.dp).height(style.inputHeight),
            verticalAlignment = Alignment.CenterVertically
        ) {
            EText(date.replace("-", "/").ifBlank { "选择日期" }, if (style.dark) 15 else 14, 22,
                if (date.isBlank()) style.muted else style.primary, if (style.dark) FontWeight.Medium else FontWeight.Normal,
                Modifier.weight(1f), maxLines = 1)
            Icon(UiIcon.CalendarDays, null, Modifier.size(16.dp), style.secondary)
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
                initialSelectedDateMillis = initial.toEpochDay() * 86400000L,
                yearRange = minOf(1888, initial.year)..maxOf(2100, initial.year))
        }
        DatePickerDialog(onDismissRequest = { open = false }, shape = round,
            colors = DatePickerDefaults.colors(containerColor = dialogPaper), confirmButton = {
                PressTextButton({
                    state.selectedDateMillis?.let { change(LocalDate.ofEpochDay(it / 86400000L).toString()) }
                    open = false
                }, enabled = state.selectedDateMillis != null) { Text("确定") }
            }, dismissButton = {
                PressTextButton({ open = false }) { Text("取消") }
                PressTextButton({ change(today()); open = false }) { Text("今天") }
            }) {
            GlassWindow()
            DatePicker(state, title = null, headline = null, showModeToggle = false,
                colors = DatePickerDefaults.colors(containerColor = Color.Transparent,
                    todayContentColor = accentText, currentYearContentColor = accentText))
        }
    }
}
