/**
 * 通用图片缩放压缩：使用 Canvas 将超长边缩放到 maxEdge 以内并输出 JPEG Blob。
 * 当原图已经足够小且无需缩放时返回 null，由调用方决定是否保留原图或转换格式。
 */
export async function resizeImageSourceToJpeg(
  source: Blob | string,
  maxEdge: number,
  quality: number,
): Promise<Blob | null> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('decode failed'));
      image.src = objectUrl ?? (source as string);
    });
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale >= 1) return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  } catch {
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/** 裁剪窗口传入 data URL，文件选择器和粘贴传入 File。压缩结果直接作为文件上传。 */
export async function prepareScreenshot(source: File | string): Promise<File> {
  const isFile = typeof source !== 'string';
  const compressed = !isFile || source.type.startsWith('image/')
    ? await resizeImageSourceToJpeg(source, 1920, 0.85)
    : null;

  if (compressed && (!isFile || compressed.size < source.size)) {
    const name = isFile ? source.name.replace(/\.[^.]+$/, '') : '';
    return new File([compressed], (name || 'screenshot') + '.jpg', { type: 'image/jpeg' });
  }
  if (isFile) {
    if (source.name && source.type) return source;
    return new File([source], source.name || 'screenshot.jpg', { type: source.type || 'image/jpeg' });
  }

  const [header, content] = source.split(',', 2);
  const mime = header.match(/^data:([^;]+);base64$/)?.[1] || 'image/jpeg';
  const bytes = Uint8Array.from(atob(content ?? source), (char) => char.charCodeAt(0));
  const extension = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
  return new File([bytes], 'screenshot' + extension, { type: mime });
}
