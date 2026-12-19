package com.pianke.app

import android.app.Application
import android.net.Uri
import android.util.AtomicFile
import android.widget.Toast
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.gson.Gson
import kotlinx.coroutines.*
import java.io.File

data class Page(val name: String, val id: String = "", val filter: List<String> = emptyList())
data class Panel(val name: String, val id: String = "", val item: String = "")

class PianKe(val app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("settings", 0)
    private val gson = Gson()
    private val disk = Dispatchers.IO
    var mode by mutableStateOf(if (Edition.hasExamples) prefs.getString("mode", "local") ?: "local" else "local")
        private set
    var theme by mutableIntStateOf(prefs.getInt("theme", 0))
    var rounded by mutableStateOf(prefs.getBoolean("rounded", true))
    var nickname by mutableStateOf(prefs.getString("name", "片刻影迷")!!)
    var avatar by mutableStateOf(prefs.getString("avatar", "avatar")!!)
    var session by mutableStateOf<Cloud?>(null)
    var busy by mutableStateOf(false)
    val searchHistory = androidx.compose.runtime.mutableStateListOf<String>()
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
    val name get() = session?.name ?: if (Edition.hasExamples && sample) "示例片库" else nickname
    private val confirmed = kotlinx.coroutines.flow.MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val confirmations: kotlinx.coroutines.flow.SharedFlow<Unit> = confirmed
    val api = Catalog(app)
    private val vault = SessionStore(app)
    var syncNote by mutableStateOf("")
        private set
    var refreshing by mutableStateOf(false)
        private set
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
        prefs.edit().putInt("theme", theme).putBoolean("rounded", rounded)
            .putString("name", nickname).putString("avatar", avatar).apply()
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
    fun <T> task(work: () -> T, done: (T) -> Unit = {}) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            try {
                val result = withContext(disk) { work() }
                busy = false
                done(result)
            } catch (e: Exception) {
                busy = false
                if (e is CancellationException) throw e
                if (!ready) startupError = true
                message(if (e is UserError) e.message!! else "操作失败，请检查网络或存储空间后重试")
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
            if (Edition.hasExamples && key == "sample") Edition.exampleLibrary(app,gson).also { write(key, it) } else Library()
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
            syncNote = ""
            mode = key
            prefs.edit().putString("mode", key).apply()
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
    fun login(email: String, password: String) {
        task({
            val account = Cloud.login(email, password)
            val data = account.load()
            write("cloud-" + account.id,data)
            vault.save(account)
            account to data
        }) { (account, data) ->
            session = account
            api.account = account
            syncNote = "已同步 · " + timeNow().take(5)
            mode = "cloud-" + account.id
            open(data)
        }
    }
    fun refresh(silent: Boolean = false) {
        val cloud = session ?: return
        if (busy || refreshJob?.isActive == true) return
        val base = library
        syncNote = "正在同步…"
        refreshing = true
        refreshJob = viewModelScope.launch {
            try {
                val renewed = withContext(disk) { cloud.renew() }
                val latest = withContext(disk) { renewed.load() }
                if (session !== cloud || busy || library !== base || current.name == "编辑" || panel != null) {
                    syncNote = "待刷新"
                    return@launch
                }
                busy = true
                try {
                    withContext(disk) { vault.save(renewed); write(mode,latest) }
                    session = renewed
                    api.account = renewed
                    library = latest
                    if (current.name == "详情" && latest.film(current.id) == null) back()
                    if (current.name == "照片" && latest.photos.none { it.id == current.id }) back()
                    syncNote = "已同步 · " + timeNow().take(5)
                    if (!silent) message("已刷新云端片库")
                } finally { busy = false }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                if (session !== cloud) return@launch
                if (e is ApiError && e.status in listOf(401,403)) {
                    message("登录已过期，请重新登录")
                    switch("local")
                } else {
                    syncNote = "同步失败 · 点击重试"
                    if (!silent || library.films.isEmpty()) message("云端暂不可用，已保留本机缓存")
                }
            } finally {
                refreshing = false
            }
        }
    }
    fun commit(data: Library, finish: String? = null, feedback: Boolean = false, done: () -> Unit = { panel = null }) {
        val previous = library
        val cloud = session
        val key = mode
        if (busy) return
        refreshJob?.cancel()
        if (cloud != null) syncNote = "未确认保存 · 点击刷新"
        task({
            val next = cloud?.applyChanges(previous, data, finish) ?: data
            write(key, next)
            next
        }) {
            library = it
            if (cloud != null) syncNote = "已保存 · " + timeNow().take(5)
            if (feedback && previous != it) confirmed.tryEmit(Unit)
            done()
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
        }, done)
    }
}

open class UserError(message: String) : Exception(message)
