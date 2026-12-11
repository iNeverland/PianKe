import { Star } from 'lucide-react';

interface StarRatingProps {
  value: number; // 0 / 2 / 4 / 6 / 8 / 10，每颗星 2 分
  onChange?: (value: number) => void;
  size?: number;
  readOnly?: boolean;
}

export default function StarRating({ value, onChange, size = 20, readOnly = false }: StarRatingProps) {
  // 5 颗星，分别对应 2/4/6/8/10 分
  const stars = [2, 4, 6, 8, 10];
  // 可交互时命中区扩到 ≥44×44（HIG 触控热区），图标本身仍是 size；只读展示保持紧凑
  const hit = readOnly ? size : Math.max(44, size);

  // star-pop 关键帧定义在 index.css（原先在 render 期间往 head 注入 <style>，
  // 属于渲染期副作用，且会让 CSP 的 style-src 收不紧）。

  return (
    <div
      className="flex items-center gap-1"
      role={readOnly ? 'img' : 'radiogroup'}
      aria-label={readOnly ? `评分 ${value ? value / 2 : 0} 星` : '选择评分'}
    >
      {stars.map((star) => {
        const filled = star <= value;

        return (
          <button
            key={star}
            type="button"
            role={readOnly ? undefined : 'radio'}
            aria-checked={readOnly ? undefined : value === star}
            aria-hidden={readOnly || undefined}
            disabled={readOnly}
            onClick={() => {
              if (onChange) {
                onChange(star);
                // Trigger pop animation on the clicked star via ref animation
                const btn = document.activeElement as HTMLElement;
                if (btn) {
                  btn.style.animation = 'none';
                  btn.offsetHeight; // force reflow
                  btn.style.animation = 'star-pop 0.35s ease';
                }
              }
            }}
            className={`${readOnly ? 'cursor-default' : 'cursor-pointer hover:scale-110'} transition-transform bg-transparent border-none p-0 flex items-center justify-center`}
            style={{ width: hit, height: hit }}
            aria-label={readOnly ? undefined : `${star / 2} 星`}
          >
            <Star
              width={size}
              height={size}
              className={filled ? 'text-star' : 'text-muted'}
              style={{ transition: 'color 0.2s ease' }}
              fill={filled ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}
