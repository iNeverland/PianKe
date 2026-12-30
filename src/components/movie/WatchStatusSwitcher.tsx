import type { Progress, WatchStatus } from '@shared/types/index';
import ActionButton from '../common/ActionButton';

const statusConfig: Record<WatchStatus, { label: string; cls: string }> = {
  '在看': { label: '追剧中', cls: 'active-watching' },
  '已看完': { label: '已看完', cls: 'active-watched' },
  '想看': { label: '想看', cls: 'active-want' },
};

export default function WatchStatusSwitcher({ status, progress, onChange }: {
  status: WatchStatus;
  progress?: Progress | null;
  onChange: (value: WatchStatus) => void;
}) {
  return (
    <div className="detail-status-switcher">
      {(['在看', '已看完', '想看'] as const).map((s) => (
        <ActionButton
          key={s}
          type="button"
          aria-pressed={status === s}
          onClick={() => onChange(s)}
          className={`status-btn${status === s ? ` ${statusConfig[s].cls}` : ''}`}
        >
          {statusConfig[s].label}
        </ActionButton>
      ))}
      {status === '在看' && !!progress?.totalEpisodes && (
        <span className="text-xs text-text-secondary">已看 {progress.episode} / {progress.totalEpisodes} 集</span>
      )}
    </div>
  );
}
