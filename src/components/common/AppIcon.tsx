import type { SVGAttributes } from 'react';
import {
  IconBook,
  IconCalendar,
  IconCamera,
  IconLock,
  IconExport,
  IconCheck,
  IconClockCircle,
  IconClose,
  IconDashboard,
  IconDelete,
  IconDesktop,
  IconDoubleLeft,
  IconDoubleRight,
  IconDown,
  IconDownload,
  IconEdit,
  IconExclamationCircle,
  IconEye,
  IconEyeInvisible,
  IconFilter,
  IconFolder,
  IconFullscreen,
  IconFullscreenExit,
  IconHome,
  IconImage,
  IconLeft,
  IconLiveBroadcast,
  IconMinus,
  IconMoon,
  IconPlus,
  IconRight,
  IconSearch,
  IconSettings,
  IconSort,
  IconStar,
  IconStarFill,
  IconSubscribe,
  IconSun,
  IconUp,
} from '@arco-design/web-react/icon';

const ICONS = {
  home: IconHome,
  diary: IconBook,
  photo: IconImage,
  watching: IconLiveBroadcast,
  watchlist: IconSubscribe,
  stats: IconDashboard,
  settings: IconSettings,
  search: IconSearch,
  filter: IconFilter,
  edit: IconEdit,
  add: IconPlus,
  sort: IconSort,
  folder: IconFolder,
  star: IconStar,
  starFill: IconStarFill,
  clock: IconClockCircle,
  calendar: IconCalendar,
  camera: IconCamera,
  lock: IconLock,
  logout: IconExport,
  screen: IconDesktop,
  sun: IconSun,
  moon: IconMoon,
  chevronLeft: IconLeft,
  chevronRight: IconRight,
  chevronDown: IconDown,
  chevronUp: IconUp,
  close: IconClose,
  check: IconCheck,
  image: IconImage,
  doubleChevronLeft: IconDoubleLeft,
  doubleChevronRight: IconDoubleRight,
  download: IconDownload,
  warning: IconExclamationCircle,
  trash: IconDelete,
  eye: IconEye,
  eyeOff: IconEyeInvisible,
  minimize: IconMinus,
  maximize: IconFullscreen,
  restore: IconFullscreenExit,
};

interface AppIconProps extends SVGAttributes<SVGElement> {
  name: keyof typeof ICONS;
  title?: string;
}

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
