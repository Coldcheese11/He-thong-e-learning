/**
 * Bộ phân tích và vẽ bảng LaTeX (\begin{tabular} / \begin{tabularx} / \begin{array})
 * thành ảnh PNG sắc nét (Retina 2x) giống bảng sách giáo khoa chuẩn.
 * Hoạt động 100% offline trên Canvas, không phụ thuộc server ngoài và không bị lỗi CORS.
 */

const MATH_SYMBOLS = {
  '\\infty': '∞',
  '\\pi': 'π',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\Delta': 'Δ',
  '\\theta': 'θ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\sigma': 'σ',
  '\\omega': 'ω',
  '\\Omega': 'Ω',
  '\\varphi': 'φ',
  '\\phi': 'φ',
  '\\le': '≤',
  '\\leq': '≤',
  '\\leqslant': '≤',
  '\\ge': '≥',
  '\\geq': '≥',
  '\\geqslant': '≥',
  '\\ne': '≠',
  '\\neq': '≠',
  '\\approx': '≈',
  '\\equiv': '≡',
  '\\pm': '±',
  '\\mp': '∓',
  '\\cdot': '·',
  '\\times': '×',
  '\\div': '÷',
  '\\in': '∈',
  '\\notin': '∉',
  '\\subset': '⊂',
  '\\subseteq': '⊆',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\emptyset': '∅',
  '\\varnothing': '∅',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\to': '→',
  '\\rightarrow': '→',
  '\\leftarrow': '←',
  '\\Rightarrow': '⇒',
  '\\Leftrightarrow': '⇔',
  '\\circ': '°',
  '\\degree': '°',
  '\\ldots': '…',
  '\\cdots': '⋯',
  '\\dots': '…',
  '\\colon': ':',
  '\\,': ' ',
  '\\;': ' ',
  '\\:': ' ',
  '\\!': '',
  '\\quad': '  ',
  '\\qquad': '   ',
  '\\%': '%',
  '\\&': '&',
  '\\_': '_',
  '\\{': '{',
  '\\}': '}',
  '\\mathbb{R}': 'ℝ',
  '\\mathbb{N}': 'ℕ',
  '\\mathbb{Z}': 'ℤ',
  '\\mathbb{Q}': 'ℚ',
  '\\mathbb{C}': 'ℂ',
};

function readBalancedGroup(str, startIdx) {
  if (str[startIdx] !== '{') return null;
  let depth = 0;
  let out = '';
  for (let i = startIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '{') {
      if (depth > 0) out += ch;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return { content: out, endIndex: i + 1 };
      out += ch;
    } else {
      out += ch;
    }
  }
  return null;
}

function cleanPlainMathText(raw) {
  let s = String(raw || '');
  s = s.replace(/\{\s*,\s*\}/g, ',');
  s = s.replace(/\\(?:textbf|textit|textrm|text|mathrm|mathbf|emph|underline|operatorname)\s*\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\left\s*/g, '').replace(/\\right\s*/g, '');
  s = s.replace(/\\displaystyle\s*/g, '');
  s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  s = s.replace(/\\overrightarrow\s*\{([^{}]*)\}/g, '$1⃗');
  s = s.replace(/\\vec\s*\{([^{}]*)\}/g, '$1⃗');
  s = s.replace(/\\bar\s*\{([^{}]*)\}/g, '$1̄');

  for (const [cmd, sym] of Object.entries(MATH_SYMBOLS)) {
    s = s.split(cmd).join(sym);
  }
  s = s.replace(/\\(?:sin|cos|tan|cot|log|ln|lim|max|min)\b/g, (m) => m.slice(1));
  s = s.replace(/[{}]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Tách nội dung 1 ô bảng thành mảng token để vẽ đúng phân số, mũ, chỉ số dưới & chữ in đậm/nghiêng
 */
function tokenizeCellContent(rawCell) {
  let text = String(rawCell || '').trim();
  if (!text) return [];

  // Rút bỏ \textbf{...} ở ngoài cùng để đánh dấu in đậm
  let defaultBold = false;
  const boldOuter = text.match(/^\\textbf\s*\{([\s\S]*)\}$/);
  if (boldOuter) {
    defaultBold = true;
    text = boldOuter[1].trim();
  }

  // Rút bỏ \multirow{n}{*}{content}
  text = text.replace(/\\multirow\s*\{[^}]*\}\s*\{[^}]*\}\s*\{([\s\S]*?)\}/g, '$1');
  // Chuẩn hóa {,} thành dấu phẩy thập phân VN
  text = text.replace(/\{\s*,\s*\}/g, ',');
  // Xử lý \left, \right, \displaystyle
  text = text.replace(/\\left\s*/g, '').replace(/\\right\s*/g, '').replace(/\\displaystyle\s*/g, '');

  const tokens = [];
  let inMath = false;
  let i = 0;

  const pushText = (str, italic = false, bold = defaultBold) => {
    if (!str) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === 'text' && prev.italic === italic && prev.bold === bold) {
      prev.text += str;
    } else {
      tokens.push({ type: 'text', text: str, italic, bold });
    }
  };

  while (i < text.length) {
    // Chuyển chế độ $...$
    if (text[i] === '$' && text[i - 1] !== '\\') {
      if (text[i + 1] === '$') {
        inMath = !inMath;
        i += 2;
      } else {
        inMath = !inMath;
        i += 1;
      }
      continue;
    }

    // \( hoặc \)
    if (text.startsWith('\\(', i) || text.startsWith('\\)', i)) {
      inMath = text.startsWith('\\(', i);
      i += 2;
      continue;
    }

    // Phân số \dfrac{a}{b} hoặc \frac{a}{b}
    if (text.startsWith('\\dfrac', i) || text.startsWith('\\frac', i)) {
      const cmdLen = text.startsWith('\\dfrac', i) ? 6 : 5;
      let cursor = i + cmdLen;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      const g1 = readBalancedGroup(text, cursor);
      if (g1) {
        let c2 = g1.endIndex;
        while (c2 < text.length && /\s/.test(text[c2])) c2++;
        const g2 = readBalancedGroup(text, c2);
        if (g2) {
          tokens.push({
            type: 'frac',
            num: cleanPlainMathText(g1.content),
            den: cleanPlainMathText(g2.content),
            bold: defaultBold,
          });
          i = g2.endIndex;
          continue;
        }
      }
    }

    // \textbf{...} hoặc \textit{...}
    if (text.startsWith('\\textbf', i) || text.startsWith('\\mathbf', i)) {
      let cursor = i + 7;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      const g = readBalancedGroup(text, cursor);
      if (g) {
        pushText(cleanPlainMathText(g.content), false, true);
        i = g.endIndex;
        continue;
      }
    }
    if (text.startsWith('\\textit', i) || text.startsWith('\\emph', i)) {
      const cmdLen = text.startsWith('\\textit', i) ? 7 : 5;
      let cursor = i + cmdLen;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      const g = readBalancedGroup(text, cursor);
      if (g) {
        pushText(cleanPlainMathText(g.content), true, defaultBold);
        i = g.endIndex;
        continue;
      }
    }

    // \sqrt{...}
    if (text.startsWith('\\sqrt', i)) {
      let cursor = i + 5;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      const g = readBalancedGroup(text, cursor);
      if (g) {
        pushText(`√(${cleanPlainMathText(g.content)})`, false, defaultBold);
        i = g.endIndex;
        continue;
      }
    }

    // Chỉ số trên ^ và chỉ số dưới _ (trong math)
    if (inMath && (text[i] === '^' || text[i] === '_')) {
      const kind = text[i] === '^' ? 'sup' : 'sub';
      let cursor = i + 1;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      if (text[cursor] === '{') {
        const g = readBalancedGroup(text, cursor);
        if (g) {
          tokens.push({ type: kind, text: cleanPlainMathText(g.content), bold: defaultBold });
          i = g.endIndex;
          continue;
        }
      } else if (cursor < text.length) {
        let single = text[cursor];
        let nextIdx = cursor + 1;
        if (single === '\\') {
          const m = text.slice(cursor).match(/^\\[a-zA-Z]+/);
          if (m) {
            single = cleanPlainMathText(m[0]);
            nextIdx = cursor + m[0].length;
          }
        }
        tokens.push({ type: kind, text: single, bold: defaultBold });
        i = nextIdx;
        continue;
      }
    }

    // Các ký hiệu LaTeX bắt đầu bằng \
    if (text[i] === '\\') {
      let matched = false;
      for (const [cmd, sym] of Object.entries(MATH_SYMBOLS)) {
        if (text.startsWith(cmd, i)) {
          const nextCh = text[i + cmd.length];
          const isWordCmd = /^\\[a-zA-Z]+$/.test(cmd);
          if (!isWordCmd || !/[a-zA-Z]/.test(nextCh || '')) {
            pushText(sym, false, defaultBold);
            i += cmd.length;
            matched = true;
            break;
          }
        }
      }
      if (matched) continue;

      const fnMatch = text.slice(i).match(/^\\(sin|cos|tan|cot|log|ln|lim|max|min|text|textrm|mathrm)\b/);
      if (fnMatch) {
        if (['text', 'textrm', 'mathrm'].includes(fnMatch[1])) {
          let cursor = i + fnMatch[0].length;
          while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
          const g = readBalancedGroup(text, cursor);
          if (g) {
            pushText(cleanPlainMathText(g.content), false, defaultBold);
            i = g.endIndex;
            continue;
          }
        } else {
          pushText(fnMatch[1], false, defaultBold);
          i += fnMatch[0].length;
          continue;
        }
      }

      // Bỏ qua các lệnh định dạng không in ra chữ (như \centering, \small...)
      const unknownCmd = text.slice(i).match(/^\\[a-zA-Z]+\*?/);
      if (unknownCmd) {
        i += unknownCmd[0].length;
        continue;
      }
    }

    // Bỏ qua ngoặc nhọn bọc nhóm đơn thuần
    if (text[i] === '{' || text[i] === '}') {
      i += 1;
      continue;
    }

    // Ký tự thường hoặc biến toán học in nghiêng
    const ch = text[i];
    const isMathVar = inMath && /^[a-zA-Z]$/.test(ch);
    pushText(ch, isMathVar, defaultBold);
    i += 1;
  }

  return tokens;
}

/**
 * Mở rộng đặc tả cột kiểu *{6}{c|} thành chuỗi chuẩn |c|c|c|...
 */
function expandColumnSpec(rawSpec) {
  let spec = String(rawSpec || '');
  let safety = 0;
  while (/\*\s*\{(\d+)\}\s*\{([^{}]*)\}/.test(spec) && safety < 10) {
    spec = spec.replace(/\*\s*\{(\d+)\}\s*\{([^{}]*)\}/g, (_, count, inner) =>
      inner.repeat(Math.min(30, Number(count) || 1))
    );
    safety += 1;
  }

  const cols = [];
  const vLines = new Set();
  let colIdx = 0;
  let i = 0;

  while (i < spec.length) {
    const ch = spec[i];
    if (ch === '|') {
      vLines.add(colIdx);
      i += 1;
    } else if (ch === 'c' || ch === 'l' || ch === 'r' || ch === 'X') {
      cols.push(ch === 'X' ? 'c' : ch);
      colIdx += 1;
      i += 1;
    } else if (ch === 'p' || ch === 'm' || ch === 'b') {
      cols.push('c');
      colIdx += 1;
      const g = readBalancedGroup(spec, i + 1);
      i = g ? g.endIndex : i + 1;
    } else if (ch === '>' || ch === '<' || ch === '@') {
      const g = readBalancedGroup(spec, i + 1);
      i = g ? g.endIndex : i + 1;
    } else {
      i += 1;
    }
  }

  return { cols, vLines };
}

/**
 * Phân tích mã \begin{tabular} / \begin{tabularx} / \begin{longtable} / \begin{array} thành cấu trúc bảng
 */
export function parseLatexTabular(tabularCode) {
  if (!tabularCode || typeof tabularCode !== 'string') return null;

  // Hỗ trợ \begin{tabular}[pos]{spec}, \begin{tabularx}{width}{spec}, \begin{tabular*}{width}{spec}, \begin{longtable}[pos]{spec}, \begin{array}{spec}
  const beginMatch = tabularCode.match(
    /\\begin\s*\{(tabularx?|tabular\*|longtable|array)\}/
  );
  let colSpec = '';
  let bodyStart = 0;

  if (beginMatch) {
    const envName = beginMatch[1];
    if (envName === 'tabularx' || envName === 'tabular*') {
      const escapedEnv = envName.replace('*', '\\*');
      const xMatch = tabularCode.match(
        new RegExp(`\\\\begin\\s*\\{${escapedEnv}\\}(?:\\s*\\[[^\\]]*\\])?\\s*\\{[^}]*\\}\\s*\\{([^}]*)\\}`)
      );
      if (xMatch) {
        colSpec = xMatch[1];
        bodyStart = xMatch.index + xMatch[0].length;
      }
    } else {
      const stdMatch = tabularCode.match(
        new RegExp(`\\\\begin\\s*\\{${envName}\\}(?:\\s*\\[[^\\]]*\\])?\\s*\\{([^}]*)\\}`)
      );
      if (stdMatch) {
        colSpec = stdMatch[1];
        bodyStart = stdMatch.index + stdMatch[0].length;
      }
    }
  }

  const endIdx = tabularCode.search(/\\end\s*\{(tabularx?|tabular\*|longtable|array)\}/);
  let body =
    endIdx !== -1 ? tabularCode.slice(bodyStart, endIdx) : tabularCode.slice(bodyStart);

  // Loại bỏ các lệnh đặc thù của longtable nếu có (\endhead, \endfirsthead, \endfoot, \endlastfoot, \caption{...})
  body = body
    .replace(/\\(?:endfirsthead|endhead|endfoot|endlastfoot)\b/g, '')
    .replace(/\\caption(?:\[[^\]]*\])?\s*\{[^}]*\}\s*(?:\\\\)?/g, '');

  const { cols, vLines } = expandColumnSpec(colSpec);

  // Tách hàng theo \\ (kèm tùy chọn \\[4pt]) hoặc \tabularnewline
  const rawSegments = body.split(/\\\\(?:\s*\[[^\]]*\])?|\\tabularnewline/);

  const rows = [];
  const hLines = new Set(); // Chỉ số đường ngang (0 = trên cùng, rows.length = dưới cùng)

  for (const seg of rawSegments) {
    let chunk = seg.trim();
    if (!chunk) continue;

    // Kiểm tra \hline / \toprule / \midrule / \bottomrule ở đầu đoạn
    const leadingLineRegex = /^(?:\\hline|\\toprule|\\midrule|\\bottomrule|\\cline\{[^}]*\})\s*/;
    while (leadingLineRegex.test(chunk)) {
      hLines.add(rows.length);
      chunk = chunk.replace(leadingLineRegex, '').trim();
    }

    // Kiểm tra \hline ở cuối đoạn (thường nằm ở đoạn cuối cùng sau hàng cuối)
    let hasTrailingLine = false;
    const trailingLineRegex = /\s*(?:\\hline|\\bottomrule|\\midrule|\\cline\{[^}]*\})$/;
    while (trailingLineRegex.test(chunk)) {
      hasTrailingLine = true;
      chunk = chunk.replace(trailingLineRegex, '').trim();
    }

    if (chunk) {
      // Tách ô theo dấu & không bị escape (\&)
      const rawCells = chunk.split(/(?<!\\)&/);
      const parsedCells = [];
      for (const rawCell of rawCells) {
        let cellStr = rawCell.trim();
        let colSpan = 1;
        let align = null;

        const multiMatch = cellStr.match(/^\\multicolumn\s*\{(\d+)\}\s*\{([^}]*)\}\s*\{([\s\S]*)\}$/);
        if (multiMatch) {
          colSpan = Math.max(1, Number(multiMatch[1]) || 1);
          const specCh = multiMatch[2].match(/[lcr]/);
          if (specCh) align = specCh[0];
          cellStr = multiMatch[3].trim();
        }

        parsedCells.push({
          raw: cellStr,
          tokens: tokenizeCellContent(cellStr),
          colSpan,
          align,
        });
      }
      rows.push(parsedCells);
    }

    if (hasTrailingLine) {
      hLines.add(rows.length);
    }
  }

  if (rows.length === 0) return null;

  const numCols = Math.max(
    cols.length,
    ...rows.map((r) => r.reduce((sum, cell) => sum + cell.colSpan, 0))
  );

  // Nếu colSpec không ghi | nhưng bảng thống kê chuẩn có \hline -> vẫn vẽ khung bảng đầy đủ gọn đẹp
  const effectiveVLines = new Set(vLines);
  if (effectiveVLines.size === 0 && hLines.size > 0) {
    for (let c = 0; c <= numCols; c++) effectiveVLines.add(c);
  }
  const effectiveHLines = new Set(hLines);
  if (effectiveHLines.size === 0) {
    for (let r = 0; r <= rows.length; r++) effectiveHLines.add(r);
  }

  return {
    rows,
    numCols,
    colAligns: Array.from({ length: numCols }, (_, i) => cols[i] || 'c'),
    vLines: effectiveVLines,
    hLines: effectiveHLines,
  };
}

const BASE_FONT_SIZE = 20;
const SERIF_STACK = '"Times New Roman", "Cambria Math", Georgia, "Segoe UI", serif';

function setCanvasFont(ctx, { size = BASE_FONT_SIZE, italic = false, bold = false } = {}) {
  const style = italic ? 'italic' : 'normal';
  const weight = bold ? '700' : '400';
  ctx.font = `${style} ${weight} ${size}px ${SERIF_STACK}`;
}

function measureTokenList(ctx, tokens) {
  let width = 0;
  let height = BASE_FONT_SIZE * 1.35;

  for (const tk of tokens) {
    if (tk.type === 'text') {
      setCanvasFont(ctx, { size: BASE_FONT_SIZE, italic: tk.italic, bold: tk.bold });
      width += ctx.measureText(tk.text).width;
    } else if (tk.type === 'sup' || tk.type === 'sub') {
      setCanvasFont(ctx, { size: Math.round(BASE_FONT_SIZE * 0.72), bold: tk.bold });
      width += ctx.measureText(tk.text).width + 1;
      height = Math.max(height, BASE_FONT_SIZE * 1.55);
    } else if (tk.type === 'frac') {
      const fSize = Math.round(BASE_FONT_SIZE * 0.8);
      setCanvasFont(ctx, { size: fSize, bold: tk.bold });
      const wNum = ctx.measureText(tk.num).width;
      const wDen = ctx.measureText(tk.den).width;
      width += Math.max(wNum, wDen) + 12;
      height = Math.max(height, fSize * 2.55);
    }
  }

  return { width: Math.ceil(width), height: Math.ceil(height) };
}

function drawTokenList(ctx, tokens, startX, centerY) {
  let x = startX;
  ctx.fillStyle = '#111827';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  for (const tk of tokens) {
    if (tk.type === 'text') {
      setCanvasFont(ctx, { size: BASE_FONT_SIZE, italic: tk.italic, bold: tk.bold });
      ctx.fillText(tk.text, x, centerY);
      x += ctx.measureText(tk.text).width;
    } else if (tk.type === 'sup') {
      setCanvasFont(ctx, { size: Math.round(BASE_FONT_SIZE * 0.72), bold: tk.bold });
      ctx.fillText(tk.text, x, centerY - BASE_FONT_SIZE * 0.34);
      x += ctx.measureText(tk.text).width + 1;
    } else if (tk.type === 'sub') {
      setCanvasFont(ctx, { size: Math.round(BASE_FONT_SIZE * 0.72), bold: tk.bold });
      ctx.fillText(tk.text, x, centerY + BASE_FONT_SIZE * 0.28);
      x += ctx.measureText(tk.text).width + 1;
    } else if (tk.type === 'frac') {
      const fSize = Math.round(BASE_FONT_SIZE * 0.8);
      setCanvasFont(ctx, { size: fSize, bold: tk.bold });
      const wNum = ctx.measureText(tk.num).width;
      const wDen = ctx.measureText(tk.den).width;
      const boxW = Math.max(wNum, wDen) + 8;

      ctx.textAlign = 'center';
      ctx.fillText(tk.num, x + boxW / 2 + 2, centerY - fSize * 0.65);
      ctx.fillText(tk.den, x + boxW / 2 + 2, centerY + fSize * 0.68);

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x + 2, centerY);
      ctx.lineTo(x + boxW + 2, centerY);
      ctx.stroke();

      ctx.textAlign = 'left';
      x += boxW + 4;
    }
  }
}

/**
 * Render mã \begin{tabular}...\end{tabular} thành chuỗi PNG Data URL sắc nét (2x Retina)
 */
export function renderLatexTableToPng(tabularCode) {
  if (typeof document === 'undefined') return null;
  const table = parseLatexTabular(tabularCode);
  if (!table) return null;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;

  const padX = 20;
  const padY = 12;
  const minColW = 64;
  const colWidths = Array(table.numCols).fill(minColW);
  const rowHeights = Array(table.rows.length).fill(46);

  // Đo kích thước từng ô đơn trước
  table.rows.forEach((row, rIdx) => {
    let colPos = 0;
    row.forEach((cell) => {
      const metrics = measureTokenList(mCtx, cell.tokens);
      cell._metrics = metrics;
      rowHeights[rIdx] = Math.max(rowHeights[rIdx], metrics.height + padY * 2);
      if (cell.colSpan === 1 && colPos < table.numCols) {
        colWidths[colPos] = Math.max(colWidths[colPos], metrics.width + padX * 2);
      }
      colPos += cell.colSpan;
    });
  });

  // Phân bổ thêm độ rộng nếu có ô \multicolumn rộng hơn tổng các cột con
  table.rows.forEach((row) => {
    let colPos = 0;
    row.forEach((cell) => {
      if (cell.colSpan > 1) {
        let spanW = 0;
        for (let c = colPos; c < Math.min(table.numCols, colPos + cell.colSpan); c++) {
          spanW += colWidths[c];
        }
        const needed = (cell._metrics?.width || 0) + padX * 2;
        if (needed > spanW) {
          const extraPerCol = Math.ceil((needed - spanW) / cell.colSpan);
          for (let c = colPos; c < Math.min(table.numCols, colPos + cell.colSpan); c++) {
            colWidths[c] += extraPerCol;
          }
        }
      }
      colPos += cell.colSpan;
    });
  });

  const margin = 16;
  const tableW = colWidths.reduce((a, b) => a + b, 0);
  const tableH = rowHeights.reduce((a, b) => a + b, 0);
  const totalW = tableW + margin * 2;
  const totalH = tableH + margin * 2;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(totalW * scale);
  canvas.height = Math.ceil(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Nền trắng tinh
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, totalH);

  // Tọa độ X từng cột & Y từng hàng
  const colX = [margin];
  for (let c = 0; c < table.numCols; c++) {
    colX.push(colX[c] + colWidths[c]);
  }
  const rowY = [margin];
  for (let r = 0; r < table.rows.length; r++) {
    rowY.push(rowY[r] + rowHeights[r]);
  }

  // Vẽ đường kẻ ngang
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.4;
  for (let r = 0; r <= table.rows.length; r++) {
    if (table.hLines.has(r)) {
      const y = Math.round(rowY[r]) + 0.5;
      ctx.beginPath();
      ctx.moveTo(colX[0], y);
      ctx.lineTo(colX[table.numCols], y);
      ctx.stroke();
    }
  }

  // Vẽ đường kẻ dọc (tôn trọng \multicolumn để không cắt ngang ô gộp)
  for (let r = 0; r < table.rows.length; r++) {
    const row = table.rows[r];
    const yTop = rowY[r];
    const yBot = rowY[r + 1];
    const boundaries = new Set([0, table.numCols]);
    let colPos = 0;
    for (const cell of row) {
      boundaries.add(colPos);
      colPos += cell.colSpan;
      boundaries.add(colPos);
    }

    for (let c = 0; c <= table.numCols; c++) {
      if (table.vLines.has(c) && boundaries.has(c)) {
        const x = Math.round(colX[c]) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, yTop);
        ctx.lineTo(x, yBot);
        ctx.stroke();
      }
    }
  }

  // Vẽ nội dung từng ô
  for (let r = 0; r < table.rows.length; r++) {
    const row = table.rows[r];
    const centerY = (rowY[r] + rowY[r + 1]) / 2;
    let colPos = 0;

    for (const cell of row) {
      const startCol = colPos;
      const endCol = Math.min(table.numCols, colPos + cell.colSpan);
      const cellLeft = colX[startCol];
      const cellW = colX[endCol] - cellLeft;
      const align = cell.align || table.colAligns[startCol] || 'c';
      const contentW = cell._metrics?.width || 0;

      let drawX = cellLeft + (cellW - contentW) / 2;
      if (align === 'l') drawX = cellLeft + padX;
      else if (align === 'r') drawX = cellLeft + cellW - padX - contentW;

      drawTokenList(ctx, cell.tokens, drawX, centerY);
      colPos += cell.colSpan;
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Bộ phân tích & vẽ dự phòng Bảng biến thiên (\tkzTabInit / \tkzTabLine / \tkzTabVar)
 * thành ảnh PNG sắc nét trong trường hợp máy chủ TikZ bị nghẽn hoặc lỗi gói tkz-tab.
 */
function extractBraceArgAfter(str, startIdx) {
  let i = startIdx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  if (str[i] === '[') {
    let depth = 0;
    while (i < str.length) {
      if (str[i] === '[') depth += 1;
      else if (str[i] === ']') {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          break;
        }
      }
      i += 1;
    }
    while (i < str.length && /\s/.test(str[i])) i += 1;
  }
  return readBalancedGroup(str, i);
}

function splitTopLevelCommas(str) {
  const parts = [];
  let current = '';
  let depth = 0;
  let inMath = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '$' && str[i - 1] !== '\\') inMath = !inMath;
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0 && !inMath) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts;
}

export function isTkzTabCode(tikzCode) {
  return Boolean(tikzCode && /\\tkzTabInit\b/.test(tikzCode));
}

export function renderTkzTabToPng(tikzCode) {
  if (typeof document === 'undefined' || !isTkzTabCode(tikzCode)) return null;

  const initIdx = tikzCode.indexOf('\\tkzTabInit');
  const rowsArg = extractBraceArgAfter(tikzCode, initIdx + '\\tkzTabInit'.length);
  if (!rowsArg) return null;
  const xArg = extractBraceArgAfter(tikzCode, rowsArg.endIndex);
  if (!xArg) return null;

  const rowHeaders = splitTopLevelCommas(rowsArg.content)
    .map((item) => item.split('/')[0].trim())
    .filter(Boolean);
  const xValues = splitTopLevelCommas(xArg.content).filter(Boolean);
  if (xValues.length < 2) return null;

  const lineIdx = tikzCode.indexOf('\\tkzTabLine');
  const lineArg = lineIdx !== -1 ? extractBraceArgAfter(tikzCode, lineIdx + '\\tkzTabLine'.length) : null;
  const signTokens = lineArg ? splitTopLevelCommas(lineArg.content) : [];

  const varIdx = tikzCode.indexOf('\\tkzTabVar');
  const varArg = varIdx !== -1 ? extractBraceArgAfter(tikzCode, varIdx + '\\tkzTabVar'.length) : null;
  const varTokens = varArg ? splitTopLevelCommas(varArg.content) : [];

  const leftW = 86;
  const stepW = 110;
  const padSide = 44;
  const bodyW = padSide * 2 + stepW * (xValues.length - 1);
  const row1H = 44;
  const row2H = 44;
  const row3H = 128;
  const hasSignRow = rowHeaders.length >= 2 && signTokens.length > 0;
  const hasVarRow = varTokens.length > 0;

  const margin = 16;
  const tableW = leftW + bodyW;
  const tableH = row1H + (hasSignRow ? row2H : 0) + (hasVarRow ? row3H : 0);
  const totalW = tableW + margin * 2;
  const totalH = tableH + margin * 2;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(totalW * scale);
  canvas.height = Math.ceil(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, totalH);

  const x0 = margin;
  const y0 = margin;
  const bodyX = x0 + leftW;
  const colX = xValues.map((_, idx) => bodyX + padSide + idx * stepW);

  // Khung ngoài và các đường kẻ ngang/dọc
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, tableW, tableH);

  // Đường dọc tách cột tiêu đề trái
  ctx.beginPath();
  ctx.moveTo(bodyX + 0.5, y0);
  ctx.lineTo(bodyX + 0.5, y0 + tableH);
  ctx.stroke();

  let curY = y0;

  // Hàng 1: x
  const drawCenteredCellTokens = (rawStr, cx, cy) => {
    const tokens = tokenizeCellContent(rawStr);
    const m = measureTokenList(ctx, tokens);
    drawTokenList(ctx, tokens, cx - m.width / 2, cy);
  };

  drawCenteredCellTokens(rowHeaders[0] || '$x$', x0 + leftW / 2, curY + row1H / 2);
  xValues.forEach((val, idx) => {
    drawCenteredCellTokens(val, colX[idx], curY + row1H / 2);
  });
  curY += row1H;

  // Đường kẻ ngang sau hàng x
  if (hasSignRow || hasVarRow) {
    ctx.beginPath();
    ctx.moveTo(x0, curY + 0.5);
    ctx.lineTo(x0 + tableW, curY + 0.5);
    ctx.stroke();
  }

  // Hàng 2: y' (dấu đạo hàm)
  const signRowTop = curY;
  if (hasSignRow) {
    drawCenteredCellTokens(rowHeaders[1] || "$y'$", x0 + leftW / 2, curY + row2H / 2);

    // signTokens có định dạng: ['', '+', '0', '-', 'd', '-', '0', '+', '']
    // Chỉ số chẵn ứng với điểm xValues[k], chỉ số lẻ ứng với khoảng giữa xValues[k] và xValues[k+1]
    signTokens.forEach((tok, idx) => {
      const clean = tok.trim();
      if (!clean) return;
      const isPoint = idx % 2 === 0;
      const k = Math.floor(idx / 2);
      if (isPoint && k < colX.length) {
        if (clean === 'd' || clean === 'D' || clean === '||') {
          ctx.beginPath();
          ctx.moveTo(colX[k] - 2.5, curY);
          ctx.lineTo(colX[k] - 2.5, curY + row2H);
          ctx.moveTo(colX[k] + 2.5, curY);
          ctx.lineTo(colX[k] + 2.5, curY + row2H);
          ctx.stroke();
        } else if (clean === 'z' || clean === '0') {
          drawCenteredCellTokens('0', colX[k], curY + row2H / 2);
        } else if (clean === 't') {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(colX[k], curY);
          ctx.lineTo(colX[k], curY + row2H);
          ctx.stroke();
          ctx.restore();
        } else {
          drawCenteredCellTokens(clean, colX[k], curY + row2H / 2);
        }
      } else if (!isPoint && k + 1 < colX.length) {
        const midX = (colX[k] + colX[k + 1]) / 2;
        drawCenteredCellTokens(clean === '-' ? '−' : clean, midX, curY + row2H / 2);
      }
    });

    curY += row2H;
    if (hasVarRow) {
      ctx.beginPath();
      ctx.moveTo(x0, curY + 0.5);
      ctx.lineTo(x0 + tableW, curY + 0.5);
      ctx.stroke();
    }
  }

  // Hàng 3: y (biến thiên + mũi tên)
  if (hasVarRow) {
    const varTop = curY;
    const yHigh = varTop + 26;
    const yLow = varTop + row3H - 26;
    const yMid = varTop + row3H / 2;

    drawCenteredCellTokens(
      rowHeaders[hasSignRow ? 2 : 1] || '$y$',
      x0 + leftW / 2,
      yMid
    );

    const nodes = [];
    varTokens.forEach((rawTok, idx) => {
      if (idx >= colX.length) return;
      const parts = rawTok.split('/');
      const code = (parts[0] || '').trim();
      const cx = colX[idx];

      if (code.includes('D')) {
        // Vạch đôi không xác định kéo suốt hàng y (và nối với hàng y' nếu có)
        ctx.beginPath();
        ctx.moveTo(cx - 2.5, varTop);
        ctx.lineTo(cx - 2.5, varTop + row3H);
        ctx.moveTo(cx + 2.5, varTop);
        ctx.lineTo(cx + 2.5, varTop + row3H);
        ctx.stroke();

        const leftDir = code.startsWith('+') ? 'top' : code.startsWith('-') ? 'bottom' : 'none';
        const rightDir = code.endsWith('+') ? 'top' : code.endsWith('-') ? 'bottom' : 'none';
        const leftVal = (parts[1] || '').trim();
        const rightVal = (parts[2] || '').trim();

        const leftY = leftDir === 'top' ? yHigh : yLow;
        const rightY = rightDir === 'top' ? yHigh : yLow;

        if (leftVal) drawCenteredCellTokens(leftVal, cx - 24, leftY);
        if (rightVal) drawCenteredCellTokens(rightVal, cx + 24, rightY);

        nodes.push({
          idx,
          hasBreak: true,
          inPt: leftVal ? { x: cx - 36, y: leftY } : null,
          outPt: rightVal ? { x: cx + 36, y: rightY } : null,
        });
      } else {
        const val = (parts[1] || '').trim();
        const yPos = code.startsWith('+') ? yHigh : code.startsWith('-') ? yLow : yMid;
        if (val) drawCenteredCellTokens(val, cx, yPos);
        nodes.push({
          idx,
          hasBreak: false,
          inPt: val ? { x: cx - 18, y: yPos } : null,
          outPt: val ? { x: cx + 18, y: yPos } : null,
        });
      }
    });

    // Vẽ mũi tên giữa các điểm liên tiếp
    const drawArrow = (x1, y1, x2, y2) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) return;
      const ux = dx / dist;
      const uy = dy / dist;
      const sx = x1 + ux * 8;
      const sy = y1 + uy * 8;
      const ex = x2 - ux * 8;
      const ey = y2 - uy * 8;

      ctx.strokeStyle = '#111827';
      ctx.fillStyle = '#111827';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const headLen = 8;
      const angle = Math.atan2(ey - sy, ex - sx);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 7), ey - headLen * Math.sin(angle - Math.PI / 7));
      ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 7), ey - headLen * Math.sin(angle + Math.PI / 7));
      ctx.closePath();
      ctx.fill();
    };

    for (let i = 0; i < nodes.length - 1; i++) {
      const from = nodes[i]?.outPt;
      const to = nodes[i + 1]?.inPt;
      if (from && to) {
        drawArrow(from.x, from.y, to.x, to.y);
      }
    }

    // Đảm bảo giữ tham chiếu signRowTop sạch
    void signRowTop;
  }

  return canvas.toDataURL('image/png');
}

/**
 * Ghép nhiều ảnh (Data URL PNG) theo chiều dọc thành 1 ảnh duy nhất sắc nét
 * (hữu ích nếu 1 câu vừa có đồ thị TikZ vừa có bảng số liệu)
 */
export async function stackPngDataUrlsVertically(dataUrls = []) {
  const valid = dataUrls.filter(Boolean);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  const images = await Promise.all(
    valid.map(
      (src) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        })
    )
  );

  const loaded = images.filter(Boolean);
  if (loaded.length === 0) return valid[0];
  if (loaded.length === 1) return valid[0];

  const gap = 24;
  const maxW = Math.max(...loaded.map((img) => img.naturalWidth || img.width));
  const totalH =
    loaded.reduce((sum, img) => sum + (img.naturalHeight || img.height), 0) +
    gap * (loaded.length - 1);

  const canvas = document.createElement('canvas');
  canvas.width = maxW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return valid[0];

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, maxW, totalH);

  let y = 0;
  for (const img of loaded) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const x = Math.round((maxW - w) / 2);
    ctx.drawImage(img, x, y, w, h);
    y += h + gap;
  }

  return canvas.toDataURL('image/png');
}

/**
 * Ghép thông minh nhiều ảnh (VD: 2 hình vẽ TikZ đặt cạnh nhau như hình bể 3D + mặt cắt 2D):
 *  - Nếu có 2 ảnh chiều cao tương đồng và không quá rộng -> ghép NGANG song song giống đề thi gốc
 *  - Nếu nhiều hơn 2 ảnh hoặc có bảng rộng -> ghép DỌC gọn gàng.
 */
export async function combinePngDataUrlsSmartly(dataUrls = []) {
  const valid = dataUrls.filter(Boolean);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  const images = await Promise.all(
    valid.map(
      (src) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        })
    )
  );

  const loaded = images.filter(Boolean);
  if (loaded.length === 0) return valid[0];
  if (loaded.length === 1) return valid[0];

  if (loaded.length === 2) {
    const w1 = loaded[0].naturalWidth || loaded[0].width;
    const h1 = loaded[0].naturalHeight || loaded[0].height;
    const w2 = loaded[1].naturalWidth || loaded[1].width;
    const h2 = loaded[1].naturalHeight || loaded[1].height;
    const isBanner1 = w1 > h1 * 2.7;
    const isBanner2 = w2 > h2 * 2.7;

    if (!isBanner1 && !isBanner2 && w1 + w2 <= 2200) {
      const gap = 36;
      const totalW = w1 + w2 + gap;
      const maxH = Math.max(h1, h2);
      const canvas = document.createElement('canvas');
      canvas.width = totalW;
      canvas.height = maxH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, totalW, maxH);
        ctx.drawImage(loaded[0], 0, Math.round((maxH - h1) / 2), w1, h1);
        ctx.drawImage(loaded[1], w1 + gap, Math.round((maxH - h2) / 2), w2, h2);
        return canvas.toDataURL('image/png');
      }
    }
  }

  return stackPngDataUrlsVertically(valid);
}
