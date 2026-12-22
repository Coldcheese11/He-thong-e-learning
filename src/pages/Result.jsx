import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle,
  XCircle,
  ArrowLeft,
  Award,
  HelpCircle,
  AlertTriangle,
  FileText,
  ExternalLink,
  BookOpen,
  Clock,
  Filter,
  Sparkles,
  MinusCircle,
  Lock,
  Users,
  RefreshCw,
  ShieldCheck,
  User,
  GraduationCap,
  Timer,
  School,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import SafeLatex from './SafeLatex';
import QuestionContentWithImage from '../components/QuestionContentWithImage';
import {
  normalizeExamQuestions,
  gradeExam,
  formatVietnamDateTime,
} from '../utils/examGrading';
import {
  ANSWER_VIEW_MODES,
  evaluateAnswerVisibility,
} from '../utils/answerPolicy';
import { reconstructShuffledQuestions } from '../utils/examShuffle';
import { formatDurationVN } from '../utils/liveExamMonitor';

function getGuestFallbackInfo() {
  try {
    return JSON.parse(sessionStorage.getItem('current_guest') || 'null');
  } catch {
    return null;
  }
}

function getScoreBadgeInfo(scoreNum) {
  const s = Number(scoreNum || 0);
  if (s >= 9) return { label: 'Xuất sắc', cls: 'bg-[#7FFFD4]/30 text-[#006D5B] border-[#20B2AA]' };
  if (s >= 8) return { label: 'Giỏi', cls: 'bg-[#AFEEEE]/50 text-[#007575] border-[#48D1CC]' };
  if (s >= 6.5) return { label: 'Khá', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
  if (s >= 5) return { label: 'Đạt yêu cầu', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { label: 'Cần cố gắng thêm', cls: 'bg-red-50 text-red-700 border-red-200' };
}

export default function Result() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const attemptIdParam = searchParams.get('attemptId');
  const stateData = location.state || {};

  const [loading, setLoading] = useState(!stateData?.questions?.length);
  const [errorMsg, setErrorMsg] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'wrong' | 'correct'
  const [policyCheckTick, setPolicyCheckTick] = useState(0);
  const [visibilityState, setVisibilityState] = useState({
    checking: true,
    allowed: false,
    isStaffOverride: false,
    policy: { mode: ANSWER_VIEW_MODES.IMMEDIATE, minScore: 5 },
    reason: '',
    classProgress: null,
  });

  const [resultBundle, setResultBundle] = useState(() => {
    if (stateData?.questions && Array.isArray(stateData.questions) && stateData.questions.length > 0) {
      const guestFallback = getGuestFallbackInfo();
      return {
        exam: stateData.exam || (stateData.examId ? { id: stateData.examId } : null),
        examVariantCode: stateData.examVariantCode || '',
        attemptStudentId: stateData.studentId || localStorage.getItem('user_id') || null,
        studentName:
          stateData.studentName ||
          localStorage.getItem('user_name') ||
          guestFallback?.name ||
          'Thí sinh tự do',
        className: stateData.className || guestFallback?.class || '',
        schoolName:
          stateData.schoolName ||
          localStorage.getItem('user_school') ||
          guestFallback?.school ||
          '',
        durationSeconds: stateData.durationSeconds ?? null,
        questions: stateData.questions,
        studentAnswers: stateData.studentAnswers || {},
        examTitle: stateData.examTitle || 'Kết quả bài thi',
        subjectName: stateData.subjectName || '',
        submittedAt: stateData.submittedAt || new Date().toISOString(),
        pdfUrl: stateData.pdfUrl || '',
        savedScore: stateData.score,
      };
    }
    return null;
  });

  useEffect(() => {
    // Nếu vừa chuyển từ Quiz sang có sẵn state đầy đủ thì không cần tải lại trừ khi user refresh
    if (stateData?.questions?.length > 0) {
      setLoading(false);
      return;
    }

    const loadAttemptFromSupabase = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        let attempt = null;

        if (attemptIdParam) {
          const { data, error } = await supabase
            .from('student_attempts')
            .select('*, exams(*, subjects(name))')
            .eq('id', attemptIdParam)
            .maybeSingle();
          if (error) throw error;
          attempt = data;
        } else {
          // Nếu mở thẳng /result không truyền attemptId -> tự lấy bài nộp gần nhất của học sinh hiện tại
          const userId = localStorage.getItem('user_id');
          if (userId) {
            const { data, error } = await supabase
              .from('student_attempts')
              .select('*, exams(*, subjects(name))')
              .eq('student_id', userId)
              .order('end_time', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (error) throw error;
            attempt = data;
          }
        }

        if (!attempt || !attempt.exams) {
          setResultBundle(null);
          setLoading(false);
          return;
        }

        const exam = attempt.exams;
        const { data: qData } = await supabase
          .from('exam_questions')
          .select('question_id, question_bank(*)')
          .eq('exam_id', exam.id)
          .order('question_order', { ascending: true });

        let normalized = normalizeExamQuestions(exam, qData || []);

        const rawJson = attempt.answers_json || {};
        const savedAnswers =
          rawJson && typeof rawJson === 'object' && rawJson.studentAnswers
            ? rawJson.studentAnswers
            : rawJson && typeof rawJson === 'object'
            ? rawJson
            : {};
        const savedIds = Array.isArray(rawJson?.questionIds) ? rawJson.questionIds : null;
        const savedOptionOrders = Array.isArray(rawJson?.optionOrders) ? rawJson.optionOrders : null;

        // Tái tạo chính xác thứ tự câu hỏi & hoán vị đáp án (ABCD + Đúng/Sai) như lúc học sinh làm bài
        normalized = reconstructShuffledQuestions(normalized, savedIds, savedOptionOrders);

        // Lấy họ tên & trường đầy đủ của thí sinh (từ answers_json -> bảng users -> localStorage / guest)
        let resolvedName = rawJson?.studentName || '';
        let resolvedSchool = rawJson?.schoolName || '';
        if ((!resolvedName || !resolvedSchool) && attempt.student_id && !String(attempt.student_id).startsWith('guest_')) {
          const { data: userRow } = await supabase
            .from('users')
            .select('*')
            .eq('id', attempt.student_id)
            .maybeSingle();
          if (!resolvedName && userRow?.full_name) resolvedName = userRow.full_name;
          if (!resolvedSchool && userRow?.school_name) resolvedSchool = userRow.school_name;
        }
        if (!resolvedName) {
          const guestFallback = getGuestFallbackInfo();
          resolvedName = localStorage.getItem('user_name') || guestFallback?.name || 'Thí sinh tự do';
        }
        if (!resolvedSchool) {
          const guestFallback = getGuestFallbackInfo();
          resolvedSchool = localStorage.getItem('user_school') || guestFallback?.school || '';
        }

        setResultBundle({
          exam,
          examVariantCode: rawJson?.examVariantCode || '',
          attemptStudentId: attempt.student_id || localStorage.getItem('user_id') || null,
          studentName: resolvedName,
          className: rawJson?.className || '',
          schoolName: resolvedSchool,
          durationSeconds: rawJson?.durationSeconds ?? null,
          questions: normalized,
          studentAnswers: savedAnswers,
          examTitle: exam.title || 'Kết quả bài thi',
          subjectName: exam.subjects?.name || rawJson?.subjectName || '',
          submittedAt: attempt.end_time || attempt.created_at || '',
          pdfUrl: exam.pdf_url && !exam.pdf_url.toLowerCase().endsWith('.tex') ? exam.pdf_url : '',
          savedScore: attempt.total_score,
        });
      } catch (err) {
        console.error('Lỗi tải chi tiết kết quả thi:', err);
        setErrorMsg(err.message || 'Không thể tải chi tiết bài làm.');
      } finally {
        setLoading(false);
      }
    };

    loadAttemptFromSupabase();
  }, [attemptIdParam, stateData?.questions?.length]);

  const graded = useMemo(() => {
    if (!resultBundle?.questions?.length) return null;
    return gradeExam(resultBundle.questions, resultBundle.studentAnswers || {});
  }, [resultBundle]);

  // Kiểm tra quyền xem đáp án theo 3 chế độ giáo viên đã cài đặt
  useEffect(() => {
    if (!resultBundle || !graded) return undefined;
    let cancelled = false;

    (async () => {
      const effectiveScore =
        typeof resultBundle.savedScore === 'number' && !Number.isNaN(resultBundle.savedScore)
          ? resultBundle.savedScore
          : graded.score;

      let examRecord = resultBundle.exam;
      // Nếu state chỉ có examId mà thiếu cột policy -> tải nhanh exam từ Supabase
      if (examRecord?.id && examRecord.answer_view_mode === undefined && examRecord.answer_key === undefined) {
        const { data } = await supabase.from('exams').select('*').eq('id', examRecord.id).maybeSingle();
        if (data) examRecord = data;
      }

      const res = await evaluateAnswerVisibility({
        exam: examRecord,
        score: effectiveScore,
        studentId: resultBundle.attemptStudentId || localStorage.getItem('user_id') || null,
        userRole: localStorage.getItem('user_role') || 'student',
      });

      if (!cancelled) {
        setVisibilityState({ checking: false, ...res });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resultBundle, graded, policyCheckTick]);

  const filteredItems = useMemo(() => {
    if (!resultBundle?.questions || !graded) return [];
    return resultBundle.questions
      .map((q, index) => ({
        q,
        index,
        detail: graded.details[index],
      }))
      .filter(({ detail }) => {
        if (filterMode === 'wrong') return !detail.isCorrect;
        if (filterMode === 'correct') return detail.isCorrect;
        return true;
      });
  }, [resultBundle, graded, filterMode]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4FAFA] flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-full border-4 border-[#AFEEEE] border-t-[#008B8B] animate-spin mb-4" />
        <p className="text-[#008B8B] font-bold">Đang tải chi tiết bài làm và đáp án...</p>
      </div>
    );
  }

  if (!resultBundle || !resultBundle.questions || resultBundle.questions.length === 0 || !graded) {
    return (
      <div className="min-h-screen bg-[#F4FAFA] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm p-8 max-w-md w-full space-y-4">
          <AlertTriangle className="mx-auto text-amber-500" size={60} />
          <h2 className="text-2xl font-black text-[#255456]">Chưa có chi tiết bài thi</h2>
          <p className="text-gray-500 text-sm leading-relaxed">
            {errorMsg ||
              'Hãy chọn một bài làm trong mục Lịch sử làm bài hoặc hoàn thành một đề thi mới để xem điểm số, lỗi sai và lời giải chi tiết.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={() => navigate('/exams')}
              className="flex-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-3 rounded-xl font-bold shadow-md transition-colors"
            >
              Về Kho Đề & Lịch Sử
            </button>
            <button
              onClick={() => navigate('/')}
              className="flex-1 bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#255456] border border-[#AFEEEE] px-5 py-3 rounded-xl font-bold transition-colors"
            >
              Trang Chủ
            </button>
          </div>
        </div>
      </div>
    );
  }

  const displayScore =
    typeof resultBundle.savedScore === 'number' && !Number.isNaN(resultBundle.savedScore)
      ? resultBundle.savedScore
      : graded.score;

  const wrongAndBlankCount = graded.wrongCount + graded.unansweredCount;
  const studentDisplayName = resultBundle.studentName || localStorage.getItem('user_name') || 'Thí sinh tự do';
  const scoreBadge = getScoreBadgeInfo(displayScore);

  return (
    <div className="min-h-[100dvh] bg-[#F4FAFA] pb-16 safe-area-bottom">
      {/* THANH ĐIỀU HƯỚNG CHUẨN MOBILE iOS / ANDROID & DESKTOP */}
      <div className="bg-white/95 backdrop-blur-md shadow-sm border-b border-[#AFEEEE]/70 px-3 sm:px-6 py-2.5 sm:py-3.5 sticky top-0 z-20 safe-area-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/exams')}
            className="inline-flex items-center gap-1.5 text-[#007575] hover:text-[#008B8B] bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 border border-[#AFEEEE] px-3 py-2 rounded-xl font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Luyện Đề & Lịch Sử</span>
            <span className="sm:hidden">Luyện đề</span>
          </button>

          <div className="text-center flex-1 min-w-0 px-1">
            <h2 className="text-sm sm:text-base md:text-lg font-black text-[#255456] truncate">
              {resultBundle.examTitle}
            </h2>
            {resultBundle.subjectName && (
              <p className="text-[11px] font-bold text-[#008B8B] truncate">
                Môn {resultBundle.subjectName}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {resultBundle.pdfUrl && (
              <a
                href={resultBundle.pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm whitespace-nowrap transition-colors"
              >
                <FileText size={14} />
                <span className="hidden sm:inline">Xem Đề PDF</span>
                <span className="sm:hidden">PDF</span>
                <ExternalLink size={11} />
              </a>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-bold text-[#367588] hover:text-[#008B8B] px-2.5 py-2 rounded-xl border border-[#AFEEEE]/70 bg-[#F4FAFA] sm:bg-transparent sm:border-transparent sm:hover:border-[#AFEEEE] whitespace-nowrap transition-colors"
            >
              Trang chủ
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto mt-5 sm:mt-8 px-3.5 sm:px-4 space-y-6 sm:space-y-8">
        {/* PHIẾU KẾT QUẢ BÀI LÀM: HỌ TÊN THÍ SINH Ở TRÊN -> ĐIỂM SỐ NỔI BẬT Ở DƯỚI */}
        <div className="bg-white rounded-3xl shadow-md border border-[#AFEEEE]/90 overflow-hidden">
          <div className="h-2 w-full bg-gradient-to-r from-[#008B8B] via-[#20B2AA] to-[#40E0D0]" />

          <div className="p-5 sm:p-8 space-y-5">
            {/* 1. PHẦN HỌ TÊN & THÔNG TIN THÍ SINH */}
            <div className="flex flex-col items-center text-center space-y-2.5 pb-5 border-b border-[#AFEEEE]/70">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white flex items-center justify-center font-black text-2xl sm:text-3xl shadow-md">
                {studentDisplayName.charAt(0).toUpperCase()}
              </div>

              <div className="space-y-1 max-w-full">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#5F9EA0] inline-flex items-center gap-1">
                  <User size={12} /> Họ và tên thí sinh
                </p>
                <h1 className="text-xl sm:text-3xl font-black text-[#255456] break-words leading-tight">
                  {studentDisplayName}
                </h1>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs font-bold">
                {resultBundle.className && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F8F8] text-[#007575] border border-[#48D1CC]/60 whitespace-nowrap">
                    <GraduationCap size={13} /> Lớp {resultBundle.className}
                  </span>
                )}
                {resultBundle.schoolName && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F8F8] text-[#255456] border border-[#48D1CC]/60 whitespace-nowrap">
                    <School size={13} className="text-[#008B8B]" /> {resultBundle.schoolName}
                  </span>
                )}
                {resultBundle.subjectName && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4FAFA] text-[#255456] border border-[#AFEEEE] whitespace-nowrap">
                    <BookOpen size={13} className="text-[#008B8B]" /> {resultBundle.subjectName}
                  </span>
                )}
                {resultBundle.examVariantCode && (
                  <span className="font-mono px-2.5 py-1 rounded-full bg-[#AFEEEE]/50 text-[#007575] whitespace-nowrap">
                    MĐ-{resultBundle.examVariantCode}
                  </span>
                )}
                {resultBundle.durationSeconds !== null && resultBundle.durationSeconds !== undefined && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] whitespace-nowrap">
                    <Timer size={13} /> {formatDurationVN(resultBundle.durationSeconds)}
                  </span>
                )}
                {resultBundle.submittedAt && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4FAFA] text-[#5F9EA0] border border-[#AFEEEE]/70 whitespace-nowrap">
                    <Clock size={13} /> {formatVietnamDateTime(resultBundle.submittedAt)}
                  </span>
                )}
              </div>
            </div>

            {/* 2. PHẦN ĐIỂM SỐ HIỂN THỊ NỔI BẬT NGAY BÊN DƯỚI HỌ TÊN */}
            <div className="bg-gradient-to-br from-[#255456] via-[#007575] to-[#008B8B] text-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 text-center shadow-lg space-y-2 relative overflow-hidden">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#AFEEEE]">
                <Award size={14} className="text-[#7FFFD4]" /> Điểm số bài làm
              </div>
              <div className="flex items-baseline justify-center gap-1.5">
                <span className="text-5xl sm:text-6xl font-black tracking-tight tabular-nums">
                  {displayScore}
                </span>
                <span className="text-lg sm:text-xl font-black text-[#7FFFD4]">/ 10</span>
              </div>
              <div className="pt-1">
                <span
                  className={`inline-block px-3.5 py-1 rounded-full text-xs font-black border bg-white/95 ${scoreBadge.cls}`}
                >
                  Xếp loại: {scoreBadge.label}
                </span>
              </div>
            </div>

            {/* 3. THỐNG KÊ ĐÚNG / SAI / BỎ TRỐNG (3 CỘT CÂN ĐỐI, KHÔNG GÃY DÒNG TRÊN iPHONE) */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 text-center">
              <div className="bg-[#7FFFD4]/25 p-3 sm:p-4 rounded-2xl border border-[#20B2AA]/40">
                <span className="block text-[11px] sm:text-xs text-[#006D5B] font-black uppercase whitespace-nowrap">
                  Câu đúng
                </span>
                <span className="block text-2xl sm:text-3xl font-black text-[#006D5B] mt-1 tabular-nums">
                  {graded.correctCount}
                  <span className="text-xs sm:text-base text-[#20B2AA]">/{graded.total}</span>
                </span>
              </div>

              <div className="bg-red-50 p-3 sm:p-4 rounded-2xl border border-red-200">
                <span className="block text-[11px] sm:text-xs text-red-700 font-black uppercase whitespace-nowrap">
                  Câu sai
                </span>
                <span className="block text-2xl sm:text-3xl font-black text-red-600 mt-1 tabular-nums">
                  {graded.wrongCount}
                </span>
              </div>

              <div className="bg-amber-50 p-3 sm:p-4 rounded-2xl border border-amber-200">
                <span className="block text-[11px] sm:text-xs text-amber-800 font-black uppercase whitespace-nowrap">
                  Chưa làm
                </span>
                <span className="block text-2xl sm:text-3xl font-black text-amber-600 mt-1 tabular-nums">
                  {graded.unansweredCount}
                </span>
              </div>
            </div>

            {!localStorage.getItem('user_id') && (
              <p className="text-center text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 font-semibold leading-relaxed">
                💡 Bạn đang thi ở chế độ Khách. Hãy{' '}
                <button
                  type="button"
                  onClick={() => navigate('/auth')}
                  className="underline text-[#008B8B] font-black"
                >
                  đăng nhập / đăng ký tài khoản Học Sinh
                </button>{' '}
                để lưu lịch sử điểm số theo từng môn lâu dài!
              </p>
            )}
          </div>
        </div>

        {/* KIỂM TRA QUYỀN XEM ĐÁP ÁN: HIỂN THỊ KHÓA HOẶC MỞ CHỮA BÀI CHI TIẾT */}
        {visibilityState.checking ? (
          <div className="bg-white rounded-3xl border border-[#AFEEEE] p-10 text-center space-y-3 shadow-sm">
            <div className="w-8 h-8 mx-auto rounded-full border-4 border-[#AFEEEE] border-t-[#008B8B] animate-spin" />
            <p className="text-sm font-bold text-[#007575]">
              Đang kiểm tra điều kiện mở khóa đáp án từ giáo viên...
            </p>
          </div>
        ) : !visibilityState.allowed ? (
          <div className="bg-white rounded-3xl border-2 border-[#48D1CC] p-7 md:p-10 text-center shadow-md space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#AFEEEE]/50 text-[#008B8B] flex items-center justify-center shadow-inner">
              <Lock size={34} />
            </div>

            <div className="space-y-2 max-w-xl mx-auto">
              <span className="inline-flex items-center gap-1.5 bg-[#E8F8F8] text-[#007575] border border-[#48D1CC]/60 px-3 py-1 rounded-full text-xs font-black uppercase">
                {visibilityState.policy.mode === ANSWER_VIEW_MODES.AFTER_CLASS_DONE
                  ? 'Chế độ: Xem sau khi cả lớp làm xong'
                  : `Chế độ: Yêu cầu đạt tối thiểu ${visibilityState.policy.minScore}/10 điểm`}
              </span>
              <h2 className="text-xl md:text-2xl font-black text-[#255456]">
                Đáp Án & Lời Giải Chi Tiết Đang Được Khóa
              </h2>
              <p className="text-sm text-gray-600 leading-relaxed">{visibilityState.reason}</p>
            </div>

            {/* Thanh tiến độ cả lớp làm xong */}
            {visibilityState.policy.mode === ANSWER_VIEW_MODES.AFTER_CLASS_DONE &&
              visibilityState.classProgress && (
                <div className="max-w-md mx-auto bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-4 space-y-2.5 text-left">
                  <div className="flex items-center justify-between text-xs font-bold text-[#255456]">
                    <span className="inline-flex items-center gap-1.5 text-[#007575]">
                      <Users size={15} /> Lớp {visibilityState.classProgress.className}
                    </span>
                    <span className="text-[#008B8B] font-black">
                      {visibilityState.classProgress.completedCount} /{' '}
                      {visibilityState.classProgress.totalCount} học sinh đã nộp
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#AFEEEE]/50 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#008B8B] to-[#20B2AA] transition-all"
                      style={{
                        width: `${
                          visibilityState.classProgress.totalCount > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (visibilityState.classProgress.completedCount /
                                    visibilityState.classProgress.totalCount) *
                                    100
                                )
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[#5F9EA0]">
                    Còn <strong>{visibilityState.classProgress.remainingCount}</strong> bạn chưa hoàn thành. Khi đủ 100% lớp làm xong, bấm nút bên dưới để mở khóa đáp án ngay!
                  </p>
                </div>
              )}

            {/* Khung điểm đạt tối thiểu */}
            {visibilityState.policy.mode === ANSWER_VIEW_MODES.MIN_SCORE && (
              <div className="max-w-md mx-auto grid grid-cols-2 gap-3">
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-amber-700">Điểm của bạn</div>
                  <div className="text-2xl font-black text-amber-700 mt-1">{displayScore} / 10</div>
                </div>
                <div className="bg-[#E8F8F8] border border-[#48D1CC] rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-[#007575]">Mức cần đạt</div>
                  <div className="text-2xl font-black text-[#006D5B] mt-1">
                    ≥ {visibilityState.policy.minScore} / 10
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {visibilityState.policy.mode === ANSWER_VIEW_MODES.AFTER_CLASS_DONE && (
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityState((prev) => ({ ...prev, checking: true }));
                    setPolicyCheckTick((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-colors"
                >
                  <RefreshCw size={15} /> Kiểm tra lại tiến độ lớp
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/exams')}
                className="inline-flex items-center gap-2 bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 text-[#255456] border border-[#AFEEEE] px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
              >
                <ArrowLeft size={15} /> Quay lại Kho Đề & Lịch Sử
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Banner thông báo khi mở khóa hoặc khi Giáo viên xem */}
            {visibilityState.isStaffOverride ? (
              <div className="bg-[#E8F8F8] border border-[#20B2AA] text-[#006D5B] px-5 py-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-start gap-2.5 shadow-xs">
                <ShieldCheck size={18} className="shrink-0 mt-0.5 text-[#008B8B]" />
                <span>
                  <strong>Chế độ xem của Giáo viên / Quản trị:</strong> Bạn được xem đầy đủ đáp án. Với học sinh, bài thi này hiện đang khóa đáp án ({visibilityState.reason})
                </span>
              </div>
            ) : visibilityState.reason ? (
              <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] px-5 py-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-start gap-2.5 shadow-xs">
                <CheckCircle size={18} className="shrink-0 mt-0.5" />
                <span>{visibilityState.reason}</span>
              </div>
            ) : null}

            {/* THANH LỌC CÂU HỎI (CHUẨN 3 Ô GỌN GÀNG TRÊN iPHONE / ANDROID) */}
        <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2 font-black text-[#255456] text-sm sm:text-base">
            <Filter size={17} className="text-[#008B8B]" /> Lọc chi tiết bài làm
          </div>
          <div className="grid grid-cols-3 sm:flex gap-2">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                  : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/40'
              }`}
            >
              Tất cả ({graded.total})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('wrong')}
              className={`px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                filterMode === 'wrong'
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
              }`}
            >
              Lỗi sai ({wrongAndBlankCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('correct')}
              className={`px-2.5 sm:px-4 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                filterMode === 'correct'
                  ? 'bg-[#006D5B] text-white border-[#006D5B] shadow-sm'
                  : 'bg-[#7FFFD4]/25 text-[#006D5B] border-[#20B2AA]/40 hover:bg-[#7FFFD4]/45'
              }`}
            >
              Đúng ({graded.correctCount})
            </button>
          </div>
        </div>

        {/* DANH SÁCH CHỮA BÀI CHI TIẾT */}
        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#AFEEEE] p-12 text-center space-y-2">
            <Sparkles className="mx-auto text-[#20B2AA]" size={40} />
            <p className="font-bold text-[#255456]">
              {filterMode === 'wrong'
                ? 'Tuyệt vời! Bạn không mắc lỗi sai nào trong bài thi này.'
                : 'Không có câu hỏi nào thuộc bộ lọc này.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredItems.map(({ q, index, detail }) => {
              const bank = q?.question_bank || {};
              const qType = detail.qType;
              const isPdfOnly =
                q?.question_id?.toString().startsWith('pdf-q-') &&
                !bank.opt_a &&
                !bank.opt_b &&
                !bank.opt_c &&
                !bank.opt_d;

              const headerStyle = detail.isCorrect
                ? 'bg-[#7FFFD4]/20 border-[#20B2AA]/35'
                : detail.isPartial
                ? 'bg-amber-50/70 border-amber-200'
                : !detail.isAnswered
                ? 'bg-slate-50 border-slate-200'
                : 'bg-red-50/65 border-red-200';

              const statusBadge = detail.isCorrect ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#006D5B] text-white text-[11px] font-black">
                  <CheckCircle size={13} /> ĐÚNG
                </span>
              ) : detail.isPartial ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-black">
                  ĐÚNG {detail.matchedSub}/4 Ý ({Math.round(detail.ratio * 100)}%)
                </span>
              ) : !detail.isAnswered ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-500 text-white text-[11px] font-black">
                  <MinusCircle size={13} /> CHƯA LÀM
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-black">
                  <XCircle size={13} /> SAI
                </span>
              );

              return (
                <div
                  key={q?.question_id || index}
                  className="bg-white rounded-3xl shadow-sm border border-[#AFEEEE]/80 overflow-hidden transition-all hover:shadow-md"
                >
                  {/* HEADER CÂU HỎI (TÁCH HÀNG TIÊU ĐỀ & BADGE ĐỂ KHÔNG ÉP CHỮ TRÊN iPHONE) */}
                  <div className={`px-4 sm:px-6 py-3.5 sm:py-4 border-b space-y-2.5 ${headerStyle}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {detail.isCorrect ? (
                          <CheckCircle className="text-[#006D5B] shrink-0" size={20} />
                        ) : !detail.isAnswered ? (
                          <MinusCircle className="text-slate-400 shrink-0" size={20} />
                        ) : (
                          <XCircle className="text-red-500 shrink-0" size={20} />
                        )}
                        <span className="font-black text-[#008B8B] text-sm sm:text-base">
                          Câu {index + 1}
                        </span>
                      </div>
                      <div className="shrink-0">{statusBadge}</div>
                    </div>
                    <div className="min-w-0">
                      <QuestionContentWithImage
                        content={bank.content || 'Nội dung câu hỏi nằm trong đề PDF gốc.'}
                        imageUrl={bank.image_url}
                        imageAlt={`Hình minh họa câu ${index + 1}`}
                        contentClassName="text-[#255456] text-sm sm:text-base md:text-lg leading-relaxed"
                        imageWrapperClassName="my-3 flex justify-center sm:justify-start"
                        imgClassName="max-h-72 max-w-full rounded-xl border border-[#AFEEEE] bg-white p-1.5 object-contain shadow-xs"
                      />
                    </div>
                  </div>

                  {/* PHẦN ĐÁP ÁN THEO TỪNG DẠNG CÂU */}
                  <div className="p-5 md:p-6 space-y-3">
                    {/* DẠNG 1: TRẮC NGHIỆM A/B/C/D */}
                    {qType === 'multiple_choice' && (
                      <>
                        {isPdfOnly ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div
                              className={`p-4 rounded-2xl border-2 flex items-center justify-between ${
                                detail.isCorrect
                                  ? 'bg-[#7FFFD4]/20 border-[#20B2AA] text-[#006D5B]'
                                  : 'bg-red-50 border-red-200 text-red-700'
                              }`}
                            >
                              <span className="text-xs font-bold uppercase">Bạn chọn</span>
                              <span className="text-xl font-black">
                                {detail.studentAns || 'Bỏ trống'}
                              </span>
                            </div>
                            <div className="p-4 rounded-2xl border-2 bg-[#7FFFD4]/25 border-[#008B8B] text-[#006D5B] flex items-center justify-between">
                              <span className="text-xs font-bold uppercase">Đáp án đúng</span>
                              <span className="text-xl font-black">{detail.correctOpt || '—'}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5">
                            {['A', 'B', 'C', 'D'].map((opt) => {
                              const isCorrectOpt = opt === detail.correctOpt;
                              const isStudentChoice = opt === detail.studentAns;

                              let boxStyle = 'bg-white border-gray-100 text-gray-600';
                              if (isCorrectOpt) {
                                boxStyle =
                                  'bg-[#7FFFD4]/25 border-[#20B2AA] text-[#006D5B] font-semibold shadow-sm';
                              } else if (isStudentChoice && !isCorrectOpt) {
                                boxStyle =
                                  'bg-red-50 border-red-300 text-red-800 font-semibold';
                              }

                              return (
                                <div
                                  key={opt}
                                  className={`p-3.5 rounded-xl border-2 flex items-center gap-3.5 transition-all ${boxStyle}`}
                                >
                                  <div
                                    className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-sm shrink-0 ${
                                      isCorrectOpt
                                        ? 'bg-[#006D5B] text-white'
                                        : isStudentChoice
                                        ? 'bg-red-600 text-white'
                                        : 'bg-gray-100 text-gray-500 border border-gray-200'
                                    }`}
                                  >
                                    {opt}
                                  </div>
                                  <div className="flex-1 overflow-x-auto custom-scrollbar text-sm md:text-base">
                                    <SafeLatex>
                                      {bank[`opt_${opt.toLowerCase()}`] || `Đáp án ${opt}`}
                                    </SafeLatex>
                                  </div>
                                  {isCorrectOpt && (
                                    <span className="text-[10px] font-black uppercase px-2 py-1 rounded-md bg-[#006D5B] text-white shrink-0">
                                      Đáp án đúng
                                    </span>
                                  )}
                                  {isStudentChoice && !isCorrectOpt && (
                                    <span className="text-[10px] font-black uppercase px-2 py-1 rounded-md bg-red-600 text-white shrink-0">
                                      Bạn chọn sai
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}

                    {/* DẠNG 2: ĐÚNG / SAI 4 Ý (a, b, c, d) */}
                    {qType === 'true_false' && (
                      <div className="grid grid-cols-1 gap-2.5">
                        {(detail.subResults || []).map((sub, sIdx) => {
                          const optText = bank[`opt_${sub.label}`];
                          const formatTF = (val) =>
                            val === 'T' ? 'ĐÚNG' : val === 'F' ? 'SAI' : 'Chưa chọn';
                          return (
                            <div
                              key={sub.label}
                              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                sub.isSubCorrect
                                  ? 'bg-[#7FFFD4]/20 border-[#20B2AA]/50'
                                  : 'bg-red-50/70 border-red-200'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 flex-1">
                                <span className="font-black text-[#008B8B] uppercase shrink-0">
                                  {sub.label})
                                </span>
                                <div className="text-sm text-[#255456]">
                                  {optText ? (
                                    <SafeLatex>{optText}</SafeLatex>
                                  ) : (
                                    <span>Ý {sub.label} (Câu {index + 1}.{sIdx + 1})</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 text-xs font-bold shrink-0">
                                <span
                                  className={`px-2.5 py-1 rounded-lg ${
                                    sub.isSubCorrect
                                      ? 'bg-[#006D5B] text-white'
                                      : 'bg-red-100 text-red-700 border border-red-200'
                                  }`}
                                >
                                  Bạn chọn: {formatTF(sub.studentVal)}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-[#AFEEEE]/70 text-[#255456] border border-[#48D1CC]">
                                  Đáp án: {formatTF(sub.correctVal)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* DẠNG 3: TRẢ LỜI NGẮN / ĐIỀN KHUYẾT */}
                    {qType === 'fill_blank' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div
                          className={`p-4 rounded-2xl border-2 ${
                            detail.isCorrect
                              ? 'bg-[#7FFFD4]/20 border-[#20B2AA] text-[#006D5B]'
                              : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                        >
                          <div className="text-[11px] font-bold uppercase mb-1">
                            Câu trả lời của bạn
                          </div>
                          <div className="text-lg font-black font-mono">
                            {detail.studentAns || '(Chưa nhập đáp án)'}
                          </div>
                        </div>
                        <div className="p-4 rounded-2xl border-2 bg-[#7FFFD4]/25 border-[#008B8B] text-[#006D5B]">
                          <div className="text-[11px] font-bold uppercase mb-1">
                            Đáp án chính xác
                          </div>
                          <div className="text-lg font-black font-mono">
                            {detail.correctOpt || '—'}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* LỜI GIẢI CHI TIẾT */}
                    {bank.explanation && String(bank.explanation).trim() && (
                      <div className="mt-3 p-4 rounded-2xl bg-[#F4FAFA] border border-[#48D1CC]/60 space-y-1">
                        <div className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                          <HelpCircle size={14} /> Hướng dẫn giải chi tiết
                        </div>
                        <div className="text-sm text-[#255456] leading-relaxed">
                          <SafeLatex>{bank.explanation}</SafeLatex>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
