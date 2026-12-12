import { cloudApi } from '@/lib/cloudApi';
import { useEffect, useState } from 'react';
import { useInView } from '@/hooks/useInView';
import AppIcon from './AppIcon';

interface Props {
  filename: string;
  alt: string;
  className?: string;
}

/** 仅在即将进入可视区域时获取单张截图缩略图。 */
export default function ScreenshotThumbnail({ filename, alt, className }: Props) {
  const { ref, inView } = useInView<HTMLDivElement>('160px');
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!inView) return;
    let active = true;
    setSrc(null);
    setFailed(false);
    cloudApi.movie.getScreenshotThumbnail(filename)
      .then((url) => {
        if (!active) return;
        setSrc(url);
        setFailed(!url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [filename, inView]);

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center text-text-muted">
      {src ? (
        <img src={src} alt={alt} className={className} loading="lazy" decoding="async" onError={() => {
          setSrc(null);
          setFailed(true);
        }} />
      ) : (
        <AppIcon name="image" className={failed ? 'w-8 h-8 opacity-50' : 'w-8 h-8 animate-pulse'} title={failed ? '图片加载失败' : '图片加载中'} />
      )}
    </div>
  );
}
