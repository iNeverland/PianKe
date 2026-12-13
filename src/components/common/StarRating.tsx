import AppIcon from './AppIcon';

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

  return (
    <div className="rating-choice">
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
              tabIndex={readOnly ? -1 : star === (stars.includes(value) ? value : 2) ? 0 : -1}
              onKeyDown={event => {
                const offset = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1
                  : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                if (!offset || !onChange) return;
                event.preventDefault();
                const next = (stars.indexOf(star) + offset + stars.length) % stars.length;
                onChange(stars[next]);
                event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
              }}
              aria-checked={readOnly ? undefined : value === star}
              aria-hidden={readOnly || undefined}
              disabled={readOnly}
              onClick={event => {
                if (!onChange) return;
                onChange(star);
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                const button = event.currentTarget;
                button.getAnimations().find(animation => animation.id === 'star-pop')?.cancel();
                button.animate(
                  [{ scale: '1' }, { scale: '1.18', offset: 0.38 }, { scale: '1' }],
                  { id: 'star-pop', duration: 220, easing: 'ease-out' },
                );
              }}
              className={`${readOnly ? 'cursor-default' : 'cursor-pointer hover:scale-110'} transition-transform bg-transparent border-none p-0 flex items-center justify-center`}
              style={{ width: hit, height: hit }}
              aria-label={readOnly ? undefined : `${star / 2} 星，${star} 分`}
              title={readOnly ? undefined : star + ' 分'}
            >
              <AppIcon
                name={filled ? 'starFill' : 'star'}
                className={filled ? 'text-star' : 'text-text-muted'}
                style={{ width: size, height: size, transition: 'color 0.2s ease' }}
              />
            </button>
          );
        })}
      </div>
      {!readOnly && <>
        <output className="text-xs text-text-muted">{value ? value + ' 分' : '未评分'}</output>
        {!!value && <button type="button" className="inline-action" aria-label="清空评分" onClick={() => onChange?.(0)}>清空</button>}
      </>}
    </div>
  );
}
