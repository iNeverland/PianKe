package com.pianke.app

import java.io.IOException
import okhttp3.*
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class UpdateTest {
    @get:Rule val dir = TemporaryFolder()
    private val hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    private val json = """{"versionCode":13,"versionName":"v0.1.4","size":3,"sha256":"$hash",
        "changelog":["修复问题"],"forceUpdate":false,"url":"$UPDATE_BASE/PianKe-v0.1.4.apk"}"""
    private val update = Release.parse(json)
    private fun server(code: Int, bytes: String, range: String? = null, expected: String? = null) =
        OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            assertEquals(expected,request.header("Range"))
            assertEquals("identity",request.header("Accept-Encoding"))
            assertEquals(update.url,request.url.toString())
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(code).message("test")
                .apply { if (range != null) header("Content-Range",range) }
                .body(bytes.toResponseBody()).build()
        }.build()

    @Test fun updatePolicy() {
        assertFalse(update.shouldPrompt(13,0,true))
        assertFalse(update.shouldPrompt(14,0,true))
        assertFalse(update.shouldPrompt(12,13,false))
        assertTrue(update.shouldPrompt(12,13,true))
        assertTrue(update.copy(required = true).shouldPrompt(12,13,false))
        assertTrue(update.shouldPrompt(12,11,false))
    }

    @Test fun rejectsForeignUrlsAndInvalidMetadata() {
        for ((key,value) in listOf("url" to "https://example.org/fake.apk","url" to update.url+"?redirect",
            "size" to 0,"size" to Long.MAX_VALUE,"versionName" to "../foo","sha256" to "not-a-digest")) {
            assertThrows(IllegalArgumentException::class.java) {
                Release.parse(JSONObject(json).put(key,value).toString())
            }
        }
    }

    @Test fun resumesAfterAnInterruptionAndVerifiesHash() {
        val part = dir.newFile()
        assertThrows(IOException::class.java) {
            update.download(server(200,"abc"),part) { if (it > 0) throw IOException("interrupted") }
        }
        part.writeText("a")
        val progress = mutableListOf<Long>()
        update.download(server(206,"bc","bytes 1-2/3","bytes=1-"),part) { progress.add(it) }
        assertEquals(listOf(1L,3L),progress)
        assertEquals("abc",part.readText())
        update.verify(part)
        update.download(server(500,""),part) { fail() }
    }

    @Test fun rangeIgnoredReplacesThePartialFile() {
        val part = dir.newFile().apply { writeText("xx") }
        update.download(server(200,"abc",expected = "bytes=2-"),part) {}
        update.verify(part)
    }

    @Test fun mismatchedRangesAreNotAppended() {
        val part = dir.newFile().apply { writeText("a") }
        assertThrows(IOException::class.java) {
            update.download(server(206,"bc","bytes 0-1/3","bytes=1-"),part) {}
        }
        assertFalse(part.exists())
    }

    @Test fun corruptOrTruncatedPackagesFail() {
        val part = dir.newFile()
        assertThrows(IOException::class.java) { update.download(server(200,"a"),part) {} }
        update.download(server(200,"bad"),part) {}
        assertThrows(UserError::class.java) { update.verify(part) }
    }
}
