import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  Copy,
  Check,
  Download,
  Printer,
  ExternalLink,
  Globe,
  Smartphone,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';

const CUSTOM_BASE_KEY = 'onl_qr_custom_base_url';

function getInitialBaseUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const saved = localStorage.getItem(CUSTOM_BASE_KEY);
    if (saved && /^https?:\/\//i.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // ignore storage errors
  }
  return window.location.origin.replace(/\/+$/, '');
}

function sanitizeFilename(name) {
  return String(name || 'lop-hoc')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'lop-hoc';
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function buildBrandedPosterDataUrl({ className, inviteCode, joinUrl }) {
  const qrPng = await QRCode.toDataURL(joinUrl, {
    width: 440,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#255456', light: '#FFFFFF' },
  });

  const qrImg = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrPng;
  });

  const W = 760;
  const H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Nền ngoài nhẹ
  ctx.fillStyle = '#F4FAFA';
  ctx.fillRect(0, 0, W, H);

  // Thẻ trắng bo góc
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#AFEEEE';
  ctx.stroke();

  // Header gradient Teal
  ctx.save();
  drawRoundedRect(ctx, 28, 28, W - 56, 178, 32);
  ctx.clip();
  const grad = ctx.createLinearGradient(28, 28, W - 28, 206);
  grad.addColorStop(0, '#255456');
  grad.addColorStop(0.55, '#007575');
  grad.addColorStop(1, '#20B2AA');
  ctx.fillStyle = grad;
  ctx.fillRect(28, 28, W - 56, 180);
  ctx.restore();

  // Brand title trong header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7FFFD4';
  ctx.font = '800 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('ONL-LEARNING • HỆ THỐNG HỌC & THI TRỰC TUYẾN', W / 2, 86);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText('QUÉT MÃ QR ĐỂ VÀO LỚP HỌC', W / 2, 138);

  ctx.fillStyle = '#AFEEEE';
  ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Quét bằng Camera điện thoại hoặc Zalo • Đăng nhập là vào thẳng lớp', W / 2, 174);

  // Tên lớp học
  ctx.fillStyle = '#255456';
  ctx.font = '900 32px "Segoe UI", Arial, sans-serif';
  const titleLines = wrapCanvasText(ctx, `Lớp: ${className}`, W - 120).slice(0, 2);
  let cursorY = 256;
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 40;
  }

  // Khung ảnh QR
  const qrSize = 400;
  const qrBoxX = (W - (qrSize + 36)) / 2;
  const qrBoxY = cursorY + 6;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrSize + 36, qrSize + 36, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#20B2AA';
  ctx.stroke();

  ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 18, qrSize, qrSize);

  // Pill Mã mời 6 ký tự
  const pillY = qrBoxY + qrSize + 60;
  drawRoundedRect(ctx, (W - 360) / 2, pillY, 360, 66, 18);
  ctx.fillStyle = '#E8F8F8';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#48D1CC';
  ctx.stroke();

  ctx.fillStyle = '#367588';
  ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MÃ LỚP DỰ PHÒNG', W / 2, pillY + 24);

  ctx.fillStyle = '#006D5B';
  ctx.font = '900 28px Consolas, "Courier New", monospace';
  ctx.fillText(inviteCode, W / 2, pillY + 54);

  // Hướng dẫn 3 bước
  const guideY = pillY + 96;
  ctx.fillStyle = '#255456';
  ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Bước 1: Quét mã QR  →  Bước 2: Đăng nhập / Đăng ký  →  Bước 3: Vào thẳng lớp!', W / 2, guideY);

  // Link nhỏ ở chân trang
  ctx.fillStyle = '#5F9EA0';
  ctx.font = '600 14px Consolas, "Courier New", monospace';
  const shortUrl = joinUrl.length > 68 ? `${joinUrl.slice(0, 65)}...` : joinUrl;
  ctx.fillText(shortUrl, W / 2, H - 52);

  return canvas.toDataURL('image/png');
}

export default function ClassQrModal({ classInfo, onClose }) {
  const [baseUrl, setBaseUrl] = useState(getInitialBaseUrl);
  const [showDomainEditor, setShowDomainEditor] = useState(false);
  const [domainInput, setDomainInput] = useState(getInitialBaseUrl);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [copiedType, setCopiedType] = useState(''); // 'link' | 'code' | ''
  const [exporting, setExporting] = useState(false);

  const inviteCode = String(classInfo?.invite_code || '').trim().toUpperCase();
  const className = classInfo?.name || 'Lớp học Onl-Learning';

  const joinUrl = useMemo(() => {
    const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!cleanBase || !inviteCode) return '';
    return `${cleanBase}/join/${encodeURIComponent(inviteCode)}`;
  }, [baseUrl, inviteCode]);

  const isLocalhostUrl = useMemo(
    () => /localhost|127\.0\.0\.1/i.test(baseUrl),
    [baseUrl]
  );

  // Đóng modal bằng phím Escape
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Sinh mã QR offline sắc nét mỗi khi link thay đổi
  useEffect(() => {
    if (!joinUrl) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const url = await QRCode.toDataURL(joinUrl, {
          width: 360,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#255456', light: '#FFFFFF' },
        });
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError('');
        }
      } catch (err) {
        if (!cancelled) {
          setQrError(err?.message || 'Không thể khởi tạo mã QR.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  const handleCopy = useCallback(async (text, type) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(''), 2200);
    } catch {
      alert('Không thể sao chép tự động. Vui lòng bôi đen và copy thủ công: ' + text);
    }
  }, []);

  const handleApplyDomain = (e) => {
    e.preventDefault();
    let next = domainInput.trim().replace(/\/+$/, '');
    if (!next) return;
    if (!/^https?:\/\//i.test(next)) {
      next = `http://${next}`;
    }
    setBaseUrl(next);
    setDomainInput(next);
    try {
      localStorage.setItem(CUSTOM_BASE_KEY, next);
    } catch {
      // ignore storage errors
    }
    setShowDomainEditor(false);
  };

  const handleResetDomain = () => {
    const origin = window.location.origin.replace(/\/+$/, '');
    setBaseUrl(origin);
    setDomainInput(origin);
    try {
      localStorage.removeItem(CUSTOM_BASE_KEY);
    } catch {
      // ignore
    }
  };

  const handleDownloadPoster = async () => {
    if (!joinUrl) return;
    setExporting(true);
    try {
      const posterDataUrl = await buildBrandedPosterDataUrl({
        className,
        inviteCode,
        joinUrl,
      });
      const link = document.createElement('a');
      link.href = posterDataUrl;
      link.download = `QR_Lop_${sanitizeFilename(className)}_${inviteCode}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert('Không thể xuất ảnh QR: ' + (err?.message || 'Lỗi tạo ảnh.'));
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPoster = async () => {
    if (!joinUrl) return;
    setExporting(true);
    try {
      const posterDataUrl = await buildBrandedPosterDataUrl({
        className,
        inviteCode,
        joinUrl,
      });
      const win = window.open('', '_blank', 'width=820,height=980');
      if (!win) {
        alert('Trình duyệt đã chặn cửa sổ in. Bạn hãy dùng nút "Tải ảnh QR (.PNG)" nhé!');
        return;
      }
      win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Mã QR Lớp ${className}</title>
  <style>
    body { margin: 0; padding: 20px; display: flex; justify-content: center; align-items: center; background: #fff; font-family: "Segoe UI", Arial, sans-serif; }
    img { max-width: 100%; max-height: 94vh; height: auto; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border-radius: 16px; }
    @media print { body { padding: 0; } img { box-shadow: none; max-height: 100vh; } }
  </style>
</head>
<body>
  <img src="${posterDataUrl}" alt="Mã QR Lớp ${className}" onload="setTimeout(() => window.print(), 250)" />
</body>
</html>`);
      win.document.close();
    } catch (err) {
      alert('Không thể mở hộp thoại in: ' + (err?.message || 'Lỗi trình duyệt.'));
    } finally {
      setExporting(false);
    }
  };

  if (!classInfo || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 w-screen h-[100dvh] z-[130] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
      style={{ height: '100dvh' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl border border-[#AFEEEE] my-auto">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] px-6 py-5 text-white flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 bg-white/15 text-[#7FFFD4] text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full">
              <QrCode size={13} /> Mã QR mời vào lớp học
            </span>
            <h3 className="text-xl font-black truncate">{className}</h3>
            <p className="text-xs text-[#AFEEEE]">
              Học sinh quét mã → Đăng nhập / Đăng ký → Tự động vào thẳng lớp!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors shrink-0"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 space-y-5 bg-[#F4FAFA]/60">
          {/* Thẻ QR trung tâm */}
          <div className="bg-white rounded-2xl border-2 border-[#48D1CC]/60 p-5 flex flex-col items-center text-center shadow-sm">
            {qrError ? (
              <div className="py-10 text-red-600 text-sm font-bold">{qrError}</div>
            ) : qrDataUrl ? (
              <div className="p-2.5 bg-white rounded-2xl border border-[#AFEEEE] shadow-inner">
                <img
                  src={qrDataUrl}
                  alt={`Mã QR lớp ${className}`}
                  className="w-56 h-56 sm:w-60 sm:h-60 object-contain"
                />
              </div>
            ) : (
              <div className="w-56 h-56 flex items-center justify-center text-sm text-[#008B8B] font-bold">
                Đang tạo mã QR...
              </div>
            )}

            {/* Mã lớp dự phòng */}
            <div className="mt-4 flex items-center gap-2 bg-[#F4FAFA] border border-[#AFEEEE] px-4 py-2 rounded-xl">
              <span className="text-xs font-bold text-[#367588] uppercase">Mã lớp:</span>
              <span className="font-mono font-black text-lg tracking-widest text-[#006D5B]">
                {inviteCode}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(inviteCode, 'code')}
                className="ml-1 p-1.5 rounded-lg bg-white border border-[#AFEEEE] hover:bg-[#AFEEEE]/40 text-[#007575] transition-colors"
                title="Sao chép mã lớp"
              >
                {copiedType === 'code' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              </button>
            </div>

            {/* Hướng dẫn ngắn */}
            <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-gray-500">
              <Smartphone size={14} className="text-[#008B8B] shrink-0" />
              <span>Quét bằng Camera điện thoại hoặc Zalo đều vào thẳng link đăng nhập lớp</span>
            </div>
          </div>

          {/* Ô hiển thị link đầy đủ + nút Copy */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase text-[#367588]">
                Đường link mời trực tiếp
              </label>
              <button
                type="button"
                onClick={() => setShowDomainEditor((v) => !v)}
                className="text-xs font-bold text-[#008B8B] hover:underline inline-flex items-center gap-1"
              >
                <Globe size={12} /> {showDomainEditor ? 'Ẩn chỉnh tên miền' : 'Đổi tên miền / IP LAN'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={joinUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-xs font-mono text-[#255456] outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopy(joinUrl, 'link')}
                className={`px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  copiedType === 'link'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#008B8B] hover:bg-[#006D5B] text-white'
                }`}
              >
                {copiedType === 'link' ? (
                  <>
                    <Check size={15} /> Đã copy
                  </>
                ) : (
                  <>
                    <Copy size={15} /> Copy Link
                  </>
                )}
              </button>
            </div>

            {/* Cảnh báo khi đang chạy localhost */}
            {isLocalhostUrl && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                <div>
                  Bạn đang chạy trên <strong>localhost</strong>. Để điện thoại học sinh quét được trong cùng mạng Wi-Fi, hãy bấm{' '}
                  <button
                    type="button"
                    onClick={() => setShowDomainEditor(true)}
                    className="font-black underline text-amber-900"
                  >
                    Đổi tên miền / IP LAN
                  </button>{' '}
                  (VD: <code className="bg-white/80 px-1 rounded">http://192.168.1.x:5173</code>) hoặc khi đưa web lên tên miền thật thì QR sẽ tự nhận tên miền đó!
                </div>
              </div>
            )}

            {/* Khung đổi tên miền / IP LAN */}
            {showDomainEditor && (
              <form
                onSubmit={handleApplyDomain}
                className="bg-white border border-[#48D1CC] rounded-xl p-3 space-y-2 shadow-xs"
              >
                <div className="text-xs font-bold text-[#255456]">
                  Nhập địa chỉ web hoặc IP mạng LAN của máy chủ:
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.target.value)}
                    placeholder="VD: https://onl-learning.vn hoặc http://192.168.1.15:5173"
                    className="flex-1 min-w-[200px] px-3 py-2 border border-[#5F9EA0]/40 rounded-lg text-xs font-mono outline-none focus:border-[#008B8B]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-[#008B8B] hover:bg-[#006D5B] text-white rounded-lg text-xs font-bold"
                  >
                    Áp dụng
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDomain}
                    className="px-3 py-2 bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 text-[#367588] border border-[#AFEEEE] rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    title="Khôi phục tên miền hiện tại"
                  >
                    <RotateCcw size={13} /> Mặc định
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* HÀNG NÚT HÀNH ĐỘNG CHÍNH */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <button
              type="button"
              disabled={exporting || !qrDataUrl}
              onClick={handleDownloadPoster}
              className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white font-bold text-xs py-3 px-4 rounded-xl shadow-sm disabled:opacity-50 transition-all"
            >
              <Download size={16} /> {exporting ? 'Đang xuất...' : 'Tải ảnh QR (.PNG)'}
            </button>

            <button
              type="button"
              disabled={exporting || !qrDataUrl}
              onClick={handlePrintPoster}
              className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#AFEEEE]/35 text-[#255456] border border-[#5F9EA0]/40 font-bold text-xs py-3 px-4 rounded-xl transition-colors"
            >
              <Printer size={16} className="text-[#008B8B]" /> In phiếu QR
            </button>

            <a
              href={joinUrl || '#'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 bg-[#7FFFD4]/25 hover:bg-[#7FFFD4]/45 text-[#006D5B] border border-[#20B2AA]/40 font-bold text-xs py-3 px-4 rounded-xl transition-colors"
            >
              <ExternalLink size={15} /> Mở thử link
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
