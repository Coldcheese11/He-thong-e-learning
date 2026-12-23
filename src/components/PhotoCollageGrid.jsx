import React from 'react';
import { X, ZoomIn } from 'lucide-react';
import { sanitizeMediaUrl } from '../utils/urlSanitizer';

/**
 * Bố cục ghép ảnh nghệ thuật chuẩn tạp chí / iOS / Facebook (Editorial Collage):
 * - KHÔNG BAO GIỜ tạo khoảng đen trống / viền thừa hay ô khuyết khi số ảnh lẻ (1, 2, 3, 4, 5+).
 * - 1 ảnh: Tràn khung gọn đẹp full-bleed (không còn viền đen 2 bên).
 * - 2 ảnh: Chia bất đối xứng nghệ thuật (58% / 42% trên màn hình vừa & lớn, 2 cột đều trên điện thoại).
 * - 3 ảnh: 1 ảnh Hero lớn bên trái (chiếm 60% chiều ngang, trọn chiều cao) + 2 ảnh xếp chồng cân đối bên phải.
 * - 4 ảnh: 1 ảnh Hero rộng phía trên + 3 ảnh nhịp điệu phía dưới (thoát khỏi kiểu 2+2 thô cứng).
 * - 5+ ảnh: 2 ảnh nổi bật hàng trên + 3 ảnh cân đối hàng dưới; ảnh thứ 5 hiện lớp kính mờ "+N" nếu còn thêm ảnh.
 */
export default function PhotoCollageGrid({
  images = [],
  onImageClick,
  onRemove,
  compact = false,
  className = '',
}) {
  const items = (images || [])
    .map((img, idx) => {
      const rawUrl = typeof img === 'string' ? img : img?.url || img?.previewUrl || img?.src || '';
      const url = sanitizeMediaUrl(rawUrl);
      if (!url) return null;
      return {
        id: (typeof img === 'object' && img?.id) || `img-${idx}`,
        url,
        name: (typeof img === 'object' && (img?.name || img?.alt)) || `Ảnh ${idx + 1}`,
      };
    })
    .filter(Boolean);

  if (items.length === 0) return null;

  const count = items.length;
  const visibleCount = Math.min(count, 5);
  const extraCount = count - visibleCount;

  const renderTile = (item, idx, tileClass = '', { showMoreBadge = false } = {}) => (
    <div
      key={item.id}
      role="button"
      tabIndex={0}
      onClick={() => onImageClick?.(idx, items)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onImageClick?.(idx, items);
        }
      }}
      className={`group relative overflow-hidden cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#40E0D0] ${tileClass}`}
    >
      <img
        src={item.url}
        alt={item.name}
        loading="lazy"
        decoding="async"
        className="block w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
      />

      {/* Lớp ánh sáng chuyển sắc tinh tế khi rê chuột */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

      {/* Nút xóa (dành cho chế độ xem trước trước khi đăng bài) */}
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item.id, idx);
          }}
          className="absolute top-2 right-2 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-red-500 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-md transition-colors"
          title="Gỡ ảnh này"
          aria-label="Gỡ ảnh"
        >
          <X size={13} />
        </button>
      )}

      {/* Lớp phủ kính mờ +N khi có nhiều hơn 5 ảnh */}
      {showMoreBadge && extraCount > 0 ? (
        <div className="absolute inset-0 z-10 bg-black/45 backdrop-blur-md flex flex-col items-center justify-center text-white transition-colors group-hover:bg-black/35">
          <span className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-md">
            +{extraCount}
          </span>
          <span className="text-[11px] font-bold text-white/90 mt-0.5">Xem tất cả ảnh</span>
        </div>
      ) : (
        !onRemove && (
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <ZoomIn size={12} /> Xem ảnh
          </span>
        )
      )}
    </div>
  );

  // 1 ẢNH — Tràn khung trọn vẹn, không có dải nền đen hay viền thừa hai bên
  if (count === 1) {
    return (
      <div
        className={`rounded-2xl overflow-hidden shadow-xs ring-1 ring-[#AFEEEE]/60 ${className}`}
      >
        {renderTile(
          items[0],
          0,
          compact ? 'w-full h-56 sm:h-64' : 'w-full aspect-[16/11] sm:aspect-[16/10] max-h-[480px]'
        )}
      </div>
    );
  }

  // 2 ẢNH — Bố cục tạp chí bất đối xứng 7:5 đầy nghệ thuật (trên mobile cân đối 1:1)
  if (count === 2) {
    return (
      <div
        className={`grid grid-cols-2 sm:grid-cols-12 gap-1.5 rounded-2xl overflow-hidden shadow-xs ring-1 ring-[#AFEEEE]/60 ${
          compact ? 'h-48 sm:h-56' : 'h-[250px] sm:h-[340px]'
        } ${className}`}
      >
        {renderTile(items[0], 0, 'sm:col-span-7 h-full')}
        {renderTile(items[1], 1, 'sm:col-span-5 h-full')}
      </div>
    );
  }

  // 3 ẢNH — 1 ảnh Hero đứng lớn bên trái + 2 ảnh xếp tầng bên phải (0 khoảng trống)
  if (count === 3) {
    return (
      <div
        className={`grid grid-cols-12 grid-rows-2 gap-1.5 rounded-2xl overflow-hidden shadow-xs ring-1 ring-[#AFEEEE]/60 ${
          compact ? 'h-56 sm:h-64' : 'h-[300px] sm:h-[390px]'
        } ${className}`}
      >
        {renderTile(items[0], 0, 'col-span-7 row-span-2 h-full')}
        {renderTile(items[1], 1, 'col-span-5 row-span-1 h-full')}
        {renderTile(items[2], 2, 'col-span-5 row-span-1 h-full')}
      </div>
    );
  }

  // 4 ẢNH — 1 ảnh Hero ngang nổi bật hàng trên + 3 ảnh đều nhau hàng dưới (không bị 2+2 cứng nhắc)
  if (count === 4) {
    return (
      <div
        className={`flex flex-col gap-1.5 rounded-2xl overflow-hidden shadow-xs ring-1 ring-[#AFEEEE]/60 ${className}`}
      >
        {renderTile(items[0], 0, compact ? 'w-full h-40 sm:h-48' : 'w-full h-[215px] sm:h-[275px]')}
        <div
          className={`grid grid-cols-3 gap-1.5 ${
            compact ? 'h-24 sm:h-28' : 'h-[115px] sm:h-[155px]'
          }`}
        >
          {renderTile(items[1], 1, 'h-full')}
          {renderTile(items[2], 2, 'h-full')}
          {renderTile(items[3], 3, 'h-full')}
        </div>
      </div>
    );
  }

  // 5+ ẢNH — Mosaic nghệ thuật: 2 ảnh lớn hàng trên + 3 ảnh nhịp điệu hàng dưới (ảnh cuối phủ kính +N)
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-2xl overflow-hidden shadow-xs ring-1 ring-[#AFEEEE]/60 ${className}`}
    >
      <div
        className={`grid grid-cols-12 gap-1.5 ${
          compact ? 'h-36 sm:h-44' : 'h-[185px] sm:h-[240px]'
        }`}
      >
        {renderTile(items[0], 0, 'col-span-7 h-full')}
        {renderTile(items[1], 1, 'col-span-5 h-full')}
      </div>
      <div
        className={`grid grid-cols-3 gap-1.5 ${
          compact ? 'h-24 sm:h-28' : 'h-[115px] sm:h-[150px]'
        }`}
      >
        {renderTile(items[2], 2, 'h-full')}
        {renderTile(items[3], 3, 'h-full')}
        {renderTile(items[4], 4, 'h-full', { showMoreBadge: extraCount > 0 })}
      </div>
    </div>
  );
}
