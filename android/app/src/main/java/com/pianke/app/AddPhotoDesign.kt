package com.pianke.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val photoInk @Composable get() = if (cinemaDark) MovieTextPrimary else LightInk
private val photoBody @Composable get() = if (cinemaDark) MovieTextSecondary else LightBody
private val photoMuted @Composable get() = if (cinemaDark) MovieTextMuted else LightMuted
private val photoCard @Composable get() = if (cinemaDark) soft else LightCard
private val photoBorder @Composable get() = if (cinemaDark) line else LightBorder
private val photoSurface @Composable get() = if (cinemaDark) soft else LightSurface
private val photoAccentText @Composable get() = if (cinemaDark) MovieAccentText else LightAccentText
private val photoPageBrush @Composable get() = if (cinemaDark)
    Brush.verticalGradient(listOf(paper, Color(0xFF18181B)))
else Brush.verticalGradient(0f to Color.White, .32f to PageLight, 1f to LightSurface)
private val photoShadowColor = InputShadowColor

@Composable
fun AddPhoto(vm: PianKe, id: String) {
    var movie by rememberSaveable { mutableStateOf(id) }
    var image by rememberSaveable { mutableStateOf("") }
    var selecting by rememberSaveable { mutableStateOf(false) }
    val f = vm.library.film(movie)
    val pick = photoPicker(vm) { image = it }
    val time = remember(movie) { ShotTime(f?.ep ?: 0, "00:00:00") }
    if (selecting) {
        AssociationPicker(vm, movie, { movie = it; selecting = false }, { selecting = false })
        return
    }
    val saveEnabled = f != null && image.isNotEmpty() && !vm.busy
    Box(Modifier.fillMaxSize().background(photoPageBrush)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            Box(Modifier.fillMaxWidth().statusBarsPadding().height(44.dp).padding(horizontal = 16.dp)) {
                PhotoCircleButton(UiIcon.ChevronLeft, "返回", Modifier.align(Alignment.CenterStart)) { vm.back() }
                EText("添加剧照", 16, 24, photoInk, FontWeight.Medium, Modifier.align(Alignment.Center), maxLines = 1)
                Box(
                    Modifier.align(Alignment.CenterEnd).width(44.dp).height(30.dp).clip(RoundedCornerShape(15.dp))
                        .background(if (saveEnabled) MovieAccent else Color.Transparent)
                        .clickable(enabled = saveEnabled, role = Role.Button, onClickLabel = "保存") {
                            if (f != null && time.valid(f)) {
                                vm.commit(vm.library.photo(time.applyTo(Photo(movie = movie, image = image))), feedback = true) { vm.back() }
                            } else vm.message("请检查集数和时间戳")
                        },
                    contentAlignment = Alignment.Center
                ) {
                    EText("保存", 13, 20, if (saveEnabled) MovieOnAccent else photoMuted.copy(alpha = .42f), FontWeight.Medium, maxLines = 1)
                }
            }
            Column(
                Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 24.dp, bottom = 36.dp),
                verticalArrangement = Arrangement.spacedBy(32.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    EText("选择图片", 20, 28, photoInk, FontWeight.Bold, maxLines = 1)
                    Box(
                        Modifier.fillMaxWidth().height(204.dp).clip(RoundedCornerShape(16.dp)).background(photoSurface)
                            .clickable(role = Role.Button, onClickLabel = "选择图片") { pick() },
                        contentAlignment = Alignment.Center
                    ) {
                        if (image.isNotEmpty()) {
                            Art(image, Modifier.fillMaxSize(), "已选择的图片")
                        } else {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(UiIcon.ImagePlus, null, Modifier.size(44.dp), photoInk)
                                EText("点击添加图片", 14, 22, photoInk, FontWeight.Medium, maxLines = 1)
                                EText("支持 JPG / PNG", 11, 16, photoMuted, maxLines = 1)
                            }
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    EText("关联影视", 20, 28, photoInk, FontWeight.Bold, maxLines = 1)
                    Row(
                        Modifier.fillMaxWidth().height(104.dp).shadow(InputShadowElevation, RoundedCornerShape(16.dp), clip = false,
                            ambientColor = photoShadowColor, spotColor = photoShadowColor)
                            .clip(RoundedCornerShape(16.dp)).background(photoCard)
                            .clickable(role = Role.Button, onClickLabel = "更换关联影视") { selecting = true }
                            .padding(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        if (f != null) {
                            Art(f.poster, Modifier.size(60.dp, 88.dp).clip(RoundedCornerShape(8.dp)), "海报")
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                EText(f.title, 16, 24, photoInk, FontWeight.Medium, maxLines = 1)
                                EText(listOf(f.type, f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "), 12, 18, photoMuted, maxLines = 1)
                            }
                        } else {
                            Column(Modifier.weight(1f)) { EText("请选择关联影视", 15, 22, photoMuted, FontWeight.Medium, maxLines = 1) }
                        }
                        Icon(UiIcon.ChevronRight, "更换关联影视", Modifier.size(16.dp), photoInk)
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    EText("时间戳", 20, 28, photoInk, FontWeight.Bold, maxLines = 1)
                    val labels = listOf(if (f?.type == "综艺") "段数" else "集数", "时", "分", "秒")
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        labels.forEachIndexed { i, label ->
                            if (i == 0 && (f?.total ?: 0) <= 0) return@forEachIndexed
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                EText(label, 12, 18, photoBody, FontWeight.Medium, maxLines = 1)
                                PhotoStampField(
                                    value = time.fields[i], modifier = Modifier.fillMaxWidth(),
                                    onChange = { value ->
                                        val limit = if (i == 0) 6 else 2
                                        if (value.length <= limit && value.all { it in '0'..'9' }) time.fields[i] = value
                                    }
                                )
                            }
                        }
                    }
                    EText("时间戳用于记录截图所在的集数与时间点", 12, 18, photoMuted, maxLines = 2)
                }
            }
        }
    }
}

@Composable
private fun PhotoCircleButton(icon: UiIcon, desc: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.size(36.dp).clip(CircleShape).background(photoSurface).border(1.dp, photoBorder, CircleShape)
            .clickable(role = Role.Button, onClickLabel = desc, onClick = onClick),
        contentAlignment = Alignment.Center
    ) { Icon(icon, desc, Modifier.size(22.dp), photoInk) }
}

@Composable
private fun PhotoStampField(value: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    BasicTextField(
        value, onChange,
        modifier = modifier.height(56.dp).shadow(InputShadowElevation, shape, clip = false, ambientColor = photoShadowColor, spotColor = photoShadowColor)
            .clip(shape).background(photoCard).padding(horizontal = 8.dp),
        singleLine = true, maxLines = 1,
        textStyle = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
            fontSize = 14.sp, lineHeight = 22.sp, color = photoInk, textAlign = TextAlign.Center),
        cursorBrush = SolidColor(MovieAccent),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        decorationBox = { inner ->
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { inner() }
        }
    )
}

@Composable
private fun AssociationPicker(vm: PianKe, selected: String, onPick: (String) -> Unit, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    var q by rememberSaveable { mutableStateOf("") }
    val films = vm.library.films.filter { it.title.contains(q.trim(), true) || it.original.contains(q.trim(), true) }
    Box(Modifier.fillMaxSize().background(photoPageBrush)) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            Box(Modifier.fillMaxWidth().height(44.dp).padding(horizontal = 16.dp)) {
                PhotoCircleButton(UiIcon.ChevronLeft, "返回", Modifier.align(Alignment.CenterStart), onBack)
                EText("关联影视", 16, 24, photoInk, FontWeight.Medium, Modifier.align(Alignment.Center), maxLines = 1)
            }
            Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(top = 16.dp)) {
                PhotoSearchField("搜索片名", q) { q = it }
            }
            LazyColumn(Modifier.fillMaxWidth().weight(1f), contentPadding = androidx.compose.foundation.layout.PaddingValues(top = 12.dp, bottom = 24.dp)) {
                if (films.isEmpty()) item { Text("没有匹配的影视", color = photoMuted, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 24.dp)) }
                items(films, key = { it.id }) { film ->
                    Row(
                        Modifier.fillMaxWidth().clickable { onPick(film.id) }.padding(horizontal = 20.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Art(film.poster, Modifier.size(60.dp, 88.dp).clip(RoundedCornerShape(8.dp)), "海报")
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            EText(film.title, 16, 24, photoInk, FontWeight.Medium, maxLines = 1)
                            EText(listOf(film.type, film.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "), 12, 18, photoMuted, maxLines = 1)
                        }
                        if (film.id == selected) Icon(UiIcon.Check, "已选择", Modifier.size(20.dp), photoAccentText)
                    }
                }
            }
        }
    }
}

@Composable
private fun PhotoSearchField(hint: String, value: String, change: (String) -> Unit) {
    BasicTextField(
        value, change,
        modifier = Modifier.fillMaxWidth().height(48.dp).clip(RoundedCornerShape(16.dp)).background(photoSurface)
            .padding(horizontal = 14.dp),
        singleLine = true, maxLines = 1,
        textStyle = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
            fontSize = 14.sp, lineHeight = 22.sp, color = photoInk),
        cursorBrush = SolidColor(MovieAccent),
        decorationBox = { inner ->
            Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                Icon(UiIcon.Search, null, Modifier.size(20.dp), photoMuted)
                Spacer(Modifier.width(8.dp))
                Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) EText(hint, 14, 22, photoMuted, maxLines = 1)
                    inner()
                }
            }
        }
    )
}
