import type { SVGProps } from 'react';
import {
  ArrowDownUp,
  BookOpenText,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  Clock3,
  Download,
  Eye,
  EyeOff,
  Filter,
  Folder,
  House,
  Image,
  Images,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  SquarePen,
  Star,
  Sun,
  Trash2,
  TriangleAlert,
  Tv,
  X,
  Bookmark,
  type LucideIcon,
} from 'lucide-react';

export type AppIconName =
  | 'home' | 'diary' | 'photo' | 'watching' | 'watchlist' | 'stats' | 'settings'
  | 'search' | 'filter' | 'edit' | 'add' | 'sort' | 'folder' | 'star' | 'clock'
  | 'calendar' | 'screen' | 'sun' | 'moon' | 'chevronLeft' | 'chevronRight'
  | 'chevronDown' | 'chevronUp' | 'close' | 'check' | 'image' | 'doubleChevronLeft'
  | 'doubleChevronRight' | 'download' | 'warning' | 'trash' | 'eye' | 'eyeOff';

interface AppIconProps extends SVGProps<SVGSVGElement> {
  name: AppIconName;
  title?: string;
}

const ICONS: Record<AppIconName, LucideIcon> = {
  home: House,
  diary: BookOpenText,
  photo: Images,
  watching: Tv,
  watchlist: Bookmark,
  stats: ChartNoAxesColumnIncreasing,
  settings: Settings,
  search: Search,
  filter: Filter,
  edit: SquarePen,
  add: Plus,
  sort: ArrowDownUp,
  folder: Folder,
  star: Star,
  clock: Clock3,
  calendar: CalendarDays,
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
  warning: TriangleAlert,
  trash: Trash2,
  eye: Eye,
  eyeOff: EyeOff,
};

export default function AppIcon({ name, title, className, ...props }: AppIconProps) {
  const Icon = ICONS[name];

  return (
    <Icon
      {...props}
      className={`app-icon${className ? ` ${className}` : ''}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      focusable="false"
    />
  );
}
