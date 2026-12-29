package com.pianke.app

import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.util.Locale

internal data class Yearbook(
    val year: Int,
    val entries: List<Entry>,
    val posters: List<Film>,
    val watched: Int,
    val days: Int,
    val minutes: Long,
    val genres: Int,
    val topRatings: Int
) {
    val hours = if (minutes == 0L) "—" else String.format(Locale.ROOT, "%.1f", minutes / 60.0)
    val pages = listOf(
        BookStat("这一年，我看了", watched.toString(), "部", "不同的影视作品", "从第一帧到片尾字幕"),
        BookStat("银幕相伴", hours, "小时", "估算观影时长", "把时间留给喜欢的故事"),
        BookStat("有电影的日子", days.toString(), "天", "留下了观影足迹", "平凡的一天也值得记住"),
        BookStat("写在散场后", entries.size.toString(), "篇", "观影日记", "记下当时的心情"),
        BookStat("值得五星的时刻", topRatings.toString(), "次", "给出了满分评价", "总有故事让人念念不忘"),
        BookStat("我的银幕地图", genres.toString(), "种", "不同的影片类型", "去往未曾到过的地方")
    )
}

internal data class BookStat(val title: String, val value: String, val unit: String, val label: String, val note: String)

internal data class YearbookShelf(
    val books: List<Yearbook>,
    val entries: List<Entry>,
    val watched: Int,
    val days: Int,
    val featured: List<Film>
)

private fun String.recordYear(): Int? = try {
    LocalDate.parse(take(10)).year.takeIf { it in 1..9999 }
} catch (_: DateTimeParseException) {
    null
}

private val episodeNumber = Regex("""^(?:看到)?第\s*(\d+)\s*集""")

// Use the same watching events as the stats page. Carry episode progress across
// New Year so completing a series only credits the remaining episodes.
internal fun Library.yearbookShelf(): YearbookShelf {
    val journal = logs.filter { it.day.recordYear() != null }.sortedByDescending { it.moment }
    val byYear = journal.groupBy { it.day.recordYear()!! }
    val added = films.groupBy { it.added.recordYear() }
    val activity = activity().filter { it.day.recordYear() != null }
    val viewing = activity.groupBy { it.day.recordYear()!! }
    val minutes = mutableMapOf<Int, Long>()
    val episodes = mutableMapOf<String, Int>()
    for (event in activity.asReversed()) {
        val film = film(event.movie) ?: continue
        val year = event.day.recordYear()!!
        val previous = episodes[film.id] ?: 0
        val count = when {
            event.kind == "status" -> {
                episodes.remove(film.id)
                (maxOf(film.total, 1) - previous).coerceAtLeast(0)
            }
            film.type == "综艺" -> {
                val segments = event.text.split(" · ").size
                episodes[film.id] = previous + segments
                segments
            }
            else -> {
                val ep = episodeNumber.find(event.text)?.groupValues?.get(1)?.toIntOrNull() ?: continue
                episodes[film.id] = ep
                (ep - previous).coerceAtLeast(0)
            }
        }
        minutes[year] = (minutes[year] ?: 0L) + film.runtime.coerceAtLeast(0).toLong() * count
    }
    val years = (byYear.keys + added.keys.filterNotNull()).sortedDescending()
    val books = years.map { year ->
        val entries = byYear[year].orEmpty()
        val events = viewing[year].orEmpty()
        val seen = events.mapNotNull { film(it.movie) }.distinctBy { it.id }
        val posters = (seen + entries.mapNotNull { film(it.movie) } + added[year].orEmpty())
            .distinctBy { it.id }.sortedBy { it.poster.isBlank() }
        val genres = seen.flatMap { it.genre.split("/", "、", ",", "，") }
            .map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        Yearbook(year, entries, posters, seen.size, events.distinctBy { it.day }.size,
            minutes[year] ?: 0L, genres.size, entries.count { it.manual && it.stars == 10 })
    }
    return YearbookShelf(books, journal, activity.distinctBy { it.movie }.size, books.sumOf { it.days },
        books.flatMap { it.posters }.distinctBy { it.id }.filter { it.poster.isNotBlank() }.take(3))
}

