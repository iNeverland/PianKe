package com.pianke.app

import android.os.SystemClock
import androidx.compose.runtime.mutableStateMapOf
import coil.ImageLoader
import coil.network.HttpException
import coil.request.CachePolicy
import coil.request.ErrorResult
import coil.request.ImageRequest
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.File

// Runs in the view model's main scope. A library switch cancels both background
// work and foreground misses. Network, disk reads and image decoding stay off UI.
internal class DetailPreloader(private val vm: PianKe, parent: CoroutineScope) {
    private val scope = CoroutineScope(parent.coroutineContext + SupervisorJob(parent.coroutineContext.job))
    private val cache = GalleryCache(File(vm.app.cacheDir, "galleries-v1"), vm.mode + "|" + vm.api.catalogBase)
    private val entries = mutableStateMapOf<String, CachedGallery>()
    private val locks = mutableMapOf<String, Mutex>()
    private var warming: Job? = null

    fun gallery(route: String) = entries[route]?.value
    fun close() = scope.cancel()

    // The proxy counts images and metadata together (60/minute). Leave capacity
    // for foreground browsing, which never waits behind the background queue.
    private val gate = Mutex()
    private var burst = 8
    private var nextRequest = 0L
    private suspend fun backgroundSlot() = gate.withLock {
        if (burst > 0) burst--
        else while (true) {
            val wait = nextRequest - SystemClock.elapsedRealtime()
            if (wait <= 0) break
            delay(wait)
        }
        nextRequest = SystemClock.elapsedRealtime() + 1500L
    }

    private fun pauseBackground() {
        burst = 0
        nextRequest = SystemClock.elapsedRealtime() + 60_000L
    }

    fun load(film: Film) {
        if (film.mediaRoute == null) return
        scope.launch { resolve(film, background = false) }
    }

    private suspend fun resolve(film: Film, background: Boolean, retryMissing: Boolean = false) {
        val route = film.mediaRoute ?: return
        val lock = locks.getOrPut(route) { Mutex() }
        if (!background && route !in entries) lock.withLock {
            if (route !in entries) withContext(Dispatchers.IO) { cache.read(route) }?.let { entries[route] = it }
        }
        val before = entries[route]
        if (!vm.api.paired || before?.fresh(System.currentTimeMillis(), retryMissing) == true) return
        if (background) backgroundSlot()
        lock.withLock {
            if (entries[route] !== before) return
            try {
                val data = withContext(Dispatchers.IO) { vm.api.gallery(film) }
                val entry = CachedGallery(data, System.currentTimeMillis())
                entries[route] = entry
                withContext(Dispatchers.IO) { cache.write(route, entry) }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                // Errors never replace previously saved data with an empty result.
                if (e is ApiError && e.status == 429) pauseBackground()
            }
        }
    }

    fun warm(db: Library, retryMissing: Boolean = false, onlyIfIdle: Boolean = false) {
        if (onlyIfIdle && warming?.isActive == true) return
        warming?.cancel()
        val cloud = vm.session
        warming = scope.launch {
            val films = withContext(Dispatchers.Default) {
                db.films.sortedByDescending { it.updated.ifBlank { it.added } }
            }
            val routes = films.mapNotNullTo(hashSetOf()) { it.mediaRoute }
            entries.keys.retainAll(routes)
            val seen = hashSetOf<String>()
            val images = Channel<String>(Channel.UNLIMITED)
            val cloudFiles = Channel<Pair<String, ArtSize>>(Channel.UNLIMITED)
            fun queue(source: String, size: ArtSize = ArtSize.Preview) {
                if (source.startsWith("profile:") || source.startsWith("still:")) {
                    if (vm.api.paired && seen.add(source)) images.trySend(source)
                } else if (cloud != null && source.startsWith("https://") && seen.add("$size:$source")) {
                    cloudFiles.trySend(source to size)
                }
            }
            fun queueGallery(film: Film) {
                val gallery = film.galleryWith(film.mediaRoute?.let(::gallery))
                gallery.credits.forEach { queue(it.photo, ArtSize.Backdrop) }
                gallery.stills.forEach { queue(it) }
            }
            // Independent queues keep photos from blocking metadata for the rest of the library.
            launch {
                for (source in images) {
                    val request = vm.api.artwork(source) ?: continue
                    preload(vm.api.posters, request, catalog = true)
                }
            }
            if (cloud != null) launch {
                for ((source, size) in cloudFiles) {
                    val request = imageRequest(vm.app, cloud, source, size) ?: continue
                    preload(vm.cloudImages, request, catalog = false)
                }
            }
            try {
                // Restore the entire index before waiting for the first network miss.
                val missing = routes.filterNot(entries::containsKey)
                val saved = withContext(Dispatchers.IO) {
                    missing.mapNotNull { route -> cache.read(route)?.let { route to it } }
                }
                for ((route, entry) in saved) if (route !in entries) entries[route] = entry
                for ((index, film) in films.withIndex()) {
                    if (index % 32 == 0) yield()
                    queue(film.poster)
                    queue(film.backdrop, film.backdropSize)
                    queueGallery(film)
                }
                db.photos.forEach { queue(it.image) }
                val checked = hashSetOf<String>()
                for (film in films) {
                    ensureActive()
                    val route = film.mediaRoute ?: continue
                    if (checked.add(route)) resolve(film, background = true, retryMissing = retryMissing)
                    queueGallery(film)
                }
            } finally {
                images.close()
                cloudFiles.close()
            }
        }
    }

    @OptIn(coil.annotation.ExperimentalCoilApi::class)
    private suspend fun preload(loader: ImageLoader, request: ImageRequest, catalog: Boolean) {
        try {
            val disk = loader.diskCache ?: return
            val key = request.diskCacheKey ?: return
            val skip = withContext(Dispatchers.IO) {
                // Stop speculative downloads before they can evict a large library on every launch.
                disk.size >= disk.maxSize * 9 / 10 || disk.openSnapshot(key)?.use { true } == true
            }
            if (skip) return
            if (catalog) backgroundSlot()
            // Coil stores the encoded response at its normal URL/key, without
            // filling the memory cache with hundreds of decoded bitmaps.
            val result = loader.execute(request.newBuilder().size(32, 32).memoryCachePolicy(CachePolicy.DISABLED).build())
            if (catalog && result is ErrorResult && (result.throwable as? HttpException)?.response?.code == 429) {
                pauseBackground()
            }
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { /* Best effort. The visible card can retry immediately. */ }
    }
}
