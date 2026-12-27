package com.pianke.app

import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.Duration
import java.util.UUID
import kotlin.math.roundToInt

fun newId() = UUID.randomUUID().toString().replace("-", "").take(15)
fun today() = LocalDate.now().toString()
fun timeNow() = LocalTime.now().toString().take(8)
val types = listOf("电影", "剧集", "综艺", "动画", "纪录片")
val states = listOf("想看", "在看", "已看完")
const val FINISHED = "状态变更为「已看完」"

data class Segment(val period: String = "", val label: String = "")
data class CastCredit(val name: String, val role: String, val photo: String = "")
data class FilmMedia(val credits: List<CastCredit>, val season: Int? = null)
data class Film(
    val id: String = newId(), val title: String = "", val original: String = "",
    val type: String = "电影", val status: String = "想看", val rating: Double = 0.0,
    val genre: String = "", val country: String = "", val runtime: Int = 0,
    val total: Int = 0, val ep: Int = 0, val synopsis: String = "", val release: String = "",
    val director: String = "", val actors: String = "", val tags: String = "",
    val pin: Boolean = false, val poster: String = "", val landscape: String = "",
    val fallback: String = "", val custom: String = "", val segments: List<Segment> = emptyList(),
    val tmdbId: Int = 0, val tmdbType: String = "", val updated: String = "", val added: String = "",
    val media: FilmMedia? = null
) {
    fun changeStatus(next: String): Film =
        if (status == "已看完" && next != status) copy(status = next, ep = 0, segments = segments.map { it.copy(label = "") })
        else copy(status = next)

    val backdrop get() = custom.ifBlank { landscape }.ifBlank { fallback }.ifBlank { poster }
    val fraction get() = if (total > 0) (ep.toFloat()/total).coerceIn(0f,1f) else 0f
    val unit get() = if (type == "综艺") "段" else "集"
    val progress get() = if (total > 0) "$ep / $total $unit" else status
}

data class Entry(
    val id: String = newId(), val movie: String = "", val day: String = today(),
    val time: String = timeNow(), val kind: String = "record", val text: String = "", val stars: Int = 0
) {
    val moment get() = day + time
    val manual get() = kind == "record"
}
data class Photo(val id: String = newId(), val movie: String = "", val image: String = "",
                 val ep: Int = 0, val stamp: String = "00:00:00")

private val episodePattern = Regex("""^(看到)?第\s*(\d+)\s*集(?:\s*·\s*进度\s*\d+%)?$""")
data class Library(
    val films: List<Film> = emptyList(), val logs: List<Entry> = emptyList(),
    val photos: List<Photo> = emptyList()
) {
    // Derived indexes belong to this immutable snapshot only. Never persist them in the library JSON.
    @delegate:Transient
    private val filmsById by lazy(LazyThreadSafetyMode.PUBLICATION) { films.associateBy { it.id } }
    @delegate:Transient
    private val filmsByTmdb by lazy(LazyThreadSafetyMode.PUBLICATION) {
        buildMap {
            for (film in films) if (film.tmdbId > 0) putIfAbsent(film.tmdbType to film.tmdbId, film)
        }
    }
    // A cache written by an older client may already have overlapping pages.
    internal fun uniqueRows() = Library(films.distinctBy { it.id }, logs.distinctBy { it.manual to it.id },
        photos.distinctBy { it.id })

    fun film(id: String) = filmsById[id]
    fun imported(type: String, id: Int) = filmsByTmdb[type to id]
    fun remove(f: Film) = Library(films - f, logs.filterNot { it.movie == f.id }, photos.filterNot { it.movie == f.id })
    fun record(e: Entry) = copy(logs = listOf(e) + logs.filterNot { it.id == e.id })
    fun photo(p: Photo) = copy(photos = listOf(p) + photos.filterNot { it.id == p.id })
    fun remove(p: Photo) = copy(photos = photos - p, films = films.map {
        if (it.fallback == p.image) it.copy(fallback = "") else it
    })

    private fun addedSegments(old: Film?, film: Film): String {
        val remaining = old?.segments.orEmpty().groupingBy { it }.eachCount().toMutableMap()
        return film.segments.filter { segment ->
            val count = remaining.getOrDefault(segment, 0)
            if (count > 0) remaining[segment] = count - 1
            segment.label.isNotBlank() && count == 0
        }.joinToString(" · ") { "${it.period} ${it.label}".trim() }
    }

    fun save(film: Film, day: String = today(), time: String = timeNow()): Library {
        val old = film(film.id)
        val done = film.status == "已看完" && old?.status != film.status
        val f = if (done) film.copy(ep = film.total) else film
        val next = copy(films = if (old == null) listOf(f.copy(added = f.added.ifBlank { today() })) + films else films.map { if (it.id == f.id) f else it })
        val advanced = f.ep > (old?.ep ?: 0) && f.total > 0 && (old == null || old.type == f.type)
        val review = when {
            done -> FINISHED
            advanced && f.type == "综艺" && f.segments.isNotEmpty() ->
                addedSegments(old, f)
            advanced -> "看到第${f.ep}集 · 进度 ${(f.fraction * 100).roundToInt()}%"
            f.status == "在看" && old?.status != f.status -> "状态变更为「在看」"
            else -> return next
        }
        val kind = if (advanced && !done) "progress" else "status"
        val last = logs.filter { !it.manual && it.movie == f.id }.maxByOrNull { it.moment }
        val merge = last != null && last.kind == kind && (kind == "progress" || last.text == review) &&
            last.day.take(7) == day.take(7) && runCatching {
                Duration.between(java.time.LocalDateTime.parse("${last.day}T${last.time}"),
                    java.time.LocalDateTime.parse("${day}T$time")).seconds in 0..14400
            }.getOrDefault(false)
        return next.record(Entry(if (merge) last!!.id else newId(), f.id, day, time, kind, review))
    }

    // 手记和标为在看不代表实际观看。旧版集数日记需要比较前后两次进度。
    fun activity(): List<Entry> {
        val index = filmsById
        val progress = mutableMapOf<String, Int>()
        return logs.sortedBy { it.moment }.filter { e ->
            val f = index[e.movie] ?: return@filter false
            if (e.kind == "status") return@filter e.text == FINISHED
            if (e.kind != "progress" || e.text.isBlank() || e.text == "未标注观看进度") return@filter false
            val match = episodePattern.matchEntire(e.text.trim()) ?: return@filter f.type == "综艺"
            val n = match.groupValues[2].toIntOrNull() ?: return@filter false
            val previous = progress.put(e.movie, n) ?: 0
            n > 0 && (match.groupValues[1].isNotEmpty() || n > previous)
        }.asReversed()
    }

    fun addedDuring(prefix: String): Library {
        if (prefix.isBlank()) return this
        val filtered = films.filter { it.added.startsWith(prefix) }
        val ids = filtered.map { it.id }.toSet()
        return Library(filtered, logs.filter { it.movie in ids }, photos.filter { it.movie in ids })
    }

    fun recent() = activity().distinctBy { it.movie }.take(5).mapNotNull { film(it.movie) }

    // Cloud saves receive a server version. Stamp only changed films in local libraries.
    fun withLocalUpdates(previous: Library, timestamp: String): Library {
        if (films === previous.films) return this
        return copy(films = films.map { film ->
            if (previous.film(film.id) == film) film else film.copy(updated = timestamp)
        })
    }

    fun heroFilms(): List<Film> {
        // Older local libraries have no modification time. Use the last activity or import date.
        val lastActivity = mutableMapOf<String, String>()
        if (films.any { it.updated.isBlank() }) {
            for (entry in logs) {
                val time = "${entry.day} ${entry.time}"
                if (time > lastActivity[entry.movie].orEmpty()) lastActivity[entry.movie] = time
            }
        }
        val latest = films.sortedByDescending { film ->
            film.updated.ifBlank { maxOf(film.added, lastActivity[film.id].orEmpty()) }
        }.take(5)
        // Newest in the center, then alternate left and right, e.g. ranks 4, 2, 1, 3, 5.
        return latest.filterIndexed { i, _ -> i % 2 == 1 }.asReversed() +
            latest.filterIndexed { i, _ -> i % 2 == 0 }
    }
    fun trend(end: YearMonth) = activity().groupBy { it.day.take(7) }.let { grouped ->
        (11 downTo 0).associate { i ->
            val month = end.minusMonths(i.toLong())
            month to grouped[month.toString()].orEmpty().map { it.movie }.distinct()
        }
    }
}
