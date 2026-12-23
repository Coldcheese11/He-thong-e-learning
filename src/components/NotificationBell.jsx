import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  MessageSquare,
  Heart,
  FileText,
  BookOpen,
  Video,
  CheckCircle2,
  Users,
  CheckCheck,
  X,
  LogIn,
  Star,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import {
  NOTIFY_EVENT,
  fetchNotificationsForUser,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  formatRelativeTime,
} from '../utils/notifications';

function getNotificationIcon(type) {
  switch (type) {
    case 'post_comment':
    case 'comment_reply':
      return { Icon: MessageSquare, cls: 'bg-[#AFEEEE]/55 text-[#008B8B]' };
    case 'post_like':
      return { Icon: Heart, cls: 'bg-rose-50 text-rose-500' };
    case 'new_exam':
      return { Icon: FileText, cls: 'bg-amber-50 text-amber-600' };
    case 'new_assignment':
      return { Icon: BookOpen, cls: 'bg-[#7FFFD4]/35 text-[#006D5B]' };
    case 'new_lesson':
      return { Icon: Video, cls: 'bg-[#ADD8E6]/50 text-[#255456]' };
    case 'submission':
      return { Icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600' };
    case 'class_comment':
      return { Icon: Users, cls: 'bg-[#AFEEEE]/55 text-[#367588]' };
    case 'teacher_review':
      return { Icon: Star, cls: 'bg-amber-50 text-amber-500' };
    default:
      return { Icon: Bell, cls: 'bg-[#AFEEEE]/55 text-[#008B8B]' };
  }
}

export default function NotificationBell({ align = 'right', showToastPopup = true }) {
  const navigate = useNavigate();
  const [userId, setUserId] = useState(() => localStorage.getItem('user_id'));
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [liveToast, setLiveToast] = useState(null);

  const containerRef = useRef(null);
  const seenIdsRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const initialLoadedRef = useRef(false);
  const lastSyncedAtRef = useRef(0);

  const showToast = useCallback((notif) => {
    setLiveToast(notif);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setLiveToast(null), 5000);
  }, []);

  const loadNotifications = useCallback(
    async (silent = false) => {
      const uid = localStorage.getItem('user_id');
      if (!uid) {
        setItems([]);
        seenIdsRef.current = new Set();
        initialLoadedRef.current = false;
        return;
      }

      if (!silent) setLoading(true);
      const res = await fetchNotificationsForUser(uid, 35);
      lastSyncedAtRef.current = Date.now();
      setItems(res.items);
      if (!silent) setLoading(false);

      if (initialLoadedRef.current) {
        const newestUnread = res.items.find(
          (n) => !n.is_read && !seenIdsRef.current.has(String(n.id))
        );
        if (newestUnread) {
          showToast(newestUnread);
        }
      }
      seenIdsRef.current = new Set(res.items.map((n) => String(n.id)));
      initialLoadedRef.current = true;
    },
    [showToast]
  );

  // Theo dõi thay đổi đăng nhập/đăng xuất
  useEffect(() => {
    const onAuthChange = () => {
      const nextId = localStorage.getItem('user_id');
      setUserId(nextId);
      setOpen(false);
      initialLoadedRef.current = false;
      seenIdsRef.current = new Set();
    };
    window.addEventListener('onl-auth-updated', onAuthChange);
    window.addEventListener('storage', onAuthChange);
    return () => {
      window.removeEventListener('onl-auth-updated', onAuthChange);
      window.removeEventListener('storage', onAuthChange);
    };
  }, []);

  // Tải thông báo + đăng ký 1 kênh Realtime duy nhất + tối ưu chống nghẽn DB ở tải lớn (1.000+ CCU)
  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    let realtimeConnected = false;

    const initialFetch = async () => {
      const res = await fetchNotificationsForUser(userId, 35);
      if (!active) return;
      lastSyncedAtRef.current = Date.now();
      setItems(res.items);
      seenIdsRef.current = new Set(res.items.map((n) => String(n.id)));
      initialLoadedRef.current = true;
    };
    initialFetch();

    const onLocalUpdate = () => loadNotifications(true);
    window.addEventListener(NOTIFY_EVENT, onLocalUpdate);

    // Chỉ instance chính (showToastPopup=true) mở 1 kênh Realtime duy nhất và quản lý đồng bộ nền
    // Tránh chạy trùng 2 vòng polling trên bản desktop/mobile (giảm >95% truy vấn DB khi đông người)
    let channel = null;
    let pollInterval = null;
    let handleVisibility = null;

    if (showToastPopup) {
      try {
        const uniqueTopic = `notif-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        channel = supabase
          .channel(uniqueTopic)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notifications',
              filter: `recipient_id=eq.${userId}`,
            },
            (payload) => {
              const incoming = payload?.new;
              if (!incoming) return;
              lastSyncedAtRef.current = Date.now();
              const mapped = { ...incoming, source: 'supabase' };
              setItems((prev) => {
                if (prev.some((n) => String(n.id) === String(mapped.id))) return prev;
                return [mapped, ...prev].slice(0, 35);
              });
              if (!seenIdsRef.current.has(String(mapped.id))) {
                seenIdsRef.current.add(String(mapped.id));
                showToast(mapped);
              }
              // Đồng bộ sang các chuông phụ (mobile/desktop) mà không cần mở thêm kênh Realtime
              window.dispatchEvent(new Event(NOTIFY_EVENT));
            }
          )
          .subscribe((status) => {
            realtimeConnected = status === 'SUBSCRIBED';
          });
      } catch (err) {
        console.warn('Không thể đăng ký Realtime thông báo:', err);
      }

      // Khi Realtime đã hoạt động ổn định -> chỉ đồng bộ dự phòng mỗi 3 phút (và bỏ qua nếu tab đang ẩn)
      // Khi Realtime chưa kết nối -> đồng bộ dự phòng mỗi 60 giây khi tab đang mở
      pollInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        const minGap = realtimeConnected ? 180000 : 60000;
        if (Date.now() - lastSyncedAtRef.current < minGap) return;
        loadNotifications(true);
      }, 30000);

      handleVisibility = () => {
        if (document.hidden) return;
        if (Date.now() - lastSyncedAtRef.current >= 45000) {
          loadNotifications(true);
        }
      };
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      active = false;
      window.removeEventListener(NOTIFY_EVENT, onLocalUpdate);
      if (pollInterval) clearInterval(pollInterval);
      if (handleVisibility) document.removeEventListener('visibilitychange', handleVisibility);
      if (channel) {
        supabase.removeChannel(channel).catch(() => {});
      }
    };
  }, [userId, loadNotifications, showToast, showToastPopup]);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const unreadCount = items.filter((n) => !n.is_read).length;
  const visibleItems = filter === 'unread' ? items.filter((n) => !n.is_read) : items;

  const handleOpenItem = async (notif) => {
    if (!notif.is_read) {
      setItems((prev) =>
        prev.map((n) => (String(n.id) === String(notif.id) ? { ...n, is_read: true } : n))
      );
      await markNotificationRead(notif);
    }
    setOpen(false);
    setLiveToast(null);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    if (!userId || unreadCount === 0) return;
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await markAllNotificationsRead(userId);
  };

  const handleDelete = async (e, notif) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((n) => String(n.id) !== String(notif.id)));
    await deleteNotification(notif);
  };

  return (
    <>
      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next && userId) loadNotifications(true);
          }}
          className={`relative inline-flex items-center justify-center p-2 rounded-xl border transition-all shrink-0 ${
            open
              ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
              : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE] hover:border-[#008B8B] hover:bg-[#AFEEEE]/35 hover:text-[#007575]'
          }`}
          title={userId ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo tài khoản'}
          aria-label="Mở thanh thông báo"
        >
          <Bell size={18} />
          {userId && unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center border-2 border-white shadow-sm leading-none">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* THANH DROPDOWN THÔNG BÁO */}
        {open && (
          <div
            className={`absolute mt-2 w-80 sm:w-96 max-w-[92vw] bg-white rounded-2xl shadow-2xl border border-[#48D1CC]/70 overflow-hidden z-[90] ${
              align === 'left' ? 'left-0' : 'right-0'
            }`}
          >
            {/* Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell size={16} className="text-[#7FFFD4]" />
                <h3 className="font-black text-sm">Thông Báo</h3>
                {userId && unreadCount > 0 && (
                  <span className="text-[10px] font-black bg-[#7FFFD4] text-[#255456] px-2 py-0.5 rounded-full">
                    {unreadCount} mới
                  </span>
                )}
              </div>
              {userId && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#AFEEEE] hover:text-white transition-colors"
                  title="Đánh dấu tất cả là đã đọc"
                >
                  <CheckCheck size={14} /> Đọc hết
                </button>
              )}
            </div>

            {!userId ? (
              <div className="p-7 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#AFEEEE]/50 text-[#008B8B] flex items-center justify-center mx-auto">
                  <Bell size={24} />
                </div>
                <p className="text-sm font-bold text-[#255456]">
                  Đăng nhập để nhận thông báo cá nhân
                </p>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Nhận thông báo ngay khi có người trả lời bình luận cộng đồng, giáo viên đăng bài giảng mới hoặc giao đề thi mới trong lớp.
                </p>
                <Link
                  to="/auth"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 bg-[#008B8B] hover:bg-[#006D5B] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors"
                >
                  <LogIn size={14} /> Đăng nhập ngay
                </Link>
              </div>
            ) : (
              <>
                {/* Bộ lọc Tất cả / Chưa đọc */}
                <div className="px-3 py-2 bg-[#F4FAFA] border-b border-[#AFEEEE]/70 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                      filter === 'all'
                        ? 'bg-[#008B8B] text-white'
                        : 'text-[#367588] hover:bg-[#AFEEEE]/40'
                    }`}
                  >
                    Tất cả ({items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('unread')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                      filter === 'unread'
                        ? 'bg-[#008B8B] text-white'
                        : 'text-[#367588] hover:bg-[#AFEEEE]/40'
                    }`}
                  >
                    Chưa đọc ({unreadCount})
                  </button>
                </div>

                {/* Danh sách thông báo */}
                <div className="max-h-[380px] overflow-y-auto custom-scrollbar divide-y divide-gray-100">
                  {loading && items.length === 0 ? (
                    <div className="p-8 text-center text-xs font-bold text-[#008B8B]">
                      Đang tải thông báo...
                    </div>
                  ) : visibleItems.length === 0 ? (
                    <div className="p-9 text-center space-y-2">
                      <Bell size={32} className="mx-auto text-[#5F9EA0]/45" />
                      <p className="text-xs font-semibold text-gray-500">
                        {filter === 'unread'
                          ? 'Bạn đã đọc hết tất cả thông báo!'
                          : 'Chưa có thông báo nào. Khi có bài mới hoặc người trả lời bình luận, thông báo sẽ hiện ở đây.'}
                      </p>
                    </div>
                  ) : (
                    visibleItems.map((notif) => {
                      const { Icon, cls } = getNotificationIcon(notif.type);
                      return (
                        <div
                          key={notif.id}
                          onClick={() => handleOpenItem(notif)}
                          className={`group px-4 py-3 flex items-start gap-3 cursor-pointer transition-colors relative ${
                            notif.is_read
                              ? 'bg-white hover:bg-[#F4FAFA]'
                              : 'bg-[#AFEEEE]/25 hover:bg-[#AFEEEE]/40'
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${cls}`}>
                            <Icon size={16} />
                          </div>
                          <div className="flex-1 min-w-0 pr-4">
                            <div className="text-xs font-black text-[#255456] leading-snug">
                              {notif.title}
                            </div>
                            <p className="text-xs text-gray-600 leading-relaxed line-clamp-2 mt-0.5">
                              {notif.message}
                            </p>
                            <div className="text-[10px] font-semibold text-[#5F9EA0] mt-1">
                              {formatRelativeTime(notif.created_at)}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            {!notif.is_read && (
                              <span className="w-2 h-2 rounded-full bg-[#008B8B] mt-1" />
                            )}
                            <button
                              type="button"
                              onClick={(e) => handleDelete(e, notif)}
                              className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Xóa thông báo"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* TOAST NỔI GÓC DƯỚI PHẢI KHI CÓ THÔNG BÁO MỚI ĐẾN REALTIME (PORTAL ĐỂ KHÔNG BỊ BẪY BỞI BACKDROP-BLUR CỦA HEADER) */}
      {showToastPopup &&
        liveToast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => handleOpenItem(liveToast)}
            className="fixed bottom-4 right-4 z-[160] w-80 max-w-[90vw] bg-white border-2 border-[#008B8B] rounded-2xl shadow-2xl p-3.5 flex items-start gap-3 cursor-pointer hover:bg-[#F4FAFA] transition-all"
          >
            <div className="w-9 h-9 rounded-xl bg-[#008B8B] text-white flex items-center justify-center shrink-0">
              <Bell size={17} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-black uppercase text-[#008B8B] tracking-wider">
                Thông báo mới
              </div>
              <div className="text-xs font-bold text-[#255456] line-clamp-1 mt-0.5">
                {liveToast.title}
              </div>
              <div className="text-xs text-gray-600 line-clamp-2 mt-0.5">{liveToast.message}</div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLiveToast(null);
              }}
              className="text-gray-400 hover:text-red-500 p-1 shrink-0"
              aria-label="Đóng thông báo"
            >
              <X size={14} />
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
