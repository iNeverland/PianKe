package com.pianke.app

import org.junit.Assert.*
import org.junit.Test
import java.time.YearMonth
import java.io.ByteArrayOutputStream
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory

class LibraryTest {
    private val f = Film(title = "潮汐之间", type = "剧集", total = 12)
    private val october = YearMonth.of(2026,10)
    private fun Library.count(month: YearMonth = october) = trend(month).getValue(month).size

    @Test fun diaryGroupsByFullDateAndKeepsEveryEntryNewestFirst() {
        val morning = Entry(movie = f.id,day = "2026-10-02",time = "08:15:00",kind = "progress")
        val evening = morning.copy(id = "evening",time = "20:30:00",kind = "status")
        val otherFilm = morning.copy(id = "review",movie = "other",time = "13:00:00",kind = "record")
        val lastYear = morning.copy(id = "old",day = "2025-10-02")
        val days = listOf(morning,lastYear,evening,otherFilm).byDiaryDay()
        assertEquals(listOf("2026-10-02","2025-10-02"),days.keys.toList())
        assertEquals(listOf(evening,otherFilm,morning),days["2026-10-02"])
        assertEquals(listOf(lastYear),days["2025-10-02"])
    }

    @Test fun manualReviewAndWatchingAreNotActivity() {
        val db = Library().save(f.copy(status = "在看"), "2026-10-02")
            .record(Entry(movie = f.id, day = "2026-10-02", text = "看到第1集", stars = 10))
        assertEquals(0,db.count())
        assertTrue(db.recent().isEmpty())
    }
    @Test fun deduplicateDespiteMultipleDaysAndCompletion() {
        val db = Library().save(f.copy(ep = 1),"2026-10-05")
            .save(f.copy(ep = 3),"2026-10-06")
            .save(f.copy(ep = 2),"2026-10-07")
            .save(f.copy(status = "已看完"),"2026-10-10")
        assertEquals(1,db.count())
        assertEquals(3,db.logs.size)
        assertEquals(12,db.films.single().ep)
    }
    @Test fun mergeOnlyWithinMonth() {
        val db = Library().save(f.copy(ep = 1),"2026-10-31","21:00:00")
            .save(f.copy(ep = 2),"2026-10-31","22:00:00")
            .save(f.copy(ep = 3),"2026-11-01","00:05:00")
        assertEquals(2,db.logs.size)
        assertEquals(1,db.count())
        assertEquals(1,db.count(october.plusMonths(1)))
    }
    @Test fun oldDiaryIgnoresRegressions() {
        val db = Library(listOf(f),listOf(Entry(movie = f.id,day = "2026-09-30",kind = "progress",text = "第 3 集"),
            Entry(movie = f.id,day = "2026-10-01",kind = "progress",text = "第 2 集")))
        assertEquals(0,db.count())
    }
    @Test fun lastFiveAreDistinct() {
        var db = Library()
        repeat(7) { db = db.save(f.copy(id = it.toString(),ep = 1),"2026-10-0${it+1}") }
        db = db.save(f.copy(id = "4",ep = 2),"2026-10-09")
        assertEquals(listOf("4","6","5","3","2"),db.recent().map { it.id })
    }
    @Test fun heroCentersTheNewestUpdateWithoutReorderingWatchHistory() {
        val films = (1..7).map { f.copy(id = "$it", updated = "2026-10-01 0$it:00:00.000Z") }
        val db = Library(films, listOf(Entry(movie = "2", kind = "status", text = FINISHED)))
        assertEquals(listOf("4","6","7","5","3"), db.heroFilms().map { it.id })
        assertEquals("2", db.recent().single().id)
        for (count in 0..5) {
            val heroes = Library(films.take(count)).heroFilms()
            assertEquals(count, heroes.distinctBy { it.id }.size)
            if (count > 0) assertEquals(count.toString(), heroes[count / 2].id)
        }
    }

    @Test fun localEditsSupersedeLegacyActivityAndPreserveUntouchedFilms() {
        val a = f.copy(id = "a", added = "2026-09-01")
        val b = f.copy(id = "b", added = "2026-10-01")
        val db = Library(listOf(b, a), listOf(Entry(movie = "a", day = "2026-10-02", kind = "status", text = FINISHED)))
        assertEquals(a, db.heroFilms()[1])
        val edited = db.save(b.copy(title = "新片名")).withLocalUpdates(db, "2026-10-03 12:00:00")
        assertEquals("b", edited.heroFilms()[1].id)
        assertEquals(a, edited.film("a"))
        assertEquals(db.recent(), edited.recent())
    }

    @Test fun filterByAdditionDateKeepsActivityWithItsMovie() {
        val old = f.copy(id = "a",added = "2025-12-31")
        val current = f.copy(id = "b",added = "2026-02-03")
        val db = Library(listOf(old,current,f))
            .save(old.copy(ep = 1),"2026-10-21")
            .save(current.copy(ep = 1),"2026-10-22")
            .save(current.copy(ep = 4),"2026-10-23")
            .photo(Photo(movie = old.id,image = "image"))
        assertEquals(3,db.addedDuring("").films.size)
        assertEquals(2,db.count())
        assertEquals(1,db.addedDuring("2026").count())
        assertEquals("b",db.addedDuring("2026-02").films.single().id)
        assertTrue(db.addedDuring("2026-02").photos.isEmpty())
        assertTrue(db.addedDuring("2026-10").films.isEmpty())
    }
    @Test fun oldDataWithoutAddedDateRemainsUndated() {
        val old = com.google.gson.Gson().fromJson("""{"id":"old"}""",Film::class.java)
        assertEquals("",old.added)
        assertEquals("",Library(listOf(old)).save(old.copy(ep = 1)).films.single().added)
        assertEquals(today(),Library().save(f,"2025-12-31").films.single().added)
    }
    @Test fun backdropAndRemoval() {
        val item = f.copy(custom = "a",landscape = "b",fallback = "c",poster = "d")
        assertEquals("a",item.backdrop)
        assertEquals("b",item.copy(custom = "").backdrop)
        val p = Photo(movie = f.id,image = "c")
        val db = Library(listOf(item.copy(custom = "",landscape = "")),photos = listOf(p))
        assertEquals("c",db.films.single().backdrop)
        assertEquals("d",db.remove(p).films.single().backdrop)
    }
    @Test fun indexesBelongToEachSnapshotAndStayOutOfJson() {
        val tv = f.copy(tmdbId = 42, tmdbType = "tv")
        val movie = Film(title = "电影", tmdbId = 42, tmdbType = "movie")
        val snapshot = Library(listOf(tv, movie))
        assertEquals(tv, snapshot.film(tv.id))
        assertEquals(tv, snapshot.imported("tv", 42))
        assertEquals(movie, snapshot.imported("movie", 42))
        assertNull(snapshot.remove(tv).imported("tv", 42))
        val gson = com.google.gson.Gson()
        val json = gson.toJson(snapshot)
        assertFalse(json.contains("filmsBy"))
        val restored = gson.fromJson(json, Library::class.java)
        assertEquals(tv, restored.film(tv.id))
        assertEquals(movie, restored.imported("movie", 42))
    }

    @Test fun cloudDeletionPrunesFilmAndAllItsChildren() {
        val root = Page("搜索影视")
        val path = listOf(root, Page("详情", f.id), Page("全部剧照", f.id),
            Page("影片剧照", "still:/1.jpg", listOf("still:/1.jpg")))
        assertSame(path, path.validFor(Library(listOf(f))))
        assertEquals(listOf(root), path.validFor(Library()))
        assertTrue(listOf(Page("演职员", f.id)).validFor(Library()).isEmpty())
    }

    @Test fun removedPhotoClosesOnlyViewerAndNewDraftHasNoRequiredFilm() {
        val detail = Page("详情", f.id)
        val pages = listOf(detail, Page("照片", "removed"))
        assertEquals(listOf(detail), pages.validFor(Library(listOf(f))))
        val draft = listOf(Page("添加"), Page("编辑"))
        assertSame(draft, draft.validFor(Library()))
    }

    @Test fun workbookIsWellFormed() {
        val out = ByteArrayOutputStream()
        excel(Library().save(f.copy(title = "A & <B>")),out)
        val zip = ZipInputStream(out.toByteArray().inputStream())
        var count = 0
        while (zip.nextEntry != null) {
            DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(zip.readBytes().inputStream())
            count++
        }
        assertEquals(7,count)
    }
}
