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
    private val prefs = app.getSharedPreferences("settings", 0)
    private val gson = Gson()
    private val disk = Dispatchers.IO
    var mode by mutableStateOf(if (Edition.hasExamples) prefs.getString("mode", "local") ?: "local" else "local")
        private set
    var theme by mutableIntStateOf(prefs.getInt("theme", 0))
    var rounded by mutableStateOf(prefs.getBoolean("rounded", true))
    var homeSort by mutableIntStateOf(prefs.getInt("homeSort", 0))
        private set
    var nickname by mutableStateOf(prefs.getString("name", "片刻影迷")!!)
    var avatar by mutableStateOf(prefs.getString("avatar", "avatar")!!)
    private var pendingAvatarEmail by mutableStateOf(prefs.getString("pendingAvatarEmail", "")!!)
    private var pendingAvatarSource by mutableStateOf(prefs.getString("pendingAvatarSource", "")!!)
    var session by mutableStateOf<Cloud?>(null)
    var debugUser by mutableStateOf<DebugAccount?>(
        if (Edition.mockAuth) prefs.getString("debugEmail", "").orEmpty().takeIf { it.isNotBlank() }?.let { email ->
            DebugAccount(prefs.getString("debugName", "调试用户").orEmpty().ifBlank { "调试用户" }, email)
        } else null
    )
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
    // Detail-page poster themes use the same sampled color language as the home hero.
    val detailTints = mutableStateMapOf<String, Color>()
    private val detailTintRequests = mutableSetOf<String>()
    fun sampleDetailTint(key: String, bitmap: android.graphics.Bitmap) {
        if (key in detailTints || !detailTintRequests.add(key)) return
        viewModelScope.launch {
            try {
                val tone = withContext(Dispatchers.Default) {
                    runCatching { backdropTint(bitmap) }.getOrNull()
                } ?: return@launch
                if (detailTints.size >= 64) detailTints.remove(detailTints.keys.first())
                detailTints[key] = tone
            } finally {
                detailTintRequests.remove(key)
            }
        }
    }
    internal val galleries = mutableStateMapOf<String, Gallery>()
    private val loadingGalleries = mutableSetOf<String>()
    internal fun loadGallery(film: Film) {
        val route = film.mediaRoute ?: return
        if (!api.paired || route in galleries || !loadingGalleries.add(route)) return
        viewModelScope.launch {
            try {
                val data = withContext(Dispatchers.IO) { api.gallery(film) }
                if (galleries.size >= 100) galleries.remove(galleries.keys.first())
                galleries[route] = data
            } catch (e: Exception) {
                if (e is CancellationException) throw e
                // Keep synced metadata visible and retry on the next visit.
            } finally {
                loadingGalleries.remove(route)
            }
        }
    }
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
    val api = Catalog(app)
    val cloudImages by lazy { cloudImageLoader(app) }
    private val vault = SessionStore(app)
    private var backgroundAt = 0L
    private var refreshJob: Job? = null

    init {
        task({
            val account = vault.read()
            val key = account?.let { "cloud-" + it.id } ?: mode
            Triple(account,key,read(key))
        }) { (account,key,cached) ->
            session = account
            api.account = account
            mode = key
            open(cached)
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
            }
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
            file.openRead().bufferedReader().use { gson.fromJson(it, Library::class.java) }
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
    fun switch(key: String) {
        if (!Edition.hasExamples && key != "local") return
        if (busy) return
        startupError = false
        refreshJob?.cancel()
        task({ read(key).also { vault.clear() } }) {
            session = null
            api.account = null
            debugUser = null
            mode = key
            prefs.edit {
                putString("mode", key)
                remove("debugName")
                remove("debugEmail")
            }
            open(it)
        }
    }
    private fun open(data: Library) {
        draft = Film()
        library = data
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
            if (pendingAvatarEmail.isNotEmpty() && pendingAvatarEmail == email.trim().lowercase()) {
                pendingAvatarPath(pendingAvatarSource)?.let { path -> runCatching { account.profile(account.name, path) } }
            }
            val data = account.load()
            write("cloud-" + account.id,data)
            vault.save(account)
            account to data
        }, failed = failed, done = { (account, data) ->
            session = account
            api.account = account
            mode = "cloud-" + account.id
            if (pendingAvatarEmail.isNotEmpty() && pendingAvatarEmail == email.trim().lowercase()) clearPendingAvatar()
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
    fun image(uri: Uri, done: (String) -> Unit) {
        task({
            val dest = File(app.filesDir, newId() + ".img")
            val input = app.contentResolver.openInputStream(uri) ?: throw UserError("无法读取图片")
            input.use { src -> dest.outputStream().use { src.copyTo(it) } }
            dest.absolutePath
        }, done = done)
    }
}

open class UserError(message: String) : Exception(message)
