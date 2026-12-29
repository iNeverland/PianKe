package com.pianke.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class YearbookTest {
    @Test fun onlyOpeningPageStartsUnstamped() {
        val opening = BookMotion(false)
        assertEquals(0f, opening.stampProgress(0), 0f)
        for (page in 1..5) assertEquals(1f, opening.stampProgress(page), 0f)
        val restored = BookMotion(true)
        for (page in listOf(0, 1, 2, 1, 0)) assertEquals(1f, restored.stampProgress(page), 0f)
    }

    @Test fun omittedYearsAndInvalidDatesDoNotProduceBooks() {
        assertTrue(Library().yearbookShelf().books.isEmpty())
        val added = Film(id = "f", added = "2023-02-28T17:15:40Z")
        val manual = Entry(movie = "f", day = "2025-05-01", stars = 10)
        val shelf = Library(listOf(added, Film(added = "unknown")),
            listOf(manual, Entry(day = "2026-02-29"))).yearbookShelf()
        assertEquals(listOf(2025, 2023), shelf.books.map { it.year })
        assertEquals(listOf(manual), shelf.entries)
        assertEquals(1, shelf.books.first().topRatings)
        assertEquals(0, shelf.watched)
        assertTrue(shelf.books.last().entries.isEmpty())
        assertEquals(listOf(added), shelf.books.last().posters)
        assertTrue(shelf.featured.isEmpty())
    }

    @Test fun watchingAcrossNewYearCreditsOnlyRemainingEpisodes() {
        val film = Film(id = "f", added = "2024-12-30", total = 10, runtime = 40,
            type = "剧集", genre = "悬疑 / 剧情、悬疑", poster = "p")
        val first = Entry(movie = "f", day = "2024-12-31", kind = "progress", text = "看到第3集")
        val next = Entry(movie = "f", day = "2025-01-02", time = "11:00:00",
            kind = "progress", text = "看到第5集 · 进度 50%")
        val done = next.copy(id = "done", kind = "status", time = "21:00:00", text = FINISHED)
        val shelf = Library(listOf(film), listOf(next, first, done)).yearbookShelf()
        val (recent, older) = shelf.books
        assertEquals(120L, older.minutes)
        assertEquals(280L, recent.minutes)
        assertEquals(listOf(done, next), recent.entries)
        assertEquals(1, recent.days)
        assertEquals(2, recent.genres)
        assertEquals(6, recent.pages.size)
        assertEquals(2, shelf.days)
        assertEquals(1, shelf.watched)
        assertEquals(listOf(film), shelf.featured)
    }

    @Test fun missingFilmStillKeepsItsDiaryAndUnknownRuntimeIsNotZeroHours() {
        val entry = Entry(movie = "gone", day = "2025-07-06", text = "回忆")
        val book = Library(logs = listOf(entry)).yearbookShelf().books.single()
        assertTrue(book.posters.isEmpty())
        assertEquals(listOf(entry), book.entries)
        assertEquals("—", book.hours)
    }

    @Test fun turnRequiresDistanceOrAnIntentionalFling() {
        assertFalse(shouldTurn(.04f, 900f))
        assertFalse(shouldTurn(.15f, -900f))
        assertTrue(shouldTurn(.08f, 700f))
        assertTrue(shouldTurn(.31f, 0f))
    }
}
