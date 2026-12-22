import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Edit3,
  Trash2,
  Check,
  ArrowUpCircle,
  Archive,
  RotateCcw,
  UserMinus,
  RefreshCw,
  GraduationCap,
  Calendar,
  CheckSquare,
  Square,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import {
  GRADE_BUCKETS,
  getClassGradeId,
  getClassSchoolYear,
  getDefaultSchoolYear,
  getGradeBadgeClass,
  getGradeLabel,
  getNextSchoolYear,
  getPromotedGradeId,
  getSchoolYearOptions,
  isClassArchived,
  normalizeGradeId,
  readClassMetaMap,
  suggestPromotedClassName,
} from '../utils/gradeHierarchy';
import {
  clearStudentsInClasses,
  createClassesBulk,
  deleteClassesSafely,
  promoteClassesForNewYear,
  setClassesArchivedBulk,
  updateClassInfo,
} from '../utils/classManagement';

/**
 * Cửa sổ Quản lý Lớp học & Tổng kết Cuối Năm Học (Portal tới document.body):
 *  - Thêm nhanh 1 hoặc nhiều lớp cùng lúc (VD: "10A1, 10A2, 10A3") theo Khối & Năm học
 *  - Sửa tên lớp, đổi Khối (10 / 11 / 12 / ĐGNL), đổi Năm học, làm mới mã mời
 *  - Chọn nhiều lớp hoặc chọn nhanh cả Khối 10 / Khối 11 / Khối 12:
 *      + Lên lớp tự động sang năm học mới (10A1 -> 11A1, 11a2 -> 12a2, Khối 12 -> Lưu trữ tốt nghiệp)
 *      + Dọn sạch học sinh khóa cũ (giữ nguyên lớp, thư mục & đề thi)
 *      + Lưu trữ / Khôi phục lớp năm học cũ
 *      + Xóa vĩnh viễn các lớp đã hết năm học (giữ nguyên Kho Đề Thi của giáo viên)
 */
export default function SchoolYearManagerModal({ onClose, onChanged }) {
  const [classes, setClasses] = useState([]);
  const [memberCounts, setMemberCounts] = useState({});
  const [metaMap, setMetaMap] = useState(() => readClassMetaMap());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Tab lọc lớp Đang hoạt động / Đã lưu trữ / Tất cả
  const [archiveTab, setArchiveTab] = useState('active'); // 'active' | 'archived' | 'all'
  const [selectedIds, setSelectedIds] = useState([]);

  // Form thêm nhanh nhiều lớp mới
  const [newClassInput, setNewClassInput] = useState('');
  const [newGradeId, setNewGradeId] = useState('10');
  const [newSchoolYear, setNewSchoolYear] = useState(() => getDefaultSchoolYear());

  // Năm học đích khi bấm Lên lớp hàng loạt
  const [targetSchoolYear, setTargetSchoolYear] = useState(() =>
    getNextSchoolYear(getDefaultSchoolYear())
  );

  // Chỉnh sửa trực tiếp 1 dòng lớp
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState('12');
  const [editYear, setEditYear] = useState(() => getDefaultSchoolYear());

  const yearOptions = useMemo(() => getSchoolYearOptions(), []);

  const flashMsg = useCallback((msg) => {
    setStatusMsg(msg);
    setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const teacherId = localStorage.getItem('user_id');
      const role = localStorage.getItem('user_role');
      let q = supabase.from('classes').select('*').order('created_at', { ascending: false });
      if (teacherId && role !== 'super_admin') {
        q = q.eq('teacher_id', teacherId);
      }
      const { data } = await q;
      const list = data || [];
      setClasses(list);
      setMetaMap(readClassMetaMap());

      if (list.length > 0) {
        const { data: mems } = await supabase
          .from('class_members')
          .select('class_id')
          .in('class_id', list.map((c) => c.id));
        const counts = {};
        for (const m of mems || []) {
          const cid = String(m.class_id);
          counts[cid] = (counts[cid] || 0) + 1;
        }
        setMemberCounts(counts);
      } else {
        setMemberCounts({});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose]);

  const activeCount = useMemo(
    () => classes.filter((c) => !isClassArchived(c, metaMap)).length,
    [classes, metaMap]
  );
  const archivedCount = useMemo(
    () => classes.filter((c) => isClassArchived(c, metaMap)).length,
    [classes, metaMap]
  );

  const visibleClasses = useMemo(() => {
    return classes.filter((cls) => {
      const arch = isClassArchived(cls, metaMap);
      if (archiveTab === 'active') return !arch;
      if (archiveTab === 'archived') return arch;
      return true;
    });
  }, [classes, archiveTab, metaMap]);

  const selectedClassObjects = useMemo(
    () => classes.filter((c) => selectedIds.includes(String(c.id))),
    [classes, selectedIds]
  );

  const toggleSelect = (id) => {
    const key = String(id);
    setSelectedIds((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const selectByGrade = (gradeId) => {
    const matched = visibleClasses
      .filter((c) => getClassGradeId(c) === gradeId)
      .map((c) => String(c.id));
    setSelectedIds(matched);
  };

  const selectAllVisible = () => {
    setSelectedIds(visibleClasses.map((c) => String(c.id)));
  };

  const handleBulkCreate = async (e) => {
    e.preventDefault();
    if (!newClassInput.trim()) return;
    setBusy(true);
    try {
      const created = await createClassesBulk({
        rawNames: newClassInput,
        gradeId: newGradeId,
        schoolYear: newSchoolYear,
      });
      setNewClassInput('');
      await loadClasses();
      onChanged?.();
      flashMsg(`✅ Đã thêm ${created.length} lớp học mới (${created.map((c) => c.name).join(', ')})!`);
    } catch (err) {
      alert('Lỗi thêm lớp: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (cls) => {
    setEditingId(String(cls.id));
    setEditName(cls.name || '');
    setEditGrade(getClassGradeId(cls));
    setEditYear(getClassSchoolYear(cls, metaMap));
  };

  const handleSaveEdit = async (cls, regenerateCode = false) => {
    setBusy(true);
    try {
      await updateClassInfo(cls, {
        name: editName,
        gradeId: editGrade,
        schoolYear: editYear,
        regenerateCode,
      });
      setEditingId(null);
      await loadClasses();
      onChanged?.();
      flashMsg(
        regenerateCode
          ? `✅ Đã cập nhật lớp "${editName}" và tạo mã mời mới!`
          : `✅ Đã cập nhật thông tin lớp "${editName}"!`
      );
    } catch (err) {
      alert('Lỗi sửa lớp: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkPromote = async () => {
    if (selectedClassObjects.length === 0) return;

    const previewLines = selectedClassObjects.map((cls) => {
      const curG = getClassGradeId(cls);
      const nextG = getPromotedGradeId(curG);
      if (nextG === 'graduated') {
        return `• ${cls.name} (Khối 12) → Lưu trữ tốt nghiệp (ẩn khỏi lớp đang học)`;
      }
      const nextName = suggestPromotedClassName(cls.name, curG);
      return `• ${cls.name} (${getGradeLabel(curG)}) → ${nextName} (${getGradeLabel(nextG)}) • Năm học ${targetSchoolYear}`;
    });

    const ok = window.confirm(
      `Xác nhận LÊN LỚP CUỐI NĂM cho ${selectedClassObjects.length} lớp đã chọn?\n\n${previewLines.join(
        '\n'
      )}\n\n(Đề thi và lịch sử điểm cũ vẫn được giữ nguyên an toàn!)`
    );
    if (!ok) return;

    setBusy(true);
    try {
      const res = await promoteClassesForNewYear(selectedClassObjects, targetSchoolYear);
      setSelectedIds([]);
      await loadClasses();
      onChanged?.();
      flashMsg(
        `🎓 Hoàn tất lên lớp: ${res.promotedCount} lớp đã lên khối mới${
          res.graduatedCount > 0 ? `, ${res.graduatedCount} lớp Khối 12 đã lưu trữ tốt nghiệp` : ''
        }!`
      );
    } catch (err) {
      alert('Lỗi lên lớp: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkClearStudents = async () => {
    if (selectedClassObjects.length === 0) return;
    const names = selectedClassObjects.map((c) => c.name).join(', ');
    const ok = window.confirm(
      `Dọn toàn bộ HỌC SINH KHÓA CŨ khỏi ${selectedClassObjects.length} lớp (${names})?\n\n` +
        `• Học sinh cũ sẽ được gỡ khỏi lớp + tự tạo mã mời mới.\n` +
        `• Tên lớp, thư mục và toàn bộ đề thi trong kho VẪN ĐƯỢC GIỮ NGUYÊN để đón khóa học sinh năm học mới.`
    );
    if (!ok) return;

    setBusy(true);
    try {
      await clearStudentsInClasses(
        selectedClassObjects.map((c) => c.id),
        { rotateInviteCode: true }
      );
      setSelectedIds([]);
      await loadClasses();
      onChanged?.();
      flashMsg(`🧹 Đã dọn học sinh cũ & cấp mã mời mới cho ${selectedClassObjects.length} lớp!`);
    } catch (err) {
      alert('Lỗi dọn học sinh: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkArchive = async (archiveFlag) => {
    if (selectedClassObjects.length === 0) return;
    setClassesArchivedBulk(
      selectedClassObjects.map((c) => c.id),
      archiveFlag
    );
    setSelectedIds([]);
    setMetaMap(readClassMetaMap());
    onChanged?.();
    flashMsg(
      archiveFlag
        ? `📦 Đã chuyển ${selectedClassObjects.length} lớp sang mục Lưu trữ cuối năm!`
        : `♻️ Đã khôi phục ${selectedClassObjects.length} lớp về trạng thái Đang hoạt động!`
    );
  };

  const handleBulkDelete = async (targetList = selectedClassObjects) => {
    if (targetList.length === 0) return;
    const names = targetList.map((c) => c.name).join(', ');
    const ok = window.confirm(
      `⚠️ XÓA VĨNH VIỄN ${targetList.length} LỚP HỌC (${names})?\n\n` +
        `• Danh sách thành viên, bảng tin và thư mục riêng của lớp sẽ bị xóa.\n` +
        `• Toàn bộ đề thi gốc trong Kho Đề Thi của bạn KHÔNG bị xóa.`
    );
    if (!ok) return;

    setBusy(true);
    try {
      await deleteClassesSafely(targetList.map((c) => c.id));
      setSelectedIds((prev) =>
        prev.filter((id) => !targetList.some((t) => String(t.id) === String(id)))
      );
      await loadClasses();
      onChanged?.();
      flashMsg(`🗑️ Đã xóa ${targetList.length} lớp học (${names}) thành công!`);
    } catch (err) {
      alert('Lỗi khi xóa lớp: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[130] bg-[#102a2c]/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="bg-white w-[96vw] max-w-6xl h-[92vh] max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-[#48D1CC]/80 flex flex-col overflow-hidden">
        {/* HEADER */}
        <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#7FFFD4] flex items-center gap-1.5">
              <GraduationCap size={14} /> Quản lý lớp học &amp; Kết thúc năm học
            </div>
            <h3 className="font-black text-lg sm:text-xl truncate">
              Thêm, Sửa, Lên Lớp &amp; Xóa Các Lớp Khi Hết Năm Học
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white/15 hover:bg-red-500 flex items-center justify-center transition-colors shrink-0"
            title="Đóng (Esc)"
          >
            <X size={20} />
          </button>
        </div>

        {/* NỘI DUNG CUỘN */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#FAFDFD] custom-scrollbar space-y-5">
          {statusMsg && (
            <div className="bg-[#7FFFD4]/30 border border-[#20B2AA] text-[#006D5B] px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2">
              <ShieldCheck size={17} /> {statusMsg}
            </div>
          )}

          {/* 1. THÊM NHANH 1 HOẶC NHIỀU LỚP CHO NĂM HỌC MỚI */}
          <form
            onSubmit={handleBulkCreate}
            className="bg-white rounded-2xl border border-[#AFEEEE] p-4 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-sm text-[#255456] flex items-center gap-1.5">
                <Plus size={16} className="text-[#008B8B]" /> Thêm nhanh lớp mới (hỗ trợ nhập nhiều lớp cách nhau bằng dấu phẩy)
              </h4>
              <span className="text-[11px] font-semibold text-[#5F9EA0]">
                VD: <code>10A1, 10A2, 10A3</code>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newClassInput}
                onChange={(e) => {
                  setNewClassInput(e.target.value);
                  const autoG = normalizeGradeId(e.target.value.split(',')[0] || '');
                  if (autoG !== 'other') setNewGradeId(autoG);
                }}
                placeholder="Nhập tên lớp (VD: 10A1, 10A2, 10A3)..."
                className="md:col-span-5 px-3.5 py-2.5 rounded-xl border border-[#5F9EA0]/40 bg-[#FAFDFD] text-sm font-bold text-[#255456] outline-none focus:bg-white focus:border-[#008B8B]"
              />
              <select
                value={newGradeId}
                onChange={(e) => setNewGradeId(e.target.value)}
                className="md:col-span-2 px-3 py-2.5 rounded-xl border border-[#5F9EA0]/40 bg-white text-xs font-bold text-[#255456] outline-none focus:border-[#008B8B]"
              >
                {GRADE_BUCKETS.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
              <select
                value={newSchoolYear}
                onChange={(e) => setNewSchoolYear(e.target.value)}
                className="md:col-span-3 px-3 py-2.5 rounded-xl border border-[#5F9EA0]/40 bg-white text-xs font-bold text-[#007575] outline-none focus:border-[#008B8B]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>Năm học {y}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy || !newClassInput.trim()}
                className="md:col-span-2 bg-[#008B8B] hover:bg-[#006D5B] disabled:opacity-50 text-white py-2.5 px-4 rounded-xl font-black text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus size={15} /> Thêm lớp
              </button>
            </div>
          </form>

          {/* 2. THANH CÔNG CỤ CHỌN HÀNG LOẠT & KẾT THÚC NĂM HỌC */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Tab Đang học / Lưu trữ */}
              <div className="flex bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] text-xs font-bold gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setArchiveTab('active');
                    setSelectedIds([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    archiveTab === 'active' ? 'bg-[#008B8B] text-white' : 'text-[#367588]'
                  }`}
                >
                  Đang hoạt động ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArchiveTab('archived');
                    setSelectedIds([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    archiveTab === 'archived' ? 'bg-[#255456] text-white' : 'text-[#367588]'
                  }`}
                >
                  Đã lưu trữ / Năm cũ ({archivedCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArchiveTab('all');
                    setSelectedIds([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    archiveTab === 'all' ? 'bg-[#008B8B] text-white' : 'text-[#367588]'
                  }`}
                >
                  Tất cả ({classes.length})
                </button>
              </div>

              {/* Chọn nhanh theo khối */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold text-[#5F9EA0] mr-0.5">Chọn nhanh:</span>
                {GRADE_BUCKETS.slice(0, 3).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => selectByGrade(g.id)}
                    className="px-2.5 py-1 rounded-lg bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#007575] border border-[#AFEEEE] font-bold transition-colors"
                  >
                    Cả {g.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="px-2.5 py-1 rounded-lg bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#255456] border border-[#AFEEEE] font-bold"
                >
                  Chọn hết
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-bold"
                  >
                    Bỏ chọn ({selectedIds.length})
                  </button>
                )}
              </div>
            </div>

            {/* Thanh thao tác cuối năm khi đã chọn >= 1 lớp */}
            <div
              className={`rounded-xl p-3 border transition-all flex flex-wrap items-center justify-between gap-2.5 ${
                selectedIds.length > 0
                  ? 'bg-[#E8F8F8] border-[#008B8B]/60'
                  : 'bg-[#FAFDFD] border-dashed border-gray-200 opacity-70'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#255456]">
                <span>Đã chọn {selectedIds.length} lớp</span>
                <span className="text-[#5F9EA0] font-semibold">• Lên năm học:</span>
                <select
                  value={targetSchoolYear}
                  onChange={(e) => setTargetSchoolYear(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#48D1CC] text-xs font-black text-[#007575] outline-none"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy || selectedIds.length === 0}
                  onClick={handleBulkPromote}
                  className="px-3 py-1.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs transition-colors"
                  title="Tự động đổi Khối 10->11, 11->12 (VD 10A1->11A1) và lưu trữ Khối 12 tốt nghiệp"
                >
                  <ArrowUpCircle size={14} /> Lên lớp năm mới
                </button>
                <button
                  type="button"
                  disabled={busy || selectedIds.length === 0}
                  onClick={handleBulkClearStudents}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs transition-colors"
                  title="Xóa toàn bộ học sinh cũ khỏi lớp và đổi mã mời mới, giữ lại tên lớp & đề thi"
                >
                  <UserMinus size={14} /> Dọn HS cũ
                </button>
                {archiveTab === 'archived' ? (
                  <button
                    type="button"
                    disabled={busy || selectedIds.length === 0}
                    onClick={() => handleBulkArchive(false)}
                    className="px-3 py-1.5 rounded-xl bg-[#006D5B] hover:bg-[#255456] disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <RotateCcw size={14} /> Khôi phục lớp
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || selectedIds.length === 0}
                    onClick={() => handleBulkArchive(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#367588] hover:bg-[#255456] disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Archive size={14} /> Lưu trữ cuối năm
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || selectedIds.length === 0}
                  onClick={() => handleBulkDelete(selectedClassObjects)}
                  className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Trash2 size={14} /> Xóa các lớp đã chọn
                </button>
              </div>
            </div>
          </div>

          {/* 3. DANH SÁCH LỚP CHI TIẾT (SỬA TRỰC TIẾP / XÓA / LƯU TRỮ TỪNG LỚP) */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-xs overflow-x-auto">
            {loading ? (
              <div className="py-12 text-center text-[#008B8B] font-bold flex items-center justify-center gap-2">
                <Loader2 size={20} className="animate-spin" /> Đang tải danh sách lớp...
              </div>
            ) : visibleClasses.length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-sm font-medium">
                Không có lớp học nào trong mục này.
              </div>
            ) : (
              <table className="w-full text-left text-sm min-w-[780px]">
                <thead className="bg-[#F4FAFA] border-b border-[#AFEEEE] text-[11px] uppercase text-[#5F9EA0]">
                  <tr>
                    <th className="p-3.5 w-10">Chọn</th>
                    <th className="p-3.5">Tên lớp</th>
                    <th className="p-3.5">Khối</th>
                    <th className="p-3.5">Năm học</th>
                    <th className="p-3.5">Mã mời</th>
                    <th className="p-3.5 text-center">Sĩ số</th>
                    <th className="p-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleClasses.map((cls) => {
                    const idStr = String(cls.id);
                    const isChecked = selectedIds.includes(idStr);
                    const isEditing = editingId === idStr;
                    const gradeId = getClassGradeId(cls);
                    const yearStr = getClassSchoolYear(cls, metaMap);
                    const archived = isClassArchived(cls, metaMap);
                    const count = memberCounts[idStr] || 0;

                    return (
                      <tr
                        key={cls.id}
                        className={`transition-colors ${
                          isChecked ? 'bg-[#AFEEEE]/20' : 'hover:bg-[#FAFDFD]'
                        }`}
                      >
                        <td className="p-3.5">
                          <button
                            type="button"
                            onClick={() => toggleSelect(cls.id)}
                            className="text-[#008B8B] hover:scale-105 transition-transform"
                          >
                            {isChecked ? <CheckSquare size={18} /> : <Square size={18} className="text-gray-300" />}
                          </button>
                        </td>

                        <td className="p-3.5">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border-2 border-[#008B8B] font-bold text-sm text-[#255456] outline-none bg-white"
                            />
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="font-black text-[#255456]">{cls.name}</span>
                              {archived && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                  Đã lưu trữ
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="p-3.5">
                          {isEditing ? (
                            <select
                              value={editGrade}
                              onChange={(e) => setEditGrade(e.target.value)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#48D1CC] bg-white text-xs font-bold text-[#255456]"
                            >
                              {GRADE_BUCKETS.map((g) => (
                                <option key={g.id} value={g.id}>{g.label}</option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${getGradeBadgeClass(
                                gradeId
                              )}`}
                            >
                              {getGradeLabel(gradeId)}
                            </span>
                          )}
                        </td>

                        <td className="p-3.5">
                          {isEditing ? (
                            <select
                              value={editYear}
                              onChange={(e) => setEditYear(e.target.value)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#48D1CC] bg-white text-xs font-bold text-[#007575]"
                            >
                              {yearOptions.map((y) => (
                                <option key={y} value={y}>{y}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#367588]">
                              <Calendar size={12} className="text-[#008B8B]" /> {yearStr}
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 font-mono font-black text-xs text-[#007575]">
                          {cls.invite_code}
                        </td>

                        <td className="p-3.5 text-center font-black text-xs text-[#255456]">
                          {count} HS
                        </td>

                        <td className="p-3.5 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSaveEdit(cls, false)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold inline-flex items-center gap-1"
                              >
                                <Check size={13} /> Lưu
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSaveEdit(cls, true)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold inline-flex items-center gap-1"
                                title="Lưu tên & tạo mã mời mới"
                              >
                                <RefreshCw size={12} /> Lưu + Đổi mã
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(cls)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <Edit3 size={13} /> Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setClassesArchivedBulk([cls.id], !archived);
                                  setMetaMap(readClassMetaMap());
                                  onChanged?.();
                                  flashMsg(
                                    !archived
                                      ? `📦 Đã lưu trữ lớp "${cls.name}"`
                                      : `♻️ Đã khôi phục lớp "${cls.name}"`
                                  );
                                }}
                                className="p-1.5 rounded-lg bg-[#F4FAFA] hover:bg-[#255456] text-[#367588] hover:text-white border border-[#AFEEEE] transition-colors"
                                title={archived ? 'Khôi phục lớp này' : 'Lưu trữ lớp hết năm học'}
                              >
                                {archived ? <RotateCcw size={14} /> : <Archive size={14} />}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleBulkDelete([cls])}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors"
                                title="Xóa vĩnh viễn lớp này"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-5 sm:px-7 py-3.5 bg-white border-t border-[#AFEEEE] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-[#5F9EA0] font-semibold">
            Mẹo cuối năm: Dùng <strong>Lên lớp năm mới</strong> để đẩy nhanh Khối 10→11, 11→12 và lưu trữ Khối 12 mà vẫn giữ toàn bộ đề thi &amp; lịch sử điểm.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-sm"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
}
