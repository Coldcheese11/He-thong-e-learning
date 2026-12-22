import { supabase } from '../supabaseClient';

export const ANSWER_VIEW_MODES = {
  IMMEDIATE: 'immediate',
  AFTER_CLASS_DONE: 'after_class_done',
  MIN_SCORE: 'min_score',
};

export const ANSWER_VIEW_LABELS = {
  immediate: 'Xem ngay sau khi làm bài',
  after_class_done: 'Xem sau khi cả lớp làm xong',
  min_score: 'Đạt điểm tối thiểu mới được xem',
};

const LOCAL_POLICY_KEY = 'onl_learning_exam_answer_policy_v1';

function readLocalPolicies() {
  try {
    const raw = localStorage.getItem(LOCAL_POLICY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalExamAnswerPolicy(examId, policy) {
  if (!examId) return;
  try {
    const map = readLocalPolicies();
    map[String(examId)] = normalizeAnswerPolicy(policy);
    localStorage.setItem(LOCAL_POLICY_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function normalizeAnswerPolicy({ mode, minScore } = {}) {
  const validModes = Object.values(ANSWER_VIEW_MODES);
  const safeMode = validModes.includes(mode) ? mode : ANSWER_VIEW_MODES.IMMEDIATE;
  const parsedMin = Number(minScore);
  const safeMinScore =
    Number.isFinite(parsedMin) && parsedMin >= 0 && parsedMin <= 10
      ? Number(parsedMin.toFixed(2))
      : 5;
  return {
    mode: safeMode,
    minScore: safeMinScore,
  };
}

/**
 * Đọc chính sách xem đáp án từ bản ghi `exam` (ưu tiên cột riêng Supabase -> answer_key._policy -> localStorage)
 */
export function getExamAnswerPolicy(exam) {
  if (!exam) return { mode: ANSWER_VIEW_MODES.IMMEDIATE, minScore: 5 };

  if (exam.answer_view_mode && Object.values(ANSWER_VIEW_MODES).includes(exam.answer_view_mode)) {
    return normalizeAnswerPolicy({
      mode: exam.answer_view_mode,
      minScore: exam.answer_min_score ?? exam.answer_key?._policy?.minScore ?? 5,
    });
  }

  if (exam.answer_key && typeof exam.answer_key === 'object' && exam.answer_key._policy) {
    return normalizeAnswerPolicy(exam.answer_key._policy);
  }

  if (exam.id) {
    const local = readLocalPolicies()[String(exam.id)];
    if (local) return normalizeAnswerPolicy(local);
  }

  return { mode: ANSWER_VIEW_MODES.IMMEDIATE, minScore: 5 };
}

/**
 * Gắn `_policy` vào trường `answer_key` (JSONB sẵn có) để đồng bộ đa thiết bị ngay cả khi chưa chạy migration cột mới
 */
export function attachPolicyToAnswerKey(existingAnswerKey, policy) {
  const normalized = normalizeAnswerPolicy(policy);
  if (existingAnswerKey && typeof existingAnswerKey === 'object') {
    return { ...existingAnswerKey, _policy: normalized };
  }
  if (normalized.mode === ANSWER_VIEW_MODES.IMMEDIATE) {
    return null;
  }
  return { _policy: normalized };
}

export function getAnswerPolicyBadgeText(exam) {
  const policy = getExamAnswerPolicy(exam);
  if (policy.mode === ANSWER_VIEW_MODES.AFTER_CLASS_DONE) {
    return 'Đáp án: Sau khi cả lớp làm xong';
  }
  if (policy.mode === ANSWER_VIEW_MODES.MIN_SCORE) {
    return `Đáp án: Cần đạt ≥ ${policy.minScore}đ`;
  }
  return 'Đáp án: Xem ngay';
}

/**
 * Đánh giá quyền xem đáp án cho học sinh ở trang Result.jsx
 * Giáo viên & SuperAdmin luôn được xem đầy đủ (nhưng vẫn nhận thông tin chính sách hiện hành).
 */
export async function evaluateAnswerVisibility({ exam, score, studentId, userRole }) {
  const policy = getExamAnswerPolicy(exam);
  const isStaff = userRole === 'teacher' || userRole === 'super_admin';

  if (policy.mode === ANSWER_VIEW_MODES.IMMEDIATE) {
    return {
      allowed: true,
      isStaffOverride: false,
      policy,
      reason: '',
      classProgress: null,
    };
  }

  // CHẾ ĐỘ 2: ĐẠT ĐIỂM TỐI THIỂU MỚI ĐƯỢC XEM ĐÁP ÁN
  if (policy.mode === ANSWER_VIEW_MODES.MIN_SCORE) {
    const numericScore = Number(score ?? 0);
    const passed = numericScore >= policy.minScore;
    if (passed) {
      return {
        allowed: true,
        isStaffOverride: false,
        policy,
        reason: `Chúc mừng! Bạn đạt ${numericScore}/10 (≥ yêu cầu ${policy.minScore}/10) nên đã được mở khóa đáp án & lời giải chi tiết.`,
        classProgress: null,
      };
    }
    return {
      allowed: isStaff,
      isStaffOverride: isStaff,
      policy,
      reason: `Giáo viên yêu cầu đạt tối thiểu ${policy.minScore} / 10 điểm mới được xem đáp án & lời giải chi tiết (điểm hiện tại của bạn: ${numericScore} / 10).`,
      classProgress: null,
    };
  }

  // CHẾ ĐỘ 3: XEM SAU KHI CẢ LỚP LÀM XONG
  if (policy.mode === ANSWER_VIEW_MODES.AFTER_CLASS_DONE) {
    let classProgress = null;
    let allDone = false;

    try {
      if (exam?.id) {
        // Tìm các lớp mà đề này được giao
        const { data: assignments } = await supabase
          .from('exam_assignments')
          .select('class_id, deadline, classes(id, name)')
          .eq('exam_id', exam.id);

        const assignedList = assignments || [];
        let targetAssignment = null;

        if (assignedList.length > 0 && studentId) {
          // Ưu tiên đúng lớp mà học sinh đang theo học
          const { data: myClasses } = await supabase
            .from('class_members')
            .select('class_id')
            .eq('student_id', studentId);

          const myClassSet = new Set((myClasses || []).map((m) => String(m.class_id)));
          targetAssignment =
            assignedList.find((a) => myClassSet.has(String(a.class_id))) || assignedList[0];
        } else if (assignedList.length > 0) {
          targetAssignment = assignedList[0];
        }

        if (targetAssignment?.class_id) {
          const [{ data: members }, { data: attempts }] = await Promise.all([
            supabase
              .from('class_members')
              .select('student_id')
              .eq('class_id', targetAssignment.class_id),
            supabase
              .from('student_attempts')
              .select('student_id')
              .eq('exam_id', exam.id),
          ]);

          const memberIds = Array.from(
            new Set((members || []).map((m) => String(m.student_id)).filter(Boolean))
          );
          const attemptedSet = new Set(
            (attempts || []).map((a) => String(a.student_id)).filter(Boolean)
          );
          const completedCount = memberIds.filter((sid) => attemptedSet.has(sid)).length;
          const totalCount = memberIds.length;
          const remainingCount = Math.max(0, totalCount - completedCount);

          allDone = totalCount > 0 && completedCount >= totalCount;
          classProgress = {
            className: targetAssignment.classes?.name || 'Lớp học',
            completedCount,
            totalCount,
            remainingCount,
          };
        } else if (exam.end_time) {
          // Nếu đề thi công khai không gắn lớp nhưng có giờ đóng đề -> mở đáp án khi hết giờ đóng đề
          allDone = Date.now() > new Date(exam.end_time).getTime();
        }
      }
    } catch (err) {
      console.error('Lỗi kiểm tra tiến độ làm bài cả lớp:', err);
    }

    if (allDone) {
      return {
        allowed: true,
        isStaffOverride: false,
        policy,
        reason: classProgress
          ? `Cả lớp ${classProgress.className} (${classProgress.completedCount}/${classProgress.totalCount} học sinh) đã hoàn thành bài thi — đáp án đã được mở khóa!`
          : 'Đề thi đã kết thúc thời gian làm bài — đáp án đã được mở khóa!',
        classProgress,
      };
    }

    const lockedReason = classProgress
      ? classProgress.totalCount === 0
        ? `Lớp ${classProgress.className} hiện chưa ghi nhận đủ danh sách học sinh hoàn thành. Đáp án sẽ tự động mở ngay khi cả lớp làm xong.`
        : `Đang chờ cả lớp ${classProgress.className} hoàn thành bài thi: hiện có ${classProgress.completedCount}/${classProgress.totalCount} học sinh đã nộp (còn ${classProgress.remainingCount} bạn chưa làm). Đáp án sẽ tự động mở ngay khi cả lớp làm xong!`
      : 'Giáo viên cài đặt chỉ mở đáp án sau khi cả lớp làm xong bài thi này. Vui lòng quay lại kiểm tra sau nhé!';

    return {
      allowed: isStaff,
      isStaffOverride: isStaff,
      policy,
      reason: lockedReason,
      classProgress,
    };
  }

  return {
    allowed: true,
    isStaffOverride: false,
    policy,
    reason: '',
    classProgress: null,
  };
}
