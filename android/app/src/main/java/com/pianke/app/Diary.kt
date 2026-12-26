package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.*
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
    val events = remember(db) { db.logs.filterNot { it.manual } }
    val markedDays = remember(events) { events.mapTo(mutableSetOf()) { it.day } }
    val prefix = if (year) month.year.toString() else month.toString()
    val entries = remember(events,prefix) { events.filter { it.day.startsWith(prefix) } }
    val days = remember(entries) { entries.byDiaryDay() }
    val filtered = remember(days,selected) { if (selected.isBlank()) days else days.filterKeys { it == selected } }
    fun move(delta: Int) { offset = if (delta == 0) 0 else offset + delta * if (year) 12 else 1; selected = "" }
    LazyColumn(Modifier.fillMaxSize().systemBarsPadding(),contentPadding = mainPad) {
        item {
            TabHeader("观影日记") {
                Tool(UiIcon.Search,"搜索日记") { vm.show("搜索日记") }
                Tool(if (year) UiIcon.CalendarDays else UiIcon.CalendarRange,if (year) "月历" else "年度日历") {
                    year = !year
                    selected = ""
                    folded = false
                }
            }
            Row(Modifier.padding(bottom = 4.dp),verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f).heightIn(min = 48.dp).semantics { stateDescription = if (folded) "已收起" else "已展开" }
                    .clickable(role = Role.Button,onClickLabel = if (folded) "展开日历" else "收起日历") { folded = !folded },
                    verticalAlignment = Alignment.CenterVertically) {
                    val angle by animateFloatAsState(if (folded) 0f else 180f,CinemaMotion.fastSpatial(),label = "日历箭头")
                    Label("${month.year} 年" + if (year) "" else " ${month.monthValue} 月",16,bold = true,
                        modifier = Modifier.weight(1f,fill = false),lines = 2)
                    Icon(UiIcon.ChevronDown,null,Modifier.size(22.dp).graphicsLayer { rotationZ = angle },muted)
                }
                Tool(UiIcon.ChevronLeft,if (year) "上一年" else "上个月") { move(-1) }
                PressTextButton({ move(0) },Modifier.widthIn(min = 48.dp),contentPadding = PaddingValues(0.dp)) {
                    Label(if (year) "今年" else "今天",14,accentText,true)
                }
                Tool(UiIcon.ChevronRight,if (year) "下一年" else "下个月") { move(1) }
            }
            ExpandFromTop(!folded) {
                Column(Modifier.fillMaxWidth().animateContentSize(CinemaMotion.spatial(),alignment = Alignment.TopCenter)) {
                    if (!year) AnimatedContent(month,contentAlignment = Alignment.TopCenter,label = "切换月份",
                        transitionSpec = {
                            val sign = if (targetState > initialState) 1 else -1
                            (slideInHorizontally(CinemaMotion.spatial()) { sign * it / 6 } + fadeIn(CinemaMotion.effects()))
                                .togetherWith(slideOutHorizontally(CinemaMotion.spatial()) { -sign * it / 6 } +
                                    fadeOut(CinemaMotion.fastEffects())).using(null)
                        }) { page ->
                        Calendar(page,markedDays,selected) { date ->
                            if (page == month) selected = if (selected == date) "" else date
                        }
                    }
                    else {
                        val counts = remember(db,month.year) { db.trend(YearMonth.of(month.year,12)) }
                        Column {
                            repeat(4) { r ->
                                Row(Modifier.padding(vertical = 6.dp),horizontalArrangement = Arrangement.spacedBy(gridGap)) {
                                    repeat(3) { c ->
                                        val m = YearMonth.of(month.year,1+r*3+c)
                                        val active = month == m
                                        Column(Modifier.weight(1f).heightIn(min = 68.dp)
                                            .clickable {
                                                offset += m.monthValue - month.monthValue
                                                selected = ""
                                                year = false
                                            }.background(if (active) brandTint else soft,round).padding(vertical = 8.dp),
                                            horizontalAlignment = Alignment.CenterHorizontally,verticalArrangement = Arrangement.Center) {
                                            Label("${m.monthValue} 月",16,if (active) accentText else ink,true)
                                            Label("${counts[m].orEmpty().size} 部",12,if (active) accentText else muted)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (!year) Metrics(listOf("观影天数" to days.size, "观看影视" to entries.distinctBy { it.movie }.size,"更新记录" to entries.size),folded)
            Spacer(Modifier.height(16.dp))
            Heading(if (selected.isBlank()) { if (year) "全年记录" else "本月记录" }
                else "${month.monthValue} 月 ${selected.takeLast(2).toInt()} 日") {
                if (selected.isNotBlank()) PressTextButton({ selected = "" }) { Text("全部") }
                PressTextButton({ if (year) year = false else vm.show("数据统计") }, contentPadding = PaddingValues(0.dp)) {
                    Label(if (year) "月历" else "数据统计",13,muted,true)
                    Spacer(Modifier.width(4.dp))
                    Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),muted)
                }
            }
            Spacer(Modifier.height(8.dp))
            if (filtered.isEmpty()) Empty("暂无观影日记")
        }
        timeline(vm,filtered,showDates = selected.isBlank())
    }
}
@Composable
private fun Calendar(month: YearMonth, days: Set<String>, selected: String, pick: (String) -> Unit) {
    val first = month.atDay(1).dayOfWeek.value - 1
    val now = today()
    Column {
        Row {
            "一二三四五六日".forEach {
                Box(Modifier.weight(1f).height(32.dp),contentAlignment = Alignment.Center) { Label(it.toString(),13,muted) }
            }
        }
        repeat((first + month.lengthOfMonth()+6)/7) { i ->
            Row {
                repeat(7) { j ->
                    val n = i*7+j-first+1
                    Box(Modifier.weight(1f).heightIn(min = 48.dp),contentAlignment = Alignment.Center) {
                        if (n in 1..month.lengthOfMonth()) {
                            val date = month.atDay(n).toString()
                            val has = date in days
                            val picked = selected == date
                            val isToday = now == date
                            val tone = if (picked) MaterialTheme.colorScheme.onPrimary else if (isToday || has) accentText else ink
                            val bg by animateColorAsState(if (picked) brandOrange else if (has) brandTint else Color.Transparent,
                                CinemaMotion.fastEffects(),label = "日期选中")
                            Box(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { pick(date) }
                                .clearAndSetSemantics {
                                    contentDescription = "${month.year}年${month.monthValue}月${n}日" +
                                        (if (isToday) "，今天" else "") + (if (has) "，有观影记录" else "")
                                    this.selected = picked
                                    role = Role.Button
                                    onClick(if (picked) "显示本月记录" else "查看当日记录") { pick(date); true }
                                },contentAlignment = Alignment.Center) {
                                Box(Modifier.size(40.dp).background(bg,CircleShape)
                                    .then(if (isToday && !picked) Modifier.border(1.dp,brandOrange,CircleShape) else Modifier),
                                    contentAlignment = Alignment.Center) {
                                    Label(n.toString(),14,tone,picked || isToday || has)
                                    if (has) Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp)
                                        .size(4.dp).background(if (picked) tone else brandOrange,CircleShape))
                                }
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

internal fun List<Entry>.byDiaryDay() = sortedByDescending { it.moment }.groupBy { it.day }

fun LazyListScope.timeline(vm: PianKe, days: Map<String,List<Entry>>, showDates: Boolean = true) {
    days.forEach { (day,entries) ->
        itemsIndexed(entries,key = { _,e -> e.kind+e.id }, contentType = { _,e -> e.kind }) { index,e ->
            val f = vm.library.film(e.movie) ?: return@itemsIndexed
            Box(Modifier.fillMaxWidth()) {
                if (showDates) {
                    Box(Modifier.matchParentSize().padding(start = 5.dp).wrapContentWidth(Alignment.Start).width(1.dp).background(line))
                    if (index == 0) Box(Modifier.padding(top = 4.dp).size(12.dp).clip(CircleShape)
                        .background(paper).padding(2.dp).clip(CircleShape).background(brandOrange))
                }
                Column(Modifier.padding(start = if (showDates) 24.dp else 0.dp,
                    bottom = if (index == entries.lastIndex) sectionGap else gridGap),
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (showDates && index == 0) {
                        val date = runCatching { LocalDate.parse(day) }.getOrNull()
                        val title = if (date != null) "${date.monthValue} 月 ${date.dayOfMonth} 日" else day
                        Label(title,14,bold = true,modifier = Modifier.semantics { heading() })
                    }
                    DiaryCard(vm,f,e)
                }
            }
        }
    }
}

@Composable
private fun DiaryCard(vm: PianKe, f: Film, e: Entry) {
    val subtitle = when {
        e.manual -> e.text.ifBlank { "${e.stars} 分" }
        e.text == FINISHED -> "已看完   ·   ${f.type}"
        e.kind == "progress" && f.type != "综艺" -> e.text.substringBefore(" · 进度") + "   ·   ${f.type}"
        else -> e.text
    }
    Row(Modifier.fillMaxWidth().clickable { vm.show("详情",f.id) }
        .clip(cardShape).background(soft).padding(16.dp),verticalAlignment = Alignment.CenterVertically) {
        Art(f.poster,Modifier.size(48.dp,72.dp).clip(cardShape))
        Column(Modifier.weight(1f).padding(horizontal = 12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Label(f.title,15,bold = true)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                if (e.manual && e.text.isBlank()) Icon(UiIcon.Star, "评分", Modifier.size(13.dp), muted)
                Label(subtitle,13,muted,lines = 2)
            }
            if (e.time.isNotBlank()) Label(e.time.take(5),12,subtle)
        }
        var open by remember { mutableStateOf(false) }
        Box {
            Tool(UiIcon.Ellipsis,"更多操作") { open = true }
            DropdownMenu(open,{ open = false },modifier = Modifier.menuSurface(),shape = round,containerColor = Color.Transparent) {
                if (e.manual) PressMenuItem({ Text("编辑记录") },{ open = false; vm.sheet("编辑记录",f.id,e.id) })
                PressMenuItem({ Text("删除",color = MaterialTheme.colorScheme.error) },{
                    open = false; vm.sheet(if (e.manual) "删除记录" else "删除日记",f.id,e.id)
                })
            }
        }
    }
}
@Composable
fun Metrics(values: List<Pair<String,Any>>, compact: Boolean = false) {
    HorizontalDivider(color = muted.copy(.16f))
    Row(Modifier.animateContentSize(CinemaMotion.spatial(),alignment = Alignment.TopCenter).padding(vertical = 20.dp)) {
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
private fun RowScope.StatCard(icon: UiIcon, title: String, value: String, unit: String = "") {
    Column(Modifier.weight(1f).clip(cardShape).background(soft).padding(16.dp).heightIn(min = 98.dp),
        verticalArrangement = Arrangement.SpaceBetween) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(30.dp).clip(CircleShape).background(brandTint),contentAlignment = Alignment.Center) {
                Icon(icon,null,Modifier.size(16.dp),accentText)
            }
            Spacer(Modifier.width(8.dp))
            Label(title,13,muted,modifier = Modifier.weight(1f))
        }
        if (unit.isEmpty()) {
            Label(value,18,bold = true,lines = 2)
        } else Row(verticalAlignment = Alignment.CenterVertically) {
            Label(value,24,bold = true)
            Spacer(Modifier.width(5.dp))
            Label(unit,12,subtle,true)
        }
    }
}

@Composable
private fun StatusOverview(films: List<Film>, open: (String, List<String>) -> Unit) {
    val orange = brandOrange
    val counts = states.map { status ->
        val color = when (status) {
            "在看" -> orange
            "已看完" -> Color(0xFF3FBD6B)
            else -> Color(0xFF45A2D3)
        }
        Triple(status,films.filter { it.status == status }.map { it.id },color)
    }
    val total = counts.sumOf { it.second.size }
    Column(Modifier.fillMaxWidth().clip(cardShape).background(soft).padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Label("观看状态",16,bold = true,modifier = Modifier.weight(1f))
            Label("共 $total 部",12,subtle)
        }
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(line),
            horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            counts.forEach { (_, ids, color) ->
                if (ids.isNotEmpty()) Box(Modifier.weight(ids.size.toFloat()).fillMaxHeight().background(color))
            }
        }
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            counts.forEach { (status, ids, color) ->
                Column(Modifier.weight(1f).clip(small)
                    .clickable(enabled = ids.isNotEmpty(),onClickLabel = "查看${status}片单") { open(status,ids) }
                    .padding(vertical = 4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(color))
                        Spacer(Modifier.width(6.dp))
                        Label(status,13,muted,modifier = Modifier.weight(1f))
                        Icon(UiIcon.ChevronRight,null,Modifier.size(14.dp),subtle)
                    }
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Label(ids.size.toString(),24,bold = true)
                        Spacer(Modifier.width(3.dp))
                        Label("部",11,subtle)
                    }
                }
            }
        }
    }
}

@Composable
private fun TrendOverview(trend: Map<YearMonth,List<String>>, now: YearMonth, open: (String, List<String>) -> Unit) {
    val high = maxOf(1,trend.values.maxOfOrNull { it.size } ?: 0)
    val total = trend.values.sumOf { it.size }
    val peak = trend.entries.filter { it.value.isNotEmpty() }.maxByOrNull { it.value.size }
    Column(Modifier.fillMaxWidth().clip(cardShape).background(soft).padding(horizontal = 16.dp,vertical = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Label("累计",12,muted)
            Spacer(Modifier.width(5.dp))
            Label(total.toString(),20,bold = true)
            Spacer(Modifier.width(3.dp))
            Label("部",12,muted)
            Spacer(Modifier.weight(1f))
            Label(if (peak != null) "峰值 ${peak.key.monthValue} 月 · ${peak.value.size} 部" else "暂无观看记录",12,subtle)
        }
        Spacer(Modifier.height(12.dp))
        Box(Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().padding(top = 20.dp).height(100.dp),
                verticalArrangement = Arrangement.SpaceBetween) {
                repeat(4) { HorizontalDivider(color = line) }
            }
            Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.Bottom) {
                trend.forEach { (month,ids) ->
                    val active = ids.isNotEmpty()
                    val current = month == now
                    Column(Modifier.weight(1f).clickable(enabled = active,onClickLabel = "查看${month.monthValue} 月观影片单") {
                            open("${month.monthValue} 月观影片单",ids)
                        }.padding(vertical = 2.dp),horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(Modifier.height(18.dp),contentAlignment = Alignment.BottomCenter) {
                            if (active) Label(ids.size.toString(),12,if (current) accentText else muted,true)
                        }
                        Box(Modifier.height(100.dp),contentAlignment = Alignment.BottomCenter) {
                            if (active) Box(Modifier.width(16.dp).height((92f*ids.size/high).dp.coerceAtLeast(6.dp))
                                .clip(RoundedCornerShape(topStart = 5.dp,topEnd = 5.dp))
                                .background(if (current) brandOrange else brandOrange.copy(.45f)))
                        }
                        Spacer(Modifier.height(5.dp))
                        Label(month.monthValue.toString(),12,if (current) accentText else muted,current)
                    }
                }
            }
        }
    }
}

@Composable
fun Stats(vm: PianKe) {
    var range by rememberSaveable { mutableIntStateOf(0) }
    var dimension by rememberSaveable { mutableIntStateOf(0) }
    var expanded by rememberSaveable(dimension,range) { mutableStateOf(false) }
    val now = YearMonth.now()
    val db = remember(vm.library,range,now) {
        vm.library.addedDuring(listOf("",now.year.toString(),now.toString())[range])
    }
    val minutes = remember(db.films) {
        db.films.asSequence().filter { it.status == "已看完" }.sumOf { it.runtime.toLong() * maxOf(1,it.total) }
    }
    val rating = remember(db.logs) { db.logs.filter { it.manual && it.stars > 0 }.map { it.stars } }
    val average = remember(rating) { if (rating.isEmpty()) "—" else "%.1f".format(rating.average()) }
    val favorites = remember(db.films) {
        db.films.flatMap { f -> f.genre.split("/","、",",","，").map { it.trim() }.distinct() }
            .filter { it.isNotEmpty() }.groupingBy { it }.eachCount().entries.sortedByDescending { it.value }
            .take(2).joinToString(" · ") { it.key }
    }
    val trend = remember(db,now) { db.trend(now) }
    val dimensionLabels = listOf("类型分布","影视形式","国家和地区","公众评分")
    val groups = remember(db,dimension) {
        db.films.flatMap { f ->
            val value = when (dimension) {
                0 -> f.genre
                1 -> f.type
                2 -> f.country
                else -> if (f.rating > 0) "${f.rating.toInt()} 分段" else "未评分"
            }
            value.split("/","、",",","，").map { it.trim().ifBlank { "未填写" } }.distinct().map { it to f.id }
        }.groupBy({ it.first },{ it.second }).entries.sortedByDescending { it.value.size }
    }
    Screen("数据统计") {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Label("统计范围",16,bold = true,modifier = Modifier.weight(1f))
                Label("按入库时间",12,subtle)
            }
            Segments(listOf("全部","${now.year} 年","${now.monthValue} 月"),range) { range = it }
            if (range != 0 && vm.library.films.any { it.added.isBlank() }) Label("入库日期未知的影视仅在全部中显示",12,muted)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(gridGap)) {
            StatCard(UiIcon.Clapperboard,"影视总数",db.films.size.toString(),"部")
            StatCard(UiIcon.Clock,"估算时长","%.1f".format(minutes/60.0),"小时")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(gridGap)) {
            StatCard(UiIcon.StarOutline,"平均评分",average,
                if (rating.isEmpty()) "" else "${rating.size} 次")
            StatCard(UiIcon.Heart,"片库偏好",favorites.ifEmpty { "—" })
        }
        StatusOverview(db.films) { title,ids -> vm.show("统计片单",title,ids) }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading("观影趋势") { Label("近 12 个月 · 部",12,subtle) }
            TrendOverview(trend,now) { title,ids -> vm.show("统计片单",title,ids) }
            Row(verticalAlignment = Alignment.Top,horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(UiIcon.Info,null,Modifier.padding(top = 2.dp).size(14.dp),subtle)
                Label("按进度增加或看完统计，同一部影视每月只计一次。手动记录不增加部数。时长按已看完的影视估算。",12,muted,
                    modifier = Modifier.weight(1f),lines = 5)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Heading("偏好分布") { Label("点击条目查看片单",12,subtle) }
            Segments(dimensionLabels,dimension) { dimension = it }
            if (groups.isEmpty()) {
                Box(Modifier.fillMaxWidth().clip(cardShape).background(soft).padding(vertical = 32.dp),
                    contentAlignment = Alignment.Center) { Label("暂无数据",14,muted) }
            } else Column(Modifier.fillMaxWidth().clip(cardShape).background(soft).padding(horizontal = 18.dp,vertical = 4.dp)) {
                val visible = if (expanded) groups else groups.take(5)
                visible.forEachIndexed { index,(name,ids) ->
                    if (index > 0) HorizontalDivider(color = line)
                    Column(Modifier.fillMaxWidth().clickable(onClickLabel = "查看片单") { vm.show("统计片单",name,ids) }
                        .padding(vertical = 12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Label(name,14,ink,true,modifier = Modifier.weight(1f))
                            Label(ids.size.toString(),14,ink,true)
                            Spacer(Modifier.width(2.dp))
                            Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),muted)
                        }
                        Spacer(Modifier.height(7.dp))
                        Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(line)) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth(ids.size.toFloat()/groups.first().value.size)
                                .clip(CircleShape).background(if (index == 0) brandOrange else brandOrange.copy(.58f)))
                        }
                    }
                }
                if (groups.size > 5) {
                    HorizontalDivider(color = line)
                    Box(Modifier.fillMaxWidth().clickable(onClickLabel = if (expanded) "收起" else "展开全部") {
                        expanded = !expanded
                    }.padding(vertical = 13.dp),contentAlignment = Alignment.Center) {
                        Label(if (expanded) "收起" else "展开全部 ${groups.size} 项",13,accentText,true)
                    }
                }
            }
        }
    }
}
