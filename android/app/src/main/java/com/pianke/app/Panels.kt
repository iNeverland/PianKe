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

import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Panels(vm: PianKe, p: Panel) {
    val db = vm.library
    val f = db.film(p.id)
    val entry = db.logs.find { it.id == p.item }
    val photo = db.photos.find { it.id == p.item }
    val danger = p.name.startsWith("删除") || p.name in listOf("放弃修改","退出登录")
    val title = when (p.name) {
        "进度" -> "更新观看进度"
        "写记录" -> "添加追剧记录"
        "编辑记录" -> "编辑追剧记录"
        "删除日记" -> "删除观影日记？"
        else -> p.name + if (danger) "？" else ""
    }
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    fun hide(after: () -> Unit = {}) {
        scope.launch { state.hide(); vm.panel = null; after() }
    }
    ModalBottomSheet(dragHandle = { Box(Modifier.padding(top = 10.dp,bottom = 4.dp).size(38.dp,4.dp).clip(CircleShape).background(line)) },
        onDismissRequest = { vm.panel = null }, sheetState = state,
        containerColor = dialogPaper, contentColor = ink, shape = RoundedCornerShape(topStart = 28.dp,topEnd = 28.dp)) {
        GlassWindow()
        Column(Modifier.fillMaxWidth().behindDialog(vm.dateOpen).imePadding().verticalScroll(rememberScrollState()).padding(start = 20.dp,end = 20.dp,bottom = 34.dp),
            verticalArrangement = Arrangement.spacedBy(13.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Label(title,19,bold = true,modifier = Modifier.weight(1f))
                Tool(UiIcon.X,"关闭") { hide() }
            }
            if (danger) {
                Label(when (p.name) {
                    "删除影视" -> "将删除《${f?.title}》以及关联的日记、记录和剧照，删除后无法恢复。"
                    "删除剧照" -> "删除后无法恢复这张剧照。"
                    "删除日记" -> "将删除这条观影日记。此操作无法撤销。"
                    "放弃修改" -> "离开后，本次填写的内容将丢失。"
                    "退出登录" -> "退出后将返回本机片库，下次使用时需要重新登录。"
                    else -> "删除后无法恢复这条记录。"
                },14,muted,lines = 6)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Action(if (p.name == "放弃修改") "继续编辑" else "取消",Modifier.weight(1f),false) { hide() }
                    Button({
                        when (p.name) {
                            "放弃修改" -> hide { vm.back() }
                            "退出登录" -> hide { vm.switch("local") }
                            "删除影视" -> if (f != null) vm.commit(db.remove(f),feedback = true) { hide { vm.back() } }
                            "删除剧照" -> if (photo != null) vm.commit(db.remove(photo),feedback = true) { hide { vm.back() } }
                            else -> if (entry != null) vm.commit(db.copy(logs = db.logs - entry),feedback = true) { hide() }
                        }
                    },Modifier.weight(1f),enabled = !vm.busy,shape = small,
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFD94131))) {
                        Label(if (p.name.startsWith("删除")) "确认删除" else p.name,14,Color.White,true)
                    }
                }
            } else when (p.name) {
                "导出 Excel" -> ExportSheet(vm) { hide() }
                "截图时间戳" -> if (f != null && photo != null) {
                    val time = remember(photo) { ShotTime(photo.ep,photo.stamp) }
                    Art(photo.image,Modifier.fillMaxWidth().aspectRatio(1.78f).clip(small))
                    TimeInputs(f,time)
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Action("取消",Modifier.weight(1f),false) { hide() }
                        Action("保存",Modifier.weight(1f),enabled = !vm.busy) {
                            if (!time.valid(f)) vm.message("请检查集数和时间戳")
                            else vm.commit(db.photo(time.applyTo(photo)),feedback = true) { hide() }
                        }
                    }
                }
                "进度" -> if (f != null) {
                    var episode by remember { mutableStateOf(f.ep.toString()) }
                    var segments by remember { mutableStateOf(f.segments) }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Label(f.title,14,bold = true,modifier = Modifier.weight(1f))
                        Label("共 ${f.total} ${f.unit}",12,subtle)
                    }
                    if (segments.isNotEmpty()) {
                        Label("填入分段名表示已看，留空表示未看",12,muted)
                        segments.forEachIndexed { i,s ->
                            Field(s.period,s.label) { segments = segments.toMutableList().apply { set(i,s.copy(label = it)) } }
                        }
                    } else {
                        val n = (episode.toIntOrNull() ?: 0).coerceIn(0,f.total)
                        Row(Modifier.fillMaxWidth().height(74.dp).clip(round).background(soft),
                            verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.Center) {
                            IconButton({ episode = (n-1).toString() },enabled = n > 0) { Icon(UiIcon.Minus,"减少",Modifier.size(20.dp)) }
                            Label("  第 ",16,bold = true)
                            Label(n.toString(),27,accent,true)
                            Label(" ${f.unit}  ",16,bold = true)
                            IconButton({ episode = (n+1).toString() },enabled = n < f.total) { Icon(UiIcon.Plus,"增加",Modifier.size(20.dp)) }
                        }
                        val first = ((n-1).coerceAtLeast(0)/12)*12+1
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            (first..minOf(first+11,f.total)).chunked(6).forEach { row ->
                                Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                    row.forEach { index ->
                                        val selected = n == index
                                        Box(Modifier.weight(1f).height(41.dp).clip(small)
                                            .background(if (selected) peach else soft).clickable { episode = index.toString() },
                                            contentAlignment = Alignment.Center) {
                                            Label(index.toString(),if (index >= 1000) 10 else 13,if (selected) accent else muted,selected)
                                        }
                                    }
                                    repeat(6-row.size) { Spacer(Modifier.weight(1f)) }
                                }
                            }
                        }
                        Field("跳至指定集数",episode,numeric = true) { episode = it }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Action("取消",Modifier.weight(1f),false) { hide() }
                        Action("更新进度",Modifier.weight(1f),enabled = !vm.busy) {
                            val n = if (segments.isEmpty()) episode.toIntOrNull() else segments.count { it.label.isNotBlank() }
                            if (n == null || n !in 0..f.total) vm.message("请输入有效进度")
                            else vm.commit(db.save(f.copy(ep = n,status = "在看",segments = segments)), feedback = true) { hide() }
                        }
                    }
                }
                else -> if (f != null) {
                    val finish = p.name == "完成观看"
                    var day by remember { mutableStateOf(entry?.day ?: today()) }
                    var stars by remember { mutableIntStateOf(entry?.stars ?: 0) }
                    var text by remember { mutableStateOf(entry?.text.orEmpty()) }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Art(f.poster,Modifier.size(52.dp,78.dp).clip(RoundedCornerShape(8.dp)))
                        Column(Modifier.padding(start = 14.dp)) {
                            Label(f.title,17,bold = true)
                            Label(listOf(f.type,f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "),12,subtle)
                        }
                    }
                    Column(Modifier.fillMaxWidth(),horizontalAlignment = Alignment.CenterHorizontally) {
                        Row {
                            repeat(5) { i ->
                                val score = (i+1)*2
                                IconButton({ stars = if (stars == score) 0 else score }) {
                                    Icon(UiIcon.Star,"$score 分",Modifier.size(32.dp),if (stars >= score) Orange else line)
                                }
                            }
                        }
                        Label(if (stars == 0) "点击星星评分（可选）" else "$stars 分",12,subtle)
                    }
                    DateField("观看日期",day) { day = it }
                    Field("观后感",text,multi = true) { text = it }
                    if (entry != null) TextButton({ hide { vm.sheet("删除记录",f.id,entry.id) } }) { Text("删除记录",color = MaterialTheme.colorScheme.error) }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Action("取消",Modifier.weight(1f),false) { hide() }
                        Action(if (finish) "确认看完" else "保存记录", Modifier.weight(1f),
                            enabled = !vm.busy && (finish || text.isNotBlank() || stars > 0)) {
                            var next = if (finish) db.save(f.copy(status = "已看完"),day) else db
                            if (!finish || stars > 0 || text.isNotBlank()) next = next.record((entry ?: Entry(movie = f.id)).copy(day = day,stars = stars,text = text))
                            vm.commit(next,if (finish) f.id else null, feedback = true) { hide() }
                        }
                    }
                }
            }
        }
    }
}
