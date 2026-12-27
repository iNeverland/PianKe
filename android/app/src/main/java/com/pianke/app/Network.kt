package com.pianke.app

import android.app.Application
import android.graphics.BitmapFactory
import coil.imageLoader
import coil.request.ImageRequest
import androidx.core.content.edit
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

internal const val PB = "https://pb.astara.space/api"
private const val TMDB = "https://tmdb.astara.space/api"
internal val client = OkHttpClient.Builder().callTimeout(40,TimeUnit.SECONDS).readTimeout(35,TimeUnit.SECONDS)
    .followRedirects(false).build()
class ApiError(val status: Int, text: String) : UserError(text)
private fun json(vararg fields: Pair<String,Any>) = JSONObject(mapOf(*fields))
private fun JSONArray.rows() = List(length()) { getJSONObject(it) }
private fun JSONObject.str(key: String) = if (isNull(key)) "" else optString(key)
private fun JSONObject.names(key: String) = optJSONArray(key)?.let { a ->
    List(a.length()) { a.optString(it) }.joinToString(" / ")
}.orEmpty()
private fun String.parts() = JSONArray(split("、",",","，","/").map { it.trim() }.filter { it.isNotBlank() })
private fun request(url: String, token: String = "", data: JSONObject? = null,
                    method: String = if (data == null) "GET" else "POST", upload: Pair<String,String>? = null,
                    headers: Map<String,String> = emptyMap(), files: List<Pair<String,String>> = listOfNotNull(upload)): JSONObject {
    val request = Request.Builder().url(url)
    if (token.isNotBlank()) request.header("Authorization",token)
    headers.forEach { (k,v) -> request.header(k,v) }
    val body = if (files.isEmpty()) data?.toString()?.toRequestBody("application/json".toMediaType()) else {
        val parts = MultipartBody.Builder().setType(MultipartBody.FORM)
        data?.keys()?.forEach { key -> parts.addFormDataPart(key,data.get(key).toString()) }
        for ((field,path) in files) {
            val file = File(path)
            val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.path,options)
            val mime = options.outMimeType ?: throw UserError("无法读取图片，请重新选择")
            if (mime !in setOf("image/jpeg","image/png","image/webp")) throw UserError("云端仅支持 JPG、PNG 或 WebP")
            parts.addFormDataPart(field,field+"."+mime.substringAfter("/"),file.asRequestBody(mime.toMediaType()))
        }
        parts.build()
    }
    client.newCall(request.method(method,body).build()).execute().use { response ->
        val raw = response.body?.string().orEmpty()
        if (!response.isSuccessful) throw ApiError(response.code,when (response.code) {
            401 -> "授权已失效，请重新登录或连接片源服务"
            403 -> "请验证邮箱并确认访问权限"
            413 -> "图片过大，请压缩后重试"
            429 -> "操作频繁，请稍后再试"
            else -> runCatching { JSONObject(raw).let { it.str("message").ifBlank { it.getString("error") } }.take(90) }
                .getOrDefault("服务请求失败（${response.code}）")
        })
        return if (raw.isBlank()) JSONObject() else JSONObject(raw)
    }
}

data class Hit(val id: Int,val title: String,val original: String,val type: String,val year: String,
               val poster: String, val rating: Double) {
    val format get() = if (type == "剧集") "tv" else "movie"
}
internal val catalogPath = Regex("/[a-zA-Z0-9_-]+[.](jpg|png|webp)", RegexOption.IGNORE_CASE)

private fun JSONObject.catalogCredits(): List<CastCredit> {
    val people = optJSONArray("credits") ?: return emptyList()
    return (0 until minOf(24, people.length())).mapNotNull { i ->
        val person = people.optJSONObject(i) ?: return@mapNotNull null
        val name = person.str("name").trim().ifBlank { return@mapNotNull null }
        val path = person.str("profile")
        CastCredit(name, person.str("role"), if (catalogPath.matches(path)) "profile:$path" else "")
    }
}

internal fun JSONObject.gallery(): Gallery {
    val images = optJSONArray("stills") ?: JSONArray()
    val stills = (0 until images.length()).asSequence().map { images.optString(it) }
        .filter(catalogPath::matches).distinct().take(10).map { "still:$it" }.toList()
    return Gallery(catalogCredits(), stills)
}

class Catalog internal constructor(private val app: Application, private val images: ImageFiles) {
    // Authorize only cache misses on the network thread. Never store short-lived tickets in URLs.
    val posters by lazy {
        val http = client.newBuilder().addInterceptor { chain ->
            val request = chain.request()
            if (!request.url.toString().startsWith("$catalogBase/poster?")) throw java.io.IOException("Invalid catalog image")
            val builder = request.newBuilder()
            try {
                headers().forEach { (k, v) -> builder.header(k, v) }
            } catch (e: Exception) {
                throw java.io.IOException("Cannot authorize catalog image", e)
            }
            chain.proceed(builder.build())
        }.build()
        app.imageLoader.newBuilder().okHttpClient(http).respectCacheHeaders(false).build()
    }
    private val prefs = app.getSharedPreferences("device",0)
    // Optional test override (for example an emulator talking to a local proxy).
    internal val catalogBase get() = prefs.getString("apiBase", "")?.trimEnd('/').takeUnless { it.isNullOrBlank() } ?: TMDB
    @Volatile var account: Cloud? = null
    val paired get() = account != null || prefs.contains("deviceToken")
    private fun headers() = account?.catalogHeaders() ?: listOf("deviceId","deviceToken").associate { key ->
        (if (key == "deviceId") "X-Device-Id" else "X-Device-Token") to prefs.getString(key,"").orEmpty()
    }
    fun register(code: String) {
        val response = request("$catalogBase/device/register",data = json("label" to "PianKe Android"),headers = mapOf("X-App-Token" to code))
        prefs.edit {
            putString("deviceId", response.getString("deviceId"))
            putString("deviceToken", response.getString("deviceToken"))
        }
    }
    fun search(q: String): List<Hit> {
        val response = try {
            request("$catalogBase/search?q=${android.net.Uri.encode(q)}",headers = headers())
        } catch (e: ApiError) {
            if (account == null && e.status == 401) prefs.edit { clear() }
            throw e
        }
        return response.getJSONArray("results").rows().map {
            Hit(it.getInt("id"),it.str("title"),it.str("titleOriginal"),it.str("mediaType"),
                it.str("releaseDate").take(4),it.str("posterPath"),it.optDouble("rating",0.0))
        }.distinctBy { it.format to it.id }
    }
    fun thumbnail(path: String) = catalogImage(path, "w154")

    private fun catalogImage(path: String, width: String): ImageRequest? {
        if (!catalogPath.matches(path)) return null
        val url = "$catalogBase/poster?path=$path&width=$width"
        return ImageRequest.Builder(app).data(url).diskCacheKey(url).memoryCacheKey(url)
            .apply {
                if (width == "w185") size(185, 278)
                if (width == "original") {
                    viewerSize()
                    placeholderMemoryCacheKey("$catalogBase/poster?path=$path&width=w780")
                }
            }.build()
    }
    fun artwork(source: String, original: Boolean = false): ImageRequest? {
        val width = when (source.substringBefore(':')) {
            "profile" -> "w185"
            "still" -> if (original) "original" else "w780"
            else -> return null
        }
        return catalogImage(source.substringAfter(':'), width)
    }
    private fun image(path: String, width: String): String {
        if (!catalogPath.matches(path)) return ""
        val req = Request.Builder().url("$catalogBase/poster?path=$path&width=$width")
        headers().forEach { (k,v) -> req.header(k,v) }
        client.newCall(req.build()).execute().use { response ->
            if (!response.isSuccessful) throw UserError("图片下载失败，请重试")
            return response.body!!.byteStream().use { images.copyFrom(it, ART_LIMIT) }
        }
    }
    fun detail(hit: Hit): Film {
        val type = hit.format
        val r = request("$catalogBase/details/$type/${hit.id}",headers = headers()).getJSONObject("result")
        val credits = r.catalogCredits()
        // Start the first row while poster/backdrop downloads and editing are in progress.
        credits.take(3).forEach { person -> artwork(person.photo)?.let { posters.enqueue(it) } }
        return Film(title = r.str("title"), original = r.str("titleOriginal"), type = hit.type,
            director = r.str("director"), actors = r.names("cast"), country = r.str("country"),
            release = r.str("releaseDate"), genre = r.names("genre"), runtime = r.optInt("runtime"),
            synopsis = r.str("synopsis"),rating = r.optDouble("rating",0.0),total = r.optInt("totalEpisodes"),
            tmdbId = hit.id, tmdbType = type, media = FilmMedia(credits),
            poster = image(r.str("posterPath").ifBlank { hit.poster },"w500"),
            landscape = runCatching { image(r.str("backdropPath"),"w780") }.getOrDefault(""))
    }
    internal fun gallery(f: Film): Gallery {
        val route = requireNotNull(f.mediaRoute)
        return request("$catalogBase/media/$route", headers = headers()).gallery()
    }
}

fun auth(path: String, fields: Map<String,String>, cloud: Cloud? = null) {
    request("$PB/pianke/auth/$path",cloud?.token.orEmpty(),JSONObject(fields))
}
class Cloud(val id: String,val token: String,val email: String,var name: String,private var avatarFile: String) {
    fun serialize() = json("id" to id,"token" to token,"email" to email,"name" to name,"avatar" to avatarFile).toString()
    fun renew() = parse(request("$PB/collections/users/auth-refresh",token,JSONObject()),email).also { check(it.id == id) }
    private var ticket = ""
    private var ticketExpiry = 0L
    // A refresh of the catalog ticket must not block PocketBase fileToken() for portraits.
    private val ticketLock = Any()
    fun catalogHeaders(): Map<String,String> = synchronized(ticketLock) {
        val now = android.os.SystemClock.elapsedRealtime()
        if (now >= ticketExpiry) {
            val reply = request("$PB/pianke/tmdb/session",token,JSONObject())
            ticket = reply.getString("token")
            ticketExpiry = now + (reply.getLong("expiresIn")-30)*1000L
        }
        mapOf("X-Device-Id" to "pianke-account", "Authorization" to "Bearer $ticket")
    }
    companion object {
        fun restore(value: String) = JSONObject(value).let { Cloud(it.getString("id"),it.getString("token"),
            it.getString("email"),it.getString("name"),it.str("avatar")) }
        fun login(email: String, password: String): Cloud {
            val r = request("$PB/collections/users/auth-with-password",data = json("identity" to email.trim(),"password" to password))
            return parse(r,email)
        }
        private fun parse(r: JSONObject,email: String): Cloud {
            val user = r.getJSONObject("record")
            return Cloud(user.getString("id"),r.getString("token"),email.trim(),user.str("displayName").ifBlank { email.substringBefore("@") },user.str("avatar"))
        }
    }
    private fun base(table: String) = "$PB/collections/$table/records"
    private fun list(table: String) = readCollection { page ->
        request("${base(table)}?page=$page&perPage=200&sort=-created,-id&filter=owner%3D%27$id%27",token)
    }
    private fun file(table: String,id: String,name: String) = if (name.isBlank()) "" else "$PB/files/$table/$id/$name"
    val avatar get() = file("users",id,avatarFile).ifBlank { "avatar" }
    private var fileToken = ""
    private var expiry = 0L
    @Synchronized internal fun fileToken(): String {
        val now = android.os.SystemClock.elapsedRealtime()
        if (now >= expiry) {
            fileToken = request("$PB/files/token",token,JSONObject()).getString("token")
            expiry = now+85000L
        }
        return fileToken
    }
    fun profile(display: String, avatar: String) {
        val r = request("${base("users")}/$id",token,json("displayName" to display),"PATCH",
            if (avatar.startsWith("/")) "avatar" to avatar else null)
        if (avatar.startsWith("/") && r.str("avatar").isBlank()) throw UserError("头像上传未完成")
        name = r.str("displayName")
        avatarFile = r.str("avatar")
    }
    private fun media(record: JSONObject): FilmMedia? {
        val data = record.optJSONObject("tmdbMedia") ?: return null
        if (data.optInt("id") != record.optInt("tmdbId") || data.str("type") != record.str("tmdbType")) return null
        val files = record.optJSONArray("tmdbProfiles") ?: JSONArray()
        val allowed = List(files.length()) { files.optString(it) }.toSet()
        val people = data.optJSONArray("credits") ?: JSONArray()
        val credits = (0 until people.length()).mapNotNull { i ->
            val person = people.optJSONObject(i) ?: return@mapNotNull null
            val name = person.str("name").trim().ifEmpty { return@mapNotNull null }
            val photo = person.str("file").takeIf { it in allowed && '/' !in it }.orEmpty()
            CastCredit(name, person.str("role"), file("movies", record.getString("id"), photo))
        }
        return FilmMedia(credits,
            data.optInt("season", -1).takeIf { it >= 0 && data.str("type") == "tv" })
    }
    suspend fun load(): Library = coroutineScope {
        // Overlap independent collections. Pagination within each stays sequential.
        val filmRows = async(Dispatchers.IO) { list("movies") }
        val history = listOf("diary_entries","watch_records").associateWith { table ->
            async(Dispatchers.IO) { list(table) }
        }
        val photos = list("screenshots").map { r ->
            Photo(r.getString("id"),r.str("movie"),file("screenshots",r.getString("id"),r.str("image")),
                r.optInt("episode"),"%02d:%02d:%02d".format(java.util.Locale.ROOT,r.optInt("hours"),r.optInt("minutes"),r.optInt("seconds")))
        }
        val byId = photos.associateBy { it.id }
        val movies = filmRows.await().map { r ->
            val key = r.getString("id")
            val progress = r.optJSONObject("progress")
            Film(id = key,title = r.str("title"),original = r.str("titleOriginal"),type = r.str("mediaType"),
                added = r.str("created").take(10),updated = r.str("updated"),pin = r.optBoolean("pinned"),
                tmdbId = r.optInt("tmdbId"),tmdbType = r.str("tmdbType"), media = media(r),
                landscape = file("movies",key,r.str("tmdbBackdrop")),
                custom = file("movies",key,r.str("customBackdrop")),
                fallback = byId[r.str("fallbackShot")]?.takeIf { it.movie == key }?.image.orEmpty(),
                status = r.str("status"),rating = r.optDouble("rating",0.0),genre = r.names("genre"),tags = r.names("tags"),
                country = r.str("country"),runtime = r.optInt("runtime"),release = r.str("releaseDate"),director = r.str("director"),
                actors = r.names("cast"),synopsis = r.str("synopsis"),poster = file("movies",key,r.str("poster")),
                total = progress?.optInt("totalEpisodes") ?: 0,ep = progress?.optInt("episode") ?: 0,
                segments = progress?.optJSONArray("segments")?.readSegments().orEmpty())
        }
        val logs = history.flatMap { (table, rows) ->
            rows.await().map { r -> Entry(r.getString("id"),r.str("movie"),r.str("watchDate").take(10),r.str("watchTime"),
                if (table == "watch_records") "record" else r.str("kind"),r.str("review"),r.optInt("rating").coerceAtLeast(0)) }
        }
        Library(movies,logs,photos)
    }
    private fun Film.fields() = json("title" to title,"titleOriginal" to original,"director" to director,"cast" to actors.parts(),
        "genre" to genre.parts(),"tags" to tags.parts(),"country" to country,"mediaType" to type,"releaseDate" to release,
        "status" to status,"rating" to rating,"runtime" to runtime,"synopsis" to synopsis,
        "pinned" to pin,"tmdbId" to tmdbId,"tmdbType" to tmdbType,
        "progress" to if (total == 0) JSONObject.NULL else json("totalEpisodes" to total,"episode" to ep).apply {
            if (segments.isNotEmpty()) put("segments",JSONArray(segments.map { json("period" to it.period,"label" to it.label) }))
        })
    private fun put(table: String, key: String, isNew: Boolean, data: JSONObject,
                    files: List<Pair<String,String>> = emptyList()): JSONObject {
        return if (isNew) request(base(table),token,data.put("owner",id).put("id",key),"POST",files = files)
        else request("${base(table)}/$key",token,data,"PATCH",files = files)
    }
    private fun checkVersion(f: Film) {
        if (f.updated.isEmpty()) return
        val current = request("${base("movies")}/${f.id}?fields=updated",token)
        if (current.str("updated") != f.updated) throw UserError("其他设备已修改这部影视，请先刷新云端片库")
    }
    private fun saveMovie(film: Film, prev: Film?, data: JSONObject, files: List<Pair<String, String>>,
                          diary: Entry?, newDiary: Boolean): JSONObject {
        // A single payload works for both JSON and multipart edits.
        val payload = json("fields" to data, "create" to (prev == null), "expected" to prev?.updated.orEmpty(),
            "uploads" to JSONArray(files.map { it.first }))
        if (diary != null) payload.put("diary", json("id" to diary.id, "create" to newDiary,
            "kind" to diary.kind, "review" to diary.text, "watchDate" to diary.day, "watchTime" to diary.time))
        val body = json("payload" to payload.toString())
        fun submit() = request("$PB/pianke/movies/${film.id}/save", token, body, files = files)
        return try { submit() } catch (e: java.io.IOException) {
            // Retry the identical diary id, even if the first response was lost.
            if (diary == null) throw e
            submit()
        }
    }

    suspend fun applyChanges(old: Library, next: Library, finish: String?): Library {
        if (finish != null) {
            val expected = requireNotNull(old.film(finish)).updated
            val e = next.logs.first { it.movie == finish && it.text == FINISHED && it !in old.logs }
            val record = next.logs.find { it.movie == finish && it.manual && it !in old.logs }
            request("$PB/pianke/movies/$finish/finish",token,json("expected" to expected,"watchDate" to e.day,"watchTime" to e.time,
                "recordId" to record?.id.orEmpty(), "activityDate" to e.day,"activityTime" to e.time,"rating" to (record?.stars ?: 0),
                "review" to record?.text.orEmpty(),"saveRecord" to (record != null)))
            return load()
        }
        val previousLogs = old.logs.associateBy { it.id }
        val changedLogs = next.logs.filter { previousLogs[it.id] != it }
        val savedLogs = mutableSetOf<String>()
        val previousFilms = old.films.associateBy { it.id }
        val deleted = previousFilms.keys - next.films.map { it.id }.toSet()
        fun remove(table: String,key: String) { request("${base(table)}/$key",token,method = "DELETE") }
        deleted.forEach { checkVersion(previousFilms.getValue(it)); remove("movies",it) }
        var reload = false
        val versions = mutableMapOf<String,String>()
        next.films.forEach { f ->
            val prev = previousFilms[f.id]
            if (prev != f) {
                val data = f.fields()
                val before = prev?.fields()
                if (before != null) data.keys().asSequence().toList().forEach { k ->
                    if (data.get(k).toString() == before.get(k).toString()) data.remove(k)
                }
                if (prev?.fallback != f.fallback) data.put("fallbackShot",
                    next.photos.find { it.movie == f.id && it.image == f.fallback }?.id.orEmpty())
                val files = mutableListOf<Pair<String,String>>()
                fun attach(field: String, original: String?, path: String) {
                    if (path == original.orEmpty()) return
                    if (path.startsWith("/")) files.add(field to path)
                    else if (path.isBlank()) data.put(field,"")
                }
                attach("poster",prev?.poster,f.poster)
                attach("tmdbBackdrop",prev?.landscape,f.landscape)
                attach("customBackdrop",prev?.custom,f.custom)
                if (data.length() > 0 || files.isNotEmpty()) {
                    val diary = changedLogs.singleOrNull { !it.manual && it.movie == f.id }
                    val saved = saveMovie(f, prev, data, files, diary, diary?.id !in previousLogs)
                    if (saved.optBoolean("replayed")) return load()
                    versions[f.id] = saved.getString("updated")
                    if (diary != null) savedLogs.add(diary.id)
                }
                if (files.isNotEmpty()) reload = true
            }
        }
        fun Entry.table() = if (manual) "watch_records" else "diary_entries"
        val keptLogs = next.logs.mapTo(hashSetOf()) { it.id }
        old.logs.filter { it.movie !in deleted && it.id !in keptLogs }.forEach { remove(it.table(),it.id) }
        changedLogs.filterNot { it.id in savedLogs }.forEach { e ->
            val data = json("movie" to e.movie,"watchDate" to e.day,"watchTime" to e.time,
                "review" to e.text,"rating" to if (e.manual) e.stars else -1)
            if (!e.manual) data.put("kind",e.kind)
            put(e.table(),e.id,e.id !in previousLogs,data)
        }
        val previousPhotos = old.photos.associateBy { it.id }
        val keptPhotos = next.photos.mapTo(hashSetOf()) { it.id }
        old.photos.filter { it.movie !in deleted && it.id !in keptPhotos }.forEach { remove("screenshots",it.id) }
        next.photos.filter { previousPhotos[it.id] != it }.forEach { p ->
            val parts = p.stamp.split(":").map { it.toInt() }
            val add = p.id !in previousPhotos
            put("screenshots",p.id,add,json("movie" to p.movie,"episode" to p.ep,"hours" to parts[0],
                "minutes" to parts[1],"seconds" to parts[2]),if (add) listOf("image" to p.image) else emptyList())
            if (add) reload = true
        }
        return if (reload) load() else next.copy(films = next.films.map { f ->
            versions[f.id]?.let { f.copy(updated = it) } ?: f
        })
    }
}
