import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate, Link } from 'react-router-dom';
import ImageLightboxModal from '../components/ImageLightboxModal';
import { supabase } from '../supabaseClient';
import {
  Send,
  Calendar,
  MessageSquare,
  FileText,
  User,
  ArrowLeft,
  X,
  UploadCloud,
  Eye,
  CheckCircle,
  Trash2,
  Upload,
  AlertCircle,
  Play,
  Lock,
  Folder,
  FolderPlus,
  Edit3,
  Link2,
  ExternalLink,
  Download,
  BarChart3,
  FileSpreadsheet,
  Plus,
  Users,
  BookOpen,
  QrCode,
} from 'lucide-react';
import { verifySessionWithDatabase } from '../utils/authSecurity';
import NotificationBell from '../components/NotificationBell';
import ClassQrModal from '../components/ClassQrModal';
import { formatVietnamDateTime, getExamWindowStatus } from '../utils/examGrading';
import {
  createNotification,
  createNotificationsBulk,
  notifyClassMembers,
} from '../utils/notifications';
import {
  fetchFoldersByClass,
  createClassFolder,
  updateClassFolder,
  deleteClassFolder,
} from '../utils/classFolderSync';
import { exportTableToExcel, exportTableToCsv } from '../utils/excelExport';

function parseExternalLinks(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((l) => l && l.url);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((l) => l && l.url) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function Classroom() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [classInfo, setClassInfo] = useState(null);
  const [classMembers, setClassMembers] = useState([]);
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState('all'); // 'all' | 'general' | folder.id

  const [posts, setPosts] = useState([]);
  const [classExams, setClassExams] = useState([]);
  const [examAttempts, setExamAttempts] = useState([]);
  const [availableExams, setAvailableExams] = useState([]);
  const [loading, setLoading] = useState(true);

  // Quản lý thư mục lớp (Giáo viên)
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderDescInput, setFolderDescInput] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);

  // Composer Giáo viên: Tab 'post' (Bài đọc / Thông báo / File & Link) | 'assign_exam' (Giao đề thi)
  const [composerTab, setComposerTab] = useState('post');
  const [postFolderId, setPostFolderId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [uploadFiles, setUploadFiles] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);
  const [linkLabelInput, setLinkLabelInput] = useState('');
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const fileInputRef = useRef(null);

  // Giao đề thi trắc nghiệm vào thư mục lớp
  const [selectedExamToAssign, setSelectedExamToAssign] = useState('');
  const [assignFolderId, setAssignFolderId] = useState('');
  const [assignDeadline, setAssignDeadline] = useState('');
  const [isAssigningExam, setIsAssigningExam] = useState(false);

  // Bình luận & nộp bài tự luận
  const [commentInputs, setCommentInputs] = useState({});
  const [isCommenting, setIsCommenting] = useState(false);
  const [submitFiles, setSubmitFiles] = useState({});
  const [isSubmitting, setIsSubmitting] = useState({});

  // Trình xem file, Modal Mã QR & Modal Bảng điểm theo từng đề thi
  const [previewFile, setPreviewFile] = useState(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [scoreModalAssign, setScoreModalAssign] = useState(null);
  const [scoreFilter, setScoreFilter] = useState('all'); // 'all' | 'done' | 'not_done'

  // Tham gia nhanh nếu học sinh mở link trực tiếp nhưng chưa vào lớp
  const [joinCodeInput, setJoinCodeInput] = useState('');

  const [verifiedRole, setVerifiedRole] = useState(() => localStorage.getItem('user_role') || 'student');
  const currentUserId = localStorage.getItem('user_id');
  const isTeacherOrAdmin =
    verifiedRole === 'teacher' ||
    verifiedRole === 'admin' ||
    verifiedRole === 'super_admin';

  useEffect(() => {
    let cancelled = false;
    verifySessionWithDatabase().then((res) => {
      if (!cancelled) {
        setVerifiedRole(res.user?.role || 'student');
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchClassData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: cData },
        { data: memberData },
        folderRes,
        { data: pData },
        { data: assignData },
      ] = await Promise.all([
        supabase.from('classes').select('*, users(full_name)').eq('id', id).single(),
        supabase
          .from('class_members')
          .select('id, student_id, joined_at, users(id, full_name, email, phone_number)')
          .eq('class_id', id)
          .order('joined_at', { ascending: true }),
        fetchFoldersByClass(id),
        supabase
          .from('class_posts')
          .select(
            `*, users (full_name), post_comments (*, users(full_name)), post_submissions (*, users(full_name))`
          )
          .eq('class_id', id)
          .order('created_at', { ascending: false }),
        supabase
          .from('exam_assignments')
          .select('*, exams(*, subjects(name))')
          .eq('class_id', id)
          .order('assigned_at', { ascending: false }),
      ]);

      setClassInfo(cData || null);
      setClassMembers(memberData || []);
      setFolders(folderRes.folders || []);
      setClassExams(assignData || []);

      const formattedPosts = (pData || []).map((post) => ({
        ...post,
        external_links: parseExternalLinks(post.external_links),
        post_comments: (post.post_comments || []).sort(
          (a, b) => new Date(a.created_at) - new Date(b.created_at)
        ),
        post_submissions: (post.post_submissions || []).sort(
          (a, b) => new Date(b.created_at) - new Date(a.created_at)
        ),
      }));
      setPosts(formattedPosts);

      // Tải điểm thi cho toàn bộ đề thi đã giao trong lớp
      const assignedExamIds = Array.from(
        new Set((assignData || []).map((a) => a.exam_id).filter(Boolean))
      );
      if (assignedExamIds.length > 0) {
        const { data: attData } = await supabase
          .from('student_attempts')
          .select('id, exam_id, student_id, total_score, end_time, status, users(id, full_name, email, phone_number)')
          .in('exam_id', assignedExamIds)
          .order('end_time', { ascending: false });
        setExamAttempts(attData || []);
      } else {
        setExamAttempts([]);
      }

      // Nếu là Giáo viên -> tải danh sách đề thi để giao nhanh vào thư mục lớp
      if (isTeacherOrAdmin) {
        const { data: exList } = await supabase
          .from('exams')
          .select('id, title, duration, total_questions, subjects(name)')
          .order('created_at', { ascending: false });
        setAvailableExams(exList || []);
      }
    } catch (error) {
      console.error('Lỗi tải dữ liệu phòng lớp:', error.message);
    } finally {
      setLoading(false);
    }
  }, [id, isTeacherOrAdmin]);

  useEffect(() => {
    fetchClassData();
  }, [fetchClassData]);

  // Tự đồng bộ thư mục mặc định trong form khi bấm chọn 1 thư mục bên trái
  useEffect(() => {
    if (selectedFolderId !== 'all' && selectedFolderId !== 'general') {
      setPostFolderId(selectedFolderId);
      setAssignFolderId(selectedFolderId);
    } else {
      setPostFolderId('');
      setAssignFolderId('');
    }
  }, [selectedFolderId]);

  // Kiểm tra học sinh có thuộc lớp này không
  const isMemberOfClass = useMemo(() => {
    if (isTeacherOrAdmin) return true;
    if (!currentUserId) return false;
    return classMembers.some((m) => String(m.student_id) === String(currentUserId));
  }, [isTeacherOrAdmin, currentUserId, classMembers]);

  const folderNameById = useCallback(
    (fid) => {
      if (!fid) return 'Chung';
      const found = folders.find((f) => String(f.id) === String(fid));
      return found ? found.name : 'Chung';
    },
    [folders]
  );

  // Đếm số lượng mục (bài đăng + đề thi) trong từng thư mục
  const folderCounts = useMemo(() => {
    const counts = { all: posts.length + classExams.length, general: 0 };
    for (const f of folders) counts[String(f.id)] = 0;

    for (const p of posts) {
      if (p.folder_id && counts[String(p.folder_id)] !== undefined) {
        counts[String(p.folder_id)] += 1;
      } else {
        counts.general += 1;
      }
    }
    for (const a of classExams) {
      if (a.folder_id && counts[String(a.folder_id)] !== undefined) {
        counts[String(a.folder_id)] += 1;
      } else {
        counts.general += 1;
      }
    }
    return counts;
  }, [folders, posts, classExams]);

  const filteredExams = useMemo(() => {
    if (selectedFolderId === 'all') return classExams;
    if (selectedFolderId === 'general') return classExams.filter((a) => !a.folder_id);
    return classExams.filter((a) => String(a.folder_id) === String(selectedFolderId));
  }, [classExams, selectedFolderId]);

  const filteredPosts = useMemo(() => {
    if (selectedFolderId === 'all') return posts;
    if (selectedFolderId === 'general') return posts.filter((p) => !p.folder_id);
    return posts.filter((p) => String(p.folder_id) === String(selectedFolderId));
  }, [posts, selectedFolderId]);

  // Bản đồ kết quả thi cho từng exam_id (dùng để hiện số người đã làm + điểm học sinh hiện tại)
  const attemptsByExamId = useMemo(() => {
    const map = {};
    for (const att of examAttempts) {
      const eid = String(att.exam_id);
      if (!map[eid]) map[eid] = [];
      map[eid].push(att);
    }
    return map;
  }, [examAttempts]);

  // Xây dựng danh sách bảng điểm chi tiết cho 1 đề thi cụ thể trong lớp (gồm cả HS trong lớp chưa làm + HS ngoài lớp nếu có)
  const buildExamScoreRows = useCallback(
    (assign) => {
      if (!assign) return [];
      const allForExam = attemptsByExamId[String(assign.exam_id)] || [];
      // Lấy lượt làm mới nhất của mỗi student_id
      const latestByStudent = new Map();
      for (const att of allForExam) {
        const sid = String(att.student_id);
        if (!latestByStudent.has(sid)) {
          latestByStudent.set(sid, att);
        }
      }

      const rows = [];
      const coveredStudentIds = new Set();

      // 1. Toàn bộ học sinh trong danh sách lớp
      for (const member of classMembers) {
        const sid = String(member.student_id);
        coveredStudentIds.add(sid);
        const att = latestByStudent.get(sid);
        rows.push({
          studentId: sid,
          fullName: member.users?.full_name || 'Học sinh ẩn danh',
          contact: member.users?.email || member.users?.phone_number || '—',
          inClass: true,
          done: Boolean(att),
          attemptId: att?.id || null,
          score: att ? Number(att.total_score ?? 0) : null,
          submittedAt: att?.end_time || null,
        });
      }

      // 2. Nếu có thí sinh khác đã làm đề này nhưng không nằm trong danh sách lớp hiện tại
      for (const [sid, att] of latestByStudent.entries()) {
        if (coveredStudentIds.has(sid)) continue;
        rows.push({
          studentId: sid,
          fullName: att.users?.full_name || 'Thí sinh ngoài lớp',
          contact: att.users?.email || att.users?.phone_number || '—',
          inClass: false,
          done: true,
          attemptId: att.id,
          score: Number(att.total_score ?? 0),
          submittedAt: att.end_time || null,
        });
      }

      // Xếp người đã làm (điểm cao -> thấp) lên trên, chưa làm xuống dưới
      return rows.sort((a, b) => {
        if (a.done !== b.done) return a.done ? -1 : 1;
        if (a.done && b.done) return (b.score ?? 0) - (a.score ?? 0);
        return a.fullName.localeCompare(b.fullName, 'vi');
      });
    },
    [attemptsByExamId, classMembers]
  );

  // =========================================================================
  // HÀM HỖ TRỢ UPLOAD & PARSE FILE
  // =========================================================================
  const uploadSingleFile = async (file) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
    const filePath = `${id}/${fileName}`;
    const { error } = await supabase.storage.from('class_documents').upload(filePath, file);
    if (error) throw error;
    const { data } = supabase.storage.from('class_documents').getPublicUrl(filePath);
    return { name: file.name, url: data.publicUrl };
  };

  const uploadMultipleFiles = async (filesArray) => {
    if (!filesArray || filesArray.length === 0) return null;
    const uploadedData = [];
    for (const file of filesArray) {
      const result = await uploadSingleFile(file);
      uploadedData.push(result);
    }
    return JSON.stringify(uploadedData);
  };

  const parseFiles = (fileString) => {
    if (!fileString) return [];
    if (fileString.startsWith('[')) {
      try {
        return JSON.parse(fileString);
      } catch {
        return [];
      }
    }
    return [{ name: 'Tài liệu đính kèm', url: fileString }];
  };

  // =========================================================================
  // CRUD THƯ MỤC LỚP (GIÁO VIÊN)
  // =========================================================================
  const handleSaveFolder = async (e) => {
    e.preventDefault();
    if (!folderNameInput.trim()) return;
    setSavingFolder(true);
    try {
      if (editingFolder) {
        await updateClassFolder(editingFolder, {
          name: folderNameInput,
          description: folderDescInput,
        });
      } else {
        const res = await createClassFolder({
          classId: id,
          name: folderNameInput,
          description: folderDescInput,
          order: folders.length + 1,
        });
        if (res.folder?.id) {
          setSelectedFolderId(res.folder.id);
        }
      }
      setShowFolderForm(false);
      setEditingFolder(null);
      setFolderNameInput('');
      setFolderDescInput('');
      await fetchClassData();
    } catch (err) {
      alert('❌ Lỗi lưu thư mục: ' + err.message);
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (folder) => {
    if (
      !window.confirm(
        `Xóa thư mục "${folder.name}"? Các bài viết & đề thi bên trong sẽ không bị mất mà được chuyển về mục "Chung".`
      )
    ) {
      return;
    }
    try {
      await deleteClassFolder(folder);
      if (String(selectedFolderId) === String(folder.id)) {
        setSelectedFolderId('all');
      }
      await fetchClassData();
    } catch (err) {
      alert('❌ Lỗi xóa thư mục: ' + err.message);
    }
  };

  // =========================================================================
  // XỬ LÝ FILE, LINK & ĐĂNG BÀI VÀO THƯ MỤC
  // =========================================================================
  const handleTeacherFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (uploadFiles.length + files.length > 10) {
      return alert('Giáo viên chỉ được tải lên tối đa 10 file 1 lần.');
    }
    setUploadFiles([...uploadFiles, ...files]);
    e.target.value = '';
  };

  const removeTeacherFile = (index) => {
    setUploadFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddExternalLink = () => {
    const rawUrl = linkUrlInput.trim();
    if (!rawUrl) return alert('Vui lòng nhập đường dẫn (URL)!');
    const cleanUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    setExternalLinks((prev) => [
      ...prev,
      { label: linkLabelInput.trim() || cleanUrl, url: cleanUrl },
    ]);
    setLinkLabelInput('');
    setLinkUrlInput('');
  };

  const handleRemoveExternalLink = (idx) => {
    setExternalLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return alert('Vui lòng nhập tiêu đề bài đăng!');
    setIsPosting(true);
    try {
      const finalFilesString = await uploadMultipleFiles(uploadFiles);
      const basePayload = {
        class_id: id,
        teacher_id: currentUserId,
        title: newTitle.trim(),
        content: newContent.trim(),
        file_url: finalFilesString,
        deadline: newDeadline ? new Date(newDeadline).toISOString() : null,
      };
      const extendedPayload = {
        ...basePayload,
        folder_id: postFolderId || null,
        external_links: externalLinks,
      };

      let { error } = await supabase.from('class_posts').insert([extendedPayload]);
      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('class_posts').insert([basePayload]);
        error = retry.error;
      }
      if (error) throw error;

      const actorName = localStorage.getItem('user_name') || 'Giáo viên';
      const folderTag = postFolderId ? ` [Thư mục: ${folderNameById(postFolderId)}]` : '';
      notifyClassMembers(id, {
        type: 'new_assignment',
        title: newDeadline ? `Bài tập mới: ${newTitle.trim()}` : `Thông báo lớp: ${newTitle.trim()}`,
        message: newDeadline
          ? `${actorName} vừa giao bài trong lớp ${classInfo?.name || ''}${folderTag}. Hạn nộp: ${formatVietnamDateTime(newDeadline)}.`
          : `${actorName} vừa đăng tài liệu/thông báo trong lớp ${classInfo?.name || ''}${folderTag}.`,
        link: `/classroom/${id}`,
        actorName,
      });

      setNewTitle('');
      setNewContent('');
      setNewDeadline('');
      setUploadFiles([]);
      setExternalLinks([]);
      await fetchClassData();
    } catch (error) {
      alert('❌ Lỗi đăng bài: ' + error.message);
    } finally {
      setIsPosting(false);
    }
  };

  // Giao đề thi trắc nghiệm vào đúng thư mục lớp
  const handleAssignExamToFolder = async (e) => {
    e.preventDefault();
    if (!selectedExamToAssign) return alert('Vui lòng chọn một đề thi để giao!');
    setIsAssigningExam(true);
    try {
      const targetExam = availableExams.find((ex) => String(ex.id) === String(selectedExamToAssign));
      const basePayload = {
        exam_id: selectedExamToAssign,
        class_id: id,
      };
      const extendedPayload = {
        ...basePayload,
        ...(assignDeadline ? { deadline: new Date(assignDeadline).toISOString() } : {}),
        ...(assignFolderId ? { folder_id: assignFolderId } : {}),
      };

      let { error } = await supabase.from('exam_assignments').insert([extendedPayload]);
      if (error && /column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('exam_assignments').insert([basePayload]);
        error = retry.error;
      }
      if (error) {
        if (error.code === '23505') {
          alert('⚠️ Đề thi này đã được giao trong lớp rồi! Bạn có thể đổi thư mục của đề ở danh sách bên dưới.');
          return;
        }
        throw error;
      }

      const teacherName = localStorage.getItem('user_name') || 'Giáo viên';
      const folderTag = assignFolderId ? ` (Thư mục: ${folderNameById(assignFolderId)})` : '';
      notifyClassMembers(id, {
        type: 'new_exam',
        title: `Đề thi mới: ${targetExam?.title || 'Bài kiểm tra'}`,
        message: `${teacherName} vừa giao đề vào lớp ${classInfo?.name || ''}${folderTag}${
          assignDeadline ? `. Hạn nộp: ${formatVietnamDateTime(assignDeadline)}` : ''
        }.`,
        link: `/quiz/${selectedExamToAssign}`,
        actorName: teacherName,
      });

      setSelectedExamToAssign('');
      setAssignDeadline('');
      alert('✅ Đã giao đề thi vào lớp thành công!');
      await fetchClassData();
    } catch (err) {
      alert('❌ Lỗi giao đề: ' + err.message);
    } finally {
      setIsAssigningExam(false);
    }
  };

  // Chuyển thư mục nhanh cho bài đăng / đề thi đã giao
  const handleMovePostToFolder = async (postId, newFolderId) => {
    const val = newFolderId || null;
    const { error } = await supabase.from('class_posts').update({ folder_id: val }).eq('id', postId);
    if (error) {
      alert('Không thể đổi thư mục: ' + error.message);
      return;
    }
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, folder_id: val } : p)));
  };

  const handleMoveExamToFolder = async (assignId, newFolderId) => {
    const val = newFolderId || null;
    const { error } = await supabase
      .from('exam_assignments')
      .update({ folder_id: val })
      .eq('id', assignId);
    if (error) {
      alert('Không thể đổi thư mục đề thi: ' + error.message);
      return;
    }
    setClassExams((prev) => prev.map((a) => (a.id === assignId ? { ...a, folder_id: val } : a)));
  };

  const handleDeletePost = async (postId) => {
    if (!window.confirm('Xác nhận xóa bài đăng này khỏi lớp?')) return;
    const { error } = await supabase.from('class_posts').delete().eq('id', postId);
    if (!error) setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleRemoveExamAssignment = async (assignId) => {
    if (!window.confirm('Gỡ đề thi này khỏi lớp học? (Điểm đã nộp vẫn được giữ trong hệ thống)')) return;
    const { error } = await supabase.from('exam_assignments').delete().eq('id', assignId);
    if (!error) setClassExams((prev) => prev.filter((a) => a.id !== assignId));
  };

  // =========================================================================
  // HỌC SINH THAM GIA NHANH / NỘP BÀI / BÌNH LUẬN
  // =========================================================================
  const handleQuickJoinThisClass = async (e) => {
    e.preventDefault();
    if (!currentUserId) {
      navigate('/auth');
      return;
    }
    if (joinCodeInput.trim().toUpperCase() !== String(classInfo?.invite_code || '').toUpperCase()) {
      alert('❌ Mã lớp chưa chính xác! Vui lòng kiểm tra lại mã mời từ giáo viên.');
      return;
    }
    const { error } = await supabase
      .from('class_members')
      .insert([{ class_id: id, student_id: currentUserId }]);
    if (error && error.code !== '23505') {
      alert('❌ Không thể tham gia lớp: ' + error.message);
      return;
    }
    alert(`🎉 Đã tham gia lớp ${classInfo.name}!`);
    fetchClassData();
  };

  const handleStudentFileSelect = (e, postId) => {
    const files = Array.from(e.target.files || []);
    const currentFiles = submitFiles[postId] || [];
    if (currentFiles.length + files.length > 5) return alert('Học sinh chỉ được nộp tối đa 5 file.');
    setSubmitFiles({ ...submitFiles, [postId]: [...currentFiles, ...files] });
  };

  const removeStudentFile = (postId, index) => {
    const currentFiles = submitFiles[postId] || [];
    setSubmitFiles({ ...submitFiles, [postId]: currentFiles.filter((_, i) => i !== index) });
  };

  const handleSendComment = async (e, postId) => {
    e.preventDefault();
    if (!currentUserId) {
      alert('⚠️ Vui lòng đăng nhập tài khoản để bình luận trong lớp học!');
      navigate('/auth');
      return;
    }
    const text = commentInputs[postId] || '';
    if (!text.trim()) return;

    setIsCommenting(true);
    try {
      const { error } = await supabase
        .from('post_comments')
        .insert([{ post_id: postId, user_id: currentUserId, content: text.trim() }]);
      if (error) throw error;

      const actorName = localStorage.getItem('user_name') || 'Thành viên';
      const targetPost = posts.find((p) => p.id === postId);
      const shortCmt = text.trim().length > 70 ? `${text.trim().slice(0, 70)}...` : text.trim();
      const recipients = new Set();
      if (classInfo?.teacher_id) recipients.add(String(classInfo.teacher_id));
      for (const c of targetPost?.post_comments || []) {
        if (c.user_id) recipients.add(String(c.user_id));
      }
      if (recipients.size > 0) {
        createNotificationsBulk(
          Array.from(recipients).map((rid) => ({
            recipientId: rid,
            type: 'class_comment',
            title: `${actorName} bình luận trong ${classInfo?.name || 'lớp học'}`,
            message: `${targetPost?.title ? `[${targetPost.title}] ` : ''}${shortCmt}`,
            link: `/classroom/${id}`,
            actorName,
          }))
        );
      }

      setCommentInputs({ ...commentInputs, [postId]: '' });
      fetchClassData();
    } catch (error) {
      alert('Lỗi: ' + error.message);
    } finally {
      setIsCommenting(false);
    }
  };

  const handleSubmitAssignment = async (postId) => {
    if (!currentUserId) {
      alert('⚠️ Vui lòng đăng nhập bằng tài khoản Học Sinh để nộp bài tập!');
      navigate('/auth');
      return;
    }
    const files = submitFiles[postId];
    if (!files || files.length === 0) return alert('Vui lòng chọn ít nhất 1 file để nộp!');

    setIsSubmitting({ ...isSubmitting, [postId]: true });
    try {
      const filesString = await uploadMultipleFiles(files);
      const { error } = await supabase.from('post_submissions').insert([
        {
          post_id: postId,
          student_id: currentUserId,
          file_url: filesString,
        },
      ]);
      if (error) throw error;

      if (classInfo?.teacher_id) {
        const studentName = localStorage.getItem('user_name') || 'Học sinh';
        const targetPost = posts.find((p) => p.id === postId);
        createNotification({
          recipientId: classInfo.teacher_id,
          type: 'submission',
          title: `${studentName} đã nộp bài tập`,
          message: `Lớp ${classInfo?.name || ''} — ${targetPost?.title || 'Bài tập được giao'}`,
          link: `/classroom/${id}`,
          actorName: studentName,
        });
      }

      setSubmitFiles({ ...submitFiles, [postId]: [] });
      alert('✅ Nộp bài thành công!');
      fetchClassData();
    } catch (error) {
      alert('Lỗi nộp bài: ' + error.message);
    } finally {
      setIsSubmitting({ ...isSubmitting, [postId]: false });
    }
  };

  const handleUnsubmit = async (submissionId) => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy nộp bài để làm lại không?')) return;
    try {
      await supabase.from('post_submissions').delete().eq('id', submissionId);
      fetchClassData();
    } catch (error) {
      alert('Lỗi hủy bài: ' + error.message);
    }
  };

  // =========================================================================
  // XUẤT EXCEL BẢNG ĐIỂM ĐỀ THI & DANH SÁCH NỘP BÀI TỰ LUẬN
  // =========================================================================
  const handleExportExamExcel = (assign, format = 'xls') => {
    const allRows = buildExamScoreRows(assign);
    const filtered =
      scoreFilter === 'done'
        ? allRows.filter((r) => r.done)
        : scoreFilter === 'not_done'
        ? allRows.filter((r) => !r.done)
        : allRows;

    const doneRows = allRows.filter((r) => r.done);
    const avg =
      doneRows.length > 0
        ? (doneRows.reduce((s, r) => s + Number(r.score || 0), 0) / doneRows.length).toFixed(2)
        : '0.00';
    const maxScore =
      doneRows.length > 0 ? Math.max(...doneRows.map((r) => Number(r.score || 0))).toFixed(2) : '0';

    const headers = ['STT', 'Họ và tên học sinh', 'Email / SĐT', 'Lớp', 'Thư mục', 'Trạng thái', 'Điểm số', 'Thời gian nộp'];
    const dataRows = filtered.map((r, idx) => [
      idx + 1,
      r.fullName,
      r.contact,
      r.inClass ? classInfo?.name || '' : 'Ngoài lớp',
      folderNameById(assign.folder_id),
      r.done ? 'Đã nộp bài' : 'Chưa làm',
      r.done ? r.score : '—',
      r.submittedAt ? formatVietnamDateTime(r.submittedAt) : '—',
    ]);

    const fileName = `Diem_${classInfo?.name || 'Lop'}_${assign.exams?.title || 'DeThi'}`;
    if (format === 'csv') {
      exportTableToCsv({ filename: fileName, headers, rows: dataRows });
      return;
    }
    exportTableToExcel({
      filename: fileName,
      sheetName: 'BangDiemLop',
      title: `BẢNG TỔNG ĐIỂM BÀI THI: ${assign.exams?.title || ''}`,
      subtitle: `Lớp: ${classInfo?.name || ''} • Thư mục: ${folderNameById(assign.folder_id)} • Xuất lúc: ${formatVietnamDateTime(new Date())}`,
      headers,
      rows: dataRows,
      summaryLines: [
        `Tổng sĩ số lớp: ${classMembers.length} học sinh | Đã nộp: ${doneRows.length} | Chưa làm: ${Math.max(0, classMembers.length - doneRows.filter((r) => r.inClass).length)}`,
        `Điểm trung bình: ${avg} / 10 | Điểm cao nhất: ${maxScore} / 10`,
      ],
    });
  };

  const handleExportSubmissionsExcel = (post) => {
    const subByStudent = new Map();
    for (const s of post.post_submissions || []) {
      subByStudent.set(String(s.student_id), s);
    }
    const headers = ['STT', 'Họ và tên học sinh', 'Email / SĐT', 'Trạng thái nộp', 'Thời gian nộp', 'Tên tệp đã nộp'];
    const dataRows = classMembers.map((m, idx) => {
      const sub = subByStudent.get(String(m.student_id));
      const files = sub ? parseFiles(sub.file_url).map((f) => f.name).join('; ') : '—';
      return [
        idx + 1,
        m.users?.full_name || 'Học sinh ẩn danh',
        m.users?.email || m.users?.phone_number || '—',
        sub ? 'Đã nộp' : 'Chưa nộp',
        sub ? formatVietnamDateTime(sub.created_at) : '—',
        files,
      ];
    });
    exportTableToExcel({
      filename: `NopBai_${classInfo?.name || 'Lop'}_${post.title}`,
      sheetName: 'DanhSachNopBai',
      title: `DANH SÁCH NỘP BÀI TẬP: ${post.title}`,
      subtitle: `Lớp: ${classInfo?.name || ''} • Thư mục: ${folderNameById(post.folder_id)}`,
      headers,
      rows: dataRows,
      summaryLines: [
        `Đã nộp: ${(post.post_submissions || []).length} / ${classMembers.length} học sinh trong lớp`,
      ],
    });
  };

  const renderFileViewer = (url) => {
    if (!url) return null;
    const lower = url.toLowerCase();
    if (lower.includes('.pdf')) {
      return <iframe src={url} className="w-full h-[70vh] rounded-xl border border-gray-200" title="PDF" />;
    }
    if (lower.includes('.doc') || lower.includes('.ppt') || lower.includes('.xls')) {
      return (
        <iframe
          src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`}
          className="w-full h-[70vh] rounded-xl border border-gray-200"
          title="Office"
        />
      );
    }
    if (lower.match(/\.(jpeg|jpg|gif|png|webp|svg)(\?.*)?$/)) {
      return <img src={url} alt="Doc" className="max-w-full max-h-[70vh] object-contain mx-auto rounded-xl bg-gray-50" />;
    }
    return (
      <div className="text-center p-10 space-y-3">
        <p className="text-sm text-gray-500">Định dạng tệp này không xem trực tiếp trên trình duyệt.</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-2.5 rounded-xl font-bold transition-colors"
        >
          <Download size={16} /> Tải file về máy
        </a>
      </div>
    );
  };

  if (loading) return <div className="text-center p-20 font-bold text-[#008B8B]">Đang tải không gian lớp học...</div>;

  if (!classInfo) {
    return (
      <div className="min-h-screen bg-[#F4FAFA] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm p-8 max-w-md w-full">
          <AlertCircle className="mx-auto text-red-500 mb-4" size={56} />
          <h2 className="text-xl font-bold text-[#255456] mb-2">Không tìm thấy lớp học</h2>
          <p className="text-sm text-gray-500 mb-6">Lớp học không tồn tại hoặc máy chủ Supabase hiện chưa kết nối được.</p>
          <button
            onClick={() => navigate('/my-classes')}
            className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold transition-colors"
          >
            ← Quay về Danh Sách Lớp
          </button>
        </div>
      </div>
    );
  }

  // CỔNG BẢO VỆ: HỌC SINH PHẢI THUỘC ĐÚNG LỚP MỚI XEM ĐƯỢC THƯ MỤC & TÀI LIỆU CỦA LỚP ĐÓ
  if (!isMemberOfClass) {
    return (
      <div className="min-h-screen bg-[#F4FAFA] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-xl p-8 max-w-md w-full text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#AFEEEE]/50 text-[#008B8B] flex items-center justify-center mx-auto">
            <Lock size={34} />
          </div>
          <h2 className="text-2xl font-black text-[#255456]">Thư mục riêng của lớp {classInfo.name}</h2>
          <p className="text-sm text-gray-500 leading-relaxed">
            Chỉ học sinh thuộc lớp <strong>{classInfo.name}</strong> mới có thể vào xem thư mục bài đọc, thông báo, file tài liệu và đề thi của lớp này.
          </p>
          {currentUserId ? (
            <form onSubmit={handleQuickJoinThisClass} className="space-y-3 pt-1">
              <input
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="Nhập mã mời lớp (6 ký tự)..."
                className="w-full px-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-center font-black uppercase tracking-widest focus:border-[#008B8B] outline-none"
              />
              <button
                type="submit"
                className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white py-3 rounded-xl font-bold shadow-md transition-colors"
              >
                Xác nhận mã & Vào Lớp
              </button>
            </form>
          ) : (
            <Link
              to="/auth"
              className="block w-full bg-[#008B8B] hover:bg-[#006D5B] text-white py-3 rounded-xl font-bold shadow-md transition-colors"
            >
              Đăng nhập tài khoản Học Sinh
            </Link>
          )}
          <button
            onClick={() => navigate('/my-classes')}
            className="text-xs font-bold text-[#367588] hover:text-[#008B8B]"
          >
            ← Quay lại trang Lớp Học của tôi
          </button>
        </div>
      </div>
    );
  }

  const activeFolderObj = folders.find((f) => String(f.id) === String(selectedFolderId));
  const modalScoreRows = scoreModalAssign ? buildExamScoreRows(scoreModalAssign) : [];
  const visibleModalRows =
    scoreFilter === 'done'
      ? modalScoreRows.filter((r) => r.done)
      : scoreFilter === 'not_done'
      ? modalScoreRows.filter((r) => !r.done)
      : modalScoreRows;
  const modalDoneRows = modalScoreRows.filter((r) => r.done);
  const modalAvgScore =
    modalDoneRows.length > 0
      ? (modalDoneRows.reduce((s, r) => s + Number(r.score || 0), 0) / modalDoneRows.length).toFixed(2)
      : '0.00';

  return (
    <div className="min-h-screen bg-[#F4FAFA] pb-24 relative">
      {/* TOP BAR PHÒNG LỚP */}
      <nav className="bg-white shadow-sm border-b border-[#AFEEEE]/60 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate(isTeacherOrAdmin ? '/admin/classes' : '/my-classes')}
              className="p-2 hover:bg-[#AFEEEE]/35 text-[#255456] rounded-full transition-colors shrink-0"
              title="Quay lại"
            >
              <ArrowLeft size={22} />
            </button>
            <div className="min-w-0">
              <div className="font-black text-lg text-[#255456] truncate flex items-center gap-2">
                <span>{classInfo.name}</span>
                <span className="text-xs font-mono font-bold bg-[#AFEEEE]/50 text-[#007575] px-2.5 py-0.5 rounded-full shrink-0">
                  Mã: {classInfo.invite_code}
                </span>
              </div>
              <p className="text-xs text-[#5F9EA0] truncate">
                GV: {classInfo.users?.full_name || 'Đang cập nhật'} • {classMembers.length} học sinh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isTeacherOrAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold shadow-xs transition-colors"
                  title="Tạo mã QR để học sinh quét vào thẳng lớp học"
                >
                  <QrCode size={15} />
                  <span className="hidden sm:inline">Mã QR Lớp</span>
                </button>
                <Link
                  to="/admin/scores"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 border border-[#AFEEEE] text-xs font-bold text-[#007575] transition-colors"
                >
                  <BarChart3 size={15} /> Bảng Điểm Tổng
                </Link>
              </>
            )}
            <NotificationBell />
          </div>
        </div>
      </nav>

      {/* HEADER BANNER LỚP HỌC */}
      <div className="max-w-7xl mx-auto px-4 mt-6">
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] rounded-3xl p-6 md:p-8 text-white shadow-lg flex flex-col md:flex-row justify-between items-start md:items-end gap-4 relative overflow-hidden">
          <div className="relative z-10 space-y-1">
            <span className="inline-flex items-center gap-1.5 bg-white/15 text-[#7FFFD4] text-xs font-bold px-3 py-1 rounded-full">
              <Folder size={13} /> Không gian thư mục & bài tập lớp học
            </span>
            <h1 className="text-3xl md:text-4xl font-black">{classInfo.name}</h1>
            <p className="text-sm text-[#AFEEEE]">
              Giáo viên: <strong>{classInfo.users?.full_name || 'Đang cập nhật'}</strong> • Sĩ số:{' '}
              <strong>{classMembers.length} học sinh</strong> •{' '}
              <strong>{folders.length} thư mục</strong>
            </p>
          </div>
          {activeFolderObj && (
            <div className="relative z-10 bg-white/15 backdrop-blur-sm border border-[#7FFFD4]/40 rounded-2xl px-4 py-2.5 text-xs">
              <div className="text-[#7FFFD4] font-black uppercase">Đang mở thư mục</div>
              <div className="text-sm font-bold text-white">{activeFolderObj.name}</div>
              {activeFolderObj.description && (
                <div className="text-[#AFEEEE] mt-0.5">{activeFolderObj.description}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BỐ CỤC 2 CỘT: CÂY THƯ MỤC LỚP (TRÁI) + NỘI DUNG THƯ MỤC (PHẢI) */}
      <main className="max-w-7xl mx-auto mt-6 px-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ============================================================= */}
        {/* CỘT TRÁI: THƯ MỤC RIÊNG CỦA LỚP                               */}
        {/* ============================================================= */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#AFEEEE]/60">
              <h2 className="font-black text-sm uppercase tracking-wider text-[#255456] flex items-center gap-2">
                <Folder size={16} className="text-[#008B8B]" /> Thư Mục Lớp
              </h2>
              {isTeacherOrAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingFolder(null);
                    setFolderNameInput('');
                    setFolderDescInput('');
                    setShowFolderForm(!showFolderForm);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold bg-[#008B8B] hover:bg-[#006D5B] text-white px-2.5 py-1.5 rounded-lg transition-colors"
                >
                  <FolderPlus size={14} /> Tạo mới
                </button>
              )}
            </div>

            {/* Form Tạo / Sửa thư mục (Chỉ Giáo viên) */}
            {isTeacherOrAdmin && showFolderForm && (
              <form
                onSubmit={handleSaveFolder}
                className="bg-[#F4FAFA] border border-[#48D1CC]/60 rounded-xl p-3 space-y-2"
              >
                <div className="text-xs font-black text-[#007575]">
                  {editingFolder ? 'Đổi tên thư mục' : 'Tạo thư mục mới cho lớp'}
                </div>
                <input
                  type="text"
                  required
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder="VD: Chương 1 - Hàm số / Thông báo..."
                  className="w-full px-3 py-2 bg-white border border-[#5F9EA0]/40 rounded-lg text-xs outline-none focus:border-[#008B8B]"
                />
                <input
                  type="text"
                  value={folderDescInput}
                  onChange={(e) => setFolderDescInput(e.target.value)}
                  placeholder="Mô tả ngắn (tùy chọn)..."
                  className="w-full px-3 py-1.5 bg-white border border-[#5F9EA0]/40 rounded-lg text-xs outline-none focus:border-[#008B8B]"
                />
                <div className="flex gap-1.5 justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFolderForm(false);
                      setEditingFolder(null);
                    }}
                    className="px-2.5 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 rounded-lg"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingFolder}
                    className="px-3 py-1 text-xs font-bold bg-[#008B8B] hover:bg-[#006D5B] text-white rounded-lg disabled:opacity-50"
                  >
                    {savingFolder ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </form>
            )}

            {/* Danh sách thư mục */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  selectedFolderId === 'all'
                    ? 'bg-[#008B8B] text-white shadow-sm'
                    : 'text-[#255456] hover:bg-[#AFEEEE]/35'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <BookOpen size={15} className="shrink-0" /> Tất cả bài & đề
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] shrink-0 ${
                    selectedFolderId === 'all' ? 'bg-white/20 text-white' : 'bg-[#F4FAFA] text-[#5F9EA0]'
                  }`}
                >
                  {folderCounts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFolderId('general')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  selectedFolderId === 'general'
                    ? 'bg-[#008B8B] text-white shadow-sm'
                    : 'text-[#255456] hover:bg-[#AFEEEE]/35'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder size={15} className="shrink-0" /> Chung / Chưa phân mục
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] shrink-0 ${
                    selectedFolderId === 'general'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F4FAFA] text-[#5F9EA0]'
                  }`}
                >
                  {folderCounts.general}
                </span>
              </button>

              {folders.length > 0 && <div className="border-t border-gray-100 my-2" />}

              {folders.map((folder) => {
                const active = String(selectedFolderId) === String(folder.id);
                return (
                  <div
                    key={folder.id}
                    className={`group rounded-xl border transition-all flex items-center justify-between gap-1 px-2.5 py-2 ${
                      active
                        ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                        : 'bg-[#F4FAFA]/70 text-[#255456] border-transparent hover:border-[#AFEEEE] hover:bg-[#AFEEEE]/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      className="flex-1 flex items-center gap-2 text-left min-w-0"
                    >
                      <Folder size={15} className={`shrink-0 ${active ? 'text-[#7FFFD4]' : 'text-[#008B8B]'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{folder.name}</div>
                        {folder.description && (
                          <div className={`text-[10px] truncate ${active ? 'text-[#AFEEEE]' : 'text-gray-400'}`}>
                            {folder.description}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                          active ? 'bg-white/20 text-white' : 'bg-white text-[#5F9EA0]'
                        }`}
                      >
                        {folderCounts[String(folder.id)] || 0}
                      </span>
                      {isTeacherOrAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolder(folder);
                              setFolderNameInput(folder.name);
                              setFolderDescInput(folder.description || '');
                              setShowFolderForm(true);
                            }}
                            className={`p-1 rounded-md opacity-70 hover:opacity-100 ${
                              active ? 'hover:bg-white/20 text-white' : 'hover:bg-white text-[#367588]'
                            }`}
                            title="Đổi tên thư mục"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(folder)}
                            className={`p-1 rounded-md opacity-70 hover:opacity-100 ${
                              active ? 'hover:bg-red-500 text-white' : 'hover:bg-red-50 text-red-500'
                            }`}
                            title="Xóa thư mục"
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sĩ số lớp nhanh */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm p-4 space-y-2">
            <div className="text-xs font-black uppercase text-[#5F9EA0] flex items-center gap-1.5">
              <Users size={14} className="text-[#008B8B]" /> Thành viên lớp ({classMembers.length})
            </div>
            {classMembers.length === 0 ? (
              <p className="text-xs text-gray-400">Chưa có học sinh nào tham gia lớp.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
                {classMembers.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-2 text-xs text-[#255456] bg-[#F4FAFA] px-2.5 py-1.5 rounded-lg">
                    <span className="w-5 h-5 rounded-full bg-[#AFEEEE]/70 text-[#007575] font-black text-[10px] flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <span className="truncate font-semibold">{m.users?.full_name || 'Học sinh'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* ============================================================= */}
        {/* CỘT PHẢI: GIAO BÀI/LINK/FILE/ĐỀ + NỘI DUNG TRONG THƯ MỤC      */}
        {/* ============================================================= */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-6">
          {/* COMPOSER CHO GIÁO VIÊN */}
          {isTeacherOrAdmin && (
            <div className="bg-white rounded-2xl shadow-sm border border-[#AFEEEE] overflow-hidden">
              <div className="flex border-b border-[#AFEEEE]/70 bg-[#F4FAFA]">
                <button
                  type="button"
                  onClick={() => setComposerTab('post')}
                  className={`flex-1 py-3 px-4 text-xs sm:text-sm font-black flex items-center justify-center gap-2 border-b-2 transition-colors ${
                    composerTab === 'post'
                      ? 'border-[#008B8B] text-[#008B8B] bg-white'
                      : 'border-transparent text-[#367588] hover:text-[#255456]'
                  }`}
                >
                  <UploadCloud size={16} /> Đăng Bài Đọc / Thông Báo / File & Link
                </button>
                <button
                  type="button"
                  onClick={() => setComposerTab('assign_exam')}
                  className={`flex-1 py-3 px-4 text-xs sm:text-sm font-black flex items-center justify-center gap-2 border-b-2 transition-colors ${
                    composerTab === 'assign_exam'
                      ? 'border-[#008B8B] text-[#008B8B] bg-white'
                      : 'border-transparent text-[#367588] hover:text-[#255456]'
                  }`}
                >
                  <FileText size={16} /> Giao Đề Thi Trắc Nghiệm Vào Thư Mục
                </button>
              </div>

              {composerTab === 'post' ? (
                <form onSubmit={handleCreatePost} className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <input
                        type="text"
                        required
                        placeholder="Tiêu đề bài đọc / thông báo / bài tập *"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="w-full px-4 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none font-bold text-sm"
                      />
                    </div>
                    <div>
                      <select
                        value={postFolderId}
                        onChange={(e) => setPostFolderId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl text-xs font-bold text-[#255456] focus:border-[#008B8B] outline-none"
                      >
                        <option value="">📂 Thư mục: Chung</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            📁 {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <textarea
                    rows="3"
                    placeholder="Nội dung thông báo, hướng dẫn học sinh đọc bài hoặc làm bài..."
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    className="w-full px-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm resize-none"
                  />

                  {/* Danh sách File đính kèm (MỌI LOẠI FILE) */}
                  {uploadFiles.length > 0 && (
                    <div className="space-y-1.5">
                      {uploadFiles.map((file, idx) => (
                        <div
                          key={idx}
                          className="flex justify-between items-center bg-[#AFEEEE]/35 text-[#007575] px-3 py-2 rounded-xl text-xs font-bold border border-[#48D1CC]/40"
                        >
                          <span className="truncate mr-3 flex items-center gap-1.5">
                            <FileText size={14} className="shrink-0" /> {file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeTeacherFile(idx)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Khu vực thêm Đường Link tài liệu / bài giảng */}
                  <div className="bg-[#F4FAFA] rounded-xl border border-[#AFEEEE] p-3 space-y-2">
                    <div className="text-xs font-black text-[#007575] flex items-center gap-1.5">
                      <Link2 size={14} /> Giao đường Link (Google Drive, YouTube, Slide, Web tài liệu...)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={linkLabelInput}
                        onChange={(e) => setLinkLabelInput(e.target.value)}
                        placeholder="Tên link (VD: Slide bài giảng Chương 1)"
                        className="sm:col-span-5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:border-[#008B8B]"
                      />
                      <input
                        type="text"
                        value={linkUrlInput}
                        onChange={(e) => setLinkUrlInput(e.target.value)}
                        placeholder="https://..."
                        className="sm:col-span-5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs outline-none focus:border-[#008B8B]"
                      />
                      <button
                        type="button"
                        onClick={handleAddExternalLink}
                        className="sm:col-span-2 bg-[#008B8B] hover:bg-[#006D5B] text-white rounded-lg text-xs font-bold py-2 px-3 inline-flex items-center justify-center gap-1"
                      >
                        <Plus size={14} /> Thêm
                      </button>
                    </div>
                    {externalLinks.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {externalLinks.map((lk, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 bg-white border border-[#48D1CC] text-[#007575] text-xs font-bold px-2.5 py-1 rounded-lg"
                          >
                            <Link2 size={12} /> {lk.label}
                            <button
                              type="button"
                              onClick={() => handleRemoveExternalLink(idx)}
                              className="text-red-500 hover:text-red-700"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
                    <div className="flex-1">
                      <input
                        type="file"
                        multiple
                        ref={fileInputRef}
                        onChange={handleTeacherFileSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full px-4 py-2.5 bg-[#F4FAFA] rounded-xl text-xs font-bold text-[#367588] hover:text-[#008B8B] flex justify-center items-center gap-2 border border-[#5F9EA0]/35 hover:border-[#00CED1] transition-colors"
                      >
                        <UploadCloud size={16} /> Đính kèm mọi File (PDF, Word, Slide, Ảnh, ZIP...)
                      </button>
                    </div>
                    <div className="flex-1 flex items-center bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl px-3 py-1">
                      <Calendar className="text-[#008B8B] mr-2 shrink-0" size={16} />
                      <span className="text-xs font-bold text-[#255456] mr-2 whitespace-nowrap">Hạn nộp:</span>
                      <input
                        type="datetime-local"
                        value={newDeadline}
                        onChange={(e) => setNewDeadline(e.target.value)}
                        className="w-full bg-transparent py-1.5 text-xs outline-none text-[#255456] font-medium"
                      />
                    </div>
                    <button
                      disabled={isPosting}
                      className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-7 py-2.5 rounded-xl font-bold text-sm disabled:opacity-50 shadow-sm transition-colors whitespace-nowrap"
                    >
                      {isPosting ? 'Đang đăng...' : 'Đăng Vào Lớp'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleAssignExamToFolder} className="p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#367588] mb-1">
                        Chọn đề thi trắc nghiệm *
                      </label>
                      <select
                        required
                        value={selectedExamToAssign}
                        onChange={(e) => setSelectedExamToAssign(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm font-semibold text-[#255456] outline-none focus:border-[#008B8B]"
                      >
                        <option value="">-- Chọn đề thi đã tải lên --</option>
                        {availableExams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            [{ex.subjects?.name || 'Chung'}] {ex.title} ({ex.total_questions} câu • {ex.duration}p)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#367588] mb-1">
                        Đặt vào Thư mục của lớp
                      </label>
                      <select
                        value={assignFolderId}
                        onChange={(e) => setAssignFolderId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm font-semibold text-[#255456] outline-none focus:border-[#008B8B]"
                      >
                        <option value="">📂 Thư mục: Chung</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            📁 {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                    <div className="flex items-center bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl px-3 py-1 flex-1 max-w-md">
                      <Calendar className="text-[#008B8B] mr-2 shrink-0" size={16} />
                      <span className="text-xs font-bold text-[#255456] mr-2 whitespace-nowrap">Hạn nộp đề:</span>
                      <input
                        type="datetime-local"
                        value={assignDeadline}
                        onChange={(e) => setAssignDeadline(e.target.value)}
                        className="w-full bg-transparent py-1.5 text-xs outline-none text-[#255456]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isAssigningExam}
                      className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-sm disabled:opacity-50 transition-colors"
                    >
                      {isAssigningExam ? 'Đang giao đề...' : 'Giao Đề Vào Thư Mục'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ============================================================= */}
          {/* PHẦN 1: ĐỀ THI TRẮC NGHIỆM TRONG THƯ MỤC + XEM ĐIỂM & EXCEL   */}
          {/* ============================================================= */}
          {filteredExams.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-[#AFEEEE] p-5 space-y-3">
              <h3 className="font-black text-[#255456] text-base flex items-center gap-2">
                <FileText size={18} className="text-[#008B8B]" /> Đề Thi Trắc Nghiệm Trong Mục Này (
                {filteredExams.length})
              </h3>
              <div className="space-y-3">
                {filteredExams.map((assign) => {
                  const win = getExamWindowStatus(assign.exams);
                  const deadlinePassed =
                    Boolean(assign.deadline) && new Date(assign.deadline).getTime() < Date.now();
                  const locked = deadlinePassed || win.status === 'before' || win.status === 'after';
                  const scoreRows = buildExamScoreRows(assign);
                  const doneInClass = scoreRows.filter((r) => r.inClass && r.done);
                  const allDone = scoreRows.filter((r) => r.done);
                  const myRow = scoreRows.find(
                    (r) => currentUserId && String(r.studentId) === String(currentUserId)
                  );

                  return (
                    <div
                      key={assign.id}
                      className="p-4 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE] hover:border-[#008B8B] transition-all flex flex-col gap-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-white border border-[#AFEEEE] text-[#007575] px-2.5 py-0.5 rounded-full">
                              <Folder size={11} /> {folderNameById(assign.folder_id)}
                            </span>
                            <span className="text-[11px] font-bold bg-[#AFEEEE]/50 text-[#007575] px-2.5 py-0.5 rounded-full">
                              {assign.exams?.subjects?.name || 'Chung'}
                            </span>
                            {isTeacherOrAdmin && (
                              <span className="text-[11px] font-black bg-[#7FFFD4]/40 text-[#006D5B] px-2.5 py-0.5 rounded-full">
                                Đã làm: {doneInClass.length}/{classMembers.length} HS
                                {allDone.length > doneInClass.length
                                  ? ` (+${allDone.length - doneInClass.length} ngoài lớp)`
                                  : ''}
                              </span>
                            )}
                            {!isTeacherOrAdmin && myRow?.done && (
                              <span className="text-[11px] font-black bg-[#7FFFD4]/40 text-[#006D5B] px-2.5 py-0.5 rounded-full">
                                Đã nộp: {myRow.score} điểm
                              </span>
                            )}
                          </div>
                          <div className="font-black text-base text-[#255456]">
                            {assign.exams?.title || 'Đề thi đã bị xóa'}
                          </div>
                          <div className="text-xs text-gray-500">
                            {assign.exams?.duration} phút • {assign.exams?.total_questions} câu
                            {(assign.deadline || assign.exams?.end_time) && (
                              <span className="ml-2 font-bold text-[#008B8B]">
                                • Hạn nộp: {formatVietnamDateTime(assign.deadline || assign.exams?.end_time)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isTeacherOrAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setScoreModalAssign(assign);
                                  setScoreFilter('all');
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#006D5B] hover:bg-[#255456] text-white text-xs font-bold shadow-sm transition-colors"
                              >
                                <BarChart3 size={14} /> Bảng điểm ({allDone.length}) & Xuất Excel
                              </button>
                              <select
                                value={assign.folder_id || ''}
                                onChange={(e) => handleMoveExamToFolder(assign.id, e.target.value)}
                                className="px-2.5 py-2 bg-white border border-[#AFEEEE] rounded-xl text-xs font-bold text-[#367588] outline-none"
                                title="Chuyển sang thư mục khác"
                              >
                                <option value="">📂 Chung</option>
                                {folders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    📁 {f.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleRemoveExamAssignment(assign.id)}
                                className="p-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-500 hover:text-white transition-colors"
                                title="Gỡ đề khỏi lớp"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          ) : myRow?.done ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/result?attemptId=${myRow.attemptId}`)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7FFFD4]/40 hover:bg-[#006D5B] text-[#006D5B] hover:text-white text-xs font-bold border border-[#20B2AA]/50 transition-colors"
                            >
                              <Eye size={14} /> Xem lỗi sai & đáp án
                            </button>
                          ) : locked ? (
                            <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-50 text-red-600 text-xs font-bold">
                              <Lock size={13} /> {win.status === 'before' ? 'Chưa đến giờ mở' : 'Đã hết hạn'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate(`/quiz/${assign.exam_id}`)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold shadow-sm transition-colors"
                            >
                              <Play size={13} fill="currentColor" /> Vào làm bài
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============================================================= */}
          {/* PHẦN 2: BÀI ĐỌC, THÔNG BÁO, FILE & LINK TRONG THƯ MỤC         */}
          {/* ============================================================= */}
          {filteredPosts.length === 0 && filteredExams.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-[#5F9EA0]/50 p-14 text-center space-y-2">
              <Folder size={44} className="mx-auto text-[#5F9EA0]/45" />
              <p className="font-bold text-[#255456]">Thư mục này chưa có bài đọc, thông báo hay đề thi nào.</p>
              <p className="text-xs text-gray-500">
                {isTeacherOrAdmin
                  ? 'Hãy sử dụng khung đăng bài hoặc giao đề thi phía trên để thêm nội dung vào thư mục này!'
                  : 'Khi giáo viên đăng tài liệu hoặc giao bài mới vào thư mục này, bạn sẽ thấy ngay tại đây.'}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {filteredPosts.map((post) => {
                const mySubmission = post.post_submissions.find(
                  (s) => String(s.student_id) === String(currentUserId)
                );
                const isAssignment = post.deadline !== null;
                const isExpired = isAssignment && new Date(post.deadline) < new Date();
                const teacherFiles = parseFiles(post.file_url);
                const postLinks = parseExternalLinks(post.external_links);

                return (
                  <div
                    key={post.id}
                    className="bg-white rounded-2xl shadow-sm border border-[#AFEEEE]/80 overflow-hidden"
                  >
                    <div className="p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#AFEEEE]/50 text-[#007575] rounded-full flex items-center justify-center font-bold shrink-0">
                            <User size={20} />
                          </div>
                          <div>
                            <div className="flex items-center flex-wrap gap-2">
                              <h4 className="font-bold text-[#255456] text-sm">
                                {post.users?.full_name || 'Giáo viên'}
                              </h4>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#AFEEEE]/45 text-[#007575] px-2.5 py-0.5 rounded-full">
                                <Folder size={11} /> {folderNameById(post.folder_id)}
                              </span>
                            </div>
                            <p className="text-xs text-gray-400">
                              {new Date(post.created_at).toLocaleString('vi-VN')}
                            </p>
                          </div>
                        </div>

                        {isTeacherOrAdmin && (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={post.folder_id || ''}
                              onChange={(e) => handleMovePostToFolder(post.id, e.target.value)}
                              className="px-2.5 py-1.5 bg-[#F4FAFA] border border-[#AFEEEE] rounded-lg text-xs font-bold text-[#367588] outline-none"
                              title="Chuyển thư mục"
                            >
                              <option value="">📂 Chung</option>
                              {folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  📁 {f.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeletePost(post.id)}
                              className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                              title="Xóa bài đăng"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </div>

                      <h3 className="text-xl font-black text-[#255456] mb-2">{post.title}</h3>
                      {post.content && (
                        <p className="text-gray-700 text-sm md:text-base whitespace-pre-line mb-4 leading-relaxed">
                          {post.content}
                        </p>
                      )}

                      {/* DANH SÁCH ĐƯỜNG LINK ĐƯỢC GIAO */}
                      {postLinks.length > 0 && (
                        <div className="mb-4 space-y-2">
                          <div className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                            <Link2 size={13} /> Liên kết tài liệu ({postLinks.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {postLinks.map((lk, idx) => (
                              <a
                                key={idx}
                                href={lk.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 border border-[#48D1CC]/50 text-[#007575] font-bold text-xs transition-colors"
                              >
                                <span className="truncate flex items-center gap-2">
                                  <Link2 size={14} className="shrink-0" />
                                  <span className="truncate">{lk.label || lk.url}</span>
                                </span>
                                <ExternalLink size={14} className="shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* DANH SÁCH FILE CỦA GIÁO VIÊN (XEM TRỰC TIẾP + TẢI VỀ) */}
                      {teacherFiles.length > 0 && (
                        <div className="space-y-2 mb-4">
                          <div className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                            <FileText size={13} /> Tệp đính kèm ({teacherFiles.length})
                          </div>
                          {teacherFiles.map((file, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 p-3 bg-[#AFEEEE]/25 border border-[#48D1CC]/45 rounded-xl"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file.url)}
                                className="flex items-center gap-3 overflow-hidden text-left flex-1 group"
                              >
                                <div className="bg-[#008B8B] text-white p-2 rounded-lg shrink-0">
                                  <FileText size={16} />
                                </div>
                                <p className="font-bold text-[#255456] group-hover:text-[#008B8B] text-sm truncate">
                                  {file.name}
                                </p>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(file.url)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#AFEEEE] text-[#007575] text-xs font-bold hover:bg-[#AFEEEE]/40 inline-flex items-center gap-1"
                                >
                                  <Eye size={13} /> Xem
                                </button>
                                <a
                                  href={file.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={file.name}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Download size={13} /> Tải
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {post.deadline && (
                        <div className="inline-flex items-center gap-2 bg-red-50 text-red-600 px-3 py-1.5 rounded-lg text-xs font-bold border border-red-100">
                          <Calendar size={14} /> Hạn nộp: {new Date(post.deadline).toLocaleString('vi-VN')}
                        </div>
                      )}
                    </div>

                    {/* KHU VỰC NỘP BÀI TỰ LUẬN */}
                    {isAssignment && (
                      <div className="px-6 pb-6">
                        {isTeacherOrAdmin ? (
                          <div className="bg-[#F4FAFA] p-4 rounded-xl border border-[#AFEEEE]/70 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-bold text-[#255456] text-sm flex items-center gap-2">
                                <Upload size={16} className="text-[#008B8B]" /> Học sinh đã nộp (
                                {post.post_submissions.length}/{classMembers.length})
                              </h4>
                              <button
                                type="button"
                                onClick={() => handleExportSubmissionsExcel(post)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#006D5B] hover:bg-[#255456] text-white text-xs font-bold transition-colors"
                              >
                                <FileSpreadsheet size={14} /> Xuất Excel nộp bài
                              </button>
                            </div>
                            {post.post_submissions.length === 0 ? (
                              <p className="text-xs text-gray-500 italic">Chưa có học sinh nào nộp bài.</p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                                {post.post_submissions.map((sub) => {
                                  const studentFiles = parseFiles(sub.file_url);
                                  return (
                                    <div
                                      key={sub.id}
                                      className="bg-white p-3 rounded-xl border border-[#AFEEEE]/60 flex flex-col gap-2"
                                    >
                                      <div className="flex justify-between items-center border-b border-gray-50 pb-1.5">
                                        <p className="font-bold text-xs text-[#255456]">
                                          {sub.users?.full_name || 'Học sinh'}
                                        </p>
                                        <p className="text-[11px] text-gray-400">
                                          {new Date(sub.created_at).toLocaleString('vi-VN')}
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {studentFiles.map((sf, idx) => (
                                          <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setPreviewFile(sf.url)}
                                            className="bg-[#7FFFD4]/25 text-[#006D5B] border border-[#20B2AA]/40 px-2.5 py-1 rounded-lg text-xs font-bold hover:bg-[#7FFFD4]/45 inline-flex items-center gap-1"
                                          >
                                            <Eye size={12} /> {sf.name}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div
                            className={`border-2 border-dashed rounded-xl p-5 text-center transition-all ${
                              isExpired && !mySubmission
                                ? 'bg-red-50 border-red-200'
                                : 'bg-white border-[#5F9EA0]/50 hover:border-[#00CED1]'
                            }`}
                          >
                            {mySubmission ? (
                              <div className="bg-[#7FFFD4]/20 border border-[#20B2AA]/40 p-4 rounded-xl flex flex-col items-center">
                                <CheckCircle className="text-[#006D5B] mb-2" size={28} />
                                <p className="font-bold text-[#006D5B] text-sm">Đã nộp bài thành công!</p>
                                <p className="text-xs text-[#20B2AA] mb-3">
                                  {new Date(mySubmission.created_at).toLocaleString('vi-VN')}
                                </p>
                                <div className="flex flex-wrap justify-center gap-2 mb-3">
                                  {parseFiles(mySubmission.file_url).map((sf, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setPreviewFile(sf.url)}
                                      className="bg-white text-[#006D5B] px-3 py-1.5 rounded-lg text-xs font-bold border border-[#20B2AA]/40 hover:bg-[#AFEEEE]/30 flex items-center gap-1"
                                    >
                                      <Eye size={13} /> {sf.name}
                                    </button>
                                  ))}
                                </div>
                                {!isExpired && (
                                  <button
                                    type="button"
                                    onClick={() => handleUnsubmit(mySubmission.id)}
                                    className="bg-white text-red-600 px-3.5 py-1.5 rounded-lg text-xs font-bold border border-red-200 hover:bg-red-50 flex items-center gap-1"
                                  >
                                    <Trash2 size={13} /> Hủy nộp bài
                                  </button>
                                )}
                              </div>
                            ) : isExpired ? (
                              <div className="flex flex-col items-center py-3">
                                <AlertCircle className="text-red-500 mb-1.5" size={30} />
                                <h4 className="font-bold text-red-600">Đã hết hạn nộp bài</h4>
                              </div>
                            ) : (
                              <>
                                <UploadCloud className="mx-auto mb-2 text-[#5F9EA0]" size={34} />
                                <h4 className="font-bold text-[#255456] text-sm mb-1">Nộp bài tập của bạn</h4>
                                <p className="text-xs text-gray-500 mb-3">Chọn tối đa 5 file</p>
                                {(submitFiles[post.id] || []).length > 0 && (
                                  <div className="mb-3 space-y-1.5 text-left bg-[#F4FAFA] p-3 rounded-lg max-w-sm mx-auto">
                                    {(submitFiles[post.id] || []).map((file, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between items-center text-xs font-medium text-[#255456]"
                                      >
                                        <span className="truncate mr-2">{file.name}</span>
                                        <button
                                          type="button"
                                          onClick={() => removeStudentFile(post.id, idx)}
                                          className="text-red-400 hover:text-red-600"
                                        >
                                          <X size={14} />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <div className="flex flex-col sm:flex-row justify-center gap-2">
                                  <input
                                    type="file"
                                    multiple
                                    id={`submit-${post.id}`}
                                    className="hidden"
                                    onChange={(e) => handleStudentFileSelect(e, post.id)}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => document.getElementById(`submit-${post.id}`)?.click()}
                                    className="bg-[#AFEEEE]/35 text-[#255456] px-5 py-2 rounded-xl text-xs font-bold hover:bg-[#AFEEEE]/60 border border-[#48D1CC]/50"
                                  >
                                    Chọn File...
                                  </button>
                                  {(submitFiles[post.id] || []).length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleSubmitAssignment(post.id)}
                                      disabled={isSubmitting[post.id]}
                                      className="bg-[#008B8B] text-white px-6 py-2 rounded-xl text-xs font-bold hover:bg-[#006D5B] shadow-md"
                                    >
                                      {isSubmitting[post.id] ? 'Đang nộp...' : 'Nộp Bài Ngay'}
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* BÌNH LUẬN HỎI ĐÁP */}
                    <div className="bg-[#F4FAFA] border-t border-[#AFEEEE]/60 px-6 py-4">
                      <div className="flex items-center gap-2 text-[#367588] font-bold mb-3 text-xs">
                        <MessageSquare size={15} /> Hỏi đáp về bài này ({post.post_comments.length})
                      </div>
                      <div className="space-y-3 mb-3 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                        {post.post_comments.map((cmt) => (
                          <div key={cmt.id} className="flex gap-2.5">
                            <div className="w-7 h-7 bg-[#AFEEEE]/60 text-[#007575] rounded-full flex items-center justify-center font-bold text-xs shrink-0">
                              {cmt.users?.full_name?.charAt(0) || 'U'}
                            </div>
                            <div className="bg-white border border-[#AFEEEE]/60 px-3.5 py-2 rounded-2xl rounded-tl-none w-full shadow-xs">
                              <p className="text-xs font-bold text-[#255456] mb-0.5">
                                {cmt.users?.full_name || 'Ẩn danh'}
                                <span className="text-gray-400 font-normal ml-2">
                                  {new Date(cmt.created_at).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </p>
                              <p className="text-sm text-gray-700">{cmt.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <form onSubmit={(e) => handleSendComment(e, post.id)} className="flex items-center gap-2 relative">
                        <input
                          type="text"
                          placeholder="Viết bình luận hỏi đáp..."
                          value={commentInputs[post.id] || ''}
                          onChange={(e) =>
                            setCommentInputs({ ...commentInputs, [post.id]: e.target.value })
                          }
                          className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-full focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm pr-12"
                        />
                        <button
                          disabled={isCommenting}
                          type="submit"
                          className="absolute right-1.5 top-1.5 p-1.5 bg-[#008B8B] text-white rounded-full hover:bg-[#006D5B] transition-colors disabled:opacity-50"
                        >
                          <Send size={15} />
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* ================================================================= */}
      {/* MODAL BẢNG TỔNG ĐIỂM HỌC SINH THEO ĐỀ THI + XUẤT EXCEL (GIÁO VIÊN) */}
      {/* ================================================================= */}
      {scoreModalAssign &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 w-screen h-[100dvh] z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 md:p-6"
            style={{ height: '100dvh' }}
            onClick={() => setScoreModalAssign(null)}
          >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl border border-[#48D1CC] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] px-6 py-4 text-white flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#7FFFD4] uppercase">
                  Bảng tổng điểm • Lớp {classInfo.name} • Thư mục: {folderNameById(scoreModalAssign.folder_id)}
                </div>
                <h3 className="text-lg md:text-xl font-black mt-0.5">
                  {scoreModalAssign.exams?.title || 'Đề thi'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setScoreModalAssign(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 border-b border-[#AFEEEE]/70 bg-[#F4FAFA] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-white border border-[#AFEEEE] text-xs font-bold text-[#255456]">
                  Đã làm: <strong className="text-[#008B8B]">{modalDoneRows.length}</strong> / {modalScoreRows.length}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-white border border-[#AFEEEE] text-xs font-bold text-[#255456]">
                  Điểm TB: <strong className="text-[#006D5B]">{modalAvgScore}</strong>
                </span>
                <div className="flex bg-white rounded-xl border border-[#AFEEEE] p-0.5 text-xs font-bold">
                  {[
                    { id: 'all', label: 'Tất cả' },
                    { id: 'done', label: 'Đã nộp' },
                    { id: 'not_done', label: 'Chưa làm' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScoreFilter(tab.id)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        scoreFilter === tab.id ? 'bg-[#008B8B] text-white' : 'text-[#367588]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportExamExcel(scoreModalAssign, 'xls')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#006D5B] hover:bg-[#255456] text-white text-xs font-black shadow-sm transition-colors"
                >
                  <FileSpreadsheet size={15} /> Xuất Excel (.xls)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportExamExcel(scoreModalAssign, 'csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#AFEEEE]/40 text-[#007575] border border-[#48D1CC] text-xs font-bold transition-colors"
                >
                  <Download size={14} /> CSV
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 custom-scrollbar">
              {visibleModalRows.length === 0 ? (
                <div className="text-center py-12 text-sm text-gray-500">
                  Không có học sinh nào thuộc bộ lọc này.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F4FAFA] border-b border-[#AFEEEE]">
                    <tr>
                      <th className="p-3 font-bold text-[#255456]">#</th>
                      <th className="p-3 font-bold text-[#255456]">Học sinh</th>
                      <th className="p-3 font-bold text-[#255456] text-center">Trạng thái</th>
                      <th className="p-3 font-bold text-[#255456] text-center">Điểm số</th>
                      <th className="p-3 font-bold text-[#255456]">Thời gian nộp</th>
                      <th className="p-3 font-bold text-[#255456] text-right">Bài làm</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {visibleModalRows.map((row, idx) => (
                      <tr key={row.studentId} className="hover:bg-[#F4FAFA]/70">
                        <td className="p-3 font-bold text-[#5F9EA0]">{idx + 1}</td>
                        <td className="p-3">
                          <div className="font-bold text-[#255456]">{row.fullName}</div>
                          <div className="text-xs text-gray-400">
                            {row.contact} {!row.inClass && '• (Ngoài danh sách lớp)'}
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                              row.done
                                ? 'bg-[#7FFFD4]/35 text-[#006D5B]'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {row.done ? 'Đã nộp' : 'Chưa làm'}
                          </span>
                        </td>
                        <td className="p-3 text-center font-black text-lg text-[#008B8B]">
                          {row.done ? row.score : '—'}
                        </td>
                        <td className="p-3 text-xs text-gray-500">
                          {row.submittedAt ? formatVietnamDateTime(row.submittedAt) : '—'}
                        </td>
                        <td className="p-3 text-right">
                          {row.attemptId ? (
                            <Link
                              to={`/result?attemptId=${row.attemptId}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors"
                            >
                              <Eye size={13} /> Xem lỗi sai
                            </Link>
                          ) : (
                            <span className="text-xs text-gray-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* MODAL MÃ QR MỜI VÀO LỚP */}
      {showQrModal && classInfo && (
        <ClassQrModal classInfo={classInfo} onClose={() => setShowQrModal(false)} />
      )}

      {/* MODAL XEM TRỰC TIẾP TÀI LIỆU / ẢNH */}
      {previewFile &&
        (/(?:data:image\/|\.(?:jpeg|jpg|gif|png|webp|svg)(?:\?.*)?$)/i.test(String(previewFile)) ? (
          <ImageLightboxModal
            src={previewFile}
            alt="Ảnh tài liệu lớp học"
            onClose={() => setPreviewFile(null)}
          />
        ) : typeof document !== 'undefined' ? (
          createPortal(
            <div
              onClick={() => setPreviewFile(null)}
              className="fixed inset-0 w-screen h-[100dvh] z-[130] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
              style={{ height: '100dvh' }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white w-full max-w-5xl rounded-3xl overflow-hidden shadow-2xl flex flex-col h-[90dvh]"
              >
                <div className="flex justify-between items-center p-4 border-b border-[#AFEEEE]/60 bg-[#F4FAFA]">
                  <h3 className="font-bold text-[#255456] flex items-center gap-2">
                    <Eye className="text-[#008B8B]" /> Xem trước tài liệu
                  </h3>
                  <div className="flex items-center gap-3">
                    <a
                      href={previewFile}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-bold text-[#008B8B] hover:underline"
                    >
                      Tải xuống
                    </a>
                    <button
                      onClick={() => setPreviewFile(null)}
                      className="p-2 bg-gray-200 hover:bg-red-500 hover:text-white rounded-full"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>
                <div className="p-4 bg-gray-100 flex-1 overflow-auto flex items-center justify-center">
                  {renderFileViewer(previewFile)}
                </div>
              </div>
            </div>,
            document.body
          )
        ) : null)}
    </div>
  );
}
