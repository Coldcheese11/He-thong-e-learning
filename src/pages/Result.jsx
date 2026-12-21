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
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import SafeLatex from './SafeLatex';
import {
  normalizeExamQuestions,
  gradeExam,
  formatVietnamDateTime,
} from '../utils/examGrading';

export default function Result() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const attemptIdParam = searchParams.get('attemptId');
  const stateData = location.state || {};

  const [loading, setLoading] = useState(!stateData?.questions?.length);
  const [errorMsg, setErrorMsg] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'wrong' | 'correct'

  const [resultBundle, setResultBundle] = useState(() => {
    if (stateData?.questions && Array.isArray(stateData.questions) && stateData.questions.length > 0) {
      return {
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

        // Giữ nguyên thứ tự câu hỏi như lúc học sinh làm bài (nếu đề có bật trộn câu)
        if (savedIds && savedIds.length > 0 && normalized.length > 0) {
          const byId = new Map(normalized.map((item) => [String(item.question_id), item]));
          const reordered = savedIds.map((qid) => byId.get(String(qid))).filter(Boolean);
          if (reordered.length === normalized.length) {
            normalized = reordered;
          }
        }

        setResultBundle({
          questions: normalized,
          studentAnswers: savedAnswers,
          examTitle: exam.title || 'Kết quả bài thi',
          subjectName: exam.subjects?.name || '',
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

  return (
    <div className="min-h-screen bg-[#F4FAFA] pb-16">
      {/* THANH ĐIỀU HƯỚNG */}
      <div className="bg-white shadow-sm border-b border-[#AFEEEE]/70 px-4 md:px-6 py-3.5 flex flex-wrap justify-between items-center gap-3 sticky top-0 z-20">
        <button
          onClick={() => navigate('/exams')}
          className="inline-flex items-center gap-2 text-[#007575] hover:text-[#008B8B] bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 border border-[#AFEEEE] px-3.5 py-2 rounded-xl font-bold text-sm transition-colors"
        >
          <ArrowLeft size={18} /> Luyện Đề & Lịch Sử
        </button>

        <div className="text-center flex-1 min-w-[200px] px-2">
          <h2 className="text-base md:text-lg font-black text-[#255456] truncate">
            {resultBundle.examTitle}
          </h2>
          <div className="flex items-center justify-center gap-3 text-xs text-[#5F9EA0] mt-0.5 flex-wrap">
            {resultBundle.subjectName && (
              <span className="inline-flex items-center gap-1 font-bold text-[#008B8B]">
                <BookOpen size={12} /> {resultBundle.subjectName}
              </span>
            )}
            {resultBundle.submittedAt && (
              <span className="inline-flex items-center gap-1">
                <Clock size={12} /> Nộp lúc {formatVietnamDateTime(resultBundle.submittedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {resultBundle.pdfUrl && (
            <a
              href={resultBundle.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 bg-[#008B8B] hover:bg-[#006D5B] text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              <FileText size={14} /> Xem Đề PDF <ExternalLink size={12} />
            </a>
          )}
          <button
            onClick={() => navigate('/')}
            className="text-xs font-bold text-[#367588] hover:text-[#008B8B] px-3 py-2 rounded-xl border border-transparent hover:border-[#AFEEEE] transition-colors"
          >
            Trang chủ
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto mt-8 px-4 space-y-8">
        {/* TỔNG KẾT ĐIỂM SỐ */}
        <div className="bg-white rounded-3xl shadow-sm border border-[#AFEEEE]/80 p-6 md:p-8 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[#008B8B] via-[#20B2AA] to-[#40E0D0]" />
          <div className="w-16 h-16 bg-[#AFEEEE]/45 text-[#008B8B] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner">
            <Award size={36} />
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-[#255456] mb-1.5">
            Báo Cáo Kết Quả & Phân Tích Lỗi Sai
          </h1>
          <p className="text-gray-500 text-sm mb-6">
            Kiểm tra lại từng câu đúng, câu sai, câu bỏ trống và lời giải chi tiết để rút kinh nghiệm ngay.
            {!localStorage.getItem('user_id') && (
              <span className="block mt-1.5 text-amber-700 font-semibold">
                💡 Bạn đang thi ở chế độ Khách. Hãy{' '}
                <button
                  type="button"
                  onClick={() => navigate('/auth')}
                  className="underline text-[#008B8B] font-bold"
                >
                  đăng nhập / đăng ký tài khoản Học Sinh
                </button>{' '}
                để lưu lịch sử điểm số theo từng môn lâu dài!
              </span>
            )}
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="bg-gradient-to-br from-[#008B8B] to-[#006D5B] text-white p-4 rounded-2xl shadow-md">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#AFEEEE] mb-1">
                Tổng điểm
              </span>
              <span className="text-3xl md:text-4xl font-black">{displayScore}</span>
              <span className="text-xs text-[#7FFFD4] font-bold"> / 10</span>
            </div>

            <div className="bg-[#7FFFD4]/25 p-4 rounded-2xl border border-[#20B2AA]/40">
              <span className="block text-[11px] text-[#006D5B] font-bold uppercase tracking-wider mb-1">
                Làm đúng trọn vẹn
              </span>
              <span className="text-3xl md:text-4xl font-black text-[#006D5B]">
                {graded.correctCount}
                <span className="text-base text-[#20B2AA]">/{graded.total}</span>
              </span>
            </div>

            <div className="bg-red-50 p-4 rounded-2xl border border-red-200">
              <span className="block text-[11px] text-red-700 font-bold uppercase tracking-wider mb-1">
                Làm sai / Thiếu ý
              </span>
              <span className="text-3xl md:text-4xl font-black text-red-600">{graded.wrongCount}</span>
            </div>

            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200">
              <span className="block text-[11px] text-amber-800 font-bold uppercase tracking-wider mb-1">
                Chưa làm
              </span>
              <span className="text-3xl md:text-4xl font-black text-amber-600">
                {graded.unansweredCount}
              </span>
            </div>
          </div>
        </div>

        {/* THANH LỌC CÂU HỎI (XEM CHỈ LỖI SAI / TẤT CẢ / CÂU ĐÚNG) */}
        <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2 font-black text-[#255456] text-base">
            <Filter size={18} className="text-[#008B8B]" /> Lọc chi tiết bài làm
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                filterMode === 'all'
                  ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                  : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/40'
              }`}
            >
              Tất cả ({graded.total})
            </button>
            <button
              onClick={() => setFilterMode('wrong')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                filterMode === 'wrong'
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
              }`}
            >
              Chỉ xem lỗi sai & chưa làm ({wrongAndBlankCount})
            </button>
            <button
              onClick={() => setFilterMode('correct')}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                filterMode === 'correct'
                  ? 'bg-[#006D5B] text-white border-[#006D5B] shadow-sm'
                  : 'bg-[#7FFFD4]/25 text-[#006D5B] border-[#20B2AA]/40 hover:bg-[#7FFFD4]/45'
              }`}
            >
              Câu đúng ({graded.correctCount})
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
                  {/* HEADER CÂU HỎI */}
                  <div className={`px-5 md:px-6 py-4 border-b flex items-start justify-between gap-4 ${headerStyle}`}>
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="mt-0.5 shrink-0">
                        {detail.isCorrect ? (
                          <CheckCircle className="text-[#006D5B]" size={24} />
                        ) : !detail.isAnswered ? (
                          <MinusCircle className="text-slate-400" size={24} />
                        ) : (
                          <XCircle className="text-red-500" size={24} />
                        )}
                      </div>
                      <div className="text-[#255456] text-base md:text-lg leading-relaxed flex-1 min-w-0">
                        <span className="font-black text-[#008B8B] mr-2">Câu {index + 1}:</span>
                        <SafeLatex>
                          {bank.content || 'Nội dung câu hỏi nằm trong đề PDF gốc.'}
                        </SafeLatex>
                      </div>
                    </div>
                    <div className="shrink-0">{statusBadge}</div>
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
      </div>
    </div>
  );
}
