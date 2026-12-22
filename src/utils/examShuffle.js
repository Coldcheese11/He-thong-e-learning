/**
 * Bộ trộn đề thi ngẫu nhiên chuẩn (Fisher-Yates kết hợp Web Crypto RNG):
 * - Trộn câu hỏi (giữ gọn theo từng phần: Trắc nghiệm ABCD -> Đúng/Sai -> Trả lời ngắn)
 * - Trộn đáp án Trắc nghiệm A/B/C/D (tự động ánh xạ lại đáp án đúng, giữ cố định các câu như "Tất cả đều đúng")
 * - Trộn 4 ý a/b/c/d của câu Đúng/Sai kèm tự động đảo chuỗi đáp án T,F,T,F tương ứng
 * - Hỗ trợ lưu & tái tạo chính xác hoán vị đáp án khi học sinh / giáo viên xem lại bài ở Result.jsx
 */

const OPT_KEYS = ['a', 'b', 'c', 'd'];
const OPT_LETTERS = ['A', 'B', 'C', 'D'];

function getRandomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function randomShuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = getRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateExamVariantCode() {
  return String(101 + getRandomInt(899));
}

function isPinnedOptionText(text) {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean) return false;
  return /(?:tất cả.*(?:đáp án|phương án|ý)|cả\s*(?:2|3|4|hai|ba|bốn|a\s*và\s*b|a,\s*b|b\s*và\s*c)|không có đáp án nào)/i.test(
    clean
  );
}

/**
 * Áp dụng 1 hoán vị optionOrder (VD: ['c', 'a', 'd', 'b']) lên 1 câu hỏi
 * để tạo ra đề đã trộn đáp án hoặc tái tạo lại y hệt khi xem lại kết quả.
 */
export function applyOptionOrderToQuestion(questionItem, optionOrder) {
  if (!questionItem || !Array.isArray(optionOrder) || optionOrder.length < 2) {
    return questionItem;
  }
  const bank = questionItem.question_bank;
  if (!bank) return questionItem;

  const qType = bank.question_type || 'multiple_choice';
  if (qType === 'fill_blank') return questionItem;

  const nextBank = { ...bank };

  if (qType === 'true_false') {
    const origTf = String(bank.correct_opt || '?,?,?,?')
      .split(',')
      .map((x) => x.trim().toUpperCase());
    const nextTf = [];

    optionOrder.forEach((origKey, newIdx) => {
      const origIdx = OPT_KEYS.indexOf(String(origKey).toLowerCase());
      const targetKey = OPT_KEYS[newIdx];
      if (targetKey && origIdx !== -1) {
        nextBank[`opt_${targetKey}`] = bank[`opt_${OPT_KEYS[origIdx]}`] || '';
        nextTf[newIdx] = origTf[origIdx] || '?';
      }
    });

    // Giữ nguyên các vị trí vượt quá optionOrder nếu có
    for (let k = optionOrder.length; k < 4; k++) {
      nextBank[`opt_${OPT_KEYS[k]}`] = bank[`opt_${OPT_KEYS[k]}`] || '';
      if (origTf[k] !== undefined) nextTf[k] = origTf[k];
    }

    nextBank.correct_opt = nextTf.join(',');
    return {
      ...questionItem,
      question_bank: nextBank,
      _optionOrder: [...optionOrder],
    };
  }

  // Mặc định: Trắc nghiệm A/B/C/D (multiple_choice)
  const origCorrectLetter = String(bank.correct_opt || '').trim().toUpperCase();
  let newCorrectLetter = origCorrectLetter;

  optionOrder.forEach((origKey, newIdx) => {
    const lowerOrig = String(origKey).toLowerCase();
    const origIdx = OPT_KEYS.indexOf(lowerOrig);
    const targetKey = OPT_KEYS[newIdx];
    if (targetKey && origIdx !== -1) {
      nextBank[`opt_${targetKey}`] = bank[`opt_${lowerOrig}`] || '';
      if (OPT_LETTERS[origIdx] === origCorrectLetter) {
        newCorrectLetter = OPT_LETTERS[newIdx];
      }
    }
  });

  nextBank.correct_opt = newCorrectLetter;
  return {
    ...questionItem,
    question_bank: nextBank,
    _optionOrder: [...optionOrder],
  };
}

/**
 * Trộn đáp án cho 1 câu hỏi (cả Trắc nghiệm ABCD và Đúng/Sai a,b,c,d)
 */
export function shuffleSingleQuestionOptions(questionItem) {
  const bank = questionItem?.question_bank;
  if (!bank) return questionItem;

  const qType = bank.question_type || 'multiple_choice';
  if (qType === 'fill_blank') return questionItem;

  // Bỏ qua đề PDF thuần không có nội dung đáp án opt_a..d
  const filledKeys = OPT_KEYS.filter((k) => String(bank[`opt_${k}`] || '').trim() !== '');
  if (filledKeys.length < 2) return questionItem;

  if (qType === 'true_false') {
    // Trộn ngẫu nhiên 4 ý a, b, c, d và đồng thời đảo chuỗi T,F,T,F tương ứng
    const shuffledKeys = randomShuffle(filledKeys);
    const remainingKeys = OPT_KEYS.filter((k) => !filledKeys.includes(k));
    const fullOrder = [...shuffledKeys, ...remainingKeys];
    return applyOptionOrderToQuestion(questionItem, fullOrder);
  }

  // Trắc nghiệm ABCD: giữ nguyên các lựa chọn kiểu "Tất cả đáp án trên" ở đúng vị trí của chúng
  const pinnedPositions = new Map();
  const movableKeys = [];

  filledKeys.forEach((k, idx) => {
    if (isPinnedOptionText(bank[`opt_${k}`])) {
      pinnedPositions.set(idx, k);
    } else {
      movableKeys.push(k);
    }
  });

  if (movableKeys.length < 2) return questionItem;

  const shuffledMovable = randomShuffle(movableKeys);
  const finalOrder = [];
  let mPtr = 0;

  for (let idx = 0; idx < filledKeys.length; idx++) {
    if (pinnedPositions.has(idx)) {
      finalOrder.push(pinnedPositions.get(idx));
    } else {
      finalOrder.push(shuffledMovable[mPtr]);
      mPtr += 1;
    }
  }

  const remainingKeys = OPT_KEYS.filter((k) => !filledKeys.includes(k));
  return applyOptionOrderToQuestion(questionItem, [...finalOrder, ...remainingKeys]);
}

/**
 * Trộn đề thi hoàn chỉnh:
 * - shuffleQuestions: trộn câu hỏi ngẫu nhiên trong từng phần (ABCD -> Đúng/Sai -> Trả lời ngắn)
 * - shuffleOptions: trộn ngẫu nhiên đáp án ABCD & 4 ý Đúng/Sai kèm ánh xạ lại đáp án đúng
 */
export function buildShuffledExamQuestions(
  questions = [],
  { shuffleQuestions = false, shuffleOptions = false } = {}
) {
  if (!Array.isArray(questions) || questions.length === 0) return [];

  let list = questions.map((q) => ({
    ...q,
    question_bank: q.question_bank ? { ...q.question_bank } : q.question_bank,
  }));

  if (shuffleQuestions) {
    // Gom theo từng loại câu hỏi (để giữ cấu trúc Phần I / II / III gọn gàng) rồi trộn ngẫu nhiên bên trong mỗi phần
    const mcq = [];
    const tf = [];
    const fib = [];
    const other = [];

    for (const q of list) {
      const t = q?.question_bank?.question_type || 'multiple_choice';
      if (t === 'multiple_choice') mcq.push(q);
      else if (t === 'true_false') tf.push(q);
      else if (t === 'fill_blank') fib.push(q);
      else other.push(q);
    }

    list = [
      ...randomShuffle(mcq),
      ...randomShuffle(tf),
      ...randomShuffle(fib),
      ...randomShuffle(other),
    ];
  }

  if (shuffleOptions) {
    list = list.map((q) => shuffleSingleQuestionOptions(q));
  }

  return list;
}

/**
 * Tái tạo lại chính xác thứ tự câu hỏi & hoán vị đáp án (ABCD + Đúng/Sai) đã lưu khi nộp bài
 */
export function reconstructShuffledQuestions(
  normalizedQuestions = [],
  savedQuestionIds = null,
  savedOptionOrders = null
) {
  let ordered = normalizedQuestions;

  if (Array.isArray(savedQuestionIds) && savedQuestionIds.length > 0 && normalizedQuestions.length > 0) {
    const byId = new Map(normalizedQuestions.map((item) => [String(item.question_id), item]));
    const reordered = savedQuestionIds.map((qid) => byId.get(String(qid))).filter(Boolean);
    if (reordered.length === normalizedQuestions.length) {
      ordered = reordered;
    }
  }

  if (Array.isArray(savedOptionOrders) && savedOptionOrders.length === ordered.length) {
    return ordered.map((q, idx) => {
      const optOrder = savedOptionOrders[idx];
      return Array.isArray(optOrder) && optOrder.length >= 2
        ? applyOptionOrderToQuestion(q, optOrder)
        : q;
    });
  }

  return ordered;
}
