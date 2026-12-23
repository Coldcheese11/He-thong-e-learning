import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  ExternalLink,
} from 'lucide-react';
import { sanitizeMediaUrl } from '../utils/urlSanitizer';

/**
 * Lightbox xem ảnh toàn màn hình chuẩn đa thiết bị (iPhone / Android / iPad / Máy tính):
 * - Luôn render qua createPortal(..., document.body) nên KHÔNG BAO GIỜ bị bẫy bởi transform/backdrop-filter của trang cha.
 * - Cố định đúng khung nhìn hiện tại (fixed inset-0 h-[100dvh]): bấm vào là thấy ảnh ở chính giữa màn hình ngay lập tức,
 *   không có khoảng trống mờ phía trên và không phải cuộn trang xuống mới thấy ảnh.
 * - Hỗ trợ xem bộ nhiều ảnh (trái/phải), phóng to/thu nhỏ 1x ↔ 2x, tải ảnh, phím ESC/mũi tên và khóa cuộn nền.
 */
export default function ImageLightboxModal({
  src = '',
  images = null,
  initialIndex = 0,
  alt = 'Xem ảnh',
  onClose,
}) {
  const normalizedImages = useMemo(() => {
    if (Array.isArray(images) && images.length > 0) {
      return images
        .map((item, idx) => {
          if (typeof item === 'string') {
            const cleanUrl = sanitizeMediaUrl(item);
            return cleanUrl ? { url: cleanUrl, name: `${alt} ${idx + 1}` } : null;
          }
          const cleanUrl = sanitizeMediaUrl(item?.url || item?.src || '');
          if (!cleanUrl) return null;
          return {
            url: cleanUrl,
            name: item?.name || item?.alt || `${alt} ${idx + 1}`,
          };
        })
        .filter(Boolean);
    }
    const singleUrl = sanitizeMediaUrl(src);
    if (!singleUrl) return [];
    return [{ url: singleUrl, name: alt }];
  }, [images, src, alt]);

  const safeStartIndex = Math.min(
    Math.max(0, Number(initialIndex) || 0),
    Math.max(0, normalizedImages.length - 1)
  );

  const [rawIndex, setRawIndex] = useState(safeStartIndex);
  const [zoomed, setZoomed] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState('');
  const [errorUrl, setErrorUrl] = useState('');

  const activeIndex = Math.min(
    Math.max(0, rawIndex),
    Math.max(0, normalizedImages.length - 1)
  );
  const currentItem = normalizedImages[activeIndex] || normalizedImages[0] || null;
  const currentUrl = currentItem?.url || '';
  const hasMultiple = normalizedImages.length > 1;
  const imgLoaded = loadedUrl === currentUrl || errorUrl === currentUrl;
  const imgError = errorUrl === currentUrl;

  const selectIndex = useCallback(
    (nextIdx) => {
      if (!normalizedImages.length) return;
      const wrapped =
        ((nextIdx % normalizedImages.length) + normalizedImages.length) % normalizedImages.length;
      setRawIndex(wrapped);
      setZoomed(false);
    },
    [normalizedImages.length]
  );

  const goPrev = useCallback(() => {
    if (!hasMultiple) return;
    selectIndex(activeIndex - 1);
  }, [activeIndex, hasMultiple, selectIndex]);

  const goNext = useCallback(() => {
    if (!hasMultiple) return;
    selectIndex(activeIndex + 1);
  }, [activeIndex, hasMultiple, selectIndex]);

  // Khóa cuộn nền chuẩn cho mọi thiết bị (kể cả khi mở chồng trên modal khác)
  useEffect(() => {
    if (!currentItem || typeof document === 'undefined') return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [currentItem]);

  // Phím tắt ESC / Mũi tên trái-phải
  useEffect(() => {
    if (!currentItem || typeof window === 'undefined') return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentItem, goNext, goPrev, onClose]);

  if (!currentItem || typeof document === 'undefined') return null;

  const isDataUrl = currentUrl.startsWith('data:');

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentItem.name || 'Xem ảnh phóng to'}
      onClick={() => onClose?.()}
      className="ios-backdrop-fade fixed inset-0 z-[220] w-screen h-[100dvh] bg-black/92 backdrop-blur-md flex flex-col select-none"
      style={{ height: '100dvh' }}
    >
      {/* THANH CÔNG CỤ TRÊN CÙNG — CỐ ĐỊNH SÁT MÉP TRÊN KHUNG NHÌN */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 w-full px-3 sm:px-5 py-3 safe-area-top flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 to-transparent text-white z-10"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {hasMultiple && (
            <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-black tracking-wide shrink-0">
              {activeIndex + 1} / {normalizedImages.length}
            </span>
          )}
          <span className="text-xs sm:text-sm font-semibold text-white/90 truncate">
            {currentItem.name || alt}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors"
            title={zoomed ? 'Thu gọn vừa màn hình' : 'Phóng to ảnh'}
          >
            {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
            <span className="hidden sm:inline">{zoomed ? 'Vừa khung' : 'Phóng to'}</span>
          </button>

          {!isDataUrl && (
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
              title="Mở ảnh gốc ở tab mới"
            >
              <ExternalLink size={16} />
            </a>
          )}

          <a
            href={currentUrl}
            download={currentItem.name || 'image.jpg'}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
            title="Tải ảnh về máy"
          >
            <Download size={16} />
          </a>

          <button
            type="button"
            onClick={() => onClose?.()}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/20 hover:bg-red-500 text-white transition-colors shadow-lg"
            title="Đóng (ESC)"
            aria-label="Đóng xem ảnh"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* VÙNG HIỂN THỊ ẢNH TRUNG TÂM — LUÔN CĂN GIỮA CHÍNH XÁC NGAY TẦM MẮT */}
      <div
        className={`flex-1 min-h-0 w-full relative flex p-2 sm:p-4 ${
          zoomed
            ? 'overflow-auto items-start justify-start sm:items-center sm:justify-center'
            : 'overflow-hidden items-center justify-center'
        }`}
      >
        {hasMultiple && !zoomed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-[#008B8B] border border-white/25 text-white flex items-center justify-center shadow-xl transition-colors"
            aria-label="Ảnh trước"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        {!imgLoaded && !imgError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 pointer-events-none text-white/75 z-0">
            <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-[#7FFFD4] animate-spin" />
          </div>
        )}

        {imgError ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 bg-white/10 border border-white/20 rounded-2xl px-6 py-5 text-center text-white space-y-2 max-w-sm"
          >
            <p className="text-sm font-bold">Không thể tải hình ảnh này</p>
            <p className="text-xs text-white/70">Đường dẫn ảnh có thể đã hết hạn hoặc mạng đang yếu.</p>
          </div>
        ) : (
          <img
            key={currentUrl}
            src={currentUrl}
            alt={currentItem.name || alt}
            onClick={(e) => {
              e.stopPropagation();
              setZoomed((z) => !z);
            }}
            onLoad={() => setLoadedUrl(currentUrl)}
            onError={() => setErrorUrl(currentUrl)}
            className={`relative z-10 rounded-xl shadow-2xl ${
              zoomed
                ? 'max-w-none w-[min(185vw,1600px)] h-auto object-contain cursor-zoom-out m-auto'
                : 'max-w-full max-h-full w-auto h-auto object-contain cursor-zoom-in'
            }`}
          />
        )}

        {hasMultiple && !zoomed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-black/60 hover:bg-[#008B8B] border border-white/25 text-white flex items-center justify-center shadow-xl transition-colors"
            aria-label="Ảnh kế tiếp"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      {/* DẢI THUMBNAIL CHUYỂN NHANH KHI CÓ NHIỀU ẢNH */}
      {hasMultiple && normalizedImages.length <= 12 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="shrink-0 w-full px-4 py-2.5 safe-area-bottom flex items-center justify-center gap-2 overflow-x-auto no-scrollbar bg-gradient-to-t from-black/75 to-transparent"
        >
          {normalizedImages.map((item, idx) => (
            <button
              key={`${item.url}-${idx}`}
              type="button"
              onClick={() => selectIndex(idx)}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                idx === activeIndex
                  ? 'border-[#7FFFD4] scale-105 shadow-lg'
                  : 'border-white/25 opacity-60 hover:opacity-100'
              }`}
              aria-label={`Xem ảnh ${idx + 1}`}
            >
              <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return createPortal(modal, document.body);
}
