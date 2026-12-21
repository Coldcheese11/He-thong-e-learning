import { supabase } from '../supabaseClient';

const LOCAL_EXAM_FOLDERS_KEY = 'onl_learning_exam_folders_v1';
const LOCAL_EXAM_FOLDER_MAP_KEY = 'onl_learning_exam_folder_map_v1';

function readLocalFolders() {
  try {
    const raw = localStorage.getItem(LOCAL_EXAM_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFolders(list) {
  try {
    localStorage.setItem(LOCAL_EXAM_FOLDERS_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua lỗi bộ nhớ
  }
}

export function readLocalExamFolderMap() {
  try {
    const raw = localStorage.getItem(LOCAL_EXAM_FOLDER_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalExamFolderMap(map) {
  try {
    localStorage.setItem(LOCAL_EXAM_FOLDER_MAP_KEY, JSON.stringify(map));
  } catch {
    // Bỏ qua lỗi bộ nhớ
  }
}

function isMissingSchemaError(error) {
  const msg = String(error?.message || '').toLowerCase();
  return (
    error?.code === '42P01' ||
    error?.code === '42703' ||
    msg.includes('relation') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find') ||
    msg.includes('column')
  );
}

export async function fetchExamFolders() {
  const userId = localStorage.getItem('user_id');
  const role = localStorage.getItem('user_role');
  const localAll = readLocalFolders();
  const localFiltered =
    role === 'super_admin' || !userId
      ? localAll
      : localAll.filter((f) => !f.teacher_id || String(f.teacher_id) === String(userId));

  try {
    let query = supabase
      .from('exam_folders')
      .select('*')
      .order('folder_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (userId && role !== 'super_admin') {
      query = query.eq('teacher_id', userId);
    }

    const { data, error } = await query;
    if (error) {
      return { folders: localFiltered, supabaseReady: !isMissingSchemaError(error) };
    }
    return {
      folders: (data || []).map((f) => ({ ...f, source: 'supabase' })),
      supabaseReady: true,
    };
  } catch {
    return { folders: localFiltered, supabaseReady: false };
  }
}

export async function createExamFolder({ name, description = '', order = 1 }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Vui lòng nhập tên thư mục!');

  const payload = {
    teacher_id: localStorage.getItem('user_id') || null,
    name: cleanName,
    description: String(description || '').trim() || null,
    folder_order: Number(order) || 1,
  };

  try {
    const { data, error } = await supabase
      .from('exam_folders')
      .insert([payload])
      .select()
      .single();

    if (!error && data) {
      return { folder: { ...data, source: 'supabase' }, savedToSupabase: true };
    }
    if (error && !isMissingSchemaError(error)) {
      throw error;
    }
  } catch (err) {
    if (!isMissingSchemaError(err)) throw err;
  }

  const localFolder = {
    id: `local-exam-folder-${Date.now()}`,
    ...payload,
    created_at: new Date().toISOString(),
    source: 'local',
  };
  writeLocalFolders([...readLocalFolders(), localFolder]);
  return { folder: localFolder, savedToSupabase: false };
}

export async function updateExamFolder(folder, { name, description = '' }) {
  const cleanName = String(name || '').trim();
  if (!folder?.id || !cleanName) throw new Error('Tên thư mục không được để trống!');

  const cleanDesc = String(description || '').trim() || null;

  if (folder.source === 'supabase') {
    let { error } = await supabase
      .from('exam_folders')
      .update({ name: cleanName, description: cleanDesc })
      .eq('id', folder.id);

    if (error && isMissingSchemaError(error)) {
      const retry = await supabase
        .from('exam_folders')
        .update({ name: cleanName })
        .eq('id', folder.id);
      error = retry.error;
    }
    if (error) throw error;
    return { ...folder, name: cleanName, description: cleanDesc };
  }

  const updated = readLocalFolders().map((f) =>
    String(f.id) === String(folder.id) ? { ...f, name: cleanName, description: cleanDesc } : f
  );
  writeLocalFolders(updated);
  return { ...folder, name: cleanName, description: cleanDesc };
}

export async function deleteExamFolder(folder) {
  if (!folder?.id) return;

  // Dọn ánh xạ cục bộ nếu có
  const localMap = readLocalExamFolderMap();
  let mapChanged = false;
  for (const [examId, fId] of Object.entries(localMap)) {
    if (String(fId) === String(folder.id)) {
      delete localMap[examId];
      mapChanged = true;
    }
  }
  if (mapChanged) writeLocalExamFolderMap(localMap);

  if (folder.source === 'supabase') {
    // Đưa các đề thuộc thư mục này về "Chưa phân loại" trước khi xóa để tránh lỗi khóa ngoại
    try {
      await supabase.from('exams').update({ folder_id: null }).eq('folder_id', folder.id);
    } catch {
      // Bỏ qua nếu cột folder_id chưa tồn tại
    }
    const { error } = await supabase.from('exam_folders').delete().eq('id', folder.id);
    if (error) throw error;
    return;
  }

  writeLocalFolders(readLocalFolders().filter((f) => String(f.id) !== String(folder.id)));
}

export async function assignExamToFolder(examId, folderId, isSupabaseFolder = true) {
  const targetVal = !folderId || folderId === 'unassigned' ? null : folderId;
  const localMap = readLocalExamFolderMap();

  if (targetVal && isSupabaseFolder) {
    try {
      const { error } = await supabase
        .from('exams')
        .update({ folder_id: targetVal })
        .eq('id', examId);
      if (!error) {
        if (localMap[examId]) {
          delete localMap[examId];
          writeLocalExamFolderMap(localMap);
        }
        return { folderId: targetVal, savedToSupabase: true };
      }
      if (!isMissingSchemaError(error)) {
        throw error;
      }
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
    }
  } else if (!targetVal) {
    try {
      await supabase.from('exams').update({ folder_id: null }).eq('id', examId);
    } catch {
      // Bỏ qua nếu cột folder_id chưa tạo
    }
    if (localMap[examId]) {
      delete localMap[examId];
      writeLocalExamFolderMap(localMap);
    }
    return { folderId: null, savedToSupabase: true };
  }

  // Fallback lưu cục bộ nếu bảng/cột Supabase chưa được chạy migration
  if (targetVal) {
    localMap[examId] = targetVal;
  } else {
    delete localMap[examId];
  }
  writeLocalExamFolderMap(localMap);
  return { folderId: targetVal, savedToSupabase: false };
}
