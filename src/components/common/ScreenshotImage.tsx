import { cloudApi } from '@/lib/cloudApi';
import { useState, useEffect } from 'react';
import ZoomableImage from './ZoomableImage';

interface Props {
  filename: string;
}

/** 灯箱大图：仅在用户打开灯箱后请求原图，支持滚轮缩放与拖拽平移。 */
export default function ScreenshotImage({ filename }: Props) {
  const [fullSrc, setFullSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFullSrc(null);
    setFailed(false);
    cloudApi.movie.getScreenshot(filename)
      .then((url) => {
        if (!active) return;
        setFullSrc(url);
        setFailed(!url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [filename]);

  if (!fullSrc) {
    return <div className="w-[min(90vw,960px)] h-[min(85vh,540px)] flex items-center justify-center text-white/70">{failed ? '图片加载失败' : '正在加载图片...'}</div>;
  }

  return (
    <ZoomableImage
      src={fullSrc}
      alt=""
    />
  );
}
