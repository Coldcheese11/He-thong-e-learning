import React from 'react';
import SafeLatex from '../pages/SafeLatex';
import { splitQuestionContentByImage } from '../utils/latexTexParser';

/**
 * Hiển thị nội dung câu hỏi kèm hình ảnh / bảng số liệu ĐÚNG VỊ TRÍ như đề gốc:
 * - Nếu nội dung có dấu neo [[IMAGE]] (tự động chèn khi bảng/hình nằm giữa đề bài),
 *   hình ảnh sẽ nằm đúng giữa phần dẫn phía trên và câu hỏi phía dưới (VD: Câu 3, Câu 8, Câu 11, Câu 16...).
 * - Nếu không có [[IMAGE]] (hình nằm cuối câu), hiển thị toàn bộ chữ rồi đến hình ảnh như cũ.
 */
export default function QuestionContentWithImage({
  content = '',
  imageUrl = '',
  imageAlt = 'Hình minh họa câu hỏi',
  imageSlot = null,
  prefix = null,
  contentClassName = 'text-[#255456] leading-relaxed font-medium',
  afterClassName = '',
  imageWrapperClassName = 'my-3 flex justify-center',
  imgClassName = 'max-h-72 rounded-xl border border-[#AFEEEE] bg-white p-1 object-contain shadow-xs',
}) {
  const { hasInlineMarker, before, after } = splitQuestionContentByImage(content);
  const hasVisualSlot = Boolean(imageSlot || imageUrl);

  const renderedImage = imageSlot ? (
    imageSlot
  ) : imageUrl ? (
    <div className={imageWrapperClassName}>
      <img
        src={imageUrl}
        alt={imageAlt}
        loading="lazy"
        decoding="async"
        className={imgClassName}
      />
    </div>
  ) : null;

  if (hasInlineMarker && hasVisualSlot) {
    return (
      <div className="space-y-2.5">
        {(prefix || before) && (
          <div className={contentClassName}>
            {prefix}
            {before && <SafeLatex>{before}</SafeLatex>}
          </div>
        )}
        {renderedImage}
        {after && (
          <div className={afterClassName || contentClassName}>
            <SafeLatex>{after}</SafeLatex>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {(prefix || before) && (
        <div className={contentClassName}>
          {prefix}
          {before && <SafeLatex>{before}</SafeLatex>}
        </div>
      )}
      {renderedImage}
    </div>
  );
}
