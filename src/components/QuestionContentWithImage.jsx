import React, { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import SafeLatex from '../pages/SafeLatex';
import { splitQuestionContentByImage } from '../utils/latexTexParser';
import ImageLightboxModal from './ImageLightboxModal';

/**
 * Hiển thị nội dung câu hỏi kèm hình ảnh / bảng số liệu ĐÚNG VỊ TRÍ như đề gốc:
 * - Nếu nội dung có dấu neo [[IMAGE]] (tự động chèn khi bảng/hình nằm giữa đề bài),
 *   hình ảnh sẽ nằm đúng giữa phần dẫn phía trên và câu hỏi phía dưới (VD: Câu 3, Câu 8, Câu 11, Câu 16...).
 * - Nếu không có [[IMAGE]] (hình nằm cuối câu), hiển thị toàn bộ chữ rồi đến hình ảnh như cũ.
 * - Hỗ trợ bấm vào hình vẽ / bảng số liệu để phóng to toàn màn hình ngay tại tầm mắt (chuẩn đa thiết bị).
 */
export default function QuestionContentWithImage({
  content = '',
  imageUrl = '',
  imageAlt = 'Hình minh họa câu hỏi',
  imageSlot = null,
  prefix = null,
  enableZoom = true,
  contentClassName = 'text-[#255456] leading-relaxed font-medium',
  afterClassName = '',
  imageWrapperClassName = 'my-3 flex justify-center',
  imgClassName = 'max-h-72 rounded-xl border border-[#AFEEEE] bg-white p-1 object-contain shadow-xs',
}) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const { hasInlineMarker, before, after } = splitQuestionContentByImage(content);
  const hasVisualSlot = Boolean(imageSlot || imageUrl);

  const renderedImage = imageSlot ? (
    imageSlot
  ) : imageUrl ? (
    <div className={imageWrapperClassName}>
      {enableZoom ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoomOpen(true);
          }}
          className="group relative inline-flex items-center justify-center rounded-xl focus:outline-none focus:ring-2 focus:ring-[#00CED1] cursor-zoom-in max-w-full"
          title="Bấm để phóng to hình ảnh"
        >
          <img
            src={imageUrl}
            alt={imageAlt}
            loading="lazy"
            decoding="async"
            className={`${imgClassName} transition-transform duration-200 group-hover:scale-[1.01]`}
          />
          <span className="pointer-events-none absolute bottom-2 right-2 bg-[#255456]/80 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
            <ZoomIn size={11} /> Phóng to
          </span>
        </button>
      ) : (
        <img
          src={imageUrl}
          alt={imageAlt}
          loading="lazy"
          decoding="async"
          className={imgClassName}
        />
      )}
    </div>
  ) : null;

  const body =
    hasInlineMarker && hasVisualSlot ? (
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
    ) : (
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

  return (
    <>
      {body}
      {zoomOpen && imageUrl && (
        <ImageLightboxModal
          src={imageUrl}
          alt={imageAlt}
          onClose={() => setZoomOpen(false)}
        />
      )}
    </>
  );
}
