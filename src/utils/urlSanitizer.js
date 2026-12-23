/**
 * Tiện ích làm sạch đường dẫn (URL) & HTML chống tấn công XSS (javascript:, data:text/html, script/onerror).
 */

const SAFE_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

export function sanitizeExternalUrl(rawUrl, fallback = '#') {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;

  try {
    const parsed = new URL(trimmed, 'https://onl-learning.local');
    if (SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return trimmed;
    }
  } catch {
    // URL không hợp lệ
  }
  return fallback;
}

export function sanitizeMediaUrl(rawUrl, fallback = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('blob:')) return trimmed;
  // Chỉ cho phép data:image an toàn (không cho data:image/svg+xml hay data:text/html có thể chứa script)
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // invalid
  }
  return fallback;
}

/**
 * Làm sạch chuỗi HTML có chứa nội dung Word / bảng LaTeX trước khi đưa vào dangerouslySetInnerHTML:
 * - Gỡ sạch thẻ nguy hiểm: <script>, <iframe>, <object>, <embed>, <form>, <style>, <link>, <meta>, <base>
 * - Gỡ sạch thuộc tính sự kiện on* (onclick, onerror, onload...) và URL javascript: / data:text/html
 */
export function sanitizeSafeHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  // Chạy bằng DOMParser trên trình duyệt (chính xác 100%, không bị bypass bởi regex)
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
      const blockedTags = doc.body.querySelectorAll(
        'script, iframe, object, embed, form, input, button, textarea, select, style, link, meta, base, svg, math'
      );
      blockedTags.forEach((el) => el.remove());

      const allElements = doc.body.querySelectorAll('*');
      allElements.forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = (attr.value || '').trim();
          if (name.startsWith('on') || name === 'srcdoc') {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === 'href' || name === 'xlink:href') {
            const safe = sanitizeExternalUrl(val, '');
            if (!safe) el.removeAttribute(attr.name);
            else el.setAttribute(attr.name, safe);
          } else if (name === 'src') {
            const safe = sanitizeMediaUrl(val, '');
            if (!safe) el.removeAttribute(attr.name);
            else el.setAttribute(attr.name, safe);
          }
        }
      });

      return doc.body.innerHTML;
    } catch {
      // Fallback regex bên dưới
    }
  }

  return rawHtml
    .replace(/<(script|iframe|object|embed|style|link|meta|base)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|style|link|meta|base)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}
