package com.pianke.app

import android.app.Application
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.painter.BitmapPainter
import com.google.gson.Gson

internal object Edition {
    const val hasExamples = false
    const val mockAuth = false
    @Composable fun LibraryButton(vm: PianKe) = Unit
    @Composable fun LibraryOption(vm: PianKe) = Unit
    fun trimImages() = Unit
    fun demoVideos(film: Film): List<FilmVideo> = emptyList()
    fun exampleLibrary(app: Application,gson: Gson) = Library()
    @Composable fun exampleBitmap(source: String): ImageBitmap? = null
    @Composable
    fun examplePainter(source: String): BitmapPainter? = null
}
