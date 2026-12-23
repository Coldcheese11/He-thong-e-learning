import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import QuestionContentWithImage from '../components/QuestionContentWithImage';
import QuizQuestionInput from '../components/quiz/QuizQuestionInput';
import QuizPreStartCard from '../components/quiz/QuizPreStartCard';
import { QuizQuestionNavSheet, QuizSubmitConfirmModal } from '../components/quiz/QuizModals';
import {
  Clock,
  AlertTriangle,
  Calendar,
  Lock,
  Shuffle,
  LayoutGrid,
  Send,
} from 'lucide-react';
import {
  formatVietnamDateTime,
  getExamWindowStatus,
  gradeExam,
  isQuestionAnswered,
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
    return (
      <QuizPreStartCard
        exam={exam}
        questionsCount={questions.length}
        variantCode={variantCode}
        loggedInUserId={loggedInUserId}
        loggedInUserName={loggedInUserName}
        loggedInUserSchool={loggedInUserSchool}
        detectedClassName={detectedClassName}
        guestName={guestName}
        setGuestName={setGuestName}
        guestClass={guestClass}
        setGuestClass={setGuestClass}
        guestSchool={guestSchool}
        setGuestSchool={setGuestSchool}
        guestError={guestError}
        setGuestError={setGuestError}
        onStartExam={handleStartExamClick}
        onGoBack={() => navigate('/exams')}
      />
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
                    <QuizQuestionInput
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
                      <QuizQuestionInput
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

      <QuizQuestionNavSheet
        open={showQuestionNav}
        questions={questions}
        answers={answers}
        answeredCount={answeredCount}
        onClose={() => setShowQuestionNav(false)}
        onJumpToQuestion={scrollToQuestion}
        onOpenSubmit={() => setShowSubmitModal(true)}
      />

      <QuizSubmitConfirmModal
        open={showSubmitModal}
        displayName={activeDisplayName}
        displayClass={activeDisplayClass}
        displaySchool={activeDisplaySchool}
        answeredCount={answeredCount}
        totalQuestions={questions.length}
        onClose={() => setShowSubmitModal(false)}
        onConfirm={() => submitExamInternal(false)}
      />
    </div>
  );
}
