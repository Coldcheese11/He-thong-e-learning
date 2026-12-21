import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../supabaseClient';
import {
  Search, FileText, Clock, Settings, Copy, Trash2, Filter, Globe,
  Lock, BookOpen, UserPlus, Users, X, Save, Calendar, Plus,
  Folder, FolderPlus, Edit3, Check, MoveRight, Eye
} from 'lucide-react';
import { Link } from 'react-router-dom';
import SafeLatex from './SafeLatex';
import ExamPreviewModal from '../components/ExamPreviewModal';
import {
  formatVietnamDateTime,
  getExamWindowStatus,
  toDatetimeLocalValue,
} from '../utils/examGrading';
import { notifyClassMembers } from '../utils/notifications';
import { fetchFoldersByClassIds } from '../utils/classFolderSync';
import {
  fetchExamFolders,
  createExamFolder,
  updateExamFolder,
  deleteExamFolder,
  assignExamToFolder,
  readLocalExamFolderMap,
} from '../utils/examFolderSync';

export default function AdminExams() {
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');
  const [classes, setClasses] = useState([]);
  const [classFolders, setClassFolders] = useState([]);

  // THƯ MỤC KHO ĐỀ THI (Tạo / Sửa / Đổi tên / Xóa / Di chuyển đề)
  const [examFolders, setExamFolders] = useState([]);
  const [examFoldersSupabaseReady, setExamFoldersSupabaseReady] = useState(true);
  const [localFolderMap, setLocalFolderMap] = useState(() => readLocalExamFolderMap());
  const [selectedExamFolder, setSelectedExamFolder] = useState('all'); // 'all' | 'unassigned' | folder.id
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderDesc, setEditFolderDesc] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);
  const [folderStatusMsg, setFolderStatusMsg] = useState('');

  // Popup giao bài cho lớp + chọn thư mục + hạn nộp
  const [openDropdownId, setOpenDropdownId] = useState(null);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignFolderId, setAssignFolderId] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');

  // Modal Chỉnh sửa đề thi & câu hỏi + Modal Xem trước đề
  const [editingExam, setEditingExam] = useState(null);
  const [previewExam, setPreviewExam] = useState(null);
  const [editTab, setEditTab] = useState('info');
  const [editForm, setEditForm] = useState({
    title: '',
    subject_id: '',
    folder_id: '',
    grade: 'Khối 12',
    duration: 45,
    is_public: false,
    is_shuffle_questions: false,
    is_shuffle_options: false,
    start_time: '',
    end_time: '',
  });
  const [examQuestions, setExamQuestions] = useState([]);
  const [pdfAnswerKey, setPdfAnswerKey] = useState({ answers: {}, types: {} });
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const flashFolderMsg = useCallback((msg) => {
    setFolderStatusMsg(msg);
    setTimeout(() => {
      setFolderStatusMsg((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  const loadExamFolders = useCallback(async () => {
    const res = await fetchExamFolders();
    setExamFolders(res.folders || []);
    setExamFoldersSupabaseReady(res.supabaseReady);
    setLocalFolderMap(readLocalExamFolderMap());
  }, []);

  useEffect(() => {
    fetchData();
    fetchClasses();
    loadExamFolders();
  }, [loadExamFolders]);

  const fetchClasses = async () => {
    const teacherId = localStorage.getItem('user_id');
    if (!teacherId) return;

    const { data } = await supabase
      .from('classes')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (data) {
      setClasses(data);
      const ids = data.map((c) => c.id);
      if (ids.length > 0) {
        const folderRes = await fetchFoldersByClassIds(ids);
        setClassFolders(folderRes.folders || []);
      }
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: subData } = await supabase.from('subjects').select('*').order('name');
      if (subData) setSubjects(subData);

      const { data: examData, error } = await supabase
        .from('exams')
        .select('*, subjects(name)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setExams(examData || []);
    } catch (error) {
      console.error('Lỗi lấy dữ liệu:', error.message);
    } finally {
      setLoading(false);
    }
  };

  const getEffectiveExamFolderId = useCallback(
    (exam) => exam?.folder_id || localFolderMap[exam?.id] || null,
    [localFolderMap]
  );

  // ================= CRUD THƯ MỤC KHO ĐỀ THI =================
  const handleCreateExamFolder = async (e) => {
    e.preventDefault();
    const cleanName = newFolderName.trim();
    if (!cleanName) return;
    setSavingFolder(true);
    try {
      const res = await createExamFolder({
        name: cleanName,
        description: newFolderDesc.trim(),
        order: examFolders.length + 1,
      });
      await loadExamFolders();
      if (res?.folder?.id) setSelectedExamFolder(res.folder.id);
      setNewFolderName('');
      setNewFolderDesc('');
      setShowCreateFolder(false);
      flashFolderMsg(`✅ Đã tạo thư mục kho đề "${cleanName}"!`);
    } catch (err) {
      alert('Lỗi tạo thư mục kho đề: ' + err.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleStartEditExamFolder = (folder) => {
    setEditingFolderId(folder.id);
    setEditFolderName(folder.name || '');
    setEditFolderDesc(folder.description || '');
    setShowCreateFolder(false);
  };

  const handleCancelEditExamFolder = () => {
    setEditingFolderId(null);
    setEditFolderName('');
    setEditFolderDesc('');
  };

  const handleSaveEditExamFolder = async (e, folder) => {
    if (e) e.preventDefault();
    const cleanName = editFolderName.trim();
    if (!cleanName) {
      alert('Tên thư mục không được để trống!');
      return;
    }
    setSavingFolder(true);
    try {
      await updateExamFolder(folder, { name: cleanName, description: editFolderDesc.trim() });
      await loadExamFolders();
      handleCancelEditExamFolder();
      flashFolderMsg(`✅ Đã cập nhật thư mục thành "${cleanName}"!`);
    } catch (err) {
      alert('Lỗi đổi tên / sửa thư mục: ' + err.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteExamFolder = async (folder) => {
    const insideCount = exams.filter(
      (ex) => String(getEffectiveExamFolderId(ex) || '') === String(folder.id)
    ).length;
    const msg =
      insideCount > 0
        ? `Xóa thư mục "${folder.name}"?\n\n⚠️ ${insideCount} đề thi trong thư mục này sẽ KHÔNG bị xóa mà được chuyển về mục "Chưa phân loại".`
        : `Xác nhận xóa thư mục "${folder.name}"?`;
    if (!window.confirm(msg)) return;

    setSavingFolder(true);
    try {
      await deleteExamFolder(folder);
      setExams((prev) =>
        prev.map((ex) =>
          String(ex.folder_id || '') === String(folder.id) ? { ...ex, folder_id: null } : ex
        )
      );
      await loadExamFolders();
      if (String(selectedExamFolder) === String(folder.id)) {
        setSelectedExamFolder('all');
      }
      if (String(editingFolderId) === String(folder.id)) {
        handleCancelEditExamFolder();
      }
      flashFolderMsg(`🗑️ Đã xóa thư mục "${folder.name}".`);
    } catch (err) {
      alert('Lỗi xóa thư mục: ' + err.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleMoveExamToFolder = async (exam, nextFolderId) => {
    try {
      const targetFolder = examFolders.find((f) => String(f.id) === String(nextFolderId));
      const isSupa = targetFolder ? targetFolder.source === 'supabase' : true;
      const res = await assignExamToFolder(exam.id, nextFolderId, isSupa);
      setExams((prev) =>
        prev.map((ex) => (ex.id === exam.id ? { ...ex, folder_id: res.folderId } : ex))
      );
      setLocalFolderMap(readLocalExamFolderMap());
    } catch (err) {
      alert('Lỗi chuyển thư mục đề thi: ' + err.message);
    }
  };

  // Mở Modal Cài đặt & Chỉnh sửa Đề thi
  const openEditModal = async (exam) => {
    setEditingExam(exam);
    setEditTab('info');
    setEditForm({
      title: exam.title || '',
      subject_id: exam.subject_id || '',
      folder_id: getEffectiveExamFolderId(exam) || '',
      grade: exam.grade || 'Khối 12',
      duration: exam.duration || 45,
      is_public: Boolean(exam.is_public),
      is_shuffle_questions: Boolean(exam.is_shuffle_questions),
      is_shuffle_options: Boolean(exam.is_shuffle_options),
      start_time: toDatetimeLocalValue(exam.start_time),
      end_time: toDatetimeLocalValue(exam.end_time),
    });
    setPdfAnswerKey({
      answers: { ...(exam.answer_key?.answers || {}) },
      types: { ...(exam.answer_key?.types || {}) },
    });

    setLoadingQuestions(true);
    try {
      const { data } = await supabase
        .from('exam_questions')
        .select('id, question_order, question_id, question_bank(*)')
        .eq('exam_id', exam.id)
        .order('question_order', { ascending: true });
      setExamQuestions(data || []);
    } catch (err) {
      console.error('Lỗi tải câu hỏi:', err);
      setExamQuestions([]);
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleSaveExamInfo = async (e) => {
    e.preventDefault();
    if (!editingExam) return;
    if (editForm.start_time && editForm.end_time && new Date(editForm.start_time) >= new Date(editForm.end_time)) {
      alert('⚠️ Giờ đóng đề phải lớn hơn giờ mở đề!');
      return;
    }

    setSavingEdit(true);
    try {
      const baseUpdate = {
        title: editForm.title.trim(),
        subject_id: editForm.subject_id || null,
        grade: editForm.grade,
        duration: Number(editForm.duration) || 45,
        is_public: editForm.is_public,
        is_shuffle_questions: editForm.is_shuffle_questions,
        is_shuffle_options: editForm.is_shuffle_options,
      };
      const extendedUpdate = {
        ...baseUpdate,
        start_time: editForm.start_time ? new Date(editForm.start_time).toISOString() : null,
        end_time: editForm.end_time ? new Date(editForm.end_time).toISOString() : null,
      };

      let { error } = await supabase.from('exams').update(extendedUpdate).eq('id', editingExam.id);
      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('exams').update(baseUpdate).eq('id', editingExam.id);
        error = retry.error;
        if (!error && (editForm.start_time || editForm.end_time)) {
          alert('⚠️ Đã lưu thông tin cơ bản. Hãy chạy file supabase_migration.sql trên Supabase để lưu giờ mở/đóng đề!');
        }
      }
      if (error) throw error;

      // Đồng bộ thư mục kho đề của bài thi (hỗ trợ cả Supabase và cục bộ)
      const currentFolderId = getEffectiveExamFolderId(editingExam) || '';
      if (String(editForm.folder_id || '') !== String(currentFolderId)) {
        const targetFolder = examFolders.find((f) => String(f.id) === String(editForm.folder_id));
        await assignExamToFolder(
          editingExam.id,
          editForm.folder_id || null,
          targetFolder ? targetFolder.source === 'supabase' : true
        );
        setLocalFolderMap(readLocalExamFolderMap());
      }

      alert('✅ Đã cập nhật thông tin & lịch giờ bài thi!');
      await fetchData();
      setEditingExam(null);
    } catch (err) {
      alert('❌ Lỗi cập nhật đề thi: ' + err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUpdateQuestionField = (idx, field, value) => {
    setExamQuestions((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, question_bank: { ...row.question_bank, [field]: value } }
          : row
      )
    );
  };

  const handleAddBlankQuestionToExam = async () => {
    if (!editingExam) return;
    try {
      const { data: qInserted, error: qErr } = await supabase
        .from('question_bank')
        .insert([
          {
            content: 'Nhập nội dung câu hỏi mới...',
            opt_a: 'Đáp án A',
            opt_b: 'Đáp án B',
            opt_c: 'Đáp án C',
            opt_d: 'Đáp án D',
            correct_opt: 'A',
            explanation: '',
            question_type: 'multiple_choice',
            subject_id: editingExam.subject_id || null,
            level: 'Trung bình',
          },
        ])
        .select();
      if (qErr) throw qErr;

      const newQ = qInserted[0];
      const nextOrder = examQuestions.length + 1;
      const { data: eqInserted, error: eqErr } = await supabase
        .from('exam_questions')
        .insert([{ exam_id: editingExam.id, question_id: newQ.id, question_order: nextOrder }])
        .select('id, question_order, question_id, question_bank(*)');
      if (eqErr) throw eqErr;

      await supabase
        .from('exams')
        .update({ total_questions: nextOrder })
        .eq('id', editingExam.id);

      setExamQuestions((prev) => [...prev, eqInserted[0]]);
      fetchData();
    } catch (err) {
      alert('❌ Lỗi thêm câu hỏi: ' + err.message);
    }
  };

  const handleRemoveQuestionFromExam = async (row) => {
    if (!window.confirm('Xóa câu hỏi này khỏi đề thi?')) return;
    try {
      await supabase.from('exam_questions').delete().eq('id', row.id);
      const remaining = examQuestions.filter((item) => item.id !== row.id);
      setExamQuestions(remaining);
      await supabase
        .from('exams')
        .update({ total_questions: remaining.length })
        .eq('id', editingExam.id);
      fetchData();
    } catch (err) {
      alert('❌ Lỗi xóa câu hỏi: ' + err.message);
    }
  };

  const handleSaveQuestionsChanges = async () => {
    if (!editingExam) return;
    setSavingEdit(true);
    try {
      if (examQuestions.length > 0) {
        let missingExplanationCol = false;
        for (const row of examQuestions) {
          const q = row.question_bank;
          const basePayload = {
            content: q.content,
            opt_a: q.opt_a,
            opt_b: q.opt_b,
            opt_c: q.opt_c,
            opt_d: q.opt_d,
            correct_opt: q.correct_opt,
            question_type: q.question_type || 'multiple_choice',
          };
          let { error } = await supabase
            .from('question_bank')
            .update({ ...basePayload, explanation: q.explanation || '' })
            .eq('id', q.id);

          if (error && /column|schema/i.test(error.message || '')) {
            missingExplanationCol = true;
            const retry = await supabase.from('question_bank').update(basePayload).eq('id', q.id);
            error = retry.error;
          }
          if (error) throw error;
        }
        if (missingExplanationCol) {
          alert('⚠️ Đã lưu câu hỏi & đáp án. Hãy chạy file supabase_migration.sql để lưu thêm mục Lời giải chi tiết!');
        }
      } else {
        // Đề PDF: lưu bảng answer_key
        const { error } = await supabase
          .from('exams')
          .update({ answer_key: pdfAnswerKey })
          .eq('id', editingExam.id);
        if (error) throw error;
      }

      alert('✅ Đã lưu toàn bộ chỉnh sửa câu hỏi & đáp án!');
      await fetchData();
      setEditingExam(null);
    } catch (err) {
      alert('❌ Lỗi lưu câu hỏi: ' + err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  // Giao bài cho lớp (có chọn thư mục & hạn chót deadline)
  const handleAssignToClass = async (examId, classId, examTitle, folderId = '') => {
    if (!classId) {
      alert('Vui lòng chọn lớp học trước khi giao bài!');
      return;
    }
    try {
      const basePayload = {
        exam_id: examId,
        class_id: classId,
      };
      const extendedPayload = {
        ...basePayload,
        ...(assignDeadline ? { deadline: new Date(assignDeadline).toISOString() } : {}),
        ...(folderId ? { folder_id: folderId } : {}),
      };
      let { error } = await supabase.from('exam_assignments').insert([extendedPayload]);
      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('exam_assignments').insert([basePayload]);
        error = retry.error;
      }

      if (error) {
        if (error.code === '23505') alert('⚠️ Đề này đã được giao cho lớp này từ trước rồi!');
        else throw error;
      } else {
        const teacherId = localStorage.getItem('user_id');
        const currentTime = new Date().toLocaleString('vi-VN');
        const folderObj = classFolders.find((f) => String(f.id) === String(folderId));
        const folderNote = folderObj ? `\n📁 Thư mục: ${folderObj.name}` : '';
        const deadlineNote = assignDeadline
          ? `\n⏰ Hạn chót nộp bài: ${formatVietnamDateTime(assignDeadline)}`
          : '';

        if (teacherId) {
          const postBase = {
            class_id: classId,
            teacher_id: teacherId,
            title: `🔔 BÀI TẬP MỚI: ${examTitle}`,
            content: `Hệ thống tự động thông báo:\nGiáo viên vừa giao đề thi mới cho lớp lúc ${currentTime}.${folderNote}${deadlineNote}\n\nCác em vào mục "Lớp Học" để làm bài đúng hạn nhé!`,
          };
          const postRes = await supabase
            .from('class_posts')
            .insert([folderId ? { ...postBase, folder_id: folderId } : postBase]);
          if (postRes.error && /column|schema/i.test(postRes.error.message || '')) {
            await supabase.from('class_posts').insert([postBase]);
          }
        }

        // Gửi thông báo cá nhân tới từng học sinh trong lớp
        const teacherName = localStorage.getItem('user_name') || 'Giáo viên';
        notifyClassMembers(classId, {
          type: 'new_exam',
          title: `Đề thi mới: ${examTitle}`,
          message: `${teacherName} vừa giao đề thi mới${folderObj ? ` (Thư mục: ${folderObj.name})` : ''}${
            assignDeadline ? `. Hạn nộp: ${formatVietnamDateTime(assignDeadline)}.` : '.'
          }`,
          link: `/quiz/${examId}`,
          actorName: teacherName,
        });

        alert('✅ Đã giao bài và gửi thông báo thành công cho lớp!');
        setOpenDropdownId(null);
        setAssignClassId('');
        setAssignFolderId('');
        setAssignDeadline('');
      }
    } catch (error) {
      alert('Lỗi khi giao bài: ' + error.message);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert('Đã copy mã đề: ' + text);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa đề thi này không?')) return;
    try {
      await supabase.from('exams').delete().eq('id', id);
      setExams(exams.filter((ex) => ex.id !== id));
      alert('Đã xóa thành công!');
    } catch (err) {
      alert('Lỗi khi xóa: ' + err.message);
    }
  };

  const examFolderCounts = useMemo(() => {
    const counts = { all: exams.length, unassigned: 0 };
    for (const ex of exams) {
      const fId = getEffectiveExamFolderId(ex);
      if (!fId) {
        counts.unassigned += 1;
      } else {
        counts[fId] = (counts[fId] || 0) + 1;
      }
    }
    return counts;
  }, [exams, getEffectiveExamFolderId]);

  const activeExamFolderObj = useMemo(
    () => examFolders.find((f) => String(f.id) === String(selectedExamFolder)) || null,
    [examFolders, selectedExamFolder]
  );

  const filteredExams = exams.filter((exam) => {
    const matchSearch = (exam.title || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSubject = filterSubject === 'all' || exam.subject_id === filterSubject;
    const fId = getEffectiveExamFolderId(exam);
    const matchFolder =
      selectedExamFolder === 'all'
        ? true
        : selectedExamFolder === 'unassigned'
        ? !fId
        : String(fId || '') === String(selectedExamFolder);
    return matchSearch && matchSubject && matchFolder;
  });

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#AFEEEE]/60 pb-6">
        <div>
          <h2 className="text-2xl font-bold text-[#255456]">Quản lý Kho Đề Thi</h2>
          <p className="text-gray-500">Sắp xếp đề thi theo thư mục, cài đặt lịch mở/đóng đề và chỉnh sửa câu hỏi trực tiếp</p>
        </div>
        <Link to="/admin/smart-upload" className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold shadow-sm transition-colors">
          + Tạo Đề Mới
        </Link>
      </div>

      {folderStatusMsg && (
        <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] px-4 py-3 rounded-xl text-sm font-bold">
          {folderStatusMsg}
        </div>
      )}

      {/* THANH CÔNG CỤ */}
      <div className="flex flex-col md:flex-row gap-4 bg-white p-4 rounded-2xl shadow-sm border border-[#AFEEEE]/70">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 text-[#5F9EA0]" size={20} />
          <input
            type="text"
            placeholder="Tìm kiếm tên đề thi..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all"
          />
        </div>

        <div className="relative min-w-[250px]">
          <div className="absolute left-4 top-3.5 text-[#5F9EA0]"><Filter size={20} /></div>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none appearance-none font-medium text-[#255456]"
          >
            <option value="all">Tất cả môn học</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>{sub.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* BỐ CỤC 2 CỘT: CÂY THƯ MỤC KHO ĐỀ (TRÁI) + DANH SÁCH ĐỀ THI (PHẢI) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI: THƯ MỤC KHO ĐỀ (TẠO / SỬA / ĐỔI TÊN / XÓA) */}
        <aside className="xl:col-span-3 bg-white rounded-2xl border border-[#AFEEEE]/80 shadow-sm p-4 space-y-3 xl:sticky top-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#AFEEEE]/60">
            <h3 className="font-black text-sm text-[#255456] flex items-center gap-2">
              <Folder size={17} className="text-[#008B8B]" /> Thư Mục Đề ({examFolders.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowCreateFolder((v) => !v);
                handleCancelEditExamFolder();
              }}
              className="inline-flex items-center gap-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
              title="Tạo thư mục đề thi mới"
            >
              <FolderPlus size={14} /> Tạo mới
            </button>
          </div>

          {showCreateFolder && (
            <form
              onSubmit={handleCreateExamFolder}
              className="bg-[#F4FAFA] border border-[#48D1CC]/60 rounded-xl p-3 space-y-2"
            >
              <input
                type="text"
                autoFocus
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="VD: Đề giữa kỳ 1, Toán 12..."
                className="w-full px-3 py-2 text-xs bg-white border border-[#5F9EA0]/40 rounded-lg outline-none focus:border-[#008B8B]"
              />
              <input
                type="text"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                placeholder="Mô tả ngắn (tùy chọn)..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#5F9EA0]/35 rounded-lg outline-none focus:border-[#008B8B]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingFolder}
                  className="flex-1 bg-[#008B8B] hover:bg-[#006D5B] text-white py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
                >
                  Lưu thư mục
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateFolder(false);
                    setNewFolderName('');
                    setNewFolderDesc('');
                  }}
                  className="px-3 py-1.5 bg-white border border-gray-200 text-gray-600 rounded-lg text-xs font-bold hover:bg-gray-50"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedExamFolder('all')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors ${
                selectedExamFolder === 'all'
                  ? 'bg-[#AFEEEE]/50 text-[#007575] font-bold'
                  : 'text-gray-600 hover:bg-[#F4FAFA] font-medium'
              }`}
            >
              <span className="truncate">📁 Tất cả đề thi</span>
              <span className="text-[11px] font-black bg-white/80 text-[#367588] px-2 py-0.5 rounded-full">
                {examFolderCounts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedExamFolder('unassigned')}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors ${
                selectedExamFolder === 'unassigned'
                  ? 'bg-[#AFEEEE]/50 text-[#007575] font-bold'
                  : 'text-gray-600 hover:bg-[#F4FAFA] font-medium'
              }`}
            >
              <span className="truncate">📂 Chưa phân loại</span>
              <span className="text-[11px] font-black bg-white/80 text-[#367588] px-2 py-0.5 rounded-full">
                {examFolderCounts.unassigned}
              </span>
            </button>

            <div className="my-2 border-t border-gray-100" />

            {examFolders.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3">
                Chưa có thư mục nào. Bấm <b>Tạo mới</b> để gom nhóm các đề thi của bạn.
              </p>
            ) : (
              examFolders.map((folder) => {
                const isSelected = String(selectedExamFolder) === String(folder.id);
                const isEditing = String(editingFolderId) === String(folder.id);

                if (isEditing) {
                  return (
                    <form
                      key={folder.id}
                      onSubmit={(e) => handleSaveEditExamFolder(e, folder)}
                      className="p-2.5 rounded-xl bg-[#F4FAFA] border-2 border-[#008B8B] space-y-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        required
                        value={editFolderName}
                        onChange={(e) => setEditFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') handleCancelEditExamFolder();
                        }}
                        placeholder="Nhập tên thư mục..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#5F9EA0]/40 rounded-lg font-bold text-[#255456] outline-none focus:border-[#008B8B]"
                      />
                      <input
                        type="text"
                        value={editFolderDesc}
                        onChange={(e) => setEditFolderDesc(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') handleCancelEditExamFolder();
                        }}
                        placeholder="Mô tả ngắn (tùy chọn)..."
                        className="w-full px-2.5 py-1 text-xs bg-white border border-[#5F9EA0]/30 rounded-lg text-gray-600 outline-none focus:border-[#008B8B]"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={savingFolder}
                          className="flex-1 inline-flex items-center justify-center gap-1 bg-[#008B8B] hover:bg-[#006D5B] text-white py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
                        >
                          <Check size={13} /> Lưu
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEditExamFolder}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 hover:bg-gray-100 text-gray-600 rounded-lg text-xs font-bold"
                        >
                          <X size={13} /> Hủy
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={folder.id}
                    className={`rounded-xl border transition-colors flex items-center justify-between gap-1 px-2 py-1.5 ${
                      isSelected
                        ? 'bg-[#AFEEEE]/50 border-[#48D1CC] text-[#007575]'
                        : 'border-transparent hover:bg-[#F4FAFA] text-gray-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedExamFolder(folder.id)}
                      onDoubleClick={() => handleStartEditExamFolder(folder)}
                      title="Bấm chọn thư mục (nhấp đúp để đổi tên nhanh)"
                      className="flex-1 min-w-0 text-left px-1.5 py-1 flex items-center gap-2"
                    >
                      <Folder
                        size={15}
                        className={`shrink-0 ${isSelected ? 'text-[#008B8B]' : 'text-[#5F9EA0]'}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm truncate ${
                            isSelected ? 'font-bold text-[#007575]' : 'font-medium'
                          }`}
                        >
                          {folder.name}
                        </div>
                        {folder.description && (
                          <div className="text-[11px] text-gray-400 truncate">
                            {folder.description}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] font-black bg-white/80 text-[#367588] px-1.5 py-0.5 rounded-full shrink-0">
                        {examFolderCounts[folder.id] || 0}
                      </span>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditExamFolder(folder);
                        }}
                        className="p-1.5 rounded-lg text-[#367588] hover:bg-white hover:text-[#008B8B] transition-colors"
                        title="Chỉnh sửa / Đổi tên thư mục"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteExamFolder(folder);
                        }}
                        className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        title="Xóa thư mục"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {!examFoldersSupabaseReady && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-800">
              Thư mục kho đề đang lưu tạm trên trình duyệt này. Chạy thêm phần 16 của{' '}
              <code>supabase_migration.sql</code> trên Supabase để đồng bộ nhiều máy.
            </div>
          )}
        </aside>

        {/* CỘT PHẢI: DANH SÁCH ĐỀ THI */}
        <div className="xl:col-span-9 space-y-4">
          {activeExamFolderObj && (
            <div className="bg-white border border-[#48D1CC]/70 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase text-[#5F9EA0]">
                  Thư mục kho đề đang mở
                </div>
                <h3 className="font-black text-lg text-[#255456] flex items-center gap-2 truncate">
                  <Folder size={18} className="text-[#008B8B] shrink-0" />
                  {activeExamFolderObj.name}
                </h3>
                {activeExamFolderObj.description && (
                  <p className="text-xs text-gray-500 mt-0.5">{activeExamFolderObj.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartEditExamFolder(activeExamFolderObj)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors"
                >
                  <Edit3 size={14} /> Đổi tên / Sửa
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteExamFolder(activeExamFolderObj)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-bold transition-colors"
                >
                  <Trash2 size={14} /> Xóa thư mục
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="text-center py-20 text-[#008B8B] font-bold">Đang tải dữ liệu...</div>
          ) : filteredExams.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-[#5F9EA0]/50">
              <FileText className="mx-auto text-[#5F9EA0]/50 mb-4" size={60} />
              <h3 className="text-xl font-bold text-[#255456] mb-2">Không tìm thấy đề thi</h3>
              <p className="text-gray-500">Hãy thử chọn thư mục khác, đổi bộ lọc hoặc tạo đề thi mới.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6">
              {filteredExams.map((exam) => {
                const win = getExamWindowStatus(exam);
                const examFolderId = getEffectiveExamFolderId(exam);
                const examFolderObj = examFolders.find((f) => String(f.id) === String(examFolderId));
                return (
                  <div key={exam.id} className="bg-white rounded-2xl border border-[#AFEEEE]/70 shadow-sm hover:shadow-lg hover:border-[#00CED1] transition-all p-6 flex flex-col h-full relative">
                <div className={`absolute top-0 right-0 text-xs font-bold px-4 py-1.5 rounded-bl-xl rounded-tr-2xl shadow-sm flex items-center gap-1 ${exam.is_public ? 'bg-[#20B2AA] text-white' : 'bg-[#ADD8E6]/45 text-[#255456]'}`}>
                  {exam.is_public ? <Globe size={12} /> : <Lock size={12} />}
                  {exam.is_public ? 'Công Khai' : 'Riêng Tư'}
                </div>

                <div className="flex flex-wrap items-center gap-2 mb-3 mt-2">
                  <span className="bg-[#AFEEEE]/45 text-[#007575] text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1">
                    <BookOpen size={14} /> {exam.subjects?.name || 'Chưa phân loại'}
                  </span>
                  <span className="bg-[#F4FAFA] text-[#367588] text-xs font-bold px-3 py-1.5 rounded-full border border-[#AFEEEE]/60">
                    {exam.grade || 'Khối 10'}
                  </span>
                  {examFolderObj && (
                    <span className="bg-[#ADD8E6]/45 text-[#255456] text-xs font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                      <Folder size={12} className="text-[#008B8B]" /> {examFolderObj.name}
                    </span>
                  )}
                  {(exam.start_time || exam.end_time) && (
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        win.status === 'before'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : win.status === 'after'
                          ? 'bg-red-50 text-red-600 border border-red-200'
                          : 'bg-[#7FFFD4]/35 text-[#006D5B]'
                      }`}
                    >
                      {win.status === 'before' ? 'Chưa mở' : win.status === 'after' ? 'Đã đóng' : 'Đang mở'}
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-[#255456] mb-3 line-clamp-2 leading-tight">
                  {exam.title}
                </h3>

                <div className="grid grid-cols-2 gap-3 text-sm text-gray-600 mb-3">
                  <div className="flex items-center gap-2"><Clock size={16} className="text-[#5F9EA0]" /> {exam.duration} phút</div>
                  <div className="flex items-center gap-2"><FileText size={16} className="text-[#5F9EA0]" /> {exam.total_questions} câu</div>
                </div>

                {(exam.start_time || exam.end_time) && (
                  <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl px-3 py-2 mb-3 text-xs text-[#255456] space-y-1">
                    {exam.start_time && (
                      <p className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#008B8B]" /> Mở: <strong>{formatVietnamDateTime(exam.start_time)}</strong>
                      </p>
                    )}
                    {exam.end_time && (
                      <p className="flex items-center gap-1.5 text-red-600">
                        <Calendar size={12} /> Đóng: <strong>{formatVietnamDateTime(exam.end_time)}</strong>
                      </p>
                    )}
                  </div>
                )}

                <div className="bg-[#F4FAFA] rounded-xl p-3 mb-4 flex justify-between items-center border border-[#AFEEEE]/60 mt-auto">
                  <div className="overflow-hidden">
                    <p className="text-xs text-[#5F9EA0] font-bold uppercase mb-1">Mã đề thi</p>
                    <p className="font-mono text-[#255456] truncate text-sm">{exam.id}</p>
                  </div>
                  <button
                    onClick={() => copyToClipboard(exam.id)}
                    className="bg-white p-2 rounded-lg shadow-sm text-[#008B8B] hover:bg-[#008B8B] hover:text-white transition-colors"
                    title="Copy mã đề"
                  >
                    <Copy size={18} />
                  </button>
                </div>

                {/* CHUYỂN THƯ MỤC KHO ĐỀ NHANH */}
                {examFolders.length > 0 && (
                  <div className="mb-3 relative">
                    <select
                      value={examFolderId || 'unassigned'}
                      onChange={(e) => handleMoveExamToFolder(exam, e.target.value)}
                      className="w-full text-xs font-bold bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] hover:border-[#48D1CC] px-3 py-2 pr-8 rounded-xl outline-none cursor-pointer appearance-none transition-colors"
                      title="Xếp đề thi này vào thư mục"
                    >
                      <option value="unassigned">📂 Chưa xếp thư mục kho đề</option>
                      {examFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          📁 Thư mục: {f.name}
                        </option>
                      ))}
                    </select>
                    <MoveRight
                      size={13}
                      className="absolute right-3 top-2.5 text-[#008B8B] pointer-events-none"
                    />
                  </div>
                )}

                {/* NÚT GIAO BÀI CHO LỚP */}
                <div className="relative mb-4 z-10">
                  <button
                    onClick={() => {
                      if (openDropdownId === exam.id) {
                        setOpenDropdownId(null);
                      } else {
                        setOpenDropdownId(exam.id);
                        setAssignClassId(classes[0]?.id || '');
                        setAssignFolderId('');
                      }
                    }}
                    className="w-full py-2.5 bg-[#7FFFD4]/25 text-[#006D5B] rounded-xl font-bold text-sm hover:bg-[#006D5B] hover:text-white transition-all flex items-center justify-center gap-2 border border-[#20B2AA]/40 shadow-sm"
                  >
                    <UserPlus size={16} /> Giao bài cho lớp...
                  </button>

                  {openDropdownId === exam.id && (
                    <div className="absolute bottom-full left-0 w-full bg-white shadow-2xl rounded-xl border border-[#48D1CC]/60 p-3 mb-2 space-y-2.5">
                      <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                        <p className="text-[11px] font-bold text-[#5F9EA0] uppercase">Giao bài vào lớp & thư mục:</p>
                        <button
                          onClick={() => setOpenDropdownId(null)}
                          className="text-xs font-bold text-red-400 hover:text-red-600 bg-red-50 px-2 py-0.5 rounded"
                        >
                          Đóng
                        </button>
                      </div>

                      {classes.length === 0 ? (
                        <p className="text-xs text-gray-500 p-2 text-center bg-[#F4FAFA] rounded-lg">
                          Chưa có lớp. Hãy tạo lớp trước!
                        </p>
                      ) : (
                        <>
                          <select
                            value={assignClassId}
                            onChange={(e) => {
                              setAssignClassId(e.target.value);
                              setAssignFolderId('');
                            }}
                            className="w-full px-2.5 py-2 text-xs font-bold text-[#255456] bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-lg outline-none"
                          >
                            {classes.map((cls) => (
                              <option key={cls.id} value={cls.id}>
                                Lớp: {cls.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={assignFolderId}
                            onChange={(e) => setAssignFolderId(e.target.value)}
                            className="w-full px-2.5 py-2 text-xs font-semibold text-[#367588] bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-lg outline-none"
                          >
                            <option value="">📂 Thư mục: Chung</option>
                            {classFolders
                              .filter((f) => String(f.class_id) === String(assignClassId))
                              .map((f) => (
                                <option key={f.id} value={f.id}>
                                  📁 {f.name}
                                </option>
                              ))}
                          </select>

                          <input
                            type="datetime-local"
                            value={assignDeadline}
                            onChange={(e) => setAssignDeadline(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-[#5F9EA0]/40 rounded-lg outline-none"
                            title="Hạn chót nộp bài (tùy chọn)"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              handleAssignToClass(exam.id, assignClassId, exam.title, assignFolderId)
                            }
                            className="w-full py-2 bg-[#008B8B] hover:bg-[#006D5B] text-white rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Users size={14} /> Xác nhận giao bài
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* CÁC NÚT THAO TÁC */}
                <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setPreviewExam(exam)}
                    className="bg-[#F4FAFA] text-[#007575] border border-[#AFEEEE] p-2.5 rounded-xl hover:bg-[#AFEEEE]/50 transition-colors"
                    title="Xem thử đề & công thức toán"
                  >
                    <Eye size={18} />
                  </button>
                  <button
                    onClick={() => openEditModal(exam)}
                    className="flex-1 bg-[#AFEEEE]/40 text-[#007575] py-2.5 rounded-xl font-bold text-sm hover:bg-[#008B8B] hover:text-white transition-colors flex justify-center items-center gap-2"
                  >
                    <Settings size={16} /> Chỉnh sửa & Giờ thi
                  </button>
                  <button
                    onClick={() => handleDelete(exam.id)}
                    className="bg-red-50 text-red-600 p-2.5 rounded-xl hover:bg-red-600 hover:text-white transition-colors"
                    title="Xóa đề"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL CHỈNH SỬA ĐỀ THI (LỊCH MỞ/ĐÓNG + SỬA CÂU HỎI & ĐÁP ÁN)      */}
      {/* ================================================================= */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-[#48D1CC]">
            <div className="px-6 py-4 bg-[#255456] text-white flex items-center justify-between gap-4">
              <div className="truncate">
                <p className="text-xs text-[#7FFFD4] font-bold">Chỉnh sửa bài thi</p>
                <h3 className="font-black text-lg truncate">{editingExam.title}</h3>
              </div>
              <button onClick={() => setEditingExam(null)} className="p-2 rounded-full bg-white/15 hover:bg-red-500">
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 bg-[#F4FAFA] border-b border-[#AFEEEE] flex gap-2">
              <button
                onClick={() => setEditTab('info')}
                className={`px-4 py-2.5 rounded-t-xl font-bold text-sm border-b-2 ${
                  editTab === 'info' ? 'border-[#008B8B] text-[#008B8B] bg-white' : 'border-transparent text-gray-500'
                }`}
              >
                Cài đặt chung & Giờ mở/đóng đề
              </button>
              <button
                onClick={() => setEditTab('questions')}
                className={`px-4 py-2.5 rounded-t-xl font-bold text-sm border-b-2 ${
                  editTab === 'questions' ? 'border-[#008B8B] text-[#008B8B] bg-white' : 'border-transparent text-gray-500'
                }`}
              >
                Chỉnh sửa câu hỏi & đáp án ({examQuestions.length || editingExam.total_questions})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              {editTab === 'info' ? (
                <form id="edit-exam-info-form" onSubmit={handleSaveExamInfo} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#255456] mb-1">Tên bài thi *</label>
                    <input
                      type="text"
                      required
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl font-bold outline-none focus:border-[#008B8B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#255456] mb-1">Môn học</label>
                      <select
                        value={editForm.subject_id}
                        onChange={(e) => setEditForm({ ...editForm, subject_id: e.target.value })}
                        className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl bg-white"
                      >
                        <option value="">-- Chưa chọn --</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#255456] mb-1">Thư mục kho đề</label>
                      <select
                        value={editForm.folder_id}
                        onChange={(e) => setEditForm({ ...editForm, folder_id: e.target.value })}
                        className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl bg-white"
                      >
                        <option value="">📂 Chưa phân loại</option>
                        {examFolders.map((f) => (
                          <option key={f.id} value={f.id}>📁 {f.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#255456] mb-1">Khối lớp</label>
                      <input
                        type="text"
                        value={editForm.grade}
                        onChange={(e) => setEditForm({ ...editForm, grade: e.target.value })}
                        className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#255456] mb-1">Thời lượng (phút)</label>
                      <input
                        type="number"
                        min="1"
                        value={editForm.duration}
                        onChange={(e) => setEditForm({ ...editForm, duration: e.target.value })}
                        className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl font-bold"
                      />
                    </div>
                  </div>

                  {/* Khung cài đặt lịch thi mở/đóng chặt chẽ */}
                  <div className="bg-[#AFEEEE]/25 border border-[#48D1CC] rounded-2xl p-4 space-y-3">
                    <h4 className="font-black text-sm text-[#255456] flex items-center gap-2">
                      <Calendar size={16} className="text-[#008B8B]" /> Lịch hiển thị & Khóa nộp trễ
                    </h4>
                    <p className="text-xs text-gray-600">
                      Học sinh chỉ có thể làm bài và nộp bài trong khoảng thời gian từ <strong>Giờ mở đề</strong> đến <strong>Giờ đóng đề</strong>. Để trống nếu muốn mở tự do.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#007575] mb-1">Ngày giờ mở đề (Start time)</label>
                        <input
                          type="datetime-local"
                          value={editForm.start_time}
                          onChange={(e) => setEditForm({ ...editForm, start_time: e.target.value })}
                          className="w-full p-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-red-600 mb-1">Ngày giờ đóng đề / Khóa trễ (End time)</label>
                        <input
                          type="datetime-local"
                          value={editForm.end_time}
                          onChange={(e) => setEditForm({ ...editForm, end_time: e.target.value })}
                          className="w-full p-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-5 pt-2">
                    <label className="flex items-center gap-2 text-sm font-bold text-[#255456] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.is_public}
                        onChange={(e) => setEditForm({ ...editForm, is_public: e.target.checked })}
                        className="w-4 h-4 accent-[#008B8B]"
                      />
                      Công khai ở Kho Đề Tự Do
                    </label>
                    <label className="flex items-center gap-2 text-sm font-bold text-[#255456] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.is_shuffle_questions}
                        onChange={(e) => setEditForm({ ...editForm, is_shuffle_questions: e.target.checked })}
                        className="w-4 h-4 accent-[#008B8B]"
                      />
                      Đảo thứ tự câu hỏi
                    </label>
                    <label className="flex items-center gap-2 text-sm font-bold text-[#255456] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.is_shuffle_options}
                        onChange={(e) => setEditForm({ ...editForm, is_shuffle_options: e.target.checked })}
                        className="w-4 h-4 accent-[#008B8B]"
                      />
                      Đảo đáp án
                    </label>
                  </div>
                </form>
              ) : loadingQuestions ? (
                <div className="text-center py-12 text-[#008B8B] font-bold">Đang tải danh sách câu hỏi...</div>
              ) : examQuestions.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <p className="text-xs font-bold text-[#5F9EA0]">Chỉnh sửa trực tiếp nội dung, đáp án và lời giải chi tiết:</p>
                    <button
                      type="button"
                      onClick={handleAddBlankQuestionToExam}
                      className="inline-flex items-center gap-1.5 bg-[#008B8B] hover:bg-[#006D5B] text-white px-3.5 py-2 rounded-xl text-xs font-bold"
                    >
                      <Plus size={14} /> Thêm Câu Hỏi
                    </button>
                  </div>

                  {examQuestions.map((row, idx) => {
                    const q = row.question_bank || {};
                    return (
                      <div key={row.id} className="p-4 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-[#007575] text-sm">Câu {idx + 1}</span>
                          <div className="flex items-center gap-2">
                            <select
                              value={q.question_type || 'multiple_choice'}
                              onChange={(e) => handleUpdateQuestionField(idx, 'question_type', e.target.value)}
                              className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-[#5F9EA0]/40 bg-white"
                            >
                              <option value="multiple_choice">Trắc nghiệm ABCD</option>
                              <option value="true_false">Đúng / Sai (T,F,T,F)</option>
                              <option value="fill_blank">Điền đáp án</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRemoveQuestionFromExam(row)}
                              className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-500 hover:text-white"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows="2"
                          value={q.content || ''}
                          onChange={(e) => handleUpdateQuestionField(idx, 'content', e.target.value)}
                          className="w-full p-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none focus:border-[#008B8B]"
                          placeholder="Nội dung câu hỏi..."
                        />

                        {(q.content || q.image_url) && (
                          <div className="p-3 bg-white rounded-xl border border-[#AFEEEE]/80 space-y-2">
                            <div className="text-[10px] font-black uppercase tracking-wider text-[#5F9EA0]">
                              Xem trước hiển thị toán học
                            </div>
                            {q.content && (
                              <div className="text-sm font-medium text-[#255456] overflow-x-auto">
                                <SafeLatex>{q.content}</SafeLatex>
                              </div>
                            )}
                            {q.image_url && (
                              <img
                                src={q.image_url}
                                alt={`Ảnh câu ${idx + 1}`}
                                className="max-h-44 rounded-lg border border-[#AFEEEE] object-contain"
                              />
                            )}
                            {q.question_type !== 'fill_blank' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs text-[#255456]">
                                {['a', 'b', 'c', 'd'].map(
                                  (opt) =>
                                    q[`opt_${opt}`] && (
                                      <div
                                        key={opt}
                                        className="px-2.5 py-1.5 rounded-lg bg-[#F4FAFA] border border-gray-100 overflow-x-auto"
                                      >
                                        <span className="font-bold text-[#008B8B] mr-1">
                                          {opt.toUpperCase()}.
                                        </span>
                                        <SafeLatex>{q[`opt_${opt}`]}</SafeLatex>
                                      </div>
                                    )
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {q.question_type !== 'fill_blank' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {['a', 'b', 'c', 'd'].map((opt) => (
                              <input
                                key={opt}
                                type="text"
                                value={q[`opt_${opt}`] || ''}
                                onChange={(e) => handleUpdateQuestionField(idx, `opt_${opt}`, e.target.value)}
                                placeholder={`Đáp án ${opt.toUpperCase()}`}
                                className="p-2 bg-white border border-[#5F9EA0]/35 rounded-lg text-xs"
                              />
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={q.correct_opt || ''}
                            onChange={(e) => handleUpdateQuestionField(idx, 'correct_opt', e.target.value)}
                            placeholder="Đáp án đúng (VD: A hoặc T,F,T,F hoặc 3.5)"
                            className="p-2 bg-[#7FFFD4]/20 border border-[#20B2AA]/50 rounded-lg text-xs font-bold text-[#006D5B]"
                          />
                          <input
                            type="text"
                            value={q.explanation || ''}
                            onChange={(e) => handleUpdateQuestionField(idx, 'explanation', e.target.value)}
                            placeholder="Lời giải chi tiết (hiển thị sau khi học sinh nộp bài)..."
                            className="p-2 bg-white border border-[#5F9EA0]/35 rounded-lg text-xs"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Chỉnh bảng đáp án đề PDF */
                <div className="space-y-4">
                  <p className="text-xs font-bold text-[#5F9EA0]">
                    Đề thi dạng PDF ({editingExam.total_questions} câu) — Chỉnh trực tiếp bảng đáp án chấm tự động:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {Array.from({ length: editingExam.total_questions || 0 }, (_, i) => i + 1).map((qNum) => {
                      const qType = pdfAnswerKey.types?.[qNum] || 'multiple_choice';
                      return (
                        <div key={qNum} className="p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-xs text-[#007575]">Câu {qNum}</span>
                            <select
                              value={qType}
                              onChange={(e) =>
                                setPdfAnswerKey((prev) => ({
                                  ...prev,
                                  types: { ...prev.types, [qNum]: e.target.value },
                                }))
                              }
                              className="text-[11px] font-bold px-2 py-0.5 rounded border bg-white"
                            >
                              <option value="multiple_choice">ABCD</option>
                              <option value="true_false">Đ/S</option>
                              <option value="fill_blank">Điền</option>
                            </select>
                          </div>
                          <input
                            type="text"
                            value={pdfAnswerKey.answers?.[qNum] || ''}
                            onChange={(e) =>
                              setPdfAnswerKey((prev) => ({
                                ...prev,
                                answers: { ...prev.answers, [qNum]: e.target.value },
                              }))
                            }
                            placeholder={qType === 'true_false' ? 'VD: T,F,T,F' : qType === 'fill_blank' ? 'Đáp án số/chữ' : 'A / B / C / D'}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#5F9EA0]/40 rounded-lg text-xs font-bold text-[#255456]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#F4FAFA] border-t border-[#AFEEEE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="px-5 py-2.5 rounded-xl border border-[#5F9EA0]/40 bg-white text-[#255456] font-bold text-sm"
              >
                Đóng
              </button>
              {editTab === 'info' ? (
                <button
                  type="submit"
                  form="edit-exam-info-form"
                  disabled={savingEdit}
                  className="px-6 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-sm flex items-center gap-2"
                >
                  <Save size={16} /> {savingEdit ? 'Đang lưu...' : 'Lưu Cài Đặt & Lịch Thi'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveQuestionsChanges}
                  disabled={savingEdit}
                  className="px-6 py-2.5 rounded-xl bg-[#006D5B] hover:bg-[#255456] text-white font-bold text-sm flex items-center gap-2"
                >
                  <Save size={16} /> {savingEdit ? 'Đang lưu...' : 'Lưu Câu Hỏi & Đáp Án'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL XEM THỬ ĐỀ THI VỚI CÔNG THỨC TOÁN KATEX */}
      {previewExam && (
        <ExamPreviewModal
          exam={previewExam}
          onClose={() => setPreviewExam(null)}
          canClone={false}
        />
      )}
    </div>
  );
}
