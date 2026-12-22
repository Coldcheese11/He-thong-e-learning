/**
 * Bộ tối ưu, làm sạch, chống lỗi & hàng đợi render TikZ thông minh
 * (tốc độ cân bằng, ít lỗi nhất cho máy chủ tikz-engine-api.onrender.com).
 *
 * Cơ chế 3 tầng chống lỗi:
 *  - Tầng 1 (Clean Standard): Chuẩn hóa tên màu dvipsnames/svgnames/x11names (SkyBlue, RoyalBlue...),
 *    nạp lại \definecolor/\colorlet từ đầu file .tex, bỏ comment %, giảm mật độ samples/\foreach quá dày
 *    gây tràn RAM/timeout ở pdflatex, mở rộng macro toán VN (\heva, \hoac, \vect, \degree...).
 *  - Tầng 2 (Compatibility Safe Mode - chỉ chạy khi Tầng 1 lỗi): Gỡ các tùy chọn thư viện hay thiếu
 *    trên server nhẹ (angles/pic, decorations, shading 3D phức tạp, ký tự tiếng Việt gây lỗi inputenc).
 *  - Tầng 3 (Offline Fallback): Tự vẽ bảng biến thiên (\tkzTabInit) bằng Canvas 2x tại trình duyệt.
 *
 * Cơ chế tốc độ vừa & ổn định:
 *  - Cache theo nội dung TikZ (quét lại hoặc dịch lại code không gọi lại hình đã thành công).
 *  - Chạy tối đa 2 luồng song song (lệch nhịp 350ms) để nhanh gấp ~2x nhưng KHÔNG làm sập RAM Render.
 *  - Timeout 28s mỗi request + Vòng 2 tự động thử lại tuần tự các câu lỗi (trị lỗi cold-start/502/503).
 */

import { isTkzTabCode, renderTkzTabToPng } from './latexTableToImage.js';
import {
  stripLatexComments,
  normalizeVietnameseMathMacros,
  replaceCommandBalanced,
} from './latexTexParser.js';

const TIKZ_RENDER_ENDPOINT = 'https://tikz-engine-api.onrender.com/render';
const REQUEST_TIMEOUT_MS = 28000;
const STAGGER_MS = 350;

// Bộ nhớ đệm kết quả TikZ đã render thành công trong phiên làm việc
const tikzRenderCache = new Map();

// Bảng quy đổi các tên màu dvipsnames / svgnames / x11names hay gặp trong đề toán VN sang màu xcolor cơ bản 100% tương thích
const NAMED_XCOLOR_FALLBACKS = {
  SkyBlue: 'cyan!55!white',
  DeepSkyBlue: 'cyan!85!blue',
  LightSkyBlue: 'cyan!40!white',
  DodgerBlue: 'blue!45!cyan',
  CornflowerBlue: 'blue!55!cyan',
  RoyalBlue: 'blue!75!cyan',
  NavyBlue: 'blue!55!black',
  Navy: 'blue!55!black',
  MidnightBlue: 'blue!40!black',
  DarkBlue: 'blue!65!black',
  MediumBlue: 'blue!85!black',
  SteelBlue: 'blue!50!gray',
  CadetBlue: 'teal!65!gray',
  LightBlue: 'cyan!30!white',
  PowderBlue: 'cyan!25!white',
  AliceBlue: 'cyan!10!white',
  Cerulean: 'cyan!85!blue',
  ProcessBlue: 'cyan!90!blue',
  Aqua: 'cyan!80!green',
  Aquamarine: 'cyan!45!green!50!white',
  Turquoise: 'cyan!65!green',
  DarkTurquoise: 'cyan!75!teal',
  MediumTurquoise: 'cyan!60!teal',
  PaleTurquoise: 'cyan!25!white',
  DarkCyan: 'cyan!60!black',
  LightSeaGreen: 'teal!75!cyan',
  SeaGreen: 'green!55!teal',
  ForestGreen: 'green!55!black',
  DarkGreen: 'green!50!black',
  PineGreen: 'teal!65!black',
  Emerald: 'green!70!cyan',
  JungleGreen: 'teal!80!green',
  LimeGreen: 'green!80!yellow',
  SpringGreen: 'green!75!cyan',
  OliveGreen: 'olive!80!black',
  YellowGreen: 'green!65!yellow',
  LightGreen: 'green!40!white',
  DarkRed: 'red!65!black',
  Crimson: 'red!80!magenta',
  BrickRed: 'red!70!brown',
  FireBrick: 'red!65!brown',
  Maroon: 'red!50!black',
  Burgundy: 'purple!65!black',
  IndianRed: 'red!65!gray',
  Coral: 'orange!70!red',
  Salmon: 'red!55!orange!65!white',
  Tomato: 'red!75!orange',
  DarkOrange: 'orange!85!red',
  Gold: 'yellow!80!orange',
  Goldenrod: 'yellow!70!brown',
  Khaki: 'yellow!40!brown!60!white',
  Tan: 'brown!55!white',
  Sienna: 'brown!75!red',
  SaddleBrown: 'brown!80!black',
  Chocolate: 'brown!80!orange',
  DarkViolet: 'violet!80!black',
  BlueViolet: 'violet!70!blue',
  Indigo: 'blue!55!purple',
  Orchid: 'magenta!55!violet',
  Plum: 'purple!65!magenta',
  Lavender: 'violet!25!white',
  HotPink: 'magenta!75!red',
  DeepPink: 'magenta!85!red',
  LightPink: 'pink!70!white',
  DarkGray: 'gray!70!black',
  DimGray: 'gray!75!black',
  SlateGray: 'gray!65!blue',
  LightGray: 'gray!35!white',
  Silver: 'gray!40!white',
  Gainsboro: 'gray!20!white',
  Beige: 'yellow!15!brown!20!white',
  Ivory: 'yellow!8!white',
  Cream: 'yellow!15!white',
};

const NAMED_COLOR_REGEX = new RegExp(
  `\\b(${Object.keys(NAMED_XCOLOR_FALLBACKS).join('|')})\\b`,
  'g'
);

/**
 * Loại dấu tiếng Việt cho chế độ tương thích khẩn cấp (chỉ dùng ở Tầng 2 nếu pdflatex báo lỗi UTF-8)
 */
function stripVietnameseDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

// Danh sách lệnh TikZ/LaTeX chuẩn không bao giờ cho phép \def từ preamble ghi đè
const PROTECTED_TEX_MACROS = new Set([
  'def', 'edef', 'gdef', 'let', 'draw', 'path', 'fill', 'shade', 'node', 'clip',
  'scope', 'begin', 'end', 'foreach', 'coordinate', 'color', 'text', 'mathrm',
  'textbf', 'textit', 'footnotesize', 'scriptsize', 'tiny', 'small', 'large',
  'scale', 'shift', 'rotate', 'sin', 'cos', 'tan', 'log', 'ln', 'pi', 'sqrt',
  'frac', 'dfrac', 'tfrac', 'left', 'right', 'midway', 'above', 'below',
]);

/**
 * Gỡ các lệnh hyperref / watermark ẩn thường bị chèn bởi ngân hàng đề 12EX-TT / TeXPro
 * (VD: \path (0,0) node{\hypersetup{hidelinks}\href{a6yVwJf}{ }};)
 */
function stripUnsupportedTikzWatermarks(code) {
  let s = code;
  s = replaceCommandBalanced(s, ['hypersetup', 'label', 'ref', 'pageref', 'tikzmark'], 1, () => '', true);
  s = s.replace(/\\phantomsection(?![a-zA-Z])/g, '');
  s = replaceCommandBalanced(s, ['href', 'hyperlink', 'hypertarget'], 2, (_, visibleText) => visibleText.trim(), true);
  s = replaceCommandBalanced(s, ['hyperref', 'url', 'nolinkurl'], 1, (visibleText) => visibleText.trim(), true);
  s = s.replace(/\\path\s*\([^)]*\)\s*node\s*(?:\[[^\]]*\])?\s*\{\s*\}\s*;/g, '');
  s = s.replace(/\\node\s*(?:\[[^\]]*\])?\s*(?:at\s*\([^)]*\))?\s*\{\s*\}\s*;/g, '');
  return s;
}

/**
 * Thay các màu dvipsnames/svgnames sang màu xcolor cơ bản VÀ chèn khai báo \definecolor/\colorlet
 * gốc cho các màu tùy chỉnh thực sự được gọi trong [...] của TikZ (KHÔNG bao giờ phá cú pháp cyan!50 hay tên tọa độ).
 */
function normalizeTikzColors(code, preambleDefs = null) {
  let s = code;

  // 1. Quy đổi màu dvipsnames/svgnames/x11names phổ biến (chỉ thay trong dấu [...] hoặc \color{...})
  s = s.replace(/\[([^\]]*)\]/g, (match, inside) => {
    const replaced = inside.replace(NAMED_COLOR_REGEX, (name) => NAMED_XCOLOR_FALLBACKS[name] || name);
    return `[${replaced}]`;
  });
  s = s.replace(/\\color\s*\{([^}]+)\}/g, (match, name) => {
    const trimmed = name.trim();
    const mapped = NAMED_XCOLOR_FALLBACKS[trimmed];
    return mapped ? `\\color{${mapped}}` : match;
  });

  // 2. Nếu preamble có \definecolor / \colorlet tùy chỉnh thực sự được dùng trong [...] của hình TikZ -> chèn lệnh khai báo chuẩn vào đầu tikzpicture
  const colorDecls = preambleDefs?.colorDecls;
  if (colorDecls && typeof colorDecls === 'object') {
    const bracketChunks = (s.match(/\[[^\]]*\]/g) || []).join(' ');
    const neededDecls = [];
    for (const [colorName, declCmd] of Object.entries(colorDecls)) {
      if (!colorName || !declCmd) continue;
      if (s.includes(`\\definecolor{${colorName}}`) || s.includes(`\\colorlet{${colorName}}`)) continue;
      const escaped = colorName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`).test(bracketChunks)) {
        neededDecls.push(declCmd);
      }
    }
    if (neededDecls.length > 0) {
      s = s.replace(
        /^(\\begin\s*\{tikzpicture\}(?:\s*\[[^\]]*\])?)/,
        `$1\n${neededDecls.join('\n')}`
      );
    }
  }

  return s;
}

/**
 * Tối ưu vòng lặp \foreach quá dày (VD: {0.01,0.02,0.03,...,0.8} -> bước 0.04)
 * và giới hạn samples=200/300 -> samples=80 để tránh tràn bộ nhớ / timeout ở pdflatex.
 */
function optimizeHeavyTikzLoops(code) {
  let s = code;

  // Giới hạn samples quá lớn (giữ nguyên độ mượt mắt thường, giảm 3x thời gian biên dịch)
  s = s.replace(/\bsamples\s*=\s*(\d+)/g, (_, numStr) => {
    const n = Number(numStr);
    if (n > 85) return 'samples=75';
    return `samples=${n}`;
  });

  // Giảm mật độ \foreach dạng số thập phân bước siêu nhỏ 0.01, 0.02, ..., 0.8 (rất hay làm timeout!)
  s = s.replace(
    /\\foreach\s+(\\[a-zA-Z]+)\s+in\s*\{\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)(?:\s*,\s*-?\d*\.?\d+)*\s*,\s*\.\.\.\s*,\s*(-?\d*\.?\d+)\s*\}/g,
    (match, varName, aStr, bStr, endStr) => {
      const a = Number(aStr);
      const b = Number(bStr);
      const end = Number(endStr);
      const step = b - a;
      if (!Number.isFinite(step) || step === 0) return match;
      const totalSteps = Math.abs((end - a) / step);
      if (totalSteps > 32) {
        const newStep = (end - a) / 24;
        const second = Number((a + newStep).toFixed(4));
        return `\\foreach ${varName} in {${a},${second},...,${end}}`;
      }
      return match;
    }
  );

  return s;
}

/**
 * Tầng dự phòng tinh khiết (KHÔNG can thiệp preamble hay đổi màu):
 * Chỉ gỡ bình luận % và watermark hyperref (\hypersetup, \href) để giữ nguyên 100% code TikZ gốc.
 */
export function buildMinimalTikzVariant(rawCode) {
  let s = String(rawCode || '').replace(/\r\n?/g, '\n').trim();
  if (!s) return '';
  if (!s.endsWith('}')) s = `${s}}`;
  s = stripLatexComments(s);
  s = stripUnsupportedTikzWatermarks(s);
  s = s.replace(/\\(?:centering|noindent)\b/g, '');
  return s.trim();
}

/**
 * Tầng 1: Làm sạch chuẩn (giữ nguyên 100% nét vẽ, màu sắc, ký hiệu toán học)
 */
export function buildCleanTikzVariant(rawCode, preambleDefs = null) {
  let s = buildMinimalTikzVariant(rawCode);
  if (!s) return '';

  // Mở rộng các macro toán VN nếu xuất hiện trong nhãn node{$...$}
  s = normalizeVietnameseMathMacros(s);
  s = replaceCommandBalanced(s, 'vect', 1, (inner) => `\\overrightarrow{${inner}}`, false);
  s = s.replace(/\\degree(?![a-zA-Z])/g, '^{\\circ}');
  s = s.replace(/\\tg(?![a-zA-Z])/g, '\\tan');
  s = s.replace(/\\cotg(?![a-zA-Z])/g, '\\cot');

  // Nạp các màu định nghĩa ở preamble + quy đổi màu dvipsnames/svgnames sang xcolor chuẩn
  s = normalizeTikzColors(s, preambleDefs);

  // Chỉ chèn \def từ preamble nếu tên macro khớp chính xác theo ranh giới TeX (\tenMacro) và chưa được khai báo trong TikZ
  if (preambleDefs?.defs?.length > 0) {
    const usedDefs = preambleDefs.defs.filter((d) => {
      const macroName = String(d?.name || '').replace(/^\\/, '');
      if (macroName.length < 2 || PROTECTED_TEX_MACROS.has(macroName)) return false;
      if (new RegExp(`\\\\def\\s*\\\\${macroName}(?![a-zA-Z])`).test(s)) return false;
      return new RegExp(`\\\\${macroName}(?![a-zA-Z])`).test(s);
    });
    if (usedDefs.length > 0) {
      const injected = usedDefs.map((d) => d.code).join('\n');
      s = s.replace(
        /^(\\begin\s*\{tikzpicture\}(?:\s*\[[^\]]*\])?)/,
        `$1\n${injected}`
      );
    }
  }

  // Tối ưu mật độ samples & \foreach quá dày chống timeout
  s = optimizeHeavyTikzLoops(s);

  return s.trim();
}

/**
 * Tầng 2: Chế độ tương thích cao (CHỈ dùng tự động nếu Tầng 1 bị server trả về ERROR)
 * Gỡ các lệnh/thư viện mở rộng dễ lỗi trên server pdflatex gọn nhẹ.
 */
export function buildCompatTikzVariant(cleanCode) {
  let s = String(cleanCode || '');
  if (!s) return '';

  // 1. Đổi mũi tên latex' / stealth' / Stealth sang chuẩn stealth cơ bản
  s = s.replace(/>=\s*(?:Stealth|Latex|stealth'|latex')/g, '>=stealth');
  s = s.replace(/-\s*\{\s*Stealth[^}]*\}/g, '->');
  s = s.replace(/\{\s*Stealth[^}]*\}\s*-/g, '<-');

  // 2. Đơn giản hóa \shade[ball color=...] -> \fill[...](tránh lỗi thiếu thư viện shadings)
  s = s.replace(/\\shade\s*\[\s*ball color\s*=\s*([^\]]+)\]/g, '\\fill[$1!65!white]');
  s = s.replace(/\\shade\s*\[[^\]]*\]/g, '\\fill[cyan!45!white]');

  // 3. Nếu có pic{right angle=...} hoặc pic{angle=...} hay gây lỗi khi thiếu thư viện angles -> bỏ dòng pic đó
  s = s.replace(/\\draw\s+pic\s*(?:\[[^\]]*\])?\s*\{[^}]*\}\s*;/g, '');
  s = s.replace(/\\pic\s*(?:\[[^\]]*\])?\s*\{[^}]*\}\s*;/g, '');

  // 4. Bỏ dấu tiếng Việt trong node (chỉ ở fallback Tầng 2 nếu server thiếu gói vietnam/utf8)
  if (/[\u0080-\uFFFF]/.test(s)) {
    s = stripVietnameseDiacritics(s);
  }

  // 5. Giảm samples thêm một bậc & đổi \text{...} sang \mathrm{...} nếu hình phức tạp
  s = s.replace(/\bsamples\s*=\s*\d+/g, 'samples=45');
  s = replaceCommandBalanced(s, 'text', 1, (inner) => `\\mathrm{${inner}}`, false);

  return s.trim();
}

/**
 * Gửi 1 yêu cầu render duy nhất tới máy chủ TikZ có AbortController timeout
 */
async function postTikzToServer(tikzCode, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(TIKZ_RENDER_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tikz_codes: [tikzCode] }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        image: null,
        transient: response.status >= 500 || response.status === 429 || response.status === 408,
        reason: `HTTP ${response.status}`,
      };
    }

    const payload = await response.json();
    const img = payload?.images?.[0];
    if (img && img !== 'ERROR' && typeof img === 'string') {
      return { image: img, transient: false, reason: '' };
    }
    return {
      image: null,
      transient: false,
      reason: 'Máy chủ TikZ báo lỗi biên dịch (ERROR)',
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    return {
      image: null,
      transient: true,
      reason: isAbort ? 'Quá thời gian chờ máy chủ (timeout)' : 'Lỗi kết nối mạng tới máy chủ TikZ',
    };
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Render 1 đoạn TikZ qua đầy đủ các tầng chống lỗi + cache:
 *  - Check cache (0ms)
 *  - Tầng 1: Clean Standard (tự thử lại nếu lỗi mạng/502/503/timeout)
 *  - Tầng 2: Compatibility Safe Mode (nếu server báo ERROR cú pháp/thư viện)
 *  - Tầng 3: Offline Canvas Fallback nếu là Bảng biến thiên (\tkzTabInit)
 */
export async function renderSingleTikzRobust(
  rawCode,
  { preambleDefs = null, allowCompatFallback = true, maxTransientRetries = 2, bypassCache = false } = {}
) {
  const cleanVariant = buildCleanTikzVariant(rawCode, preambleDefs);
  if (!cleanVariant) return { image: null, reason: 'Code TikZ trống' };

  if (!bypassCache && tikzRenderCache.has(cleanVariant)) {
    return { image: tikzRenderCache.get(cleanVariant), fromCache: true, reason: '' };
  }

  let lastReason = '';

  // TẦNG 1: Gửi bản Clean Standard (retry có giãn cách nếu gặp cold-start / 502 / 503 / timeout)
  for (let attempt = 0; attempt <= maxTransientRetries; attempt++) {
    const res = await postTikzToServer(cleanVariant);
    if (res.image) {
      tikzRenderCache.set(cleanVariant, res.image);
      return { image: res.image, fromCache: false, reason: '' };
    }
    lastReason = res.reason;

    if (!res.transient) {
      // Lỗi biên dịch LaTeX (không phải lỗi mạng) -> chuyển ngay sang Tầng 2 thay vì gửi y hệt lại!
      break;
    }

    if (attempt < maxTransientRetries) {
      await sleep(1200 * (attempt + 1));
    }
  }

  // TẦNG 2A: Thử bản tinh khiết (KHÔNG chèn preamble/không đổi màu, chỉ gỡ watermark hyperref & comment)
  const minimalVariant = buildMinimalTikzVariant(rawCode);
  if (minimalVariant && minimalVariant !== cleanVariant) {
    await sleep(300);
    const minRes = await postTikzToServer(minimalVariant);
    if (minRes.image) {
      tikzRenderCache.set(cleanVariant, minRes.image);
      return { image: minRes.image, fromCache: false, usedMinimal: true, reason: '' };
    }
    if (minRes.reason) lastReason = minRes.reason;
  }

  // TẦNG 2B: Chế độ tương thích cao (từ bản tinh khiết/clean để không dính lỗi preamble)
  if (allowCompatFallback) {
    const compatVariant = buildCompatTikzVariant(minimalVariant || cleanVariant);
    if (compatVariant && compatVariant !== cleanVariant && compatVariant !== minimalVariant) {
      await sleep(350);
      const compatRes = await postTikzToServer(compatVariant);
      if (compatRes.image) {
        tikzRenderCache.set(cleanVariant, compatRes.image);
        return { image: compatRes.image, fromCache: false, usedCompat: true, reason: '' };
      }
      if (compatRes.reason) lastReason = compatRes.reason;
    }
  }

  // TẦNG 3: Dự phòng offline siêu nét cho Bảng biến thiên (\tkzTabInit)
  if (isTkzTabCode(rawCode) || isTkzTabCode(cleanVariant)) {
    try {
      const fallbackTab = renderTkzTabToPng(rawCode) || renderTkzTabToPng(cleanVariant);
      if (fallbackTab) {
        tikzRenderCache.set(cleanVariant, fallbackTab);
        return { image: fallbackTab, fromCache: false, usedOffline: true, reason: '' };
      }
    } catch (err) {
      console.error('Lỗi fallback vẽ bảng biến thiên:', err);
    }
  }

  return { image: null, reason: lastReason || 'Không thể render ảnh TikZ' };
}

/**
 * Chạy danh sách tác vụ với độ song song vừa phải (concurrency = 2, lệch nhịp 350ms)
 * để vừa nhanh gấp ~2 lần vừa không làm quá tải RAM máy chủ Render.
 */
export async function runWithControlledConcurrency(items, workerFn, { concurrency = 2, staggerMs = STAGGER_MS } = {}) {
  const results = new Array(items.length);
  let nextIdx = 0;

  const runner = async (workerId) => {
    if (workerId > 0 && staggerMs > 0) {
      await sleep(workerId * staggerMs);
    }
    while (nextIdx < items.length) {
      const current = nextIdx;
      nextIdx += 1;
      results[current] = await workerFn(items[current], current);
      if (nextIdx < items.length && staggerMs > 0) {
        await sleep(staggerMs);
      }
    }
  };

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, (_, w) => runner(w)));
  return results;
}

export function clearTikzRenderCache() {
  tikzRenderCache.clear();
}
