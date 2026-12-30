package com.pianke.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp

// Android Studio and the Storybook capture task run the same application composables.
class DesignPreviewActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val scene = intent.getStringExtra("scene") ?: "controls"
        val dark = intent.getBooleanExtra("dark", false)
        setContent { DesignPreview(scene, dark) }
    }
}

@Preview(name = "浅色", group = "片刻", widthDp = 390)
@Preview(name = "大字号", group = "片刻", widthDp = 320, fontScale = 1.4f)
@Composable
private fun LightPreview() = DesignPreview("controls", false)

@Preview(name = "深色", group = "片刻", widthDp = 390)
@Composable
private fun DarkPreview() = DesignPreview("controls", true)

@Preview(name = "片库", group = "片刻", widthDp = 390, heightDp = 800)
@Composable
private fun LibraryPreview() = DesignPreview("library", false)

@Preview(name = "排序", group = "片刻", widthDp = 390, heightDp = 800)
@Composable
private fun SortPreview() = DesignPreview("sort", false)

@Preview(name = "更新", group = "片刻", widthDp = 390, heightDp = 800)
@Composable
private fun DialogPreview() = DesignPreview("dialog", false)

@Preview(name = "空片库", group = "片刻", widthDp = 390, heightDp = 800)
@Composable
private fun EmptyPreview() = DesignPreview("empty", false)

@Composable
private fun DesignPreview(scene: String, dark: Boolean) {
    PianKeTheme(if (dark) DarkCinemaColors else LightCinemaColors) {
        var title by remember { mutableStateOf("") }
        var index by remember { mutableIntStateOf(0) }
        var checked by remember { mutableStateOf(true) }
        var overlay by remember { mutableStateOf(scene) }
        var search by remember { mutableStateOf("") }
        var sort by remember { mutableIntStateOf(0) }
        val film = remember { Film(title = "远方来信", type = "剧集", status = "在看", ep = 3, total = 12) }
        Surface(Modifier.fillMaxSize()) {
            if (scene == "controls") {
                Column(Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(horizontal = pageMargin),
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Bar("影片详情", onBack = {})
                    Field("标题 *", title) { title = it }
                    Segments(states, index) { index = it }
                    Action("添加影片", icon = UiIcon.Plus) { title = "" }
                    WifiDownloadSetting(checked) { checked = it }
                    Option(UiIcon.Bookmark, "想看清单") {}
                    Option(UiIcon.BookOpen, "观影日记") {}
                    Option(UiIcon.Settings, "设置") {}
                }
            } else {
                Layered({
                    if (scene == "empty") HomeEmptyLibrary {}
                    else Column(Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = pageMargin),
                        verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        TabHeader("我的影院") { Tool(UiIcon.ArrowUpDown, "排序") { overlay = "sort" } }
                        SearchField("搜索影片", search) { search = it }
                        Heading("最近观看")
                        HomeRecentCard(film, film.backdrop) {}
                    }
                }) {
                    DockShade()
                    HomeTabDock(index, dark, onTab = { index = it }, onAdd = {})
                }
            }
            if (overlay == "sort") {
                SortSheet(homeSortLabels, sort, onDismiss = { overlay = "" }) { sort = it }
            }
            if (overlay == "dialog") {
                val release = Release(0, "预览版本", 16L * 1048576, "", listOf("优化片库加载和观影记录体验"), false)
                UpdateDialogContent(release, downloading = false, progress = 0, ready = false, error = "", checking = false,
                    onDismiss = { overlay = "" }, onPause = {}, onDownload = {}, onInstall = {})
            }
        }
    }
}
