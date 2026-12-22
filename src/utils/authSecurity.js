import { supabase } from '../supabaseClient';
import { getUserSchoolName, setUserSchoolLocal } from './schoolMeta';

const LOGIN_GUARD_KEY = 'onl_login_guard_v1';
const SECURITY_POLICY_STORAGE_KEY = 'onl_security_policy_v1';
const SECURITY_POLICY_ROW_ID = 'security_policy';
const LEGACY_SUPER_ADMIN_KEY = 'onl_super_admin_session';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000; // Khóa 60 giây sau 5 lần nhập sai liên tiếp
const VERIFY_CACHE_TTL_MS = 3 * 60 * 1000; // Cache xác thực trong RAM 3 phút (chống spam DB & chống sửa localStorage)

// Cache chỉ sống trong RAM tab hiện tại (không thể chỉnh sửa bằng localStorage trên F12)
let inMemoryVerifiedSession = null;

export const DEFAULT_SECURITY_POLICY = {
  allowOpenTeacherSignup: false,
  teacherInviteCode: '',
};

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateRandomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i += 1) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return toHex(arr);
}

async function sha256Hex(input) {
  const subtle = globalThis?.crypto?.subtle;
  if (!subtle) {
    throw new Error('Trình duyệt không hỗ trợ Web Crypto SHA-256');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', encoded);
  return toHex(digest);
}

/**
 * Băm mật khẩu bằng SHA-256 kèm salt ngẫu nhiên: "sha256:<salt>:<hash>"
 */
export async function hashPassword(plainPassword) {
  const raw = String(plainPassword ?? '');
  if (!raw) return '';
  if (raw.startsWith('sha256:')) return raw;
  const salt = generateRandomHex(16);
  const hash = await sha256Hex(`${salt}:${raw}`);
  return `sha256:${salt}:${hash}`;
}

/**
 * Kiểm tra mật khẩu đăng nhập (hỗ trợ cả mật khẩu băm SHA-256 mới lẫn mật khẩu cũ để tự nâng cấp êm).
 * Trả về: { ok: boolean, needsUpgrade: boolean }
 */
export async function verifyPassword(plainPassword, storedHash, role = 'student') {
  const raw = String(plainPassword ?? '');
  const stored = String(storedHash ?? '');

  // Tài khoản quản trị & giáo viên bắt buộc phải có mật khẩu đã thiết lập
  if (!stored) {
    if (role === 'super_admin' || role === 'teacher') {
      return { ok: false, needsUpgrade: false };
    }
    return { ok: false, needsUpgrade: false };
  }

  if (stored.startsWith('sha256:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return { ok: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    const actualHex = await sha256Hex(`${salt}:${raw}`);
    return { ok: constantTimeEqual(actualHex, expectedHex), needsUpgrade: false };
  }

  // Tương thích ngược với tài khoản cũ lưu text thường -> khớp sẽ tự động băm SHA-256 lại vào DB
  const matched = constantTimeEqual(raw, stored);
  return { ok: matched, needsUpgrade: matched };
}

// =========================================================================
// CHỐNG DÒ MẬT KHẨU (BRUTE-FORCE RATE LIMITER)
// =========================================================================
function readGuardMap() {
  try {
    const raw = localStorage.getItem(LOGIN_GUARD_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeGuardMap(map) {
  try {
    localStorage.setItem(LOGIN_GUARD_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function checkLoginRateLimit(identifier) {
  const key = String(identifier || '').trim().toLowerCase() || '_global';
  const map = readGuardMap();
  const entry = map[key];
  if (!entry || !entry.lockedUntil) return { blocked: false, remainingSeconds: 0 };

  const diff = entry.lockedUntil - Date.now();
  if (diff <= 0) {
    delete map[key];
    writeGuardMap(map);
    return { blocked: false, remainingSeconds: 0 };
  }
  return { blocked: true, remainingSeconds: Math.ceil(diff / 1000) };
}

export function recordLoginFailure(identifier) {
  const key = String(identifier || '').trim().toLowerCase() || '_global';
  const map = readGuardMap();
  const prev = map[key] || { count: 0, lockedUntil: 0 };
  const nextCount = (prev.count || 0) + 1;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    map[key] = { count: 0, lockedUntil: Date.now() + LOCKOUT_MS };
    writeGuardMap(map);
    return { locked: true, remainingSeconds: Math.ceil(LOCKOUT_MS / 1000), attemptsLeft: 0 };
  }
  map[key] = { count: nextCount, lockedUntil: 0 };
  writeGuardMap(map);
  return {
    locked: false,
    remainingSeconds: 0,
    attemptsLeft: Math.max(0, MAX_FAILED_ATTEMPTS - nextCount),
  };
}

export function clearLoginFailures(identifier) {
  const key = String(identifier || '').trim().toLowerCase() || '_global';
  const map = readGuardMap();
  if (map[key]) {
    delete map[key];
    writeGuardMap(map);
  }
}

// =========================================================================
// QUẢN LÝ PHIÊN ĐĂNG NHẬP & XÁC THỰC QUYỀN TRỰC TIẾP VỚI SUPABASE
// =========================================================================
export function getStoredAuthUser() {
  try {
    const id = localStorage.getItem('user_id');
    if (!id) return null;
    return {
      id,
      name: localStorage.getItem('user_name') || 'Thành viên Onl-Learning',
      email: localStorage.getItem('user_email') || '',
      role: localStorage.getItem('user_role') || 'student',
      school: localStorage.getItem('user_school') || '',
    };
  } catch {
    return null;
  }
}

export function saveAuthSession(userObj) {
  if (!userObj?.id) return;
  const cleanRole = userObj.role || 'student';
  const cleanSchool = getUserSchoolName(userObj);
  localStorage.setItem('user_id', String(userObj.id));
  localStorage.setItem('user_name', userObj.full_name || userObj.name || 'Thành viên Onl-Learning');
  localStorage.setItem('user_email', userObj.email || '');
  localStorage.setItem('user_role', cleanRole);
  if (cleanSchool) {
    localStorage.setItem('user_school', cleanSchool);
    setUserSchoolLocal(userObj.id, cleanSchool);
  } else {
    localStorage.removeItem('user_school');
  }
  try {
    sessionStorage.removeItem(LEGACY_SUPER_ADMIN_KEY);
  } catch {
    // ignore
  }
  inMemoryVerifiedSession = {
    id: String(userObj.id),
    name: userObj.full_name || userObj.name || 'Thành viên Onl-Learning',
    email: userObj.email || '',
    role: cleanRole,
    school: cleanSchool,
    verifiedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('onl-auth-updated'));
  }
}

export function clearAuthSession() {
  inMemoryVerifiedSession = null;
  try {
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_name');
    localStorage.removeItem('user_email');
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_school');
    sessionStorage.removeItem(LEGACY_SUPER_ADMIN_KEY);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('onl-auth-updated'));
  }
}

/**
 * Xác thực lại quyền (role) trực tiếp từ bảng `users` trên Supabase.
 * Chống 100% trò mở F12 sửa localStorage.setItem('user_role', 'super_admin') hoặc 'teacher'.
 */
export async function verifySessionWithDatabase({ allowedRoles = null, force = false } = {}) {
  const stored = getStoredAuthUser();
  if (!stored?.id) {
    inMemoryVerifiedSession = null;
    return { ok: false, reason: 'unauthenticated', user: null };
  }

  // Dùng cache trong RAM (không bị sửa qua localStorage) nếu còn hạn và khớp đúng user_id & role
  if (
    !force &&
    inMemoryVerifiedSession &&
    inMemoryVerifiedSession.id === String(stored.id) &&
    Date.now() - inMemoryVerifiedSession.verifiedAt < VERIFY_CACHE_TTL_MS
  ) {
    // Nếu ai đó vừa sửa localStorage.user_role trong khi tab đang mở -> ép về đúng role trong RAM
    if (stored.role !== inMemoryVerifiedSession.role) {
      localStorage.setItem('user_role', inMemoryVerifiedSession.role);
      window.dispatchEvent(new Event('onl-auth-updated'));
    }
    const roleAllowed = !allowedRoles || allowedRoles.includes(inMemoryVerifiedSession.role);
    return {
      ok: roleAllowed,
      reason: roleAllowed ? 'ok' : 'forbidden',
      user: inMemoryVerifiedSession,
    };
  }

  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', stored.id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      // user_id giả mạo hoặc tài khoản đã bị xóa -> đăng xuất ngay
      clearAuthSession();
      return { ok: false, reason: 'invalid_session', user: null };
    }

    const realRole = data.role || 'student';
    const realSchool = getUserSchoolName(data);
    const verifiedUser = {
      id: String(data.id),
      name: data.full_name || stored.name,
      email: data.email || '',
      role: realRole,
      school: realSchool,
      verifiedAt: Date.now(),
    };
    inMemoryVerifiedSession = verifiedUser;

    // Nếu localStorage bị sửa lệch với Database -> khôi phục ngay đúng quyền thật từ DB
    if (
      stored.role !== realRole ||
      stored.name !== verifiedUser.name ||
      stored.email !== verifiedUser.email ||
      stored.school !== realSchool
    ) {
      localStorage.setItem('user_role', realRole);
      localStorage.setItem('user_name', verifiedUser.name);
      localStorage.setItem('user_email', verifiedUser.email);
      if (realSchool) localStorage.setItem('user_school', realSchool);
      else localStorage.removeItem('user_school');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('onl-auth-updated'));
      }
    }

    const roleAllowed = !allowedRoles || allowedRoles.includes(realRole);
    return {
      ok: roleAllowed,
      reason: roleAllowed ? 'ok' : 'forbidden',
      user: verifiedUser,
    };
  } catch (err) {
    // Khi rớt mạng tạm thời: chỉ cho phép giữ phiên nếu trước đó tab này ĐÃ xác thực thành công trong RAM
    if (inMemoryVerifiedSession && inMemoryVerifiedSession.id === String(stored.id)) {
      const roleAllowed = !allowedRoles || allowedRoles.includes(inMemoryVerifiedSession.role);
      return {
        ok: roleAllowed,
        reason: roleAllowed ? 'ok_offline_cached' : 'forbidden',
        user: inMemoryVerifiedSession,
        offline: true,
      };
    }
    return {
      ok: false,
      reason: 'network_error',
      user: null,
      error: err?.message || 'Không thể kết nối máy chủ xác thực',
    };
  }
}

// =========================================================================
// CHÍNH SÁCH BẢO MẬT ĐĂNG KÝ GIÁO VIÊN (CHỐNG HỌC SINH TỰ ĐĂNG KÝ LÀM GV)
// =========================================================================
export function getCachedSecurityPolicy() {
  try {
    const raw = localStorage.getItem(SECURITY_POLICY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SECURITY_POLICY };
    return { ...DEFAULT_SECURITY_POLICY, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SECURITY_POLICY };
  }
}

export async function fetchSecurityPolicy() {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('config')
      .eq('id', SECURITY_POLICY_ROW_ID)
      .maybeSingle();

    if (!error && data?.config && typeof data.config === 'object') {
      const merged = { ...DEFAULT_SECURITY_POLICY, ...data.config };
      try {
        localStorage.setItem(SECURITY_POLICY_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    }
  } catch {
    // Fallback an toàn
  }
  return getCachedSecurityPolicy();
}

export async function saveSecurityPolicy(nextPolicy) {
  const merged = {
    allowOpenTeacherSignup: Boolean(nextPolicy?.allowOpenTeacherSignup),
    teacherInviteCode: String(nextPolicy?.teacherInviteCode || '').trim(),
  };
  try {
    localStorage.setItem(SECURITY_POLICY_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }

  const { error } = await supabase.from('site_settings').upsert(
    [
      {
        id: SECURITY_POLICY_ROW_ID,
        config: merged,
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: 'id' }
  );

  return { ok: !error, policy: merged, error: error?.message || null };
}
