package com.pianke.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp

@Composable
private fun LegacyAddPhoto(vm: PianKe, id: String) {
    var movie by rememberSaveable { mutableStateOf(id) }
    var image by rememberSaveable { mutableStateOf("") }
    var selecting by rememberSaveable { mutableStateOf(false) }
    val f = vm.library.film(movie)
    val pick = photoPicker(vm, SHOT_LIMIT) { image = it }
    val time = remember(movie) { ShotTime(f?.ep ?: 0,"00:00:00") }
    if (selecting) {
        BackHandler { selecting = false }
        var q by rememberSaveable { mutableStateOf("") }
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = pageMargin)) {
            Bar("关联影视",onBack = { selecting = false })
            Spacer(Modifier.height(12.dp))
            SearchField("搜索片名",q) { q = it }
            val films = vm.library.films.filter { it.title.contains(q.trim(),true) || it.original.contains(q.trim(),true) }
            LazyColumn {
                if (films.isEmpty()) item { Empty("没有匹配的影视") }
                items(films,key = { it.id }) { film ->
                    Row(Modifier.clickable { movie = film.id; selecting = false }.padding(vertical = 20.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Art(film.poster,Modifier.size(72.dp,108.dp).clip(cardShape))
                        Label(film.title,16,bold = true,modifier = Modifier.weight(1f).padding(horizontal = 16.dp))
                        Icon(if (movie == film.id) UiIcon.Check else UiIcon.ChevronRight,null,Modifier.size(17.dp))
                    }
                    HorizontalDivider(color = line)
                }
            }
        }
        return
    }
    Screen("添加剧照",tools = {
        PressTextButton({
            if (f != null && time.valid(f)) {
                vm.commit(vm.library.photo(time.applyTo(Photo(movie = movie,image = image))),feedback = true) { vm.back() }
            } else vm.message(f?.let(time::errorFor) ?: "请选择影视")
        },enabled = f != null && image.isNotEmpty() && !vm.busy) { Text("保存") }
    }) {
        Heading("选择图片")
        Box(Modifier.fillMaxWidth().aspectRatio(1.78f).clickable { pick() }.clip(round).background(soft),
            contentAlignment = Alignment.Center) {
            if (image.isNotEmpty()) Art(image,Modifier.fillMaxSize())
            else Icon(UiIcon.ImagePlus,"选择图片",Modifier.size(34.dp),subtle)
        }
        Action("从相册选择",Modifier.fillMaxWidth(),false,UiIcon.ImagePlus) { pick() }
        Heading("关联影视")
        Row(Modifier.fillMaxWidth().clickable { selecting = true }.padding(vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (f == null) Label("请选择影视",15,muted,modifier = Modifier.weight(1f))
            else {
                Art(f.poster,Modifier.size(56.dp,84.dp).clip(cardShape))
                Column(Modifier.weight(1f).padding(horizontal = 16.dp),verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Label(f.title,15,bold = true)
                    Label(listOf(f.type,f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "),13,muted)
                }
            }
            Icon(UiIcon.ChevronRight,null,Modifier.size(18.dp))
        }
        HorizontalDivider(color = line)
        Heading("时间戳")
        TimeInputs(f,time)
    }
}

class ShotTime(ep: Int, stamp: String) {
    private val parts = stamp.split(':')
    val fields = mutableStateListOf(ep.toString(),parts.getOrElse(0){"00"},parts.getOrElse(1){"00"},parts.getOrElse(2){"00"})
    fun errorFor(f: Film): String? {
        val max = minOf(f.total, 999)
        return when {
            (fields[0].toIntOrNull() ?: -1) !in 0..max -> "请输入 0 到 $max 之间的${f.unit}数"
            (fields[1].toIntOrNull() ?: -1) !in 0..23 -> "小时应在 0 到 23 之间"
            (2..3).any { (fields[it].toIntOrNull() ?: -1) !in 0..59 } -> "分钟和秒应在 0 到 59 之间"
            else -> null
        }
    }
    fun valid(f: Film) = errorFor(f) == null
    fun applyTo(photo: Photo) = photo.copy(ep = fields.first().toInt(),
        stamp = fields.drop(1).joinToString(":") { it.padStart(2,'0') })
}

@Composable
fun TimeInputs(f: Film?, time: ShotTime) {
    Row(horizontalArrangement = Arrangement.spacedBy(gridGap)) {
        listOf(if (f?.type == "综艺") "段数" else "集数","时","分","秒").forEachIndexed { i,label ->
            if (i != 0 || (f?.total ?: 0) > 0) Field(label,time.fields[i],Modifier.weight(1f),numeric = true) { value ->
                if (value.all { it in '0'..'9' } && value.length <= (if (i == 0) 6 else 2)) time.fields[i] = value
            }
        }
    }
}
