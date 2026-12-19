package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.automirrored.outlined.*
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

import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.style.TextAlign

@Composable
fun Diary(vm: PianKe) {
    var year by rememberSaveable { mutableStateOf(false) }
    val db = vm.library
    var offset by rememberSaveable { mutableIntStateOf(0) }
    val month = YearMonth.now().plusMonths(offset.toLong())
    var selected by rememberSaveable { mutableStateOf("") }
    var folded by rememberSaveable { mutableStateOf(false) }
    val events = remember(db) { db.logs.filterNot { it.manual }.sortedByDescending { it.moment } }
    val prefix = if (year) month.year.toString() else month.toString()
    val entries = events.filter { it.day.startsWith(prefix) }
    val filtered = if (selected.isBlank()) entries else entries.filter { it.day == selected }
    fun move(delta: Int) { offset = if (delta == 0) 0 else offset + delta * if (year) 12 else 1; selected = "" }
    LazyColumn(Modifier.fillMaxSize().systemBarsPadding(),contentPadding = mainPad) {
        item {
            Bar("观影日记",false) {
                Tool(UiIcon.Search,"搜索日记") { vm.show("搜索日记") }
                Tool(if (year) UiIcon.CalendarDays else UiIcon.CalendarRange,if (year) "月历" else "年度日历") {
                    year = !year
                    selected = ""
                    folded = false
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f).clip(small).clickable(onClick = { folded = !folded }).padding(vertical = 11.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Label("${month.year} 年" + if (year) "" else " ${month.monthValue} 月",17,bold = true)
                    Icon(if (folded) Icons.Outlined.ExpandMore else Icons.Outlined.ExpandLess,"收起或展开日历",Modifier.size(19.dp),muted)
                }
                Tool(UiIcon.ChevronLeft,"上一页") { move(-1) }
                TextButton({ move(0) },Modifier.width(40.dp),contentPadding = PaddingValues(0.dp)) { Label("今天",12,accent) }
                Tool(UiIcon.ChevronRight,"下一页") { move(1) }
            }
            val days = entries.map { it.day }.toSet()
            AnimatedVisibility(!folded) {
                AnimatedContent(year,label = "切换年月") { annual ->
                    if (!annual) Calendar(month,days,selected) { selected = if (selected == it) "" else it }
                    else {
                        val counts = remember(db,month.year) { db.trend(YearMonth.of(month.year,12)) }
                        Column {
                            repeat(4) { r ->
                                Row(Modifier.padding(vertical = 20.dp),horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    repeat(3) { c ->
                                        val m = YearMonth.of(month.year,1+r*3+c)
                                        val active = month == m
                                        Row(Modifier.weight(1f).height(54.dp).clip(round).background(if (active) peach else soft)
                                            .clickable {
                                                offset += m.monthValue - month.monthValue
                                                selected = ""
                                                year = false
                                            },verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.Center) {
                                            Label("${m.monthValue} 月 ",14,if (active) accent else ink,true)
                                            Label("${counts[m].orEmpty().size} 部",12,if (active) accent else muted)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (!year) Metrics(listOf("观影天数" to days.size, "观看影视" to entries.distinctBy { it.movie }.size,"更新记录" to entries.size),folded)
            Spacer(Modifier.height(10.dp))
            Heading(selected.ifBlank { if (year) "全年记录" else "本月记录" }) {
                if (selected.isNotBlank()) TextButton({ selected = "" }) { Text("全部") }
                TextButton({ if (year) year = false else vm.show("数据统计") }) {
                    Label(if (year) "月历 " else "数据统计 ",13,muted,true)
                    Icon(UiIcon.ChevronRight,null,Modifier.size(15.dp),muted)
                }
            }
            if (filtered.isEmpty()) Empty("暂无观影日记")
        }
        timeline(vm,filtered)
    }
}
@Composable
private fun Calendar(month: YearMonth, days: Set<String>, selected: String, pick: (String) -> Unit) {
    val first = month.atDay(1).dayOfWeek.value - 1
    val size = 35.dp
    Column {
        Row {
            "一二三四五六日".forEach {
                Box(Modifier.weight(1f).height(34.dp),contentAlignment = Alignment.Center) { Label(it.toString(),13,muted) }
            }
        }
        repeat((first + month.lengthOfMonth()+6)/7) { i ->
            Row {
                repeat(7) { j ->
                    val n = i*7+j-first+1
                    Box(Modifier.weight(1f).height(size+6.dp),contentAlignment = Alignment.Center) {
                        if (n in 1..month.lengthOfMonth()) {
                            val date = month.atDay(n).toString()
                            val has = date in days
                            val current = selected.ifBlank { today() } == date
                            val color = if (current) Orange else if (has) MaterialTheme.colorScheme.primaryContainer else Color.Transparent
                            Box(Modifier.size(size).clip(CircleShape).background(color)
                                .clickable(onClick = { pick(date) }),contentAlignment = Alignment.Center) {
                                Label(n.toString(),14,if (current) Color.White else if (has) MaterialTheme.colorScheme.primary else ink,current)
                                if (has) Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp)
                                    .size(3.dp).clip(CircleShape).background(if (current) Color.White else Orange))
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(10.dp))
    }
}

fun LazyListScope.timeline(vm: PianKe, entries: List<Entry>) {
    items(entries.sortedByDescending { it.moment },key = { it.kind+it.id }) { e ->
        val f = vm.library.film(e.movie) ?: return@items
        val date = runCatching { LocalDate.parse(e.day) }.getOrNull()
        val heading = if (date != null) "${date.monthValue} 月 ${date.dayOfMonth} 日" else e.day
        val subtitle = when {
            e.manual -> e.text.ifBlank { "★ ${e.stars} 分" }
            e.text == FINISHED -> "已看完   ·   ${f.type}"
            e.kind == "progress" && f.type != "综艺" -> e.text.substringBefore(" · 进度") + "   ·   ${f.type}"
            else -> e.text
        }
        Box(Modifier.fillMaxWidth()) {
            Box(Modifier.matchParentSize().padding(start = 5.dp).wrapContentWidth(Alignment.Start).width(1.dp).background(line))
            Box(Modifier.padding(top = 4.dp).size(12.dp).clip(CircleShape).background(paper).padding(2.dp).clip(CircleShape).background(Orange))
            Column(Modifier.padding(start = 25.dp,bottom = 21.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Label(heading,14,bold = true)
                    Label("   ${e.time.take(5)}",12,subtle)
                }
                Row(Modifier.padding(top = 10.dp).fillMaxWidth().clip(round).background(soft)
                    .clickable(onClick = { vm.show("详情",f.id) }).padding(11.dp),verticalAlignment = Alignment.CenterVertically) {
                    Art(f.poster,Modifier.size(47.dp,70.dp).clip(RoundedCornerShape(7.dp)))
                    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                        Label(f.title,15,bold = true)
                        Label(subtitle,13,muted,lines = 2)
                    }
                    var open by remember { mutableStateOf(false) }
                    Box {
                        Tool(UiIcon.Ellipsis,"更多操作") { open = true }
                        DropdownMenu(open,{ open = false },modifier = Modifier.menuSurface(),shape = round,containerColor = Color.Transparent) {
                            if (e.manual) DropdownMenuItem({ Text("编辑记录") },{ open = false; vm.sheet("编辑记录",f.id,e.id) })
                            DropdownMenuItem({ Text("删除",color = MaterialTheme.colorScheme.error) },{
                                open = false; vm.sheet(if (e.manual) "删除记录" else "删除日记",f.id,e.id)
                            })
                        }
                    }
                }
            }
        }
    }
}
@Composable
fun Metrics(values: List<Pair<String,Any>>, compact: Boolean = false) {
    HorizontalDivider(color = muted.copy(.16f))
    Row(Modifier.animateContentSize().padding(vertical = 15.dp)) {
        values.forEachIndexed { i,(name,value) ->
            if (i > 0) VerticalDivider(Modifier.height(if (compact) 22.dp else 46.dp),color = line)
            if (compact) Row(Modifier.weight(1f),horizontalArrangement = Arrangement.Center,verticalAlignment = Alignment.CenterVertically) {
                Label(value.toString(),15,bold = true)
                Label("  $name",12,muted)
            } else Column(Modifier.weight(1f),horizontalAlignment = Alignment.CenterHorizontally) {
                Label(value.toString(),22,bold = true)
                Label(name,12,muted)
            }
        }
    }
    HorizontalDivider(color = muted.copy(.16f))
}
@Composable
private fun RowScope.StatCard(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, value: String, unit: String = "") {
    Column(Modifier.weight(1f).clip(round).background(soft).padding(14.dp).heightIn(min = 65.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon,null,Modifier.size(16.dp),muted)
            Label("  $title",12,muted)
        }
        Spacer(Modifier.height(5.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Label(value,if (unit.isEmpty()) 17 else 24,bold = true,modifier = Modifier.weight(1f,fill = false))
            if (unit.isNotEmpty()) Label("  $unit",12,subtle,true)
        }
    }
}

@Composable
fun Stats(vm: PianKe) {
    var range by rememberSaveable { mutableIntStateOf(0) }
    val now = YearMonth.now()
    val db = remember(vm.library,range,now) {
        vm.library.addedDuring(listOf("",now.year.toString(),now.toString())[range])
    }
    val done = db.films.filter { it.status == "已看完" }
    val minutes = done.sumOf { it.runtime.toLong() * maxOf(1,it.total) }
    val rating = db.logs.filter { it.manual && it.stars > 0 }
    val favorites = db.films.flatMap { f -> f.genre.split("/","、",",","，").map { it.trim() }.distinct() }
        .filter { it.isNotEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }
        .take(2).joinToString(" · ") { it.key }
    val trend = remember(db,now) { db.trend(now) }
    val high = maxOf(1,trend.values.maxOf { it.size })
    Screen("数据统计") {
        Label("按入库时间筛选",12,subtle)
        Segments(listOf("全部","${now.year} 年","${now.monthValue} 月"),range) { range = it }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard(UiIcon.Clapperboard,"影视总数",db.films.size.toString(),"部")
            StatCard(UiIcon.Clock,"估算时长","%.1f".format(minutes/60.0),"小时")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard(UiIcon.StarOutline,"平均评分",if (rating.isEmpty()) "—" else "%.1f".format(rating.map { it.stars }.average()),"${rating.size} 次")
            StatCard(UiIcon.Heart,"片库偏好",favorites.ifEmpty { "—" })
        }
        if (range != 0 && vm.library.films.any { it.added.isBlank() }) Label("入库日期未知的影视仅在全部中显示",12,muted)
        Column(Modifier.padding(top = 6.dp)) {
            Metrics(states.map { status -> status to db.films.count { it.status == status } })
        }
        Heading("观影趋势") { Label("近 12 个月 · 部",12,subtle) }
        Box {
            Column(Modifier.height(122.dp),verticalArrangement = Arrangement.SpaceBetween) {
                repeat(4) { HorizontalDivider(color = line) }
            }
            Row(Modifier.fillMaxWidth().height(145.dp),verticalAlignment = Alignment.Bottom) {
                trend.forEach { (month,ids) ->
                    Column(Modifier.weight(1f).clickable(enabled = ids.isNotEmpty()) { vm.show("统计片单","${month.monthValue} 月观影片单",ids) },
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        if (ids.isNotEmpty()) Label(ids.size.toString(),11,muted)
                        Box(Modifier.width(16.dp).height((1+96*ids.size/high).dp)
                            .clip(RoundedCornerShape(topStart = 5.dp,topEnd = 5.dp))
                            .background(if (month == now) Orange else Orange.copy(.55f)))
                        Label(month.monthValue.toString(),11,muted,modifier = Modifier.padding(top = 5.dp))
                    }
                }
            }
        }
        Label("按进度增加或看完统计，同一部影视每月只计一次。手动记录不增加部数。时长按已看完的影视估算。",12,muted,lines = 5)
        val dimensions = listOf("类型分布","影视形式","国家和地区","公众评分","观看状态")
        dimensions.forEachIndexed { i,title ->
            Heading(title)
            val groups = db.films.flatMap { f ->
                val value = when (i) {
                    0 -> f.genre
                    1 -> f.type
                    2 -> f.country
                    4 -> f.status
                    else -> if (f.rating > 0) "${f.rating.toInt()} 分段" else "未评分"
                }
                value.split("/","、",",","，").map { it.trim().ifBlank { "未填写" } }.distinct().map { it to f.id }
            }.groupBy({ it.first },{ it.second }).entries.sortedByDescending { it.value.size }
            groups.forEach { (name,ids) ->
                Row(Modifier.fillMaxWidth().clickable(onClick = { vm.show("统计片单",name,ids) }).padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Label(name,14,modifier = Modifier.width(85.dp))
                    Box(Modifier.weight(1f).height(7.dp).clip(CircleShape).background(soft)) {
                        Box(Modifier.fillMaxHeight().fillMaxWidth(ids.size.toFloat()/groups.first().value.size).background(Orange))
                    }
                    Label("    ${ids.size} ›",13,muted)
                }
            }
        }
    }
}
