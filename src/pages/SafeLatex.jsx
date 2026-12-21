import React, { Component } from 'react';
import 'katex/dist/katex.min.css';
import katex from 'katex';

const KATEX_MACROS = {
  '\\heva': '\\begin{cases} #1 \\end{cases}',
  '\\hoac': '\\left[\\begin{matrix} #1 \\end{matrix}\\right.',
  '\\vect': '\\overrightarrow{#1}',
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',
};

function fixBrokenDfrac(str) {
  let res = str.replace(
    /\\dfrac\s*\{((?:[^{}]|\{[^{}]*\})+?)\s+([^\s{}]+)\}/g,
    '\\dfrac{$1}{$2}'
  );
  res = res.replace(
    /\\dfrac\s+(\\[a-zA-Z]+\{[^{}]*\}|[a-zA-Z0-9\-.^]+)\s+([a-zA-Z0-9\-.^]+)/g,
    '\\dfrac{$1}{$2}'
  );
  return res;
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

    // Khối $$ ... $$
    if (text[i] === '$' && text[i + 1] === '$') {
      const end = text.indexOf('$$', i + 2);
      if (end !== -1) {
        const mathContent = text.slice(i + 2, end).trim();
        try {
          out.push(
            katex.renderToString(mathContent, {
              throwOnError: false,
              displayMode: mathContent.includes('\\begin{') || mathContent.length > 55,
              macros: KATEX_MACROS,
            })
          );
        } catch {
          out.push(escapeHtml(`$$${mathContent}$$`));
        }
        i = end + 2;
        continue;
      }
    }

    // Khối $ ... $
    if (text[i] === '$') {
      let end = i + 1;
      while (end < text.length) {
        if (text[end] === '\\' && text[end + 1] === '$') {
          end += 2;
          continue;
        }
        if (text[end] === '$') break;
        end += 1;
      }
      if (end < text.length && text[end] === '$') {
        const mathContent = text.slice(i + 1, end);
        try {
          out.push(
            katex.renderToString(mathContent, {
              throwOnError: false,
              displayMode: false,
              macros: KATEX_MACROS,
            })
          );
        } catch {
          out.push(escapeHtml(`$${mathContent}$`));
        }
        i = end + 1;
        continue;
      }
    }

    // Văn bản thường -> giữ nguyên (nếu không chứa HTML tag sẽ được escape bên ngoài khi cần)
    out.push(text[i]);
    i += 1;
  }

  return out.join('');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function convertLatexTabularToHtml(body) {
  const cleaned = String(body || '')
    .replace(/\\hline/g, '')
    .replace(/\\cline\{[^}]*\}/g, '')
    .replace(/\\toprule|\\midrule|\\bottomrule/g, '')
    .trim();

  const rawRows = cleaned
    .split(/\\\\(?:\s*\[[^\]]*\])?/)
    .map((r) => r.trim())
    .filter(Boolean);

  if (rawRows.length === 0) return '';

  const rowsHtml = rawRows
    .map((row, rowIdx) => {
      const cells = row.split('&').map((cell) => {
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
    .replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g, '\n[Hình vẽ minh họa đính kèm]\n')
    .replace(/\\begin\{center\}([\s\S]*?)\\end\{center\}/g, '$1')
    .replace(/\\begin\{eqnarray\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\{eqnarray\*?\}/g, '\\end{aligned}')
    .replace(/\\begin\{itemchoice\}/g, '\n')
    .replace(/\\end\{itemchoice\}/g, '')
    .replace(/\\begin\{itemize\}/g, '\n')
    .replace(/\\end\{itemize\}/g, '')
    .replace(/\\itemch\b/g, '\n• ')
    .replace(/\\item\b/g, '\n• ')
    .replace(/\\(?:textit|textbf|underline|emph)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\immini(?:\[.*?\])?\s*\{([\s\S]*?)\}\s*\{\s*(\[Hình vẽ minh họa đính kèm\])\s*\}/g, '$1\n$2')
    .replace(/\\immini(?:\[.*?\])?\s*/g, '');

  // Vá lỗi phân số bị thiếu ngoặc (chạy 2 lượt cho phân số lồng nhau)
  clean = fixBrokenDfrac(clean);
  clean = fixBrokenDfrac(clean);

  // Chuyển \( ... \) và \[ ... \] về chuẩn $ ... $ và $$ ... $$
  clean = clean.split('\\(').join('$').split('\\)').join('$');
  clean = clean.split('\\[').join('$$').split('\\]').join('$$');

  // Chuyển các bảng LaTeX \begin{tabular}{...}...\end{tabular} thành HTML table đẹp
  clean = clean.replace(
    /\\begin\{tabular\}(?:\[[^\]]*\])?\{[^}]*\}([\s\S]*?)\\end\{tabular\}/g,
    (_, tableBody) => convertLatexTabularToHtml(tableBody)
  );

  // Loại bỏ dấu ngoặc nhọn thừa bọc cả chuỗi (nhưng giữ nguyên nếu là lệnh LaTeX hoặc tập hợp \{...\})
  clean = clean.trim();
  if (clean.startsWith('{') && clean.endsWith('}') && !clean.startsWith('\\{')) {
    const inner = clean.slice(1, -1).trim();
    if (inner && !inner.startsWith('\\')) {
      clean = inner;
    }
  }

  return clean;
}

class SafeLatex extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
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

    // Nếu chứa HTML từ Word/Table đã chuyển đổi -> dịch KaTeX trực tiếp trong chuỗi HTML
    if (looksLikeHtml(cleanText)) {
      const renderedHtml = renderInlineLatexToHtml(cleanText);
      return (
        <span
          className="latex-container-safari inline-block max-w-full align-baseline [&>p]:inline [&_img]:max-h-64 [&_img]:rounded-lg [&_img]:my-2"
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
            display: mathStr.includes('\\begin{') || mathStr.length > 55,
            content: mathStr,
          });
          i = end + 2;
          continue;
        }
      }

      if (cleanText[i] === '$') {
        let end = i + 1;
        while (end < cleanText.length) {
          if (cleanText[end] === '\\' && cleanText[end + 1] === '$') {
            end += 2;
            continue;
          }
          if (cleanText[end] === '$') break;
          end += 1;
        }
        if (end < cleanText.length && cleanText[end] === '$') {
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
            const html = katex.renderToString(part.content, {
              throwOnError: false,
              displayMode: part.display,
              macros: KATEX_MACROS,
            });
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
