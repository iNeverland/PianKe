package com.pianke.app

import android.app.Application
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.platform.LocalResources
import com.google.gson.Gson
import java.time.LocalDate

internal object Edition {
    const val hasExamples = true
    private val images = mutableMapOf<Int, ImageBitmap>()

    private fun switchLabel(vm: PianKe) = if (vm.sample) "返回本机片库" else "体验示例片库"
    private fun switchLibrary(vm: PianKe) = vm.switch(if (vm.sample) "local" else "sample")

    @Composable
    fun LibraryButton(vm: PianKe) {
        PressTextButton({ switchLibrary(vm) }) {
            androidx.compose.material3.Text(switchLabel(vm))
        }
    }

    @Composable
    fun LibraryOption(vm: PianKe) {
        Option(UiIcon.Clapperboard,switchLabel(vm)) { switchLibrary(vm) }
    }

    @Composable
    fun exampleBitmap(source: String): ImageBitmap? {
        val res = LocalResources.current
        return remember(source) {
            val poster = source.startsWith("p")
            val n = source.drop(2).toIntOrNull() ?: return@remember null
            if (n < 0) return@remember null
            val resource = if (poster) R.drawable.posters else R.drawable.stills
            val atlas = images.getOrPut(resource) { BitmapFactory.decodeResource(res,resource).asImageBitmap() }.asAndroidBitmap()
            val cols = if (poster) 4 else 2
            val x = if (poster) listOf(0,288,590,879,1182) else listOf(0,836,1672)
            val h = atlas.height / if (poster) 3 else 2
            val inset = if (poster) 9 else 3
            val left = x[n%cols] + inset
            val top = h * (n/cols) + 3
            val width = x[n%cols+1] - x[n%cols] - 2*inset
            val height = h - 6
            if (left + width > atlas.width || top + height > atlas.height) return@remember null
            Bitmap.createBitmap(atlas,left,top,width,height).asImageBitmap()
        }
    }

    @Composable
    fun examplePainter(source: String): BitmapPainter? {
        val bitmap = exampleBitmap(source) ?: return null
        return remember(bitmap) { BitmapPainter(bitmap) }
    }

    fun exampleLibrary(app: Application,gson: Gson): Library {
        val films = app.assets.open("sample.json").bufferedReader().use {
            gson.fromJson(it, Array<Film>::class.java).toList()
        }.map { f -> if (f.type != "综艺") f else f.copy(segments = List(10) {
            Segment("第 ${it / 2 + 1} 期", if (it >= 4) "" else if (it % 2 == 0) "上篇" else "下篇")
        }) }
        val photos = listOf("00:32:18", "00:12:04", "00:41:12", "00:17:24").mapIndexed { i,t ->
            Photo(movie = films.first().id, image = "s:$i", ep = listOf(6,3,5,2)[i], stamp = t)
        }
        val logs = listOf(0,1,4,0,2,6,0,4,10,0,7,4,0,8,11).mapIndexed { i,n ->
            val day = LocalDate.now().minusDays(listOf(0L,1,3,5,7,9,11,12,14,16,21,29,35,74,100)[i])
            val ep = listOf(6,0,9,5,0,4,4,8,13,3,0,7,2,0,0)[i]
            Entry(movie = films[n].id, day = day.toString(), time = if (i == 0) "21:36:00" else "20:15:00",
                kind = if (ep > 0) "progress" else "status", text = if (ep > 0) "看到第${ep}集" else FINISHED)
        }
        val records = listOf("海浪声停下的那一刻，终于听清了录音里的那句话。","列车穿过黄昏时，窗户里映出了两个人的笑脸。","沙海的远景很震撼。").mapIndexed { i,s ->
            Entry(movie = films[i].id, day = logs[listOf(3,1,4)[i]].day, stars = if (i == 1) 10 else 8, text = s)
        }
        return Library(films.map { film ->
            film.copy(added = logs.filter { it.movie == film.id }.minOfOrNull { it.day } ?: today())
        }, logs + records, photos)
    }
}
