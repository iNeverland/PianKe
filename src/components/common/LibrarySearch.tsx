import AppIcon from './AppIcon';

export default function LibrarySearch({ value, onChange, label }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <label className="search-bar open library-search">
      <input type="search" aria-label={label} placeholder="搜索片名" value={value}
        onChange={e => onChange(e.target.value)} />
      <AppIcon name="search" className="search-bar-glyph" />
    </label>
  );
}
