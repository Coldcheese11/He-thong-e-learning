import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, X, ArrowRight, BellRing } from 'lucide-react';
import { supabase } from '../supabaseClient';
import {
  LIVE_SUBMISSION_CHANNEL,
  LIVE_SUBMISSION_DOM_EVENT,
  LIVE_SUBMISSION_STORAGE_KEY,
  formatDurationVN,
  playSubmissionChime,
  showDesktopSubmissionNotification,
} from '../utils/liveExamMonitor';

/**
 * Thành phần lắng nghe thời gian thực khi học sinh nộp bài thi (gắn toàn cục ở AdminLayout):
 *  - Lắng nghe qua 3 kênh song song (Supabase Realtime Broadcast + Postgres INSERT + localStorage cross-tab)
 *  - Hiện thẻ thông báo nổi trên màn hình giáo viên + phát âm báo nhẹ + đẩy thông báo ra màn hình máy tính (OS Desktop Notification)
 *  - Phát sự kiện DOM để trang Quản lý Điểm số / Theo dõi giờ kiểm tra tự cập nhật ngay lập tức
 */
export default function LiveExamMonitorToast() {
  const navigate = useNavigate();
  const [toasts, setToasts] = useState([]);
  const seenKeysRef = useRef(new Set());

  useEffect(() => {
    const pushAlert = (rawPayload) => {
      if (!rawPayload) return;
      const dedupeKey =
        rawPayload.attemptId
          ? `att-${rawPayload.attemptId}`
          : rawPayload.eventId ||
            `${rawPayload.examId}-${rawPayload.studentId}-${Math.floor(
              new Date(rawPayload.submittedAt || Date.now()).getTime() / 4000
            )}`;

      if (seenKeysRef.current.has(dedupeKey)) return;
      seenKeysRef.current.add(dedupeKey);
      if (seenKeysRef.current.size > 200) {
        const first = seenKeysRef.current.values().next().value;
        seenKeysRef.current.delete(first);
      }

      const toastItem = {
        key: dedupeKey,
        attemptId: rawPayload.attemptId || null,
        examId: rawPayload.examId || null,
        studentName: rawPayload.studentName || 'Học sinh',
        className: rawPayload.className || '',
        subjectName: rawPayload.subjectName || 'Môn thi',
        examTitle: rawPayload.examTitle || 'Bài kiểm tra',
        score: rawPayload.score,
        submittedAt: rawPayload.submittedAt || new Date().toISOString(),
        durationSeconds: rawPayload.durationSeconds ?? null,
        isLate: Boolean(rawPayload.isLate),
      };

      setToasts((prev) => [toastItem, ...prev].slice(0, 4));
      playSubmissionChime();

      showDesktopSubmissionNotification(toastItem, (clicked) => {
        if (clicked.examId) {
          navigate(`/admin/scores?examId=${clicked.examId}&tab=live`);
        } else {
          navigate('/admin/scores?tab=live');
        }
      });

      // Báo cho AdminScoreBoard tự refresh dữ liệu thời gian thực
      window.dispatchEvent(
        new CustomEvent(LIVE_SUBMISSION_DOM_EVENT, { detail: toastItem })
      );

      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.key !== dedupeKey));
      }, 11000);
    };

    // 1. Kênh Supabase Realtime Broadcast (siêu nhanh <300ms, không phụ thuộc cấu hình replication bảng)
    const broadcastChannel = supabase
      .channel(LIVE_SUBMISSION_CHANNEL)
      .on('broadcast', { event: 'student_submitted' }, ({ payload }) => {
        pushAlert(payload);
      })
      .subscribe();

    // 2. Kênh Supabase Postgres INSERT trên bảng student_attempts (dự phòng khi nộp từ thiết bị khác)
    const pgChannel = supabase
      .channel('onl-live-attempts-pg')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'student_attempts' },
        async (change) => {
          const row = change?.new;
          if (!row?.id) return;
          const meta = row.answers_json || {};
          let studentName = meta.studentName || '';
          let examTitle = meta.examTitle || '';
          let subjectName = meta.subjectName || '';

          if (!studentName && row.student_id) {
            const { data: u } = await supabase
              .from('users')
              .select('full_name')
              .eq('id', row.student_id)
              .maybeSingle();
            if (u?.full_name) studentName = u.full_name;
          }
          if (!examTitle && row.exam_id) {
            const { data: ex } = await supabase
              .from('exams')
              .select('title, subjects(name)')
              .eq('id', row.exam_id)
              .maybeSingle();
            if (ex) {
              examTitle = ex.title || '';
              subjectName = subjectName || ex.subjects?.name || '';
            }
          }

          pushAlert({
            attemptId: row.id,
            examId: row.exam_id,
            studentId: row.student_id,
            studentName: studentName || 'Học sinh',
            className: meta.className || '',
            subjectName: subjectName || 'Bài kiểm tra',
            examTitle: examTitle || 'Đề kiểm tra',
            score: row.total_score,
            submittedAt: row.end_time || new Date().toISOString(),
            durationSeconds: meta.durationSeconds ?? null,
            isLate: Boolean(meta.isLate),
          });
        }
      )
      .subscribe();

    // 3. Kênh cross-tab localStorage (hữu ích khi giáo viên mở 2 tab trên cùng 1 máy)
    const handleStorage = (e) => {
      if (e.key !== LIVE_SUBMISSION_STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        pushAlert(parsed);
      } catch {
        // ignore
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      supabase.removeChannel(broadcastChannel);
      supabase.removeChannel(pgChannel);
    };
  }, [navigate]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-20 right-4 z-[115] w-88 max-w-[92vw] space-y-2.5 pointer-events-none">
      {toasts.map((item) => {
        const submitTimeStr = new Date(item.submittedAt).toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        return (
          <div
            key={item.key}
            className="pointer-events-auto bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border-2 border-[#008B8B]/70 overflow-hidden animate-in fade-in slide-in-from-right-4"
          >
            <div className="bg-gradient-to-r from-[#006D5B] via-[#008B8B] to-[#20B2AA] px-3.5 py-2 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black tracking-wide">
                <BellRing size={14} className="text-[#7FFFD4] animate-bounce" />
                <span>HỌC SINH VỪA NỘP BÀI</span>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.key !== item.key))}
                className="p-0.5 rounded hover:bg-white/20 transition-colors"
                aria-label="Đóng thông báo"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-black text-sm text-[#255456] truncate flex items-center gap-1.5">
                    <CheckCircle2 size={15} className="text-[#008B8B] shrink-0" />
                    <span className="truncate">{item.studentName}</span>
                  </div>
                  <div className="text-xs text-[#367588] font-semibold mt-0.5 truncate">
                    {item.className ? `Lớp ${item.className} • ` : ''}
                    Môn {item.subjectName}
                  </div>
                  <div className="text-[11px] text-gray-500 truncate mt-0.5">
                    Đề: <strong className="text-[#255456]">{item.examTitle}</strong>
                  </div>
                </div>
                {item.score !== undefined && item.score !== null && (
                  <span className="px-2.5 py-1 rounded-xl bg-[#7FFFD4]/45 text-[#006D5B] font-black text-sm shrink-0">
                    {Number(item.score).toFixed(2)}đ
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#AFEEEE]/60 text-[11px]">
                <span className="inline-flex items-center gap-1 font-bold text-[#5F9EA0]">
                  <Clock size={12} className="text-[#008B8B]" />
                  Nộp lúc {submitTimeStr}
                  {item.durationSeconds ? ` (${formatDurationVN(item.durationSeconds)})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setToasts((prev) => prev.filter((t) => t.key !== item.key));
                    navigate(
                      item.examId
                        ? `/admin/scores?examId=${item.examId}&tab=live`
                        : '/admin/scores?tab=live'
                    );
                  }}
                  className="inline-flex items-center gap-1 text-[#008B8B] hover:text-[#006D5B] font-black"
                >
                  Theo dõi <ArrowRight size={12} />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
