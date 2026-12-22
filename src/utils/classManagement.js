/**
 * Các thao tác Quản lý Lớp học & Tổng kết cuối năm học (dùng chung cho AdminClasses & SchoolYearManagerModal):
 *  - Thêm 1 hoặc nhiều lớp cùng lúc (VD: "10A1, 10A2, 10A3")
 *  - Sửa tên lớp, đổi Khối (10/11/12/ĐGNL), đổi Năm học, đổi mã mời
 *  - Lên lớp tự động khi hết năm học (10 -> 11, 11 -> 12, Khối 12 -> Tốt nghiệp / Lưu trữ)
 *  - Dọn học sinh cũ (giữ nguyên lớp, thư mục & đề thi cho khóa mới)
 *  - Lưu trữ / Khôi phục lớp năm học cũ
 *  - Xóa an toàn 1 hoặc nhiều lớp (không xóa kho đề thi của giáo viên!)
 */

import { supabase } from '../supabaseClient';
import {
  getClassGradeId,
  getDefaultSchoolYear,
  getPromotedGradeId,
  normalizeGradeId,
  notifyClassesUpdated,
  removeClassMeta,
  saveClassMeta,
  suggestPromotedClassName,
} from './gradeHierarchy';

export function generateInviteCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Tạo 1 hoặc nhiều lớp học (tách theo dấu phẩy hoặc xuống dòng)
 */
export async function createClassesBulk({ rawNames, gradeId = '12', schoolYear = getDefaultSchoolYear() }) {
  const teacherId = localStorage.getItem('user_id');
  if (!teacherId) {
    throw new Error('Vui lòng đăng nhập bằng tài khoản Giáo viên để tạo lớp học mới!');
  }

  const names = String(rawNames || '')
    .split(/[,\n;]+/)
    .map((n) => n.trim())
    .filter(Boolean);

  if (names.length === 0) {
    throw new Error('Vui lòng nhập ít nhất một tên lớp (VD: 10A1, 10A2).');
  }

  const rows = names.map((name) => ({
    name,
    teacher_id: teacherId,
    invite_code: generateInviteCode(),
  }));

  const { data, error } = await supabase.from('classes').insert(rows).select();
  if (error) throw error;

  const created = data || [];
  for (const cls of created) {
    const inferred = normalizeGradeId(cls.name);
    const finalGrade = inferred !== 'other' ? inferred : gradeId;
    saveClassMeta(cls.id, {
      grade: finalGrade,
      schoolYear: schoolYear || getDefaultSchoolYear(),
      archived: false,
    });
  }

  notifyClassesUpdated();
  return created;
}

/**
 * Cập nhật thông tin 1 lớp (tên, khối, năm học, trạng thái lưu trữ, hoặc tạo mã mời mới)
 */
export async function updateClassInfo(cls, { name, gradeId, schoolYear, archived, regenerateCode = false }) {
  if (!cls?.id) throw new Error('Không xác định được lớp cần sửa.');
  const cleanName = String(name ?? cls.name ?? '').trim();
  if (!cleanName) throw new Error('Tên lớp không được để trống.');

  const dbPatch = { name: cleanName };
  if (regenerateCode) {
    dbPatch.invite_code = generateInviteCode();
  }

  const { data, error } = await supabase
    .from('classes')
    .update(dbPatch)
    .eq('id', cls.id)
    .select()
    .single();

  if (error) throw error;

  saveClassMeta(cls.id, {
    ...(gradeId !== undefined ? { grade: normalizeGradeId(gradeId) } : {}),
    ...(schoolYear !== undefined ? { schoolYear } : {}),
    ...(archived !== undefined ? { archived: Boolean(archived) } : {}),
  });

  notifyClassesUpdated();
  return data;
}

/**
 * Lên lớp tự động cho danh sách lớp khi hết năm học:
 *  - Khối 10 -> Khối 11 (VD: 10A1 -> 11A1)
 *  - Khối 11 -> Khối 12 (VD: 11a2 -> 12a2)
 *  - Khối 12 -> Đánh dấu Lưu trữ (Đã tốt nghiệp) để giữ lịch sử điểm mà không rối lớp đang học
 */
export async function promoteClassesForNewYear(classList = [], nextSchoolYear) {
  let promotedCount = 0;
  let graduatedCount = 0;
  const updatedClasses = [];

  for (const cls of classList) {
    const curGrade = getClassGradeId(cls);
    const nextGrade = getPromotedGradeId(curGrade);

    if (nextGrade === 'graduated') {
      saveClassMeta(cls.id, {
        grade: '12',
        archived: true,
      });
      graduatedCount += 1;
      updatedClasses.push(cls);
      continue;
    }

    const nextName = suggestPromotedClassName(cls.name, curGrade);
    const { data, error } = await supabase
      .from('classes')
      .update({ name: nextName })
      .eq('id', cls.id)
      .select()
      .single();

    if (error) throw error;

    saveClassMeta(cls.id, {
      grade: nextGrade,
      schoolYear: nextSchoolYear || getDefaultSchoolYear(),
      archived: false,
    });
    promotedCount += 1;
    updatedClasses.push(data || { ...cls, name: nextName });
  }

  notifyClassesUpdated();
  return { promotedCount, graduatedCount, updatedClasses };
}

/**
 * Dọn sạch danh sách học sinh cũ trong các lớp đã chọn (giữ nguyên lớp, thư mục và đề thi cho khóa mới)
 */
export async function clearStudentsInClasses(classIds = [], { rotateInviteCode = true } = {}) {
  const ids = classIds.filter(Boolean);
  if (ids.length === 0) return { clearedCount: 0 };

  const { error: delMemErr } = await supabase.from('class_members').delete().in('class_id', ids);
  if (delMemErr) throw delMemErr;

  if (rotateInviteCode) {
    for (const cid of ids) {
      await supabase
        .from('classes')
        .update({ invite_code: generateInviteCode() })
        .eq('id', cid);
    }
  }

  notifyClassesUpdated();
  return { clearedCount: ids.length };
}

/**
 * Lưu trữ hoặc khôi phục hàng loạt lớp học (không xóa dữ liệu điểm số lịch sử)
 */
export function setClassesArchivedBulk(classIds = [], archived = true) {
  for (const cid of classIds) {
    saveClassMeta(cid, { archived: Boolean(archived) });
  }
  notifyClassesUpdated();
}

/**
 * Xóa an toàn 1 hoặc nhiều lớp học (dọn sạch thành viên, giao bài, bảng tin, thư mục lớp;
 * KHÔNG xóa đề thi gốc trong Kho Đề Thi của giáo viên!)
 */
export async function deleteClassesSafely(classIds = []) {
  const ids = classIds.filter(Boolean);
  if (ids.length === 0) return { deletedCount: 0 };

  // Dọn các bảng con liên kết với class_id trước để tránh lỗi khóa ngoại nếu DB không bật ON DELETE CASCADE
  const childTables = ['class_members', 'exam_assignments', 'class_posts', 'class_folders'];
  for (const table of childTables) {
    try {
      await supabase.from(table).delete().in('class_id', ids);
    } catch {
      // Bỏ qua nếu bảng phụ chưa tạo
    }
  }

  const { error } = await supabase.from('classes').delete().in('id', ids);
  if (error) throw error;

  for (const cid of ids) {
    removeClassMeta(cid);
  }

  notifyClassesUpdated();
  return { deletedCount: ids.length };
}
