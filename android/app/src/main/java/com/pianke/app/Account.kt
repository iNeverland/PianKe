package com.pianke.app

import androidx.compose.animation.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.activity.compose.*
import java.time.*

import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.compose.ui.text.input.*
import java.io.OutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

@Composable
fun Option(icon: UiIcon, title: String, hint: String = "", action: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button,onClick = action).heightIn(min = 64.dp)
        .padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(icon,null,Modifier.size(24.dp),muted)
        Label(title,16,modifier = Modifier.weight(1f).padding(start = 16.dp,end = 8.dp),lines = 2)
        if (hint.isNotBlank()) Label(hint,13,muted,modifier = Modifier.padding(end = 6.dp))
        Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),muted)
    }
    HorizontalDivider(color = line)
}

@Composable
private fun ProfileAvatar(source: String) {
    Art(source.ifBlank { "avatar" }, Modifier.size(64.dp).clip(CircleShape),
        fallback = painterResource(R.drawable.auth_avatar_default))
}

@Composable
fun Me(vm: PianKe) {
    val db = vm.library
    val account = vm.session
    LazyColumn(Modifier.fillMaxSize().systemBarsPadding(),contentPadding = mainPad) {
        item {
            TabHeader("我的") { Tool(UiIcon.Settings,"设置") { vm.show("设置") } }
            Row(Modifier.fillMaxWidth().clip(round).clickable { vm.show("个人中心") }.padding(top = 8.dp, bottom = 20.dp),
                verticalAlignment = Alignment.CenterVertically) {
                ProfileAvatar(account?.avatar ?: vm.avatar)
                Column(Modifier.weight(1f).padding(horizontal = 16.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Label(vm.name,20,bold = true)
                    Label(if (vm.signedIn) vm.email else if (Edition.hasExamples && vm.sample) "仅供体验，与个人片库隔离" else "本机片库",12,subtle)
                }
                Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),ink)
            }
            Metrics(states.map { status -> status to db.films.count { it.status == status } })
            Spacer(Modifier.height(sectionGap))
            val dark = cinemaDark
            val caption = if (dark) MovieTextPrimary else LightInk
            Box(Modifier.fillMaxWidth().height(128.dp).clip(cardShape).clickable { vm.show("数据统计") }) {
                coil.compose.AsyncImage(
                    if (dark) R.drawable.stats_cover_dark else R.drawable.stats_cover, null,
                    Modifier.fillMaxSize(), contentScale = ContentScale.Crop
                )
                // Feather only the caption corner. Keep the clapperboard and chart at full brightness.
                Box(Modifier.matchParentSize().drawWithCache {
                    val shade = if (dark) Color(0xFF10111B) else Color(0xFFFFF9F6)
                    val alpha = if (dark) .62f else .90f
                    val fade = Brush.radialGradient(
                        0f to shade.copy(alpha), .40f to shade.copy(alpha * .94f),
                        .65f to shade.copy(alpha * .55f), .85f to shade.copy(alpha * .16f),
                        1f to shade.copy(0f), center = Offset(0f, size.height), radius = size.height * 1.48f
                    )
                    onDrawBehind { drawRect(fade) }
                })
                Column(Modifier.align(Alignment.BottomStart).padding(16.dp)) {
                    Label("我的观影足迹",12,caption,true)
                    Label("数据统计",22,caption,true)
                }
                Icon(UiIcon.ArrowUpRight,null,Modifier.align(Alignment.BottomEnd).padding(16.dp).size(20.dp),caption)
            }
            Spacer(Modifier.height(16.dp))
            Heading("照片墙") {
                Row(Modifier.clickable { vm.show("照片墙") }.padding(vertical = 12.dp),verticalAlignment = Alignment.CenterVertically) {
                    Label("全部",13,muted,true)
                    Spacer(Modifier.width(4.dp))
                    Icon(UiIcon.ChevronRight,null,Modifier.size(16.dp),muted)
                }
            }
            Spacer(Modifier.height(4.dp))
            if (db.photos.isEmpty()) {
                Box(Modifier.fillMaxWidth().height(88.dp).clickable { vm.show("照片墙") }.clip(small).background(soft),
                    contentAlignment = Alignment.Center) { Label("还没有剧照，去添加",13,muted) }
            } else LazyRow(horizontalArrangement = Arrangement.spacedBy(gridGap)) {
                items(db.photos.take(12),key = { it.id }) { p ->
                    Art(p.image,Modifier.width(152.dp).aspectRatio(16f/9f).clip(cardShape).clickable { vm.show("照片",p.id) },"查看剧照")
                }
            }
            Spacer(Modifier.height(sectionGap))
            Option(UiIcon.Bookmark,"想看清单") { vm.watchTab = 1; vm.tab = 1 }
            Option(UiIcon.BookOpen,"观影日记") { vm.tab = 2 }
            Option(UiIcon.UserRound,"个人中心") { vm.show("个人中心") }
            Option(UiIcon.Settings,"设置") { vm.show("设置") }
            if (!vm.signedIn) {
                Option(UiIcon.UserRound,"登录片刻账号") { vm.show("登录") }
                if (Edition.hasExamples) Edition.LibraryOption(vm)
            }
        }
    }
}

@Composable
fun Account(vm: PianKe, page: String) {
    val account = vm.session
    if (page == "个人中心") {
        var name by remember { mutableStateOf(account?.name ?: vm.debugUser?.name ?: vm.nickname) }
        var avatar by remember { mutableStateOf(account?.avatar ?: vm.avatar) }
        var avatarSheet by remember { mutableStateOf(false) }
        val pick = photoPicker(vm) { avatar = it }
        Screen(page,tools = {
            PressTextButton({
                if (account == null) {
                    vm.nickname = name.trim()
                    vm.avatar = avatar
                    vm.settings()
                    if (vm.debugUser != null) vm.renameDebugUser(name.trim())
                    vm.back()
                } else vm.updateProfile(name.trim(), avatar)
            },enabled = name.isNotBlank() && !vm.busy) { Text("保存") }
        }) {
            Column(Modifier.align(Alignment.CenterHorizontally).padding(top = 18.dp).clip(small).clickable { avatarSheet = true },
                horizontalAlignment = Alignment.CenterHorizontally) {
                ProfileAvatar(avatar)
                Label("更换头像",12,accentText,true,Modifier.padding(12.dp))
            }
            Field("昵称",name) { name = it }
            if (vm.signedIn) {
                Row(Modifier.fillMaxWidth().padding(vertical = 13.dp)) {
                    Label("邮箱",modifier = Modifier.weight(1f))
                    Label(vm.email,14,muted)
                }
                HorizontalDivider(color = line)
                if (account != null) {
                    Heading("账号与安全")
                    Option(UiIcon.LockKeyhole,"修改密码") { vm.show("修改密码") }
                }
                LogoutButton(vm)
            }
        }
        if (avatarSheet) {
            AuthAvatarSheet(
                selected = avatar.substringAfterLast('/').removePrefix("avatar-").removeSuffix(".png"),
                onDismiss = { avatarSheet = false },
                onSelect = { key ->
                    vm.task({ vm.builtInAvatarPath(key) ?: throw UserError("无法读取内置头像") }) { avatar = it }
                    avatarSheet = false
                },
                onUpload = {
                    avatarSheet = false
                    pick()
                }
            )
        }
        return
    }
    Screen(page) {
        when (page) {
            "设置" -> {
                Heading("外观")
                Label("主题模式",14,muted)
                Segments(listOf("系统","浅色","深色"),vm.theme) { vm.theme = it; vm.settings() }
                Heading("首页海报样式")
                Row(Modifier.selectableGroup(),horizontalArrangement = Arrangement.spacedBy(gridGap)) {
                    listOf("圆角","直角").forEachIndexed { i, name ->
                        val active = vm.rounded == (i == 0)
                        val bg by animateColorAsState(if (active) brandTint else soft,CinemaMotion.fastEffects(),label = "海报样式")
                        Row(Modifier.weight(1f).heightIn(min = 112.dp).selectable(active,role = Role.RadioButton) {
                            vm.rounded = i == 0
                            vm.settings()
                        }.clip(round).background(bg),horizontalArrangement = Arrangement.spacedBy(6.dp,Alignment.CenterHorizontally),
                            verticalAlignment = Alignment.CenterVertically) {
                            val preview = Modifier.size(56.dp,84.dp).clip(if (i == 0) cardShape else androidx.compose.ui.graphics.RectangleShape)
                            val poster = vm.library.films.firstOrNull { it.poster.isNotBlank() }?.poster
                            if (poster != null) Art(poster,preview)
                            else Box(preview.background(Brush.linearGradient(listOf(Color(0xFFFEA44C),Color(0xFFBA4900)))),
                                contentAlignment = Alignment.Center) {
                                Icon(UiIcon.Film,null,Modifier.size(28.dp),Color.White)
                            }
                            Label(name,13,if (active) accentText else ink,true)
                            if (active) Icon(UiIcon.Check,null,Modifier.size(15.dp),brandOrange)
                        }
                    }
                }
                Heading("数据管理")
                Option(UiIcon.FileSpreadsheet,"导出 Excel","影视与记录") { vm.sheet("导出 Excel") }
                Heading("应用")
                Option(UiIcon.Info,"关于片刻",BuildConfig.VERSION_NAME) { vm.show("关于片刻") }
                if (account != null) LogoutButton(vm)
            }
            "关于片刻" -> {
                val updates = (vm.app as PianKeApp).updates
                Logo(about = true)
                Label("安卓端 · ${BuildConfig.VERSION_NAME}",13,subtle,modifier = Modifier.align(Alignment.CenterHorizontally))
                Spacer(Modifier.height(16.dp))
                Option(UiIcon.RefreshCw,"检查更新",when {
                    updates.downloading -> "已下载 ${updates.progress}%"
                    updates.checking -> "正在检查…"
                    updates.ready -> "等待安装"
                    else -> updates.release?.version.orEmpty()
                }) { updates.manual() }
                Row(Modifier.fillMaxWidth().heightIn(min = 56.dp)
                    .toggleable(updates.wifi,role = Role.Switch,onValueChange = { updates.setWifiOnly(it) }),
                    verticalAlignment = Alignment.CenterVertically) {
                    Label("Wi-Fi 下自动下载",16,modifier = Modifier.weight(1f),lines = 2)
                    Switch(checked = updates.wifi,onCheckedChange = null)
                }
                Label("每 12 小时自动检查。开启自动下载后，仅在不限流量的 Wi-Fi 下下载，安装前仍会询问。",12,muted,lines = 4)
                Spacer(Modifier.height(12.dp))
                Label("影视资料由 TMDB 提供。本应用使用 TMDB API，未经 TMDB 认可或认证。",12,muted,lines = 4)
            }
            else -> Login(vm,page)
        }
    }
}
@Composable
private fun LogoutButton(vm: PianKe) {
    PressTextButton({ vm.sheet("退出登录") },Modifier.fillMaxWidth().heightIn(min = 48.dp),shape = small,
        colors = ButtonDefaults.textButtonColors(containerColor = soft)) {
        Label("退出登录",14,MaterialTheme.colorScheme.error,true)
    }
}

@Composable
private fun ColumnScope.Logo(about: Boolean = false) {
    Column(Modifier.align(Alignment.CenterHorizontally).padding(top = if (about) 70.dp else 28.dp,bottom = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        coil.compose.AsyncImage(R.drawable.pianke,"片刻",Modifier.size(if (about) 82.dp else 64.dp).clip(round))
        Label("PianKe",28,bold = true,modifier = Modifier.padding(top = 10.dp))
        Label(if (about) "记录每一次观影" else "片刻 · 记录每一次观影",14,muted)
    }
}

@Composable
private fun ColumnScope.Login(vm: PianKe, page: String) {
    var email by remember { mutableStateOf(vm.session?.email.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var current by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    val login = page == "登录"
    val signup = page == "注册"
    val change = page == "修改密码"
    var confirm by remember { mutableStateOf("") }
    if (!change) Logo()
    if (signup) Field("昵称",name) { name = it }
    if (change) Field("当前密码",current,secret = true) { current = it }
    else Field("邮箱",email) { email = it }
    if (!login) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Field("邮箱验证码",code,Modifier.weight(1f)) { code = it }
            PressTextButton({
                val path = if (signup) "send-register-code" else if (change) "send-password-code" else "send-password-reset-code"
                vm.task({ auth(path,if (change) emptyMap() else mapOf("email" to email.trim()),vm.session) }) { vm.message("请查看邮箱") }
            },enabled = !vm.busy && email.isNotBlank()) { Text("获取验证码") }
        }
    }
    Field(if (login || signup) "密码" else "新密码",password,secret = true) { password = it }
    if (!login && !signup) Field("确认新密码",confirm,secret = true) { confirm = it }
    if (login) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
            PressTextButton({ vm.show("注册") }) { Text("注册账号") }
            PressTextButton({ vm.show("重置密码") }) { Label("忘记密码？",14,muted) }
        }
    }
    Action(page,Modifier.fillMaxWidth().heightIn(min = 52.dp),
        enabled = !vm.busy && email.isNotBlank() && password.isNotBlank() && (login || code.isNotBlank())) {
        if (!login && !signup && password != confirm) vm.message("两次输入的新密码不一致")
        else if (login) vm.login(email,password)
        else {
            val path = if (signup) "register" else if (change) "change-password" else "reset-password"
            val data = mutableMapOf("password" to password,"code" to code.trim())
            if (change) data["currentPassword"] = current else data["email"] = email.trim()
            if (signup) data["displayName"] = name.trim()
            vm.task({ auth(path,data,vm.session) }) { vm.message("操作成功，请重新登录"); vm.back() }
        }
    }
    if (login) {
        Label("登录后打开云端片库。不会上传本机片库。",13,muted,lines = 3)
    }
}

@Composable
fun ExportSheet(vm: PianKe, close: () -> Unit) {
    val db = vm.library
    val file = "PianKe-${today()}.xlsx"
    val export = rememberLauncherForActivityResult(CreateDocument("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) { uri ->
        if (uri != null) vm.task({
            vm.app.contentResolver.openOutputStream(uri)?.use { excel(db,it) } ?: throw UserError("无法创建文件")
        }) { vm.message("已导出 Excel"); close() }
    }
    Label("包含 ${db.films.size} 部影视、${db.logs.count { !it.manual }} 条观影日记和 ${db.logs.count { it.manual }} 条追剧记录。海报与截图不会导出。",14,muted,lines = 5)
    Row(Modifier.fillMaxWidth().clip(round).background(soft).padding(16.dp),verticalAlignment = Alignment.CenterVertically) {
        Icon(UiIcon.FileSpreadsheet,null,Modifier.size(16.dp))
        Label("   $file",13)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Action("取消",Modifier.weight(1f),false) { close() }
        Action("导出",Modifier.weight(1f),enabled = !vm.busy) { export.launch(file) }
    }
}

fun excel(db: Library, stream: OutputStream) {
    val sheets = linkedMapOf(
        "影视" to listOf(listOf("片名","原名","形式","状态","进度","上映日期","导演","主演","类型","地区","评分","时长","标签","简介")) +
            db.films.map { listOf(it.title,it.original,it.type,it.status,it.progress,it.release,it.director,it.actors,it.genre,it.country,it.rating.toString(),it.runtime.toString(),it.tags,it.synopsis) })
    for (manual in listOf(false,true)) {
        sheets[if (manual) "观影记录" else "观影日记"] = listOf(listOf("日期","时间","片名","内容","评分")) +
            db.logs.filter { it.manual == manual }.map { listOf(it.day,it.time,db.film(it.movie)?.title.orEmpty(),it.text,it.stars.toString()) }
    }
    val ns = "http://schemas.openxmlformats.org"
    val rel = "$ns/officeDocument/2006/relationships"
    val ss = "$ns/spreadsheetml/2006/main"
    val mime = "application/vnd.openxmlformats-officedocument.spreadsheetml"
    ZipOutputStream(stream).use { zip ->
        fun write(path: String, value: String) { zip.putNextEntry(ZipEntry(path)); zip.write(value.toByteArray()); zip.closeEntry() }
        val start = """<Relationships xmlns="$ns/package/2006/relationships">"""
        val ids = 1..sheets.size
        write("[Content_Types].xml","""<Types xmlns="$ns/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="$mime.sheet.main+xml"/>""" +
            ids.joinToString("") { """<Override PartName="/xl/worksheets/sheet$it.xml" ContentType="$mime.worksheet+xml"/>""" } + "</Types>")
        write("_rels/.rels",start + """<Relationship Id="rId1" Type="$rel/officeDocument" Target="xl/workbook.xml"/></Relationships>""")
        write("xl/workbook.xml","""<workbook xmlns="$ss" xmlns:r="$rel"><sheets>""" +
            ids.joinToString("") { """<sheet name="${sheets.keys.elementAt(it-1)}" sheetId="$it" r:id="rId$it"/>""" } + "</sheets></workbook>")
        write("xl/_rels/workbook.xml.rels",start + ids.joinToString("") {
            """<Relationship Id="rId$it" Type="$rel/worksheet" Target="worksheets/sheet$it.xml"/>""" } + "</Relationships>")
        sheets.values.forEachIndexed { i,rows ->
            write("xl/worksheets/sheet${i+1}.xml","""<worksheet xmlns="$ss"><sheetData>""" + rows.joinToString("") { row ->
                "<row>" + row.joinToString("") {
                    val value = it.filter { c -> c.code >= 32 || c == '\n' }.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")
                    """<c t="inlineStr"><is><t>$value</t></is></c>"""
                } + "</row>"
            } + "</sheetData></worksheet>")
        }
    }
}
