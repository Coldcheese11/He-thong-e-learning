/**
 * Bộ phân tích HTML xuất ra từ file Word (.docx via mammoth) thành danh sách câu hỏi
 * hỗ trợ đầy đủ 3 dạng (Trắc nghiệm ABCD, Đúng/Sai 4 ý, Điền số / Tự luận) và giữ nguyên ảnh/bảng.
 */

function extractPlainTextFromHtml(htmlFragment) {
  if (!htmlFragment) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(htmlFragment, 'text/html');
    return (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return String(htmlFragment).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseWordHTMLToQuestions(htmlString) {
  const questions = [];

  // 1. CẢNH BÁO WMF (Giữ nguyên thẻ HTML để hiển thị cảnh báo màu đỏ)
  const processedHtml = String(htmlString || '').replace(
    /<img[^>]+src="data:image\/[x-]*wmf[^>]*>/gi,
    '<span class="text-red-500 font-bold bg-red-50 px-2 py-1 mx-1 rounded text-[10px] border border-red-200" title="Lỗi Equation 3.0">[⚠️ LỖI CÔNG THỨC WMF - DÙNG MATHTYPE ĐỂ SỬA]</span>'
  );

  // 2. ÉP PHẲNG CÂY DOM THÀNH CÁC KHỐI DÒNG (GIỮ NGUYÊN ẢNH & BẢNG)
  const flattenHTML = (htmlStr) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlStr, 'text/html');
    const blocks = [];

    const walk = (node) => {
      if (['P', 'DIV', 'H1', 'H2', 'H3', 'LI', 'SECTION'].includes(node.nodeName)) {
        const parts = node.innerHTML.split(/<br\s*\/?>/i);
        parts.forEach((p) => {
          if (p.trim()) blocks.push(p.trim());
        });
      } else if (node.nodeName === 'TABLE') {
        blocks.push(node.outerHTML);
      } else if (['UL', 'OL', 'TBODY'].includes(node.nodeName)) {
        Array.from(node.childNodes).forEach(walk);
      } else if (node.nodeType === 3 && node.textContent.trim()) {
        blocks.push(node.textContent.trim());
      } else if (node.nodeType === 1) {
        Array.from(node.childNodes).forEach(walk);
      }
    };
    Array.from(doc.body.childNodes).forEach(walk);
    return blocks;
  };

  const rawLines = flattenHTML(processedHtml);

  // 3. NỐI DÒNG MỒ CÔI ("Câu" đứng riêng 1 dòng)
  const lines = [];
  let pendingPrefix = '';
  for (let i = 0; i < rawLines.length; i += 1) {
    const cleanText = extractPlainTextFromHtml(rawLines[i]);

    if (/^(Câu|Bài|Question)\s*$/i.test(cleanText)) {
      pendingPrefix = `${rawLines[i]} `;
      continue;
    }
    if (pendingPrefix) {
      lines.push(pendingPrefix + rawLines[i]);
      pendingPrefix = '';
    } else {
      lines.push(rawLines[i]);
    }
  }
  if (pendingPrefix) lines.push(pendingPrefix);

  // 4. PHÂN TÁCH CÂU HỎI & ĐÁP ÁN THEO 3 PHẦN
  let currentSectionType = 'multiple_choice';
  let currentQuestion = null;
  let qCount = 1;

  const pushCurrentQuestion = () => {
    if (currentQuestion) {
      if (!currentQuestion.opt_a && !currentQuestion.opt_b && currentSectionType === 'multiple_choice') {
        currentQuestion.type = 'fill_blank';
        currentQuestion.correct_opt = '';
      }
      questions.push(currentQuestion);
      currentQuestion = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const nodeHtml = lines[i];
    const rawText = extractPlainTextFromHtml(nodeHtml);

    if (/^(HƯỚNG DẪN GIẢI|LỜI GIẢI CHI TIẾT|ĐÁP ÁN VÀ LỜI GIẢI|BẢNG ĐÁP ÁN|ĐÁP ÁN)$/i.test(rawText)) {
      break;
    }

    // Bắt tiêu đề chuyển phần (PHẦN I / II / III)
    const secMatch = rawText.match(/(?:^|\W*)PHẦN\s*([I1]{1,3}|[1-3])/i);
    if (secMatch && rawText.length < 250) {
      pushCurrentQuestion();
      const secNum = secMatch[1].toUpperCase();

      if (/(đúng|sai)/i.test(rawText)) currentSectionType = 'true_false';
      else if (/(ngắn|điền|tự luận)/i.test(rawText)) currentSectionType = 'fill_blank';
      else if (secNum === 'I' || secNum === '1') currentSectionType = 'multiple_choice';
      else if (secNum === 'II' || secNum === '2') currentSectionType = 'true_false';
      else if (secNum === 'III' || secNum === '3') currentSectionType = 'fill_blank';
      continue;
    }

    // Nhận diện câu hỏi mới bằng "Câu X" hoặc "[Mức độ Y]"
    const isNewQuestion = /^(?:\W*)(?:Câu\s*\d+|\[\s*Mức\s*độ\s*\d+\s*\])/i.test(rawText);

    if (isNewQuestion && rawText.length > 5) {
      pushCurrentQuestion();

      const optRegexStr =
        currentSectionType === 'true_false'
          ? '(?:\\s*<[^>]+>\\s*)*(?:a|b|c|d)[.:)/]\\s*'
          : '(?:\\s*<[^>]+>\\s*)*(?:A|B|C|D)[.:)/]\\s*';
      const optSplitRegex = new RegExp(`(?=${optRegexStr})`, 'i');

      const parts = nodeHtml.split(optSplitRegex);

      const cleanHtml = parts[0]
        .replace(/^(?:\s*<[^>]+>\s*)*Câu\s*\d+[.:\-\s]*/i, '')
        .replace(/\[\s*Mức\s*độ\s*\d+\s*\]/gi, '')
        .trim();

      currentQuestion = {
        id: qCount,
        type: currentSectionType,
        content: cleanHtml,
        opt_a: '',
        opt_b: '',
        opt_c: '',
        opt_d: '',
        correct_opt:
          currentSectionType === 'true_false'
            ? 'F,F,F,F'
            : currentSectionType === 'fill_blank'
            ? ''
            : 'A',
        image_file: null,
        image_preview: null,
        isEditing: false,
      };
      qCount += 1;

      // Nếu A B C D nằm chung dòng với đề
      if (parts.length > 1) {
        for (let j = 1; j < parts.length; j += 1) {
          const p = parts[j];
          const pText = extractPlainTextFromHtml(p);

          const match =
            currentSectionType === 'true_false'
              ? pText.match(/^(?:\W*)(a|b|c|d)[.:)/]/i)
              : pText.match(/^(?:\W*)(A|B|C|D)[.:)/]/i);

          if (match) {
            const letter = match[1].toLowerCase();
            const cleanOptHtml = p.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[.:)/]/i, '').trim();
            currentQuestion[`opt_${letter}`] += cleanOptHtml;
          }
        }
      }
      continue;
    }

    // Bắt dòng đáp án độc lập & nối dòng
    if (currentQuestion) {
      const isOptionsLine =
        currentSectionType === 'true_false'
          ? /^(?:\W*)(a|b|c|d)[.:)/]\s*/i.test(rawText)
          : /^(?:\W*)(A|B|C|D)[.:)/]\s*/i.test(rawText);

      if (isOptionsLine && currentSectionType !== 'fill_blank') {
        const splitRegex =
          currentSectionType === 'true_false'
            ? /(?=(?:^|>|\s+)(?:a|b|c|d)[.:)/]\s*)/i
            : /(?=(?:^|>|\s+)(?:A|B|C|D)[.:)/]\s*)/i;

        const parts = nodeHtml.split(splitRegex);
        parts.forEach((p) => {
          const pText = extractPlainTextFromHtml(p);
          const match =
            currentSectionType === 'true_false'
              ? pText.match(/^(?:\W*)(a|b|c|d)[.:)/]\s*/i)
              : pText.match(/^(?:\W*)(A|B|C|D)[.:)/]\s*/i);

          if (match) {
            const letter = match[1].toLowerCase();
            const cleanOptHtml = p.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[.:)/]/i, '').trim();
            currentQuestion[`opt_${letter}`] += cleanOptHtml;
          }
        });
      } else if (nodeHtml.startsWith('<table')) {
        if (/A[.:)]/i.test(rawText) && /B[.:)]/i.test(rawText)) {
          const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
          let tdMatch;
          while ((tdMatch = tdRegex.exec(nodeHtml)) !== null) {
            const tdHtml = tdMatch[1];
            const tdText = extractPlainTextFromHtml(tdHtml);

            const match =
              currentSectionType === 'true_false'
                ? tdText.match(/^(?:\W*)(a|b|c|d)[.:)/]/i)
                : tdText.match(/^(?:\W*)(A|B|C|D)[.:)/]/i);

            if (match) {
              const letter = match[1].toLowerCase();
              const cleanOptHtml = tdHtml.replace(/^(?:\s*<[^>]+>\s*)*(?:A|B|C|D|a|b|c|d)[.:)/]/i, '').trim();
              currentQuestion[`opt_${letter}`] = cleanOptHtml;
            }
          }
        } else {
          currentQuestion.content += `<div class="overflow-x-auto my-3 p-2 bg-white border rounded shadow-sm">${nodeHtml}</div>`;
        }
      } else if (currentSectionType !== 'fill_blank' && (currentQuestion.opt_a || currentQuestion.opt_b)) {
        if (currentQuestion.opt_d) currentQuestion.opt_d += `<br/>${nodeHtml}`;
        else if (currentQuestion.opt_c) currentQuestion.opt_c += `<br/>${nodeHtml}`;
        else if (currentQuestion.opt_b) currentQuestion.opt_b += `<br/>${nodeHtml}`;
        else if (currentQuestion.opt_a) currentQuestion.opt_a += `<br/>${nodeHtml}`;
      } else {
        currentQuestion.content += (currentQuestion.content ? '<br/>' : '') + nodeHtml;
      }
    }
  }

  pushCurrentQuestion();
  return questions;
}
