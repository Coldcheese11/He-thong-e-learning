/**
 * Tiện ích theo dõi giờ kiểm tra trực tiếp, phát thông báo nộp bài thời gian thực
 * và đẩy thông báo ra màn hình máy tính (Web Notifications API + âm báo nhẹ).
 */

import { supabase } from '../supabaseClient';

export const LIVE_SUBMISSION_CHANNEL = 'onl-live-exam-submissions';
export const LIVE_SUBMISSION_DOM_EVENT = 'onl-live-submission-received';
export const LIVE_SUBMISSION_STORAGE_KEY = 'onl_live_submission_latest_v1';
const DESKTOP_ALERT_PREF_KEY = 'onl_desktop_exam_alerts_enabled_v1';

export function isDesktopNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getDesktopNotificationPermission() {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function isDesktopAlertEnabled() {
  try {
    const raw = localStorage.getItem(DESKTOP_ALERT_PREF_KEY);
    if (raw === null) return getDesktopNotificationPermission() === 'granted';
    return raw === 'true';
  } catch {
    return false;
  }
}

export function setDesktopAlertEnabled(enabled) {
  try {
    localStorage.setItem(DESKTOP_ALERT_PREF_KEY, enabled ? 'true' : 'false');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('onl-desktop-alert-pref-changed'));
    }
  } catch {
    // ignore
  }
}

export async function requestDesktopNotificationPermission() {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  try {
    const perm = await window.Notification.requestPermission();
    if (perm === 'granted') {
      setDesktopAlertEnabled(true);
    } else {
      setDesktopAlertEnabled(false);
    }
    return perm;
  } catch {
    return getDesktopNotificationPermission();
  }
}

/**
 * Phát âm báo 2 nốt nhẹ nhàng bằng Web Audio API (không cần file mp3 ngoài)
 */
export function playSubmissionChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880]; // E5 -> A5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.35);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Trình duyệt chưa cho phát audio trước khi có thao tác người dùng
  }
}

export function formatDurationVN(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(Number(totalSeconds))) {
    return '—';
  }
  const sec = Math.max(0, Math.round(Number(totalSeconds)));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}g ${m}p ${s}s`;
  if (m > 0) return `${m} phút ${s} giây`;
  return `${s} giây`;
}

export function formatTimeDeltaVN(deltaMs) {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 'Nộp đầu tiên';
  const totalSec = Math.round(deltaMs / 1000);
  if (totalSec < 60) return `+${totalSec} giây`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m < 60) return s > 0 ? `+${m}p ${s}s` : `+${m} phút`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `+${h}g ${remM}p`;
}

/**
 * Hiển thị thông báo lên máy tính (Windows / macOS Notification Center)
 */
export function showDesktopSubmissionNotification(payload, onOpenClick) {
  if (!isDesktopNotificationSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;
  if (!isDesktopAlertEnabled()) return false;

  try {
    const scoreText =
      payload.score !== undefined && payload.score !== null
        ? `${Number(payload.score).toFixed(2)}/10đ`
        : '';
    const timeText = payload.submittedAt
      ? new Date(payload.submittedAt).toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : '';
    const title = `📝 ${payload.studentName || 'Học sinh'} vừa nộp bài!`;
    const bodyParts = [
      payload.subjectName ? `Môn: ${payload.subjectName}` : '',
      payload.className ? `Lớp: ${payload.className}` : '',
      payload.examTitle ? `Đề: ${payload.examTitle}` : '',
      scoreText ? `Điểm: ${scoreText}` : '',
      timeText ? `Nộp lúc: ${timeText}` : '',
      payload.durationSeconds ? `Làm trong: ${formatDurationVN(payload.durationSeconds)}` : '',
    ].filter(Boolean);

    const notif = new window.Notification(title, {
      body: bodyParts.join(' • '),
      tag: `onl-sub-${payload.attemptId || Date.now()}`,
      silent: false,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      notif.close();
      if (typeof onOpenClick === 'function') onOpenClick(payload);
    };
    return true;
  } catch {
    return false;
  }
}

/**
 * Phát sự kiện nộp bài tức thì tới Giáo viên qua Supabase Realtime Broadcast + localStorage cross-tab
 */
export async function broadcastLiveExamSubmission(payload) {
  const enriched = {
    ...payload,
    submittedAt: payload.submittedAt || new Date().toISOString(),
    eventId: `sub-${payload.attemptId || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };

  // 1. Ghi tín hiệu localStorage để hỗ trợ ngay cả khi test 2 tab trên cùng 1 máy
  try {
    localStorage.setItem(LIVE_SUBMISSION_STORAGE_KEY, JSON.stringify(enriched));
  } catch {
    // ignore
  }

  // 2. Phát qua Supabase Realtime Broadcast (không cần bật Replication bảng vẫn chạy tức thì <300ms!)
  try {
    const channel = supabase.channel(LIVE_SUBMISSION_CHANNEL);
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const timeout = setTimeout(done, 1800);
      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await channel.send({
              type: 'broadcast',
              event: 'student_submitted',
              payload: enriched,
            });
          } catch {
            // ignore
          }
          clearTimeout(timeout);
          done();
        }
      });
    });
    supabase.removeChannel(channel);
  } catch {
    // ignore network failure
  }

  return enriched;
}

/**
 * Phân loại trạng thái giờ kiểm tra của 1 đề thi tại thời điểm nowMs
 */
export function getLiveExamWindowInfo(exam, nowMs = Date.now()) {
  const startMs = exam?.examStartTime || exam?.start_time
    ? new Date(exam.examStartTime || exam.start_time).getTime()
    : null;
  const endMs = exam?.examEndTime || exam?.end_time || exam?.nearestDeadline
    ? new Date(exam.examEndTime || exam.end_time || exam.nearestDeadline).getTime()
    : null;

  const hasValidStart = Boolean(startMs && !Number.isNaN(startMs));
  const hasValidEnd = Boolean(endMs && !Number.isNaN(endMs));

  if (hasValidStart && nowMs < startMs) {
    return {
      phase: 'upcoming',
      label: 'Sắp mở thi',
      startsInSeconds: Math.max(0, Math.floor((startMs - nowMs) / 1000)),
      remainingSeconds: null,
    };
  }

  if (hasValidEnd && nowMs > endMs) {
    return {
      phase: 'ended',
      label: 'Đã hết giờ',
      startsInSeconds: null,
      remainingSeconds: 0,
    };
  }

  if (hasValidStart || hasValidEnd) {
    const remainingSeconds = hasValidEnd ? Math.max(0, Math.floor((endMs - nowMs) / 1000)) : null;
    const elapsedSeconds = hasValidStart ? Math.max(0, Math.floor((nowMs - startMs) / 1000)) : null;
    const progressPct =
      hasValidStart && hasValidEnd && endMs > startMs
        ? Math.min(100, Math.max(0, Math.round(((nowMs - startMs) / (endMs - startMs)) * 100)))
        : null;
    return {
      phase: 'live',
      label: 'Đang kiểm tra',
      remainingSeconds,
      elapsedSeconds,
      progressPct,
    };
  }

  return {
    phase: 'open',
    label: 'Đang mở tự do',
    remainingSeconds: null,
    elapsedSeconds: null,
    progressPct: null,
  };
}
