// =========================================================================
// LÕI CHUẨN HÓA ĐỀ THI, KIỂM SOÁT LỊCH GIỜ MỞ/ĐÓNG VÀ CHẤM ĐIỂM CHÍNH XÁC
// Dùng chung giữa Quiz.jsx, Result.jsx và Lịch sử làm bài (PracticeExams.jsx)
// =========================================================================

export function isQuestionAnswered(q, rawAnswer) {
  if (rawAnswer === undefined || rawAnswer === null) return false;
  const val = String(rawAnswer).trim();
  if (!val) return false;
  const type = q?.question_bank?.question_type;
  if (type === 'true_false') {
    return val.split(',').some((part) => part === 'T' || part === 'F');
  }
  return true;
}

export function normalizeExamQuestions(exam, examQuestionsRows = []) {
  if (examQuestionsRows && examQuestionsRows.length > 0) {
    return examQuestionsRows;
  }

  // Chế độ Đề PDF: đọc đúng answer_key (answers + types) đã lưu từ SmartUpload
  if (exam && exam.total_questions > 0) {
    const savedAnswers = exam.answer_key?.answers || {};
    const savedTypes = exam.answer_key?.types || {};

    return Array.from({ length: exam.total_questions }).map((_, i) => {
      const qNum = i + 1;
      const qType = savedTypes[qNum] || savedTypes[String(qNum)] || 'multiple_choice';
      const defaultOpt = qType === 'true_false' ? 'F,F,F,F' : qType === 'fill_blank' ? '' : 'A';
      const correctOpt =
        savedAnswers[qNum] !== undefined
          ? savedAnswers[qNum]
          : savedAnswers[String(qNum)] !== undefined
          ? savedAnswers[String(qNum)]
          : defaultOpt;

      return {
        question_id: `pdf-q-${qNum}`,
        question_bank: {
          id: `pdf-q-${qNum}`,
          content: `Câu ${qNum} (Nội dung trong đề PDF)`,
          correct_opt: correctOpt,
          question_type: qType,
          explanation: '',
        },
      };
    });
  }

  return [];
}

function normalizeFillValue(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/,/g, '.');
}

export function gradeSingleQuestion(q, rawStudentAns) {
  const bank = q?.question_bank || {};
  const qType = bank.question_type || 'multiple_choice';
  const correctOpt = bank.correct_opt ?? '';
  const studentAns = rawStudentAns ?? '';

  if (qType === 'true_false') {
    const corrArr = String(correctOpt || 'F,F,F,F').split(',').map((s) => s.trim().toUpperCase());
    const studArr = String(studentAns || '?,?,?,?').split(',').map((s) => s.trim().toUpperCase());

    let matchedSub = 0;
    const subResults = [0, 1, 2, 3].map((i) => {
      const isSubCorrect = Boolean(studArr[i]) && studArr[i] !== '?' && studArr[i] === corrArr[i];
      if (isSubCorrect) matchedSub += 1;
      return {
        label: ['a', 'b', 'c', 'd'][i],
        studentVal: studArr[i] || '?',
        correctVal: corrArr[i] || 'F',
        isSubCorrect,
      };
    });

    // Thang điểm Đúng/Sai chuẩn 2025: 1 ý -> 10%, 2 ý -> 25%, 3 ý -> 50%, 4 ý -> 100%
    const ratioMap = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1 };
    const ratio = ratioMap[matchedSub] || 0;
    const isAnswered = studArr.some((v) => v === 'T' || v === 'F');

    return {
      qType,
      isAnswered,
      isCorrect: matchedSub === 4,
      isPartial: matchedSub > 0 && matchedSub < 4,
      matchedSub,
      ratio,
      studentAns,
      correctOpt,
      subResults,
    };
  }

  if (qType === 'fill_blank') {
    const sNorm = normalizeFillValue(studentAns);
    const cNorm = normalizeFillValue(correctOpt);
    const isAnswered = sNorm.length > 0;
    const isCorrect = isAnswered && sNorm === cNorm;
    return {
      qType,
      isAnswered,
      isCorrect,
      isPartial: false,
      ratio: isCorrect ? 1 : 0,
      studentAns,
      correctOpt,
    };
  }

  // Mặc định: multiple_choice (A/B/C/D)
  const sVal = String(studentAns || '').trim().toUpperCase();
  const cVal = String(correctOpt || '').trim().toUpperCase();
  const isAnswered = sVal.length > 0;
  const isCorrect = isAnswered && sVal === cVal;

  return {
    qType: 'multiple_choice',
    isAnswered,
    isCorrect,
    isPartial: false,
    ratio: isCorrect ? 1 : 0,
    studentAns: sVal,
    correctOpt: cVal,
  };
}

export function gradeExam(questions = [], studentAnswers = {}) {
  if (!questions || questions.length === 0) {
    return { score: 0, correctCount: 0, wrongCount: 0, unansweredCount: 0, total: 0, details: [] };
  }

  let totalRatio = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const details = questions.map((q, index) => {
    const res = gradeSingleQuestion(q, studentAnswers[index + 1]);
    totalRatio += res.ratio;
    if (res.isCorrect) correctCount += 1;
    else if (!res.isAnswered) unansweredCount += 1;
    else wrongCount += 1;
    return res;
  });

  const score = parseFloat(((totalRatio / questions.length) * 10).toFixed(2));
  return {
    score,
    correctCount,
    wrongCount,
    unansweredCount,
    total: questions.length,
    details,
  };
}

export function getExamWindowStatus(exam, nowMs = Date.now()) {
  if (!exam) return { status: 'open', startDate: null, endDate: null, remainingSeconds: null };

  const startDate = exam.start_time ? new Date(exam.start_time) : null;
  const endDate = exam.end_time ? new Date(exam.end_time) : null;

  const validStart = startDate && !Number.isNaN(startDate.getTime()) ? startDate : null;
  const validEnd = endDate && !Number.isNaN(endDate.getTime()) ? endDate : null;

  if (validStart && nowMs < validStart.getTime()) {
    return {
      status: 'before',
      startDate: validStart,
      endDate: validEnd,
      remainingSeconds: Math.max(0, Math.floor((validStart.getTime() - nowMs) / 1000)),
    };
  }

  if (validEnd && nowMs > validEnd.getTime()) {
    return {
      status: 'after',
      startDate: validStart,
      endDate: validEnd,
      remainingSeconds: 0,
    };
  }

  const remainingToClose = validEnd ? Math.max(0, Math.floor((validEnd.getTime() - nowMs) / 1000)) : null;

  return {
    status: 'open',
    startDate: validStart,
    endDate: validEnd,
    remainingSeconds: remainingToClose,
  };
}

export function formatVietnamDateTime(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function toDatetimeLocalValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
