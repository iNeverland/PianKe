package com.pianke.app

import org.json.JSONArray
import org.json.JSONObject

private val legacyPeriod = Regex("""^(先导片|前瞻|序章|第\s*[0-9０-９一二三四五六七八九十]+\s*[期集])""")

// Old desktop clients stored free text. Keep positions, including unwatched blanks.
internal fun JSONArray.readSegments(): List<Segment> {
    val values = List(length()) { i ->
        when (val raw = opt(i)) {
            is JSONObject -> Segment(raw.optString("period", ""), raw.optString("label", ""))
            is String -> {
                val text = raw.trim()
                val period = legacyPeriod.find(text)?.value.orEmpty()
                Segment(period, text.removePrefix(period).trim())
            }
            else -> Segment()
        }
    }
    if (values.indices.none { opt(it) is String }) return values
    // Fill from the nearest period in linear time. On ties prefer the previous one.
    var next = -1
    val right = IntArray(values.size)
    for (i in values.indices.reversed()) {
        if (values[i].period.isNotBlank()) next = i
        right[i] = next
    }
    var previous = -1
    return values.mapIndexed { i, segment ->
        if (segment.period.isNotBlank()) previous = i
        val nearest = if (previous < 0 || right[i] >= 0 && right[i] - i < i - previous) right[i] else previous
        if (nearest < 0) segment else segment.copy(period = values[nearest].period)
    }
}

// Offset pages can shift under concurrent inserts/deletes. Restart instead of
// publishing a partial snapshot or giving Compose duplicate record keys.
internal fun readCollection(fetch: (Int) -> JSONObject): List<JSONObject> {
    repeat(3) {
        val items = linkedMapOf<String, JSONObject>()
        val first = fetch(1)
        val count = first.getInt("totalItems")
        val pages = first.getInt("totalPages")
        for (page in 1..maxOf(1, pages)) {
            val response = if (page == 1) first else fetch(page)
            if (response.getInt("totalItems") != count || response.getInt("totalPages") != pages) return@repeat
            val rows = response.getJSONArray("items")
            for (i in 0 until rows.length()) {
                val row = rows.getJSONObject(i)
                if (items.put(row.getString("id"), row) != null) return@repeat
            }
        }
        if (items.size == count) return items.values.toList()
    }
    throw UserError("片库正在其他设备上更新，请稍后刷新")
}
