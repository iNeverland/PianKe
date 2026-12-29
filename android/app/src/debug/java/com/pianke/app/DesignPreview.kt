package com.pianke.app

import androidx.compose.foundation.layout.*
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp

// Pure preview state, no account, network, or Activity lifecycle.
@Preview(name = "Light", group = "PianKe", widthDp = 390)
@Preview(name = "Large text", group = "PianKe", widthDp = 320, fontScale = 1.4f)
@Composable
private fun LightPreview() = ControlsPreview(false)

@Preview(name = "Dark", group = "PianKe", widthDp = 390)
@Composable
private fun DarkPreview() = ControlsPreview(true)

@Composable
private fun ControlsPreview(dark: Boolean) {
    PianKeTheme(if (dark) DarkCinemaColors else LightCinemaColors) {
        var title by remember { mutableStateOf("") }
        var index by remember { mutableIntStateOf(0) }
        var checked by remember { mutableStateOf(false) }
        Surface {
            Column(Modifier.fillMaxWidth().padding(pageMargin), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                TabHeader("我的影院") { Tool(UiIcon.Search, "搜索") {} }
                SearchField("搜索影片", title) { title = it }
                Segments(listOf("想看", "在看", "看过"), index) { index = it }
                Field("标题 *", title) { title = it }
                Action("添加影片", enabled = title.isNotBlank()) { title = "" }
                PressTextButton(onClick = { title = "" }) { Label("清空") }
                Switch(checked = checked, onCheckedChange = { checked = it })
            }
        }
    }
}
