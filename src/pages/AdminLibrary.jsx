import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import {
  BookOpen,
  Globe,
  Search,
  Filter,
  Copy,
  CheckCircle,
  Database,
  FileText,
  Folder,
  FolderPlus,
  Trash2,
  MoveRight,
  Edit3,
  Check,
  X,
  Eye,
  EyeOff,
  ArrowLeft,
  User,
  Users,
  Layers,
  Clock,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import SafeLatex from './SafeLatex';
import QuestionContentWithImage from '../components/QuestionContentWithImage';
import ExamPreviewModal from '../components/ExamPreviewModal';
import GradeClassFolderExplorer from '../components/GradeClassFolderExplorer';
import { CLASSES_UPDATED_EVENT, getClassGradeId, getExamGradeId } from '../utils/gradeHierarchy';
import { fetchFoldersByClassIds } from '../utils/classFolderSync';

function summarizeTypes(list) {
  let mcq = 0;
  let tf = 0;
  let fib = 0;
  for (const q of list) {
    if (q.question_type === 'true_false') tf += 1;
    else if (q.question_type === 'fill_blank') fib += 1;
    else mcq += 1;
  }
  return { mcq, tf, fib };
}

export default function AdminLibrary() {
  const [activeTab, setActiveTab] = useState('my_bank'); // 'my_bank' | 'community'
  const [questions, setQuestions] = useState([]);
  const [examLinks, setExamLinks] = useState([]);
  const [allExamsMap, setAllExamsMap] = useState({});
  const [usersMap, setUsersMap] = useState({});
  const [publicExams, setPublicExams] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // STATE CHO CÂY THƯ MỤC (Tạo / Sửa / Đổi tên / Xóa)
  const [folders, setFolders] = useState([]);
  const [selectedFolder, setSelectedFolder] = useState('all');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);

  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderDesc, setEditFolderDesc] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');

  // CHẾ ĐỘ XEM GỌN CHO NGÂN HÀNG CÂU HỎI (Gom theo Bộ Đề hoặc Người Đăng -> Bấm vào mới mở chi tiết câu hỏi)
  const [groupMode, setGroupMode] = useState('exam'); // 'exam' | 'author'
  const [selectedAuthorId, setSelectedAuthorId] = useState(null);
  const [openedGroupKey, setOpenedGroupKey] = useState(null);
  const [showAnswersInDetail, setShowAnswersInDetail] = useState(true);

  // XEM THỬ & SAO CHÉP KHO ĐỀ CỘNG ĐỒNG
  const [previewExam, setPreviewExam] = useState(null);
  const [cloningExamId, setCloningExamId] = useState(null);
  const [clonedIds, setClonedIds] = useState({});
  const [filterAuthor, setFilterAuthor] = useState('all');

  // STATE PHÂN CẤP 3 TẦNG: KHỐI 10/11/12 -> LỚP -> THƯ MỤC LỚP
  const [classes, setClasses] = useState([]);
  const [classFolders, setClassFolders] = useState([]);
  const [examAssignments, setExamAssignments] = useState([]);
  const [selectedGrade, setSelectedGrade] = useState('all'); // 'all' | '10' | '11' | '12' | 'other'
  const [selectedClassFilter, setSelectedClassFilter] = useState('all'); // 'all' | classId | 'unassigned'
  const [selectedClassFolderFilter, setSelectedClassFolderFilter] = useState('all'); // 'all' | 'general' | folderId

  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');

  const flashStatus = useCallback((msg) => {
    setStatusBanner(msg);
    setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 3600);
  }, []);

  const fetchSubjects = useCallback(async () => {
    const { data } = await supabase.from('subjects').select('*').order('name');
    if (data) setSubjects(data);
  }, []);

  const fetchUsersLookup = useCallback(async () => {
    const { data } = await supabase.from('users').select('id, full_name, role');
    if (data) {
      const map = {};
      for (const u of data) {
        map[String(u.id)] = u.full_name || 'Giáo viên';
      }
      setUsersMap(map);
    }
  }, []);

  const fetchFolders = useCallback(async () => {
    const teacherId = localStorage.getItem('user_id');
    const role = localStorage.getItem('user_role');
    if (!teacherId && role !== 'super_admin') return;

    let query = supabase
      .from('question_folders')
      .select('*')
      .order('created_at', { ascending: true });

    if (teacherId && role !== 'super_admin') {
      query = query.eq('teacher_id', teacherId);
    }

    const { data } = await query;
    if (data) setFolders(data);
  }, []);

  const fetchMyBankBundle = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, eqRes, exRes] = await Promise.all([
        supabase
          .from('question_bank')
          .select('*, subjects(name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('exam_questions')
          .select('exam_id, question_id, question_order')
          .order('question_order', { ascending: true }),
        supabase
          .from('exams')
          .select('id, title, subject_id, grade, duration, total_questions, teacher_id, is_public, created_at, pdf_url, answer_key, subjects(name)')
          .order('created_at', { ascending: false }),
      ]);

      if (qRes.error) throw qRes.error;
      setQuestions(qRes.data || []);
      setExamLinks(eqRes.data || []);

      const allExams = exRes.data || [];
      const exMap = {};
      for (const ex of allExams) {
        exMap[String(ex.id)] = ex;
      }
      setAllExamsMap(exMap);
      setPublicExams(allExams.filter((ex) => ex.is_public));

      // Tải thêm Lớp học & Giao bài để lọc theo cây Khối -> Lớp -> Thư mục
      const teacherId = localStorage.getItem('user_id');
      const role = localStorage.getItem('user_role');
      let clsQuery = supabase.from('classes').select('*').order('created_at', { ascending: false });
      if (teacherId && role !== 'super_admin') clsQuery = clsQuery.eq('teacher_id', teacherId);
      const { data: clsData } = await clsQuery;
      const clsList = clsData || [];
      setClasses(clsList);
      if (clsList.length > 0) {
        const folderRes = await fetchFoldersByClassIds(clsList.map((c) => c.id));
        setClassFolders(folderRes.folders || []);
      } else {
        setClassFolders([]);
      }

      let assignRes = await supabase.from('exam_assignments').select('id, class_id, exam_id, folder_id');
      if (assignRes.error) {
        assignRes = await supabase.from('exam_assignments').select('id, class_id, exam_id');
      }
      setExamAssignments(assignRes.data || []);
    } catch (error) {
      console.error('Lỗi tải ngân hàng câu hỏi:', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchPublicExams = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('exams')
        .select('*, subjects(name)')
        .eq('is_public', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setPublicExams(data || []);
    } catch (error) {
      console.error('Lỗi lấy đề thi cộng đồng:', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all([fetchSubjects(), fetchUsersLookup()]);
      if (cancelled) return;
      if (activeTab === 'my_bank') {
        await Promise.all([fetchMyBankBundle(), fetchFolders()]);
      } else {
        await fetchPublicExams();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    fetchSubjects,
    fetchUsersLookup,
    fetchMyBankBundle,
    fetchFolders,
    fetchPublicExams,
  ]);

  useEffect(() => {
    const onClassesChanged = () => {
      fetchMyBankBundle();
    };
    window.addEventListener(CLASSES_UPDATED_EVENT, onClassesChanged);
    return () => window.removeEventListener(CLASSES_UPDATED_EVENT, onClassesChanged);
  }, [fetchMyBankBundle]);

  const handleSwitchTab = (tab) => {
    setActiveTab(tab);
    setSearchTerm('');
    setFilterSubject('all');
    setFilterAuthor('all');
    setOpenedGroupKey(null);
    setSelectedAuthorId(null);
  };

  // ================= CRUD THƯ MỤC: TẠO / SỬA / ĐỔI TÊN / XÓA =================

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    const cleanName = newFolderName.trim();
    if (!cleanName) return;
    const teacherId = localStorage.getItem('user_id');
    if (!teacherId) {
      alert('⚠️ Vui lòng đăng nhập bằng tài khoản Giáo viên để tạo thư mục!');
      return;
    }

    setSavingFolder(true);
    try {
      const basePayload = { name: cleanName, teacher_id: teacherId };
      const cleanDesc = newFolderDesc.trim();
      let { data, error } = await supabase
        .from('question_folders')
        .insert([cleanDesc ? { ...basePayload, description: cleanDesc } : basePayload])
        .select();

      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('question_folders').insert([basePayload]).select();
        data = retry.data;
        error = retry.error;
      }
      if (error) throw error;

      if (data?.[0]) {
        setFolders((prev) => [...prev, data[0]]);
        setSelectedFolder(data[0].id);
        setOpenedGroupKey(null);
      }
      setNewFolderName('');
      setNewFolderDesc('');
      setShowFolderInput(false);
      flashStatus(`✅ Đã tạo thư mục "${cleanName}"!`);
    } catch (error) {
      alert('Lỗi tạo thư mục: ' + error.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleStartEditFolder = (folder) => {
    setEditingFolderId(folder.id);
    setEditFolderName(folder.name || '');
    setEditFolderDesc(folder.description || '');
    setShowFolderInput(false);
  };

  const handleCancelEditFolder = () => {
    setEditingFolderId(null);
    setEditFolderName('');
    setEditFolderDesc('');
  };

  const handleSaveEditFolder = async (e, folder) => {
    if (e) e.preventDefault();
    const cleanName = editFolderName.trim();
    if (!cleanName) {
      alert('Tên thư mục không được để trống!');
      return;
    }

    setSavingFolder(true);
    try {
      const cleanDesc = editFolderDesc.trim() || null;
      let { error } = await supabase
        .from('question_folders')
        .update({ name: cleanName, description: cleanDesc })
        .eq('id', folder.id);

      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase
          .from('question_folders')
          .update({ name: cleanName })
          .eq('id', folder.id);
        error = retry.error;
      }
      if (error) throw error;

      setFolders((prev) =>
        prev.map((f) =>
          f.id === folder.id ? { ...f, name: cleanName, description: cleanDesc } : f
        )
      );
      handleCancelEditFolder();
      flashStatus(`✅ Đã cập nhật thư mục thành "${cleanName}"!`);
    } catch (error) {
      alert('Lỗi đổi tên / chỉnh sửa thư mục: ' + error.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (folder) => {
    const insideCount = questions.filter((q) => q.folder_id === folder.id).length;
    const confirmText =
      insideCount > 0
        ? `Bạn có chắc muốn xóa thư mục "${folder.name}"?\n\n⚠️ ${insideCount} câu hỏi trong thư mục này sẽ KHÔNG bị mất mà được chuyển về mục "Chưa phân loại".`
        : `Bạn có chắc muốn xóa thư mục "${folder.name}"?`;

    if (!window.confirm(confirmText)) return;

    setSavingFolder(true);
    try {
      if (insideCount > 0) {
        const { error: unlinkErr } = await supabase
          .from('question_bank')
          .update({ folder_id: null })
          .eq('folder_id', folder.id);
        if (unlinkErr) throw unlinkErr;
      }

      const { error } = await supabase.from('question_folders').delete().eq('id', folder.id);
      if (error) throw error;

      setFolders((prev) => prev.filter((f) => f.id !== folder.id));
      if (insideCount > 0) {
        setQuestions((prev) =>
          prev.map((q) => (q.folder_id === folder.id ? { ...q, folder_id: null } : q))
        );
      }
      if (selectedFolder === folder.id) {
        setSelectedFolder('all');
        setOpenedGroupKey(null);
      }
      if (editingFolderId === folder.id) {
        handleCancelEditFolder();
      }
      flashStatus(`🗑️ Đã xóa thư mục "${folder.name}".`);
    } catch (error) {
      alert('Lỗi xóa thư mục: ' + error.message);
    } finally {
      setSavingFolder(false);
    }
  };

  // ================= THAO TÁC CÂU HỎI & DI CHUYỂN CẢ BỘ ĐỀ VÀO THƯ MỤC =================

  const handleDeleteQuestion = async (id) => {
    if (
      !window.confirm(
        'Bạn có chắc chắn muốn xóa câu hỏi này khỏi kho dữ liệu? Hành động này không thể hoàn tác!'
      )
    )
      return;
    try {
      const { error } = await supabase.from('question_bank').delete().eq('id', id);
      if (error) throw error;
      setQuestions((prev) => prev.filter((q) => q.id !== id));
    } catch (error) {
      alert('Lỗi xóa câu hỏi: ' + error.message);
    }
  };

  const handleMoveQuestion = async (questionId, folderId) => {
    try {
      const newFolderId = folderId === 'unassigned' ? null : folderId;
      const { error } = await supabase
        .from('question_bank')
        .update({ folder_id: newFolderId })
        .eq('id', questionId);
      if (error) throw error;
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, folder_id: newFolderId } : q))
      );
    } catch (error) {
      alert('Lỗi chuyển thư mục: ' + error.message);
    }
  };

  const handleMoveGroupToFolder = async (groupQuestions, folderId) => {
    const ids = groupQuestions.map((q) => q.id).filter(Boolean);
    if (ids.length === 0) return;
    const newFolderId = folderId === 'unassigned' ? null : folderId;
    try {
      const { error } = await supabase
        .from('question_bank')
        .update({ folder_id: newFolderId })
        .in('id', ids);
      if (error) throw error;
      const idSet = new Set(ids);
      setQuestions((prev) =>
        prev.map((q) => (idSet.has(q.id) ? { ...q, folder_id: newFolderId } : q))
      );
      const targetName =
        newFolderId === null
          ? 'Chưa phân loại'
          : folders.find((f) => f.id === newFolderId)?.name || 'Thư mục mới';
      flashStatus(`✅ Đã chuyển ${ids.length} câu hỏi sang "${targetName}"!`);
    } catch (error) {
      alert('Lỗi chuyển bộ câu hỏi sang thư mục: ' + error.message);
    }
  };

  // ================= SAO CHÉP KHO ĐỀ CỘNG ĐỒNG VỀ KHO CÁ NHÂN =================

  const handleCloneExam = async (exam) => {
    if (!exam?.id) return;
    setCloningExamId(exam.id);
    try {
      const baseClone = {
        title: `${exam.title} (Bản sao)`,
        duration: exam.duration,
        status: 'published',
        is_public: false,
        total_questions: exam.total_questions,
        grade: exam.grade,
        subject_id: exam.subject_id,
        pdf_url: exam.pdf_url || null,
        answer_key: exam.answer_key || null,
      };
      const extendedClone = {
        ...baseClone,
        teacher_id: localStorage.getItem('user_id') || null,
      };

      let { data: insertedExams, error } = await supabase
        .from('exams')
        .insert([extendedClone])
        .select();

      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('exams').insert([baseClone]).select();
        insertedExams = retry.data;
        error = retry.error;
      }

      if (error) throw error;
      const clonedExam = insertedExams?.[0];

      if (clonedExam?.id) {
        const { data: sourceLinks } = await supabase
          .from('exam_questions')
          .select('question_id, question_order')
          .eq('exam_id', exam.id)
          .order('question_order', { ascending: true });

        if (sourceLinks && sourceLinks.length > 0) {
          const linkPayload = sourceLinks.map((row) => ({
            exam_id: clonedExam.id,
            question_id: row.question_id,
            question_order: row.question_order,
          }));
          await supabase.from('exam_questions').insert(linkPayload);
        }
      }

      setClonedIds((prev) => ({ ...prev, [exam.id]: true }));
      flashStatus(`✅ Đã sao chép "${exam.title}" về Kho Đề Thi của bạn!`);
    } catch (error) {
      alert('Lỗi sao chép: ' + error.message);
    } finally {
      setCloningExamId(null);
    }
  };

  // ================= TỔNG HỢP & GOM NHÓM GỌN GÀNG CHO NGÂN HÀNG CÂU HỎI =================

  // Đếm câu hỏi theo thư mục
  const folderCounts = useMemo(() => {
    const counts = { all: questions.length, unassigned: 0 };
    for (const q of questions) {
      if (!q.folder_id) counts.unassigned += 1;
      else counts[q.folder_id] = (counts[q.folder_id] || 0) + 1;
    }
    return counts;
  }, [questions]);

  const activeFolderObj = useMemo(
    () => folders.find((f) => f.id === selectedFolder) || null,
    [folders, selectedFolder]
  );

  // Lọc câu hỏi theo Thư mục + Môn học trước khi gom thành Bộ Đề
  const folderAndSubjectQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchSub = filterSubject === 'all' || q.subject_id === filterSubject;
      const matchFolder =
        selectedFolder === 'all'
          ? true
          : selectedFolder === 'unassigned'
          ? !q.folder_id
          : q.folder_id === selectedFolder;
      return matchSub && matchFolder;
    });
  }, [questions, filterSubject, selectedFolder]);

  // Bản đồ question_id -> danh sách (exam_id, question_order)
  const questionToExamInfo = useMemo(() => {
    const map = new Map();
    for (const link of examLinks) {
      const qId = String(link.question_id);
      if (!map.has(qId)) {
        map.set(qId, {
          examId: String(link.exam_id),
          order: link.question_order ?? 9999,
        });
      }
    }
    return map;
  }, [examLinks]);

  // Gom các câu hỏi thành từng BỘ ĐỀ / NHÓM GỌN GÀNG
  const groupedExamSets = useMemo(() => {
    const groupsMap = new Map();
    const term = searchTerm.trim().toLowerCase();

    for (const q of folderAndSubjectQuestions) {
      const linkInfo = questionToExamInfo.get(String(q.id));
      const examObj = linkInfo ? allExamsMap[linkInfo.examId] : null;

      let key;
      let title;
      let authorId;
      let authorName;
      let subjectName;
      let grade;
      let createdAt;
      let isExam = false;
      let examId = null;

      if (examObj) {
        key = `exam:${examObj.id}`;
        title = examObj.title || 'Đề thi không tiêu đề';
        authorId = examObj.teacher_id ? String(examObj.teacher_id) : 'system';
        authorName =
          (examObj.teacher_id && usersMap[String(examObj.teacher_id)]) || 'Giáo viên hệ thống';
        subjectName = examObj.subjects?.name || q.subjects?.name || 'Chưa phân loại';
        grade = examObj.grade || '';
        createdAt = examObj.created_at || q.created_at;
        isExam = true;
        examId = examObj.id;
      } else {
        const subId = q.subject_id || 'other';
        key = `standalone:${subId}`;
        title = `Câu hỏi rời • ${q.subjects?.name || 'Chưa phân loại'}`;
        authorId = 'standalone';
        authorName = 'Ngân hàng câu hỏi lẻ';
        subjectName = q.subjects?.name || 'Chưa phân loại';
        grade = '';
        createdAt = q.created_at;
      }

      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          examId,
          isExam,
          title,
          authorId,
          authorName,
          subjectName,
          grade,
          createdAt,
          questions: [],
        });
      }
      groupsMap.get(key).questions.push({
        ...q,
        _order: linkInfo ? linkInfo.order : 9999,
      });
    }

    const groups = Array.from(groupsMap.values()).map((g) => {
      g.questions.sort((a, b) => a._order - b._order);
      const uniqueFolders = new Set(g.questions.map((q) => q.folder_id || 'unassigned'));
      const singleFolderId = uniqueFolders.size === 1 ? Array.from(uniqueFolders)[0] : 'mixed';
      const matchingQuestionCount = term
        ? g.questions.filter((q) => (q.content || '').toLowerCase().includes(term)).length
        : 0;
      return {
        ...g,
        stats: summarizeTypes(g.questions),
        singleFolderId,
        matchingQuestionCount,
      };
    });

    // Áp dụng tìm kiếm + lọc 3 tầng Khối -> Lớp -> Thư mục lớp
    const classById = new Map(classes.map((c) => [String(c.id), c]));
    const assignsByExam = new Map();
    for (const a of examAssignments) {
      const eid = String(a.exam_id);
      if (!assignsByExam.has(eid)) assignsByExam.set(eid, []);
      assignsByExam.get(eid).push({ ...a, classObj: classById.get(String(a.class_id)) || null });
    }

    const filtered = groups.filter((g) => {
      const examObj = g.exam || { title: g.title, grade: '' };
      const assigns = g.examId ? assignsByExam.get(String(g.examId)) || [] : [];
      const assignedClsObjs = assigns.map((a) => a.classObj).filter(Boolean);
      const gId = getExamGradeId(examObj, assignedClsObjs);

      if (selectedGrade !== 'all') {
        const matchClsG = assignedClsObjs.some((c) => getClassGradeId(c) === selectedGrade);
        if (gId !== selectedGrade && !matchClsG) return false;
      }
      if (selectedClassFilter === 'unassigned') {
        if (assigns.length > 0) return false;
      } else if (selectedClassFilter !== 'all') {
        const inCls = assigns.filter((a) => String(a.class_id) === String(selectedClassFilter));
        if (inCls.length === 0) return false;
        if (selectedClassFolderFilter !== 'all') {
          const matchF = inCls.some((a) =>
            selectedClassFolderFilter === 'general'
              ? !a.folder_id
              : String(a.folder_id || '') === String(selectedClassFolderFilter)
          );
          if (!matchF) return false;
        }
      }
      if (!term) return true;
      return (
        g.title.toLowerCase().includes(term) ||
        g.authorName.toLowerCase().includes(term) ||
        g.subjectName.toLowerCase().includes(term) ||
        g.matchingQuestionCount > 0
      );
    });

    // Sắp xếp mới nhất lên trên, đưa bộ câu hỏi rời xuống cuối
    filtered.sort((a, b) => {
      if (a.isExam !== b.isExam) return a.isExam ? -1 : 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

    return filtered;
  }, [
    folderAndSubjectQuestions,
    questionToExamInfo,
    allExamsMap,
    usersMap,
    searchTerm,
    classes,
    examAssignments,
    selectedGrade,
    selectedClassFilter,
    selectedClassFolderFilter,
  ]);

  const classesInSelectedGrade = useMemo(() => {
    if (selectedGrade === 'all') return classes;
    return classes.filter((cls) => getClassGradeId(cls) === selectedGrade);
  }, [classes, selectedGrade]);

  const classFoldersInSelectedClass = useMemo(() => {
    if (selectedClassFilter === 'all' || selectedClassFilter === 'unassigned') return [];
    return classFolders.filter((f) => String(f.class_id) === String(selectedClassFilter));
  }, [classFolders, selectedClassFilter]);

  const libraryHierarchyStats = useMemo(() => {
    const sourceExams = activeTab === 'community' ? publicExams : Object.values(allExamsMap);
    const classById = new Map(classes.map((c) => [String(c.id), c]));
    const assignsByExam = new Map();
    for (const a of examAssignments) {
      const eid = String(a.exam_id);
      if (!assignsByExam.has(eid)) assignsByExam.set(eid, []);
      assignsByExam.get(eid).push({ ...a, classObj: classById.get(String(a.class_id)) || null });
    }

    const gradeCounts = { all: sourceExams.length, '10': 0, '11': 0, '12': 0, other: 0 };
    const classCounts = {};
    let unassignedClassCount = 0;

    for (const ex of sourceExams) {
      const assigns = assignsByExam.get(String(ex.id)) || [];
      const clsObjs = assigns.map((a) => a.classObj).filter(Boolean);
      const gId = getExamGradeId(ex, clsObjs);
      gradeCounts[gId] = (gradeCounts[gId] || 0) + 1;
      if (assigns.length === 0) {
        if (selectedGrade === 'all' || gId === selectedGrade) unassignedClassCount += 1;
      } else {
        const seen = new Set();
        for (const a of assigns) {
          const cid = String(a.class_id);
          if (!seen.has(cid)) {
            seen.add(cid);
            classCounts[cid] = (classCounts[cid] || 0) + 1;
          }
        }
      }
    }

    const folderCounts = { general: 0 };
    if (selectedClassFilter !== 'all' && selectedClassFilter !== 'unassigned') {
      for (const a of examAssignments) {
        if (String(a.class_id) !== String(selectedClassFilter)) continue;
        if (!a.folder_id) folderCounts.general += 1;
        else folderCounts[String(a.folder_id)] = (folderCounts[String(a.folder_id)] || 0) + 1;
      }
    }
    return { gradeCounts, classCounts, unassignedClassCount, folderCounts };
  }, [activeTab, publicExams, allExamsMap, classes, examAssignments, selectedGrade, selectedClassFilter]);

  // Gom nhóm theo NGƯỜI ĐĂNG (Giáo viên)
  const groupedAuthors = useMemo(() => {
    const map = new Map();
    for (const g of groupedExamSets) {
      if (!map.has(g.authorId)) {
        map.set(g.authorId, {
          authorId: g.authorId,
          authorName: g.authorName,
          groups: [],
          totalQuestions: 0,
          subjects: new Set(),
        });
      }
      const entry = map.get(g.authorId);
      entry.groups.push(g);
      entry.totalQuestions += g.questions.length;
      if (g.subjectName) entry.subjects.add(g.subjectName);
    }
    return Array.from(map.values())
      .map((item) => ({ ...item, subjects: Array.from(item.subjects) }))
      .sort((a, b) => b.totalQuestions - a.totalQuestions);
  }, [groupedExamSets]);

  const activeGroup = useMemo(
    () => groupedExamSets.find((g) => g.key === openedGroupKey) || null,
    [groupedExamSets, openedGroupKey]
  );

  const visibleGroupsForCurrentView = useMemo(() => {
    if (groupMode === 'author' && selectedAuthorId) {
      return groupedExamSets.filter((g) => g.authorId === selectedAuthorId);
    }
    return groupedExamSets;
  }, [groupMode, selectedAuthorId, groupedExamSets]);

  // Danh sách người đăng trong Kho Đề Cộng Đồng
  const communityAuthors = useMemo(() => {
    const map = new Map();
    for (const ex of publicExams) {
      const id = ex.teacher_id ? String(ex.teacher_id) : 'system';
      const name = (ex.teacher_id && usersMap[String(ex.teacher_id)]) || 'Giáo viên Onl-Learning';
      if (!map.has(id)) map.set(id, name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [publicExams, usersMap]);

  const filteredPublicExams = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return publicExams.filter((exam) => {
      if (selectedGrade !== 'all' && getExamGradeId(exam) !== selectedGrade) return false;
      const authorId = exam.teacher_id ? String(exam.teacher_id) : 'system';
      const authorName =
        (exam.teacher_id && usersMap[String(exam.teacher_id)]) || 'Giáo viên Onl-Learning';
      const matchSearch =
        !term ||
        (exam.title || '').toLowerCase().includes(term) ||
        authorName.toLowerCase().includes(term) ||
        (exam.subjects?.name || '').toLowerCase().includes(term);
      const matchSub = filterSubject === 'all' || exam.subject_id === filterSubject;
      const matchAuthor = filterAuthor === 'all' || authorId === filterAuthor;
      return matchSearch && matchSub && matchAuthor;
    });
  }, [publicExams, usersMap, searchTerm, filterSubject, filterAuthor, selectedGrade]);

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER & TABS */}
      <div className="border-b border-[#AFEEEE]/60 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#255456] mb-4">Thư Viện Dữ Liệu (Khối 10 / 11 / 12 → Lớp → Bộ Đề)</h2>
          <div className="flex space-x-8">
            <button
              type="button"
              onClick={() => handleSwitchTab('my_bank')}
              className={`pb-3.5 flex items-center gap-2 font-bold text-base sm:text-lg border-b-4 transition-colors ${
                activeTab === 'my_bank'
                  ? 'border-[#008B8B] text-[#008B8B]'
                  : 'border-transparent text-gray-500 hover:text-[#255456]'
              }`}
            >
              <Database size={20} /> Ngân Hàng Của Tôi
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('community')}
              className={`pb-3.5 flex items-center gap-2 font-bold text-base sm:text-lg border-b-4 transition-colors ${
                activeTab === 'community'
                  ? 'border-[#20B2AA] text-[#006D5B]'
                  : 'border-transparent text-gray-500 hover:text-[#255456]'
              }`}
            >
              <Globe size={20} /> Kho Đề Cộng Đồng
              <span className="text-xs font-black bg-[#AFEEEE]/50 text-[#007575] px-2 py-0.5 rounded-full">
                {publicExams.length}
              </span>
            </button>
          </div>
        </div>

        {/* Nút chuyển nhanh kiểu gom gọn trong Tab Ngân Hàng Của Tôi */}
        {activeTab === 'my_bank' && (
          <div className="pb-3 flex items-center gap-1.5 bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] self-start md:self-auto">
            <button
              type="button"
              onClick={() => {
                setGroupMode('exam');
                setSelectedAuthorId(null);
                setOpenedGroupKey(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                groupMode === 'exam'
                  ? 'bg-[#008B8B] text-white shadow-xs'
                  : 'text-[#367588] hover:text-[#255456]'
              }`}
            >
              <Layers size={14} /> Theo Bộ Đề
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupMode('author');
                setSelectedAuthorId(null);
                setOpenedGroupKey(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                groupMode === 'author'
                  ? 'bg-[#008B8B] text-white shadow-xs'
                  : 'text-[#367588] hover:text-[#255456]'
              }`}
            >
              <Users size={14} /> Theo Người Đăng
            </button>
          </div>
        )}
      </div>

      {statusBanner && (
        <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] px-4 py-3 rounded-xl text-sm font-bold flex items-center justify-between gap-3">
          <span>{statusBanner}</span>
          {activeTab === 'community' && (
            <Link
              to="/admin/exams"
              className="text-xs font-black bg-[#008B8B] text-white px-3 py-1.5 rounded-lg hover:bg-[#006D5B] shrink-0"
            >
              Mở Kho Đề Thi →
            </Link>
          )}
        </div>
      )}

      {/* THANH TÌM KIẾM & BỘ LỌC */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 text-[#5F9EA0]" size={19} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              activeTab === 'my_bank'
                ? 'Tìm theo tên đề, giáo viên đăng hoặc từ khóa trong câu hỏi...'
                : 'Tìm tên đề thi, môn học hoặc tên giáo viên chia sẻ...'
            }
            className="w-full pl-11 pr-4 py-3 bg-white rounded-xl border border-[#5F9EA0]/40 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all text-sm"
          />
        </div>

        <div className="relative min-w-[190px]">
          <div className="absolute left-3.5 top-3.5 text-[#5F9EA0]">
            <Filter size={18} />
          </div>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none appearance-none font-medium text-sm text-[#255456]"
          >
            <option value="all">Tất cả môn học</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        {activeTab === 'community' && communityAuthors.length > 0 && (
          <div className="relative min-w-[200px]">
            <div className="absolute left-3.5 top-3.5 text-[#5F9EA0]">
              <User size={18} />
            </div>
            <select
              value={filterAuthor}
              onChange={(e) => setFilterAuthor(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-white border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none appearance-none font-medium text-sm text-[#255456]"
            >
              <option value="all">Tất cả người đăng</option>
              {communityAuthors.map((a) => (
                <option key={a.id} value={a.id}>
                  GV: {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* CÂY THƯ MỤC 3 TẦNG: KHỐI 10/11/12 -> LỚP -> THƯ MỤC ĐỀ */}
      <GradeClassFolderExplorer
        selectedGrade={selectedGrade}
        onSelectGrade={(g) => {
          setSelectedGrade(g);
          setOpenedGroupKey(null);
        }}
        gradeCounts={libraryHierarchyStats.gradeCounts}
        classesInGrade={activeTab === 'my_bank' ? classesInSelectedGrade : []}
        selectedClassId={selectedClassFilter}
        onSelectClass={(c) => {
          setSelectedClassFilter(c);
          setOpenedGroupKey(null);
        }}
        classCounts={libraryHierarchyStats.classCounts}
        unassignedClassCount={activeTab === 'my_bank' ? libraryHierarchyStats.unassignedClassCount : null}
        foldersInScope={activeTab === 'my_bank' ? classFoldersInSelectedClass : []}
        selectedFolderId={selectedClassFolderFilter}
        onSelectFolder={(f) => {
          setSelectedClassFolderFilter(f);
          setOpenedGroupKey(null);
        }}
        folderCounts={libraryHierarchyStats.folderCounts}
        showUnassignedClassOption={activeTab === 'my_bank'}
        showFolderLevel={activeTab === 'my_bank'}
        showManageClassesButton={activeTab === 'my_bank'}
        onClassesMutated={() => fetchMyBankBundle()}
        itemUnitLabel="đề"
      />

      {loading ? (
        <div className="text-center py-20 text-[#008B8B] font-bold">
          Đang tải dữ liệu thư viện...
        </div>
      ) : (
        <>
          {/* ================================================================= */}
          {/* TAB 1: NGÂN HÀNG CỦA TÔI — GỌN THEO THƯ MỤC / BỘ ĐỀ / NGƯỜI ĐĂNG   */}
          {/* ================================================================= */}
          {activeTab === 'my_bank' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* CỘT TRÁI: CÂY THƯ MỤC (Tạo / Đổi tên / Sửa / Xóa) */}
              <div className="lg:col-span-3 bg-white p-4 rounded-2xl border border-[#AFEEEE]/80 shadow-sm h-fit space-y-3 lg:sticky top-4">
                <div className="flex justify-between items-center pb-2 border-b border-[#AFEEEE]/50">
                  <h3 className="font-black text-sm text-[#255456] flex items-center gap-2">
                    <Folder size={17} className="text-[#008B8B]" /> Thư Mục ({folders.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFolderInput((v) => !v);
                      handleCancelEditFolder();
                    }}
                    className="inline-flex items-center gap-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
                    title="Tạo thư mục mới"
                  >
                    <FolderPlus size={14} /> Tạo mới
                  </button>
                </div>

                {showFolderInput && (
                  <form
                    onSubmit={handleCreateFolder}
                    className="bg-[#F4FAFA] border border-[#48D1CC]/60 rounded-xl p-3 space-y-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      required
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Tên thư mục mới..."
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
                        className="flex-1 bg-[#008B8B] hover:bg-[#006D5B] text-white px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
                      >
                        Lưu thư mục
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowFolderInput(false);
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
                    onClick={() => {
                      setSelectedFolder('all');
                      setOpenedGroupKey(null);
                      setSelectedAuthorId(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between gap-2 ${
                      selectedFolder === 'all'
                        ? 'bg-[#AFEEEE]/50 text-[#007575] font-bold'
                        : 'text-gray-600 hover:bg-[#F4FAFA] font-medium'
                    }`}
                  >
                    <span className="truncate">📁 Tất cả kho câu hỏi</span>
                    <span className="text-[11px] font-black bg-white/80 text-[#367588] px-2 py-0.5 rounded-full">
                      {folderCounts.all}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolder('unassigned');
                      setOpenedGroupKey(null);
                      setSelectedAuthorId(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-colors flex items-center justify-between gap-2 ${
                      selectedFolder === 'unassigned'
                        ? 'bg-[#AFEEEE]/50 text-[#007575] font-bold'
                        : 'text-gray-600 hover:bg-[#F4FAFA] font-medium'
                    }`}
                  >
                    <span className="truncate">📂 Chưa phân loại</span>
                    <span className="text-[11px] font-black bg-white/80 text-[#367588] px-2 py-0.5 rounded-full">
                      {folderCounts.unassigned}
                    </span>
                  </button>

                  <div className="my-2 border-t border-gray-100" />

                  {folders.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-3">
                      Chưa có thư mục riêng. Bấm <b>Tạo mới</b> để gom bộ đề.
                    </p>
                  ) : (
                    folders.map((folder) => {
                      const isSelected = selectedFolder === folder.id;
                      const isEditing = editingFolderId === folder.id;

                      if (isEditing) {
                        return (
                          <form
                            key={folder.id}
                            onSubmit={(e) => handleSaveEditFolder(e, folder)}
                            className="p-2.5 rounded-xl bg-[#F4FAFA] border-2 border-[#008B8B] space-y-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              required
                              value={editFolderName}
                              onChange={(e) => setEditFolderName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') handleCancelEditFolder();
                              }}
                              placeholder="Nhập tên thư mục..."
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#5F9EA0]/40 rounded-lg font-bold text-[#255456] outline-none focus:border-[#008B8B]"
                            />
                            <input
                              type="text"
                              value={editFolderDesc}
                              onChange={(e) => setEditFolderDesc(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') handleCancelEditFolder();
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
                                onClick={handleCancelEditFolder}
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
                            onClick={() => {
                              setSelectedFolder(folder.id);
                              setOpenedGroupKey(null);
                              setSelectedAuthorId(null);
                            }}
                            onDoubleClick={() => handleStartEditFolder(folder)}
                            title="Bấm chọn thư mục (nhấp đúp để đổi tên nhanh)"
                            className="flex-1 min-w-0 text-left px-1.5 py-1 flex items-center gap-2"
                          >
                            <Folder
                              size={15}
                              className={`shrink-0 ${
                                isSelected ? 'text-[#008B8B]' : 'text-[#5F9EA0]'
                              }`}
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
                              {folderCounts[folder.id] || 0}
                            </span>
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartEditFolder(folder);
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
                                handleDeleteFolder(folder);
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
              </div>

              {/* CỘT PHẢI: GIAO DIỆN GỌN GÀNG (BỘ ĐỀ / NGƯỜI ĐĂNG -> BẤM VÀO MỚI HIỆN CÂU HỎI) */}
              <div className="lg:col-span-9 space-y-4">
                {/* Thanh thông tin thư mục đang chọn (nếu không đang xem chi tiết đề) */}
                {activeFolderObj && !activeGroup && (
                  <div className="bg-white border border-[#48D1CC]/70 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase text-[#5F9EA0]">
                        Thư mục đang mở
                      </div>
                      <h4 className="font-black text-lg text-[#255456] flex items-center gap-2 truncate">
                        <Folder size={18} className="text-[#008B8B] shrink-0" />
                        {activeFolderObj.name}
                      </h4>
                      {activeFolderObj.description && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          {activeFolderObj.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditFolder(activeFolderObj)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors"
                      >
                        <Edit3 size={14} /> Đổi tên / Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeFolderObj)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-bold transition-colors"
                      >
                        <Trash2 size={14} /> Xóa thư mục
                      </button>
                    </div>
                  </div>
                )}

                {/* CẤP 3: CHI TIẾT CÁC CÂU HỎI BÊN TRONG BỘ ĐỀ ĐÃ BẤM CHỌN */}
                {activeGroup ? (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-[#48D1CC] p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => setOpenedGroupKey(null)}
                          className="inline-flex items-center gap-1.5 text-xs font-black text-[#008B8B] hover:text-[#006D5B] mb-1"
                        >
                          <ArrowLeft size={14} /> Quay lại danh sách{' '}
                          {groupMode === 'author' && selectedAuthorId
                            ? `đề của ${activeGroup.authorName}`
                            : 'bộ đề'}
                        </button>
                        <h3 className="text-lg sm:text-xl font-black text-[#255456] leading-snug">
                          {activeGroup.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1 bg-[#AFEEEE]/45 text-[#007575] font-bold px-2.5 py-0.5 rounded-full">
                            <BookOpen size={12} /> {activeGroup.subjectName}
                          </span>
                          {activeGroup.grade && (
                            <span className="bg-[#F4FAFA] border border-[#AFEEEE] text-[#367588] font-bold px-2.5 py-0.5 rounded-full">
                              {activeGroup.grade}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-semibold text-[#367588]">
                            <User size={12} /> {activeGroup.authorName}
                          </span>
                          <span>•</span>
                          <span className="font-bold text-[#006D5B]">
                            {activeGroup.questions.length} câu hỏi
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowAnswersInDetail((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 border border-[#AFEEEE] text-xs font-bold text-[#007575]"
                        >
                          {showAnswersInDetail ? <EyeOff size={14} /> : <Eye size={14} />}
                          {showAnswersInDetail ? 'Ẩn đáp án' : 'Hiện đáp án'}
                        </button>

                        {folders.length > 0 && (
                          <div className="relative">
                            <select
                              value={
                                activeGroup.singleFolderId === 'mixed'
                                  ? 'mixed'
                                  : activeGroup.singleFolderId
                              }
                              onChange={(e) => {
                                if (e.target.value !== 'mixed') {
                                  handleMoveGroupToFolder(activeGroup.questions, e.target.value);
                                }
                              }}
                              className="text-xs font-bold bg-[#AFEEEE]/40 text-[#006D5B] border border-[#20B2AA]/50 px-3 py-2 pr-7 rounded-xl outline-none cursor-pointer appearance-none"
                              title="Chuyển toàn bộ câu hỏi của đề này sang thư mục khác"
                            >
                              {activeGroup.singleFolderId === 'mixed' && (
                                <option value="mixed" disabled>
                                  -- Chuyển cả đề vào mục --
                                </option>
                              )}
                              <option value="unassigned">📂 Chưa phân loại</option>
                              {folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  📁 Chuyển cả đề → {f.name}
                                </option>
                              ))}
                            </select>
                            <MoveRight
                              size={12}
                              className="absolute right-2.5 top-2.5 text-[#008B8B] pointer-events-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* DANH SÁCH CÂU HỎI TRONG ĐỀ — HIỂN THỊ CHUẨN KATEX TOÁN HỌC */}
                    <div className="space-y-3.5">
                      {activeGroup.questions.map((q, idx) => {
                        const qType = q.question_type || 'multiple_choice';
                        const tfParts = String(q.correct_opt || '').split(',');

                        return (
                          <div
                            key={q.id}
                            className="bg-white p-5 rounded-2xl border border-[#AFEEEE]/80 shadow-xs hover:border-[#00CED1] transition-colors space-y-3"
                          >
                            <div className="flex flex-wrap justify-between items-center gap-2 pb-2.5 border-b border-gray-100">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-[#008B8B] text-white font-black text-xs">
                                  Câu {idx + 1}
                                </span>
                                <span className="bg-[#AFEEEE]/45 text-[#007575] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                                  {qType === 'true_false'
                                    ? 'Đúng / Sai'
                                    : qType === 'fill_blank'
                                    ? 'Trả lời ngắn'
                                    : 'Trắc nghiệm'}
                                </span>
                                {q.level && (
                                  <span className="bg-[#F4FAFA] text-[#367588] px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-[#AFEEEE]/50">
                                    {q.level}
                                  </span>
                                )}
                                {q.folder_id && (
                                  <span className="bg-[#ADD8E6]/40 text-[#255456] px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                                    <Folder size={11} />{' '}
                                    {folders.find((f) => f.id === q.folder_id)?.name || 'Thư mục'}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <div className="relative">
                                  <select
                                    onChange={(e) => handleMoveQuestion(q.id, e.target.value)}
                                    value={q.folder_id || 'unassigned'}
                                    className="text-xs font-bold bg-[#F4FAFA] text-[#255456] border border-[#5F9EA0]/35 px-2.5 py-1.5 pr-6 rounded-lg outline-none cursor-pointer appearance-none"
                                  >
                                    <option value="unassigned">Bỏ phân loại</option>
                                    {folders.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name}
                                      </option>
                                    ))}
                                  </select>
                                  <MoveRight
                                    size={12}
                                    className="absolute right-2 top-2.5 text-[#008B8B] pointer-events-none"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuestion(q.id)}
                                  className="bg-red-50 text-red-600 p-1.5 rounded-lg hover:bg-red-100 transition-colors"
                                  title="Xóa câu hỏi này"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>

                            {/* Nội dung câu hỏi + Ảnh minh họa đúng vị trí (KaTeX chuẩn) */}
                            <QuestionContentWithImage
                              content={q.content}
                              imageUrl={q.image_url}
                              imageAlt={`Hình minh họa câu ${idx + 1}`}
                              contentClassName="font-semibold text-[#255456] text-sm sm:text-base leading-relaxed overflow-x-auto"
                              imageWrapperClassName="flex justify-center py-1"
                              imgClassName="max-h-72 rounded-xl border border-[#AFEEEE] bg-white p-1 object-contain"
                            />

                            {/* Đáp án theo từng dạng câu hỏi */}
                            {qType === 'fill_blank' ? (
                              showAnswersInDetail ? (
                                <div className="p-3 bg-[#7FFFD4]/25 border border-[#20B2AA]/60 rounded-xl text-sm text-[#006D5B] font-bold flex flex-wrap items-center gap-2">
                                  <span>Đáp án đúng:</span>
                                  <SafeLatex>{q.correct_opt}</SafeLatex>
                                </div>
                              ) : null
                            ) : qType === 'true_false' ? (
                              <div className="space-y-2">
                                {['a', 'b', 'c', 'd'].map((opt, optIdx) => {
                                  const optVal = q[`opt_${opt}`];
                                  if (!optVal) return null;
                                  const tfVal = (tfParts[optIdx] || '').trim().toUpperCase();
                                  return (
                                    <div
                                      key={opt}
                                      className="p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                                    >
                                      <div className="flex items-start gap-2 text-[#255456] overflow-x-auto">
                                        <span className="font-black text-[#008B8B] shrink-0">
                                          {opt})
                                        </span>
                                        <div className="min-w-0">
                                          <SafeLatex>{optVal}</SafeLatex>
                                        </div>
                                      </div>
                                      {showAnswersInDetail && (tfVal === 'T' || tfVal === 'F') && (
                                        <span
                                          className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-black ${
                                            tfVal === 'T'
                                              ? 'bg-[#7FFFD4]/40 text-[#006D5B]'
                                              : 'bg-red-50 text-red-600 border border-red-200'
                                          }`}
                                        >
                                          {tfVal === 'T' ? '✓ Đúng' : '✕ Sai'}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                                {['a', 'b', 'c', 'd'].map(
                                  (opt) =>
                                    q[`opt_${opt}`] && (
                                      <div
                                        key={opt}
                                        className={`p-3 rounded-xl border flex items-start gap-2 overflow-x-auto ${
                                          showAnswersInDetail &&
                                          String(q.correct_opt || '').trim().toUpperCase() ===
                                            opt.toUpperCase()
                                            ? 'bg-[#7FFFD4]/25 border-[#20B2AA] font-bold text-[#006D5B] shadow-xs'
                                            : 'bg-[#F4FAFA] border-gray-100 text-[#255456]'
                                        }`}
                                      >
                                        <span className="font-black shrink-0">
                                          {opt.toUpperCase()}.
                                        </span>
                                        <div className="min-w-0">
                                          <SafeLatex>{q[`opt_${opt}`]}</SafeLatex>
                                        </div>
                                      </div>
                                    )
                                )}
                              </div>
                            )}

                            {showAnswersInDetail && q.explanation && (
                              <div className="p-3 rounded-xl bg-amber-50/75 border border-amber-200/80 text-xs sm:text-sm text-[#255456]">
                                <span className="font-black text-amber-800 mr-1.5">Lời giải:</span>
                                <SafeLatex>{q.explanation}</SafeLatex>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : groupMode === 'author' && !selectedAuthorId ? (
                  /* CẤP 1B: CHẾ ĐỘ GOM GỌN THEO NGƯỜI ĐĂNG (GIÁO VIÊN) */
                  groupedAuthors.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-[#5F9EA0]/50">
                      <Users className="mx-auto text-[#5F9EA0]/50 mb-3" size={46} />
                      <p className="text-gray-500 font-medium">
                        Không có bộ câu hỏi nào trong thư mục này.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold text-[#5F9EA0] px-1">
                        <span>
                          Hiển thị gọn theo Người đăng ({groupedAuthors.length} giáo viên / nhóm) — Bấm vào để xem các đề thi
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {groupedAuthors.map((author) => (
                          <button
                            key={author.authorId}
                            type="button"
                            onClick={() => setSelectedAuthorId(author.authorId)}
                            className="bg-white hover:bg-[#F4FAFA]/80 text-left p-5 rounded-2xl border border-[#AFEEEE]/80 hover:border-[#008B8B] shadow-xs hover:shadow-md transition-all group flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-4 min-w-0">
                              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#008B8B] to-[#367588] text-white font-black text-lg flex items-center justify-center shrink-0 shadow-xs">
                                {author.authorName.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <h4 className="font-black text-[#255456] group-hover:text-[#008B8B] truncate">
                                  {author.authorName}
                                </h4>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                  <span className="font-bold text-[#007575] bg-[#AFEEEE]/45 px-2 py-0.5 rounded-full">
                                    {author.groups.length} bộ đề
                                  </span>
                                  <span className="font-bold text-[#367588]">
                                    • {author.totalQuestions} câu hỏi
                                  </span>
                                </div>
                                {author.subjects.length > 0 && (
                                  <div className="text-[11px] text-[#5F9EA0] truncate">
                                    Môn: {author.subjects.join(', ')}
                                  </div>
                                )}
                              </div>
                            </div>
                            <ChevronRight
                              size={20}
                              className="text-[#5F9EA0] group-hover:text-[#008B8B] group-hover:translate-x-0.5 transition-all shrink-0"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                ) : (
                  /* CẤP 1A / 2: DANH SÁCH GỌN CÁC BỘ ĐỀ (BẤM VÀO MỚI MỞ CÂU HỎI BÊN TRONG) */
                  <div className="space-y-4">
                    {groupMode === 'author' && selectedAuthorId && (
                      <div className="bg-white border border-[#AFEEEE] rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedAuthorId(null)}
                          className="inline-flex items-center gap-1.5 text-xs font-black text-[#008B8B] hover:text-[#006D5B]"
                        >
                          <ArrowLeft size={14} /> Quay lại danh sách Người đăng
                        </button>
                        <span className="text-xs font-bold text-[#255456]">
                          Đề của:{' '}
                          <strong className="text-[#007575]">
                            {groupedAuthors.find((a) => a.authorId === selectedAuthorId)
                              ?.authorName || 'Giáo viên'}
                          </strong>
                        </span>
                      </div>
                    )}

                    {visibleGroupsForCurrentView.length === 0 ? (
                      <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-[#5F9EA0]/50">
                        <BookOpen className="mx-auto text-[#5F9EA0]/50 mb-3" size={46} />
                        <p className="text-gray-500 font-medium">
                          Thư mục này hiện chưa có bộ đề / câu hỏi nào khớp bộ lọc.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-xs font-bold text-[#5F9EA0] px-1">
                          <span>
                            Đang hiển thị gọn {visibleGroupsForCurrentView.length} bộ đề (
                            {visibleGroupsForCurrentView.reduce(
                              (sum, g) => sum + g.questions.length,
                              0
                            )}{' '}
                            câu hỏi) — Bấm vào một bộ đề để mở xem chi tiết câu hỏi
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {visibleGroupsForCurrentView.map((group) => {
                            const folderLabel =
                              group.singleFolderId === 'unassigned'
                                ? 'Chưa phân loại'
                                : group.singleFolderId === 'mixed'
                                ? 'Nhiều thư mục'
                                : folders.find((f) => f.id === group.singleFolderId)?.name ||
                                  'Thư mục';

                            return (
                              <div
                                key={group.key}
                                className="bg-white rounded-2xl border border-[#AFEEEE]/80 hover:border-[#008B8B] shadow-xs hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4 group"
                              >
                                <div
                                  onClick={() => setOpenedGroupKey(group.key)}
                                  className="cursor-pointer space-y-2.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="bg-[#AFEEEE]/45 text-[#007575] px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                                        <BookOpen size={11} /> {group.subjectName}
                                      </span>
                                      {group.grade && (
                                        <span className="bg-[#F4FAFA] text-[#367588] px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-[#AFEEEE]/60">
                                          {group.grade}
                                        </span>
                                      )}
                                      {group.matchingQuestionCount > 0 && searchTerm.trim() && (
                                        <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full text-[11px] font-bold">
                                          Khớp {group.matchingQuestionCount} câu
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-xs font-black bg-[#008B8B]/10 text-[#007575] px-2.5 py-1 rounded-lg">
                                      {group.questions.length} câu
                                    </span>
                                  </div>

                                  <h4 className="font-black text-base text-[#255456] group-hover:text-[#008B8B] transition-colors line-clamp-2 leading-snug">
                                    {group.title}
                                  </h4>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#367588]">
                                      <User size={12} /> {group.authorName}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <Folder size={12} className="text-[#5F9EA0]" /> {folderLabel}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-semibold text-[#5F9EA0]">
                                    {group.stats.mcq > 0 && (
                                      <span className="bg-[#F4FAFA] px-2 py-0.5 rounded-md border border-[#AFEEEE]/60">
                                        {group.stats.mcq} Trắc nghiệm
                                      </span>
                                    )}
                                    {group.stats.tf > 0 && (
                                      <span className="bg-amber-50/70 text-amber-700 px-2 py-0.5 rounded-md border border-amber-200/70">
                                        {group.stats.tf} Đúng/Sai
                                      </span>
                                    )}
                                    {group.stats.fib > 0 && (
                                      <span className="bg-indigo-50/70 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-200/70">
                                        {group.stats.fib} Trả lời ngắn
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                                  {folders.length > 0 ? (
                                    <div className="relative flex-1 min-w-[140px]">
                                      <select
                                        value={
                                          group.singleFolderId === 'mixed'
                                            ? 'mixed'
                                            : group.singleFolderId
                                        }
                                        onChange={(e) => {
                                          if (e.target.value !== 'mixed') {
                                            handleMoveGroupToFolder(
                                              group.questions,
                                              e.target.value
                                            );
                                          }
                                        }}
                                        className="w-full text-xs font-bold bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] hover:border-[#48D1CC] px-2.5 py-2 pr-6 rounded-xl outline-none cursor-pointer appearance-none"
                                        title="Chuyển cả bộ câu hỏi này vào thư mục"
                                      >
                                        {group.singleFolderId === 'mixed' && (
                                          <option value="mixed" disabled>
                                            📂 Nhiều thư mục...
                                          </option>
                                        )}
                                        <option value="unassigned">📂 Chưa phân loại</option>
                                        {folders.map((f) => (
                                          <option key={f.id} value={f.id}>
                                            📁 {f.name}
                                          </option>
                                        ))}
                                      </select>
                                      <MoveRight
                                        size={12}
                                        className="absolute right-2 top-2.5 text-[#008B8B] pointer-events-none"
                                      />
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-gray-400">
                                      Bấm để xem câu hỏi
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setOpenedGroupKey(group.key)}
                                    className="inline-flex items-center gap-1.5 bg-[#008B8B] hover:bg-[#006D5B] text-white px-4 py-2 rounded-xl font-bold text-xs shadow-xs transition-colors shrink-0"
                                  >
                                    <Eye size={14} /> Mở xem đề
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: KHO ĐỀ CỘNG ĐỒNG — BẤM XEM THỬ ĐỀ TRƯỚC KHI SAO CHÉP       */}
          {/* ================================================================= */}
          {activeTab === 'community' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-[#E8F8F8] to-[#7FFFD4]/20 border border-[#48D1CC]/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#255456]">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Sparkles size={15} className="text-[#008B8B] shrink-0" />
                  Bấm vào bất kỳ đề thi nào để <strong>xem thử toàn bộ câu hỏi & công thức toán bên trong</strong> trước khi sao chép về kho cá nhân.
                </span>
                <span className="font-black text-[#007575]">
                  {filteredPublicExams.length} đề thi chia sẻ
                </span>
              </div>

              {filteredPublicExams.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-[#5F9EA0]/50">
                  <Globe className="mx-auto text-[#5F9EA0]/50 mb-3" size={48} />
                  <p className="text-gray-500 font-medium">
                    Chưa có đề thi công cộng nào khớp với bộ lọc hiện tại.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {filteredPublicExams.map((exam) => {
                    const authorName =
                      (exam.teacher_id && usersMap[String(exam.teacher_id)]) ||
                      'Giáo viên Onl-Learning';
                    const isCloned = Boolean(clonedIds[exam.id]);
                    const isCloning = cloningExamId === exam.id;
                    const isPdf =
                      Boolean(exam.pdf_url) &&
                      !String(exam.pdf_url).toLowerCase().endsWith('.tex');

                    return (
                      <div
                        key={exam.id}
                        className="bg-white p-5 rounded-2xl border border-[#AFEEEE]/80 shadow-xs hover:shadow-lg hover:border-[#008B8B] transition-all flex flex-col justify-between gap-4 relative overflow-hidden group"
                      >
                        <div className="absolute top-0 right-0 bg-[#20B2AA] text-white text-[11px] font-black px-3 py-1 rounded-bl-xl">
                          {isPdf ? 'Đề PDF' : 'Cộng đồng'}
                        </div>

                        {/* Vùng bấm để xem thử đề */}
                        <div
                          onClick={() => setPreviewExam({ exam, authorName })}
                          className="cursor-pointer space-y-3 pt-1"
                        >
                          <div className="flex items-start gap-3 pr-16">
                            <div className="bg-[#AFEEEE]/45 p-2.5 rounded-xl text-[#008B8B] shrink-0 group-hover:scale-105 transition-transform">
                              <FileText size={22} />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#006D5B] bg-[#7FFFD4]/35 px-2 py-0.5 rounded-md">
                                  {exam.subjects?.name || 'Tổng hợp'}
                                </span>
                                {exam.grade && (
                                  <span className="text-[11px] font-bold text-[#367588] bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                                    {exam.grade}
                                  </span>
                                )}
                              </div>
                              <h3 className="font-black text-base text-[#255456] group-hover:text-[#008B8B] transition-colors line-clamp-2 leading-snug">
                                {exam.title}
                              </h3>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-xs bg-[#F4FAFA] px-3.5 py-2.5 rounded-xl border border-[#AFEEEE]/60 text-gray-600">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#255456] truncate">
                              <User size={13} className="text-[#008B8B] shrink-0" />
                              <span className="truncate">{authorName}</span>
                            </span>
                            <div className="flex items-center gap-3 shrink-0 font-bold text-[#367588]">
                              <span className="inline-flex items-center gap-1">
                                <FileText size={12} /> {exam.total_questions || 0} câu
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock size={12} /> {exam.duration || 45}p
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 2 Nút hành động: Xem thử đề & Sao chép về kho */}
                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={() => setPreviewExam({ exam, authorName })}
                            className="py-2.5 px-3 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#007575] border border-[#AFEEEE] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Eye size={15} /> Xem thử đề
                          </button>

                          <button
                            type="button"
                            disabled={isCloning}
                            onClick={() => handleCloneExam(exam)}
                            className={`py-2.5 px-3 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 ${
                              isCloned
                                ? 'bg-[#7FFFD4]/40 text-[#006D5B] border border-[#20B2AA]/50'
                                : 'bg-[#008B8B] hover:bg-[#006D5B] text-white shadow-xs'
                            }`}
                          >
                            {isCloned ? (
                              <>
                                <CheckCircle size={15} /> Đã sao chép
                              </>
                            ) : isCloning ? (
                              'Đang sao chép...'
                            ) : (
                              <>
                                <Copy size={15} /> Sao chép về kho
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL XEM THỬ ĐỀ THI CỘNG ĐỒNG (HIỂN THỊ CHUẨN KATEX & SAO CHÉP TRỰC TIẾP) */}
      {previewExam && (
        <ExamPreviewModal
          exam={previewExam.exam}
          authorName={previewExam.authorName}
          onClose={() => setPreviewExam(null)}
          onClone={handleCloneExam}
          isCloned={Boolean(clonedIds[previewExam.exam.id])}
          cloning={cloningExamId === previewExam.exam.id}
          canClone
        />
      )}
    </div>
  );
}
