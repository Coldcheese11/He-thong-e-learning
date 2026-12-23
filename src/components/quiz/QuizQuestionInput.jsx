import React from 'react';
import SafeLatex from '../../pages/SafeLatex';

/**
 * Khối nhập đáp án cho cả 3 dạng câu hỏi (Trắc nghiệm ABCD, Đúng/Sai 4 ý, Điền số)
 * Tối ưu kích thước vùng chạm >= 44px chuẩn Apple iOS & Android.
 */
export default function QuizQuestionInput({ q, index, answers, handleSelect, isFullMode }) {
  const type = q?.question_bank?.question_type;
  const data = q?.question_bank;

  if (type === 'fill_blank') {
    return (
      <input
        type="text"
        value={answers[index + 1] || ''}
        onChange={(e) => handleSelect(index + 1, e.target.value)}
        placeholder="Nhập câu trả lời của bạn..."
        className="w-full px-4 py-3 border-2 border-[#48D1CC] rounded-xl outline-none focus:border-[#008B8B] font-bold text-[#255456] text-base sm:text-lg bg-[#AFEEEE]/20 shadow-inner transition-colors"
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
              <span className="font-black text-[#008B8B] text-base shrink-0 leading-snug">
                {label.toLowerCase()})
              </span>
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
                    className={`ios-tap min-h-[42px] px-3 py-2 rounded-xl font-bold text-sm whitespace-nowrap ${
                      selected
                        ? 'bg-[#008B8B] text-white shadow-sm ring-2 ring-[#48D1CC]/50'
                        : 'bg-white border-2 border-gray-200 text-gray-600 hover:border-[#48D1CC]'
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
            className={`ios-tap flex border-2 min-w-0 ${
              isFullMode
                ? 'items-start gap-3 p-3.5 sm:p-4 rounded-2xl text-left min-h-[54px]'
                : 'items-center h-11 w-full sm:w-11 rounded-xl justify-center'
            } ${
              selected
                ? 'border-[#008B8B] bg-[#008B8B] text-white shadow-md ring-2 ring-[#48D1CC]/45'
                : 'border-gray-200 text-[#255456] bg-white hover:bg-[#AFEEEE]/20 hover:border-[#48D1CC]'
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
}
