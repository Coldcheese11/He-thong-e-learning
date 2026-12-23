import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Users,
  ChevronUp,
  ChevronDown,
  GraduationCap,
  BookOpen,
  Eye,
  Radio,
  WifiOff,
} from 'lucide-react';
import { supabase } from '../supabaseClient';

const GUEST_KEY_STORAGE = 'onl_presence_guest_key';
const PRESENCE_TOPIC = 'onl-learning-presence';

function getPresenceIdentity() {
  const userId = localStorage.getItem('user_id');
  if (userId) {
    return {
      key: `user_${userId}`,
      userId,
      name: localStorage.getItem('user_name') || 'Thành viên',
      role: localStorage.getItem('user_role') || 'student',
    };
  }
  let guestKey = sessionStorage.getItem(GUEST_KEY_STORAGE);
  if (!guestKey) {
    guestKey = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(GUEST_KEY_STORAGE, guestKey);
  }
  return {
    key: guestKey,
    userId: null,
    name: 'Khách tham quan',
    role: 'guest',
  };
}

function getPageLabel(pathname) {
  if (pathname === '/') return 'Trang Chủ';
  if (pathname.startsWith('/courses')) return 'Khóa Học';
  if (pathname.startsWith('/exams')) return 'Luyện Đề';
  if (pathname.startsWith('/my-classes') || pathname.startsWith('/classroom')) return 'Lớp Học';
  if (pathname.startsWith('/community')) return 'Cộng Đồng';
  if (pathname.startsWith('/teachers')) return 'Hồ Sơ Giáo Viên';
  if (pathname.startsWith('/admin')) return 'Cổng Giáo Viên';
  if (pathname.startsWith('/super-admin')) return 'SuperAdmin';
  if (pathname.startsWith('/auth')) return 'Đăng Nhập';
  if (pathname.startsWith('/profile')) return 'Hồ Sơ Cá Nhân';
  return 'Onl-Learning';
}

function buildDefaultSnapshot(pathname) {
  const me = getPresenceIdentity();
  return {
    connected: false,
    stats: {
      total: 1,
      students: me.role === 'student' ? 1 : 0,
      teachers: me.role === 'teacher' || me.role === 'super_admin' ? 1 : 0,
      guests: me.role === 'guest' ? 1 : 0,
      members:
        me.role !== 'guest'
          ? [{ name: me.name, role: me.role, page: getPageLabel(pathname) }]
          : [],
    },
  };
}

// =========================================================================
// SINGLETON QUẢN LÝ PRESENCE (TỐI ƯU 1.000+ CCU: THROTTLE + NGỦ KHI TAB ẨN)
// =========================================================================
const presenceListeners = new Set();
let sharedChannel = null;
let sharedKey = null;
let sharedConnected = false;
let sharedSubscribed = false;
let teardownTimer = null;
let hiddenSleepTimer = null;
let computeThrottleTimer = null;
let lastComputeAt = 0;
let trackThrottleTimer = null;
let lastTrackAt = 0;
let lastTrackedPage = '';
let setupPromise = null;
let currentPageLabel = 'Onl-Learning';
let latestStats = buildDefaultSnapshot('/').stats;

function emitSnapshot() {
  const snapshot = { connected: sharedConnected, stats: latestStats };
  for (const fn of presenceListeners) {
    try {
      fn(snapshot);
    } catch {
      // Bỏ qua lỗi listener
    }
  }
}

function runComputeStats(channel) {
  lastComputeAt = Date.now();
  try {
    const state = channel.presenceState() || {};
    const entries = Object.values(state);

    let students = 0;
    let teachers = 0;
    let guests = 0;
    const members = [];

    for (const metas of entries) {
      if (!Array.isArray(metas) || metas.length === 0) continue;
      const latest = metas[metas.length - 1];
      const role = latest?.role || 'guest';
      if (role === 'student') {
        students += 1;
        if (members.length < 6) {
          members.push({ name: latest.name || 'Học sinh', role, page: latest.page || '' });
        }
      } else if (role === 'teacher' || role === 'super_admin') {
        teachers += 1;
        if (members.length < 6) {
          members.push({ name: latest.name || 'Giáo viên', role, page: latest.page || '' });
        }
      } else {
        guests += 1;
      }
    }

    latestStats = {
      total: Math.max(1, entries.length),
      students,
      teachers,
      guests,
      members,
    };
    emitSnapshot();
  } catch {
    // Bỏ qua nếu kênh đang đóng
  }
}

// Gom nhóm cập nhật tối đa 1 lần / 1.2 giây để tránh lag UI khi hàng trăm học sinh vào cùng lúc
function computeStatsFromChannel(channel) {
  if (!channel) return;
  const elapsed = Date.now() - lastComputeAt;
  if (elapsed >= 1200) {
    if (computeThrottleTimer) {
      clearTimeout(computeThrottleTimer);
      computeThrottleTimer = null;
    }
    runComputeStats(channel);
    return;
  }
  if (!computeThrottleTimer) {
    computeThrottleTimer = setTimeout(() => {
      computeThrottleTimer = null;
      if (sharedChannel === channel) {
        runComputeStats(channel);
      }
    }, 1200 - elapsed);
  }
}

function sendTrackPayload() {
  if (!sharedChannel || !sharedSubscribed) return;
  lastTrackAt = Date.now();
  lastTrackedPage = currentPageLabel;
  try {
    const idInfo = getPresenceIdentity();
    sharedChannel
      .track({
        user_id: idInfo.userId,
        name: idInfo.name,
        role: idInfo.role,
        page: currentPageLabel,
        online_at: new Date().toISOString(),
      })
      .catch(() => {});
  } catch {
    // Bỏ qua
  }
}

// Giãn tần suất gửi Presence track (>= 10 giây khi đổi trang) để tránh bão gói tin O(N^2) ở 1.000 CCU
function trackCurrentPresence(force = false) {
  if (!sharedChannel || !sharedSubscribed) return;
  if (!force && lastTrackedPage === currentPageLabel && lastTrackAt > 0) return;

  const elapsed = Date.now() - lastTrackAt;
  if (force || elapsed >= 10000) {
    if (trackThrottleTimer) {
      clearTimeout(trackThrottleTimer);
      trackThrottleTimer = null;
    }
    sendTrackPayload();
    return;
  }
  if (!trackThrottleTimer) {
    trackThrottleTimer = setTimeout(() => {
      trackThrottleTimer = null;
      sendTrackPayload();
    }, 10000 - elapsed);
  }
}

async function closeSharedPresenceChannel() {
  if (computeThrottleTimer) {
    clearTimeout(computeThrottleTimer);
    computeThrottleTimer = null;
  }
  if (trackThrottleTimer) {
    clearTimeout(trackThrottleTimer);
    trackThrottleTimer = null;
  }
  const chanToClose = sharedChannel;
  sharedChannel = null;
  sharedKey = null;
  sharedConnected = false;
  sharedSubscribed = false;
  lastTrackAt = 0;
  lastTrackedPage = '';
  if (chanToClose) {
    try {
      await supabase.removeChannel(chanToClose);
    } catch {
      // Bỏ qua
    }
  }
}

async function ensurePresenceChannel(forceRecreate = false) {
  if (setupPromise) return setupPromise;

  setupPromise = (async () => {
    try {
      const idInfo = getPresenceIdentity();

      if (sharedChannel && !forceRecreate && sharedKey === idInfo.key) {
        if (sharedSubscribed) {
          computeStatsFromChannel(sharedChannel);
          trackCurrentPresence();
        }
        return;
      }

      // Đóng sạch kênh cũ (nếu có) trước khi mở lại với key mới
      const existingList = supabase
        .getChannels()
        .filter((c) => c.topic === `realtime:${PRESENCE_TOPIC}`);
      if (sharedChannel && !existingList.includes(sharedChannel)) {
        existingList.push(sharedChannel);
      }
      sharedChannel = null;
      sharedSubscribed = false;
      sharedConnected = false;

      for (const oldChan of existingList) {
        try {
          await supabase.removeChannel(oldChan);
        } catch {
          // Bỏ qua
        }
      }

      if (presenceListeners.size === 0) return;

      const channel = supabase.channel(PRESENCE_TOPIC, {
        config: { presence: { key: idInfo.key } },
      });

      // Nếu vì lý do nào đó kênh vẫn đang joining/joined, tuyệt đối không gọi .on() lại
      const state = channel.state;
      sharedChannel = channel;
      sharedKey = idInfo.key;

      if (state === 'joined' || state === 'joining') {
        sharedConnected = state === 'joined';
        sharedSubscribed = state === 'joined';
        computeStatsFromChannel(channel);
        return;
      }

      // Chỉ lắng nghe sự kiện 'sync' (đủ cho cả join & leave, giảm 3x chi phí xử lý mỗi biến động)
      channel
        .on('presence', { event: 'sync' }, () => computeStatsFromChannel(channel))
        .subscribe((status) => {
          if (sharedChannel !== channel) return;
          if (status === 'SUBSCRIBED') {
            sharedConnected = true;
            sharedSubscribed = true;
            trackCurrentPresence(true);
            emitSnapshot();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            sharedConnected = false;
            sharedSubscribed = false;
            emitSnapshot();
          }
        });
    } catch (err) {
      console.warn('Không thể khởi tạo Presence Realtime:', err);
      sharedConnected = false;
      emitSnapshot();
    } finally {
      setupPromise = null;
    }
  })();

  return setupPromise;
}

function scheduleTeardownIfIdle() {
  if (teardownTimer) clearTimeout(teardownTimer);
  teardownTimer = setTimeout(async () => {
    teardownTimer = null;
    if (presenceListeners.size > 0 || !sharedChannel) return;
    await closeSharedPresenceChannel();
  }, 500);
}

export default function OnlineStatusWidget({ variant = 'floating' }) {
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef(null);
  const [snapshot, setSnapshot] = useState(() => ({
    connected: sharedConnected,
    stats: sharedConnected ? latestStats : buildDefaultSnapshot(location.pathname).stats,
  }));

  // Đóng popover topbar khi bấm ra ngoài
  useEffect(() => {
    if (variant !== 'topbar' || !expanded) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [variant, expanded]);

  useEffect(() => {
    currentPageLabel = getPageLabel(location.pathname);
    trackCurrentPresence();
  }, [location.pathname]);

  useEffect(() => {
    if (teardownTimer) {
      clearTimeout(teardownTimer);
      teardownTimer = null;
    }

    currentPageLabel = getPageLabel(window.location.pathname);
    presenceListeners.add(setSnapshot);
    ensurePresenceChannel(false);

    const handleAuthUpdated = () => {
      const nextId = getPresenceIdentity();
      if (nextId.key !== sharedKey) {
        ensurePresenceChannel(true);
      } else {
        trackCurrentPresence(true);
      }
    };

    // Tự giải phóng kết nối Realtime khi người dùng ẩn tab > 45 giây (nhường slot cho học sinh đang học)
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (hiddenSleepTimer) clearTimeout(hiddenSleepTimer);
        hiddenSleepTimer = setTimeout(() => {
          hiddenSleepTimer = null;
          if (document.hidden && sharedChannel) {
            closeSharedPresenceChannel().then(() => emitSnapshot());
          }
        }, 45000);
      } else {
        if (hiddenSleepTimer) {
          clearTimeout(hiddenSleepTimer);
          hiddenSleepTimer = null;
        }
        if (presenceListeners.size > 0 && !sharedChannel) {
          ensurePresenceChannel(false);
        }
      }
    };

    window.addEventListener('onl-auth-updated', handleAuthUpdated);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('onl-auth-updated', handleAuthUpdated);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      presenceListeners.delete(setSnapshot);
      scheduleTeardownIfIdle();
    };
  }, []);

  const { connected, stats: presenceStats } = snapshot;

  const panelCard = (
    <div className="w-72 ios-liquid-card rounded-2xl overflow-hidden">
      {/* Header kính mờ iPhone đồng bộ */}
      <div className="bg-[#006D5B]/55 backdrop-blur-md border-b border-white/25 px-4 py-3 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            {connected && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7FFFD4] opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                connected ? 'bg-[#7FFFD4]' : 'bg-amber-300'
              }`}
            />
          </span>
          <span className="text-xs font-black uppercase tracking-wider drop-shadow-xs">
            Đang truy cập
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="p-1 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
          title="Thu gọn"
          aria-label="Thu gọn bảng trực tuyến"
        >
          {variant === 'topbar' ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {/* Nội dung thống kê trên nền mờ trong suốt (không nền trắng đục) */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-3xl font-black text-[#008B8B] leading-none drop-shadow-[0_1px_4px_rgba(255,255,255,0.45)]">
              {presenceStats.total}
            </div>
            <div className="text-xs text-[#255456] font-bold mt-1">
              người đang online ngay lúc này
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full backdrop-blur-md border ${
              connected
                ? 'bg-[#7FFFD4]/25 border-[#20B2AA]/40 text-[#006D5B]'
                : 'bg-amber-400/20 border-amber-400/40 text-amber-800'
            }`}
          >
            {connected ? <Radio size={10} /> : <WifiOff size={10} />}
            {connected ? 'Realtime' : 'Cục bộ'}
          </span>
        </div>

        {/* 3 ô phân loại dạng kính mờ */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-white/20 backdrop-blur-md border border-white/40 rounded-xl py-2 px-1">
            <GraduationCap size={14} className="mx-auto text-[#008B8B] mb-0.5" />
            <div className="text-sm font-black text-[#255456]">{presenceStats.students}</div>
            <div className="text-[10px] font-bold text-[#367588]">Học sinh</div>
          </div>
          <div className="bg-white/20 backdrop-blur-md border border-white/40 rounded-xl py-2 px-1">
            <BookOpen size={14} className="mx-auto text-[#006D5B] mb-0.5" />
            <div className="text-sm font-black text-[#255456]">{presenceStats.teachers}</div>
            <div className="text-[10px] font-bold text-[#367588]">Giáo viên</div>
          </div>
          <div className="bg-white/20 backdrop-blur-md border border-white/40 rounded-xl py-2 px-1">
            <Eye size={14} className="mx-auto text-[#367588] mb-0.5" />
            <div className="text-sm font-black text-[#255456]">{presenceStats.guests}</div>
            <div className="text-[10px] font-bold text-[#367588]">Khách</div>
          </div>
        </div>

        {/* Thành viên đang hoạt động (đã đăng nhập) */}
        {presenceStats.members.length > 0 && (
          <div className="pt-2 border-t border-white/35 space-y-1.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-[#367588]">
              Thành viên trực tuyến
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto custom-scrollbar">
              {presenceStats.members.map((m, idx) => (
                <div
                  key={`${m.name}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs bg-white/20 backdrop-blur-md border border-white/30 px-2.5 py-1 rounded-lg"
                >
                  <span className="flex items-center gap-1.5 truncate font-semibold text-[#255456]">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        m.role === 'teacher' || m.role === 'super_admin'
                          ? 'bg-[#006D5B]'
                          : 'bg-[#00CED1]'
                      }`}
                    />
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#367588] shrink-0">
                    {m.role === 'teacher' || m.role === 'super_admin' ? 'GV' : 'HS'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // CHẾ ĐỘ GHIM TRÊN TOPBAR (KÍNH MỜ TRONG SUỐT IPHONE — KHÔNG MẢNG NỀN TRẮNG)
  if (variant === 'topbar') {
    return (
      <div ref={containerRef} className="relative select-none">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ios-liquid-pill group flex items-center gap-2 text-[#255456] px-3 py-1.5 rounded-full"
          title="Xem chi tiết số người đang online"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {connected && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                connected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </span>
          <Users size={15} className="text-[#008B8B] shrink-0" />
          <span className="text-xs font-black whitespace-nowrap">
            <span className="text-[#008B8B]">{presenceStats.total}</span>
            <span className="hidden sm:inline"> đang online</span>
          </span>
          <ChevronDown
            size={14}
            className={`text-[#367588] group-hover:text-[#008B8B] transition-transform shrink-0 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>

        {expanded && (
          <div className="absolute right-0 mt-2.5 z-[95]">{panelCard}</div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 z-[90] select-none bg-transparent">
      {expanded ? (
        panelCard
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="ios-liquid-pill group flex items-center gap-2.5 text-[#255456] px-3.5 py-2 rounded-full"
          title="Xem chi tiết số người đang online"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {connected && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                connected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </span>
          <Users size={15} className="text-[#008B8B] shrink-0" />
          <span className="text-xs font-black whitespace-nowrap">
            <span className="text-[#008B8B]">{presenceStats.total}</span> đang online
          </span>
          <ChevronUp
            size={14}
            className="text-[#367588] group-hover:text-[#008B8B] transition-colors shrink-0"
          />
        </button>
      )}
    </div>
  );
}
