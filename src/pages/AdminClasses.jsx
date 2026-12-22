import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import { Users, UserPlus, Trash2, Copy, Plus, GraduationCap, Send, Folder, FolderOpen, FolderPlus, QrCode, Edit3, Check, X, Archive, RotateCcw, Calendar, UserMinus, Settings2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import ClassQrModal from '../components/ClassQrModal';
import SchoolYearManagerModal from '../components/SchoolYearManagerModal';
import {
  fetchFoldersByClass,
  createClassFolder,
  updateClassFolder,
  deleteClassFolder,
} from '../utils/classFolderSync';
import {
  CLASSES_UPDATED_EVENT,
  GRADE_BUCKETS,
  getClassGradeId,
  getClassSchoolYear,
  getDefaultSchoolYear,
  getGradeLabel,
  getGradeBadgeClass,
  getSchoolYearOptions,
  isClassArchived,
  normalizeGradeId,
  readClassGradeMap,
  readClassMetaMap,
  saveClassGradeId,
} from '../utils/gradeHierarchy';
import {
  clearStudentsInClasses,
  createClassesBulk,
  deleteClassesSafely,
  setClassesArchivedBulk,
  updateClassInfo,
} from '../utils/classManagement';

export default function AdminClasses() {
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [classFolders, setClassFolders] = useState([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [newClassGrade, setNewClassGrade] = useState('12');
  const [newClassYear, setNewClassYear] = useState(() => getDefaultSchoolYear());
  const [selectedGradeTab, setSelectedGradeTab] = useState('all'); // 'all' | '10' | '11' | '12' | 'other'
  const [archiveTab, setArchiveTab] = useState('active'); // 'active' | 'archived'
  const [classGradeMap, setClassGradeMap] = useState(() => readClassGradeMap());
  const [classMetaMap, setClassMetaMap] = useState(() => readClassMetaMap());
  const [editingClassMode, setEditingClassMode] = useState(false);
  const [editClassName, setEditClassName] = useState('');
  const [editClassGrade, setEditClassGrade] = useState('12');
  const [editClassYear, setEditClassYear] = useState(() => getDefaultSchoolYear());
  const [showYearModal, setShowYearModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [qrClass, setQrClass] = useState(null);
  const yearOptions = useMemo(() => getSchoolYearOptions(), []);

  // Lấy danh sách học sinh & thư mục khi bấm vào một lớp
  const handleSelectClass = useCallback(async (cls) => {
    setSelectedClass(cls);
    const [{ data }, folderRes] = await Promise.all([
      supabase
        .from('class_members')
        .select('id, joined_at, users(full_name, email, phone_number)')
        .eq('class_id', cls.id)
        .order('joined_at', { ascending: false }),
      fetchFoldersByClass(cls.id),
    ]);

    if (data) setStudents(data);
    setClassFolders(folderRes.folders || []);
  }, []);

  const handleAddFolder = async (e) => {
    e.preventDefault();
    if (!selectedClass || !newFolderName.trim()) return;
    try {
      await createClassFolder({
        classId: selectedClass.id,
        name: newFolderName.trim(),
        order: classFolders.length + 1,
      });
      setNewFolderName('');
      const res = await fetchFoldersByClass(selectedClass.id);
      setClassFolders(res.folders || []);
    } catch (err) {
      alert('Lỗi tạo thư mục: ' + err.message);
    }
  };

  const handleStartRenameFolder = (folder) => {
    setEditingFolderId(folder.id);
    setEditFolderName(folder.name || '');
  };

  const handleSaveRenameFolder = async (e, folder) => {
    e.preventDefault();
    const cleanName = editFolderName.trim();
    if (!selectedClass || !cleanName) return;
    try {
      await updateClassFolder(folder, { name: cleanName, description: folder.description || '' });
      setEditingFolderId(null);
      setEditFolderName('');
      const res = await fetchFoldersByClass(selectedClass.id);
      setClassFolders(res.folders || []);
    } catch (err) {
      alert('Lỗi đổi tên thư mục: ' + err.message);
    }
  };

  const handleRemoveFolder = async (folder) => {
    if (!window.confirm(`Xóa thư mục "${folder.name}" của lớp ${selectedClass?.name}?`)) return;
    try {
      await deleteClassFolder(folder);
      const res = await fetchFoldersByClass(selectedClass.id);
      setClassFolders(res.folders || []);
    } catch (err) {
      alert('Lỗi xóa thư mục: ' + err.message);
    }
  };

  // Lấy danh sách Lớp học của Giáo viên này
  const fetchClasses = useCallback(async () => {
    const teacherId = localStorage.getItem('user_id');
    const role = localStorage.getItem('user_role');
    if (!teacherId && role !== 'super_admin') return;

    let query = supabase.from('classes').select('*').order('created_at', { ascending: false });
    if (teacherId && role !== 'super_admin') {
      query = query.eq('teacher_id', teacherId);
    }

    const { data } = await query;

    if (data) {
      setClasses(data);
      if (data.length > 0) handleSelectClass(data[0]);
    }
  }, [handleSelectClass]);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  useEffect(() => {
    const onUpdated = () => {
      setClassGradeMap(readClassGradeMap());
      setClassMetaMap(readClassMetaMap());
      fetchClasses();
    };
    window.addEventListener(CLASSES_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CLASSES_UPDATED_EVENT, onUpdated);
  }, [fetchClasses]);

  // Tạo 1 hoặc nhiều lớp học mới (hỗ trợ nhập "10A1, 10A2")
  const handleCreateClass = async (e) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    setLoading(true);
    try {
      const created = await createClassesBulk({
        rawNames: newClassName,
        gradeId: newClassGrade,
        schoolYear: newClassYear,
      });
      setClassGradeMap(readClassGradeMap());
      setClassMetaMap(readClassMetaMap());
      setClasses((prev) => [...created, ...prev]);
      if (created[0]) handleSelectClass(created[0]);
      setNewClassName('');
    } catch (error) {
      alert('Lỗi tạo lớp: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChangeClassGrade = (classId, nextGrade) => {
    saveClassGradeId(classId, nextGrade);
    setClassGradeMap(readClassGradeMap());
    setClassMetaMap(readClassMetaMap());
  };

  const handleStartEditClass = (cls) => {
    setEditingClassMode(true);
    setEditClassName(cls.name || '');
    setEditClassGrade(getClassGradeId(cls, classGradeMap));
    setEditClassYear(getClassSchoolYear(cls, classMetaMap));
  };

  const handleSaveEditClass = async (e, regenerateCode = false) => {
    if (e) e.preventDefault();
    if (!selectedClass) return;
    try {
      const updated = await updateClassInfo(selectedClass, {
        name: editClassName,
        gradeId: editClassGrade,
        schoolYear: editClassYear,
        regenerateCode,
      });
      setClasses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setSelectedClass(updated);
      setClassGradeMap(readClassGradeMap());
      setClassMetaMap(readClassMetaMap());
      setEditingClassMode(false);
      alert(regenerateCode ? '✅ Đã sửa lớp & tạo mã mời mới!' : '✅ Đã cập nhật thông tin lớp!');
    } catch (err) {
      alert('Lỗi sửa lớp: ' + err.message);
    }
  };

  const handleClearOldStudents = async (cls) => {
    if (
      !window.confirm(
        `Dọn sạch học sinh khóa cũ trong lớp "${cls.name}" và tạo mã mời mới?\n\n(Tên lớp, thư mục và các đề thi vẫn giữ nguyên cho năm học mới)`
      )
    ) {
      return;
    }
    try {
      await clearStudentsInClasses([cls.id], { rotateInviteCode: true });
      setStudents([]);
      await fetchClasses();
      alert(`✅ Đã dọn sạch học sinh cũ & cấp mã mời mới cho lớp ${cls.name}!`);
    } catch (err) {
      alert('Lỗi dọn học sinh: ' + err.message);
    }
  };

  const handleToggleArchiveClass = (cls) => {
    const nextArchived = !isClassArchived(cls, classMetaMap);
    setClassesArchivedBulk([cls.id], nextArchived);
    setClassMetaMap(readClassMetaMap());
    alert(
      nextArchived
        ? `📦 Đã chuyển lớp "${cls.name}" sang mục Lưu trữ cuối năm (vẫn giữ nguyên lịch sử điểm).`
        : `♻️ Đã khôi phục lớp "${cls.name}" về danh sách Đang hoạt động.`
    );
  };

  const classesInArchiveScope = useMemo(
    () =>
      classes.filter((cls) =>
        archiveTab === 'archived'
          ? isClassArchived(cls, classMetaMap)
          : !isClassArchived(cls, classMetaMap)
      ),
    [classes, archiveTab, classMetaMap]
  );

  const gradeClassCounts = useMemo(() => {
    const counts = { all: classesInArchiveScope.length, '10': 0, '11': 0, '12': 0, other: 0 };
    for (const cls of classesInArchiveScope) {
      const gid = getClassGradeId(cls, classGradeMap);
      counts[gid] = (counts[gid] || 0) + 1;
    }
    return counts;
  }, [classesInArchiveScope, classGradeMap]);

  const visibleClasses = useMemo(() => {
    if (selectedGradeTab === 'all') return classesInArchiveScope;
    return classesInArchiveScope.filter(
      (cls) => getClassGradeId(cls, classGradeMap) === selectedGradeTab
    );
  }, [classesInArchiveScope, selectedGradeTab, classGradeMap]);

  // ================= XÓA AN TOÀN 1 LỚP =================
  const handleDeleteClass = async (classId) => {
    if (
      !window.confirm(
        '⚠️ Xác nhận XÓA LỚP HỌC này?\n\n• Thành viên, bảng tin và thư mục riêng của lớp sẽ bị xóa.\n• Đề thi gốc trong Kho Đề Thi của bạn KHÔNG bị xóa.'
      )
    ) {
      return;
    }

    try {
      await deleteClassesSafely([classId]);
      const updatedClasses = classes.filter((c) => c.id !== classId);
      setClasses(updatedClasses);
      setClassGradeMap(readClassGradeMap());
      setClassMetaMap(readClassMetaMap());

      if (selectedClass?.id === classId) {
        setSelectedClass(null);
        setStudents([]);
        setEditingClassMode(false);
        if (updatedClasses.length > 0) {
          handleSelectClass(updatedClasses[0]);
        }
      }

      alert('✅ Đã xóa lớp thành công!');
    } catch (error) {
      alert('❌ Lỗi khi xóa lớp: ' + error.message);
    }
  };

  // Xóa học sinh khỏi lớp
  const handleKickStudent = async (memberId) => {
    if (!window.confirm("Bạn có chắc muốn xóa học sinh này khỏi lớp?")) return;
    await supabase.from('class_members').delete().eq('id', memberId);
    setStudents(students.filter(s => s.id !== memberId));
  };

  // Copy mã mời
  const copyInviteCode = (code) => {
    navigator.clipboard.writeText(code);
    alert(`Đã copy mã mời: ${code}`);
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="border-b border-[#AFEEEE]/60 pb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#255456]">Quản lý Lớp &amp; Học viên (Theo Khối 10 / 11 / 12)</h2>
          <p className="text-gray-500 text-sm mt-1">
            Chọn Khối → Chọn Lớp → Vào thư mục đề • Hỗ trợ thêm, sửa, lên lớp, dọn HS cũ và xóa hàng loạt khi hết năm học.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] text-xs font-bold gap-1">
            <button
              type="button"
              onClick={() => setArchiveTab('active')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                archiveTab === 'active' ? 'bg-[#008B8B] text-white' : 'text-[#367588]'
              }`}
            >
              Đang hoạt động ({classes.filter((c) => !isClassArchived(c, classMetaMap)).length})
            </button>
            <button
              type="button"
              onClick={() => setArchiveTab('archived')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                archiveTab === 'archived' ? 'bg-[#255456] text-white' : 'text-[#367588]'
              }`}
            >
              Lưu trữ năm cũ ({classes.filter((c) => isClassArchived(c, classMetaMap)).length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowYearModal(true)}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm shadow-sm transition-all"
          >
            <Settings2 size={16} /> Kết thúc năm học (Lên lớp / Sửa / Xóa)
          </button>
        </div>
      </div>

      {/* THANH THƯ MỤC KHỐI LỚP: KHỐI 10 / KHỐI 11 / KHỐI 12 / ĐGNL */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setSelectedGradeTab('all')}
          className={`px-3.5 py-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
            selectedGradeTab === 'all'
              ? 'bg-[#AFEEEE]/45 border-[#008B8B] text-[#006D5B] shadow-xs'
              : 'bg-white border-[#AFEEEE]/70 text-[#367588] hover:border-[#48D1CC]'
          }`}
        >
          <span className="font-black text-xs sm:text-sm truncate">📁 Tất cả khối</span>
          <span className="text-xs font-black px-2 py-0.5 rounded-full bg-[#F4FAFA] text-[#007575]">
            {gradeClassCounts.all}
          </span>
        </button>

        {GRADE_BUCKETS.map((g) => {
          const active = selectedGradeTab === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGradeTab(g.id)}
              className={`px-3.5 py-3 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
                active
                  ? 'bg-[#AFEEEE]/50 border-[#008B8B] text-[#006D5B] shadow-xs'
                  : 'bg-white border-[#AFEEEE]/70 text-[#255456] hover:border-[#48D1CC]'
              }`}
            >
              <span className="font-black text-xs sm:text-sm truncate inline-flex items-center gap-1.5">
                {active ? (
                  <FolderOpen size={16} className="text-[#008B8B] shrink-0" />
                ) : (
                  <Folder size={16} className="text-[#5F9EA0] shrink-0" />
                )}
                <span className="truncate">{g.label}</span>
              </span>
              <span className="text-xs font-black px-2 py-0.5 rounded-full bg-[#F4FAFA] text-[#007575]">
                {gradeClassCounts[g.id] || 0}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* CỘT TRÁI: DANH SÁCH LỚP TRONG KHỐI */}
        <div className="md:col-span-1 space-y-5">
          {/* Form tạo lớp kèm chọn Khối & Năm học */}
          <form onSubmit={handleCreateClass} className="bg-white p-5 rounded-2xl shadow-sm border border-[#AFEEEE]/70 space-y-3">
            <h3 className="font-bold text-[#255456] flex items-center gap-2">
              <Plus size={18} className="text-[#008B8B]"/> Tạo Lớp Học Mới
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newClassGrade}
                onChange={(e) => setNewClassGrade(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-[#5F9EA0]/40 bg-[#F4FAFA] text-xs font-bold text-[#255456] outline-none focus:border-[#008B8B]"
                title="Chọn khối lớp"
              >
                {GRADE_BUCKETS.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
              <select
                value={newClassYear}
                onChange={(e) => setNewClassYear(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-[#5F9EA0]/40 bg-[#F4FAFA] text-xs font-bold text-[#007575] outline-none focus:border-[#008B8B]"
                title="Chọn năm học"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>NH {y}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newClassName}
              onChange={(e) => {
                const val = e.target.value;
                setNewClassName(val);
                const autoG = normalizeGradeId(val.split(',')[0] || val);
                if (autoG !== 'other') setNewClassGrade(autoG);
              }}
              placeholder="VD: 12A1 hoặc 10A1, 10A2..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#5F9EA0]/40 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm font-medium"
            />
            <button disabled={loading} className="w-full bg-[#008B8B] text-white font-bold py-2.5 rounded-xl hover:bg-[#006D5B] transition-colors text-sm">
              {loading ? 'Đang tạo...' : '+ Tạo Lớp Vào Khối'}
            </button>
          </form>

          {/* List Lớp thuộc Khối đang chọn */}
          <div className="space-y-2.5">
            {visibleClasses.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl border border-dashed border-[#5F9EA0]/40 text-center text-xs text-gray-500">
                Chưa có lớp nào trong <strong>{selectedGradeTab === 'all' ? 'hệ thống' : getGradeLabel(selectedGradeTab)}</strong>.
              </div>
            ) : (
              visibleClasses.map((cls) => {
                const clsGradeId = getClassGradeId(cls, classGradeMap);
                return (
                  <div
                    key={cls.id}
                    onClick={() => handleSelectClass(cls)}
                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex justify-between items-center gap-2 ${
                      selectedClass?.id === cls.id
                        ? 'border-[#008B8B] bg-[#AFEEEE]/30'
                        : 'border-transparent bg-white shadow-sm hover:border-[#48D1CC]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className={`font-bold truncate ${selectedClass?.id === cls.id ? 'text-[#007575]' : 'text-[#255456]'}`}>
                          {cls.name}
                        </h4>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${getGradeBadgeClass(clsGradeId)}`}>
                          {getGradeLabel(clsGradeId)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Mã mời: <span className="font-mono font-bold text-[#367588]">{cls.invite_code}</span>
                      </p>
                    </div>
                    <Users size={20} className={`shrink-0 ${selectedClass?.id === cls.id ? 'text-[#008B8B]' : 'text-[#5F9EA0]'}`} />
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CỘT PHẢI: CHI TIẾT HỌC VIÊN TRONG LỚP ĐƯỢC CHỌN */}
        <div className="md:col-span-2 bg-white rounded-2xl shadow-sm border border-[#AFEEEE]/70 p-6 flex flex-col min-h-[500px]">
          {selectedClass ? (
            <>
              {/* ĐÃ CHỈNH SỬA: Hỗ trợ Sửa tên/khối/năm học, Dọn HS cũ, Lưu trữ & Xóa lớp */}
              <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 pb-4 border-b border-[#AFEEEE]/50 gap-4">
                <div className="flex-1 min-w-0">
                  {editingClassMode ? (
                    <form onSubmit={(e) => handleSaveEditClass(e, false)} className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        required
                        value={editClassName}
                        onChange={(e) => setEditClassName(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border-2 border-[#008B8B] font-bold text-sm text-[#255456] outline-none w-44"
                        placeholder="Tên lớp..."
                      />
                      <select
                        value={editClassGrade}
                        onChange={(e) => setEditClassGrade(e.target.value)}
                        className="text-xs font-bold px-2.5 py-2 rounded-xl border border-[#48D1CC] bg-[#F4FAFA] text-[#255456]"
                      >
                        {GRADE_BUCKETS.map((g) => (
                          <option key={g.id} value={g.id}>{g.label}</option>
                        ))}
                      </select>
                      <select
                        value={editClassYear}
                        onChange={(e) => setEditClassYear(e.target.value)}
                        className="text-xs font-bold px-2.5 py-2 rounded-xl border border-[#48D1CC] bg-[#F4FAFA] text-[#007575]"
                      >
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>NH {y}</option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-3 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Check size={14} /> Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingClassMode(false)}
                        className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold"
                      >
                        Hủy
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xl font-bold text-[#255456] flex items-center gap-2">
                          <GraduationCap className="text-[#008B8B]" /> Danh sách: {selectedClass.name}
                        </h3>
                        <select
                          value={getClassGradeId(selectedClass, classGradeMap)}
                          onChange={(e) => handleChangeClassGrade(selectedClass.id, e.target.value)}
                          className="text-xs font-black px-2.5 py-1 rounded-lg border border-[#48D1CC] bg-[#F4FAFA] text-[#007575] outline-none"
                          title="Đổi khối của lớp này"
                        >
                          {GRADE_BUCKETS.map((g) => (
                            <option key={g.id} value={g.id}>{g.label}</option>
                          ))}
                        </select>
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg bg-[#F4FAFA] border border-[#AFEEEE] text-[#367588]">
                          <Calendar size={12} className="text-[#008B8B]" /> NH {getClassSchoolYear(selectedClass, classMetaMap)}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        Sĩ số: {students.length} học sinh • Mã mời: <b className="font-mono text-[#007575]">{selectedClass.invite_code}</b>
                      </p>
                    </>
                  )}
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartEditClass(selectedClass)}
                    className="bg-[#AFEEEE]/45 text-[#007575] border border-[#48D1CC]/50 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-[#008B8B] hover:text-white transition-colors"
                    title="Đổi tên lớp, khối hoặc năm học"
                  >
                    <Edit3 size={15} /> Sửa lớp
                  </button>

                  <button
                    type="button"
                    onClick={() => handleClearOldStudents(selectedClass)}
                    className="bg-amber-50 text-amber-800 border border-amber-200 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-amber-500 hover:text-white transition-colors"
                    title="Xóa học sinh khóa cũ & đổi mã mời mới (giữ nguyên lớp và đề thi)"
                  >
                    <UserMinus size={15} /> Dọn HS cũ
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleArchiveClass(selectedClass)}
                    className="bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-[#255456] hover:text-white transition-colors"
                    title="Lưu trữ hoặc khôi phục lớp cuối năm"
                  >
                    {isClassArchived(selectedClass, classMetaMap) ? (
                      <>
                        <RotateCcw size={15} /> Khôi phục
                      </>
                    ) : (
                      <>
                        <Archive size={15} /> Lưu trữ
                      </>
                    )}
                  </button>

                  {/* NÚT XÓA LỚP */}
                  <button 
                    onClick={() => handleDeleteClass(selectedClass.id)}
                    className="bg-red-50 text-red-600 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-red-600 hover:text-white transition-colors"
                    title="Xóa lớp học (đề thi trong kho không bị xóa)"
                  >
                    <Trash2 size={15} /> Xóa Lớp
                  </button>

                  <button 
                    onClick={() => copyInviteCode(selectedClass.invite_code)}
                    className="bg-[#7FFFD4]/25 text-[#006D5B] border border-[#20B2AA]/40 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-[#7FFFD4]/45 transition-colors"
                  >
                    <Copy size={15} /> Copy Mã
                  </button>

                  <button
                    type="button"
                    onClick={() => setQrClass(selectedClass)}
                    className="bg-[#AFEEEE]/55 text-[#006D5B] border border-[#008B8B]/40 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-[#48D1CC]/45 transition-colors"
                    title="Tạo mã QR để học sinh quét vào thẳng lớp"
                  >
                    <QrCode size={15} /> Mã QR
                  </button>

                  <Link 
                    to={`/classroom/${selectedClass.id}`}
                    className="flex items-center gap-1.5 bg-gradient-to-r from-[#008B8B] to-[#367588] text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all group"
                  >
                    <Send size={14} />
                    <span>Thư Mục &amp; Bảng Tin</span>
                  </Link>
                </div>
              </div>

              {/* QUẢN LÝ NHANH THƯ MỤC RIÊNG CỦA LỚP */}
              <div className="mb-6 bg-[#F4FAFA] rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-black text-sm text-[#255456] flex items-center gap-2">
                    <Folder size={16} className="text-[#008B8B]" /> Thư mục riêng của lớp ({classFolders.length})
                  </h4>
                  <form onSubmit={handleAddFolder} className="flex gap-2">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Tên thư mục mới (VD: Chương 1)..."
                      className="px-3 py-1.5 text-xs bg-white border border-[#5F9EA0]/40 rounded-lg outline-none focus:border-[#008B8B]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-3 py-1.5 rounded-lg text-xs font-bold shrink-0"
                    >
                      <FolderPlus size={14} /> Tạo
                    </button>
                  </form>
                </div>

                {classFolders.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    Chưa có thư mục riêng. Tạo thư mục để phân loại bài đọc, thông báo, link file & đề thi cho học sinh lớp này.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {classFolders.map((folder) =>
                      editingFolderId === folder.id ? (
                        <form
                          key={folder.id}
                          onSubmit={(e) => handleSaveRenameFolder(e, folder)}
                          className="inline-flex items-center gap-1 bg-white border-2 border-[#008B8B] px-2 py-1 rounded-xl shadow-xs"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editFolderName}
                            onChange={(e) => setEditFolderName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingFolderId(null);
                                setEditFolderName('');
                              }
                            }}
                            className="w-36 px-2 py-0.5 text-xs font-bold text-[#255456] outline-none"
                          />
                          <button
                            type="submit"
                            className="p-1 text-white bg-[#008B8B] hover:bg-[#006D5B] rounded-lg"
                            title="Lưu tên mới"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolderId(null);
                              setEditFolderName('');
                            }}
                            className="p-1 text-gray-500 hover:bg-gray-100 rounded-lg"
                            title="Hủy"
                          >
                            <X size={12} />
                          </button>
                        </form>
                      ) : (
                        <span
                          key={folder.id}
                          className="inline-flex items-center gap-1.5 bg-white border border-[#48D1CC]/60 text-[#007575] px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs"
                        >
                          <Folder size={13} className="text-[#008B8B]" />
                          <span>{folder.name}</span>
                          <button
                            type="button"
                            onClick={() => handleStartRenameFolder(folder)}
                            className="ml-1 text-[#367588] hover:text-[#008B8B]"
                            title="Đổi tên thư mục"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFolder(folder)}
                            className="text-red-400 hover:text-red-600"
                            title="Xóa thư mục"
                          >
                            <Trash2 size={12} />
                          </button>
                        </span>
                      )
                    )}
                  </div>
                )}
              </div>

              {students.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-400 py-8">
                  <UserPlus size={48} className="mb-4 opacity-50 text-[#5F9EA0]" />
                  <p>Lớp học chưa có thành viên nào.</p>
                  <p className="text-sm mt-1">Gửi mã <b className="text-[#007575] bg-[#AFEEEE]/45 px-2 py-1 rounded">{selectedClass.invite_code}</b> hoặc tạo mã QR cho học sinh quét vào lớp ngay.</p>
                  <button
                    type="button"
                    onClick={() => setQrClass(selectedClass)}
                    className="mt-4 inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-colors"
                  >
                    <QrCode size={17} /> Tạo Mã QR Mời Vào Lớp
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {students.map((student, idx) => (
                    <div key={student.id} className="flex justify-between items-center p-4 bg-[#F4FAFA] rounded-xl border border-[#AFEEEE]/60 hover:bg-white hover:shadow-sm transition-all">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[#AFEEEE]/50 text-[#007575] rounded-full flex items-center justify-center font-bold">
                          {idx + 1}
                        </div>
                        <div>
                          <p className="font-bold text-[#255456]">{student.users?.full_name || 'Học sinh ẩn danh'}</p>
                          <p className="text-xs text-gray-500">
                            {student.users?.email ? `Email: ${student.users.email}` : ''}
                            {student.users?.email && student.users?.phone_number ? ' • ' : ''}
                            {student.users?.phone_number ? `SĐT: ${student.users.phone_number}` : ''}
                            {(student.users?.email || student.users?.phone_number) ? ' • ' : ''}
                            Tham gia: {new Date(student.joined_at).toLocaleDateString('vi-VN')}
                          </p>
                        </div>
                      </div>
                      <button onClick={() => handleKickStudent(student.id)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Xóa khỏi lớp">
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400">
              Hãy chọn hoặc tạo một lớp học bên trái để xem danh sách.
            </div>
          )}
        </div>
      </div>

      {qrClass && <ClassQrModal classInfo={qrClass} onClose={() => setQrClass(null)} />}
      {showYearModal && (
        <SchoolYearManagerModal
          onClose={() => setShowYearModal(false)}
          onChanged={() => {
            setClassGradeMap(readClassGradeMap());
            setClassMetaMap(readClassMetaMap());
            fetchClasses();
          }}
        />
      )}
    </div>
  );
}