package com.pianke.app

import android.app.Application
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Only the PocketBase session is retained. Account passwords never go to disk. */
class SessionStore(app: Application) {
    private val prefs = app.getSharedPreferences("cloud-session",0)
    private val alias = "com.pianke.session.v1"
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias,null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        return gen.generateKey()
    }
    // Called on IO. Do not finish logout until the session has been removed from disk.
    fun clear() { check(prefs.edit().clear().commit()) }
    fun save(session: Cloud) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key())
        val bytes = cipher.iv + cipher.doFinal(session.serialize().toByteArray())
        check(prefs.edit().putString("account",Base64.encodeToString(bytes,Base64.NO_WRAP)).commit())
    }
    fun read(): Cloud? {
        val encoded = prefs.getString("account",null) ?: return null
        return runCatching {
            val bytes = Base64.decode(encoded,Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes,0,12))
            Cloud.restore(String(cipher.doFinal(bytes,12,bytes.size-12)))
        }.getOrElse { clear(); null }
    }
}
