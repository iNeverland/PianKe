import type { HomePosterCorners } from '@/lib/homePosterCorners';

export default function PosterCornerSetting({ value, onChange }: {
  value: HomePosterCorners;
  onChange: (corners: HomePosterCorners) => void;
}) {
  return (
    <div className="settings-row">
      <div>
        <div className="settings-row-label" id="poster-corners-label">首页海报样式</div>
        <div className="settings-row-desc">应用于「最近观看」和「全部影视」</div>
      </div>
      <div className="theme-switcher" role="radiogroup" aria-labelledby="poster-corners-label">
        {(['rounded', 'square'] as const).map((corners) => (
          <label key={corners} className={`theme-option${value === corners ? ' active' : ''}`}>
            <input
              className="sr-only"
              type="radio"
              name="home-poster-corners"
              value={corners}
              checked={value === corners}
              onChange={() => onChange(corners)}
            />
            <span className={`poster-corner-icon ${corners}`} aria-hidden="true" />
            <span className="control-text">{corners === 'rounded' ? '圆角' : '直角'}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
