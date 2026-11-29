// Client-side compression so total request body stays well under Vercel's 4.5MB limit.
async function loadBitmap(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (typeof src !== "string") URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error("تعذّر قراءة الصورة"));
    img.src = url;
  });
}

export async function compressImage(src: Blob | string, maxSide = 1536, quality = 0.82): Promise<string> {
  const img = await loadBitmap(src);
  let { width, height } = img;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG has no alpha
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

const approxBytes = (d: string) => Math.ceil((d.length * 3) / 4);

/** Compress a set of images so their combined size is below `budget` bytes. */
export async function compressToBudget(srcs: (Blob | string)[], budget = 3.4 * 1024 * 1024): Promise<string[]> {
  const n = Math.max(1, srcs.length);
  let maxSide = n > 4 ? 1024 : 1536;
  let quality = 0.82;
  for (let i = 0; i < 6; i++) {
    const out = await Promise.all(srcs.map((s) => compressImage(s, maxSide, quality)));
    if (out.reduce((a, d) => a + approxBytes(d), 0) <= budget) return out;
    maxSide = Math.round(maxSide * 0.8);
    quality = Math.max(0.5, quality - 0.08);
  }
  throw new Error("حجم الصور كبير جدًا حتى بعد الضغط، قلّل عددها.");
}

export function downloadDataUrl(dataUrl: string, name: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
