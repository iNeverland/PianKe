package com.pianke.app

import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.citypulso.pulsoicon.PulsoIcon
import com.citypulso.pulsoicon.PulsoIconSpec
import com.citypulso.pulsoicon.PulsoIcons
import com.citypulso.pulsoicon.icons.*
import com.citypulso.pulsoicon.rememberPulsoIconHandle

@Immutable
class UiIcon private constructor(val spec: PulsoIconSpec, val solid: Boolean = false) {
    companion object {
        val ArrowRight = UiIcon(PulsoIcons.ArrowRight)
        val ArrowUpDown = UiIcon(PulsoIcons.ArrowUpDown)
        val ArrowUpRight = UiIcon(PulsoIcons.ArrowUpRight)
        val BookOpen = UiIcon(PulsoIcons.BookOpen)
        val BookOpenFilled = UiIcon(PulsoIcons.BookOpen, solid = true)
        val Bookmark = UiIcon(PulsoIcons.Bookmark)
        val CalendarDays = UiIcon(PulsoIcons.CalendarDays)
        val CalendarRange = UiIcon(PulsoIcons.CalendarRange)
        val Check = UiIcon(PulsoIcons.Check)
        val ChevronLeft = UiIcon(PulsoIcons.ChevronLeft)
        val ChevronRight = UiIcon(PulsoIcons.ChevronRight)
        val CircleCheck = UiIcon(PulsoIcons.CircleCheck)
        val Clapperboard = UiIcon(PulsoIcons.Clapperboard)
        val ClapperboardFilled = UiIcon(PulsoIcons.Clapperboard, solid = true)
        val Clock = UiIcon(PulsoIcons.Clock)
        val Ellipsis = UiIcon(PulsoIcons.Ellipsis)
        val FileSpreadsheet = UiIcon(PulsoIcons.FileSpreadsheet)
        val Film = UiIcon(PulsoIcons.Film)
        val Heart = UiIcon(PulsoIcons.Heart)
        val History = UiIcon(PulsoIcons.RotateCcwClock)
        val Image = UiIcon(PulsoIcons.Image)
        val ImagePlus = UiIcon(PulsoIcons.ImagePlus)
        val Info = UiIcon(PulsoIcons.Info)
        val LayoutGrid = UiIcon(PulsoIcons.LayoutGrid)
        val LockKeyhole = UiIcon(PulsoIcons.LockKeyhole)
        val Maximize2 = UiIcon(PulsoIcons.Maximize2)
        val Minimize2 = UiIcon(PulsoIcons.Minimize2)
        val Minus = UiIcon(PulsoIcons.Minus)
        val Pause = UiIcon(PulsoIcons.Pause)
        val PenLine = UiIcon(PulsoIcons.PenLine)
        val Pencil = UiIcon(PulsoIcons.Pencil)
        val Pin = UiIcon(PulsoIcons.Pin)
        val PinOff = UiIcon(PulsoIcons.PinOff)
        val Play = UiIcon(PulsoIcons.Play)
        val Plus = UiIcon(PulsoIcons.Plus)
        val RefreshCw = UiIcon(PulsoIcons.RefreshCw)
        val RotateCcw = UiIcon(PulsoIcons.RotateCcw)
        val Search = UiIcon(PulsoIcons.Search)
        val Settings = UiIcon(PulsoIcons.Settings)
        val Share2 = UiIcon(PulsoIcons.Share2)
        val SlidersHorizontal = UiIcon(PulsoIcons.SlidersHorizontal)
        val SquarePen = UiIcon(PulsoIcons.SquarePen)
        val Stamp = UiIcon(PulsoIcons.Stamp)
        val Star = UiIcon(PulsoIcons.Star, solid = true)
        val StarOutline = UiIcon(PulsoIcons.Star)
        val Trash2 = UiIcon(PulsoIcons.Trash)
        val TvMinimalPlay = UiIcon(PulsoIcons.TvMinimalPlay)
        val TvMinimalPlayFilled = UiIcon(PulsoIcons.TvMinimalPlay, solid = true)
        val UserRound = UiIcon(PulsoIcons.UserRound)
        val UserRoundFilled = UiIcon(PulsoIcons.UserRound, solid = true)
        val Volume2 = UiIcon(PulsoIcons.Volume2)
        val X = UiIcon(PulsoIcons.X)
        val ChevronsRight = UiIcon(PulsoIcons.ChevronsRight)
        val ChevronDown = UiIcon(PulsoIcons.ChevronDown)
        val Eye = UiIcon(PulsoIcons.Eye)
        val EyeOff = UiIcon(PulsoIcons.EyeOff)
    }
}

@Composable
internal fun Icon(
    icon: UiIcon,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = LocalContentColor.current
) {
    val handle = rememberPulsoIconHandle()
    PulsoIcon(icon.spec, contentDescription, modifier.pulsoTarget(handle),
        color = tint, solid = icon.solid, handle = handle)
}
