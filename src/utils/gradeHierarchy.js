/**
 * Tiện ích phân cấp thư mục 3 tầng & quản lý năm học dùng chung toàn Cổng Giáo Viên:
 *   Cấp 1: Khối (Khối 10 / Khối 11 / Khối 12 / ĐGNL & Khác)
 *   Cấp 2: Lớp học (10A1, 11B2, 12A1...) — kèm Năm học & trạng thái Lưu trữ cuối năm
 *   Cấp 3: Thư mục đề / tài liệu riêng bên trong từng lớp hoặc kho đề
 */

const CLASS_GRADE_MAP_KEY = 'onl_class_grade_map_v1';
const CLASS_META_MAP_KEY = 'onl_class_meta_map_v1';
export const CLASSES_UPDATED_EVENT = 'onl-classes-updated';

export const GRADE_BUCKETS = [
  { id: '10', label: 'Khối 10', shortLabel: 'Lớp 10', badgeCls: 'bg-sky-50 text-sky-700 border-sky-200' },
  { id: '11', label: 'Khối 11', shortLabel: 'Lớp 11', badgeCls: 'bg-teal-50 text-teal-700 border-teal-200' },
  { id: '12', label: 'Khối 12', shortLabel: 'Lớp 12', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'other', label: 'ĐGNL / Khác', shortLabel: 'ĐGNL / Khác', badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
];

export function notifyClassesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CLASSES_UPDATED_EVENT));
  }
}

export function getDefaultSchoolYear(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  // Năm học Việt Nam thường bắt đầu từ tháng 8–9
  if (month >= 8) return `${year}-${year + 1}`;
  return `${year - 1}-${year}`;
}

export function getNextSchoolYear(yearStr) {
  const m = String(yearStr || '').match(/^(\d{4})\s*-\s*(\d{4})$/);
  if (m) {
    const y1 = Number(m[1]) + 1;
    const y2 = Number(m[2]) + 1;
    return `${y1}-${y2}`;
  }
  const cur = getDefaultSchoolYear();
  const cm = cur.match(/^(\d{4})-(\d{4})$/);
  if (cm) return `${Number(cm[1]) + 1}-${Number(cm[2]) + 1}`;
  const y = new Date().getFullYear();
  return `${y}-${y + 1}`;
}

export function getSchoolYearOptions() {
  const cur = getDefaultSchoolYear();
  const m = cur.match(/^(\d{4})-(\d{4})$/);
  const baseStart = m ? Number(m[1]) : new Date().getFullYear();
  return [
    `${baseStart - 2}-${baseStart - 1}`,
    `${baseStart - 1}-${baseStart}`,
    `${baseStart}-${baseStart + 1}`,
    `${baseStart + 1}-${baseStart + 2}`,
    `${baseStart + 2}-${baseStart + 3}`,
  ];
}

export function readClassGradeMap() {
  try {
    const raw = localStorage.getItem(CLASS_GRADE_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function readClassMetaMap() {
  try {
    const raw = localStorage.getItem(CLASS_META_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveClassMeta(classId, patch = {}) {
  if (!classId) return;
  const key = String(classId);
  try {
    const metaMap = readClassMetaMap();
    const prev = metaMap[key] || {};
    const next = { ...prev, ...patch };
    if (patch.grade !== undefined) {
      next.grade = normalizeGradeId(patch.grade);
      const gradeMap = readClassGradeMap();
      gradeMap[key] = next.grade;
      localStorage.setItem(CLASS_GRADE_MAP_KEY, JSON.stringify(gradeMap));
    }
    metaMap[key] = next;
    localStorage.setItem(CLASS_META_MAP_KEY, JSON.stringify(metaMap));
  } catch {
    // ignore storage quota errors
  }
}

export function saveClassGradeId(classId, gradeId) {
  if (!classId) return;
  saveClassMeta(classId, { grade: normalizeGradeId(gradeId) });
}

export function removeClassMeta(classId) {
  if (!classId) return;
  const key = String(classId);
  try {
    const gradeMap = readClassGradeMap();
    delete gradeMap[key];
    localStorage.setItem(CLASS_GRADE_MAP_KEY, JSON.stringify(gradeMap));

    const metaMap = readClassMetaMap();
    delete metaMap[key];
    localStorage.setItem(CLASS_META_MAP_KEY, JSON.stringify(metaMap));
  } catch {
    // ignore
  }
}

/**
 * Chuẩn hóa chuỗi khối / tên lớp về mã khối chuẩn: '10' | '11' | '12' | 'other'
 * Lưu ý quan trọng: luôn ưu tiên số khối đứng ĐẦU (VD: "12A10" -> '12', "11A10" -> '11', "10A12" -> '10')
 * để KHÔNG nhầm số thứ tự lớp "10" ở cuối tên lớp 12A10 thành Khối 10!
 */
export function normalizeGradeId(rawText) {
  const s = String(rawText || '').trim().toLowerCase();
  if (!s) return 'other';

  // 1. Khớp rõ nhãn "khối 10/11/12" hoặc "lớp 10/11/12"
  const explicitMatch = s.match(/(?:khối|khoi|lớp|lop)\s*(10|11|12)(?![0-9])/);
  if (explicitMatch) return explicitMatch[1];

  // 2. Khớp tên lớp bắt đầu bằng 10/11/12 (VD: "12A10", "11A10", "10C2", "12 Chuyên Toán")
  const leadingMatch = s.match(/^(10|11|12)(?:[^0-9]|$)/);
  if (leadingMatch) return leadingMatch[1];

  // 3. Fallback: lấy con số khối (10/11/12) xuất hiện ĐẦU TIÊN trong chuỗi (VD: "Toán 12A10" -> '12')
  const firstMatch = s.match(/(?:^|[^0-9])(10|11|12)(?:[^0-9]|$)/);
  if (firstMatch) return firstMatch[1];

  return 'other';
}

export function getGradeLabel(gradeId) {
  const found = GRADE_BUCKETS.find((g) => g.id === gradeId);
  return found ? found.label : 'ĐGNL / Khác';
}

export function getGradeBadgeClass(gradeId) {
  const found = GRADE_BUCKETS.find((g) => g.id === gradeId);
  return found ? found.badgeCls : 'bg-gray-100 text-gray-600 border-gray-200';
}

/**
 * Xác định Khối của 1 Lớp học (ưu tiên cấu hình đã lưu -> cột cls.grade -> suy luận tự động từ tên lớp VD: "12A1" -> '12')
 */
export function getClassGradeId(cls, gradeMapOverride = null) {
  if (!cls) return 'other';
  const key = String(cls.id);
  const metaMap = readClassMetaMap();
  if (metaMap[key]?.grade && ['10', '11', '12', 'other'].includes(metaMap[key].grade)) {
    return metaMap[key].grade;
  }
  const map = gradeMapOverride || readClassGradeMap();
  const saved = map[key];
  if (saved && ['10', '11', '12', 'other'].includes(saved)) return saved;
  if (cls.grade) {
    const fromField = normalizeGradeId(cls.grade);
    if (fromField !== 'other') return fromField;
  }
  return normalizeGradeId(cls.name);
}

export function getClassSchoolYear(cls, metaMapOverride = null) {
  if (!cls) return getDefaultSchoolYear();
  const metaMap = metaMapOverride || readClassMetaMap();
  return metaMap[String(cls.id)]?.schoolYear || cls.school_year || getDefaultSchoolYear();
}

export function isClassArchived(cls, metaMapOverride = null) {
  if (!cls) return false;
  const metaMap = metaMapOverride || readClassMetaMap();
  return Boolean(metaMap[String(cls.id)]?.archived || cls.is_archived);
}

/**
 * Gợi ý tên lớp mới khi lên lớp cuối năm học:
 *   "10A1" -> "11A1", "Toán 11a2" -> "Toán 12a2", "Lớp 10B" -> "Lớp 11B"
 */
export function suggestPromotedClassName(className, currentGradeId) {
  const name = String(className || '').trim();
  if (currentGradeId === '10') {
    if (/(^|[^0-9])10([^0-9]|$)/.test(name)) {
      return name.replace(/(^|[^0-9])10(?=[^0-9]|$)/, '$111');
    }
    return `${name} (Lên 11)`;
  }
  if (currentGradeId === '11') {
    if (/(^|[^0-9])11([^0-9]|$)/.test(name)) {
      return name.replace(/(^|[^0-9])11(?=[^0-9]|$)/, '$112');
    }
    return `${name} (Lên 12)`;
  }
  return name;
}

export function getPromotedGradeId(currentGradeId) {
  if (currentGradeId === '10') return '11';
  if (currentGradeId === '11') return '12';
  if (currentGradeId === '12') return 'graduated';
  return currentGradeId;
}

/**
 * Xác định Khối của 1 Đề thi (ưu tiên exam.grade -> tên lớp được giao -> tiêu đề đề)
 */
export function getExamGradeId(exam, assignedClasses = [], gradeMapOverride = null) {
  if (exam?.grade) {
    const g = normalizeGradeId(exam.grade);
    if (g !== 'other') return g;
  }
  if (Array.isArray(assignedClasses) && assignedClasses.length > 0) {
    for (const cls of assignedClasses) {
      const g = getClassGradeId(cls, gradeMapOverride);
      if (g !== 'other') return g;
    }
  }
  if (exam?.title) {
    const g = normalizeGradeId(exam.title);
    if (g !== 'other') return g;
  }
  return 'other';
}
