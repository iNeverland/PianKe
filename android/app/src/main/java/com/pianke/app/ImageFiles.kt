package com.pianke.app

import java.io.File
import java.io.InputStream

internal const val AVATAR_LIMIT = 5 * 1024 * 1024
internal const val ART_LIMIT = 20 * 1024 * 1024
internal const val SHOT_LIMIT = 30 * 1024 * 1024

// Only files created by this importer are eligible for collection. A snapshot
// of candidates cannot include images imported after the screen was closed.
internal class ImageFiles(private val root: File) {
    private val folder = File(root, "imported-images")
    private val generated = Regex("[0-9a-f]{15}\\.img")
    private val candidates = java.util.concurrent.ConcurrentHashMap.newKeySet<File>()

    fun copyFrom(input: InputStream, limit: Int): String {
        folder.mkdirs()
        val target = File(folder, newId() + ".img")
        check(target.createNewFile())
        try {
            target.outputStream().buffered().use { stream ->
                val buffer = ByteArray(65536)
                var total = 0
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    total += n
                    if (total > limit) throw UserError("图片不能超过 ${limit / 1048576} MB")
                    stream.write(buffer, 0, n)
                }
                if (total == 0) throw UserError("图片为空，请重新选择")
            }
            candidates.add(target)
            return target.absolutePath
        } catch (error: Throwable) {
            target.delete()
            throw error
        }
    }

    // Run at startup on IO. Older releases used the files directory itself.
    // Defer cleanup if a library has an unfinished atomic write or cannot be read.
    fun recover(avatar: String, pending: String) {
        val files = root.listFiles() ?: return
        if (files.any { it.name.endsWith(".json.bak") || it.name.endsWith(".json.new") }) return
        val old = (files + folder.listFiles().orEmpty()).filter { generated.matches(it.name) &&
            it.lastModified() < System.currentTimeMillis() - 86_400_000L }
        if (old.isEmpty()) return
        val referenced = hashSetOf<String>()
        for (file in files.filter { it.extension == "json" }) {
            file.useLines { lines -> lines.forEach { line ->
                generated.findAll(line).forEach { referenced.add(it.value) }
            } }
        }
        val keep = setOf(avatar, pending)
        for (file in old) {
            if (file.name !in referenced && file.absolutePath !in keep) file.delete()
        }
    }

    fun snapshot(): List<File> = candidates.toList()

    fun collect(snapshot: List<File>, library: Library, avatar: String, pending: String) {
        val keep = hashSetOf(avatar, pending)
        for (film in library.films) {
            keep.add(film.poster)
            keep.add(film.landscape)
            keep.add(film.custom)
            keep.add(film.fallback)
        }
        library.photos.forEach { keep.add(it.image) }
        for (file in snapshot) {
            if (file.absolutePath in keep || file.delete() || !file.exists()) candidates.remove(file)
        }
    }
}
