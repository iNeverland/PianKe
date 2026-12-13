import { feedbackMessage } from '@/lib/feedback';
import { getLocalDateStr } from '@shared/utils/date';
import ActionButton from '@/components/common/ActionButton';
import { Input } from '@arco-design/web-react';
import { useEffect, useRef, useState } from 'react';
import Modal from '@/components/common/Modal';
import StarRating from '@/components/common/StarRating';

export interface FinishWatchingData {
  watchDate: string;
  rating: number;
  review: string;
  saveRecord: boolean;
  recordId?: string;
}

interface FinishWatchingModalProps {
  open: boolean;
  movieTitle: string;
  onClose: () => void;
  onComplete: (data: FinishWatchingData) => Promise<void>;
}

export default function FinishWatchingModal({ open, movieTitle, onClose, onComplete }: FinishWatchingModalProps) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submission = useRef<{ key: string; recordId: string } | null>(null);

  useEffect(() => {
    if (open) {
      setError('');
      setRating(0);
      setReview('');
      submission.current = null;
    }
  }, [open]);

  function requestClose() {
    if (submitting) return;
    if ((rating || review.trim()) && !window.confirm('放弃本次评分和短评？')) return;
    onClose();
  }

  async function submit(saveRecord: boolean) {
    setError('');
    setSubmitting(true);
    try {
      let recordId: string | undefined;
      if (saveRecord) {
        const key = JSON.stringify([rating, review]);
        if (submission.current?.key !== key) {
          submission.current = { key, recordId: crypto.randomUUID().replace(/-/g, '').slice(0, 15) };
        }
        recordId = submission.current.recordId;
      }
      await onComplete({ watchDate: getLocalDateStr(), rating: saveRecord ? rating : 0, review: saveRecord ? review : '', saveRecord, recordId });
    } catch (err) {
      setError(feedbackMessage(err instanceof Error && err.message || '保存失败，请稍后重试'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={requestClose} title="标记看完" width="440px">
      <div className="flex flex-col gap-4">
        <div className="text-sm leading-relaxed">
          <span className="text-text-secondary">《{movieTitle}》</span>
          {error
            ? <span role="alert" style={{ color: 'var(--red)' }}>{error}</span>
            : <span className="text-text-secondary">将标记为已看完，多集影视会同步完成全部进度。</span>}
        </div>
        <div>
          <label className="form-label">个人评分（选填）</label>
          <StarRating value={rating} onChange={setRating} size={24} readOnly={submitting} />
        </div>
        <div>
          <label className="form-label" htmlFor="finish-review">短评（选填）</label>
          <Input.TextArea id="finish-review" disabled={submitting}
            value={review}
            onChange={value => setReview(value)}
            rows={3}
            className="review-textarea resize-none"
            placeholder="写下你的感受..."
          />
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <ActionButton onClick={requestClose} className="btn btn-ghost" disabled={submitting}>取消</ActionButton>
          <ActionButton onClick={() => submit(false)} className="btn btn-secondary" disabled={submitting || !!rating || !!review.trim()} title={rating || review.trim() ? "清空评分和短评后可仅标记看完" : undefined}>仅标记看完</ActionButton>
          <ActionButton onClick={() => submit(true)} className="btn btn-primary" disabled={submitting}>
            {submitting ? '保存中...' : '保存记录并看完'}
          </ActionButton>
        </div>
      </div>
    </Modal>
  );
}
