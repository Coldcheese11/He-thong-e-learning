import React, { Component } from 'react';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import {
  readBalancedBraces,
  replaceCommandBalanced,
  cleanProseOutsideMath,
  normalizeVietnameseMathMacros,
  repairLegacyBrokenFractions,
  findClosingInlineDollar,
} from '../utils/latexTexParser';
import { sanitizeSafeHtml } from '../utils/urlSanitizer';

const KATEX_MACROS = {
  '\\heva': '\\left\\{\\begin{aligned} #1 \\end{aligned}\\right.',
  '\\hoac': '\\left[\\begin{aligned} #1 \\end{aligned}\\right.',
  '\\vect': '\\overrightarrow{#1}',
  '\\wideparen': '\\overset{\\frown}{#1}',
  '\\tg': '\\operatorname{tan}',
  '\\cotg': '\\operatorname{cot}',
  '\\arctg': '\\operatorname{arctan}',
  '\\arccotg': '\\operatorname{arccot}',
  '\\cosec': '\\operatorname{csc}',
  '\\degree': '^{\\circ}',
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderKatexMath(mathStr, displayMode) {
  return katex.renderToString(mathStr, {
    throwOnError: false,
    strict: false,
    trust: false,
    maxExpand: 500,
    maxSize: 20,
    displayMode,
    macros: KATEX_MACROS,
  });
}

function renderInlineLatexToHtml(rawStr) {
  if (!rawStr) return '';
  const text = String(rawStr);
  const out = [];
  let i = 0;

  while (i < text.length) {
    // Ký tự \$ đã escape -> hiển thị dấu $ bình thường
    if (text[i] === '\\' && text[i + 1] === '$') {
      out.push('$');
      i += 2;
      continue;
    }

    // Khối $$ ... $$ (luôn dùng displayMode: true để hỗ trợ \tag{1}, hệ phương trình dài...)
    if (text[i] === '$' && text[i + 1] === '$') {
      const end = text.indexOf('$$', i + 2);
      if (end !== -1) {
        const mathContent = text.slice(i + 2, end).trim();
        try {
          out.push(renderKatexMath(mathContent, true));
        } catch {
          out.push(escapeHtml(`$$${mathContent}$$`));
        }
        i = end + 2;
        continue;
      }
    }

    // Khối $ ... $ (hỗ trợ $ lồng bên trong \text{...})
    if (text[i] === '$') {
      const end = findClosingInlineDollar(text, i);
      if (end !== -1) {
        const mathContent = text.slice(i + 1, end);
        try {
          out.push(renderKatexMath(mathContent, false));
        } catch {
          out.push(escapeHtml(`$${mathContent}$`));
        }
        i = end + 1;
        continue;
      }
    }

    out.push(text[i]);
    i += 1;
  }

  return out.join('');
}

function convertLatexTabularToHtml(body) {
  const cleaned = String(body || '')
    .replace(/\\hline/g, '')
    .replace(/\\cline\{[^}]*\}/g, '')
    .replace(/\\toprule|\\midrule|\\bottomrule/g, '')
    .replace(/\\(?:endfirsthead|endhead|endfoot|endlastfoot)\b/g, '')
    .replace(/\\caption(?:\[[^\]]*\])?\s*\{[^}]*\}\s*(?:\\\\)?/g, '')
    .trim();

  const rawRows = cleaned
    .split(/\\\\(?:\s*\[[^\]]*\])?|\\tabularnewline/)
    .map((r) => r.trim())
    .filter(Boolean);

  if (rawRows.length === 0) return '';

  const rowsHtml = rawRows
    .map((row, rowIdx) => {
      const cells = row.split(/(?<!\\)&/).map((cell) => {
        let cellText = cell.trim();
        let colSpan = 1;
        const multiMatch = cellText.match(/^\\multicolumn\{(\d+)\}\{[^}]*\}\{([\s\S]*)\}$/);
        if (multiMatch) {
          colSpan = Number(multiMatch[1]) || 1;
          cellText = multiMatch[2].trim();
        }
        const rendered = renderInlineLatexToHtml(cellText);
        const tag = rowIdx === 0 ? 'th' : 'td';
        const spanAttr = colSpan > 1 ? ` colspan="${colSpan}"` : '';
        const cls =
          rowIdx === 0
            ? 'border border-[#48D1CC]/70 bg-[#AFEEEE]/35 px-3 py-2 font-bold text-[#255456] text-center'
            : 'border border-[#AFEEEE] px-3 py-2 text-[#255456] text-center';
        return `<${tag}${spanAttr} class="${cls}">${rendered}</${tag}>`;
      });
      return `<tr>${cells.join('')}</tr>`;
    })
    .join('');

  return `<div class="overflow-x-auto my-2"><table class="border-collapse text-sm bg-white rounded-lg overflow-hidden shadow-xs">${rowsHtml}</table></div>`;
}

function looksLikeHtml(str) {
  return /<(?:p|br|div|span|strong|b|em|i|u|sup|sub|img|table|tr|td|th|ul|ol|li)\b[^>]*>/i.test(
    str
  );
}

function normalizeLatexText(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  let clean = rawText
    .replace(/\r\n?/g, '\n')
    .split('[[IMAGE]]')
    .join('\n')
    .replace(/\\begin\s*\{tikzpicture\}[\s\S]*?\\end\s*\{tikzpicture\}?/g, '\n[Hình vẽ minh họa đính kèm]\n')
    .replace(/\\begin\s*\{center\}([\s\S]*?)\\end\s*\{center\}/g, '$1')
    .replace(/\\begin\s*\{itemchoice\}/g, '\n')
    .replace(/\\end\s*\{itemchoice\}/g, '')
    .replace(/\\begin\s*\{itemize\}/g, '\n')
    .replace(/\\end\s*\{itemize\}/g, '')
    .replace(/\\begin\s*\{enumerate\}/g, '\n')
    .replace(/\\end\s*\{enumerate\}/g, '')
    .replace(/\\itemch(?![a-zA-Z])/g, '\n• ')
    .replace(/\\item(?![a-zA-Z])(?:\s*\[[^\]]*\])?/g, '\n• ');

  // Mở gói \immini[...]{a}{b} bằng đếm ngoặc cân bằng (không bao giờ để sót }{)
  clean = replaceCommandBalanced(
    clean,
    ['immini', 'imminiL', 'imminiR'],
    2,
    (a, b) => `${a.trim()}\n${b.trim()}`,
    true
  );

  // Chuẩn hóa văn bản ngoài toán học (\\ -> xuống dòng, \lq\lq -> “, \noindent -> '', \textbf -> chữ gọn)
  clean = cleanProseOutsideMath(clean);

  // Chuẩn hóa macro toán VN (\heva, \hoac, eqnarray, align...) bằng đếm ngoặc cân bằng
  clean = normalizeVietnameseMathMacros(clean);

  // Vá AN TOÀN các phân số bị hỏng ở dữ liệu cũ (CHỈ vá khi thiếu ngoặc thứ 2, không chạm phân số hợp lệ!)
  clean = repairLegacyBrokenFractions(clean);

  // Chuyển \( ... \) và \[ ... \] về chuẩn $ ... $ và $$ ... $$
  clean = clean.split('\\(').join('$').split('\\)').join('$');
  clean = clean.split('\\[').join('$$').split('\\]').join('$$');

  // Chuyển các bảng LaTeX \begin{tabular} / \begin{tabularx} / \begin{longtable} thành bảng HTML đẹp
  clean = clean.replace(
    /\\begin\s*\{tabularx?\*?\}(?:\s*\[[^\]]*\])?(?:\s*\{[^}]*\})?\s*\{[^}]*\}([\s\S]*?)\\end\s*\{tabularx?\*?\}/g,
    (_, tableBody) => convertLatexTabularToHtml(tableBody)
  );
  clean = clean.replace(
    /\\begin\s*\{longtable\}(?:\s*\[[^\]]*\])?\s*\{[^}]*\}([\s\S]*?)\\end\s*\{longtable\}/g,
    (_, tableBody) => convertLatexTabularToHtml(tableBody)
  );

  // Gỡ dấu ngoặc nhọn bọc ngoài thừa duy nhất khi toàn bộ chuỗi nằm trong 1 cặp { ... }
  clean = clean.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.startsWith('{') && !clean.startsWith('\\{')) {
    const grp = readBalancedBraces(clean, 0);
    if (grp && grp.endIndex === clean.length) {
      const inner = grp.content.trim();
      if (inner && !inner.startsWith('\\')) {
        clean = inner;
      }
    }
  }

  return clean;
}

class SafeLatex extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  shouldComponentUpdate(nextProps, nextState) {
    if (this.state.hasError !== nextState.hasError) return true;
    return nextProps.children !== this.props.children;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.children !== this.props.children) {
      this.setState({ hasError: false });
    }
  }

  render() {
    const rawData = this.props.children;
    if (rawData === null || rawData === undefined || rawData === '') return null;

    if (this.state.hasError) {
      return <span className="text-[#255456]">{String(rawData)}</span>;
    }

    const cleanText = normalizeLatexText(String(rawData));

    // Nếu chứa HTML từ Word hoặc Bảng LaTeX đã chuyển đổi -> làm sạch XSS trước khi dịch KaTeX
    if (looksLikeHtml(cleanText)) {
      const safeCleanHtml = sanitizeSafeHtml(cleanText);
      const renderedHtml = renderInlineLatexToHtml(safeCleanHtml);
      return (
        <span
          className="latex-container-safari inline-block max-w-full align-baseline [&>p]:inline [&_img]:max-h-64 [&_img]:rounded-lg [&_img]:my-2"
          style={{ whiteSpace: 'pre-wrap' }}
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      );
    }

    // Thuật toán tách toán học không dùng Regex phức tạp (an toàn tuyệt đối trên mọi trình duyệt & Safari)
    const parts = [];
    let currentString = '';
    let i = 0;

    while (i < cleanText.length) {
      if (cleanText[i] === '\\' && cleanText[i + 1] === '$') {
        currentString += '$';
        i += 2;
        continue;
      }

      if (cleanText[i] === '$' && cleanText[i + 1] === '$') {
        const end = cleanText.indexOf('$$', i + 2);
        if (end !== -1) {
          if (currentString) {
            parts.push({ type: 'text', content: currentString });
            currentString = '';
          }
          const mathStr = cleanText.slice(i + 2, end).trim();
          parts.push({
            type: 'math',
            display: true,
            content: mathStr,
          });
          i = end + 2;
          continue;
        }
      }

      if (cleanText[i] === '$') {
        const end = findClosingInlineDollar(cleanText, i);
        if (end !== -1) {
          if (currentString) {
            parts.push({ type: 'text', content: currentString });
            currentString = '';
          }
          parts.push({
            type: 'math',
            display: false,
            content: cleanText.slice(i + 1, end),
          });
          i = end + 1;
          continue;
        }
      }

      currentString += cleanText[i];
      i += 1;
    }

    if (currentString) parts.push({ type: 'text', content: currentString });

    return (
      <span className="latex-container-safari" style={{ whiteSpace: 'pre-wrap' }}>
        {parts.map((part, index) => {
          if (part.type === 'text') {
            return <span key={index}>{part.content}</span>;
          }
          try {
            const html = renderKatexMath(part.content, part.display);
            return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
          } catch {
            return (
              <span key={index} className="text-red-500">
                ${part.content}$
              </span>
            );
          }
        })}
      </span>
    );
  }
}

export default SafeLatex;
