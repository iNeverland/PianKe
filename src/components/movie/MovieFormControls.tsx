import { Input } from '@arco-design/web-react';
import ActionButton from '../common/ActionButton';
import AppIcon from '../common/AppIcon';
import Modal from '../common/Modal';

export function MovieTitleField({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  return (
    <div>
      <label className="form-label" htmlFor="form-title">标题 *</label>
      <Input id="form-title" type="text" value={value} onChange={onChange} className="form-input" placeholder="例如，星际穿越" />
    </div>
  );
}

export function EpisodeToggle({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={checked} className="text-action flex items-center gap-2 cursor-pointer select-none" onClick={onToggle}>
      <div className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${checked ? 'bg-accent border-accent' : 'border-border'}`}>
        {checked && (
          <AppIcon name="check" className="w-2.5 h-2.5" />
        )}
      </div>
      按集记录进度
    </button>
  );
}

export function DiscardMovieDialog({ saving, onCancel, onDiscard }: {
  saving: boolean;
  onCancel: () => void;
  onDiscard: () => void;
}) {
  return (
    <Modal open title="放弃未保存的修改？" onClose={onCancel} width="380px">
      <p className="text-sm text-text-secondary mb-5">离开后，本次填写的内容将丢失。</p>
      <div className="flex gap-3 justify-end">
        <ActionButton onClick={onCancel} className="btn btn-secondary">继续编辑</ActionButton>
        <ActionButton onClick={onDiscard} disabled={saving} className="btn btn-danger">放弃修改</ActionButton>
      </div>
    </Modal>
  );
}
