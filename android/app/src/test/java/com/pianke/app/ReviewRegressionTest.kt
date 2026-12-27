package com.pianke.app

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ReviewRegressionTest {
    @get:Rule val temp = TemporaryFolder()

    @Test fun legacySegmentsKeepPositionsAndNearestPeriod() {
        val segments = JSONArray("""["第1期 上", "下", null, {"period":"先导片","label":"花絮"}, "加更"]""").readSegments()
        assertEquals(listOf(Segment("第1期","上"), Segment("第1期","下"), Segment("先导片",""),
            Segment("先导片","花絮"), Segment("先导片","加更")), segments)
        assertEquals(Segment("", "无期号"), JSONArray("""["无期号"]""").readSegments().single())
        assertEquals(emptyList<Segment>(), JSONArray().readSegments())
    }

    private fun page(count: Int, vararg ids: String) = JSONObject()
        .put("totalItems",count).put("totalPages",(count + 1) / 2)
        .put("items",JSONArray(ids.map { JSONObject().put("id",it) }))

    @Test fun insertBetweenPagesRestartsFromNewest() {
        val pages = listOf(page(3,"c","b"), page(4,"b","a"), page(4,"d","c"), page(4,"b","a")).iterator()
        val requests = mutableListOf<Int>()
        val rows = readCollection { requests.add(it); pages.next() }
        assertEquals(listOf(1,2,1,2), requests)
        assertEquals(listOf("d","c","b","a"), rows.map { it.getString("id") })
    }

    @Test fun duplicateIdsNeverReachTheLibraryEvenIfCountDidNotChange() {
        var calls = 0
        assertThrows(UserError::class.java) {
            readCollection { calls++; if (it == 1) page(3,"c","b") else page(3,"b") }
        }
        assertEquals(6, calls)
    }

    @Test fun cachedOverlappingPagesAreSafeBeforeRefresh() {
        val film = Film()
        val entry = Entry(movie = film.id)
        val shot = Photo(movie = film.id)
        val cached = Library(listOf(film,film),listOf(entry,entry),listOf(shot,shot))
        assertEquals(Library(listOf(film),listOf(entry),listOf(shot)), cached.uniqueRows())
    }

    @Test fun deletionAndEmptyLibraryDoNotLeaveOldRows() {
        val pages = listOf(page(3,"c","b"),page(2),page(2,"b","a")).iterator()
        assertEquals(listOf("b","a"),readCollection { pages.next() }.map { it.getString("id") })
        assertTrue(readCollection { page(0) }.isEmpty())
    }

    @Test fun outOfOrderAndRepeatedLabelsLogOnlyTheNewSegment() {
        val first = Segment("第一期","上")
        val second = Segment("第二期","下")
        val f = Film(type="综艺", total=3, ep=1, segments=listOf(Segment("第一期"),second,Segment("第一期")))
        val db = Library(listOf(f))
        val next = f.copy(ep=2, segments=listOf(first,second,Segment("第一期")))
        val added = db.save(next)
        assertEquals("第一期 上",added.logs.single().text)
        assertEquals("第一期 上",added.save(next.copy(ep=3, segments=listOf(first,second,first))).logs.first().text)
        assertTrue(db.save(f.copy(segments=listOf(Segment("第一期"),second.copy(label="下篇")))).logs.isEmpty())
    }

    @Test fun rewatchResetsBothEpisodeAndWatchedLabels() {
        val f = Film(type="综艺",status="已看完", total=1, ep=1, segments=listOf(Segment("第一期","上")))
        for (status in listOf("在看","想看")) {
            val next = f.changeStatus(status)
            assertEquals(0, next.ep)
            assertEquals(Segment("第一期"), next.segments.single())
        }
        assertEquals(f,f.changeStatus("已看完"))
    }

    @Test fun shotLimitsMatchCloudSchema() {
        val series = Film(total=1500)
        assertTrue(ShotTime(999,"23:59:59").valid(series))
        assertFalse(ShotTime(1000,"00:00:00").valid(series))
        assertFalse(ShotTime(1,"24:00:00").valid(series))
        assertFalse(ShotTime(1,"00:60:00").valid(series))
        assertTrue(ShotTime(0,"00:00:00").valid(Film()))
    }

    @Test fun interruptedOrOversizeImportsLeaveNoPartialFiles() {
        val images = ImageFiles(temp.root)
        assertThrows(UserError::class.java) { images.copyFrom(ByteArray(513).inputStream(),512) }
        assertThrows(UserError::class.java) { images.copyFrom(ByteArray(0).inputStream(),512) }
        assertTrue(File(temp.root,"imported-images").listFiles()!!.isEmpty())
    }

    @Test fun cleanupPreservesReferencedPendingAndNewerImages() {
        val images = ImageFiles(temp.root)
        fun pick() = images.copyFrom(byteArrayOf(1).inputStream(),1)
        val keep = pick()
        val pending = pick()
        val orphan = pick()
        val snapshot = images.snapshot()
        val newer = pick()
        images.collect(snapshot,Library(photos=listOf(Photo(image=keep))),"",pending)
        assertFalse(File(orphan).exists())
        for (path in listOf(keep,pending,newer)) assertTrue(File(path).isFile)
    }

    @Test fun legacyCleanupCannotDeleteOtherLibrariesOrArbitraryFiles() {
        val used = temp.newFile("123456789abcdef.img")
        val stale = temp.newFile("aaaaaaabbbbbbbb.img")
        val unknown = temp.newFile("unknown.img")
        for (file in listOf(used,stale,unknown)) file.setLastModified(1)
        temp.newFile("local.json").writeText("""{"poster":"${used.name}"}""")
        ImageFiles(temp.root).recover("","")
        assertTrue(used.isFile)
        assertTrue(unknown.isFile)
        assertFalse(stale.exists())
    }
}
