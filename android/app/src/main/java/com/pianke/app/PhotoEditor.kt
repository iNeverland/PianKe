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
fun AddPhoto(vm: PianKe, id: String) {
    var movie by rememberSaveable { mutableStateOf(id) }
    var image by rememberSaveable { mutableStateOf("") }
    var selecting by rememberSaveable { mutableStateOf(false) }
    val f = vm.library.film(movie)
    val pick = photoPicker(vm) { image = it }
    val time = remember(movie) { ShotTime(f?.ep ?: 0,"00:00:00") }
    if (selecting) {
        BackHandler { selecting = false }
        var q by rememberSaveable { mutableStateOf("") }
        Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp)) {
            Bar("关联影视",onBack = { selecting = false })
            SearchField("搜索片名",q) { q = it }
            val films = vm.library.films.filter { it.title.contains(q.trim(),true) || it.original.contains(q.trim(),true) }
            LazyColumn {
                if (films.isEmpty()) item { Empty("没有匹配的影视") }
                items(films,key = { it.id }) { film ->
                    Row(Modifier.clickable { movie = film.id; selecting = false }.padding(vertical = 15.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Art(film.poster,Modifier.size(68.dp,102.dp).clip(small))
                        Label(film.title,16,bold = true,modifier = Modifier.weight(1f).padding(horizontal = 14.dp))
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
            } else vm.message("请检查集数和时间戳")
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
                Art(f.poster,Modifier.size(54.dp,82.dp).clip(small))
                Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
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
    fun valid(f: Film) = (fields[0].toIntOrNull() ?: -1) in 0..f.total &&
        (1..3).all { (fields[it].toIntOrNull() ?: -1) in 0..(if (it == 1) 99 else 59) }
    fun applyTo(photo: Photo) = photo.copy(ep = fields.first().toInt(),
        stamp = fields.drop(1).joinToString(":") { it.padStart(2,'0') })
}

@Composable
fun TimeInputs(f: Film?, time: ShotTime) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        listOf(if (f?.type == "综艺") "段数" else "集数","时","分","秒").forEachIndexed { i,label ->
            if (i != 0 || (f?.total ?: 0) > 0) Field(label,time.fields[i],Modifier.weight(1f),numeric = true) { value ->
                if (value.all { it in '0'..'9' } && value.length <= (if (i == 0) 6 else 2)) time.fields[i] = value
            }
        }
    }
}
