package com.pianke.app

import java.io.File
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

internal data class CachedGallery(val value: Gallery, val saved: Long) {
    fun fresh(now: Long, retryMissing: Boolean = false): Boolean {
        val missing = value.stills.isEmpty() || value.credits.isEmpty()
        if (missing && retryMissing) return false
        val lifetime = if (missing) TimeUnit.HOURS.toMillis(6) else TimeUnit.DAYS.toMillis(7)
        return now - saved in 0 until lifetime
    }
}

// Only the proxy response is cached here. Never persist file tickets or the
// merged, account-specific cast list. Keep the season in the key.
internal class GalleryCache(root: File, owner: String) {
    private val folder = File(root, UUID.nameUUIDFromBytes(owner.toByteArray()).toString())
    private fun file(route: String) = File(folder, UUID.nameUUIDFromBytes(route.toByteArray()).toString())

    fun read(route: String): CachedGallery? = try {
        val target = file(route)
        if (!target.isFile || target.length() !in 1..512_000L) null else {
            val raw = JSONObject(target.readText())
            raw.getJSONArray("credits")
            raw.getJSONArray("stills")
            CachedGallery(raw.gallery(), raw.getLong("saved"))
        }
    } catch (_: Exception) { null }

    fun write(route: String, entry: CachedGallery) {
        val credits = JSONArray()
        for (person in entry.value.credits) {
            credits.put(JSONObject().put("name", person.name).put("role", person.role)
                .put("profile", person.photo.removePrefix("profile:").takeIf(catalogPath::matches).orEmpty()))
        }
        val stills = JSONArray(entry.value.stills.map { it.removePrefix("still:") })
        val json = JSONObject().put("credits", credits).put("stills", stills).put("saved", entry.saved)
        folder.mkdirs()
        val tmp = File.createTempFile("gallery", ".tmp", folder)
        try {
            tmp.writeText(json.toString())
            val target = file(route).toPath()
            try {
                Files.move(tmp.toPath(), target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(tmp.toPath(), target, StandardCopyOption.REPLACE_EXISTING)
            }
        } finally { tmp.delete() }
    }
}
