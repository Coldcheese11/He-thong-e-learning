import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  X,
  Clock,
  FileText,
  BookOpen,
  User,
  Copy,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ExternalLink,
  ArrowRight,
  GraduationCap,
  Shuffle,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import SafeLatex from '../pages/SafeLatex';
import QuestionContentWithImage from './QuestionContentWithImage';
import {
  buildShuffledExamQuestions,
  generateExamVariantCode,
} from '../utils/examShuffle';

function QuestionTypeBadge({ type }) {
  if (type === 'true_false') {
    return (
      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
        Đúng / Sai
      </span>
    );
  }
  if (type === 'fill_blank') {
    return (
      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
        Trả lời ngắn
      </span>
    );
  }
  return (
    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#AFEEEE]/45 text-[#007575]">
      Trắc nghiệm
    </span>
  );
}

export default function ExamPreviewModal({
  exam,
  authorName = '',
  onClose,
  onClone,
  isCloned = false,
  cloning = false,
  canClone = true,
}) {
  const [originalQuestions, setOriginalQuestions] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [previewVariantCode, setPreviewVariantCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAnswers, setShowAnswers] = useState(true);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    if (!exam?.id) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('exam_questions')
          .select('id, question_order, question_id, question_bank(*)')
          .eq('exam_id', exam.id)
          .order('question_order', { ascending: true });
        if (!cancelled) {
          if (!error && Array.isArray(data)) {
            const loaded = data.map((r) => r.question_bank).filter(Boolean);
            setOriginalQuestions(loaded);
            setQuestions(loaded);
          } else {
            setOriginalQuestions([]);
            setQuestions([]);
          }
          setPreviewVariantCode('');
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setQuestions([]);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exam?.id]);

  const typeStats = useMemo(() => {
    let mcq = 0;
    let tf = 0;
    let fib = 0;
    for (const q of questions) {
      if (q.question_type === 'true_false') tf += 1;
      else if (q.question_type === 'fill_blank') fib += 1;
      else mcq += 1;
    }
    return { mcq, tf, fib };
  }, [questions]);

  const handleTestShuffle = () => {
    if (originalQuestions.length === 0) return;
    const wrapped = originalQuestions.map((q, idx) => ({
      question_id: q.id || idx,
      question_bank: q,
    }));
    const shuffled = buildShuffledExamQuestions(wrapped, {
      shuffleQuestions: true,
      shuffleOptions: true,
    });
    setQuestions(shuffled.map((item) => item.question_bank));
    setPreviewVariantCode(generateExamVariantCode());
  };

  const handleResetOriginalOrder = () => {
    setQuestions(originalQuestions);
    setPreviewVariantCode('');
  };

  const isPdfOnly =
    !loading &&
    questions.length === 0 &&
    Boolean(exam?.pdf_url) &&
    !String(exam.pdf_url).toLowerCase().endsWith('.tex');

  if (!exam) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] bg-[#102a2c]/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white w-[96vw] max-w-6xl h-[93vh] max-h-[93vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#48D1CC]/70 flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="bg-white/20 text-[#7FFFD4] font-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                <BookOpen size={12} /> {exam.subjects?.name || 'Tổng hợp'}
              </span>
              {exam.grade && (
                <span className="bg-white/15 text-white font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <GraduationCap size={12} /> {exam.grade}
                </span>
              )}
              {authorName && (
                <span className="bg-white/15 text-[#AFEEEE] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <User size={12} /> GV: {authorName}
                </span>
              )}
              {previewVariantCode && (
                <span className="bg-[#7FFFD4] text-[#255456] font-mono font-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <Shuffle size={11} /> Mã đề trộn thử: MĐ-{previewVariantCode}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black leading-snug line-clamp-2">
              {exam.title}
            </h3>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#AFEEEE]">
              <span className="inline-flex items-center gap-1">
                <Clock size={13} /> {exam.duration || 45} phút
              </span>
              <span className="inline-flex items-center gap-1">
                <FileText size={13} /> {questions.length || exam.total_questions || 0} câu hỏi
              </span>
              {questions.length > 0 && (
                <span className="text-[#7FFFD4] font-semibold">
                  ({typeStats.mcq} TN{typeStats.tf > 0 ? ` • ${typeStats.tf} Đ/S` : ''}
                  {typeStats.fib > 0 ? ` • ${typeStats.fib} Trả lời ngắn` : ''})
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {questions.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleTestShuffle}
                  className="hidden md:inline-flex items-center gap-1.5 bg-[#7FFFD4] hover:bg-white text-[#255456] px-3 py-2 rounded-xl text-xs font-black shadow-sm transition-colors"
                  title="Trộn ngẫu nhiên câu hỏi, đáp án ABCD & 4 ý Đúng/Sai để kiểm thử"
                >
                  <Shuffle size={14} /> Trộn thử đề
                </button>
                {previewVariantCode && (
                  <button
                    type="button"
                    onClick={handleResetOriginalOrder}
                    className="hidden md:inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white px-2.5 py-2 rounded-xl text-xs font-bold transition-colors"
                    title="Khôi phục thứ tự đề gốc"
                  >
                    <RotateCcw size={13} /> Đề gốc
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setShowAnswers((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors"
              title="Bật/tắt hiển thị đáp án đúng"
            >
              {showAnswers ? <EyeOff size={14} /> : <Eye size={14} />}
              {showAnswers ? 'Ẩn đáp án' : 'Hiện đáp án'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/15 hover:bg-red-500 text-white transition-colors"
              title="Đóng xem trước"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F4FAFA] space-y-4">
          {/* Nút bật/tắt đáp án trên mobile */}
          <div className="sm:hidden flex justify-end">
            <button
              type="button"
              onClick={() => setShowAnswers((v) => !v)}
              className="inline-flex items-center gap-1.5 bg-white border border-[#AFEEEE] text-[#007575] px-3 py-1.5 rounded-xl text-xs font-bold"
            >
              {showAnswers ? <EyeOff size={14} /> : <Eye size={14} />}
              {showAnswers ? 'Ẩn đáp án' : 'Hiện đáp án'}
            </button>
          </div>

          {loading ? (
            <div className="py-20 text-center space-y-3">
              <Loader2 size={32} className="mx-auto text-[#008B8B] animate-spin" />
              <p className="text-sm font-bold text-[#007575]">
                Đang tải chi tiết câu hỏi & công thức toán...
              </p>
            </div>
          ) : isPdfOnly ? (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-[#255456] flex items-center gap-2">
                    <FileText size={16} className="text-[#008B8B]" /> Đề thi định dạng PDF đính kèm
                  </h4>
                  <a
                    href={exam.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#008B8B] hover:underline"
                  >
                    Mở PDF toàn màn hình <ExternalLink size={13} />
                  </a>
                </div>
                <iframe
                  src={exam.pdf_url}
                  title={exam.title}
                  className="w-full h-[55vh] rounded-xl border border-gray-200 bg-white"
                />
              </div>

              {showAnswers && exam.answer_key?.answers && (
                <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                  <h4 className="font-bold text-sm text-[#007575]">Bảng đáp án đi kèm</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {Object.entries(exam.answer_key.answers).map(([num, ans]) => (
                      <div
                        key={num}
                        className="px-3 py-2 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE] text-xs flex items-center justify-between"
                      >
                        <span className="font-bold text-[#367588]">Câu {num}:</span>
                        <span className="font-black text-[#006D5B]">{String(ans || '—')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : questions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#5F9EA0]/50 py-16 text-center space-y-2">
              <FileText size={42} className="mx-auto text-[#5F9EA0]/50" />
              <p className="font-bold text-[#255456]">Đề thi này chưa có câu hỏi chi tiết trong hệ thống.</p>
              <p className="text-xs text-gray-500">
                Có thể đề chỉ lưu thông tin chung hoặc đã bị gỡ câu hỏi khỏi ngân hàng.
              </p>
            </div>
          ) : (
            questions.map((q, idx) => {
              const qType = q.question_type || 'multiple_choice';
              const tfParts = String(q.correct_opt || '').split(',');

              return (
                <div
                  key={q.id || idx}
                  className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-4 sm:p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-[#008B8B] text-white font-black text-xs">
                        Câu {idx + 1}
                      </span>
                      <QuestionTypeBadge type={qType} />
                      {q.level && (
                        <span className="text-[11px] font-semibold text-[#5F9EA0] bg-[#F4FAFA] px-2 py-0.5 rounded-full border border-[#AFEEEE]/50">
                          {q.level}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Nội dung câu hỏi + Hình ảnh đúng vị trí (KaTeX chuẩn) */}
                  <QuestionContentWithImage
                    content={q.content}
                    imageUrl={q.image_url}
                    imageAlt={`Hình minh họa câu ${idx + 1}`}
                    contentClassName="text-sm sm:text-base font-semibold text-[#255456] leading-relaxed overflow-x-auto"
                    imageWrapperClassName="flex justify-center py-1"
                    imgClassName="max-h-72 rounded-xl border border-[#AFEEEE] bg-white object-contain p-1 shadow-xs"
                  />

                  {/* Các dạng đáp án */}
                  {qType === 'fill_blank' ? (
                    showAnswers ? (
                      <div className="p-3 rounded-xl bg-[#7FFFD4]/25 border border-[#20B2AA]/60 text-sm font-bold text-[#006D5B] flex flex-wrap items-center gap-2">
                        <span>Đáp án đúng:</span>
                        <SafeLatex>{q.correct_opt}</SafeLatex>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/40 text-xs text-gray-500">
                        (Câu trả lời ngắn — bấm &quot;Hiện đáp án&quot; để xem kết quả)
                      </div>
                    )
                  ) : qType === 'true_false' ? (
                    <div className="space-y-2">
                      {['a', 'b', 'c', 'd'].map((opt, optIdx) => {
                        const optVal = q[`opt_${opt}`];
                        if (!optVal) return null;
                        const tfKey = (tfParts[optIdx] || '').trim().toUpperCase();
                        return (
                          <div
                            key={opt}
                            className="p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                          >
                            <div className="flex items-start gap-2 text-[#255456] overflow-x-auto">
                              <span className="font-black text-[#008B8B] shrink-0">
                                {opt})
                              </span>
                              <div className="min-w-0">
                                <SafeLatex>{optVal}</SafeLatex>
                              </div>
                            </div>
                            {showAnswers && (tfKey === 'T' || tfKey === 'F') && (
                              <span
                                className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-black ${
                                  tfKey === 'T'
                                    ? 'bg-[#7FFFD4]/40 text-[#006D5B]'
                                    : 'bg-red-50 text-red-600 border border-red-200'
                                }`}
                              >
                                {tfKey === 'T' ? '✓ Đúng' : '✕ Sai'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                      {['a', 'b', 'c', 'd'].map((opt) => {
                        const optVal = q[`opt_${opt}`];
                        if (!optVal) return null;
                        const isCorrect =
                          showAnswers &&
                          String(q.correct_opt || '').trim().toUpperCase() === opt.toUpperCase();
                        return (
                          <div
                            key={opt}
                            className={`p-3 rounded-xl border flex items-start gap-2 overflow-x-auto ${
                              isCorrect
                                ? 'bg-[#7FFFD4]/25 border-[#20B2AA] font-bold text-[#006D5B] shadow-xs'
                                : 'bg-[#F4FAFA] border-gray-100 text-[#255456]'
                            }`}
                          >
                            <span className="font-black shrink-0">{opt.toUpperCase()}.</span>
                            <div className="min-w-0">
                              <SafeLatex>{optVal}</SafeLatex>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Lời giải chi tiết nếu có */}
                  {showAnswers && q.explanation && (
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs sm:text-sm text-[#255456] space-y-1">
                      <div className="font-black text-amber-800 text-xs uppercase">
                        Lời giải chi tiết
                      </div>
                      <div className="overflow-x-auto">
                        <SafeLatex>{q.explanation}</SafeLatex>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 sm:px-6 py-4 bg-white border-t border-[#AFEEEE] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 text-[#255456] border border-[#AFEEEE] font-bold text-sm transition-colors"
          >
            Đóng & Quay lại
          </button>

          {canClone && onClone && (
            <div className="flex flex-wrap items-center gap-2.5">
              {isCloned ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7FFFD4]/35 text-[#006D5B] font-black text-sm">
                    <CheckCircle2 size={17} /> Đã sao chép về Kho Đề của bạn
                  </span>
                  <Link
                    to="/admin/exams"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-sm transition-colors"
                  >
                    Mở Kho Đề Thi <ArrowRight size={15} />
                  </Link>
                </>
              ) : (
                <button
                  type="button"
                  disabled={cloning}
                  onClick={() => onClone(exam)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white font-black text-sm shadow-md disabled:opacity-50 transition-all"
                >
                  <Copy size={16} />
                  {cloning ? 'Đang sao chép...' : 'Sao chép đề này về Kho của tôi'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : null;
}
