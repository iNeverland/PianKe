import { useId, useLayoutEffect, useRef, type SVGAttributes } from 'react';
import type { IconHandle } from 'pulsoicon-react';
import { ArrowUpDown } from 'pulsoicon-react/icons/arrow-up-down';
import { BookOpen } from 'pulsoicon-react/icons/book-open';
import { Bookmark } from 'pulsoicon-react/icons/bookmark';
import { CalendarDays } from 'pulsoicon-react/icons/calendar-days';
import { Camera } from 'pulsoicon-react/icons/camera';
import { ChartColumn } from 'pulsoicon-react/icons/chart-column';
import { Check } from 'pulsoicon-react/icons/check';
import { ChevronDown } from 'pulsoicon-react/icons/chevron-down';
import { ChevronLeft } from 'pulsoicon-react/icons/chevron-left';
import { ChevronRight } from 'pulsoicon-react/icons/chevron-right';
import { ChevronUp } from 'pulsoicon-react/icons/chevron-up';
import { ChevronsLeft } from 'pulsoicon-react/icons/chevrons-left';
import { ChevronsRight } from 'pulsoicon-react/icons/chevrons-right';
import { CircleAlert } from 'pulsoicon-react/icons/circle-alert';
import { Clapperboard } from 'pulsoicon-react/icons/clapperboard';
import { Clock } from 'pulsoicon-react/icons/clock';
import { Download } from 'pulsoicon-react/icons/download';
import { Eye } from 'pulsoicon-react/icons/eye';
import { EyeOff } from 'pulsoicon-react/icons/eye-off';
import { Folder } from 'pulsoicon-react/icons/folder';
import { Image } from 'pulsoicon-react/icons/image';
import { LockKeyhole } from 'pulsoicon-react/icons/lock-keyhole';
import { LogOut } from 'pulsoicon-react/icons/log-out';
import { Maximize2 } from 'pulsoicon-react/icons/maximize-2';
import { Minimize2 } from 'pulsoicon-react/icons/minimize-2';
import { Minus } from 'pulsoicon-react/icons/minus';
import { Monitor } from 'pulsoicon-react/icons/monitor';
import { Moon } from 'pulsoicon-react/icons/moon';
import { Plus } from 'pulsoicon-react/icons/plus';
import { Search } from 'pulsoicon-react/icons/search';
import { Settings } from 'pulsoicon-react/icons/settings';
import { SlidersHorizontal } from 'pulsoicon-react/icons/sliders-horizontal';
import { SquarePen } from 'pulsoicon-react/icons/square-pen';
import { Star } from 'pulsoicon-react/icons/star';
import { Sun } from 'pulsoicon-react/icons/sun';
import { Trash } from 'pulsoicon-react/icons/trash';
import { TvMinimalPlay } from 'pulsoicon-react/icons/tv-minimal-play';
import { X } from 'pulsoicon-react/icons/x';

const ICONS = {
  home: Clapperboard,
  diary: BookOpen,
  photo: Image,
  watching: TvMinimalPlay,
  watchlist: Bookmark,
  stats: ChartColumn,
  settings: Settings,
  search: Search,
  filter: SlidersHorizontal,
  edit: SquarePen,
  add: Plus,
  sort: ArrowUpDown,
  folder: Folder,
  star: Star,
  starFill: Star,
  clock: Clock,
  calendar: CalendarDays,
  camera: Camera,
  lock: LockKeyhole,
  logout: LogOut,
  screen: Monitor,
  sun: Sun,
  moon: Moon,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  close: X,
  check: Check,
  image: Image,
  doubleChevronLeft: ChevronsLeft,
  doubleChevronRight: ChevronsRight,
  download: Download,
  warning: CircleAlert,
  trash: Trash,
  eye: Eye,
  eyeOff: EyeOff,
  minimize: Minus,
  maximize: Maximize2,
  restore: Minimize2,
};

interface AppIconProps extends SVGAttributes<SVGSVGElement> {
  name: keyof typeof ICONS;
  title?: string;
}

export default function AppIcon({ name, title, className, id, ...props }: AppIconProps) {
  const Icon = ICONS[name];
  const handle = useRef<IconHandle>(null);
  const uid = useId();
  const svgId = id ?? uid;

  // Only activate on click, including keyboard activation of the enclosing button.
  useLayoutEffect(() => {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    const control = svg.closest(
      'button, a, label, summary, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], [role="link"], [data-icon-trigger]',
    ) ?? svg;
    // Let React replace stateful glyphs (eye, rating, maximize) before playing.
    const replay = () => { requestAnimationFrame(() => { void handle.current?.startAnimation(); }); };
    control.addEventListener('click', replay);
    return () => control.removeEventListener('click', replay);
  }, [svgId, Icon]);

  return (
    <Icon
      {...props}
      id={svgId}
      ref={handle}
      autoAnimated={false}
      size="1em"
      solid={name === 'starFill'}
      className={`app-icon${className ? ` ${className}` : ''}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      focusable="false"
    />
  );
}
