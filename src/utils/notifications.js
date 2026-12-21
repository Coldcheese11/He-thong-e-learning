import { supabase } from '../supabaseClient';

export const NOTIFY_EVENT = 'onl-notifications-updated';
const LOCAL_NOTIF_KEY = 'onl_learning_notifications_v1';

function readLocalNotifications() {
  try {
    const raw = localStorage.getItem(LOCAL_NOTIF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalNotifications(list) {
  try {
    localStorage.setItem(LOCAL_NOTIF_KEY, JSON.stringify(list.slice(0, 150)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(NOTIFY_EVENT));
    }
  } catch {
    // Bỏ qua lỗi quota localStorage
  }
}

function makeLocalId() {
  return `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function isMissingTableError(error) {
  const msg = String(error?.message || '').toLowerCase();
  return (
    error?.code === '42P01' ||
    msg.includes('relation') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table')
  );
}

/**
 * Gửi nhiều thông báo cùng lúc (tự khử trùng recipientId & không gửi cho chính người thao tác)
 */
export async function createNotificationsBulk(items = []) {
  const currentUserId = localStorage.getItem('user_id');
  const seen = new Set();
  const rows = [];

  for (const item of items) {
    if (!item || !item.recipientId) continue;
    const rid = String(item.recipientId).trim();
    if (!rid || rid === 'null' || rid === 'undefined') continue;
    if (currentUserId && rid === String(currentUserId)) continue;
    const dedupeKey = `${rid}::${item.type || 'system'}::${item.title || ''}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    rows.push({
      recipient_id: rid,
      type: item.type || 'system',
      title: item.title || 'Thông báo mới',
      message: item.message || '',
      link: item.link || '/',
      actor_name: item.actorName || localStorage.getItem('user_name') || 'Hệ thống',
      is_read: false,
    });
  }

  if (rows.length === 0) return { savedToSupabase: true, count: 0 };

  try {
    const { error } = await supabase.from('notifications').insert(rows);
    if (!error) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(NOTIFY_EVENT));
      }
      return { savedToSupabase: true, count: rows.length };
    }
    if (!isMissingTableError(error)) {
      console.error('Lỗi gửi thông báo:', error.message);
      return { savedToSupabase: false, count: 0 };
    }
  } catch {
    // Rơi xuống fallback localStorage bên dưới
  }

  const nowIso = new Date().toISOString();
  const localRows = rows.map((r) => ({
    ...r,
    id: makeLocalId(),
    created_at: nowIso,
    source: 'local',
  }));
  writeLocalNotifications([...localRows, ...readLocalNotifications()]);
  return { savedToSupabase: false, count: localRows.length };
}

export async function createNotification(item) {
  return createNotificationsBulk(item ? [item] : []);
}

/**
 * Gửi thông báo tới toàn bộ học sinh đang ở trong 1 lớp học
 */
export async function notifyClassMembers(classId, payload) {
  if (!classId) return;
  try {
    const { data: members } = await supabase
      .from('class_members')
      .select('student_id')
      .eq('class_id', classId);
    if (!members || members.length === 0) return;

    await createNotificationsBulk(
      members.map((m) => ({
        recipientId: m.student_id,
        ...payload,
      }))
    );
  } catch (err) {
    console.error('Lỗi thông báo thành viên lớp:', err);
  }
}

/**
 * Gửi thông báo khi có bài giảng/đề thi công khai mới tới học sinh trong các lớp của giáo viên
 * (nếu giáo viên chưa tạo lớp nào, gửi tới tối đa 100 học sinh trong hệ thống)
 */
export async function notifyStudentsForNewContent(teacherId, payload) {
  try {
    let recipientIds = [];

    if (teacherId) {
      const { data: cls } = await supabase
        .from('classes')
        .select('id')
        .eq('teacher_id', teacherId);
      const classIds = (cls || []).map((c) => c.id);
      if (classIds.length > 0) {
        const { data: members } = await supabase
          .from('class_members')
          .select('student_id')
          .in('class_id', classIds);
        recipientIds = Array.from(new Set((members || []).map((m) => m.student_id).filter(Boolean)));
      }
    }

    if (recipientIds.length === 0) {
      const { data: students } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'student')
        .limit(100);
      recipientIds = (students || []).map((s) => s.id).filter(Boolean);
    }

    if (recipientIds.length > 0) {
      await createNotificationsBulk(
        recipientIds.map((rid) => ({
          recipientId: rid,
          ...payload,
        }))
      );
    }
  } catch (err) {
    console.error('Lỗi gửi thông báo nội dung mới:', err);
  }
}

export async function fetchNotificationsForUser(userId, limit = 30) {
  if (!userId) return { items: [], supabaseReady: true };
  const uid = String(userId);
  const localMine = readLocalNotifications().filter((n) => String(n.recipient_id) === uid);

  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', uid)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return { items: localMine.slice(0, limit), supabaseReady: !isMissingTableError(error) };
    }

    const dbItems = (data || []).map((row) => ({ ...row, source: 'supabase' }));
    const seen = new Set(dbItems.map((n) => String(n.id)));
    const merged = [...dbItems, ...localMine.filter((n) => !seen.has(String(n.id)))].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
    return { items: merged.slice(0, limit), supabaseReady: true };
  } catch {
    return { items: localMine.slice(0, limit), supabaseReady: false };
  }
}

export async function markNotificationRead(notif) {
  if (!notif || notif.is_read) return;
  if (notif.source === 'supabase') {
    await supabase.from('notifications').update({ is_read: true }).eq('id', notif.id);
  } else {
    const updated = readLocalNotifications().map((n) =>
      String(n.id) === String(notif.id) ? { ...n, is_read: true } : n
    );
    writeLocalNotifications(updated);
  }
}

export async function markAllNotificationsRead(userId) {
  if (!userId) return;
  const uid = String(userId);
  try {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', uid)
      .eq('is_read', false);
  } catch {
    // Bỏ qua nếu bảng chưa tạo
  }
  const updated = readLocalNotifications().map((n) =>
    String(n.recipient_id) === uid ? { ...n, is_read: true } : n
  );
  writeLocalNotifications(updated);
}

export async function deleteNotification(notif) {
  if (!notif) return;
  if (notif.source === 'supabase') {
    await supabase.from('notifications').delete().eq('id', notif.id);
  } else {
    writeLocalNotifications(
      readLocalNotifications().filter((n) => String(n.id) !== String(notif.id))
    );
  }
}
