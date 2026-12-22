/**
 * Tiện ích quản lý thông tin Trường học (school_name) cho toàn bộ User (Giáo viên, Học sinh, Khách)
 * và Khóa học — hỗ trợ đồng bộ Supabase kèm cache cục bộ an toàn ngay cả khi chưa kịp chạy SQL mới.
 */

const USER_SCHOOL_MAP_KEY = 'onl_user_school_map_v1';
const COURSE_SCHOOL_MAP_KEY = 'onl_course_school_map_v1';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function readMap(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(key, map) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getUserSchoolName(userObj) {
  if (!userObj) return '';
  if (typeof userObj.school_name === 'string' && userObj.school_name.trim()) {
    return userObj.school_name.trim();
  }
  if (typeof userObj.schoolName === 'string' && userObj.schoolName.trim()) {
    return userObj.schoolName.trim();
  }
  if (userObj.id !== undefined && userObj.id !== null) {
    const map = readMap(USER_SCHOOL_MAP_KEY);
    if (typeof map[String(userObj.id)] === 'string') {
      return map[String(userObj.id)].trim();
    }
  }
  return '';
}

export function setUserSchoolLocal(userId, schoolName) {
  if (userId === undefined || userId === null || userId === '') return;
  const clean = String(schoolName || '').trim();
  const map = readMap(USER_SCHOOL_MAP_KEY);
  if (clean) {
    map[String(userId)] = clean;
  } else {
    delete map[String(userId)];
  }
  writeMap(USER_SCHOOL_MAP_KEY, map);
}

export function getCourseSchoolName(courseObj) {
  if (!courseObj) return '';
  if (typeof courseObj.school_name === 'string' && courseObj.school_name.trim()) {
    return courseObj.school_name.trim();
  }
  if (typeof courseObj.schoolName === 'string' && courseObj.schoolName.trim()) {
    return courseObj.schoolName.trim();
  }
  if (courseObj.id !== undefined && courseObj.id !== null) {
    const map = readMap(COURSE_SCHOOL_MAP_KEY);
    if (typeof map[String(courseObj.id)] === 'string') {
      return map[String(courseObj.id)].trim();
    }
  }
  return '';
}

export function setCourseSchoolLocal(courseId, schoolName) {
  if (courseId === undefined || courseId === null || courseId === '') return;
  const clean = String(schoolName || '').trim();
  const map = readMap(COURSE_SCHOOL_MAP_KEY);
  if (clean) {
    map[String(courseId)] = clean;
  } else {
    delete map[String(courseId)];
  }
  writeMap(COURSE_SCHOOL_MAP_KEY, map);
}
