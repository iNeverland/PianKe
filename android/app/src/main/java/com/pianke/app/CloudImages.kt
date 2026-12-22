package com.pianke.app

import android.content.Context
import coil.ImageLoader
import coil.imageLoader
import coil.request.ImageRequest
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response
import java.io.IOException

enum class ArtSize { Preview, Backdrop, Original }

internal val Film.backdropSize get() = if (backdrop == poster) ArtSize.Preview else ArtSize.Backdrop

// PocketBase supports different thumbnails per field. Movie backdrops share
// the poster's collection but have no configured thumbnail.
internal fun imageUrl(source: String, size: ArtSize): HttpUrl? {
    val url = source.toHttpUrlOrNull() ?: return null
    if (!url.toString().startsWith("$PB/files/") || url.query != null || url.fragment != null) return null
    val path = url.pathSegments
    if (path.size != 5 || path.any { it.isBlank() }) return null
    val thumb = when (path[2]) {
        "movies" -> if (size == ArtSize.Preview) "300x450" else null
        "screenshots" -> if (size != ArtSize.Original) "500x281" else null
        "users" -> "160x160"
        else -> return null
    }
    return if (thumb == null) url else url.newBuilder().addQueryParameter("thumb",thumb).build()
}

internal fun imageKey(owner: String, url: HttpUrl) = "pb:$owner:$url"

// Decode extra detail for zooming without loading arbitrarily large originals.
internal fun ImageRequest.Builder.viewerSize() = size(2560,2560).scale(coil.size.Scale.FIT)
    .precision(coil.size.Precision.INEXACT)

internal fun imageRequest(context: Context, cloud: Cloud, source: String, size: ArtSize): ImageRequest? {
    val url = imageUrl(source,size) ?: return null
    val key = imageKey(cloud.id,url)
    return ImageRequest.Builder(context)
        .data(url.toString())
        .memoryCacheKey(key)
        .diskCacheKey(key)
        .tag(Cloud::class.java,cloud)
        .apply {
            if (size == ArtSize.Original) {
                viewerSize()
                imageUrl(source,ArtSize.Preview)?.let { placeholderMemoryCacheKey(imageKey(cloud.id,it)) }
            }
        }.build()
}

// Coil checks both caches before calling OkHttp. Only a miss needs a file
// token, and the short-lived credential never becomes part of a cache key.
internal class FileAuthorization(private val tokenFor: (Cloud) -> String) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val cloud = request.tag(Cloud::class.java) ?: throw IOException("Missing file session")
        if (!request.url.toString().startsWith("$PB/files/")) throw IOException("Invalid file host")
        val token = try {
            tokenFor(cloud)
        } catch (e: Exception) {
            throw IOException("Cannot authorize file request",e)
        }
        val url = request.url.newBuilder().addQueryParameter("token",token).build()
        return chain.proceed(request.newBuilder().url(url).build())
    }
}

internal fun cloudImageLoader(context: Context): ImageLoader = context.imageLoader.newBuilder()
    .okHttpClient(client.newBuilder().addInterceptor(FileAuthorization(Cloud::fileToken)).build())
    // PocketBase gives replaced files new names. Reuse immutable files offline
    // in Coil's bounded app-private cache without network revalidation.
    .respectCacheHeaders(false)
    .build()
