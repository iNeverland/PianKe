package com.pianke.app

import java.io.IOException
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test

class CloudImagesTest {
    private val poster = "$PB/files/movies/film/poster.jpg"
    private val shot = "$PB/files/screenshots/shot/image.png"

    @Test fun requestsOnlyConfiguredThumbs() {
        assertEquals("$poster?thumb=300x450",imageUrl(poster,ArtSize.Preview).toString())
        assertEquals("$shot?thumb=500x281",imageUrl(shot,ArtSize.Preview).toString())
        assertEquals(shot,imageUrl(shot,ArtSize.Original).toString())
        assertEquals("160x160",imageUrl("$PB/files/users/id/avatar.png",ArtSize.Preview)?.queryParameter("thumb"))
    }

    @Test fun backdropUsesTheCorrectFileField() {
        val film = Film(poster = poster)
        assertEquals(ArtSize.Preview,film.backdropSize)
        val fallback = film.copy(fallback = shot)
        assertEquals(imageUrl(shot,ArtSize.Preview),imageUrl(fallback.backdrop,fallback.backdropSize))
        val wide = film.copy(landscape = "$PB/files/movies/film/wide.jpg")
        assertEquals(wide.landscape,imageUrl(wide.backdrop,wide.backdropSize).toString())
    }

    @Test fun cacheSeparatesAccountsFilesAndSizes() {
        val preview = imageUrl(shot,ArtSize.Preview)!!
        val key = imageKey("one",preview)
        assertNotEquals(key,imageKey("two",preview))
        assertNotEquals(key,imageKey("one",imageUrl(shot,ArtSize.Original)!!))
        assertNotEquals(key,imageKey("one",imageUrl(shot.replace("image","new"),ArtSize.Preview)!!))
        assertNull(imageUrl("$shot?token=stale",ArtSize.Preview))
        assertNull(imageUrl("https://example.org/api/files/movies/id/p.jpg",ArtSize.Preview))
        assertNull(imageUrl("$PB/files/../users/id/a.jpg",ArtSize.Preview))
    }

    @Test fun signsOnlyPocketBaseFilesAndKeepsTheThumbnailParameter() {
        val cloud = Cloud("user","session","","","")
        var calls = 0
        val http = OkHttpClient.Builder().addInterceptor(FileAuthorization {
            calls++
            assertSame(cloud,it)
            "short+lived"
        }).addInterceptor { chain ->
            val request = chain.request()
            assertEquals("500x281",request.url.queryParameter("thumb"))
            assertEquals("short+lived",request.url.queryParameter("token"))
            Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200)
                .message("OK").body("".toResponseBody()).build()
        }.build()
        val request = Request.Builder().url(imageUrl(shot,ArtSize.Preview)!!).tag(Cloud::class.java,cloud).build()
        http.newCall(request).execute().close()
        assertNull(request.url.queryParameter("token"))
        assertThrows(IOException::class.java) {
            http.newCall(request.newBuilder().url("https://example.org/api/files/movies/id/p.jpg").build()).execute()
        }
        assertEquals(1,calls)
    }
}
