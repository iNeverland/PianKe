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
import androidx.compose.runtime.saveable.rememberSaveable

import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged

@Composable
fun Detail(vm: PianKe, f: Film) {
    val db = vm.library
    val photos = db.photos.filter { it.movie == f.id }
    val records = db.logs.filter { it.movie == f.id && it.manual }.sortedByDescending { it.moment }
    val scroll = rememberScrollState()
    val scrolled by remember { derivedStateOf { scroll.value > 0 } }
    val view = LocalView.current
    val light = paper.red > .5f && scrolled
    SideEffect {
        if (vm.current.name == "详情") WindowCompat.getInsetsController((view.context as ComponentActivity).window,view)
            .isAppearanceLightStatusBars = light
    }
    val choose = { vm.show("添加剧照", f.id) }
    Layered({
        Column(Modifier.verticalScroll(scroll).navigationBarsPadding().padding(bottom = 108.dp)) {
            Box(Modifier.fillMaxWidth().height(224.dp).background(Color.DarkGray)) {
                Art(f.backdrop,Modifier.fillMaxSize().then(if (f.backdrop == f.poster) Modifier.blur(23.dp) else Modifier),
                    size = f.backdropSize)
                Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(.46f),Color.Transparent))))
            }
            Column(Modifier.padding(horizontal = 20.dp)) {
                Row(Modifier.offset(y = (-58).dp).heightIn(min = 158.dp),horizontalArrangement = Arrangement.spacedBy(13.dp)) {
                    Art(f.poster,Modifier.size(104.dp,156.dp).shadow(8.dp,small).border(2.dp,paper,small))
                    Column(Modifier.weight(1f).padding(top = 69.dp),verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Label(f.title,22,bold = true,modifier = Modifier.weight(1f),lines = 2)
                            Rating(f)
                        }
                        Label(listOf(f.original,f.release.take(4)).filter { it.isNotBlank() }.joinToString(" · "),14,muted)
                        Label(listOf(f.type,f.country,f.genre).filter { it.isNotBlank() }.joinToString(" · "),12,muted)
                    }
                }
                Column(Modifier.offset(y = (-45).dp),verticalArrangement = Arrangement.spacedBy(13.dp)) {
                    Segments(states,states.indexOf(f.status)) { i ->
                        if (states[i] != f.status) {
                            if (i == 2) vm.sheet("完成观看",f.id)
                            else vm.commit(db.save(f.copy(status = states[i], ep = if (f.status == "已看完") 0 else f.ep)))
                        }
                    }
                    if (f.total > 0) Column(Modifier.fillMaxWidth().clickable(onClickLabel = "更新进度") { vm.sheet("进度", f.id) }
                        .clip(round).background(soft).padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f).padding(end = 8.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Label("观看进度",16,bold = true)
                                Label(f.progress,14,muted,lines = 2)
                            }
                            if (f.status != "已看完") Action(stepTitle(f)) { vm.step(f) }
                            else Icon(UiIcon.ChevronRight,null,Modifier.size(20.dp),muted)
                        }
                        Spacer(Modifier.height(13.dp))
                        Progress(f)
                        if (f.type == "综艺" && f.segments.isNotEmpty()) {
                            val active = f.segments.lastOrNull { it.label.isNotBlank() } ?: f.segments.first()
                            val parts = f.segments.filter { it.period == active.period }
                            Row(Modifier.fillMaxWidth().padding(top = 15.dp,bottom = 8.dp),verticalAlignment = Alignment.CenterVertically) {
                                Label("本期分段",16,bold = true,modifier = Modifier.weight(1f))
                                Label("编辑 ",13,muted)
                                Icon(UiIcon.ChevronRight,null,Modifier.size(15.dp),muted)
                            }
                            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                parts.forEachIndexed { i,part ->
                                    Label(part.label.ifBlank { "第 ${i+1} 段 · 未看" },13,if (part.label.isBlank()) muted else ink,true,
                                        Modifier.clip(small).background(paper).padding(22.dp,8.dp))
                                }
                            }
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Label("剧情简介",18,bold = true,modifier = Modifier.padding(top = 9.dp,bottom = 5.dp))
                        var expanded by rememberSaveable(f.id) { mutableStateOf(false) }
                        var overflow by remember(f.synopsis) { mutableStateOf(false) }
                        Text(f.synopsis.ifBlank { "暂无简介" },Modifier.fillMaxWidth()
                            .animateContentSize(CinemaMotion.spatial(),alignment = Alignment.TopCenter),
                            maxLines = if (expanded) Int.MAX_VALUE else 5,overflow = TextOverflow.Ellipsis,
                            onTextLayout = { if (!expanded) overflow = it.hasVisualOverflow },
                            fontSize = 16.sp,lineHeight = 26.sp,color = muted,fontFamily = geist)
                        if (expanded || overflow) PressTextButton({ expanded = !expanded },contentPadding = PaddingValues(0.dp)) {
                            Text(if (expanded) "收起简介" else "展开完整简介")
                        }
                        Label(listOfNotNull(f.director.takeIf { it.isNotBlank() }?.let { "导演   $it" },
                            if (f.runtime > 0) "${f.runtime} 分钟" + if (f.type == "综艺") " / 期" else if (f.total > 0) " / 集" else "" else null).joinToString("   ·   "),13,muted,lines = 3)
                        if (f.actors.isNotBlank()) Label("主演   ${f.actors}",13,muted,lines = 4)
                        if (f.tags.isNotBlank()) Label("标签   ${f.tags}",13,muted,lines = 3)
                    }
                    Column {
                        val pager = rememberPagerState { photos.size }
                        Heading("剧照",if (photos.isNotEmpty()) "${pager.currentPage+1} / ${photos.size}" else "") {
                            PressTextButton({ choose() }) { Icon(UiIcon.ImagePlus,null,Modifier.size(16.dp),muted); Label(" 添加",13,muted,true) }
                        }
                        if (photos.isEmpty()) Label("还没有剧照",12,subtle)
                        else HorizontalPager(pager, contentPadding = PaddingValues(end = 33.dp),pageSpacing = 10.dp) {
                            val p = photos[it]
                            Art(p.image, Modifier.fillMaxWidth().aspectRatio(1.78f).clip(small)
                                .clickable(onClick = { vm.show("照片",p.id) }),"查看剧照")
                        }
                    }
                    Column {
                        Heading("追剧记录") {
                            PressTextButton({ vm.sheet("写记录",f.id) }) {
                                Icon(UiIcon.Plus,null,Modifier.size(16.dp),muted)
                                Label(" 写记录",13,muted,true)
                            }
                        }
                        if (records.isEmpty()) Label("还没有记录",12,subtle)
                        records.forEach { e ->
                            Column(Modifier.fillMaxWidth().padding(bottom = 9.dp).clickable { vm.sheet("编辑记录",f.id,e.id) }
                                .clip(round).background(soft).padding(15.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Label(e.day,13,muted)
                                    if (e.stars > 0) {
                                        Spacer(Modifier.width(10.dp))
                                        Icon(UiIcon.Star,null,Modifier.size(13.dp),accent)
                                        Label(" ${e.stars}.0",13,accent,true)
                                    }
                                    Spacer(Modifier.weight(1f))
                                    PressIconButton({ vm.sheet("编辑记录",f.id,e.id) }) {
                                        Icon(UiIcon.Pencil,"编辑记录",Modifier.size(20.dp))
                                    }
                                    PressIconButton({ vm.sheet("删除记录",f.id,e.id) }) {
                                        Icon(UiIcon.Trash2,"删除记录",Modifier.size(20.dp))
                                    }
                                }
                                if (e.text.isNotBlank()) Label(e.text,14,lines = Int.MAX_VALUE)
                            }
                        }
                    }
                }
            }
        }
    }) {
        AnimatedVisibility(scrolled, enter = fadeIn(CinemaMotion.effects()), exit = fadeOut(CinemaMotion.effects())) {
            Glass(Modifier.fillMaxWidth(),RectangleShape) { Spacer(Modifier.fillMaxWidth().statusBarsPadding().height(60.dp)) }
        }
        Row(Modifier.statusBarsPadding().padding(10.dp,6.dp),verticalAlignment = Alignment.CenterVertically) {
            @Composable fun control(icon: androidx.compose.ui.graphics.vector.ImageVector, name: String, action: () -> Unit) {
                PressIconButton(onClick = action) {
                    Box(Modifier.size(38.dp).clip(CircleShape).background(if (scrolled) Color.Transparent else Color.Black.copy(.37f)),
                        contentAlignment = Alignment.Center) { Icon(icon,name,Modifier.size(21.dp),if (scrolled) ink else Color.White) }
                }
            }
            control(UiIcon.ChevronLeft,"返回") { vm.back() }
            val threshold = with(androidx.compose.ui.platform.LocalDensity.current) { 204.dp.toPx() }
            val title by remember(threshold) { derivedStateOf { scroll.value > threshold } }
            Box(Modifier.weight(1f).padding(start = 48.dp),contentAlignment = Alignment.Center) {
                androidx.compose.animation.AnimatedVisibility(title,enter = fadeIn(CinemaMotion.effects()),exit = fadeOut(CinemaMotion.effects())) {
                    Label(f.title,17,bold = true)
                }
            }
            control(UiIcon.Pencil,"编辑") { vm.show("编辑",f.id) }
            control(UiIcon.Trash2,"删除") { vm.sheet("删除影视",f.id) }
        }
        DockShade()
        Glass(Modifier.align(Alignment.BottomCenter).dockInsets().padding(horizontal = 17.dp)) {
            Row(Modifier.padding(6.dp),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                PressTextButton({ vm.sheet("写记录",f.id) },Modifier.weight(1f).height(51.dp)) {
                    Icon(UiIcon.PenLine,null,Modifier.size(17.dp),ink)
                    Label("  写记录",15,ink,true)
                }
                Action(if (f.status == "已看完") "重新观看" else "标记看完",Modifier.weight(1f).height(51.dp),
                    icon = if (f.status == "已看完") UiIcon.RotateCcw else UiIcon.CircleCheck, shape = CircleShape) {
                    if (f.status == "已看完") vm.commit(db.save(f.copy(status = "在看",ep = 0,segments = f.segments.map { it.copy(label = "") })))
                    else vm.sheet("完成观看",f.id)
                }
            }
        }
    }
}

@Composable
fun Shot(p: Photo, modifier: Modifier = Modifier, click: () -> Unit) {
    Box(modifier.aspectRatio(1.78f).clip(small).clickable(onClick = click)) {
        Art(p.image,Modifier.matchParentSize(),"查看剧照")
        Label((if (p.ep > 0) "第 ${p.ep} 集 · " else "") + p.stamp,11,Color.White,true,
            Modifier.align(Alignment.BottomEnd).padding(5.dp).clip(RoundedCornerShape(5.dp))
                .background(Color.Black.copy(.6f)).padding(6.dp,2.dp))
    }
}

@Composable
fun Wall(vm: PianKe) {
    val db = vm.library
    var q by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf("") }
    val choose = { vm.show("添加剧照") }
    val films = remember(q,db) {
        db.films.filter { it.title.contains(q.trim(),true) || it.original.contains(q.trim(),true) }
            .sortedWith(compareBy(java.text.Collator.getInstance(java.util.Locale.CHINA)) { it.title })
    }
    val ids = films.map { it.id }.toSet()
    val index = remember { android.icu.text.AlphabeticIndex<Film>(java.util.Locale.CHINA)
        .addLabels(java.util.Locale.ENGLISH).buildImmutableIndex() }
    var letter by rememberSaveable(q) { mutableStateOf("") }
    val posters = remember(films) { films.filter { it.poster.isNotBlank() }.groupBy { film ->
        index.getBucket(index.getBucketIndex(film.title))?.label?.takeIf { it != "…" } ?: "#"
    } }
    val groups = db.photos.filter { it.movie in ids }.groupBy { it.movie }
    Column(Modifier.fillMaxSize().systemBarsPadding().padding(horizontal = 20.dp)) {
        Bar("照片墙") { Tool(UiIcon.ImagePlus,"添加剧照") { choose() } }
        SearchField("搜索片名",q) { q = it }
        LazyColumn(contentPadding = PaddingValues(vertical = 12.dp)) {
            if (groups.isEmpty()) item { Empty(if (q.isBlank()) "还没有剧照" else "没有匹配的剧照") }
            groups.forEach { (id,pics) ->
                item {
                    Row(Modifier.fillMaxWidth().clickable { vm.show("详情",id) }.padding(vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Label(db.film(id)?.title.orEmpty(),17,bold = true,modifier = Modifier.weight(1f))
                        Label("${pics.size} 张截图 ",13,muted,true)
                        Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),muted)
                    }
                }
                items(pics.chunked(2)) { pair ->
                    Row(Modifier.padding(bottom = 8.dp),horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        pair.forEach { p -> Shot(p,Modifier.weight(1f)) { vm.show("照片",p.id) } }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
            if (posters.isNotEmpty()) {
                item {
                    Heading("影视海报")
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(bottom = 10.dp)) {
                        posters.keys.forEach { key ->
                            Box(Modifier.size(30.dp,36.dp).clickable { letter = if (key == letter) "" else key }
                                .clip(small).background(if (letter == key) peach else Color.Transparent),contentAlignment = Alignment.Center) {
                                Label(key,13,accent,true)
                            }
                        }
                    }
                }
                grid(vm,posters[letter] ?: posters.values.flatten(),postersOnly = true)
            }
        }
    }
}

@Composable
fun Viewer(vm: PianKe, id: String) {
    val all = vm.library.photos
    val movie = all.find { it.id == id }?.movie ?: return
    val photos = remember(all,movie) { all.filter { it.movie == movie } }
    if (photos.isEmpty()) return
    val pager = rememberPagerState(photos.indexOfFirst { it.id == id }) { photos.size }
    val p = photos[pager.currentPage.coerceIn(photos.indices)]
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().systemBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp),verticalAlignment = Alignment.CenterVertically) {
            Tool(UiIcon.X,"关闭",Color.White) { vm.back() }
            Box(Modifier.weight(1f),contentAlignment = Alignment.Center) {
                Label(vm.library.film(p.movie)?.title.orEmpty(),17,Color.White,true)
            }
            Tool(UiIcon.Trash2,"删除剧照",Color.White) { vm.sheet("删除剧照",p.movie,p.id) }
        }
        HorizontalPager(pager,Modifier.weight(1f).fillMaxWidth(),key = { photos[it].id }) { i ->
            val shot = photos[i]
            Column(Modifier.fillMaxSize(),horizontalAlignment = Alignment.CenterHorizontally) {
                var ratio by remember(shot.image) { mutableFloatStateOf(16f/9) }
                var viewport by remember { mutableStateOf(IntSize.Zero) }
                val zoom = remember(shot.image,viewport,ratio,pager.settledPage == i) { ShotZoom(viewport,ratio) }
                Box(Modifier.fillMaxWidth().weight(1f).onSizeChanged { viewport = it }.clipToBounds()
                    .zoomableShot(zoom)) {
                    Art(shot.image,Modifier.fillMaxSize().graphicsLayer {
                        scaleX = zoom.scale
                        scaleY = zoom.scale
                        translationX = zoom.offset.x
                        translationY = zoom.offset.y
                    },"查看剧照",fit = ContentScale.Fit,
                        size = ArtSize.Original,onRatio = { ratio = it })
                }
                Row(Modifier.offset { IntOffset(0,-zoom.bottomGap) }.clip(small)
                    .clickable { vm.sheet("截图时间戳",shot.movie,shot.id) }.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Icon(UiIcon.Clock,null,Modifier.size(16.dp),Color.White)
                    Label("  " + (if (shot.ep > 0) "第 ${shot.ep} 集 · " else "") + shot.stamp + "  ",14,Color.White,true)
                    Icon(UiIcon.Pencil,"编辑时间戳",Modifier.size(15.dp),Color.White)
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 14.dp,end = 14.dp,bottom = 18.dp),
            verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.SpaceBetween) {
            PressIconButton({ scope.launch { pager.animateScrollToPage(pager.currentPage-1,animationSpec = CinemaMotion.spatial()) } },enabled = pager.currentPage > 0) {
                Icon(UiIcon.ChevronLeft,"上一张",Modifier.size(21.dp),Color.White.copy(if (pager.currentPage > 0) 1f else .32f))
            }
            Label("${pager.currentPage+1} / ${photos.size}",15,Color.White,true)
            PressIconButton({ scope.launch { pager.animateScrollToPage(pager.currentPage+1,animationSpec = CinemaMotion.spatial()) } },enabled = pager.currentPage < photos.lastIndex) {
                Icon(UiIcon.ChevronRight,"下一张",Modifier.size(21.dp),Color.White.copy(if (pager.currentPage < photos.lastIndex) 1f else .32f))
            }
        }
    }
}
