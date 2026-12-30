import ActionButton from '../common/ActionButton';

export default function PinButton({ isPinned, onToggle }: { isPinned: boolean; onToggle: () => void }) {
  return (
    <ActionButton
      onClick={onToggle}
      className="quick-action-btn pin-toggle" aria-pressed={isPinned}
      title={isPinned ? '取消置顶' : '置顶'}
    >
      {isPinned ? '已置顶' : '置顶'}
    </ActionButton>
  );
}
