package com.pianke.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Shared floating treatment for modal sheets. Only the outer geometry differs
 * from the original Material sheets: a small gap around the card and rounded
 * corners on all sides. Each sheet keeps its existing content and interactions.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PianKeSheet(
    onDismissRequest: () -> Unit,
    sheetState: SheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    handleWidth: Dp = 40.dp,
    handleTop: Dp = 10.dp,
    handleBottom: Dp = 4.dp,
    backgroundColor: Color? = null,
    cornerRadius: Dp = 16.dp,
    blurWindow: Boolean = true,
    content: @Composable ColumnScope.() -> Unit
) {
    val density = LocalDensity.current
    val navigationInset = with(density) { WindowInsets.navigationBars.getBottom(density).toDp() }
    // Same total bottom gap as the floating home tab dock: max(nav inset, 24dp).
    val bottomGap = maxOf(0.dp, 24.dp - navigationInset)
    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        sheetState = sheetState,
        shape = RectangleShape,
        containerColor = Color.Transparent,
        contentColor = MaterialTheme.colorScheme.onSurface,
        tonalElevation = 0.dp,
        scrimColor = modalShade,
        dragHandle = null,
        contentWindowInsets = { WindowInsets(0, 0, 0, 0) }
    ) {
        if (blurWindow) GlassWindow()
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding()
                .padding(start = 12.dp, end = 12.dp, bottom = bottomGap)
                .clip(RoundedCornerShape(cornerRadius)).background(backgroundColor ?: dialogPaper)
        ) {
            Box(
                Modifier.fillMaxWidth().padding(top = handleTop, bottom = handleBottom),
                contentAlignment = Alignment.Center
            ) {
                Box(Modifier.size(handleWidth, 4.dp).clip(CircleShape).background(line))
            }
            Column(Modifier.fillMaxWidth(), content = content)
        }
    }
}
