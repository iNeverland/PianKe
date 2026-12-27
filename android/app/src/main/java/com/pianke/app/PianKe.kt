package com.pianke.app

import android.app.Application
import android.net.Uri
import android.util.AtomicFile
import android.widget.Toast
import androidx.core.content.edit
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.gson.Gson
import kotlinx.coroutines.*
import java.io.File

data class Page(val name: String, val id: String = "", val filter: List<String> = emptyList())
// A cloud refresh may remove a film while a detail child (including the player)
// is open. Keep the longest valid prefix so back never leads to an empty page.
internal fun List<Page>.validFor(library: Library): List<Page> {
    val invalid = indexOfFirst { page ->
        when (page.name) {
            "详情", "演职员", "全部剧照" -> library.film(page.id) == null
            "添加剧照", "编辑" -> page.id.isNotEmpty() && library.film(page.id) == null
            "照片" -> library.photos.none { it.id == page.id }
            else -> false
        }
    }
    return if (invalid < 0) this else take(invalid)
}

data class Panel(val name: String, val id: String = "", val item: String = "")
data class DebugAccount(val name: String, val email: String)

class PianKe(val app: Application) : AndroidViewModel(app) {
    private val prefs by lazy { app.getSharedPreferences("settings", 0) }
    private val gson = Gson()
    private val disk = Dispatchers.IO
    var mode by mutableStateOf("local")
        private set
    var theme by mutableIntStateOf(0)
    var rounded by mutableStateOf(true)
    var homeSort by mutableIntStateOf(0)
        private set
    var nickname by mutableStateOf("片刻影迷")
    var avatar by mutableStateOf("avatar")
    private var pendingAvatarEmail = ""
    private var pendingAvatarSource = ""
    var session by mutableStateOf<Cloud?>(null)
        private set
    var debugUser by mutableStateOf<DebugAccount?>(null)
        private set
    val signedIn get() = session != null || debugUser != null
    val email get() = session?.email ?: debugUser?.email.orEmpty()
    private var runningTask by mutableStateOf(false)
    private var applyingSync by mutableStateOf(false)
    val busy get() = runningTask || applyingSync
    val showTaskProgress get() = ready && runningTask && (current.name != "main" || tab != 0 || panel != null)
    val searchHistory = androidx.compose.runtime.mutableStateListOf<String>()
    // Sampled hero colors belong to the view model so switching tabs does not
    // recreate the home tint and flash through the neutral fallback.
    val heroTints = mutableStateMapOf<String, Color>()
    val heroTintRequests = mutableSetOf<String>()
    // Cache poster and fallback artwork independently.
    val detailTints = mutableStateMapOf<String, Color>()
    private val detailTintRequests = mutableSetOf<String>()
    fun sampleDetailTint(key: String, bitmap: android.graphics.Bitmap) {
        if (key in detailTints || !detailTintRequests.add(key)) return
        viewModelScope.launch {
            try {
                val tone = withContext(Dispatchers.Default) {
                    runCatching { posterTint(bitmap) }.getOrNull()
                } ?: return@launch
                if (detailTints.size >= 128) detailTints.remove(detailTints.keys.first())
                detailTints[key] = tone
            } finally {
                detailTintRequests.remove(key)
            }
        }
    }
    internal lateinit var details: DetailPreloader
        private set
    internal fun loadGallery(film: Film) = details.load(film)
    var watchTab by mutableIntStateOf(0)
    var tab by mutableIntStateOf(0)
    var draft = Film()
    var stack by mutableStateOf(emptyList<Page>())
    var panel by mutableStateOf<Panel?>(null)
    var dateOpen by mutableStateOf(false)
    var library by mutableStateOf(Library())
        private set
    var ready by mutableStateOf(false)
    var startupError by mutableStateOf(false)
    val current get() = stack.lastOrNull() ?: Page("main")
    val sample get() = Edition.hasExamples && mode == "sample"
    val name get() = session?.name ?: debugUser?.name ?: if (Edition.hasExamples && sample) "示例片库" else nickname
    private val confirmed = kotlinx.coroutines.flow.MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val confirmations: kotlinx.coroutines.flow.SharedFlow<Unit> = confirmed
    private val images by lazy { ImageFiles(app.filesDir) }
    val api by lazy { Catalog(app, images) }
    val cloudImages by lazy { cloudImageLoader(app) }
    private val vault by lazy { SessionStore(app) }
    private var backgroundAt = 0L
    private var refreshJob: Job? = null

    init { startup() }

    fun startup() {
        startupError = false
        task({
            val settings = prefs.all
            api.catalogBase // Also wait for the device preferences on the IO dispatcher.
            val account = vault.read()
            val local = if (Edition.hasExamples && settings["mode"] == "sample") "sample" else "local"
            val key = account?.let { "cloud-" + it.id } ?: local
            val data = if (account == null && !Edition.hasExamples) Library() else read(key)
            Triple(settings, account, key to data)
        }) { (settings,account,cache) ->
            val (key, cached) = cache
            theme = settings["theme"] as? Int ?: 0
            rounded = settings["rounded"] as? Boolean ?: true
            homeSort = (settings["homeSort"] as? Int ?: 0).coerceIn(0, 4)
            nickname = settings["name"] as? String ?: "片刻影迷"
            avatar = settings["avatar"] as? String ?: "avatar"
            pendingAvatarEmail = settings["pendingAvatarEmail"] as? String ?: ""
            pendingAvatarSource = settings["pendingAvatarSource"] as? String ?: ""
            if (Edition.mockAuth) {
                val email = settings["debugEmail"] as? String
                if (!email.isNullOrBlank()) debugUser = DebugAccount(
                    (settings["debugName"] as? String).orEmpty().ifBlank { "调试用户" }, email)
            }
            session = account
            api.account = account
            mode = key
            open(cached)
            val profile = avatar
            val pending = pendingAvatarSource
            viewModelScope.launch(disk) { runCatching { images.recover(profile, pending) } }
            if (account != null) refresh(silent = true)
        }
    }
    fun onBackground() { backgroundAt = android.os.SystemClock.elapsedRealtime() }
    fun onForeground() {
        if (backgroundAt > 0 && android.os.SystemClock.elapsedRealtime() - backgroundAt >= 15000 &&
            ready && !busy && panel == null && current.name !in listOf("添加","编辑")) refresh(silent = true)
        backgroundAt = 0
    }
    fun settings() {
        prefs.edit {
            putInt("theme", theme)
            putBoolean("rounded", rounded)
            putString("name", nickname)
            putString("avatar", avatar)
        }
    }
    fun chooseHomeSort(value: Int) {
        if (value !in 0..4) return
        homeSort = value
        prefs.edit { putInt("homeSort", value) }
    }
    fun show(name: String, id: String = "", list: List<String> = emptyList()) {
        panel = null
        val destination = Page(name, id, list)
        if (current != destination) stack += destination
    }
    fun sheet(name: String, id: String = "", item: String = "") { panel = Panel(name, id, item) }
    fun back() {
        if (panel != null) panel = null
        else if (stack.isNotEmpty()) stack = stack.dropLast(1)
        else tab = 0
        collectDrafts()
    }

    private fun collectDrafts() {
        if (!ready || busy || !signedIn || stack.any { it.name in listOf("编辑", "个人中心", "添加剧照", "登录") }) return
        val snapshot = images.snapshot()
        if (snapshot.isEmpty()) return
        val db = library
        val profile = avatar
        val pending = pendingAvatarSource
        viewModelScope.launch(disk) { images.collect(snapshot, db, profile, pending) }
    }
    fun message(text: String) { Toast.makeText(app, text, Toast.LENGTH_SHORT).show() }
    fun <T> task(work: suspend () -> T, failed: (Exception) -> Unit = {}, done: (T) -> Unit = {}) {
        if (busy) return
        runningTask = true
        viewModelScope.launch {
            try {
                val result = withContext(disk) { work() }
                runningTask = false
                done(result)
            } catch (e: Exception) {
                runningTask = false
                if (e is CancellationException) throw e
                if (!ready) startupError = true
                message(if (e is UserError) e.message!! else "操作失败，请检查网络或存储空间后重试")
                failed(e)
            } finally { collectDrafts() }
        }
    }
    private fun file(key: String) = AtomicFile(File(app.filesDir, "$key.json"))
    private fun write(key: String, value: Library) {
        val target = file(key)
        val stream = target.startWrite()
        try {
            stream.write(gson.toJson(value).toByteArray())
            target.finishWrite(stream)
        } catch (e: Exception) { target.failWrite(stream); throw e }
    }
    private fun read(key: String): Library {
        val file = file(key)
        return try {
            file.openRead().bufferedReader().use { gson.fromJson(it, Library::class.java) }?.uniqueRows()
                ?: throw UserError("无法读取片库，原文件已保留")
        } catch (_: java.io.FileNotFoundException) {
            // Debug builds include a ready-to-browse sample library for both the isolated
            // "sample" mode and a first-run debug account. Once written, later edits persist
            // normally and real user libraries are never overwritten.
            if (Edition.hasExamples && (key == "sample" || key == "local")) {
                Edition.exampleLibrary(app,gson).also { write(key, it) }
            } else Library()
        }
    }
    fun changePassword(fields: Map<String, String>) {
        val account = session ?: return
        if (busy) return
        refreshJob?.cancel()
        task({
            auth("change-password", fields, account)
            vault.clear()
        }) {
            signOut("local", Library())
            message("密码已修改，请重新登录")
        }
    }

    fun switch(key: String) {
        if (!Edition.hasExamples && key != "local") return
        if (busy) return
        startupError = false
        refreshJob?.cancel()
        task({
            vault.clear()
            if (Edition.hasExamples) read(key) else Library()
        }) { signOut(key, it) }
    }

    private fun signOut(key: String, data: Library) {
        session = null
        api.account = null
        debugUser = null
        mode = key
        prefs.edit {
            putString("mode", key)
            remove("debugName")
            remove("debugEmail")
        }
        open(data)
    }

    private fun open(data: Library) {
        draft = Film()
        library = data
        if (::details.isInitialized) details.close()
        details = DetailPreloader(this, viewModelScope)
        details.warm(data)
        panel = null
        stack = emptyList()
        searchHistory.clear()
        watchTab = 0
        tab = 0
        ready = true
    }
    /** The chosen registration avatar is applied after the first successful sign-in as that account. */
    fun rememberPendingAvatar(email: String, source: String) {
        pendingAvatarEmail = email.trim().lowercase()
        pendingAvatarSource = source
        prefs.edit {
            putString("pendingAvatarEmail", pendingAvatarEmail)
            putString("pendingAvatarSource", pendingAvatarSource)
        }
    }
    fun renameDebugUser(name: String) {
        if (!Edition.mockAuth) return
        val user = debugUser ?: return
        debugUser = user.copy(name = name)
        prefs.edit { putString("debugName", name) }
    }
    private fun clearPendingAvatar() {
        pendingAvatarEmail = ""
        pendingAvatarSource = ""
        prefs.edit {
            remove("pendingAvatarEmail")
            remove("pendingAvatarSource")
        }
    }
    private fun pendingAvatarPath(source: String): String? {
        if (source.startsWith("/")) return source.takeIf { File(it).isFile }
        val resource = authAvatarResource(source) ?: return null
        return runCatching {
            val file = File(app.filesDir, "registration-avatar.png")
            app.resources.openRawResource(resource).use { input -> file.outputStream().use { input.copyTo(it) } }
            file.absolutePath
        }.getOrNull()
    }
    /** Materialize one of the built-in avatars as a file so local and cloud profiles can both use it. */
    fun builtInAvatarPath(key: String): String? {
        val resource = authAvatarResource(key) ?: return null
        return runCatching {
            val file = File(app.filesDir, "avatar-$key.png")
            if (!file.isFile || file.length() == 0L) {
                app.resources.openRawResource(resource).use { input -> file.outputStream().use { input.copyTo(it) } }
            }
            file.absolutePath
        }.getOrNull()
    }
    fun updateProfile(displayName: String, avatar: String) {
        val account = session ?: return
        val origin = current
        task({
            // Publish a fresh account so the retained profile tab observes the new name and avatar.
            val updated = Cloud.restore(account.serialize())
            updated.profile(displayName, avatar)
            vault.save(updated)
            updated
        }) { updated ->
            if (session === account) {
                if (avatar.startsWith("/") && pendingAvatarEmail == updated.email.lowercase()) clearPendingAvatar()
                session = updated
                api.account = updated
                if (current === origin) back()
            }
        }
    }
    fun login(email: String, password: String, failed: (Exception) -> Unit = {}) {
        if (Edition.mockAuth) {
            if (busy) return
            val account = email.trim().ifBlank { "调试账号" }
            val displayName = account.substringBefore("@").ifBlank { "调试账号" }
            val accountEmail = if (account.contains("@")) account else "$account@debug.local"
            task({ read("local").also { vault.clear() } }, failed = failed) { data ->
                debugUser = DebugAccount(displayName, accountEmail)
                prefs.edit {
                    putString("debugName", displayName)
                    putString("debugEmail", accountEmail)
                }
                session = null
                api.account = null
                mode = "local"
                open(data)
            }
            return
        }
        task({
            val account = Cloud.login(email, password)
            val uploaded = if (pendingAvatarEmail.isNotEmpty() && pendingAvatarEmail == email.trim().lowercase()) {
                pendingAvatarPath(pendingAvatarSource)?.let { path ->
                    runCatching { account.profile(account.name, path) }.isSuccess
                } ?: false
            } else null
            val data = account.load()
            write("cloud-" + account.id,data)
            vault.save(account)
            Triple(account, data, uploaded)
        }, failed = failed, done = { (account, data, uploaded) ->
            session = account
            api.account = account
            mode = "cloud-" + account.id
            if (uploaded == true) clearPendingAvatar()
            if (uploaded == false) message("头像未上传，下次登录将重试，也可在个人中心重新选择")
            open(data)
        })
    }
    fun refresh(silent: Boolean = false): Job? {
        val cloud = session ?: return null
        // A pull during startup can wait for that same sync without fetching twice.
        refreshJob?.takeIf { it.isActive }?.let { return it }
        if (busy) return null
        val base = library
        refreshJob = viewModelScope.launch {
            try {
                val renewed = withContext(disk) { cloud.renew() }
                val latest = withContext(disk) { renewed.load() }
                if (session !== cloud || busy || library !== base || current.name == "编辑" || panel != null) {
                    return@launch
                }
                applyingSync = true
                try {
                    withContext(disk) { vault.save(renewed); write(mode,latest) }
                    session = renewed
                    api.account = renewed
                    library = latest
                    details.warm(latest, retryMissing = !silent, onlyIfIdle = silent && latest == base)
                    stack = stack.validFor(latest)
                    if (!silent) message("已刷新云端片库")
                } finally { applyingSync = false }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                if (session !== cloud) return@launch
                if (e is ApiError && e.status in listOf(401,403)) {
                    message("登录已过期，请重新登录")
                    switch("local")
                } else {
                    if (!silent || library.films.isEmpty()) message("云端暂不可用，已保留本机缓存")
                }
            }
        }
        return refreshJob
    }
    fun commit(data: Library, finish: String? = null, feedback: Boolean = false, done: () -> Unit = { panel = null }) {
        val previous = library
        val origin = stack
        val originPanel = panel
        val cloud = session
        val key = mode
        if (busy) return
        refreshJob?.cancel()
        task({
            val next = cloud?.applyChanges(previous, data, finish)
                ?: data.withLocalUpdates(previous, java.time.LocalDateTime.now().toString().replace('T', ' '))
            write(key, next)
            next
        }) {
            library = it
            if (it.films != previous.films || it.photos != previous.photos) details.warm(it)
            if (feedback && previous != it) confirmed.tryEmit(Unit)
            // An asynchronous save must not pop a different screen or close a newly opened dialog.
            if (stack === origin && panel === originPanel) done()
            else stack = stack.validFor(it)
        }
    }
    fun step(f: Film) {
        when {
            f.type == "综艺" && f.segments.isNotEmpty() -> sheet("进度", f.id)
            f.total <= 1 || f.ep + 1 >= f.total -> sheet("完成观看", f.id)
            else -> commit(library.save(f.copy(ep = f.ep + 1, status = "在看")), feedback = true)
        }
    }
    fun image(uri: Uri, limit: Int, done: (String) -> Unit) {
        task({
            val input = app.contentResolver.openInputStream(uri) ?: throw UserError("无法读取图片")
            input.use { images.copyFrom(it, limit) }
        }, done = done)
    }
}

open class UserError(message: String) : Exception(message)
