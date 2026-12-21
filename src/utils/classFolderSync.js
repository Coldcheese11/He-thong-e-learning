import { supabase } from '../supabaseClient';

const LOCAL_FOLDERS_KEY = 'onl_learning_class_folders_v1';

function readLocalFolders() {
  try {
    const raw = localStorage.getItem(LOCAL_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFolders(list) {
  try {
    localStorage.setItem(LOCAL_FOLDERS_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua
  }
}

function isMissingRelation(error) {
  const msg = String(error?.message || '').toLowerCase();
  return (
    error?.code === '42P01' ||
    msg.includes('relation') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table')
  );
}

export async function fetchFoldersByClass(classId) {
  if (!classId) return { folders: [], supabaseReady: true };
  const local = readLocalFolders().filter((f) => String(f.class_id) === String(classId));

  try {
    const { data, error } = await supabase
      .from('class_folders')
      .select('*')
      .eq('class_id', classId)
      .order('folder_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return { folders: local, supabaseReady: !isMissingRelation(error) };
    }
    return {
      folders: (data || []).map((f) => ({ ...f, source: 'supabase' })),
      supabaseReady: true,
    };
  } catch {
    return { folders: local, supabaseReady: false };
  }
}

export async function fetchFoldersByClassIds(classIds = []) {
  if (!classIds || classIds.length === 0) return { folders: [], supabaseReady: true };
  const idSet = new Set(classIds.map(String));
  const local = readLocalFolders().filter((f) => idSet.has(String(f.class_id)));

  try {
    const { data, error } = await supabase
      .from('class_folders')
      .select('*')
      .in('class_id', classIds)
      .order('folder_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      return { folders: local, supabaseReady: !isMissingRelation(error) };
    }
    return {
      folders: (data || []).map((f) => ({ ...f, source: 'supabase' })),
      supabaseReady: true,
    };
  } catch {
    return { folders: local, supabaseReady: false };
  }
}

export async function createClassFolder({ classId, name, description = '', order = 1 }) {
  const cleanName = String(name || '').trim();
  if (!classId || !cleanName) throw new Error('Thiếu tên thư mục hoặc mã lớp!');

  const payload = {
    class_id: classId,
    teacher_id: localStorage.getItem('user_id') || null,
    name: cleanName,
    description: String(description || '').trim() || null,
    folder_order: Number(order) || 1,
  };

  try {
    const { data, error } = await supabase.from('class_folders').insert([payload]).select().single();
    if (!error && data) {
      return { folder: { ...data, source: 'supabase' }, savedToSupabase: true };
    }
    if (error && !isMissingRelation(error)) {
      throw error;
    }
  } catch (err) {
    if (!isMissingRelation(err)) throw err;
  }

  const localFolder = {
    id: `local-folder-${Date.now()}`,
    ...payload,
    created_at: new Date().toISOString(),
    source: 'local',
  };
  writeLocalFolders([...readLocalFolders(), localFolder]);
  return { folder: localFolder, savedToSupabase: false };
}

export async function updateClassFolder(folder, { name, description = '' }) {
  const cleanName = String(name || '').trim();
  if (!folder?.id || !cleanName) return;

  if (folder.source === 'supabase') {
    const { error } = await supabase
      .from('class_folders')
      .update({ name: cleanName, description: String(description || '').trim() || null })
      .eq('id', folder.id);
    if (error) throw error;
    return;
  }

  writeLocalFolders(
    readLocalFolders().map((f) =>
      String(f.id) === String(folder.id)
        ? { ...f, name: cleanName, description: String(description || '').trim() || null }
        : f
    )
  );
}

export async function deleteClassFolder(folder) {
  if (!folder?.id) return;
  if (folder.source === 'supabase') {
    const { error } = await supabase.from('class_folders').delete().eq('id', folder.id);
    if (error) throw error;
    return;
  }
  writeLocalFolders(readLocalFolders().filter((f) => String(f.id) !== String(folder.id)));
}
