package com.pianke.app

import android.app.Application
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.widget.Toast
import androidx.compose.runtime.*
import androidx.core.content.FileProvider
import androidx.core.content.edit
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.*

class UpdateFiles : FileProvider()

class PianKeApp : Application(), coil.ImageLoaderFactory {
    internal val updates by lazy { AppUpdates(this) }
    @Volatile private var images: coil.ImageLoader? = null

    override fun newImageLoader() = coil.ImageLoader.Builder(this)
        .diskCache {
            coil.disk.DiskCache.Builder().directory(cacheDir.resolve("image_cache"))
                .maxSizePercent(.06).maximumMaxSizeBytes(2L shl 30).build()
        }.build().also { images = it }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            // The Coil 2 loaders share the default memory cache. Keep the offline disk cache intact.
            images?.memoryCache?.clear()
            Edition.trimImages()
        }
    }
}

private const val UPDATE_JOB = 1201

class UpdateJob : JobService() {
    private var job: Job? = null
    override fun onStartJob(params: JobParameters): Boolean {
        job = CoroutineScope(Dispatchers.Main).launch {
            try {
                (application as PianKeApp).updates.check(manual = false)
            } finally {
                if (job == coroutineContext.job) {
                    job = null
                    jobFinished(params,false)
                }
            }
        }
        return true
    }
    override fun onStopJob(params: JobParameters): Boolean {
        val previous = job
        job = null
        previous?.cancel()
        return true
    }
}

@Suppress("DEPRECATION")
private fun PackageInfo.signers() = if (Build.VERSION.SDK_INT >= 28)
    signingInfo?.apkContentsSigners?.toSet() else signatures?.toSet()

@Suppress("DEPRECATION")
private fun Release.verifyApk(app: Application, apk: File) {
    verify(apk)
    val pm = app.packageManager
    val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    val installed = pm.getPackageInfo(app.packageName,flags)
    val archive = pm.getPackageArchiveInfo(apk.path,flags)
    val trusted = installed.signers()
    if (archive == null || archive.packageName != app.packageName || archive.versionName != version ||
        PackageInfoCompat.getLongVersionCode(archive) != code.toLong() || code <= BuildConfig.VERSION_CODE ||
        trusted.isNullOrEmpty() || archive.signers() != trusted) {
        throw UserError("安装包版本或签名不匹配，已停止安装")
    }
}

// The activity and the scheduled job share one transfer. All UI state changes
// run on Main; network, hashing, and package parsing run on IO.
internal class AppUpdates(private val app: Application) {
    private val prefs by lazy { app.getSharedPreferences("app-updates",0) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val folder by lazy { File(app.cacheDir,"updates") }
    private val networks = app.getSystemService(ConnectivityManager::class.java)
    private val http = client.newBuilder().callTimeout(10,TimeUnit.MINUTES).build()
    private var transfer: Job? = null
    @Volatile private var activeCall: okhttp3.Call? = null
    private var automatic = false
    private var pendingManual = false
    private val installed = BuildConfig.VERSION_CODE
    var wifi by mutableStateOf(false)
        private set
    var release by mutableStateOf<Release?>(null)
        private set
    var visible by mutableStateOf(false)
        private set
    var checking by mutableStateOf(false)
        private set
    var downloading by mutableStateOf(false)
        private set
    var progress by mutableIntStateOf(0)
        private set
    var ready by mutableStateOf(false)
        private set
    var error by mutableStateOf("")
        private set

    private fun message(text: String) = Toast.makeText(app,text,Toast.LENGTH_SHORT).show()
    private fun skipped() = prefs.getInt("skipped",0)
    private fun Release.apk() = File(folder,"$sha256.apk")
    // Some package parsers require the APK suffix even before verification.
    private fun Release.part() = File(folder,"$sha256.part.apk")

    private val initialized = scope.launch {
        val (auto, cached) = withContext(Dispatchers.IO) {
            val auto = prefs.getBoolean("wifi", false)
            val cached = runCatching { Release.parse(prefs.getString("feed", "")!!) }.getOrNull()
            auto to cached?.takeIf { it.code > installed }
        }
        wifi = auto
        release = cached
        if (!BuildConfig.DEBUG) launch(Dispatchers.IO) {
            val scheduler = app.getSystemService(JobScheduler::class.java)
            if (scheduler.getPendingJob(UPDATE_JOB) == null) {
                scheduler.schedule(JobInfo.Builder(UPDATE_JOB,ComponentName(app,UpdateJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true).setPeriodic(CHECK_INTERVAL).build())
            }
        }
    }

    fun foreground() {
        if (!BuildConfig.DEBUG) scope.launch { check(manual = false) }
    }

    fun manual() {
        if (BuildConfig.DEBUG) return message("调试版不支持安装正式版更新")
        if (downloading) visible = true
        else scope.launch { check(manual = true) }
    }

    suspend fun check(manual: Boolean) {
        initialized.join()
        if (checking) { pendingManual = pendingManual || manual; return }
        if (downloading) return
        val age = System.currentTimeMillis() - prefs.getLong("checked",0)
        val due = manual || age !in 0 until CHECK_INTERVAL
        checking = true
        var failed = false
        try {
            if (due) {
                val (raw,latest) = withContext(Dispatchers.IO) {
                    val raw = fetchRelease()
                    raw to Release.parse(raw)
                }
                val next = latest.takeIf { it.code > installed }
                if (release != next) {
                    ready = false
                    progress = 0
                    error = ""
                    visible = false
                }
                release = next
                prefs.edit { putString("feed",raw); putLong("checked",System.currentTimeMillis()) }
                withContext(Dispatchers.IO) {
                    folder.listFiles()?.filter { it != next?.apk() && it != next?.part() }?.forEach { it.delete() }
                }
            }
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { failed = true }
        finally { checking = false }
        val user = manual || pendingManual
        pendingManual = false
        if (user && failed) message("检查更新失败，请检查网络后重试")
        val update = release
        if (update == null) {
            if (user && !failed) message("已是最新版本")
            return
        }
        if (!update.shouldPrompt(installed,skipped(),user)) return
        val later = prefs.getLong("later",0)
        if (!user && !update.required && prefs.getInt("deferred",0) == update.code &&
            System.currentTimeMillis() - later in 0 until CHECK_INTERVAL) return
        visible = true
        if (!ready && (update.apk().isFile || (wifi && wifiNetwork() != null && !failed))) {
            transfer = currentCoroutineContext().job
            download(update,auto = true)
        }
    }

    fun setWifiOnly(value: Boolean) {
        if (!initialized.isCompleted) {
            scope.launch { initialized.join(); setWifiOnly(value) }
            return
        }
        wifi = value
        prefs.edit { putBoolean("wifi",value) }
        if (!value && automatic) cancelTransfer()
        if (value) foreground()
    }

    private fun wifiNetwork() = networks.activeNetwork?.takeIf {
        val caps = networks.getNetworkCapabilities(it)
        caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    fun dismiss(skip: Boolean) {
        val update = release ?: return
        if (update.required) return
        if (skip) {
            prefs.edit { putInt("skipped",update.code) }
            cancelTransfer()
        } else {
            prefs.edit { putInt("deferred",update.code); putLong("later",System.currentTimeMillis()) }
        }
        visible = false
    }

    private fun cancelTransfer() {
        transfer?.cancel()
        activeCall?.cancel()
    }

    fun pause() {
        cancelTransfer()
        release?.let { prefs.edit { putInt("paused",it.code) } }
    }

    fun startDownload() {
        val update = release ?: return
        if (checking || downloading) return
        prefs.edit { remove("paused"); remove("skipped"); remove("deferred") }
        transfer = scope.launch { download(update,auto = false) }
    }

    private suspend fun download(update: Release, auto: Boolean) {
        val apk = update.apk()
        if (auto && !apk.exists() && prefs.getInt("paused",0) == update.code) return
        downloading = true
        automatic = auto
        error = ""
        try {
            withContext(Dispatchers.IO) {
                val context = currentCoroutineContext()
                val part = update.part()
                if (!apk.exists()) {
                    val connection = if (auto) {
                        val network = wifiNetwork() ?: throw CancellationException()
                        // Bind automatic downloads to Wi-Fi, even if the default network changes.
                        http.newBuilder().socketFactory(network.socketFactory)
                            .dns(object : okhttp3.Dns {
                                override fun lookup(hostname: String) = network.getAllByName(hostname).toList()
                            }).build()
                    } else http
                    folder.mkdirs()
                    var last = -1
                    update.download(connection,part,onCall = { activeCall = it; context.ensureActive() }) { bytes ->
                        context.ensureActive()
                        val percent = (bytes * 100 / update.size).toInt()
                        if (percent != last) {
                            last = percent
                            if (auto && wifiNetwork() == null) throw CancellationException()
                            scope.launch { progress = percent }
                        }
                    }
                }
                context.ensureActive()
                val candidate = if (apk.exists()) apk else part
                try { update.verifyApk(app,candidate) }
                catch (e: Exception) { candidate.delete(); throw e }
                if (candidate != apk && !part.renameTo(apk)) throw UserError("无法保存更新，请检查存储空间")
            }
            ready = true
            progress = 100
        } catch (e: CancellationException) {
            error = "下载已暂停，可继续下载"
            throw e
        } catch (e: Exception) {
            error = if (e is UserError) e.message!! else "下载中断，请检查网络或存储空间后重试"
        } finally {
            activeCall = null
            downloading = false
            automatic = false
            transfer = null
        }
    }

    fun installIntent(): Intent? {
        val apk = release?.apk() ?: return null
        if (!ready || !apk.isFile) {
            ready = false
            error = "安装包已清理，请重新下载"
            return null
        }
        val uri = FileProvider.getUriForFile(app,app.packageName+".updates",apk)
        return Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
}
