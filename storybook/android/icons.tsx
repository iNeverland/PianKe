import { ArrowRight } from 'pulsoicon-react/icons/arrow-right'
import { ArrowUpDown } from 'pulsoicon-react/icons/arrow-up-down'
import { BookOpen } from 'pulsoicon-react/icons/book-open'
import { Bookmark } from 'pulsoicon-react/icons/bookmark'
import { Check } from 'pulsoicon-react/icons/check'
import { ChevronLeft } from 'pulsoicon-react/icons/chevron-left'
import { ChevronRight } from 'pulsoicon-react/icons/chevron-right'
import { Clapperboard } from 'pulsoicon-react/icons/clapperboard'
import { Film } from 'pulsoicon-react/icons/film'
import { Plus } from 'pulsoicon-react/icons/plus'
import { Search } from 'pulsoicon-react/icons/search'
import { Settings } from 'pulsoicon-react/icons/settings'
import { TvMinimalPlay } from 'pulsoicon-react/icons/tv-minimal-play'
import { UserRound } from 'pulsoicon-react/icons/user-round'
import { X } from 'pulsoicon-react/icons/x'

// Same Pulso glyph family as the Android and desktop implementations. Solid is the
// selected-tab treatment used by HomeTabDock; icons stay decorative beside visible text.
const ICONS = {
  arrowRight: ArrowRight,
  arrowUpDown: ArrowUpDown,
  bookOpen: BookOpen,
  bookmark: Bookmark,
  check: Check,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  clapperboard: Clapperboard,
  film: Film,
  plus: Plus,
  search: Search,
  settings: Settings,
  tvMinimalPlay: TvMinimalPlay,
  userRound: UserRound,
  x: X,
} as const

export type AndroidIconName = keyof typeof ICONS

export function AndroidIcon({
  name,
  size = '1em',
  solid = false,
  className,
}: {
  name: AndroidIconName
  size?: number | string
  solid?: boolean
  className?: string
}) {
  const Icon = ICONS[name]
  return (
    <Icon
      animated={false}
      size={size}
      solid={solid}
      aria-hidden="true"
      focusable="false"
      className={className ? 'ak-icon ' + className : 'ak-icon'}
    />
  )
}
