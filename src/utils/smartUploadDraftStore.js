/**
 * Bộ lưu nháp ngoại tuyến (Offline Auto-Save Draft) cho trang SmartUpload.
 *
 * Dùng IndexedDB (dung lượng lớn hàng trăm MB) để lưu trọn vẹn:
 *  - File gốc (PDF / Word / TeX / Ảnh)
 *  - Toàn bộ code TeX đang sửa (rawTexCode)
 *  - Danh sách câu hỏi đã bóc tách + toàn bộ ảnh TikZ & Bảng PNG đã render (data:image/png;base64)
 *  - Cài đặt giờ mở/đóng, quyền xem đáp án, trộn đề, bảng đáp án PDF
 *
 * Kèm bản dự phòng nhẹ trong localStorage phòng trường hợp trình duyệt chặn IndexedDB.
 */

const DB_NAME = 'onl_learning_smart_upload_v1';
const STORE_NAME = 'drafts';
const DRAFT_KEY = 'current_draft';
const FALLBACK_LS_KEY = 'onl_smart_upload_draft_fallback_v1';

function openDraftDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB không khả dụng'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB'));
  });
}

/**
 * Chuẩn hóa mảng câu hỏi để lưu an toàn (bỏ thuộc tính tạm isEditing & File object không tuần tự hóa JSON)
 */
function sanitizeQuestionsForStorage(questions = [], stripHeavyImages = false) {
  return (Array.isArray(questions) ? questions : []).map((q) => {
    const preview =
      typeof q.image_preview === 'string' && q.image_preview.startsWith('data:image')
        ? stripHeavyImages
          ? null
          : q.image_preview
        : null;
    return {
      ...q,
      isEditing: false,
      image_file: null,
      image_preview: preview,
    };
  });
}

/**
 * Lưu bản nháp vào IndexedDB (đầy đủ ảnh & file gốc) + bản dự phòng nhẹ vào localStorage
 */
export async function saveSmartUploadDraft(draft) {
  if (!draft) return false;

  const savedAt = Date.now();
  const payload = {
    ...draft,
    parsedQuestions: sanitizeQuestionsForStorage(draft.parsedQuestions, false),
    savedAt,
  };

  // Lưu file gốc dưới dạng Blob nếu dung lượng <= 30MB
  let fileBlob = null;
  if (draft.file instanceof Blob && draft.file.size <= 30 * 1024 * 1024) {
    fileBlob = draft.file;
  } else if (draft.fileBlob instanceof Blob && draft.fileBlob.size <= 30 * 1024 * 1024) {
    fileBlob = draft.fileBlob;
  }
  payload.fileBlob = fileBlob;
  payload.fileName = draft.file?.name || draft.fileName || '';
  payload.fileMime = draft.file?.type || draft.fileMime || '';
  delete payload.file;

  let savedToIdb = false;
  try {
    const db = await openDraftDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, DRAFT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    savedToIdb = true;
  } catch {
    savedToIdb = false;
  }

  // Luôn lưu thêm bản dự phòng gọn nhẹ vào localStorage (chỉ lưu chữ + code để không vượt 5MB)
  try {
    const lightPayload = {
      ...payload,
      fileBlob: null,
      parsedQuestions: sanitizeQuestionsForStorage(draft.parsedQuestions, true),
    };
    const serialized = JSON.stringify(lightPayload);
    if (serialized.length < 3_500_000) {
      localStorage.setItem(FALLBACK_LS_KEY, serialized);
    }
  } catch {
    // Bỏ qua nếu localStorage đầy; IndexedDB đã lưu đầy đủ
  }

  return savedToIdb;
}

/**
 * Đọc lại bản nháp đã lưu (ưu tiên IndexedDB đầy đủ ảnh & file gốc)
 */
export async function loadSmartUploadDraft() {
  let raw = null;

  try {
    const db = await openDraftDb();
    raw = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(DRAFT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    raw = null;
  }

  if (!raw) {
    try {
      const lsStr = localStorage.getItem(FALLBACK_LS_KEY);
      if (lsStr) raw = JSON.parse(lsStr);
    } catch {
      raw = null;
    }
  }

  if (!raw) return null;

  // Khôi phục lại đối tượng File từ fileBlob (hoặc dựng lại file .tex trực tiếp từ rawTexCode)
  let restoredFile = null;
  const restoredName = raw.fileName || (raw.fileType === 'tex' ? 'de-thi-nhap.tex' : 'de-thi-nhap');

  if (raw.fileBlob instanceof Blob) {
    try {
      restoredFile = new File([raw.fileBlob], restoredName, {
        type: raw.fileMime || raw.fileBlob.type || 'application/octet-stream',
      });
    } catch {
      restoredFile = raw.fileBlob;
    }
  } else if (raw.fileType === 'tex' && raw.rawTexCode) {
    try {
      restoredFile = new File([raw.rawTexCode], restoredName.endsWith('.tex') ? restoredName : `${restoredName}.tex`, {
        type: 'text/plain;charset=utf-8',
      });
    } catch {
      restoredFile = null;
    }
  }

  return {
    ...raw,
    restoredFile,
  };
}

/**
 * Xóa bản nháp sau khi đã xuất bản thành công hoặc khi giáo viên bấm "Quay lại / Hủy quét bài khác"
 */
export async function clearSmartUploadDraft() {
  try {
    localStorage.removeItem(FALLBACK_LS_KEY);
  } catch {
    // ignore
  }
  try {
    const db = await openDraftDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(DRAFT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * Đọc File ảnh tay thành Data URL (base64) để lưu bền bỉ trong bản nháp ngoại tuyến
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Không đọc được ảnh'));
    reader.readAsDataURL(file);
  });
}
