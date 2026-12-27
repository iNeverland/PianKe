package com.pianke.app

import java.io.File
import java.util.concurrent.TimeUnit
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class GalleryCacheTest {
    @get:Rule val temp = TemporaryFolder()
    private val route = "tv/91?videos=0&season=1"
    private val sample = CachedGallery(Gallery(listOf(CastCredit("演员", "主演", "profile:/head.jpg")),
        listOf("still:/frame.jpg")), 100L)

    @Test fun restoresMoreThanOneHundredFilmsAndSeparatesOwnersAndSeasons() {
        val cache = GalleryCache(temp.root, "one")
        repeat(105) { cache.write("movie/$it?videos=0", sample) }
        cache.write(route, sample)
        val restarted = GalleryCache(temp.root, "one")
        repeat(105) { assertEquals(sample, restarted.read("movie/$it?videos=0")) }
        assertEquals(sample, restarted.read(route))
        assertNull(restarted.read("tv/91?videos=0&season=2"))
        assertNull(GalleryCache(temp.root, "two").read(route))
    }

    @Test fun missingGalleriesExpireEarlierAndManualRefreshCanRetry() {
        val empty = sample.copy(value = sample.value.copy(stills = emptyList()))
        val later = sample.saved + TimeUnit.HOURS.toMillis(6)
        assertTrue(empty.fresh(101))
        assertFalse(empty.fresh(101, retryMissing = true))
        assertFalse(empty.fresh(later))
        assertTrue(sample.fresh(later, retryMissing = true))
        assertFalse(sample.fresh(sample.saved + TimeUnit.DAYS.toMillis(7)))
        assertFalse(sample.fresh(0))
    }

    @Test fun invalidCacheIsAMissAndCanBeReplaced() {
        val cache = GalleryCache(temp.root, "one")
        cache.write(route, sample)
        val file = temp.root.walk().single(File::isFile)
        file.writeText("{")
        assertNull(cache.read(route))
        cache.write(route, sample)
        assertEquals(sample, cache.read(route))
    }
}
