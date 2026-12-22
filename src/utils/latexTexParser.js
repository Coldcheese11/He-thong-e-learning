/**
 * Bộ phân tích & chuẩn hóa LaTeX chuẩn dấu ngoặc lồng (Balanced-Brace Parser)
 * dành riêng cho đề thi THPTQG / ex_test (.tex) Việt Nam.
 *
 * Giải quyết triệt để các lỗi thường gặp của regex thông thường:
 *  - KHÔNG bao giờ cắt ngang \heva{...} / \hoac{...} khi bên trong có \dfrac{1}{7} hay \{...\}
 *  - KHÔNG bao giờ phá hủy cặp }{ trong \dfrac{a}{b}, \tfrac{a}{b}, \frac{a}{b}, \binom{n}{k}
 *  - Tách đúng \immini[thm]{nội dung}{hình vẽ}, \choice[...]{A}{B}{C}{D}, \shortans[...]{$...$}
 *  - Xử lý chuẩn dấu xuống dòng \\, \noindent, \lq\lq, \rq\rq, %\vspace, bảng tabular/longtable
 */

/**
 * Kiểm tra ký tự tại vị trí idx có đang bị escape bởi số lẻ dấu '\' hay không
 * (Ví dụ: \{ là escaped, \\{ là KHÔNG escaped)
 */
export function isEscapedAt(str, idx) {
  let backslashes = 0;
  let k = idx - 1;
  while (k >= 0 && str[k] === '\\') {
    backslashes += 1;
    k -= 1;
  }
  return backslashes % 2 === 1;
}

/**
 * Đọc 1 cặp ngoặc nhọn cân bằng { ... } bắt đầu tại openIdx.
 * Bỏ qua các dấu ngoặc đã escape \{ và \}.
 */
export function readBalancedBraces(str, openIdx) {
  if (!str || str[openIdx] !== '{' || isEscapedAt(str, openIdx)) return null;
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{' && !isEscapedAt(str, i)) {
      depth += 1;
    } else if (ch === '}' && !isEscapedAt(str, i)) {
      depth -= 1;
      if (depth === 0) {
        return {
          content: str.slice(openIdx + 1, i),
          startIndex: openIdx,
          endIndex: i + 1,
        };
      }
    }
  }
  return null;
}

/**
 * Bỏ qua khoảng trắng và tùy chọn ngoặc vuông [...] (VD: \immini[thm], \choice[2], \shortans[])
 */
export function skipOptionalBrackets(str, startIdx) {
  let i = startIdx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  if (str[i] !== '[') return i;

  let depth = 0;
  for (let j = i; j < str.length; j++) {
    const ch = str[j];
    if (ch === '[' && !isEscapedAt(str, j)) {
      depth += 1;
    } else if (ch === ']' && !isEscapedAt(str, j)) {
      depth -= 1;
      if (depth === 0) {
        return j + 1;
      }
    }
  }
  return startIdx;
}

/**
 * Trích xuất N đối số ngoặc nhọn cân bằng liên tiếp {a1}{a2}...{aN}
 */
export function extractNBalancedBraces(str, startIdx, count, allowOptionalBracket = false) {
  let cursor = startIdx;
  if (allowOptionalBracket) {
    cursor = skipOptionalBrackets(str, cursor);
  }
  const results = [];
  for (let k = 0; k < count; k++) {
    while (cursor < str.length && /\s/.test(str[cursor])) cursor += 1;
    const grp = readBalancedBraces(str, cursor);
    if (!grp) break;
    results.push(grp.content);
    cursor = grp.endIndex;
  }
  return { results, endIndex: cursor };
}

/**
 * Thay thế lệnh LaTeX có đối số ngoặc nhọn lồng nhau (hỗ trợ đệ quy lồng bên trong)
 * Ví dụ: \heva{&x-3>0\\&x-3<\left(\dfrac{1}{7}\right)^{-1}}
 */
export function replaceCommandBalanced(
  str,
  cmdNames,
  argCount,
  replacer,
  allowOptionalBracket = true
) {
  if (!str || typeof str !== 'string') return str || '';
  const names = Array.isArray(cmdNames) ? cmdNames : [cmdNames];
  // Sắp xếp tên dài trước để tránh \immini ăn nhầm tiền tố của \imminiL
  const sortedNames = [...names].sort((a, b) => b.length - a.length);

  let current = str;
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    let out = '';
    let i = 0;

    while (i < current.length) {
      if (current[i] === '\\' && !isEscapedAt(current, i)) {
        let matchedName = null;
        for (const name of sortedNames) {
          if (current.startsWith(`\\${name}`, i)) {
            const afterIdx = i + 1 + name.length;
            const nextCh = current[afterIdx] || '';
            // Đảm bảo hết tên lệnh (không khớp tiền tố của lệnh dài hơn)
            if (!/[a-zA-Z]/.test(nextCh)) {
              matchedName = name;
              break;
            }
          }
        }

        if (matchedName) {
          let cursor = i + 1 + matchedName.length;
          // Hỗ trợ biến thể có dấu * như \shortans* hoặc \vspace*
          if (current[cursor] === '*') cursor += 1;

          const { results, endIndex } = extractNBalancedBraces(
            current,
            cursor,
            argCount,
            allowOptionalBracket
          );

          if (results.length === argCount) {
            out += replacer(...results, matchedName);
            i = endIndex;
            changed = true;
            continue;
          }
        }
      }

      out += current[i];
      i += 1;
    }

    current = out;
    if (!changed) break;
  }

  return current;
}

/**
 * Gỡ bình luận LaTeX (% ... hết dòng) nhưng giữ nguyên ký tự phần trăm thực sự (\%)
 * và giữ nguyên xuống dòng \n.
 */
export function stripLatexComments(str) {
  if (!str || typeof str !== 'string') return '';
  const lines = str.split('\n');
  return lines
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '%' && !isEscapedAt(line, i)) {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

/**
 * Tìm dấu '$' đóng tương ứng cho biểu thức toán inline `$ ... $`,
 * hỗ trợ chuẩn trường hợp có `$ ... $` lồng bên trong `\text{...}` / `\textrm{...}` / `\mbox{...}`
 * (VD: `$\heva{& OM\perp SA && \text{(do $SA\perp (ABCD)$)} \\ & OM\perp AD}$`).
 *
 * Nguyên lý LaTeX chuẩn: dấu `$` đóng biểu thức ngoài CHỈ hợp lệ ở tầng ngoặc `braceDepth === 0`.
 * Nếu câu gốc bị thiếu dấu `}` (lỗi gõ tay), tự lùi về dấu `$` gần nhất để không nuốt nhầm đoạn sau.
 */
export function findClosingInlineDollar(str, openDollarIdx) {
  if (!str || str[openDollarIdx] !== '$') return -1;
  let braceDepth = 0;
  let firstUnescapedDollar = -1;

  for (let i = openDollarIdx + 1; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{' && !isEscapedAt(str, i)) {
      braceDepth += 1;
      continue;
    }
    if (ch === '}' && !isEscapedAt(str, i)) {
      if (braceDepth > 0) braceDepth -= 1;
      continue;
    }
    if (ch === '$' && !isEscapedAt(str, i)) {
      if (firstUnescapedDollar === -1) firstUnescapedDollar = i;
      if (braceDepth === 0) return i;
    }
  }

  return firstUnescapedDollar;
}

/**
 * Tách chuỗi thành các đoạn text thường và các đoạn công thức toán,
 * sau đó chỉ áp dụng hàm biến đổi lên phần text ngoài toán học.
 */
export function transformTextOutsideMath(str, textTransformer) {
  if (!str || typeof str !== 'string') return '';
  let out = '';
  let textBuf = '';
  let i = 0;

  const flushText = () => {
    if (textBuf) {
      out += textTransformer(textBuf);
      textBuf = '';
    }
  };

  while (i < str.length) {
    // Ký tự \$ -> giữ trong text
    if (str[i] === '\\' && str[i + 1] === '$') {
      textBuf += '\\$';
      i += 2;
      continue;
    }

    // Môi trường toán độc lập \begin{align*}...\end{align*}, eqnarray, equation, gather, multline
    if (str[i] === '\\' && str.startsWith('\\begin', i)) {
      const envMatch = str
        .slice(i)
        .match(
          /^\\begin\s*\{(align\*?|aligned|eqnarray\*?|equation\*?|gather\*?|multline\*?|cases|array|tabularx?|longtable)\}/
        );
      if (envMatch) {
        const envName = envMatch[1];
        const escapedEnv = envName.replace('*', '\\*');
        const endRegex = new RegExp(`\\\\end\\s*\\{${escapedEnv}\\}`);
        const rest = str.slice(i + envMatch[0].length);
        const endMatch = rest.match(endRegex);
        if (endMatch) {
          flushText();
          const fullEnd = i + envMatch[0].length + endMatch.index + endMatch[0].length;
          out += str.slice(i, fullEnd);
          i = fullEnd;
          continue;
        }
      }
    }

    // Khối \[ ... \]
    if (str[i] === '\\' && str[i + 1] === '[' && !isEscapedAt(str, i)) {
      let end = i + 2;
      while (end < str.length - 1) {
        if (str[end] === '\\' && str[end + 1] === ']' && !isEscapedAt(str, end)) break;
        end += 1;
      }
      if (end < str.length - 1 && str[end] === '\\' && str[end + 1] === ']') {
        flushText();
        out += str.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }

    // Khối \( ... \)
    if (str[i] === '\\' && str[i + 1] === '(' && !isEscapedAt(str, i)) {
      let end = i + 2;
      while (end < str.length - 1) {
        if (str[end] === '\\' && str[end + 1] === ')' && !isEscapedAt(str, end)) break;
        end += 1;
      }
      if (end < str.length - 1 && str[end] === '\\' && str[end + 1] === ')') {
        flushText();
        out += str.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }

    // Khối $$ ... $$
    if (str[i] === '$' && str[i + 1] === '$' && !isEscapedAt(str, i)) {
      let end = i + 2;
      while (end < str.length - 1) {
        if (str[end] === '$' && str[end + 1] === '$' && !isEscapedAt(str, end)) break;
        end += 1;
      }
      if (end < str.length - 1 && str[end] === '$' && str[end + 1] === '$') {
        flushText();
        out += str.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }

    // Khối $ ... $ (hỗ trợ $ lồng bên trong \text{...} ở braceDepth > 0)
    if (str[i] === '$' && !isEscapedAt(str, i)) {
      const end = findClosingInlineDollar(str, i);
      if (end !== -1) {
        flushText();
        out += str.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }

    textBuf += str[i];
    i += 1;
  }

  flushText();
  return out;
}

/**
 * Chuẩn hóa văn bản ngoài công thức toán (xuống dòng \\, dấu ngoặc kép \lq\lq, \noindent...)
 */
export function cleanProseOutsideMath(str) {
  return transformTextOutsideMath(str, (txt) => {
    let s = txt;
    // Bỏ lệnh căn lề/khoảng cách/hyperref ẩn không mang nội dung
    s = replaceCommandBalanced(s, ['vspace', 'hspace', 'label', 'phantom', 'hphantom', 'vphantom', 'hypersetup'], 1, () => '', true);
    s = replaceCommandBalanced(s, ['href', 'hyperlink', 'hypertarget'], 2, (_, visibleText) => visibleText, true);
    s = replaceCommandBalanced(s, ['hyperref', 'url', 'nolinkurl'], 1, (visibleText) => visibleText, true);
    s = s.replace(/\\(?:noindent|centering|medskip|smallskip|bigskip|hfill|newpage|clearpage|allowbreak|break|phantomsection)\b\s*/g, '');
    // Dấu ngoặc kép & đơn kiểu TeX (\lq\lq ... \rq\rq, `` ... '')
    s = s.replace(/\\lq\s*\\lq\b\s*/g, '“');
    s = s.replace(/\\rq\s*\\rq\b/g, '”');
    s = s.replace(/\\lq\b/g, '‘');
    s = s.replace(/\\rq\b/g, '’');
    s = s.replace(/``/g, '“').replace(/''/g, '”');
    // Xuống dòng trong văn bản: \\ hoặc \\[4pt] (ăn luôn \n kế tiếp để không tạo dòng trống thừa)
    s = s.replace(/\\\\\*?(?:\s*\[[^\]]*\])?[ \t]*\n?/g, '\n');
    s = s.replace(/\\newline\b[ \t]*\n?/g, '\n');
    // Khoảng trắng nhỏ và ký tự đặc biệt đã escape trong văn bản thường
    s = s.replace(/\\[,;:!]\s*/g, ' ');
    s = s.replace(/\\\s+/g, ' ');
    s = s.replace(/\\&/g, '&');
    s = s.replace(/\\%/g, '%');
    s = s.replace(/\\_/g, '_');
    s = s.replace(/\\#/g, '#');
    s = s.replace(/~/g, ' ');
    // Chuẩn hóa chữ nghiêng/đậm/gạch chân ngoài toán học bằng đếm ngoặc cân bằng
    s = replaceCommandBalanced(s, ['textbf', 'textit', 'underline', 'emph', 'textrm', 'text'], 1, (inner) => inner, false);
    return s;
  });
}

/**
 * Gỡ dấu \\ thừa nằm ngay cuối bên trong \heva{...} hoặc \hoac{...}
 * để dấu ngoặc nhọn/vuông ôm sát đúng số dòng phương trình (không sinh dòng trống).
 */
function trimTrailingLatexLinebreak(inner) {
  return String(inner || '')
    .trim()
    .replace(/\\\\(?:\s*\[[^\]]*\])?\s*$/, '')
    .trim();
}

/**
 * Chuẩn hóa các macro toán học Việt Nam (\heva, \hoac, eqnarray, align...)
 * bằng đếm ngoặc cân bằng — KHÔNG BAO GIỜ cắt đứt công thức lồng nhau!
 */
export function normalizeVietnameseMathMacros(str) {
  if (!str || typeof str !== 'string') return '';
  let s = str;

  // \heva{...} -> \left\{\begin{aligned} ... \end{aligned}\right.
  s = replaceCommandBalanced(
    s,
    'heva',
    1,
    (inner) => `\\left\\{\\begin{aligned} ${trimTrailingLatexLinebreak(inner)} \\end{aligned}\\right.`,
    false
  );

  // \hoac{...} -> \left[\begin{aligned} ... \end{aligned}\right.
  s = replaceCommandBalanced(
    s,
    'hoac',
    1,
    (inner) => `\\left[\\begin{aligned} ${trimTrailingLatexLinebreak(inner)} \\end{aligned}\\right.`,
    false
  );

  // Bọc các khối \begin{align*}...\end{align*} hoặc \begin{eqnarray*}...\end{eqnarray*} đứng ngoài $...$ thành $$...$$
  s = transformTextOutsideMath(s, (txt) => txt); // giữ nguyên cấu trúc; xử lý trực tiếp bên dưới
  s = s.replace(
    /(^|[^$])\\begin\s*\{(?:eqnarray\*?|align\*?)\}([\s\S]*?)\\end\s*\{(?:eqnarray\*?|align\*?)\}/g,
    (match, prefix, body) => {
      // Nếu đã nằm trong khối toán (có dấu $ hoặc \[ ngay trước), chỉ đổi sang aligned
      if (prefix === '$' || prefix === '[') {
        return `${prefix}\\begin{aligned}${body}\\end{aligned}`;
      }
      return `${prefix}$$\\begin{aligned}${body}\\end{aligned}$$`;
    }
  );
  s = s.replace(/\\begin\s*\{eqnarray\*?\}/g, '\\begin{aligned}');
  s = s.replace(/\\end\s*\{eqnarray\*?\}/g, '\\end{aligned}');

  return s;
}

/**
 * Vá AN TOÀN các phân số đã từng bị hỏng trong dữ liệu cũ (DB cũ lưu từ bản parser trước):
 * CHỈ vá khi \dfrac / \tfrac / \frac chỉ có DUY NHẤT 1 nhóm ngoặc nhọn {A B}
 * và ký tự tiếp theo KHÔNG PHẢI dấu '{' (tránh tuyệt đối việc đụng vào phân số hợp lệ như \dfrac{x + 1}{2}).
 */
export function repairLegacyBrokenFractions(str) {
  if (!str || typeof str !== 'string') return '';
  if (!/\\(?:dfrac|tfrac|frac)\b/.test(str)) return str;

  let current = str;
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    let out = '';
    let i = 0;

    while (i < current.length) {
      if (current[i] === '\\' && !isEscapedAt(current, i)) {
        const m = current.slice(i).match(/^\\(dfrac|tfrac|frac)(?![a-zA-Z])/);
        if (m) {
          const cmd = m[0];
          let cursor = i + cmd.length;
          while (cursor < current.length && /\s/.test(current[cursor])) cursor += 1;

          const g1 = readBalancedBraces(current, cursor);
          if (g1) {
            let afterG1 = g1.endIndex;
            while (afterG1 < current.length && /\s/.test(current[afterG1])) afterG1 += 1;

            // Nếu ngay sau g1 CÓ dấu '{' -> đây là phân số HỢP LỆ \dfrac{...}{...}, TUYỆT ĐỐI KHÔNG ĐỤNG!
            if (current[afterG1] === '{') {
              out += cmd;
              i += cmd.length;
              continue;
            }

            // Chỉ chạy khi g1 bị thiếu nhóm thứ 2 (dữ liệu cũ bị biến '}{' thành khoảng trắng/xuống dòng)
            const inner = g1.content.trim();
            // Tìm khoảng trắng ở tầng ngoặc 0 (ưu tiên dấu xuống dòng \n hoặc dấu cách phân tách 2 vế)
            let splitAt = -1;
            let depth = 0;
            for (let k = 0; k < inner.length; k++) {
              const ch = inner[k];
              if (ch === '{' && !isEscapedAt(inner, k)) depth += 1;
              else if (ch === '}' && !isEscapedAt(inner, k)) depth = Math.max(0, depth - 1);
              else if (depth === 0 && /\s/.test(ch)) {
                if (ch === '\n') {
                  splitAt = k;
                  break;
                }
                if (splitAt === -1) splitAt = k;
              }
            }

            if (splitAt > 0) {
              const num = inner.slice(0, splitAt).trim();
              const den = inner.slice(splitAt + 1).trim();
              if (num && den) {
                out += `${cmd}{${num}}{${den}}`;
                i = g1.endIndex;
                changed = true;
                continue;
              }
            }
          }
        }
      }

      out += current[i];
      i += 1;
    }

    current = out;
    if (!changed) break;
  }

  return current;
}

/**
 * Làm sạch đáp án ngắn từ \shortans[]{$5813$} hoặc \shortans[]{$1{,}26$} -> "5813", "1,26"
 */
export function cleanShortAnswerValue(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();

  // Gỡ bọc $ ... $ hoặc \( ... \) nếu cả chuỗi đáp án nằm trong 1 cặp $
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('$') && s.endsWith('$') && s.length > 2) {
    const inner = s.slice(1, -1);
    if (!inner.includes('$')) s = inner.trim();
  } else if (s.startsWith('\\(') && s.endsWith('\\)')) {
    s = s.slice(2, -2).trim();
  }

  // Gỡ \textbf{...}, \text{...}, \mathrm{...} bọc ngoài
  s = replaceCommandBalanced(s, ['textbf', 'text', 'mathrm', 'mathbf'], 1, (inner) => inner, false);

  // Chuẩn hóa số thập phân & dấu phân cách hàng nghìn kiểu LaTeX VN: 0{,}64 -> 0,64 ; 5\,813 -> 5813
  s = s.replace(/\{\s*,\s*\}/g, ',');
  s = s.replace(/\{\s*\.\s*\}/g, '.');
  s = s.replace(/(\d)\\[,;:!]\s*(\d)/g, '$1$2');
  s = s.replace(/\\[,;:!]/g, '');

  // Gỡ ngoặc bọc ngoài cùng nếu toàn bộ chỉ là {5813}
  if (s.startsWith('{') && s.endsWith('}') && !s.startsWith('\\{')) {
    const grp = readBalancedBraces(s, 0);
    if (grp && grp.endIndex === s.length) {
      s = grp.content.trim();
    }
  }

  return s.trim();
}

/**
 * Gỡ ngoặc nhọn bọc ngoài thừa duy nhất khi toàn bộ chuỗi được bọc bởi cặp { ... } tương ứng
 * (KHÔNG bao giờ cắt ngoặc } của lệnh LaTeX ở cuối chuỗi).
 */
function unwrapOuterBracesSafely(str) {
  let s = String(str || '').trim();
  while (s.startsWith('{') && !s.startsWith('\\{')) {
    const grp = readBalancedBraces(s, 0);
    if (grp && grp.endIndex === s.length) {
      s = grp.content.trim();
    } else {
      break;
    }
  }
  return s;
}

export const IMAGE_PLACEHOLDER_TOKEN = '[[IMAGE]]';

/**
 * Tách nội dung câu hỏi quanh dấu neo [[IMAGE]] để hiển thị hình/bảng ĐÚNG VỊ TRÍ như đề gốc
 * (VD: Câu dẫn ở trên -> Bảng số liệu ở giữa -> Câu hỏi "Độ lệch chuẩn... là" ở dưới).
 */
export function splitQuestionContentByImage(content) {
  const raw = String(content || '');
  const idx = raw.indexOf(IMAGE_PLACEHOLDER_TOKEN);
  if (idx === -1) {
    return { hasInlineMarker: false, before: raw.trim(), after: '' };
  }
  const before = raw.slice(0, idx).trim();
  const after = raw
    .slice(idx + IMAGE_PLACEHOLDER_TOKEN.length)
    .split(IMAGE_PLACEHOLDER_TOKEN)
    .join('\n')
    .trim();
  if (!after) {
    return { hasInlineMarker: false, before, after: '' };
  }
  return { hasInlineMarker: true, before, after };
}

// Danh sách màu cơ bản & từ khóa TikZ — KHÔNG bao giờ ghi đè từ preamble để tránh vỡ cú pháp cyan!50 hay color=...
const BUILTIN_XCOLOR_NAMES = new Set([
  'red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'black', 'white',
  'gray', 'darkgray', 'lightgray', 'brown', 'lime', 'olive', 'orange',
  'pink', 'purple', 'teal', 'violet',
  'color', 'fill', 'draw', 'text', 'line', 'node', 'path', 'font',
  'scale', 'shift', 'opacity', 'dashed', 'dotted', 'thick', 'thin',
  'none', 'solid', 'above', 'below', 'left', 'right', 'midway', 'sloped',
]);

/**
 * Trích xuất các định nghĩa màu tùy chỉnh (\definecolor, \colorlet) và lệnh phụ (\def)
 * ở phần đầu file .tex (preamble) — lưu dạng lệnh gốc an toàn để chèn đúng cách vào TikZ
 * mà KHÔNG bao giờ ghi đè màu chuẩn (cyan, blue...) hay biến 1 ký tự (a, b, c, d, h, m...).
 */
export function extractTexPreambleDefs(rawText) {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  const firstExIdx = normalized.search(/\\begin\s*\{ex\}/);
  const preamble = firstExIdx > 0 ? stripLatexComments(normalized.slice(0, firstExIdx)) : '';

  const colorDecls = {};
  const defs = [];

  const collectFrom = (chunk) => {
    if (!chunk) return;

    // \definecolor{ten}{RGB|rgb|HTML|cmyk}{...}
    const defColorRegex = /\\definecolor\s*\{([a-zA-Z][a-zA-Z0-9_-]{1,30})\}\s*\{(RGB|rgb|HTML|cmyk|gray)\}\s*\{([^}\n]+)\}/g;
    let m;
    while ((m = defColorRegex.exec(chunk)) !== null) {
      const name = m[1].trim();
      if (BUILTIN_XCOLOR_NAMES.has(name.toLowerCase())) continue;
      colorDecls[name] = m[0];
    }

    // \colorlet{ten}{cyan!60!white}
    const colorLetRegex = /\\colorlet\s*\{([a-zA-Z][a-zA-Z0-9_-]{1,30})\}\s*\{([^}\n]+)\}/g;
    while ((m = colorLetRegex.exec(chunk)) !== null) {
      const name = m[1].trim();
      if (BUILTIN_XCOLOR_NAMES.has(name.toLowerCase())) continue;
      colorDecls[name] = m[0];
    }

    // Chỉ lấy \def\tenDai{gia_tri} có ít nhất 2 chữ cái (bỏ qua \a, \b, \c, \d, \x, \y dễ đụng lệnh gốc!)
    const defRegex = /\\def\s*\\([a-zA-Z]{2,20})\s*\{([^{}\n]{1,60})\}/g;
    while ((m = defRegex.exec(chunk)) !== null) {
      defs.push({ name: m[1], code: m[0] });
    }
  };

  collectFrom(preamble);
  return { colorDecls, defs };
}

/**
 * Dọn rác bao quanh môi trường bảng/hình vẽ nhưng tuyệt đối KHÔNG phá cặp }{ của LaTeX.
 */
function cleanBlockWrappers(str) {
  if (!str) return '';
  let s = str;
  s = s.replace(/\\begin\s*\{(?:center|table|figure|flushleft|flushright)\}(?:[ \t]*\[(?!\[)[^\]]*\])?/g, '');
  s = s.replace(/\\end\s*\{(?:center|table|figure|flushleft|flushright)\}/g, '');
  s = s.replace(/\\begin\s*\{minipage\}(?:[ \t]*\[(?!\[)[^\]]*\])?\s*\{[^}]*\}/g, '');
  s = s.replace(/\\end\s*\{minipage\}/g, '');
  s = replaceCommandBalanced(s, ['resizebox', 'scalebox'], 2, (_, body) => body, true);
  // Gỡ cặp ngoặc rỗng {} sinh ra sau khi đã rút tikzpicture/tabular ra khỏi đối số thứ 2
  s = s.replace(/\{\s*\}/g, '');
  // Nếu đoạn văn bản ngay trước \noindent bị ngắt giữa chừng (không kết thúc bằng dấu câu . ? ! :), nối bằng dấu cách
  s = s.replace(/([^\n.?!:;}])\s*\n+\s*\\noindent\s*/g, '$1 ');
  s = cleanProseOutsideMath(s);
  s = normalizeVietnameseMathMacros(s);
  s = unwrapOuterBracesSafely(s);
  // Dọn khoảng trắng/tab đầu dòng (thụt lề của file .tex) & gom tối đa 2 dòng trống liên tiếp
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return s;
}

/**
 * Chuẩn hóa dấu neo [[IMAGE]] sau khi làm sạch văn bản:
 *  - Gộp nhiều dấu [[IMAGE]] liên tiếp thành 1 dấu duy nhất
 *  - Chỉ giữ [[IMAGE]] khi thực sự có chữ nằm PHÍA DƯỚI ảnh/bảng; nếu ảnh đã ở cuối đề thì bỏ dấu neo.
 */
function finalizeInlineImageMarker(cleanedText) {
  if (!cleanedText || !cleanedText.includes(IMAGE_PLACEHOLDER_TOKEN)) return cleanedText;

  // Giữ lại dấu [[IMAGE]] đầu tiên và xóa các dấu trùng lặp phía sau (khi 1 câu có 2 hình/bảng ghép chung thành 1 ảnh)
  const firstIdx = cleanedText.indexOf(IMAGE_PLACEHOLDER_TOKEN);
  const before = cleanedText.slice(0, firstIdx).trim();
  const after = cleanedText
    .slice(firstIdx + IMAGE_PLACEHOLDER_TOKEN.length)
    .split(IMAGE_PLACEHOLDER_TOKEN)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!after) return before;
  if (!before) return `${IMAGE_PLACEHOLDER_TOKEN}\n${after}`;
  return `${before}\n${IMAGE_PLACEHOLDER_TOKEN}\n${after}`;
}

/**
 * Trích xuất toàn bộ các câu hỏi \begin{ex}...\end{ex} trong file .tex
 * với thuật toán đếm ngoặc cân bằng chính xác 100%.
 */
export function parseTexExBlocks(rawText) {
  const normalizedRaw = String(rawText || '').replace(/\r\n?/g, '\n');
  const filePreambleDefs = extractTexPreambleDefs(normalizedRaw);
  const questions = [];

  const exRegex = /\\begin\s*\{ex\}([\s\S]*?)\\end\s*\{ex\}/g;
  let match;
  let index = 0;

  while ((match = exRegex.exec(normalizedRaw)) !== null) {
    const blockStartChar = match.index;
    const lineIdx = normalizedRaw.slice(0, blockStartChar).split('\n').length - 1;
    let body = match[1] || '';

    // 1. Bảo vệ các khối TikZ & Bảng biểu trước khi gỡ comment hay mở rộng lệnh
    const tikzStore = [];
    const tableStore = [];
    const inlineSkipMediaTokens = new Set();

    body = body.replace(/\\begin\s*\{tikzpicture\}[\s\S]*?\\end\s*\{tikzpicture\}?/g, (m) => {
      const fixed = m.trim().endsWith('}') ? m.trim() : `${m.trim()}}`;
      const token = `__TIKZ_TOKEN_${tikzStore.length}__`;
      tikzStore.push(fixed);
      return token;
    });

    body = body.replace(
      /\\begin\s*\{(tabularx?|tabular\*|longtable)\}[\s\S]*?\\end\s*\{\1\}?/g,
      (m) => {
        const fixed = m.trim().endsWith('}') ? m.trim() : `${m.trim()}}`;
        const token = `__TABLE_TOKEN_${tableStore.length}__`;
        tableStore.push(fixed);
        return token;
      }
    );

    // 2. Gỡ bình luận LaTeX (% ... hết dòng), vẫn giữ nguyên \% trong đề bài
    body = stripLatexComments(body);

    // Thu thêm \definecolor / \colorlet cục bộ nằm ngay trong \begin{ex} (nếu có)
    const localColorDecls = { ...filePreambleDefs.colorDecls };
    body = body.replace(
      /\\definecolor\s*\{([a-zA-Z][a-zA-Z0-9_-]{1,30})\}\s*\{(RGB|rgb|HTML|cmyk|gray)\}\s*\{([^}\n]+)\}/g,
      (full, n) => {
        const name = n.trim();
        if (!BUILTIN_XCOLOR_NAMES.has(name.toLowerCase())) {
          localColorDecls[name] = full;
        }
        return '';
      }
    );
    body = body.replace(
      /\\colorlet\s*\{([a-zA-Z][a-zA-Z0-9_-]{1,30})\}\s*\{([^}\n]+)\}/g,
      (full, n) => {
        const name = n.trim();
        if (!BUILTIN_XCOLOR_NAMES.has(name.toLowerCase())) {
          localColorDecls[name] = full;
        }
        return '';
      }
    );

    // 3. Mở gói \immini[thm]{nội dung}{hình ảnh} bằng đếm ngoặc cân bằng (KHÔNG để sót }{!)
    // Nếu arg1 bị ngắt giữa câu (không kết thúc bằng . ? ! :) và arg2 chỉ chứa hình/bảng,
    // đánh dấu token của arg2 không chèn [[IMAGE]] giữa câu để nối liền câu văn tự nhiên (VD: Câu 21).
    body = replaceCommandBalanced(
      body,
      ['immini', 'imminiL', 'imminiR'],
      2,
      (arg1, arg2) => {
        const a = arg1.trim();
        const b = arg2.trim();
        if (!b) return a;
        if (!a) return b;
        const endsSentence = /[.?!:]$/.test(a.replace(/\\shortans[\s\S]*$/, '').trim());
        const bOnlyMedia = /^(?:__(?:TIKZ|TABLE)_TOKEN_\d+__\s*)+$/.test(b);
        if (!endsSentence && bOnlyMedia) {
          const toks = b.match(/__(?:TIKZ|TABLE)_TOKEN_\d+__/g) || [];
          toks.forEach((t) => inlineSkipMediaTokens.add(t));
        }
        return `${a}\n${b}`;
      },
      true
    );

    // 4. Tách Lời Giải (\begin{loigiai}...\end{loigiai} hoặc \loigiai[...]{...}) bằng đếm ngoặc cân bằng
    let explanation = '';
    const beginLgMatch = body.match(/\\begin\s*\{loigiai\}([\s\S]*?)\\end\s*\{loigiai\}/);
    if (beginLgMatch) {
      explanation = beginLgMatch[1];
      body = body.replace(beginLgMatch[0], '');
    } else {
      const lgMatch = body.match(/\\loigiai(?![a-zA-Z])/);
      if (lgMatch) {
        const afterCmd = lgMatch.index + lgMatch[0].length;
        const extractedLg = extractNBalancedBraces(body, afterCmd, 1, true);
        if (extractedLg.results.length === 1) {
          explanation = extractedLg.results[0];
          body = body.slice(0, lgMatch.index) + body.slice(extractedLg.endIndex);
        } else {
          body = body.slice(0, lgMatch.index);
        }
      }
    }

    // Mở gói \immini bên trong lời giải (nếu lồng trong \loigiai{ \immini{...}{...} })
    if (explanation) {
      explanation = replaceCommandBalanced(
        explanation,
        ['immini', 'imminiL', 'imminiR'],
        2,
        (arg1, arg2) => `${arg1.trim()}\n${arg2.trim()}`,
        true
      );
    }

    // 5. Tách phương án trắc nghiệm / Đúng-Sai (\choice, \choiceTF, \choiceTFt, \motcot, \haicot, \boncot)
    let options = ['', '', '', ''];
    let correctOpt = '';
    let questionType = 'fill_blank';

    const choiceCmdMatch = body.match(
      /\\(choiceTFt|choiceTF|choicetf|choice|motcot|haicot|boncot)(?![a-zA-Z])/
    );

    if (choiceCmdMatch) {
      const cmdName = choiceCmdMatch[1];
      const isTF = /tf/i.test(cmdName);
      questionType = isTF ? 'true_false' : 'multiple_choice';

      const afterCmd = choiceCmdMatch.index + choiceCmdMatch[0].length;
      const extracted = extractNBalancedBraces(body, afterCmd, 4, true);

      if (extracted.results.length === 4) {
        if (isTF) {
          const tfAnswers = [];
          extracted.results.forEach((opt, idx) => {
            tfAnswers.push(/\\(?:TrueEX|True|true)(?![a-zA-Z])/.test(opt) ? 'T' : 'F');
            options[idx] = opt.replace(/\\(?:TrueEX|True|true)(?![a-zA-Z])\s*/g, '').trim();
          });
          correctOpt = tfAnswers.join(',');
        } else {
          correctOpt = 'A';
          extracted.results.forEach((opt, idx) => {
            if (/\\(?:TrueEX|True|true)(?![a-zA-Z])/.test(opt)) {
              correctOpt = ['A', 'B', 'C', 'D'][idx];
            }
            options[idx] = opt.replace(/\\(?:TrueEX|True|true)(?![a-zA-Z])\s*/g, '').trim();
          });
        }
        body = body.slice(0, choiceCmdMatch.index) + body.slice(extracted.endIndex);
      }
    } else {
      // 6. Tách đáp án ngắn (\shortans[...]{...} / \kq{...} / \dapan{...}) bằng đếm ngoặc cân bằng
      const shortCmdMatch = body.match(/\\(shortans|kq|dapan)(?![a-zA-Z])\*?/);
      if (shortCmdMatch) {
        const afterCmd = shortCmdMatch.index + shortCmdMatch[0].length;
        const extractedShort = extractNBalancedBraces(body, afterCmd, 1, true);
        if (extractedShort.results.length === 1) {
          questionType = 'fill_blank';
          correctOpt = cleanShortAnswerValue(extractedShort.results[0]);
          body = body.slice(0, shortCmdMatch.index) + body.slice(extractedShort.endIndex);
        }
      }
    }

    // 7. Thu thập TikZ & Bảng thuộc ĐỀ BÀI và CÁC PHƯƠNG ÁN (KHÔNG trộn hình lời giải vào đề bài)
    // Đồng thời chèn dấu neo [[IMAGE]] đúng vị trí bảng/hình trong đề bài!
    const stemTikzCodes = [];
    const stemTabularCodes = [];

    const popTikzTokens = (textStr, collect, placeInlineMarker = false) =>
      String(textStr || '').replace(/__TIKZ_TOKEN_(\d+)__/g, (fullTok, numStr) => {
        const code = tikzStore[Number(numStr)];
        if (collect && code) collect.push(code);
        if (placeInlineMarker && !inlineSkipMediaTokens.has(fullTok)) {
          return `\n${IMAGE_PLACEHOLDER_TOKEN}\n`;
        }
        return '';
      });

    const popTableTokens = (textStr, collect, restoreRaw = false, placeInlineMarker = false) =>
      String(textStr || '').replace(/__TABLE_TOKEN_(\d+)__/g, (fullTok, numStr) => {
        const code = tableStore[Number(numStr)];
        if (collect && code) collect.push(code);
        if (restoreRaw && code) return `\n${code}\n`;
        if (placeInlineMarker && !inlineSkipMediaTokens.has(fullTok)) {
          return `\n${IMAGE_PLACEHOLDER_TOKEN}\n`;
        }
        return '';
      });

    body = popTikzTokens(body, stemTikzCodes, true);
    body = popTableTokens(body, stemTabularCodes, false, true);
    options = options.map((opt) => popTikzTokens(opt, stemTikzCodes, false));
    options = options.map((opt) => popTableTokens(opt, null, true, false));

    // Trong lời giải: gỡ TikZ (tránh hiện code thô) và KHÔI PHỤC bảng (để SafeLatex vẽ bảng HTML đẹp!)
    explanation = popTikzTokens(explanation, null, false);
    explanation = popTableTokens(explanation, null, true, false);

    // 8. Làm sạch vỏ bọc & chuẩn hóa văn bản/công thức + hoàn thiện vị trí [[IMAGE]]
    const cleanContent = finalizeInlineImageMarker(cleanBlockWrappers(body));
    const cleanOptions = options.map((opt) => cleanBlockWrappers(opt));
    const cleanExplanation = cleanBlockWrappers(explanation);

    questions.push({
      id: index + 1,
      type: questionType,
      content: cleanContent,
      opt_a: cleanOptions[0],
      opt_b: cleanOptions[1],
      opt_c: cleanOptions[2],
      opt_d: cleanOptions[3],
      correct_opt: correctOpt,
      image_file: null,
      image_preview: null,
      lineIndex: lineIdx,
      explanation: cleanExplanation,
      tikz_codes: stemTikzCodes,
      tabular_codes: stemTabularCodes,
      tikz_preamble: {
        colorDecls: localColorDecls,
        defs: filePreambleDefs.defs,
      },
    });

    index += 1;
  }

  return questions;
}
