import React from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { isQuestionAnswered } from '../../utils/examGrading';

export function QuizQuestionNavSheet({
  open,
  questions,
  answers,
  answeredCount,
  onClose,
  onJumpToQuestion,
  onOpenSubmit,
}) {
  if (!open) return null;

  return (
    <div
      className="ios-backdrop-fade fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-sheet-up w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#AFEEEE] shadow-2xl overflow-hidden safe-area-bottom"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-11 h-1.5 rounded-full bg-[#5F9EA0]/35" />
        </div>
        <div className="px-5 py-3.5 border-b border-[#AFEEEE]/60 flex items-center justify-between gap-2 bg-[#F4FAFA]">
          <div>
            <h3 className="font-black text-[#255456] text-base">Phiếu câu hỏi</h3>
            <p className="text-xs text-[#367588] font-semibold">
              Đã làm {answeredCount}/{questions.length} câu • Bấm vào số để nhảy nhanh
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ios-tap p-2 rounded-xl bg-white border border-[#AFEEEE] text-[#367588]"
            aria-label="Đóng phiếu câu hỏi"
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
                  onClick={() => onJumpToQuestion(idx)}
                  className={`ios-tap h-11 rounded-xl font-black text-sm border-2 ${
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
            onClick={onClose}
            className="ios-tap flex-1 py-2.5 rounded-xl border border-[#AFEEEE] bg-white text-[#255456] font-bold text-sm"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSubmit();
            }}
            className="ios-tap flex-1 py-2.5 rounded-xl bg-[#006D5B] text-white font-black text-sm"
          >
            Nộp bài ngay
          </button>
        </div>
      </div>
    </div>
  );
}

export function QuizSubmitConfirmModal({
  open,
  displayName,
  displayClass,
  displaySchool,
  answeredCount,
  totalQuestions,
  onClose,
  onConfirm,
}) {
  if (!open) return null;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div
      className="ios-backdrop-fade fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-modal-pop w-full max-w-sm bg-white rounded-3xl border border-[#AFEEEE] shadow-2xl p-6 text-center space-y-4"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#AFEEEE]/50 text-[#008B8B] flex items-center justify-center mx-auto">
          <CheckCircle2 size={30} />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-black text-[#255456]">Xác nhận nộp bài thi?</h3>
          <p className="text-xs font-semibold text-[#5F9EA0]">
            Thí sinh: <strong className="text-[#255456]">{displayName}</strong>
            {displayClass ? ` • Lớp ${displayClass}` : ''}
            {displaySchool ? ` • ${displaySchool}` : ''}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-3.5">
          <div>
            <p className="text-[11px] font-bold text-[#5F9EA0]">Đã trả lời</p>
            <p className="text-xl font-black text-[#006D5B]">
              {answeredCount}/{totalQuestions}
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
            onClick={onClose}
            className="ios-tap py-3 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] text-[#255456] font-bold text-sm"
          >
            Làm tiếp
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="ios-tap py-3 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-black text-sm shadow-md"
          >
            Xác nhận nộp
          </button>
        </div>
      </div>
    </div>
  );
}
