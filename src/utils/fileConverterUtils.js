/**
 * Bộ công cụ chuyển đổi định dạng tệp 100% trên trình duyệt cho Giáo viên:
 *  - SVG <-> JPG / PNG / WebP (có hỗ trợ vector hóa đường nét & nhúng chuẩn SVG)
 *  - Nhiều Ảnh -> 1 file PDF nhị phân chuẩn PDF 1.4 (tải trực tiếp 1 chạm)
 *  - PDF -> Ảnh JPG / PNG độ nét cao (dùng pdfjs-dist)
 *  - Tách Âm thanh (.wav) từ file Video (MP4 / WebM / MOV) bằng Web Audio API
 *  - Phân tích Link YouTube (Video ID, Thumbnail HD, lệnh yt-dlp, kết nối API backend nếu có)
 */

const MEDIA_API_STORAGE_KEY = 'onl_teacher_media_api_url_v1';

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function stripFileExt(filename = 'file') {
  return String(filename).replace(/\.[^/.]+$/, '') || 'file';
}

export function extFromMime(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/svg+xml') return 'svg';
  return 'jpg';
}

/**
 * Làm sạch cơ bản mã SVG (gỡ <script> và thuộc tính sự kiện on*) trước khi render
 */
export function sanitizeSvgMarkup(rawSvg) {
  let s = String(rawSvg || '').trim();
  if (!s) return '';
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  if (!s.includes('xmlns=')) {
    s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return s;
}

/**
 * Đọc kích thước tự nhiên của chuỗi SVG từ viewBox hoặc width/height
 */
export function parseSvgDimensions(svgText) {
  const s = String(svgText || '');
  const vbMatch = s.match(/viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (vbMatch) {
    const w = Number(vbMatch[1]);
    const h = Number(vbMatch[2]);
    if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) };
  }
  const wMatch = s.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
  const hMatch = s.match(/\bheight\s*=\s*["']\s*([\d.]+)/i);
  const w = Number(wMatch?.[1] || 0);
  const h = Number(hMatch?.[1] || 0);
  if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) };
  return { width: 1000, height: 700 };
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc hình ảnh đầu vào. Hãy kiểm tra định dạng tệp.'));
    img.src = src;
  });
}

function canvasToBlob(canvas, format = 'image/jpeg', quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Không thể xuất ảnh từ Canvas.'));
        else resolve(blob);
      },
      format,
      quality
    );
  });
}

/**
 * Chuyển đổi SVG (từ file hoặc chuỗi <svg>) sang JPG / PNG / WebP độ nét cao
 */
export async function convertSvgToRaster({
  svgText,
  format = 'image/jpeg',
  scale = 2,
  quality = 0.92,
  backgroundColor = '#ffffff',
}) {
  const safeSvg = sanitizeSvgMarkup(svgText);
  if (!safeSvg.includes('<svg')) {
    throw new Error('Nội dung không phải mã SVG hợp lệ (thiếu thẻ <svg>).');
  }

  const dims = parseSvgDimensions(safeSvg);
  const safeScale = Math.max(1, Math.min(4, Number(scale) || 2));
  const outW = Math.min(4096, Math.max(16, Math.round(dims.width * safeScale)));
  const outH = Math.min(4096, Math.max(16, Math.round(dims.height * safeScale)));

  const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImageElement(svgUrl);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');

    if (format === 'image/jpeg' || (backgroundColor && backgroundColor !== 'transparent')) {
      ctx.fillStyle = backgroundColor === 'transparent' ? '#ffffff' : backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.drawImage(img, 0, 0, outW, outH);
    const blob = await canvasToBlob(canvas, format, quality);
    const dataUrl = canvas.toDataURL(format, quality);
    return { blob, dataUrl, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/**
 * Chuyển đổi qua lại định dạng ảnh (JPG / PNG / WebP / SVG -> JPG / PNG / WebP)
 */
export async function convertImageFile({
  file,
  format = 'image/jpeg',
  quality = 0.92,
  scale = 1,
  backgroundColor = '#ffffff',
}) {
  if (!file) throw new Error('Chưa chọn tệp ảnh.');
  const isSvg =
    file.type === 'image/svg+xml' || String(file.name || '').toLowerCase().endsWith('.svg');

  if (isSvg) {
    const svgText = await file.text();
    return convertSvgToRaster({
      svgText,
      format,
      scale: Math.max(2, Number(scale) || 2),
      quality,
      backgroundColor,
    });
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objUrl);
    const safeScale = Math.max(0.25, Math.min(3, Number(scale) || 1));
    const outW = Math.min(4096, Math.max(16, Math.round(img.naturalWidth * safeScale)));
    const outH = Math.min(4096, Math.max(16, Math.round(img.naturalHeight * safeScale)));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');

    if (format === 'image/jpeg') {
      ctx.fillStyle = backgroundColor === 'transparent' ? '#ffffff' : backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.drawImage(img, 0, 0, outW, outH);
    const blob = await canvasToBlob(canvas, format, quality);
    const dataUrl = canvas.toDataURL(format, quality);
    return { blob, dataUrl, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Chuyển ảnh Raster (JPG / PNG / WebP) sang file SVG:
 *  - mode = 'trace': Vector hóa đường nét sắc nét thành <path> (rất hợp sơ đồ, đồ thị, hình vẽ đen trắng, logo)
 *  - mode = 'embed': Đóng gói chuẩn SVG giữ 100% ảnh màu gốc
 */
export async function convertRasterToSvg({
  file,
  mode = 'trace',
  threshold = 165,
  traceWidth = 260,
  strokeColor = '#111827',
}) {
  if (!file) throw new Error('Chưa chọn tệp ảnh.');

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objUrl);
    const origW = img.naturalWidth || 800;
    const origH = img.naturalHeight || 600;

    if (mode === 'embed') {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh.'));
        reader.readAsDataURL(file);
      });
      const svgText = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${origW}" height="${origH}" viewBox="0 0 ${origW} ${origH}">
  <image href="${dataUrl}" width="${origW}" height="${origH}" preserveAspectRatio="xMidYMid meet" />
</svg>`;
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      return { svgText, blob, width: origW, height: origH };
    }

    // Chế độ Vector hóa đường nét (Run-length SVG <path> sạch & nhẹ)
    const targetW = Math.min(origW, Math.max(80, Math.min(420, Number(traceWidth) || 260)));
    const targetH = Math.max(20, Math.round((origH / origW) * targetW));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const imgData = ctx.getImageData(0, 0, targetW, targetH).data;
    const thresh = Math.max(30, Math.min(240, Number(threshold) || 165));

    const pathSegments = [];
    for (let y = 0; y < targetH; y++) {
      let runStart = -1;
      for (let x = 0; x <= targetW; x++) {
        let isDark = false;
        if (x < targetW) {
          const i = (y * targetW + x) * 4;
          const lum = 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
          isDark = imgData[i + 3] > 60 && lum < thresh;
        }

        if (isDark && runStart === -1) {
          runStart = x;
        } else if (!isDark && runStart !== -1) {
          const runLen = x - runStart;
          pathSegments.push(`M${runStart} ${y}h${runLen}v1h-${runLen}Z`);
          runStart = -1;
        }
      }
    }

    const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(strokeColor) ? strokeColor : '#111827';
    const svgText = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${origW}" height="${origH}" viewBox="0 0 ${targetW} ${targetH}" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="#ffffff" />
  <path fill="${safeColor}" d="${pathSegments.join('')}" />
</svg>`;
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    return { svgText, blob, width: origW, height: origH };
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Bộ tạo file PDF 1.4 nhị phân chuẩn từ mảng trang ảnh JPEG (KHÔNG cần thư viện ngoài!)
 * Mỗi phần tử jpegPages: { bytes: Uint8Array, width: number, height: number }
 */
export function buildPdfBytesFromJpegPages(jpegPages = []) {
  if (!Array.isArray(jpegPages) || jpegPages.length === 0) {
    throw new Error('Cần ít nhất 1 trang ảnh để tạo file PDF.');
  }

  const encoder = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0]; // Object 0 (free)

  const pushStr = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = jpegPages.length;
  // Object IDs:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   pageObjId    = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imgObjId     = 5 + i * 3
  const kidsRefs = Array.from({ length: pageCount }, (_, i) => `${3 + i * 3} 0 R`).join(' ');

  // Obj 1: Catalog
  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(offset);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`);

  const A4_W = 595.28;
  const A4_H = 841.89;
  const MARGIN = 24;

  for (let i = 0; i < pageCount; i++) {
    const page = jpegPages[i];
    const imgW = Math.max(1, Math.round(page.width || 1000));
    const imgH = Math.max(1, Math.round(page.height || 1000));
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imgObjId = 5 + i * 3;

    // Fit ảnh cân đối trên trang A4 (tự xoay ngang nếu ảnh rộng hơn cao)
    const isLandscape = imgW > imgH * 1.15;
    const pw = isLandscape ? A4_H : A4_W;
    const ph = isLandscape ? A4_W : A4_H;
    const maxW = pw - MARGIN * 2;
    const maxH = ph - MARGIN * 2;
    const ratio = Math.min(maxW / imgW, maxH / imgH);
    const drawW = Number((imgW * ratio).toFixed(2));
    const drawH = Number((imgH * ratio).toFixed(2));
    const drawX = Number(((pw - drawW) / 2).toFixed(2));
    const drawY = Number(((ph - drawH) / 2).toFixed(2));

    const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page object
    offsets.push(offset);
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(
        2
      )}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // Content stream object
    offsets.push(offset);
    pushStr(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    // Image XObject (raw JPEG stream)
    offsets.push(offset);
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
    );
    pushBytes(page.bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefStart = offset;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f \n');
  for (let idx = 1; idx < totalObjects; idx++) {
    pushStr(`${String(offsets[idx]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return merged;
}

/**
 * Ghép danh sách file ảnh (JPG / PNG / WebP / SVG) thành 1 file PDF thật
 */
export async function convertImagesToPdfBlob(files = [], quality = 0.9) {
  const pages = [];
  for (const file of files) {
    const res = await convertImageFile({
      file,
      format: 'image/jpeg',
      quality,
      scale: file.name?.toLowerCase().endsWith('.svg') ? 2 : 1,
      backgroundColor: '#ffffff',
    });
    const arrBuf = await res.blob.arrayBuffer();
    pages.push({
      bytes: new Uint8Array(arrBuf),
      width: res.width,
      height: res.height,
    });
  }
  const pdfBytes = buildPdfBytesFromJpegPages(pages);
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

/**
 * Tách từng trang file PDF thành ảnh JPG / PNG độ nét cao bằng pdfjs-dist (đã cài sẵn trong dự án)
 */
export async function convertPdfToImages({
  file,
  format = 'image/jpeg',
  scale = 2,
  quality = 0.92,
  maxPages = 40,
  onProgress = null,
}) {
  if (!file) throw new Error('Chưa chọn file PDF.');
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages = Math.min(pdf.numPages, maxPages);
  const results = [];

  for (let p = 1; p <= totalPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: Math.max(1, Math.min(3, Number(scale) || 2)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');

    if (format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await canvasToBlob(canvas, format, quality);
    const dataUrl = canvas.toDataURL(format, quality);

    results.push({
      pageNumber: p,
      width: canvas.width,
      height: canvas.height,
      blob,
      dataUrl,
      filename: `${stripFileExt(file.name)}_trang_${p}.${extFromMime(format)}`,
    });

    if (typeof onProgress === 'function') {
      onProgress(p, totalPages);
    }
  }

  return { pages: results, totalPagesInPdf: pdf.numPages };
}

/**
 * Tách bản âm thanh WAV chất lượng chuẩn từ file Video/Audio trên máy (100% trình duyệt - Web Audio API)
 */
export async function extractWavAudioFromMediaFile(file) {
  if (!file) throw new Error('Vui lòng chọn tệp video (MP4, WebM, MOV...) hoặc âm thanh.');
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ Web Audio API để tách âm thanh.');
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    const numChannels = Math.min(2, audioBuffer.numberOfChannels || 1);
    const sampleRate = audioBuffer.sampleRate;
    const length = audioBuffer.length;
    const bytesPerSample = 2; // 16-bit PCM
    const blockAlign = numChannels * bytesPerSample;
    const dataByteLength = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataByteLength);
    const view = new DataView(buffer);

    const writeString = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataByteLength, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true); // bits per sample
    writeString(36, 'data');
    view.setUint32(40, dataByteLength, true);

    const channelData = [];
    for (let c = 0; c < numChannels; c++) {
      channelData.push(audioBuffer.getChannelData(c));
    }

    let offset = 44;
    for (let i = 0; i < length; i++) {
      for (let c = 0; c < numChannels; c++) {
        const sample = Math.max(-1, Math.min(1, channelData[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    return {
      blob,
      durationSeconds: Math.round(audioBuffer.duration),
      sampleRate,
      channels: numChannels,
      filename: `${stripFileExt(file.name)}_audio.wav`,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Phân tích link YouTube: lấy Video ID, link nhúng, ảnh bìa HD và lệnh tải yt-dlp chuẩn
 */
export function parseYouTubeLink(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  const match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  const videoId = match?.[1] || (/^[a-zA-Z0-9_-]{11}$/.test(trimmed) ? trimmed : '');
  if (!videoId) return null;

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  return {
    videoId,
    canonicalUrl,
    embedUrl: `https://www.youtube.com/embed/${videoId}`,
    thumbnails: [
      { label: 'Full HD (1280×720)', url: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` },
      { label: 'Chuẩn HD (640×480)', url: `https://i.ytimg.com/vi/${videoId}/sddefault.jpg` },
      { label: 'Tiêu chuẩn (480×360)', url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` },
    ],
    ytDlpVideoCmd: `yt-dlp -f "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]" --merge-output-format mp4 "${canonicalUrl}"`,
    ytDlpAudioCmd: `yt-dlp -x --audio-format mp3 --audio-quality 0 "${canonicalUrl}"`,
  };
}

export function getSavedMediaApiUrl() {
  try {
    return (
      localStorage.getItem(MEDIA_API_STORAGE_KEY) ||
      import.meta.env.VITE_MEDIA_DOWNLOAD_API ||
      ''
    ).trim();
  } catch {
    return '';
  }
}

export function saveMediaApiUrl(url) {
  try {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(MEDIA_API_STORAGE_KEY, clean);
    else localStorage.removeItem(MEDIA_API_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Gọi API server tự host (tương thích Cobalt API hoặc server yt-dlp riêng của trường/giáo viên)
 */
export async function requestYouTubeDownloadFromApi({
  apiBaseUrl,
  youtubeUrl,
  mode = 'video', // 'video' | 'audio'
  videoQuality = '1080',
}) {
  const cleanBase = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanBase || !/^https?:\/\//i.test(cleanBase)) {
    throw new Error('URL Media API không hợp lệ (cần bắt đầu bằng https:// hoặc http://).');
  }

  const res = await fetch(cleanBase, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      url: youtubeUrl,
      downloadMode: mode === 'audio' ? 'audio' : 'auto',
      audioFormat: 'mp3',
      videoQuality,
      filenameStyle: 'pretty',
    }),
  });

  if (!res.ok) {
    throw new Error(`Máy chủ trả về mã lỗi HTTP ${res.status}.`);
  }

  const data = await res.json();
  if (data?.url) {
    return {
      downloadUrl: data.url,
      filename: data.filename || (mode === 'audio' ? 'youtube_audio.mp3' : 'youtube_video.mp4'),
    };
  }
  if (data?.error?.code || data?.message) {
    throw new Error(data?.message || `Máy chủ báo lỗi: ${data.error.code}`);
  }
  throw new Error('Không nhận được link tải từ máy chủ Media API.');
}
