package com.pianke.app

import android.content.Intent
import androidx.core.net.toUri
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.util.Locale

@Composable
internal fun UpdateDialog(updates: AppUpdates) {
    val update = updates.release ?: return
    val context = LocalContext.current
    fun message(text: String) = Toast.makeText(context,text,Toast.LENGTH_SHORT).show()
    fun install() {
        try {
            updates.installIntent()?.let { context.startActivity(it) }
        } catch (_: Exception) { message("无法打开系统安装程序，请检查安装权限") }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (context.packageManager.canRequestPackageInstalls()) install()
        else message("请允许片刻安装应用后再试")
    }
    UpdateDialogContent(
        update, updates.downloading, updates.progress, updates.ready, updates.error, updates.checking,
        onDismiss = { updates.dismiss(it) }, onPause = { updates.pause() }, onDownload = { updates.startDownload() },
        onInstall = {
            if (context.packageManager.canRequestPackageInstalls()) install()
            else try {
                permission.launch(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    "package:${context.packageName}".toUri()))
            } catch (_: Exception) { install() }
        }
    )
}

@Composable
internal fun UpdateDialogContent(
    update: Release, downloading: Boolean, progress: Int, ready: Boolean, error: String, checking: Boolean,
    onDismiss: (Boolean) -> Unit, onPause: () -> Unit, onDownload: () -> Unit, onInstall: () -> Unit
) {
    val context = LocalContext.current
    AlertDialog(onDismissRequest = { onDismiss(false) },shape = round,containerColor = dialogPaper,
        title = {
            GlassWindow()
            Label(if (update.required) "需要更新片刻" else "发现新版本",20,bold = true)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val size = String.format(Locale.ROOT,"%.1f MB",update.size / 1048576.0)
                Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Label(BuildConfig.VERSION_NAME,14,muted)
                    Icon(UiIcon.ArrowRight, null, Modifier.size(16.dp), muted)
                    Label("${update.version}    ·    $size",14,muted)
                }
                Column(Modifier.heightIn(max = 190.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    update.notes.forEach { Label("·  $it",14,lines = Int.MAX_VALUE) }
                }
                when {
                    downloading -> {
                        LinearProgressIndicator(progress = { progress / 100f },
                            modifier = Modifier.fillMaxWidth(),color = brandOrange,trackColor = soft)
                        Label(if (progress == 100) "正在校验安装包…" else "正在下载  ${progress}%",13,muted)
                    }
                    ready -> Label("安装包已校验，安装时请按系统提示确认。",13,muted,lines = 3)
                    error.isNotBlank() -> Label(error,13,muted,lines = 3)
                }
                if (update.required) Label("此版本需要更新后才能继续使用。",13,muted,lines = 2)
            }
        },
        dismissButton = {
            if (update.required) {
                PressTextButton({ (context as? ComponentActivity)?.finish() }) { Label("退出",14,muted) }
            } else {
                if (!downloading) PressTextButton({ onDismiss(true) }) { Label("跳过此版",13,muted) }
                PressTextButton({ onDismiss(false) }) {
                    Label(if (downloading) "后台下载" else "稍后提醒",14,muted)
                }
            }
        },
        confirmButton = {
            when {
                downloading -> PressTextButton({ onPause() }) { Label("暂停",14,accentText) }
                ready -> Action("立即安装", action = onInstall)
                else -> Action(if (error.isBlank()) "立即更新" else "继续下载",
                    enabled = !checking) { onDownload() }
            }
        })
}
