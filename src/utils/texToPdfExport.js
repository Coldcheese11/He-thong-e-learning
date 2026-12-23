import katex from 'katex';
import {
  cleanProseOutsideMath,
  extractTexPreambleDefs,
  findClosingInlineDollar,
  normalizeVietnameseMathMacros,
  parseTexExBlocks,
  splitQuestionContentByImage,
  stripLatexComments,
} from './latexTexParser';
import {
  renderSingleTikzRobust,
  runWithControlledConcurrency,
} from './tikzRenderer';
import { renderLatexTableToPng } from './latexTableToImage';
import { sanitizeMediaUrl } from './urlSanitizer';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMathFormula(mathStr, displayMode = false) {
  try {
    return katex.renderToString(String(mathStr || '').trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      maxExpand: 500,
      maxSize: 20,
    });
  } catch {
    return `<span style="color:#b91c1c;">${escapeHtml(mathStr)}</span>`;
  }
}

/**
 * Chuyển chuỗi văn bản có công thức LaTeX ($...$, $$...$$, \[...\], \(...\)) sang HTML sạch có KaTeX
 */
export function renderLatexStringToHtml(rawText) {
  if (!rawText) return '';
  let text = String(rawText)
    .replace(/\r\n?/g, '\n')
    .replace(/\\\[/g, '$$')
    .replace(/\\\]/g, '$$')
    .replace(/\\\(/g, '$')
    .replace(/\\\)/g, '$');

  text = normalizeVietnameseMathMacros(text);

  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      out += '$';
      i += 2;
      continue;
    }
    if (text[i] === '$' && text[i + 1] === '$') {
      const end = text.indexOf('$$', i + 2);
      if (end !== -1) {
        const math = text.slice(i + 2, end).trim();
        out += `<div class="tex-math-block">${renderMathFormula(math, true)}</div>`;
        i = end + 2;
        continue;
      }
    }
    if (text[i] === '$') {
      const end = findClosingInlineDollar(text, i);
      if (end !== -1) {
        const math = text.slice(i + 1, end);
        out += renderMathFormula(math, false);
        i = end + 1;
        continue;
      }
    }
    const ch = text[i];
    if (ch === '\n') out += '<br/>';
    else out += escapeHtml(ch);
    i += 1;
  }

  return out;
}

/**
 * Biên dịch toàn bộ nội dung file .tex (cả dạng đề thi \begin{ex} lẫn tài liệu LaTeX thường):
 *  - Quét & render toàn bộ hình vẽ TikZ + Bảng biểu thành ảnh sắc nét
 *  - Trả về dữ liệu chuẩn để xem trước A4, xuất PDF hoặc tải từng ảnh TikZ
 */
export async function compileTexDocument(rawTex, { onProgress = null } = {}) {
  const source = String(rawTex || '').replace(/\r\n?/g, '\n');
  if (!source.trim()) {
    throw new Error('Nội dung file .tex đang trống.');
  }

  const preambleDefs = extractTexPreambleDefs(source);
  const parsedQuestions = parseTexExBlocks(source);

  // TRƯỜNG HỢP 1: FILE ĐỀ THI CHUẨN (\begin{ex}...\end{ex})
  if (parsedQuestions.length > 0) {
    const mediaTasks = [];
    const extractedImages = [];

    parsedQuestions.forEach((q, qIdx) => {
      (q.tikz_codes || []).forEach((code, tIdx) => {
        mediaTasks.push({
          kind: 'tikz',
          qIdx,
          subIdx: tIdx,
          code,
          preamble: q.tikz_preamble || preambleDefs,
          label: `Câu ${q.id}${q.tikz_codes.length > 1 ? ` - Hình ${tIdx + 1}` : ''}`,
        });
      });
      (q.tabular_codes || []).forEach((code, tabIdx) => {
        mediaTasks.push({
          kind: 'table',
          qIdx,
          subIdx: tabIdx,
          code,
          label: `Câu ${q.id} - Bảng ${tabIdx + 1}`,
        });
      });
    });

    const imagesByQuestion = {};
    let completed = 0;

    if (mediaTasks.length > 0) {
      await runWithControlledConcurrency(
        mediaTasks,
        async (task) => {
          let imgUrl = null;
          if (task.kind === 'tikz') {
            const res = await renderSingleTikzRobust(task.code, {
              preambleDefs: task.preamble,
            });
            imgUrl = res.image || null;
          } else {
            imgUrl = renderLatexTableToPng(task.code) || null;
          }

          if (imgUrl) {
            if (!imagesByQuestion[task.qIdx]) imagesByQuestion[task.qIdx] = [];
            imagesByQuestion[task.qIdx].push(imgUrl);
            extractedImages.push({
              id: `tex-img-${task.qIdx}-${task.kind}-${task.subIdx}`,
              label: task.label,
              kind: task.kind,
              dataUrl: imgUrl,
            });
          }

          completed += 1;
          if (typeof onProgress === 'function') {
            onProgress(completed, mediaTasks.length, task.label);
          }
        },
        { concurrency: 2, staggerMs: 300 }
      );
    }

    const enrichedQuestions = parsedQuestions.map((q, idx) => ({
      ...q,
      renderedImages: imagesByQuestion[idx] || [],
    }));

    return {
      mode: 'exam',
      questions: enrichedQuestions,
      documentHtml: '',
      extractedImages,
      totalMediaTasks: mediaTasks.length,
    };
  }

  // TRƯỜNG HỢP 2: TÀI LIỆU LATEX TỔNG QUÁT (KHÔNG DÙNG \begin{ex})
  let body = source;
  const docMatch = source.match(/\\begin\s*\{document\}([\s\S]*?)\\end\s*\{document\}/);
  if (docMatch) {
    body = docMatch[1];
  }

  const tikzBlocks = [];
  body = body.replace(/\\begin\s*\{tikzpicture\}[\s\S]*?\\end\s*\{tikzpicture\}/g, (m) => {
    const idx = tikzBlocks.length;
    tikzBlocks.push(m.trim());
    return `\n__DOC_TIKZ_${idx}__\n`;
  });

  const extractedImages = [];
  const tikzDataUrlMap = {};
  let completed = 0;

  if (tikzBlocks.length > 0) {
    await runWithControlledConcurrency(
      tikzBlocks,
      async (code, idx) => {
        const res = await renderSingleTikzRobust(code, { preambleDefs });
        if (res.image) {
          tikzDataUrlMap[idx] = res.image;
          extractedImages.push({
            id: `doc-tikz-${idx}`,
            label: `Hình TikZ #${idx + 1}`,
            kind: 'tikz',
            dataUrl: res.image,
          });
        }
        completed += 1;
        if (typeof onProgress === 'function') {
          onProgress(completed, tikzBlocks.length, `Hình TikZ #${idx + 1}`);
        }
      },
      { concurrency: 2, staggerMs: 300 }
    );
  }

  body = stripLatexComments(body);
  body = body
    .replace(/\\section\*?\s*\{([^}]+)\}/g, '\n__H2_START__$1__H2_END__\n')
    .replace(/\\subsection\*?\s*\{([^}]+)\}/g, '\n__H3_START__$1__H3_END__\n')
    .replace(/\\textbf\s*\{([^}]+)\}/g, '__B_START__$1__B_END__')
    .replace(/\\textit\s*\{([^}]+)\}/g, '__I_START__$1__I_END__')
    .replace(/\\begin\s*\{(center|itemize|enumerate|quote|flushleft|flushright)\}/g, '\n')
    .replace(/\\end\s*\{(center|itemize|enumerate|quote|flushleft|flushright)\}/g, '\n')
    .replace(/\\item\b/g, '\n• ')
    .replace(/\\(?:newpage|clearpage|noindent|centering|medskip|bigskip|smallskip|maketitle)\b/g, '\n');

  body = cleanProseOutsideMath(body);
  let html = renderLatexStringToHtml(body);

  html = html
    .replace(/__H2_START__([\s\S]*?)__H2_END__/g, '<h2 class="tex-h2">$1</h2>')
    .replace(/__H3_START__([\s\S]*?)__H3_END__/g, '<h3 class="tex-h3">$1</h3>')
    .replace(/__B_START__([\s\S]*?)__B_END__/g, '<strong>$1</strong>')
    .replace(/__I_START__([\s\S]*?)__I_END__/g, '<em>$1</em>')
    .replace(/__DOC_TIKZ_(\d+)__/g, (_, numStr) => {
      const url = sanitizeMediaUrl(tikzDataUrlMap[Number(numStr)] || '');
      if (!url) {
        return `<div class="tex-missing-img">[Hình TikZ #${Number(numStr) + 1} chưa render được]</div>`;
      }
      return `<div class="tex-fig"><img src="${url}" alt="TikZ ${Number(numStr) + 1}" /></div>`;
    });

  return {
    mode: 'document',
    questions: [],
    documentHtml: html,
    extractedImages,
    totalMediaTasks: tikzBlocks.length,
  };
}

/**
 * Tạo chuỗi HTML trang A4 hoàn chỉnh để xem trước hoặc in/lưu thành file PDF sắc nét
 */
export function buildPrintableA4Html({
  compiled,
  title = 'ĐỀ THI / TÀI LIỆU LATEX',
  subtitle = 'Xuất từ Onl-Learning — Công cụ Giáo viên',
  showAnswers = true,
  showSolutions = false,
  fontSizePt = 11.5,
}) {
  if (!compiled) return '';

  let bodyInner = '';
  if (compiled.mode === 'exam') {
    const qHtml = (compiled.questions || [])
      .map((q) => {
        const imgs = q.renderedImages || [];
        const { before, after, hasInlineMarker } = splitQuestionContentByImage(q.content || '');
        const imgTags = imgs
          .map((rawSrc, i) => {
            const safeSrc = sanitizeMediaUrl(rawSrc);
            if (!safeSrc) return '';
            return `<div class="tex-fig"><img src="${safeSrc}" alt="Hình câu ${q.id}-${i + 1}" /></div>`;
          })
          .join('');

        let stemHtml = '';
        if (hasInlineMarker && imgs.length > 0) {
          stemHtml = `${renderLatexStringToHtml(before)}${imgTags}${
            after ? `<div class="tex-after">${renderLatexStringToHtml(after)}</div>` : ''
          }`;
        } else {
          stemHtml = `${renderLatexStringToHtml(q.content || '')}${imgTags}`;
        }

        let optsHtml = '';
        if (q.type === 'multiple_choice') {
          const labels = ['A', 'B', 'C', 'D'];
          const vals = [q.opt_a, q.opt_b, q.opt_c, q.opt_d];
          optsHtml = `<div class="tex-opts">${labels
            .map((lb, idx) => {
              const isCorr = showAnswers && String(q.correct_opt || '').toUpperCase() === lb;
              return `<div class="tex-opt ${isCorr ? 'is-correct' : ''}"><strong>${lb}.</strong> ${renderLatexStringToHtml(
                vals[idx] || ''
              )}</div>`;
            })
            .join('')}</div>`;
        } else if (q.type === 'true_false') {
          const labels = ['a', 'b', 'c', 'd'];
          const vals = [q.opt_a, q.opt_b, q.opt_c, q.opt_d];
          const corrArr = String(q.correct_opt || 'F,F,F,F').split(',');
          optsHtml = `<div class="tex-tf-list">${labels
            .map((lb, idx) => {
              const badge = showAnswers
                ? `<span class="tex-tf-tag">${corrArr[idx]?.trim() === 'T' ? 'Đúng' : 'Sai'}</span>`
                : '';
              return `<div class="tex-tf-item"><strong>${lb})</strong> ${renderLatexStringToHtml(
                vals[idx] || ''
              )} ${badge}</div>`;
            })
            .join('')}</div>`;
        } else if (q.type === 'fill_blank') {
          optsHtml = showAnswers
            ? `<div class="tex-short-ans">Đáp số: <strong>${escapeHtml(q.correct_opt || '—')}</strong></div>`
            : `<div class="tex-short-blank">Trả lời: ........................................</div>`;
        }

        const solHtml =
          showSolutions && q.explanation
            ? `<div class="tex-solution"><div class="tex-sol-title">Lời giải chi tiết:</div>${renderLatexStringToHtml(
                q.explanation
              )}</div>`
            : '';

        return `<article class="tex-question">
          <div class="tex-stem"><span class="tex-qnum">Câu ${q.id}.</span> ${stemHtml}</div>
          ${optsHtml}
          ${solHtml}
        </article>`;
      })
      .join('\n');

    const answerTableHtml =
      showAnswers && compiled.questions.length > 0
        ? `<section class="tex-ans-table-wrap">
            <h3 class="tex-h3">BẢNG ĐÁP ÁN TÓM TẮT</h3>
            <div class="tex-ans-grid">
              ${compiled.questions
                .map(
                  (q) =>
                    `<div class="tex-ans-cell"><span>Câu ${q.id}</span><strong>${escapeHtml(
                      q.correct_opt || '—'
                    )}</strong></div>`
                )
                .join('')}
            </div>
          </section>`
        : '';

    bodyInner = `${qHtml}${answerTableHtml}`;
  } else {
    bodyInner = compiled.documentHtml || '';
  }

  return `
    <div class="a4-paper" style="font-size:${Number(fontSizePt) || 11.5}pt;">
      <header class="a4-header">
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
      </header>
      <main class="a4-body">${bodyInner}</main>
    </div>
  `;
}

/**
 * Mở hộp thoại Lưu / In PDF chuẩn A4 (chỉ chứa trang giấy A4 + CSS KaTeX, KHÔNG dính giao diện web)
 */
export function openA4PdfPrintDialog(a4BodyHtml, documentTitle = 'Tai_lieu_LaTeX_OnlLearning') {
  const katexStyleHref =
    Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .map((l) => l.href)
      .find((href) => href.includes('katex') || href.includes('index')) || '';

  const inlineStyleTags = Array.from(document.querySelectorAll('style'))
    .map((s) => s.textContent || '')
    .filter((txt) => txt.includes('.katex'))
    .join('\n');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const fullDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(documentTitle)}</title>
  ${katexStyleHref ? `<link rel="stylesheet" href="${katexStyleHref}" />` : ''}
  <style>
    ${inlineStyleTags}
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Times New Roman", "Be Vietnam Pro", Georgia, serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.55;
    }
    .a4-header { text-align: center; border-bottom: 1.5px solid #008B8B; padding-bottom: 10px; margin-bottom: 16px; }
    .a4-header h1 { margin: 0 0 4px; font-size: 1.35em; color: #0f3d3e; text-transform: uppercase; }
    .a4-header p { margin: 0; font-size: 0.9em; color: #4b5563; }
    .tex-question { margin-bottom: 14px; page-break-inside: avoid; }
    .tex-qnum { font-weight: 700; color: #006D5B; margin-right: 4px; }
    .tex-fig { text-align: center; margin: 8px 0; }
    .tex-fig img { max-width: 85%; max-height: 260px; object-fit: contain; }
    .tex-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; margin-top: 6px; padding-left: 10px; }
    .tex-opt.is-correct { color: #006D5B; font-weight: 700; text-decoration: underline; }
    .tex-tf-list { margin-top: 6px; padding-left: 10px; }
    .tex-tf-item { margin-bottom: 4px; }
    .tex-tf-tag { display: inline-block; margin-left: 6px; padding: 1px 6px; font-size: 0.8em; font-weight: 700; border: 1px solid #008B8B; border-radius: 4px; color: #006D5B; }
    .tex-short-ans { margin-top: 6px; color: #006D5B; font-size: 0.95em; }
    .tex-short-blank { margin-top: 6px; color: #374151; font-size: 0.95em; }
    .tex-solution { margin-top: 8px; padding: 8px 10px; background: #f4fafa; border-left: 3px solid #008B8B; font-size: 0.92em; }
    .tex-sol-title { font-weight: 700; color: #006D5B; margin-bottom: 3px; }
    .tex-math-block { text-align: center; margin: 6px 0; }
    .tex-h2 { font-size: 1.2em; color: #0f3d3e; margin: 14px 0 6px; border-bottom: 1px solid #d1e7e7; padding-bottom: 3px; }
    .tex-h3 { font-size: 1.05em; color: #006D5B; margin: 12px 0 6px; }
    .tex-ans-table-wrap { margin-top: 20px; page-break-before: auto; border-top: 1.5px dashed #008B8B; padding-top: 12px; }
    .tex-ans-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
    .tex-ans-cell { border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px 6px; font-size: 0.85em; display: flex; justify-content: space-between; }
    .tex-ans-cell strong { color: #006D5B; }
  </style>
</head>
<body>${a4BodyHtml}</body>
</html>`;

  const win = iframe.contentWindow;
  if (!win) {
    document.body.removeChild(iframe);
    throw new Error('Không thể khởi tạo khung in PDF.');
  }

  win.document.open();
  win.document.write(fullDoc);
  win.document.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };

  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  }, 450);
}
