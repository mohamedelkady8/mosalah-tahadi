/** Shrinks big photos before upload so games load fast on mobile data. GIFs are kept as they are. */
export async function prepareImage(file: File, maxDim = 1280): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  // Small files that are already the right size go up untouched; anything heavier is re-saved as WebP.
  if (scale === 1 && file.size < 150_000) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  return blob && blob.size < file.size ? blob : file;
}

/** A PNG/WebP with see-through pixels is a logo, not a photo. Read through a blob so the canvas isn't tainted. */
export async function hasTransparency(src: string): Promise<boolean> {
  if (!/\.(png|webp)(\?|#|$)/i.test(src) || typeof createImageBitmap !== 'function') return false;
  try {
    const res = await fetch(src);
    if (!res.ok) return false;
    const bitmap = await createImageBitmap(await res.blob());
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(bitmap, 0, 0, 48, 48);
    bitmap.close();
    const { data } = ctx.getImageData(0, 0, 48, 48);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 200) return true;
    return false;
  } catch {
    return false;
  }
}
