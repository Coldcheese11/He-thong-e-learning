import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import { Users, UserPlus, Trash2, Copy, Plus, GraduationCap, Send, Folder, FolderPlus, QrCode, Edit3, Check, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import ClassQrModal from '../components/ClassQrModal';
import {
  fetchFoldersByClass,
  createClassFolder,
  updateClassFolder,
  deleteClassFolder,
} from '../utils/classFolderSync';

export default function AdminClasses() {
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [classFolders, setClassFolders] = useState([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [loading, setLoading] = useState(false);
  const [qrClass, setQrClass] = useState(null);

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

  // Tạo lớp học mới
  const handleCreateClass = async (e) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const teacherId = localStorage.getItem('user_id');
    if (!teacherId) {
      alert('⚠️ Vui lòng đăng nhập bằng tài khoản Giáo viên để tạo lớp học mới!');
      return;
    }
    setLoading(true);
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase(); // Tạo mã ngẫu nhiên 6 chữ số

    try {
      const { data, error } = await supabase
        .from('classes')
        .insert([{ name: newClassName.trim(), teacher_id: teacherId, invite_code: inviteCode }])
        .select();

      if (error) throw error;
      setClasses([data[0], ...classes]);
      handleSelectClass(data[0]);
      setNewClassName('');
    } catch (error) {
      alert('Lỗi tạo lớp: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // ================= TÍNH NĂNG MỚI: XÓA LỚP =================
  const handleDeleteClass = async (classId) => {
    if (!window.confirm("⚠️ CẢNH BÁO: Bạn có chắc chắn muốn xóa lớp học này không? Mọi dữ liệu của lớp sẽ bị xóa vĩnh viễn!")) return;

    try {
      const { error } = await supabase
        .from('classes')
        .delete()
        .eq('id', classId);

      if (error) throw error;

      // Cập nhật lại UI sau khi xóa thành công
      const updatedClasses = classes.filter(c => c.id !== classId);
      setClasses(updatedClasses);

      // Nếu lớp đang chọn bị xóa, reset lại giao diện hoặc chọn lớp khác
      if (selectedClass?.id === classId) {
        setSelectedClass(null);
        setStudents([]);
        if (updatedClasses.length > 0) {
          handleSelectClass(updatedClasses[0]);
        }
      }
      
      alert("✅ Đã xóa lớp thành công!");
    } catch (error) {
      alert("❌ Lỗi khi xóa lớp: " + error.message);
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
      <div className="border-b border-[#AFEEEE]/60 pb-6">
        <h2 className="text-2xl font-bold text-[#255456]">Quản lý Lớp & Học viên</h2>
        <p className="text-gray-500">Tạo không gian lớp học và theo dõi tiến độ của học sinh.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* CỘT TRÁI: DANH SÁCH LỚP */}
        <div className="md:col-span-1 space-y-6">
          {/* Form tạo lớp */}
          <form onSubmit={handleCreateClass} className="bg-white p-6 rounded-2xl shadow-sm border border-[#AFEEEE]/70">
            <h3 className="font-bold text-[#255456] mb-4 flex items-center gap-2"><Plus size={18} className="text-[#008B8B]"/> Tạo Lớp Học Mới</h3>
            <input 
              type="text" 
              value={newClassName}
              onChange={e => setNewClassName(e.target.value)}
              placeholder="VD: Toán 10A1..."
              className="w-full px-4 py-3 rounded-xl border border-[#5F9EA0]/40 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none mb-3"
            />
            <button disabled={loading} className="w-full bg-[#008B8B] text-white font-bold py-3 rounded-xl hover:bg-[#006D5B] transition-colors">
              {loading ? 'Đang tạo...' : 'Tạo Lớp'}
            </button>
          </form>

          {/* List Lớp */}
          <div className="space-y-3">
            {classes.map(cls => (
              <div 
                key={cls.id} 
                onClick={() => handleSelectClass(cls)}
                className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex justify-between items-center ${selectedClass?.id === cls.id ? 'border-[#008B8B] bg-[#AFEEEE]/30' : 'border-transparent bg-white shadow-sm hover:border-[#48D1CC]/60'}`}
              >
                <div>
                  <h4 className={`font-bold ${selectedClass?.id === cls.id ? 'text-[#007575]' : 'text-[#255456]'}`}>{cls.name}</h4>
                  <p className="text-xs text-gray-500 mt-1">Mã mời: <span className="font-mono font-bold text-[#367588]">{cls.invite_code}</span></p>
                </div>
                <Users size={20} className={selectedClass?.id === cls.id ? 'text-[#008B8B]' : 'text-[#5F9EA0]'} />
              </div>
            ))}
          </div>
        </div>

        {/* CỘT PHẢI: CHI TIẾT HỌC VIÊN TRONG LỚP ĐƯỢC CHỌN */}
        <div className="md:col-span-2 bg-white rounded-2xl shadow-sm border border-[#AFEEEE]/70 p-6 flex flex-col min-h-[500px]">
          {selectedClass ? (
            <>
              {/* ĐÃ CHỈNH SỬA: Gom các nút vào một thẻ div để hiển thị ngang hàng đẹp mắt */}
              <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-6 pb-4 border-b border-[#AFEEEE]/50 gap-4">
                <div>
                  <h3 className="text-xl font-bold text-[#255456] flex items-center gap-2">
                    <GraduationCap className="text-[#008B8B]" /> Danh sách: {selectedClass.name}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">Sĩ số: {students.length} học sinh</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-2">
                  {/* NÚT XÓA LỚP */}
                  <button 
                    onClick={() => handleDeleteClass(selectedClass.id)}
                    className="bg-red-50 text-red-600 px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-red-100 transition-colors"
                    title="Xóa toàn bộ lớp học"
                  >
                    <Trash2 size={18} /> Xóa Lớp
                  </button>

                  <button 
                    onClick={() => copyInviteCode(selectedClass.invite_code)}
                    className="bg-[#7FFFD4]/25 text-[#006D5B] border border-[#20B2AA]/40 px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-[#7FFFD4]/45 transition-colors"
                  >
                    <Copy size={18} /> Copy Mã
                  </button>

                  <button
                    type="button"
                    onClick={() => setQrClass(selectedClass)}
                    className="bg-[#AFEEEE]/55 text-[#006D5B] border border-[#008B8B]/40 px-4 py-3 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-[#48D1CC]/45 transition-colors"
                    title="Tạo mã QR để học sinh quét vào thẳng lớp"
                  >
                    <QrCode size={18} /> Tạo Mã QR
                  </button>

                  <Link 
                    to={`/classroom/${selectedClass.id}`}
                    className="flex items-center gap-2 bg-gradient-to-r from-[#008B8B] to-[#367588] text-white px-5 py-3 rounded-xl font-bold shadow-lg shadow-[#48D1CC]/30 hover:scale-105 active:scale-95 transition-all group"
                  >
                    <div className="bg-white/20 p-1 rounded-lg group-hover:rotate-12 transition-transform">
                      <Send size={16} />
                    </div>
                    <span>Thư Mục & Bảng Tin</span>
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
    </div>
  );
}