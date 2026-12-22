import { supabase } from '../supabaseClient';

const STORAGE_BUCKET = 'class_documents';
const CACHE_CONTROL_ONE_YEAR = '31536000';

/**
 * Chuyển Blob ảnh (PNG/JPEG) sang WebP nhẹ hơn (~40-70% dung lượng) giúp tiết kiệm
 * mạnh băng thông Supabase Egress khi 1.000+ học sinh mở đề thi cùng lúc.
 * Giữ nguyên nét sắc cho hình vẽ TikZ / bảng biểu (quality = 0.92).
 */
async function optimizeImageBlobForCdn(blob) {
  if (typeof document === 'undefined' || !blob || !blob.type?.startsWith('image/')) {
    return { blob, ext: 'png', contentType: blob?.type || 'image/png' };
  }
  // Không nén lại SVG hoặc GIF động
  if (blob.type === 'image/svg+xml' || blob.type === 'image/gif') {
    const ext = blob.type === 'image/svg+xml' ? 'svg' : 'gif';
    return { blob, ext, contentType: blob.type };
  }

  try {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });

      const maxDim = 1800;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { blob, ext: 'png', contentType: blob.type };
      }

      // Đổ nền trắng nhẹ nếu là ảnh trong suốt để hiển thị đồng nhất
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const webpBlob = await new Promise((resolve) =>
        canvas.toBlob((out) => resolve(out), 'image/webp', 0.92)
      );

      // Chỉ dùng WebP nếu thực sự nhẹ hơn ảnh gốc
      if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size < blob.size) {
        return { blob: webpBlob, ext: 'webp', contentType: 'image/webp' };
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    // Fallback an toàn về blob gốc
  }

  const fallbackExt = blob.type === 'image/jpeg' ? 'jpg' : 'png';
  return { blob, ext: fallbackExt, contentType: blob.type || 'image/png' };
}

/**
 * Tải 1 ảnh câu hỏi (File tải tay hoặc chuỗi data:image từ TikZ/Bảng) lên Supabase Storage
 * kèm header cacheControl 1 năm (CDN/trình duyệt cache vĩnh viễn) và tự động thử lại 1 lần.
 */
export async function uploadQuestionImageToStorage({ file = null, dataUrl = null, existingUrl = null }) {
  if (existingUrl && /^https?:\/\//i.test(existingUrl)) {
    return existingUrl;
  }

  let sourceBlob = null;
  let prefix = 'q_img';

  if (file instanceof Blob) {
    sourceBlob = file;
    prefix = 'q_img';
  } else if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image')) {
    try {
      sourceBlob = await fetch(dataUrl).then((res) => res.blob());
      prefix = 'tikz';
    } catch {
      return dataUrl;
    }
  } else {
    return null;
  }

  const optimized = await optimizeImageBlobForCdn(sourceBlob);
  const fileName = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${optimized.ext}`;
  const storagePath = `questions/${fileName}`;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, optimized.blob, {
        contentType: optimized.contentType,
        cacheControl: CACHE_CONTROL_ONE_YEAR,
        upsert: false,
      });

      if (!error) {
        const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch (err) {
      console.warn(`Lỗi upload ảnh câu hỏi lần ${attempt}:`, err);
    }
  }

  // Fallback cuối cùng nếu Storage bucket chưa mở quyền ghi -> không bao giờ làm mất hình của giáo viên
  return typeof dataUrl === 'string' && dataUrl.startsWith('data:image') ? dataUrl : null;
}

/**
 * Chạy xử lý upload hàng loạt với giới hạn concurrency (mặc định 4 luồng song song)
 * để tránh quá tải kết nối mạng khi đề có 10-30 hình TikZ.
 */
export async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await mapper(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
