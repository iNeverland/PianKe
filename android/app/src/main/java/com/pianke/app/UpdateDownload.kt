package com.pianke.app

import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

internal const val UPDATE_BASE = "https://updates.astara.space/android"
internal const val CHECK_INTERVAL = 12 * 60 * 60 * 1000L

internal data class Release(
    val code: Int, val version: String, val size: Long, val sha256: String,
    val notes: List<String>, val required: Boolean
) {
    val url get() = "$UPDATE_BASE/PianKe-$version.apk"

    fun shouldPrompt(installed: Int, skipped: Int, manual: Boolean) =
        code > installed && (manual || required || code != skipped)

    companion object {
        fun parse(raw: String): Release {
            val json = JSONObject(raw)
            val notes = json.getJSONArray("changelog")
            require(notes.length() <= 20)
            val release = Release(json.getInt("versionCode"),json.getString("versionName"),
                json.getLong("size"),json.getString("sha256").lowercase(),
                List(notes.length()) { notes.getString(it).take(200) },json.getBoolean("forceUpdate"))
            require(release.code > 0 && release.size in 1..(256L * 1024 * 1024))
            require(Regex("""v[0-9]+\.[0-9]+\.[0-9]+""").matches(release.version))
            require(Regex("[0-9a-f]{64}").matches(release.sha256))
            // The feed cannot point the installer at another host or an arbitrary file.
            require(json.getString("url") == release.url)
            return release
        }
    }
}

internal fun fetchRelease(): String {
    val request = Request.Builder().url("$UPDATE_BASE/latest.json?t=${System.currentTimeMillis()}")
        .header("Cache-Control","no-cache").build()
    val http = client.newBuilder().callTimeout(15,TimeUnit.SECONDS).build()
    return http.newCall(request).execute().use { response ->
        if (response.code != 200) throw IOException("HTTP ${response.code}")
        val source = response.body!!.source()
        if (source.request(65537)) throw IOException("Oversize update feed")
        source.readUtf8()
    }
}

internal fun Release.verify(file: File) {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().buffered().use { input ->
        val buffer = ByteArray(65536)
        while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            digest.update(buffer,0,n)
        }
    }
    val actual = digest.digest().joinToString("") { "%02x".format(it) }
    if (file.length() != size || sha256 != actual) throw UserError("安装包校验失败，请重新下载")
}

// Keep interrupted downloads by digest, even across process restarts. If the
// origin ignores Range and returns 200, truncate instead of appending twice.
internal fun Release.download(http: OkHttpClient, part: File, onCall: (okhttp3.Call) -> Unit = {},
                              progress: (Long) -> Unit) {
    val start = part.length().takeIf { it in 1 until size } ?: 0L
    if (part.length() == size) return
    val request = Request.Builder().url(url).header("Accept-Encoding","identity").apply {
        if (start > 0) header("Range","bytes=$start-")
    }.build()
    http.newCall(request).also(onCall).execute().use { response ->
        val offset = when (response.code) {
            200 -> 0L
            206 -> {
                if (response.header("Content-Range") != "bytes $start-${size-1}/$size") {
                    part.delete()
                    throw IOException("Wrong range")
                }
                start
            }
            416 -> { part.delete(); throw IOException("Range unavailable") }
            else -> throw IOException("HTTP ${response.code}")
        }
        val body = response.body!!
        if (body.contentLength() >= 0 && body.contentLength() != size - offset) throw IOException("Wrong size")
        var count = offset
        progress(count)
        val input = body.byteStream()
        java.io.FileOutputStream(part,offset > 0).buffered().use { output ->
            val buffer = ByteArray(65536)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                count += n
                if (count > size) throw IOException("Oversize download")
                output.write(buffer,0,n)
                progress(count)
            }
        }
        if (count != size) throw IOException("Incomplete download")
    }
}
