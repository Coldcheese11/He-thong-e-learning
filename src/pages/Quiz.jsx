import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import SafeLatex from './SafeLatex';
import QuestionContentWithImage from '../components/QuestionContentWithImage';
import {
  Clock,
  AlertTriangle,
  Calendar,
  Lock,
  Shuffle,
  ArrowLeft,
  User,
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  LayoutGrid,
  X,
  Send,
  BookOpen,
  School,
} from 'lucide-react';
import {
  formatVietnamDateTime,
  getExamWindowStatus,
  gradeExam,
  normalizeExamQuestions,
} from '../utils/examGrading';
import {
  buildShuffledExamQuestions,
  generateExamVariantCode,
} from '../utils/examShuffle';
import { createNotification } from '../utils/notifications';
import {
  broadcastLiveExamSubmission,
  formatDurationVN,
} from '../utils/liveExamMonitor';
import { isValidUuid } from '../utils/schoolMeta';

const QuizPdfViewer = lazy(() => import('../components/QuizPdfViewer'));
const PENDING_SUBMISSIONS_KEY = 'onl_pending_exam_submissions_v1';

function isRetryableSubmitError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  // Lỗi kiểu dữ liệu / ràng buộc DB (UUID, NOT NULL, FK, thiếu cột) -> KHÔNG retry
  if (code === '22P02' || code === '23502' || code === '23503' || code === '42703' || code === '23505') {
    return false;
  }
  const status = Number(err.status || err.statusCode || 0);
  if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
    return false;
  }
  const msg = String(err.message || err || '').toLowerCase();
  if (/invalid input syntax|violates|null value in column|foreign key|column .* does not exist/i.test(msg)) {
    return false;
  }
  return true;
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getQuizDraftKey(examId, studentId) {
  return `onl_quiz_draft_v1_${examId}_${studentId || 'guest'}`;
}

function savePendingSubmissionBackup(attemptPayload) {
  try {
    const raw = localStorage.getItem(PENDING_SUBMISSIONS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    safeList.push({ savedAt: new Date().toISOString(), payload: attemptPayload });
    localStorage.setItem(PENDING_SUBMISSIONS_KEY, JSON.stringify(safeList.slice(-10)));
  } catch {
    // ignore storage quota errors
  }
}

function isQuestionAnswered(q, rawAnswer) {
  if (rawAnswer === undefined || rawAnswer === null) return false;
  const val = String(rawAnswer).trim();
  if (!val) return false;
  const type = q?.question_bank?.question_type;
  if (type === 'true_false') {
    return val.split(',').some((part) => part === 'T' || part === 'F');
  }
  return true;
}

const QuestionInput = ({ q, index, answers, handleSelect, isFullMode }) => {
  const type = q?.question_bank?.question_type;
  const data = q?.question_bank;

  if (type === 'fill_blank') {
    return (
      <input
        type="text"
        value={answers[index + 1] || ''}
        onChange={(e) => handleSelect(index + 1, e.target.value)}
        placeholder="Nhập câu trả lời của bạn..."
        className="w-full px-4 py-3 border-2 border-[#48D1CC] rounded-xl outline-none focus:border-[#008B8B] font-bold text-[#255456] text-base sm:text-lg bg-[#AFEEEE]/20 shadow-inner"
      />
    );
  }

  if (type === 'true_false') {
    return (
      <div className={`space-y-2.5 sm:space-y-3 w-full ${isFullMode ? 'max-w-full' : ''}`}>
        {['A', 'B', 'C', 'D'].map((label, i) => (
          <div
            key={label}
            className={`flex ${
              isFullMode ? 'flex-col lg:flex-row lg:items-center' : 'items-center'
            } justify-between bg-[#F4FAFA] p-3.5 sm:p-4 rounded-xl border border-[#AFEEEE]/80 gap-3`}
          >
            <div className="flex-1 min-w-0 text-sm sm:text-base text-[#255456] flex items-start gap-2.5 overflow-x-auto custom-scrollbar">
              <span className="font-black text-[#008B8B] text-base shrink-0 leading-snug">{label.toLowerCase()})</span>
              {isFullMode && (
                <div className="flex-1 min-w-0 leading-relaxed">
                  <SafeLatex>{data?.[`opt_${label.toLowerCase()}`]}</SafeLatex>
                </div>
              )}
            </div>
            <div className={`grid grid-cols-2 gap-2 shrink-0 ${isFullMode ? 'w-full lg:w-44' : 'w-36'}`}>
              {['T', 'F'].map((val) => {
                const selected = answers[index + 1]?.split(',')[i] === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      const currentArr = (answers[index + 1] || '?,?,?,?').split(',');
                      currentArr[i] = val;
                      handleSelect(index + 1, currentArr.join(','));
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
                      selected
                        ? 'bg-[#008B8B] text-white shadow-sm ring-2 ring-[#48D1CC]/50'
                        : 'bg-white border-2 border-gray-200 text-gray-600 active:bg-[#AFEEEE]/30 hover:border-[#48D1CC]'
                    }`}
                  >
                    {val === 'T' ? 'Đúng' : 'Sai'}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`grid gap-2.5 sm:gap-3 ${
        isFullMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-4 sm:flex sm:space-x-2.5'
      }`}
    >
      {['A', 'B', 'C', 'D'].map((opt) => {
        const selected = answers[index + 1] === opt;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => handleSelect(index + 1, opt)}
            className={`flex transition-all border-2 min-w-0 ${
              isFullMode
                ? 'items-start gap-3 p-3.5 sm:p-4 rounded-2xl text-left min-h-[54px]'
                : 'items-center h-11 w-full sm:w-11 rounded-xl justify-center'
            } ${
              selected
                ? 'border-[#008B8B] bg-[#008B8B] text-white shadow-md ring-2 ring-[#48D1CC]/45'
                : 'border-gray-200 text-[#255456] bg-white active:bg-[#AFEEEE]/30 hover:bg-[#AFEEEE]/20 hover:border-[#48D1CC]'
            }`}
          >
            <span
              className={`${
                isFullMode
                  ? `shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-sm ${
                      selected ? 'bg-white text-[#008B8B]' : 'bg-[#AFEEEE]/50 text-[#255456]'
                    }`
                  : 'font-bold text-sm'
              }`}
            >
              {opt}
            </span>
            {isFullMode && (
              <div className="flex-1 min-w-0 overflow-x-auto custom-scrollbar font-medium text-sm sm:text-base leading-relaxed">
                <SafeLatex>{data?.[`opt_${opt.toLowerCase()}`]}</SafeLatex>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default function Quiz() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submittingMessage, setSubmittingMessage] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [violations, setViolations] = useState(0);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showQuestionNav, setShowQuestionNav] = useState(false);
  const [windowLock, setWindowLock] = useState(null); // { status: 'before' | 'after', startDate, endDate }
  const [variantCode, setVariantCode] = useState('');
  const [detectedClassName, setDetectedClassName] = useState('');

  const loggedInUserId = localStorage.getItem('user_id');
  const loggedInUserName = localStorage.getItem('user_name') || '';
  const loggedInUserSchool = localStorage.getItem('user_school') || '';

  const [guestName, setGuestName] = useState(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
      if (g?.name && g.name !== 'Thí sinh (Tự do)') return g.name;
    } catch {
      // ignore
    }
    return '';
  });
  const [guestClass, setGuestClass] = useState(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
      if (g?.class && g.class !== 'Tự do') return g.class;
    } catch {
      // ignore
    }
    return '';
  });
  const [guestSchool, setGuestSchool] = useState(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
      if (g?.school) return g.school;
    } catch {
      // ignore
    }
    return '';
  });
  const [guestError, setGuestError] = useState('');

  const answersRef = useRef(answers);
  const questionsRef = useRef(questions);
  const examRef = useRef(exam);
  const variantCodeRef = useRef('');
  const startedAtRef = useRef(null);
  const violationsRef = useRef(0);
  const studentClassRef = useRef(null);
  const studentIdRef = useRef(null);
  const hasSubmittedRef = useRef(false);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { questionsRef.current = questions; }, [questions]);
  useEffect(() => { examRef.current = exam; }, [exam]);
  useEffect(() => { variantCodeRef.current = variantCode; }, [variantCode]);
  useEffect(() => { violationsRef.current = violations; }, [violations]);

  const submitExamInternal = useCallback(async (isAutoSubmit = false, reasonText = '') => {
    if (hasSubmittedRef.current) return;

    const currentExam = examRef.current;
    // Chặn nộp trễ quá giờ đóng đề (cho phép trễ mạng tối đa 15 giây với auto-submit)
    if (currentExam?.end_time) {
      const endMs = new Date(currentExam.end_time).getTime();
      if (!isAutoSubmit && Date.now() > endMs + 5000) {
        setShowSubmitModal(false);
        alert('❌ Đã quá giờ đóng đề thi! Hệ thống không chấp nhận nộp bài trễ.');
        navigate('/exams');
        return;
      }
    }

    hasSubmittedRef.current = true;
    setShowSubmitModal(false);
    setShowQuestionNav(false);
    setLoading(true);
    setSubmittingMessage('Đang chấm điểm và lưu bài làm...');

    const realUserId = localStorage.getItem('user_id');
    const guestData = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
    const hasValidDbUserId = isValidUuid(realUserId);
    const studentId = studentIdRef.current || realUserId || (guestData ? guestData.id : `guest_${Date.now()}`);
    const studentName =
      localStorage.getItem('user_name') || guestData?.name || 'Học sinh';
    const studentSchool =
      localStorage.getItem('user_school') || guestData?.school || '';

    const currentQuestions = questionsRef.current;
    const currentAnswers = answersRef.current;
    const graded = gradeExam(currentQuestions, currentAnswers);

    const submittedAtIso = new Date().toISOString();
    const startedAtIso = startedAtRef.current || submittedAtIso;
    const durationSeconds = Math.max(
      1,
      Math.round((new Date(submittedAtIso).getTime() - new Date(startedAtIso).getTime()) / 1000)
    );
    const isLate = Boolean(
      currentExam?.end_time &&
        new Date(submittedAtIso).getTime() > new Date(currentExam.end_time).getTime() + 5000
    );
    const classInfo = studentClassRef.current;

    const attemptPayload = {
      exam_id: id,
      // Chỉ gửi UUID thật vào cột student_id; học sinh khách (chưa đăng nhập) gửi null để không dính lỗi UUID Postgres
      student_id: hasValidDbUserId ? realUserId : null,
      status: 'submitted',
      total_score: graded.score,
      end_time: submittedAtIso,
      answers_json: {
        examVariantCode: variantCodeRef.current || null,
        studentAnswers: currentAnswers,
        questionIds: currentQuestions.map((q) => q.question_id),
        optionOrders: currentQuestions.map((q) => q._optionOrder || null),
        startedAt: startedAtIso,
        submittedAt: submittedAtIso,
        durationSeconds,
        isGuest: !hasValidDbUserId,
        guestId: !hasValidDbUserId ? studentId : null,
        studentName,
        classId: classInfo?.id || null,
        className: classInfo?.name || guestData?.class || 'Tự do',
        schoolName: studentSchool,
        subjectName: currentExam?.subjects?.name || 'Môn chung',
        examTitle: currentExam?.title || 'Đề kiểm tra',
        grade: currentExam?.grade || '',
        correctCount: graded.correctCount,
        wrongCount: graded.wrongCount,
        unansweredCount: graded.unansweredCount,
        totalQuestions: graded.total,
        violations: violationsRef.current || 0,
        isAutoSubmit: Boolean(isAutoSubmit),
        isLate,
      },
    };

    // Khi thu bài tự động hàng loạt (hết giờ), rải đều yêu cầu ngẫu nhiên 0-1.2s để tránh nghẽn đột ngột
    if (isAutoSubmit) {
      await sleepMs(Math.floor(Math.random() * 1200));
    }

    // Chỉ thử lại âm thầm khi thực sự gặp lỗi mạng/máy chủ tạm thời (không lặp khi lỗi schema/khách, không hiện chữ gây hiểu nhầm)
    let savedAttemptId = null;
    const retryDelays = [500, 1200];
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const { data: inserted, error: insertError } = await supabase
          .from('student_attempts')
          .insert([attemptPayload])
          .select('id');
        if (!insertError && inserted?.[0]?.id) {
          savedAttemptId = inserted[0].id;
          break;
        }
        if (!insertError) {
          break;
        }
        if (!isRetryableSubmitError(insertError)) {
          console.warn('Bỏ qua lưu DB (ràng buộc schema/khách):', insertError.message);
          break;
        }
        throw insertError;
      } catch (error) {
        if (!isRetryableSubmitError(error)) {
          console.warn('Bỏ qua retry do lỗi không thể thử lại:', error?.message || error);
          break;
        }
        if (attempt <= retryDelays.length) {
          const jitter = Math.floor(Math.random() * 250);
          await sleepMs(retryDelays[attempt - 1] + jitter);
        } else {
          savePendingSubmissionBackup(attemptPayload);
        }
      }
    }

    // Xóa bản nháp bài làm cục bộ sau khi đã nộp
    try {
      localStorage.removeItem(getQuizDraftKey(id, studentId));
    } catch {
      // ignore
    }

    // Phát thông báo nộp bài thời gian thực tới Giáo viên (Realtime Broadcast + Chuông thông báo + Desktop Notification)
    const livePayload = {
      attemptId: savedAttemptId,
      examId: id,
      teacherId: currentExam?.teacher_id || null,
      studentId,
      studentName,
      classId: classInfo?.id || null,
      className: classInfo?.name || guestData?.class || '',
      schoolName: studentSchool,
      subjectName: currentExam?.subjects?.name || 'Môn chung',
      examTitle: currentExam?.title || 'Bài kiểm tra',
      score: graded.score,
      submittedAt: submittedAtIso,
      startedAt: startedAtIso,
      durationSeconds,
      isLate,
    };

    broadcastLiveExamSubmission(livePayload).catch(() => {});

    if (currentExam?.teacher_id) {
      const timeStr = new Date(submittedAtIso).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      createNotification({
        recipientId: currentExam.teacher_id,
        type: 'exam_submitted',
        title: `📝 ${studentName} vừa nộp bài: ${currentExam.title || 'Đề kiểm tra'}`,
        message: `${classInfo?.name ? `Lớp ${classInfo.name} • ` : ''}${
          studentSchool ? `Trường ${studentSchool} • ` : ''
        }Môn ${currentExam?.subjects?.name || 'Chung'} • ${graded.score}/10đ • Nộp lúc ${timeStr} (${formatDurationVN(durationSeconds)})`,
        link: `/admin/scores?examId=${id}&tab=live`,
        actorName: studentName,
      }).catch(() => {});
    }

    if (reasonText) alert(reasonText);

    navigate(savedAttemptId ? `/result?attemptId=${savedAttemptId}` : '/result', {
      state: {
        examId: id,
        exam: currentExam,
        examVariantCode: variantCodeRef.current || '',
        studentId,
        studentName,
        className: classInfo?.name || guestData?.class || 'Thí sinh tự do',
        schoolName: studentSchool,
        durationSeconds,
        startedAt: startedAtIso,
        score: graded.score,
        correct: graded.correctCount,
        wrong: graded.wrongCount,
        unanswered: graded.unansweredCount,
        total: graded.total,
        questions: currentQuestions,
        studentAnswers: currentAnswers,
        examTitle: currentExam?.title,
        subjectName: currentExam?.subjects?.name || '',
        pdfUrl:
          currentExam?.pdf_url && !currentExam.pdf_url.toLowerCase().endsWith('.tex')
            ? currentExam.pdf_url
            : '',
        submittedAt: submittedAtIso,
      },
    });
  }, [id, navigate]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const realUserId = localStorage.getItem('user_id');
        let guestData = JSON.parse(sessionStorage.getItem('current_guest') || 'null');

        if (!realUserId && !guestData) {
          guestData = {
            id: `guest_${Date.now()}`,
            name: 'Thí sinh (Tự do)',
            class: 'Tự do',
            email: 'Không cung cấp',
            isGuest: true,
          };
          sessionStorage.setItem('current_guest', JSON.stringify(guestData));
        }

        const studentId = realUserId || guestData.id;
        studentIdRef.current = studentId;

        // Gộp song song 4 truy vấn độc lập thành 1 lượt mạng duy nhất (giảm ~65% thời gian tải khi 1.000 HS cùng vào thi)
        const [existingAttemptRes, examRes, memberRes, questionsRes] = await Promise.all([
          realUserId
            ? supabase
                .from('student_attempts')
                .select('id')
                .eq('exam_id', id)
                .eq('student_id', studentId)
                .order('end_time', { ascending: false })
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          supabase
            .from('exams')
            .select('*, subjects(name)')
            .eq('id', id)
            .single(),
          realUserId
            ? supabase
                .from('class_members')
                .select('class_id, classes(id, name)')
                .eq('student_id', realUserId)
            : Promise.resolve({ data: [] }),
          supabase
            .from('exam_questions')
            .select('question_id, question_bank(*)')
            .eq('exam_id', id)
            .order('question_order', { ascending: true }),
        ]);

        // 1. Nếu học sinh đã nộp đề này rồi -> mở thẳng kết quả chi tiết kèm lỗi sai
        if (existingAttemptRes?.data?.id) {
          navigate(`/result?attemptId=${existingAttemptRes.data.id}`, { replace: true });
          return;
        }

        if (examRes.error) throw examRes.error;
        const exData = examRes.data;
        setExam(exData);

        // 2. KIỂM TRA LỊCH GIỜ MỞ / ĐÓNG ĐỀ THI (KỂ CẢ HẠN NỘP THEO LỚP NẾU CÓ)
        let effectiveExam = exData;
        const memberRows = memberRes?.data || [];
        if (realUserId && memberRows.length > 0) {
          const classIds = memberRows.map((m) => m.class_id);
          if (memberRows[0].classes) {
            studentClassRef.current = memberRows[0].classes;
            setDetectedClassName(memberRows[0].classes.name || '');
          }
          if (classIds.length > 0) {
            const { data: assignRows } = await supabase
              .from('exam_assignments')
              .select('class_id, deadline')
              .eq('exam_id', id)
              .in('class_id', classIds);
            if (assignRows && assignRows.length > 0) {
              const matchedMember = memberRows.find(
                (m) => String(m.class_id) === String(assignRows[0].class_id) && m.classes
              );
              if (matchedMember?.classes) {
                studentClassRef.current = matchedMember.classes;
                setDetectedClassName(matchedMember.classes.name || '');
              }
            }
            const deadlines = (assignRows || [])
              .map((r) => r.deadline)
              .filter(Boolean)
              .map((d) => new Date(d).getTime())
              .filter((ms) => !Number.isNaN(ms));
            if (deadlines.length > 0) {
              const latestClassDeadline = Math.max(...deadlines);
              const existingEndMs = exData.end_time ? new Date(exData.end_time).getTime() : null;
              if (!existingEndMs || latestClassDeadline < existingEndMs) {
                effectiveExam = {
                  ...exData,
                  end_time: new Date(latestClassDeadline).toISOString(),
                };
                setExam(effectiveExam);
              }
            }
          }
        }

        const winStatus = getExamWindowStatus(effectiveExam);
        if (winStatus.status === 'before' || winStatus.status === 'after') {
          setWindowLock(winStatus);
          setLoading(false);
          return;
        }

        if (questionsRes.error) throw questionsRes.error;
        const qData = questionsRes.data;

        const durationSeconds = (exData.duration || 45) * 60;
        const effectiveSeconds =
          winStatus.remainingSeconds !== null
            ? Math.min(durationSeconds, winStatus.remainingSeconds)
            : durationSeconds;
        setTimeLeft(effectiveSeconds);
        if (!startedAtRef.current) {
          startedAtRef.current = new Date().toISOString();
        }

        // Khôi phục đáp án nháp cục bộ nếu học sinh vừa bị rớt mạng / tải lại trang trước khi nộp
        try {
          const rawDraft = localStorage.getItem(getQuizDraftKey(id, studentId));
          if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft);
            if (parsedDraft?.answers && typeof parsedDraft.answers === 'object') {
              setAnswers(parsedDraft.answers);
            }
            if (parsedDraft?.startedAt) {
              startedAtRef.current = parsedDraft.startedAt;
            }
          }
        } catch {
          // ignore
        }

        let finalQuestions = normalizeExamQuestions(exData, qData || []);
        const hasStructuredQuestions = Boolean(qData && qData.length > 0);
        const shouldShuffleQ = Boolean(exData.is_shuffle_questions && hasStructuredQuestions);
        const shouldShuffleOpts = Boolean(exData.is_shuffle_options && hasStructuredQuestions);

        if (shouldShuffleQ || shouldShuffleOpts) {
          finalQuestions = buildShuffledExamQuestions(finalQuestions, {
            shuffleQuestions: shouldShuffleQ,
            shuffleOptions: shouldShuffleOpts,
          });
          setVariantCode(generateExamVariantCode());
        } else {
          setVariantCode('');
        }

        setQuestions(finalQuestions);
        setLoading(false);
      } catch {
        setLoading(false);
      }
    };
    loadData();
  }, [id, navigate]);

  // Chống chuyển tab 3 lần -> tự động nộp bài
  useEffect(() => {
    if (!isStarted) return;
    const handleCheating = () => {
      if (document.hidden) {
        setViolations((prev) => {
          const next = prev + 1;
          if (next >= 3) {
            submitExamInternal(true, '⚠️ Bạn đã rời khỏi tab phòng thi 3 lần. Hệ thống tự động nộp bài!');
          }
          return next;
        });
      }
    };
    document.addEventListener('visibilitychange', handleCheating);
    return () => document.removeEventListener('visibilitychange', handleCheating);
  }, [isStarted, submitExamInternal]);

  // Đếm ngược & TỰ ĐỘNG NỘP BÀI khi hết giờ (chặn nộp trễ)
  useEffect(() => {
    if (!isStarted) return;
    if (timeLeft <= 0) {
      submitExamInternal(true, '⏰ Đã hết thời gian làm bài! Hệ thống tự động thu bài và chấm điểm.');
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isStarted, submitExamInternal]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSelect = (qIndex, option) => {
    setAnswers((prev) => {
      const next = { ...prev, [qIndex]: option };
      try {
        localStorage.setItem(
          getQuizDraftKey(id, studentIdRef.current),
          JSON.stringify({
            answers: next,
            startedAt: startedAtRef.current,
            updatedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const answeredCount = questions.reduce(
    (count, q, idx) => count + (isQuestionAnswered(q, answers[idx + 1]) ? 1 : 0),
    0
  );
  const unansweredCount = Math.max(0, questions.length - answeredCount);

  const activeDisplayName = loggedInUserId
    ? loggedInUserName || 'Học sinh'
    : guestName.trim() || 'Thí sinh tự do';
  const activeDisplayClass = loggedInUserId
    ? detectedClassName
    : guestClass.trim();
  const activeDisplaySchool = loggedInUserId
    ? loggedInUserSchool
    : guestSchool.trim();

  const handleStartExamClick = () => {
    if (!loggedInUserId) {
      const cleanName = guestName.trim();
      if (!cleanName) {
        setGuestError('Vui lòng nhập Họ và tên của bạn trước khi bắt đầu làm bài!');
        return;
      }
      setGuestError('');
      const prevGuest = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
      const nextGuest = {
        id: prevGuest?.id || `guest_${Date.now()}`,
        name: cleanName,
        class: guestClass.trim() || 'Tự do',
        school: guestSchool.trim() || '',
        email: prevGuest?.email || 'Không cung cấp',
        isGuest: true,
      };
      sessionStorage.setItem('current_guest', JSON.stringify(nextGuest));
      studentIdRef.current = nextGuest.id;
    }
    startedAtRef.current = new Date().toISOString();
    setIsStarted(true);
  };

  const scrollToQuestion = (idx) => {
    setShowQuestionNav(false);
    const el = document.getElementById(`quiz-question-${idx}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#F4FAFA] flex flex-col items-center justify-center gap-3 p-6 text-center text-[#008B8B]">
        <div className="w-10 h-10 rounded-full border-4 border-[#AFEEEE] border-t-[#008B8B] animate-spin" />
        <p className="font-bold text-sm sm:text-base animate-pulse">
          {submittingMessage || 'Đang tải dữ liệu phòng thi...'}
        </p>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFA] p-4 sm:p-6 safe-area-top safe-area-bottom">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-xl border border-[#AFEEEE]/70 text-center space-y-4">
          <AlertTriangle className="mx-auto text-amber-500" size={52} />
          <h2 className="text-xl font-black text-[#255456]">Không tìm thấy đề thi</h2>
          <p className="text-sm text-gray-500 leading-relaxed">
            Mã đề không tồn tại hoặc kết nối máy chủ đang gián đoạn.
          </p>
          <button
            type="button"
            onClick={() => navigate('/exams')}
            className="w-full rounded-2xl bg-[#008B8B] hover:bg-[#006D5B] py-3.5 font-bold text-white shadow-md transition-colors"
          >
            ← Quay lại Kho Luyện Đề
          </button>
        </div>
      </div>
    );
  }

  // MÀN HÌNH KHÓA NẾU CHƯA ĐẾN GIỜ MỞ HOẶC ĐÃ QUÁ GIỜ ĐÓNG ĐỀ (CHUẨN iOS & ANDROID)
  if (windowLock) {
    const isBefore = windowLock.status === 'before';
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFA] p-4 sm:p-6 safe-area-top safe-area-bottom">
        <div className="w-full max-w-md sm:max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-[#AFEEEE] text-center space-y-4">
          <div
            className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
              isBefore ? 'bg-amber-50 text-amber-500' : 'bg-red-50 text-red-500'
            }`}
          >
            <Lock size={32} />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#255456] leading-snug">
            {isBefore ? 'Bài thi chưa đến giờ mở' : 'Đã hết hạn làm bài thi'}
          </h1>
          <p className="text-sm font-bold text-[#008B8B] break-words">{exam.title}</p>
          <p className="text-sm text-gray-600 leading-relaxed">
            {isBefore
              ? 'Giáo viên đã thiết lập thời gian mở bài thi. Bạn vui lòng quay lại đúng giờ quy định để làm bài.'
              : 'Bài thi đã đóng theo lịch của giáo viên. Học sinh vào trễ hoặc quá hạn sẽ không thể làm bài hoặc nộp bài.'}
          </p>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-4 text-sm text-[#255456] space-y-2 text-left">
            {windowLock.startDate && (
              <div className="flex items-start gap-2">
                <Calendar size={16} className="text-[#008B8B] shrink-0 mt-0.5" />
                <div>
                  <span className="text-gray-500">Giờ mở đề: </span>
                  <strong className="whitespace-nowrap">{formatVietnamDateTime(windowLock.startDate)}</strong>
                </div>
              </div>
            )}
            {windowLock.endDate && (
              <div className="flex items-start gap-2 text-red-600">
                <Calendar size={16} className="shrink-0 mt-0.5" />
                <div>
                  <span>Giờ đóng đề: </span>
                  <strong className="whitespace-nowrap">{formatVietnamDateTime(windowLock.endDate)}</strong>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/exams')}
            className="w-full rounded-2xl bg-[#008B8B] hover:bg-[#006D5B] py-3.5 font-bold text-white shadow-md transition-colors"
          >
            ← Quay lại Trang Luyện Đề
          </button>
        </div>
      </div>
    );
  }

  // MÀN HÌNH THÔNG BÁO TRƯỚC KHI VÀO PHÒNG THI (TỐI ƯU SẮC NÉT CHO IPHONE iOS & ANDROID)
  if (!isStarted) {
    const shuffleDesc =
      exam.is_shuffle_questions && exam.is_shuffle_options
        ? 'Đảo câu hỏi & Đảo đáp án'
        : exam.is_shuffle_questions
        ? 'Đảo thứ tự câu hỏi'
        : 'Đảo đáp án ABCD & Đúng/Sai';

    return (
      <div className="min-h-[100dvh] bg-[#F4FAFA] flex items-center justify-center px-3.5 py-6 sm:p-6 safe-area-top safe-area-bottom">
        <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-[#AFEEEE] overflow-hidden">
          {/* Header gọn đẹp không tràn viền */}
          <div className="bg-gradient-to-br from-[#255456] via-[#007575] to-[#008B8B] px-5 py-6 sm:px-7 sm:py-7 text-white text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 bg-white/15 border border-[#7FFFD4]/40 text-[#7FFFD4] px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider">
              <ShieldCheck size={13} className="shrink-0" /> Phòng thi Onl-Learning
            </div>
            <h1 className="text-lg sm:text-2xl font-black leading-snug break-words px-1">
              {exam.title}
            </h1>
            {exam.subjects?.name && (
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#AFEEEE]">
                <BookOpen size={13} className="shrink-0" /> Môn {exam.subjects.name}
                {exam.grade ? ` • ${exam.grade}` : ''}
              </p>
            )}
          </div>

          <div className="p-5 sm:p-7 space-y-4">
            {/* THÔNG TIN THÍ SINH (ĐÃ ĐĂNG NHẬP HOẶC KHÁCH NHẬP TÊN) */}
            {loggedInUserId ? (
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black text-base flex items-center justify-center shrink-0">
                  {(loggedInUserName || 'H').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F9EA0]">
                    Thí sinh dự thi
                  </p>
                  <p className="font-black text-[#255456] text-sm sm:text-base truncate">
                    {loggedInUserName || 'Học sinh'}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                    {detectedClassName && (
                      <p className="text-xs font-bold text-[#008B8B] flex items-center gap-1">
                        <GraduationCap size={13} className="shrink-0" /> Lớp {detectedClassName}
                      </p>
                    )}
                    {loggedInUserSchool && (
                      <p className="text-xs font-bold text-[#367588] flex items-center gap-1">
                        <School size={13} className="shrink-0" /> {loggedInUserSchool}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#007575] flex items-center gap-1.5">
                    <User size={14} /> Thông tin thí sinh
                  </span>
                  <span className="text-[11px] font-semibold text-[#5F9EA0]">Hiện trên phiếu điểm</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value);
                      if (guestError) setGuestError('');
                    }}
                    placeholder="Họ và tên của bạn *"
                    className="sm:col-span-2 w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                  />
                  <input
                    type="text"
                    value={guestClass}
                    onChange={(e) => setGuestClass(e.target.value)}
                    placeholder="Lớp (VD: 12A1)"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none uppercase"
                  />
                  <input
                    type="text"
                    value={guestSchool}
                    onChange={(e) => setGuestSchool(e.target.value)}
                    placeholder="Trường (VD: THPT Chu Văn An)"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                  />
                </div>
                {guestError && (
                  <p className="text-xs font-bold text-red-600">{guestError}</p>
                )}
              </div>
            )}

            {/* LƯỚI THÔNG SỐ ĐỀ THI (2 CỘT CÂN ĐỐI, KHÔNG BAO GIỜ VỠ CHỮ TRÊN IPHONE) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]/80 text-center">
                <p className="text-[11px] font-bold uppercase text-[#5F9EA0]">Thời lượng</p>
                <p className="text-lg sm:text-xl font-black text-[#255456] mt-0.5 whitespace-nowrap">
                  {exam.duration || 45} phút
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]/80 text-center">
                <p className="text-[11px] font-bold uppercase text-[#5F9EA0]">Số câu hỏi</p>
                <p className="text-lg sm:text-xl font-black text-[#255456] mt-0.5 whitespace-nowrap">
                  {questions.length} câu
                </p>
              </div>

              {variantCode && (
                <div className="col-span-2 p-3.5 rounded-2xl bg-[#E8F8F8] border border-[#48D1CC]/70 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#008B8B] text-white flex items-center justify-center shrink-0">
                      <Shuffle size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[#255456]">Mã đề trộn ngẫu nhiên</p>
                      <p className="text-[11px] font-semibold text-[#367588] truncate">{shuffleDesc}</p>
                    </div>
                  </div>
                  <span className="font-mono font-black text-xs sm:text-sm bg-white text-[#007575] border border-[#48D1CC] px-2.5 py-1 rounded-xl shrink-0 whitespace-nowrap">
                    MĐ-{variantCode}
                  </span>
                </div>
              )}
            </div>

            {/* NỘI QUY PHÒNG THI (MỖI MỤC 1 HÀNG RÕ RÀNG, GÃY DÒNG TỰ NHIÊN) */}
            <div className="rounded-2xl bg-[#FAFDFD] border border-[#AFEEEE] p-4 space-y-2.5 text-xs sm:text-sm text-[#255456]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Chống gian lận:</strong> Rời khỏi tab phòng thi quá <strong>3 lần</strong> hệ thống sẽ tự động thu bài.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock size={16} className="text-[#008B8B] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Thu bài & Lưu nháp tự động:</strong> Đáp án được lưu ngay trên máy chống rớt mạng; hết giờ hệ thống tự nộp.
                </p>
              </div>
              {exam.end_time && (
                <div className="flex items-start gap-2.5 text-red-600 font-semibold">
                  <Calendar size={16} className="shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Hạn chót đóng đề:</strong>{' '}
                    <span className="whitespace-nowrap">{formatVietnamDateTime(exam.end_time)}</span>
                  </p>
                </div>
              )}
            </div>

            {/* NÚT HÀNH ĐỘNG */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleStartExamClick}
                className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] active:scale-[0.99] py-3.5 px-5 text-base sm:text-lg font-black text-white shadow-lg shadow-[#48D1CC]/30 transition-all"
              >
                BẮT ĐẦU LÀM BÀI NGAY
              </button>
              <button
                type="button"
                onClick={() => navigate('/exams')}
                className="w-full py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#367588] hover:text-[#008B8B] hover:bg-[#F4FAFA] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowLeft size={15} /> Quay lại danh sách đề thi
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isPdfMode =
    Boolean(exam?.pdf_url) &&
    !exam.pdf_url.toLowerCase().endsWith('.tex') &&
    Boolean(questions[0]?.question_id?.toString().startsWith('pdf-q-'));

  return (
    <div className="flex min-h-[100dvh] h-[100dvh] w-full flex-col bg-[#F4FAFA] relative overflow-hidden">
      {/* HEADER PHÒNG THI GỌN SẮC NÉT TRÊN CẢ iPHONE 375px & DESKTOP */}
      <header className="bg-white px-3 sm:px-6 py-2.5 shadow-sm border-b border-[#AFEEEE]/70 z-30 shrink-0 safe-area-top">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-lg font-black text-[#255456] truncate">
                {exam?.title}
              </h2>
              {variantCode && (
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono font-black bg-[#AFEEEE]/55 text-[#007575] px-2.5 py-0.5 rounded-full shrink-0">
                  <Shuffle size={11} /> MĐ-{variantCode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-[11px] font-bold text-[#5F9EA0] mt-0.5">
              <span className="truncate">{activeDisplayName}</span>
              <span className="text-[#008B8B] whitespace-nowrap">
                • Đã làm {answeredCount}/{questions.length}
              </span>
              {violations > 0 && (
                <span className="text-red-600 whitespace-nowrap">• Rời tab: {violations}/3</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {!isPdfMode && (
              <button
                type="button"
                onClick={() => setShowQuestionNav(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 border border-[#AFEEEE] text-[#007575] font-bold text-xs whitespace-nowrap transition-colors"
                title="Mở phiếu danh sách câu hỏi"
              >
                <LayoutGrid size={15} />
                <span className="hidden sm:inline">Câu hỏi</span>
                <span className="font-black">
                  {answeredCount}/{questions.length}
                </span>
              </button>
            )}

            <div
              className={`text-xs sm:text-base font-mono font-black tabular-nums px-2.5 sm:px-3 py-2 rounded-xl border flex items-center gap-1 whitespace-nowrap ${
                timeLeft <= 180
                  ? 'text-white bg-red-600 border-red-600 animate-pulse'
                  : 'text-red-600 bg-red-50 border-red-200'
              }`}
            >
              <Clock size={14} className="shrink-0" />
              <span>{formatTime(timeLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="rounded-xl bg-[#006D5B] hover:bg-[#255456] active:scale-95 px-3 sm:px-4 py-2 font-black text-xs sm:text-sm text-white shadow-md whitespace-nowrap transition-all"
            >
              NỘP BÀI
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        {isPdfMode ? (
          <>
            <div className="w-full md:w-[65%] h-full bg-gray-100 overflow-hidden relative border-r">
              <div className="h-full w-full custom-scrollbar">
                <Suspense
                  fallback={
                    <div className="h-full flex items-center justify-center text-[#008B8B] font-bold text-sm">
                      Đang tải trình xem đề PDF...
                    </div>
                  }
                >
                  <QuizPdfViewer fileUrl={exam.pdf_url} />
                </Suspense>
              </div>
            </div>
            <div
              className={`fixed bottom-0 left-0 w-full bg-white z-40 transition-all shadow-[0_-15px_50px_rgba(0,0,0,0.2)] rounded-t-3xl md:rounded-none md:static md:w-[35%] md:h-full safe-area-bottom ${
                isMobileSheetOpen ? 'h-[78dvh]' : 'h-16 md:h-full'
              }`}
            >
              <button
                type="button"
                className="md:hidden w-full flex flex-col items-center py-2.5"
                onClick={() => setIsMobileSheetOpen(!isMobileSheetOpen)}
              >
                <div className="w-14 h-1.5 bg-[#5F9EA0]/45 rounded-full mb-1.5" />
                <div className="text-xs font-black text-[#008B8B]">
                  {isMobileSheetOpen
                    ? 'Thu gọn phiếu đáp án'
                    : `Mở phiếu đáp án (${answeredCount}/${questions.length} câu)`}
                </div>
              </button>
              <div className="p-4 sm:p-6 overflow-y-auto h-[calc(100%-60px)] md:h-full custom-scrollbar">
                {questions.map((q, index) => (
                  <div
                    key={index}
                    className="flex flex-col gap-2.5 p-3.5 mb-3 rounded-2xl border border-[#AFEEEE]/70 bg-[#F4FAFA]/70"
                  >
                    <span className="font-black text-[#007575] text-xs uppercase">Câu {index + 1}</span>
                    <QuestionInput
                      q={q}
                      index={index}
                      answers={answers}
                      handleSelect={handleSelect}
                      isFullMode={false}
                    />
                  </div>
                ))}
              </div>
            </div>
            {isMobileSheetOpen && (
              <div
                className="fixed inset-0 bg-black/40 z-30 md:hidden"
                onClick={() => setIsMobileSheetOpen(false)}
              />
            )}
          </>
        ) : (
          <div className="flex-1 overflow-y-auto px-3 py-4 sm:p-6 md:p-10 custom-scrollbar bg-[#F4FAFA] safe-area-bottom">
            <div className="max-w-4xl mx-auto space-y-5 sm:space-y-7 pb-10">
              {questions.map((q, index) => {
                const done = isQuestionAnswered(q, answers[index + 1]);
                return (
                  <div
                    key={index}
                    id={`quiz-question-${index}`}
                    className="scroll-mt-4 bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-7 border border-[#AFEEEE]/80 hover:border-[#48D1CC] transition-all shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-[#F4FAFA]">
                      <span className="inline-flex items-center gap-1.5 font-black text-sm sm:text-base text-[#008B8B]">
                        Câu {index + 1}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                          done
                            ? 'bg-[#7FFFD4]/35 text-[#006D5B]'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {done ? 'Đã trả lời' : 'Chưa làm'}
                      </span>
                    </div>

                    <div className="mb-4 sm:mb-5">
                      <QuestionContentWithImage
                        content={q?.question_bank?.content}
                        imageUrl={q?.question_bank?.image_url}
                        imageAlt={`Hình câu ${index + 1}`}
                        contentClassName="text-base sm:text-lg leading-relaxed text-[#255456] font-medium"
                        imageWrapperClassName="my-3.5 flex justify-center"
                        imgClassName="max-h-[420px] max-w-full object-contain rounded-xl shadow-sm border border-[#AFEEEE]/60 bg-white p-1"
                      />
                    </div>
                    <div className="pt-3.5 border-t border-gray-100">
                      <QuestionInput
                        q={q}
                        index={index}
                        answers={answers}
                        handleSelect={handleSelect}
                        isFullMode={true}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="py-6 text-center">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="w-full sm:w-auto bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white px-10 py-4 rounded-2xl font-black text-base sm:text-lg shadow-xl shadow-[#48D1CC]/30 transition-all inline-flex items-center justify-center gap-2"
                >
                  <Send size={18} /> NỘP BÀI VÀ XEM KẾT QUẢ
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DRAWER PHIẾU CÂU HỎI NHANH (NHẢY TỚI BẤT KỲ CÂU NÀO TRÊN IPHONE / ANDROID / PC) */}
      {showQuestionNav && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowQuestionNav(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#AFEEEE] shadow-2xl overflow-hidden safe-area-bottom"
          >
            <div className="px-5 py-4 border-b border-[#AFEEEE]/60 flex items-center justify-between gap-2 bg-[#F4FAFA]">
              <div>
                <h3 className="font-black text-[#255456] text-base">Phiếu câu hỏi</h3>
                <p className="text-xs text-[#367588] font-semibold">
                  Đã làm {answeredCount}/{questions.length} câu • Bấm vào số để nhảy nhanh
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuestionNav(false)}
                className="p-2 rounded-xl bg-white border border-[#AFEEEE] text-[#367588]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 max-h-[55dvh] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5">
                {questions.map((q, idx) => {
                  const done = isQuestionAnswered(q, answers[idx + 1]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => scrollToQuestion(idx)}
                      className={`h-11 rounded-xl font-black text-sm border-2 transition-all ${
                        done
                          ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-xs'
                          : 'bg-white text-[#255456] border-[#AFEEEE] hover:border-[#008B8B]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#AFEEEE]/60 bg-[#FAFDFD] flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowQuestionNav(false)}
                className="flex-1 py-2.5 rounded-xl border border-[#AFEEEE] bg-white text-[#255456] font-bold text-sm"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQuestionNav(false);
                  setShowSubmitModal(true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#006D5B] text-white font-black text-sm"
              >
                Nộp bài ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN NỘP BÀI CHUẨN iOS / ANDROID (THAY CHO window.confirm XẤU) */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowSubmitModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl border border-[#AFEEEE] shadow-2xl p-6 text-center space-y-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#AFEEEE]/50 text-[#008B8B] flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-black text-[#255456]">Xác nhận nộp bài thi?</h3>
              <p className="text-xs font-semibold text-[#5F9EA0]">
                Thí sinh: <strong className="text-[#255456]">{activeDisplayName}</strong>
                {activeDisplayClass ? ` • Lớp ${activeDisplayClass}` : ''}
                {activeDisplaySchool ? ` • ${activeDisplaySchool}` : ''}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-3.5">
              <div>
                <p className="text-[11px] font-bold text-[#5F9EA0]">Đã trả lời</p>
                <p className="text-xl font-black text-[#006D5B]">
                  {answeredCount}/{questions.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#5F9EA0]">Chưa trả lời</p>
                <p
                  className={`text-xl font-black ${
                    unansweredCount > 0 ? 'text-amber-600' : 'text-[#006D5B]'
                  }`}
                >
                  {unansweredCount}
                </p>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                Bạn vẫn còn <strong>{unansweredCount} câu</strong> chưa làm. Bạn chắc chắn muốn nộp ngay chứ?
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="py-3 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] text-[#255456] font-bold text-sm"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                onClick={() => submitExamInternal(false)}
                className="py-3 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-black text-sm shadow-md"
              >
                Xác nhận nộp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
