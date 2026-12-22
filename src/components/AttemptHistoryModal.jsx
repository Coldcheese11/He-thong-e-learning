import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Clock,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Award,
  BookOpen,
  Users,
  Calendar,
  AlertTriangle,
  History,
  Loader2,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import SafeLatex from '../pages/SafeLatex';
import QuestionContentWithImage from './QuestionContentWithImage';
import { gradeExam, normalizeExamQuestions } from '../utils/examGrading';
import { reconstructShuffledQuestions } from '../utils/examShuffle';
import { formatDurationVN } from '../utils/liveExamMonitor';

function formatDateTimeFull(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Cửa sổ xem chi tiết lịch sử bài làm của 1 học sinh ngay trong Quản lý Điểm số:
 *  - Hiển thị đầy đủ: Thứ tự nộp, Giờ bắt đầu -> Giờ nộp, Thời gian làm, Điểm, Số câu đúng/sai
 *  - Chuyển đổi nhanh giữa tất cả các lần làm bài của học sinh đó cho cùng đề thi
 *  - Xem từng câu hỏi học sinh đã chọn vs Đáp án đúng (hỗ trợ đầy đủ đề trộn & công thức KaTeX)
 */
export default function AttemptHistoryModal({
  attempt,
  allAttemptsOfStudent = [],
  submissionRank = null,
  totalSubmissionsInExam = null,
  onClose,
}) {
  const [activeAttempt, setActiveAttempt] = useState(attempt);
  const [loading, setLoading] = useState(true);
  const [examRecord, setExamRecord] = useState(null);
  const [questions, setQuestions] = useState([]);

  useEffect(() => {
    setActiveAttempt(attempt);
  }, [attempt]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!activeAttempt?.exam_id) return undefined;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const [{ data: exData }, { data: qData }] = await Promise.all([
          supabase
            .from('exams')
            .select('*, subjects(name)')
            .eq('id', activeAttempt.exam_id)
            .maybeSingle(),
          supabase
            .from('exam_questions')
            .select('question_id, question_order, question_bank(*)')
            .eq('exam_id', activeAttempt.exam_id)
            .order('question_order', { ascending: true }),
        ]);

        if (cancelled) return;
        setExamRecord(exData || activeAttempt.exams || null);

        const baseQuestions = normalizeExamQuestions(exData || activeAttempt.exams || {}, qData || []);
        const ansJson = activeAttempt.answers_json || {};
        const reconstructed =
          Array.isArray(ansJson.questionIds) && ansJson.questionIds.length > 0
            ? reconstructShuffledQuestions(
                baseQuestions,
                ansJson.questionIds,
                ansJson.optionOrders || []
              )
            : baseQuestions;
        setQuestions(reconstructed);
      } catch (err) {
        console.error('Lỗi tải chi tiết lịch sử bài làm:', err);
        if (!cancelled) setQuestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeAttempt]);

  const ansMeta = useMemo(() => activeAttempt?.answers_json || {}, [activeAttempt]);
  const studentAnswers = useMemo(() => ansMeta.studentAnswers || {}, [ansMeta]);

  const graded = useMemo(() => {
    if (questions.length === 0) return null;
    return gradeExam(questions, studentAnswers);
  }, [questions, studentAnswers]);

  if (!activeAttempt) return null;

  const studentName =
    activeAttempt.users?.full_name || ansMeta.studentName || 'Học sinh ẩn danh';
  const examTitle =
    examRecord?.title || activeAttempt.exams?.title || ansMeta.examTitle || 'Bài kiểm tra';
  const subjectName =
    examRecord?.subjects?.name ||
    activeAttempt.exams?.subjects?.name ||
    ansMeta.subjectName ||
    'Môn học';
  const className = activeAttempt._className || ansMeta.className || 'Chưa phân lớp';
  const startedAt = ansMeta.startedAt || null;
  const submittedAt = activeAttempt.end_time || ansMeta.submittedAt || null;
  const durationSec =
    ansMeta.durationSeconds ??
    (startedAt && submittedAt
      ? Math.max(0, Math.round((new Date(submittedAt) - new Date(startedAt)) / 1000))
      : null);

  const modal = (
    <div
      className="fixed inset-0 z-[130] bg-[#102a2c]/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white w-[96vw] max-w-6xl h-[93vh] max-h-[93vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#48D1CC]/80 flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-white/20 text-[#7FFFD4] font-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <History size={12} /> Lịch sử bài làm chi tiết
              </span>
              <span className="bg-white/15 text-white font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <BookOpen size={12} /> {subjectName}
              </span>
              <span className="bg-white/15 text-[#AFEEEE] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <Users size={12} /> {className}
              </span>
              {submissionRank && (
                <span className="bg-[#7FFFD4] text-[#255456] font-black px-2.5 py-0.5 rounded-full">
                  Nộp thứ #{submissionRank}
                  {totalSubmissionsInExam ? ` / ${totalSubmissionsInExam}` : ''}
                </span>
              )}
              {ansMeta.examVariantCode && (
                <span className="bg-white/20 text-white font-mono font-bold px-2.5 py-0.5 rounded-full">
                  MĐ-{ansMeta.examVariantCode}
                </span>
              )}
            </div>
            <h3 className="font-black text-lg sm:text-xl truncate">
              {studentName} — {examTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-red-500 flex items-center justify-center transition-colors shrink-0"
            title="Đóng (Esc)"
          >
            <X size={20} />
          </button>
        </div>

        {/* CHỌN LƯỢT LÀM BÀI NẾU HỌC SINH CÓ NHIỀU LẦN THI */}
        {allAttemptsOfStudent.length > 1 && (
          <div className="px-5 sm:px-7 py-2.5 bg-[#F4FAFA] border-b border-[#AFEEEE] flex items-center gap-2 overflow-x-auto shrink-0">
            <span className="text-xs font-black text-[#007575] shrink-0">
              Lịch sử các lần nộp ({allAttemptsOfStudent.length} lần):
            </span>
            {allAttemptsOfStudent.map((att, idx) => {
              const selected = String(att.id) === String(activeAttempt.id);
              return (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => setActiveAttempt(att)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border shrink-0 transition-all ${
                    selected
                      ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-xs'
                      : 'bg-white text-[#367588] border-[#AFEEEE] hover:bg-[#AFEEEE]/30'
                  }`}
                >
                  Lần {idx + 1} • {Number(att.total_score ?? 0).toFixed(2)}đ (
                  {formatDateTimeFull(att.end_time)})
                </button>
              );
            })}
          </div>
        )}

        {/* THANH TÓM TẮT THỜI GIAN & ĐIỂM SỐ */}
        <div className="px-5 sm:px-7 py-3.5 bg-white border-b border-[#AFEEEE]/80 grid grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">
          <div className="bg-[#7FFFD4]/25 border border-[#20B2AA]/50 rounded-xl px-3 py-2">
            <div className="text-[10px] font-black uppercase text-[#006D5B] flex items-center gap-1">
              <Award size={12} /> Điểm số
            </div>
            <div className="text-xl font-black text-[#006D5B]">
              {Number(activeAttempt.total_score ?? graded?.score ?? 0).toFixed(2)}
              <span className="text-xs font-bold text-[#367588]"> / 10</span>
            </div>
          </div>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl px-3 py-2">
            <div className="text-[10px] font-black uppercase text-[#5F9EA0] flex items-center gap-1">
              <Calendar size={12} /> Bắt đầu làm
            </div>
            <div className="text-xs font-bold text-[#255456] mt-1">
              {formatDateTimeFull(startedAt)}
            </div>
          </div>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl px-3 py-2">
            <div className="text-[10px] font-black uppercase text-[#5F9EA0] flex items-center gap-1">
              <Clock size={12} /> Thời điểm nộp
            </div>
            <div className="text-xs font-bold text-[#255456] mt-1">
              {formatDateTimeFull(submittedAt)}
            </div>
          </div>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl px-3 py-2">
            <div className="text-[10px] font-black uppercase text-[#5F9EA0]">Thời gian làm bài</div>
            <div className="text-xs font-black text-[#007575] mt-1">
              {formatDurationVN(durationSec)}
            </div>
          </div>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl px-3 py-2 col-span-2 lg:col-span-1">
            <div className="text-[10px] font-black uppercase text-[#5F9EA0]">Kết quả câu</div>
            <div className="text-xs font-bold mt-1 flex items-center gap-2 flex-wrap">
              <span className="text-[#006D5B]">✓ {graded?.correctCount ?? ansMeta.correctCount ?? 0}</span>
              <span className="text-red-600">✗ {graded?.wrongCount ?? ansMeta.wrongCount ?? 0}</span>
              <span className="text-gray-500">
                ○ {graded?.unansweredCount ?? ansMeta.unansweredCount ?? 0}
              </span>
              {Number(ansMeta.violations || 0) > 0 && (
                <span className="text-amber-700 inline-flex items-center gap-0.5">
                  <AlertTriangle size={11} /> {ansMeta.violations} lỗi rời tab
                </span>
              )}
            </div>
          </div>
        </div>

        {/* NỘI DUNG CHI TIẾT TỪNG CÂU HỎI */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 bg-[#FAFDFD] custom-scrollbar space-y-4">
          {loading ? (
            <div className="py-16 text-center text-[#008B8B] font-bold flex items-center justify-center gap-2">
              <Loader2 size={20} className="animate-spin" /> Đang tải chi tiết bài làm...
            </div>
          ) : !graded || graded.details.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#AFEEEE] p-10 text-center text-gray-500">
              Không tìm thấy chi tiết câu hỏi (đề có thể đã bị xóa hoặc chưa lưu bài làm chi tiết).
            </div>
          ) : (
            graded.details.map((detail, idx) => {
              const bank = questions[idx]?.question_bank || {};
              const qType = detail.qType || bank.question_type || 'multiple_choice';
              const borderCls = detail.isCorrect
                ? 'border-[#20B2AA]/70 bg-white'
                : detail.isPartial
                ? 'border-amber-300 bg-amber-50/20'
                : !detail.isAnswered
                ? 'border-gray-200 bg-white'
                : 'border-red-300 bg-red-50/20';

              const formatAnsText = (val) => {
                if (val === null || val === undefined || String(val).trim() === '') return 'Chưa trả lời';
                if (qType === 'true_false') {
                  return String(val)
                    .split(',')
                    .map((v, i) => `${['a', 'b', 'c', 'd'][i]}:${v === 'T' ? 'Đúng' : v === 'F' ? 'Sai' : '?'}`)
                    .join(' • ');
                }
                return String(val);
              };

              return (
                <div key={idx} className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3 shadow-xs ${borderCls}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      <div className="mt-0.5 shrink-0">
                        {detail.isCorrect ? (
                          <CheckCircle2 size={20} className="text-[#006D5B]" />
                        ) : !detail.isAnswered ? (
                          <MinusCircle size={20} className="text-gray-400" />
                        ) : (
                          <XCircle size={20} className="text-red-500" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <QuestionContentWithImage
                          content={bank.content || `Câu ${idx + 1} (Đề PDF)`}
                          imageUrl={bank.image_url}
                          imageAlt={`Hình câu ${idx + 1}`}
                          prefix={
                            <span className="font-black text-[#008B8B] mr-1.5">Câu {idx + 1}:</span>
                          }
                          contentClassName="text-sm sm:text-base font-semibold text-[#255456] leading-relaxed"
                          imageWrapperClassName="my-2.5 flex justify-center sm:justify-start"
                          imgClassName="max-h-56 rounded-xl border border-[#AFEEEE] bg-white p-1 object-contain"
                        />
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-black shrink-0 ${
                        detail.isCorrect
                          ? 'bg-[#7FFFD4]/40 text-[#006D5B]'
                          : detail.isPartial
                          ? 'bg-amber-100 text-amber-800'
                          : !detail.isAnswered
                          ? 'bg-gray-100 text-gray-500'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {detail.isCorrect
                        ? 'Đúng'
                        : detail.isPartial
                        ? `Đúng ${detail.matchedSub}/4 ý`
                        : !detail.isAnswered
                        ? 'Bỏ trống'
                        : 'Sai'}
                    </span>
                  </div>

                  {/* Đáp án HS chọn vs Đáp án đúng */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-gray-100 text-xs sm:text-sm">
                    <div
                      className={`px-3.5 py-2.5 rounded-xl border font-bold ${
                        detail.isCorrect
                          ? 'bg-[#7FFFD4]/25 border-[#20B2AA]/60 text-[#006D5B]'
                          : detail.isPartial
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : !detail.isAnswered
                          ? 'bg-gray-50 border-gray-200 text-gray-500'
                          : 'bg-red-50 border-red-200 text-red-700'
                      }`}
                    >
                      <span className="text-[11px] uppercase tracking-wider opacity-75 block mb-0.5">
                        Học sinh chọn ({qType === 'true_false' ? 'Đúng/Sai' : qType === 'fill_blank' ? 'Điền số' : 'Trắc nghiệm'}):
                      </span>
                      <span>{formatAnsText(detail.studentAns)}</span>
                    </div>
                    <div className="px-3.5 py-2.5 rounded-xl border bg-[#F4FAFA] border-[#48D1CC]/60 text-[#006D5B] font-bold">
                      <span className="text-[11px] uppercase tracking-wider text-[#5F9EA0] block mb-0.5">
                        Đáp án đúng:
                      </span>
                      <SafeLatex>{formatAnsText(detail.correctOpt || bank.correct_opt || '—')}</SafeLatex>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 sm:px-7 py-3.5 bg-white border-t border-[#AFEEEE] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-sm transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}
