import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WifiOff, Wifi, CloudUpload, CheckCircle2, X } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { isValidUuid } from '../utils/schoolMeta';

const PENDING_SUBMISSIONS_KEY = 'onl_pending_exam_submissions_v1';

function readPendingSubmissions() {
  try {
    const raw = localStorage.getItem(PENDING_SUBMISSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePendingSubmissions(list) {
  try {
    if (!list || list.length === 0) {
      localStorage.removeItem(PENDING_SUBMISSIONS_KEY);
    } else {
      localStorage.setItem(PENDING_SUBMISSIONS_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore
  }
}

/**
 * Thanh theo dõi trạng thái kết nối toàn cục:
 *  - Hiển thị cảnh báo ngay lập tức khi học sinh / giáo viên bị rớt mạng.
 *  - Khi có mạng trở lại (hoặc vừa mở lại trang), TỰ ĐỘNG đồng bộ lại các bài thi
 *    từng bị nộp hụt lúc mất mạng (lưu trong onl_pending_exam_submissions_v1) lên Supabase.
 */
export default function NetworkStatusBanner() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(() => readPendingSubmissions().length);
  const [syncNotice, setSyncNotice] = useState('');
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);

  const flushPendingSubmissions = useCallback(async (showReconnectedMsg = false) => {
    if (syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const pending = readPendingSubmissions();
    setPendingCount(pending.length);
    if (pending.length === 0) {
      if (showReconnectedMsg) {
        setSyncNotice('Đã kết nối lại Internet ổn định!');
        setTimeout(() => setSyncNotice(''), 4000);
      }
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    const remaining = [];
    let syncedCount = 0;

    for (const item of pending) {
      if (!item?.payload) continue;
      // Chuẩn hóa student_id nếu là bản lưu cũ chứa chuỗi 'guest_...' (không phải UUID)
      const sanitizedPayload = {
        ...item.payload,
        student_id: isValidUuid(item.payload.student_id) ? item.payload.student_id : null,
      };
      try {
        const { error } = await supabase.from('student_attempts').insert([sanitizedPayload]);
        if (error) {
          const code = String(error.code || '');
          const isPermanentDbError =
            code === '22P02' || code === '23502' || code === '23503' || code === '42703';
          // Chỉ giữ lại hàng đợi khi thật sự lỗi mạng / máy chủ tạm thời; bỏ qua lỗi schema cố định
          if (!isPermanentDbError) {
            remaining.push({ ...item, payload: sanitizedPayload });
          }
        } else {
          syncedCount += 1;
        }
      } catch {
        remaining.push({ ...item, payload: sanitizedPayload });
      }
    }

    writePendingSubmissions(remaining);
    setPendingCount(remaining.length);
    setSyncing(false);
    syncingRef.current = false;

    if (syncedCount > 0) {
      setSyncNotice(
        `Đã có mạng trở lại và tự động đồng bộ thành công ${syncedCount} bài thi nộp trong lúc rớt mạng!`
      );
      setTimeout(() => setSyncNotice(''), 7000);
    }
  }, []);

  useEffect(() => {
    // Kiểm tra và đồng bộ ngay các bài nộp dự phòng (nếu có từ phiên rớt mạng trước)
    const initTimer = setTimeout(() => {
      flushPendingSubmissions(false);
    }, 0);

    const handleOffline = () => {
      setIsOnline(false);
      setPendingCount(readPendingSubmissions().length);
    };
    const handleOnline = () => {
      setIsOnline(true);
      flushPendingSubmissions(true);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [flushPendingSubmissions]);

  if (!isOnline) {
    return (
      <div className="fixed top-0 inset-x-0 z-[120] bg-amber-600 text-white px-4 py-2.5 shadow-lg">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm font-bold text-center">
          <WifiOff size={16} className="shrink-0 animate-pulse" />
          <span>
            Mất kết nối Internet! Bạn vẫn có thể tiếp tục làm bài — đáp án đang được tự động lưu an toàn trên máy và sẽ tự đồng bộ khi có mạng trở lại.
          </span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-black">
              {pendingCount} bài chờ đồng bộ
            </span>
          )}
        </div>
      </div>
    );
  }

  if (syncing) {
    return (
      <div className="fixed top-3 right-3 z-[120] bg-[#255456] text-white px-4 py-2.5 rounded-2xl shadow-xl border border-[#7FFFD4]/40 flex items-center gap-2 text-xs font-bold">
        <CloudUpload size={16} className="text-[#7FFFD4] animate-bounce" />
        <span>Đang đồng bộ lại bài thi đã lưu trên máy...</span>
      </div>
    );
  }

  if (syncNotice) {
    return (
      <div className="fixed top-3 right-3 z-[120] bg-[#006D5B] text-white px-4 py-2.5 rounded-2xl shadow-xl border border-[#7FFFD4]/50 flex items-center gap-2 text-xs font-bold max-w-md">
        <CheckCircle2 size={16} className="text-[#7FFFD4] shrink-0" />
        <span className="flex-1">{syncNotice}</span>
        <button
          type="button"
          onClick={() => setSyncNotice('')}
          className="p-0.5 rounded hover:bg-white/15"
          aria-label="Đóng thông báo"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <div className="fixed bottom-4 right-4 z-[120] bg-white border-2 border-[#008B8B] text-[#255456] px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold">
        <Wifi size={16} className="text-[#008B8B]" />
        <span>Còn {pendingCount} bài thi lưu tạm chưa gửi lên máy chủ</span>
        <button
          type="button"
          onClick={() => flushPendingSubmissions(true)}
          className="px-3 py-1 rounded-lg bg-[#008B8B] hover:bg-[#006D5B] text-white font-black transition-colors"
        >
          Gửi ngay
        </button>
      </div>
    );
  }

  return null;
}
