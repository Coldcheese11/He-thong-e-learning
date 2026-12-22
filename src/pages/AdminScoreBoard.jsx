import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import {
  Search,
  Download,
  UserCheck,
  UserX,
  Loader2,
  Calendar,
  Clock,
  Eye,
  Filter,
  Users,
  Folder,
  FileSpreadsheet,
  FileText,
  BarChart3,
  BookOpen,
  ArrowLeft,
  Award,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Layers,
  Radio,
  BellRing,
  BellOff,
  RefreshCw,
  History,
  Timer,
} from 'lucide-react';
import { fetchFoldersByClassIds } from '../utils/classFolderSync';
import { exportTableToExcel, exportTableToCsv } from '../utils/excelExport';
import GradeClassFolderExplorer from '../components/GradeClassFolderExplorer';
import AttemptHistoryModal from '../components/AttemptHistoryModal';
import {
  CLASSES_UPDATED_EVENT,
  GRADE_BUCKETS,
  getClassGradeId,
  getExamGradeId,
  getGradeLabel,
} from '../utils/gradeHierarchy';
import {
  LIVE_SUBMISSION_DOM_EVENT,
  formatDurationVN,
  formatTimeDeltaVN,
  getDesktopNotificationPermission,
  getLiveExamWindowInfo,
  isDesktopAlertEnabled,
  isDesktopNotificationSupported,
  requestDesktopNotificationPermission,
  setDesktopAlertEnabled,
} from '../utils/liveExamMonitor';

function formatFullDateTime(dateString) {
  if (!dateString) return 'Chưa có';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return 'Chưa có';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatTimeOnly(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDateOnly(dateString) {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function classifyScore(score) {
  if (score === null || score === undefined || score === '') {
    return { label: 'Chưa chấm', cls: 'bg-gray-100 text-gray-500' };
  }
  const num = Number(score);
  if (num >= 8) return { label: 'Giỏi', cls: 'bg-[#7FFFD4]/40 text-[#006D5B]' };
  if (num >= 6.5) return { label: 'Khá', cls: 'bg-[#AFEEEE]/55 text-[#007575]' };
  if (num >= 5) return { label: 'Trung bình', cls: 'bg-amber-50 text-amber-700 border border-amber-200' };
  return { label: 'Cần cố gắng', cls: 'bg-red-50 text-red-600 border border-red-200' };
}

export default function AdminScoreBoard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [attempts, setAttempts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [classMembers, setClassMembers] = useState([]);
  const [classFolders, setClassFolders] = useState([]);
  const [examAssignments, setExamAssignments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Chế độ xem: 'live' (Theo dõi giờ kiểm tra) | 'by_exam' (Đề theo thư mục Khối->Lớp->Thư mục) | 'list' (Lịch sử làm bài)
  const initialTab = searchParams.get('tab');
  const [viewMode, setViewMode] = useState(
    initialTab === 'live' || initialTab === 'list' ? initialTab : 'by_exam'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('all'); // 'all' | '10' | '11' | '12' | 'other'
  const [selectedClassId, setSelectedClassId] = useState('all'); // 'all' | classId | 'unassigned'
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [selectedFolderId, setSelectedFolderId] = useState('all');
  const [selectedExamId, setSelectedExamId] = useState('all');

  // Theo dõi giờ kiểm tra trực tiếp + Thông báo lên máy
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [liveExamId, setLiveExamId] = useState(() => searchParams.get('examId') || null);
  const [liveSortMode, setLiveSortMode] = useState('earliest'); // 'earliest' | 'latest' | 'score'
  const [desktopAlertOn, setDesktopAlertOn] = useState(
    () => getDesktopNotificationPermission() === 'granted' && isDesktopAlertEnabled()
  );

  // Khi giáo viên bấm vào 1 đề đã giao để xem tổng kết đầy đủ
  const [openedExamId, setOpenedExamId] = useState(() =>
    searchParams.get('tab') === 'live' ? null : searchParams.get('examId') || null
  );
  const [detailClassTab, setDetailClassTab] = useState('all'); // 'all' | classId | 'guest'
  const [detailStatusFilter, setDetailStatusFilter] = useState('all'); // 'all' | 'submitted' | 'not_done' | 'late'
  const [detailSortMode, setDetailSortMode] = useState('earliest'); // 'earliest' | 'latest' | 'score'
  const [detailSearch, setDetailSearch] = useState('');

  // Modal xem lịch sử bài làm chi tiết ngay trong Quản lý Điểm số
  const [historyModalData, setHistoryModalData] = useState(null); // { attempt, allAttemptsOfStudent, submissionRank, totalSubmissionsInExam }

  // Đồng bộ URL query khi bấm từ thông báo trực tiếp
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const examParam = searchParams.get('examId');
    if (tabParam === 'live') {
      setViewMode('live');
      setOpenedExamId(null);
      if (examParam) setLiveExamId(examParam);
    } else if (tabParam === 'list') {
      setViewMode('list');
      setOpenedExamId(null);
    } else if (examParam) {
      setOpenedExamId(examParam);
    }
  }, [searchParams]);

  // Đồng hồ thực 1 giây khi đang ở chế độ Theo dõi giờ kiểm tra
  useEffect(() => {
    if (viewMode !== 'live') return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [viewMode]);

  useEffect(() => {
    const syncAlertPref = () =>
      setDesktopAlertOn(getDesktopNotificationPermission() === 'granted' && isDesktopAlertEnabled());
    window.addEventListener('onl-desktop-alert-pref-changed', syncAlertPref);
    return () => window.removeEventListener('onl-desktop-alert-pref-changed', syncAlertPref);
  }, []);

  const handleToggleDesktopAlert = async () => {
    if (!isDesktopNotificationSupported()) {
      alert('Trình duyệt hiện tại không hỗ trợ thông báo đẩy lên máy tính.');
      return;
    }
    if (desktopAlertOn) {
      setDesktopAlertEnabled(false);
      setDesktopAlertOn(false);
      return;
    }
    const perm = await requestDesktopNotificationPermission();
    if (perm === 'granted') {
      setDesktopAlertOn(true);
      try {
        new window.Notification('🔔 Đã bật thông báo nộp bài lên máy!', {
          body: 'Mỗi khi có học sinh nộp bài kiểm tra, thông báo sẽ hiện ngay lên màn hình máy tính.',
        });
      } catch {
        // ignore
      }
    } else if (perm === 'denied') {
      alert('Trình duyệt đang chặn thông báo. Bấm biểu tượng ổ khóa trên thanh địa chỉ và chọn Cho phép (Allow) thông báo nhé!');
    }
  };

  const fetchAll = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const teacherId = localStorage.getItem('user_id');
      const role = localStorage.getItem('user_role');

      let classQuery = supabase.from('classes').select('*').order('created_at', { ascending: false });
      if (teacherId && role !== 'super_admin') {
        classQuery = classQuery.eq('teacher_id', teacherId);
      }

      const [attRes, clsRes, subRes] = await Promise.all([
        supabase
          .from('student_attempts')
          .select(
            `
            id, exam_id, student_id, total_score, end_time, status, answers_json,
            exams ( id, title, grade, duration, total_questions, start_time, end_time, subject_id, subjects(id, name) ),
            users ( id, full_name, email, phone_number )
          `
          )
          .order('end_time', { ascending: false }),
        classQuery,
        supabase.from('subjects').select('*').order('name'),
      ]);

      let attemptsData = attRes.data || [];
      if (attRes.error) {
        const fallbackAtt = await supabase
          .from('student_attempts')
          .select(
            `
            id, exam_id, student_id, total_score, end_time, status,
            exams ( id, title, grade, duration, total_questions, start_time, end_time, subject_id, subjects(id, name) ),
            users ( id, full_name, email, phone_number )
          `
          )
          .order('end_time', { ascending: false });
        if (fallbackAtt.error) throw fallbackAtt.error;
        attemptsData = fallbackAtt.data || [];
      }

      const clsList = clsRes.data || [];
      setAttempts(attemptsData);
      setClasses(clsList);
      setSubjects(subRes.data || []);

      // Tải danh sách đề đã giao cho lớp (fallback nếu cột folder_id / assigned_at chưa có)
      let assignQuery = supabase
        .from('exam_assignments')
        .select(
          `
          id, class_id, exam_id, folder_id, deadline, assigned_at,
          exams ( id, title, grade, duration, total_questions, start_time, end_time, subject_id, subjects(id, name) ),
          classes ( id, name, invite_code )
        `
        )
        .order('assigned_at', { ascending: false });

      let { data: assignData, error: assignErr } = await assignQuery;
      if (assignErr) {
        const fallback = await supabase
          .from('exam_assignments')
          .select(
            `
            id, class_id, exam_id, deadline,
            exams ( id, title, grade, duration, total_questions, start_time, end_time, subject_id, subjects(id, name) ),
            classes ( id, name, invite_code )
          `
          );
        assignData = fallback.data || [];
      }

      const classIdSet = new Set(clsList.map((c) => String(c.id)));
      const scopedAssignments =
        role === 'super_admin' || classIdSet.size === 0
          ? assignData || []
          : (assignData || []).filter((a) => classIdSet.has(String(a.class_id)));
      setExamAssignments(scopedAssignments);

      const classIds = clsList.map((c) => c.id);
      if (classIds.length > 0) {
        const [{ data: memData }, folderRes] = await Promise.all([
          supabase
            .from('class_members')
            .select('id, class_id, student_id, joined_at, users(id, full_name, email, phone_number)')
            .in('class_id', classIds),
          fetchFoldersByClassIds(classIds),
        ]);
        setClassMembers(memData || []);
        setClassFolders(folderRes.folders || []);
      }
    } catch (error) {
      console.error('Lỗi lấy bảng điểm:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  // Tự động cập nhật ngay lập tức khi có học sinh vừa nộp bài hoặc giáo viên vừa thêm/sửa/xóa lớp
  useEffect(() => {
    const onLiveSub = () => fetchAll(true);
    window.addEventListener(LIVE_SUBMISSION_DOM_EVENT, onLiveSub);
    window.addEventListener(CLASSES_UPDATED_EVENT, onLiveSub);
    let pollTimer = null;
    if (viewMode === 'live') {
      pollTimer = setInterval(() => fetchAll(true), 15000);
    }
    return () => {
      window.removeEventListener(LIVE_SUBMISSION_DOM_EVENT, onLiveSub);
      window.removeEventListener(CLASSES_UPDATED_EVENT, onLiveSub);
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [fetchAll, viewMode]);

  // Bản đồ học sinh -> danh sách lớp đang theo học
  const classesByStudentId = useMemo(() => {
    const classMap = new Map(classes.map((c) => [String(c.id), c]));
    const map = new Map();
    for (const m of classMembers) {
      const sid = String(m.student_id);
      const cls = classMap.get(String(m.class_id));
      if (!cls) continue;
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid).push(cls);
    }
    return map;
  }, [classes, classMembers]);

  // Bản đồ lớp -> danh sách thành viên (học sinh)
  const membersByClassId = useMemo(() => {
    const map = new Map();
    for (const m of classMembers) {
      const cid = String(m.class_id);
      if (!map.has(cid)) map.set(cid, []);
      map.get(cid).push(m);
    }
    return map;
  }, [classMembers]);

  const folderNameById = useMemo(() => {
    const map = new Map();
    for (const f of classFolders) {
      map.set(String(f.id), f.name);
    }
    return map;
  }, [classFolders]);

  const foldersInSelectedClass = useMemo(() => {
    if (selectedClassId === 'all' || selectedClassId === 'unassigned') return [];
    return classFolders.filter((f) => String(f.class_id) === String(selectedClassId));
  }, [classFolders, selectedClassId]);

  // Danh sách lớp thuộc Khối đang chọn (Cấp 2)
  const classesInSelectedGrade = useMemo(() => {
    if (selectedGrade === 'all') return classes;
    return classes.filter((cls) => getClassGradeId(cls) === selectedGrade);
  }, [classes, selectedGrade]);

  // Bản đồ thứ tự nộp bài theo thời gian (#1 nộp sớm nhất -> #N nộp sau cùng) cho từng đề thi
  const submissionOrderByAttemptId = useMemo(() => {
    const byExam = new Map();
    for (const att of attempts) {
      const eid = String(att.exam_id || '');
      if (!byExam.has(eid)) byExam.set(eid, []);
      byExam.get(eid).push(att);
    }
    const orderMap = new Map();
    for (const [, list] of byExam.entries()) {
      const sorted = [...list].sort(
        (a, b) => new Date(a.end_time || 0).getTime() - new Date(b.end_time || 0).getTime()
      );
      const firstMs = sorted[0]?.end_time ? new Date(sorted[0].end_time).getTime() : null;
      sorted.forEach((att, idx) => {
        const curMs = att.end_time ? new Date(att.end_time).getTime() : null;
        const deltaMs = firstMs && curMs ? Math.max(0, curMs - firstMs) : 0;
        orderMap.set(att.id, {
          rank: idx + 1,
          total: sorted.length,
          deltaMs,
        });
      });
    }
    return orderMap;
  }, [attempts]);

  const openAttemptHistory = useCallback(
    (attemptObj, overrideClassName = '') => {
      if (!attemptObj) return;
      const sameStudentAttempts = attempts
        .filter(
          (a) =>
            String(a.exam_id) === String(attemptObj.exam_id) &&
            String(a.student_id) === String(attemptObj.student_id)
        )
        .sort((a, b) => new Date(a.end_time || 0) - new Date(b.end_time || 0));
      const orderInfo = submissionOrderByAttemptId.get(attemptObj.id);
      const sClasses = classesByStudentId.get(String(attemptObj.student_id)) || [];
      const resolvedClassName =
        overrideClassName ||
        (sClasses.length > 0 ? sClasses.map((c) => c.name).join(', ') : attemptObj.answers_json?.className || 'Tự do');

      setHistoryModalData({
        attempt: { ...attemptObj, _className: resolvedClassName },
        allAttemptsOfStudent: sameStudentAttempts.map((a) => ({ ...a, _className: resolvedClassName })),
        submissionRank: orderInfo?.rank || null,
        totalSubmissionsInExam: orderInfo?.total || null,
      });
    },
    [attempts, submissionOrderByAttemptId, classesByStudentId]
  );

  // =========================================================================
  // GOM TỔNG HỢP THEO TỪNG ĐỀ ĐÃ GIAO / KỲ KIỂM TRA
  // =========================================================================
  const examSummaries = useMemo(() => {
    const map = new Map();

    const ensureEntry = (examObj, fallbackId) => {
      const eid = String(examObj?.id || fallbackId);
      if (!map.has(eid)) {
        map.set(eid, {
          examId: eid,
          examTitle: examObj?.title || 'Đề thi đã bị xóa',
          subjectId: examObj?.subjects?.id || examObj?.subject_id || '',
          subjectName: examObj?.subjects?.name || 'Môn chung',
          grade: examObj?.grade || '',
          duration: examObj?.duration || 45,
          totalQuestions: examObj?.total_questions || 0,
          examStartTime: examObj?.start_time || null,
          examEndTime: examObj?.end_time || null,
          assignments: [],
          attempts: [],
        });
      }
      return map.get(eid);
    };

    for (const a of examAssignments) {
      if (!a.exam_id) continue;
      const entry = ensureEntry(a.exams, a.exam_id);
      entry.assignments.push(a);
    }

    for (const att of attempts) {
      if (!att.exam_id) continue;
      const entry = ensureEntry(att.exams, att.exam_id);
      entry.attempts.push(att);
    }

    return Array.from(map.values())
      .map((entry) => {
        const assignedClassIds = new Set(entry.assignments.map((a) => String(a.class_id)));
        const assignedClasses = entry.assignments.map((a) => ({
          assignmentId: a.id,
          classId: String(a.class_id),
          className: a.classes?.name || classes.find((c) => String(c.id) === String(a.class_id))?.name || 'Lớp học',
          folderId: a.folder_id || null,
          folderName: a.folder_id ? folderNameById.get(String(a.folder_id)) || 'Thư mục' : 'Chung',
          deadline: a.deadline || entry.examEndTime || null,
          assignedAt: a.assigned_at || null,
        }));

        // Sĩ số tổng các lớp được giao
        const uniqueAssignedStudents = new Set();
        for (const cid of assignedClassIds) {
          for (const m of membersByClassId.get(cid) || []) {
            uniqueAssignedStudents.add(String(m.student_id));
          }
        }
        const submittedAssignedStudents = new Set(
          entry.attempts
            .filter((att) => uniqueAssignedStudents.has(String(att.student_id)))
            .map((att) => String(att.student_id))
        );

        const scores = entry.attempts.map((r) => Number(r.total_score || 0));
        const avg =
          scores.length > 0
            ? (scores.reduce((acc, s) => acc + s, 0) / scores.length).toFixed(2)
            : '0.00';
        const max = scores.length > 0 ? Math.max(...scores).toFixed(2) : '—';
        const min = scores.length > 0 ? Math.min(...scores).toFixed(2) : '—';

        const latestAttemptTime = entry.attempts[0]?.end_time || null;
        const latestAssignedAt =
          entry.assignments
            .map((a) => a.assigned_at)
            .filter(Boolean)
            .sort((a, b) => new Date(b) - new Date(a))[0] || null;
        const nearestDeadline =
          entry.assignments
            .map((a) => a.deadline)
            .filter(Boolean)
            .sort((a, b) => new Date(a) - new Date(b))[0] || entry.examEndTime || null;

        const assignedClassObjects = assignedClasses.map((ac) => ({
          id: ac.classId,
          name: ac.className,
        }));
        const gradeId = getExamGradeId(
          { grade: entry.grade, title: entry.examTitle },
          assignedClassObjects
        );

        return {
          ...entry,
          gradeId,
          gradeLabel: getGradeLabel(gradeId),
          assignedClasses,
          totalAssignedStudents: uniqueAssignedStudents.size,
          submittedAssignedCount: submittedAssignedStudents.size,
          totalAttempts: entry.attempts.length,
          avg,
          max,
          min,
          latestAttemptTime,
          latestAssignedAt,
          nearestDeadline,
        };
      })
      .sort((a, b) => {
        const tA = new Date(a.latestAttemptTime || a.latestAssignedAt || 0).getTime();
        const tB = new Date(b.latestAttemptTime || b.latestAssignedAt || 0).getTime();
        return tB - tA;
      });
  }, [examAssignments, attempts, classes, membersByClassId, folderNameById]);

  // Đếm số đề cho cây thư mục 3 tầng: Khối -> Lớp -> Thư mục
  const folderExplorerStats = useMemo(() => {
    const gradeCounts = { all: examSummaries.length, '10': 0, '11': 0, '12': 0, other: 0 };
    const classCounts = {};
    let unassignedClassCount = 0;

    for (const ex of examSummaries) {
      gradeCounts[ex.gradeId] = (gradeCounts[ex.gradeId] || 0) + 1;
      if (ex.assignedClasses.length === 0) {
        if (selectedGrade === 'all' || ex.gradeId === selectedGrade) {
          unassignedClassCount += 1;
        }
      } else {
        for (const ac of ex.assignedClasses) {
          classCounts[String(ac.classId)] = (classCounts[String(ac.classId)] || 0) + 1;
        }
      }
    }

    const folderCounts = { general: 0 };
    if (selectedClassId !== 'all' && selectedClassId !== 'unassigned') {
      for (const ex of examSummaries) {
        for (const ac of ex.assignedClasses) {
          if (String(ac.classId) !== String(selectedClassId)) continue;
          if (!ac.folderId) folderCounts.general += 1;
          else folderCounts[String(ac.folderId)] = (folderCounts[String(ac.folderId)] || 0) + 1;
        }
      }
    }

    return { gradeCounts, classCounts, unassignedClassCount, folderCounts };
  }, [examSummaries, selectedGrade, selectedClassId]);

  const examOptions = useMemo(
    () => examSummaries.map((e) => ({ id: e.examId, title: e.examTitle })),
    [examSummaries]
  );

  // Lọc danh sách Đề đã giao / Kỳ kiểm tra theo Khối -> Lớp -> Thư mục -> Môn -> Tìm kiếm
  const filteredExamSummaries = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    return examSummaries.filter((item) => {
      if (selectedGrade !== 'all') {
        const matchGradeDirect = item.gradeId === selectedGrade;
        const matchGradeByClass = item.assignedClasses.some(
          (ac) => getClassGradeId({ id: ac.classId, name: ac.className }) === selectedGrade
        );
        if (!matchGradeDirect && !matchGradeByClass) return false;
      }
      if (selectedSubjectId !== 'all' && String(item.subjectId) !== String(selectedSubjectId)) {
        return false;
      }
      if (selectedExamId !== 'all' && String(item.examId) !== String(selectedExamId)) {
        return false;
      }
      if (selectedClassId === 'unassigned') {
        if (item.assignedClasses.length > 0) return false;
      } else if (selectedClassId !== 'all') {
        const hasAssigned = item.assignedClasses.some(
          (c) => String(c.classId) === String(selectedClassId)
        );
        const hasAttemptFromClass = item.attempts.some((att) =>
          (classesByStudentId.get(String(att.student_id)) || []).some(
            (c) => String(c.id) === String(selectedClassId)
          )
        );
        if (!hasAssigned && !hasAttemptFromClass) return false;

        if (selectedFolderId !== 'all') {
          const matchFolder = item.assignedClasses.some(
            (c) =>
              String(c.classId) === String(selectedClassId) &&
              (selectedFolderId === 'general'
                ? !c.folderId
                : String(c.folderId) === String(selectedFolderId))
          );
          if (!matchFolder) return false;
        }
      }
      if (kw) {
        const hitTitle = item.examTitle.toLowerCase().includes(kw);
        const hitSubject = item.subjectName.toLowerCase().includes(kw);
        const hitClass = item.assignedClasses.some((c) => c.className.toLowerCase().includes(kw));
        const hitStudent = item.attempts.some(
          (att) =>
            (att.users?.full_name || '').toLowerCase().includes(kw) ||
            (att.users?.email || '').toLowerCase().includes(kw)
        );
        if (!hitTitle && !hitSubject && !hitClass && !hitStudent) return false;
      }
      return true;
    });
  }, [
    examSummaries,
    selectedGrade,
    selectedSubjectId,
    selectedExamId,
    selectedClassId,
    selectedFolderId,
    searchTerm,
    classesByStudentId,
  ]);

  // Lọc danh sách lượt nộp lịch sử (Tab 3) theo Khối -> Lớp -> Thư mục -> Môn -> Đề
  const filteredAttempts = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    let allowedExamIdsByFolder = null;
    if (selectedClassId !== 'all' && selectedClassId !== 'unassigned' && selectedFolderId !== 'all') {
      allowedExamIdsByFolder = new Set(
        examAssignments
          .filter(
            (ea) =>
              String(ea.class_id) === String(selectedClassId) &&
              (selectedFolderId === 'general'
                ? !ea.folder_id
                : String(ea.folder_id) === String(selectedFolderId))
          )
          .map((ea) => String(ea.exam_id))
      );
    }

    return attempts.filter((item) => {
      const studentClasses = classesByStudentId.get(String(item.student_id)) || [];
      if (selectedGrade !== 'all') {
        const examG = getExamGradeId(item.exams, studentClasses);
        const matchClsGrade = studentClasses.some((c) => getClassGradeId(c) === selectedGrade);
        if (examG !== selectedGrade && !matchClsGrade) return false;
      }
      if (selectedClassId === 'unassigned') {
        if (studentClasses.length > 0) return false;
      } else if (selectedClassId !== 'all') {
        const inSelected = studentClasses.some((c) => String(c.id) === String(selectedClassId));
        if (!inSelected) return false;
      }
      if (allowedExamIdsByFolder && !allowedExamIdsByFolder.has(String(item.exam_id))) {
        return false;
      }
      if (
        selectedSubjectId !== 'all' &&
        String(item.exams?.subjects?.id || item.exams?.subject_id || '') !==
          String(selectedSubjectId)
      ) {
        return false;
      }
      if (selectedExamId !== 'all' && String(item.exam_id) !== String(selectedExamId)) {
        return false;
      }
      if (kw) {
        const hitName = (item.users?.full_name || '').toLowerCase().includes(kw);
        const hitEmail = (item.users?.email || '').toLowerCase().includes(kw);
        const hitExam = (item.exams?.title || '').toLowerCase().includes(kw);
        const hitSub = (item.exams?.subjects?.name || '').toLowerCase().includes(kw);
        const hitClass = studentClasses.some((c) => c.name.toLowerCase().includes(kw));
        if (!hitName && !hitEmail && !hitExam && !hitSub && !hitClass) return false;
      }
      return true;
    });
  }, [
    attempts,
    classesByStudentId,
    examAssignments,
    selectedGrade,
    selectedClassId,
    selectedFolderId,
    selectedSubjectId,
    selectedExamId,
    searchTerm,
  ]);

  // Danh sách các bài kiểm tra cho Tab "🔴 Theo Dõi Giờ Kiểm Tra" (ưu tiên bài ĐANG THI lên đầu!)
  const liveExamCards = useMemo(() => {
    const priority = { live: 0, upcoming: 1, open: 2, ended: 3 };
    return filteredExamSummaries
      .map((ex) => ({
        ...ex,
        windowInfo: getLiveExamWindowInfo(ex, nowMs),
      }))
      .sort((a, b) => {
        const pDiff = (priority[a.windowInfo.phase] ?? 9) - (priority[b.windowInfo.phase] ?? 9);
        if (pDiff !== 0) return pDiff;
        const tA = new Date(a.latestAttemptTime || a.latestAssignedAt || 0).getTime();
        const tB = new Date(b.latestAttemptTime || b.latestAssignedAt || 0).getTime();
        return tB - tA;
      });
  }, [filteredExamSummaries, nowMs]);

  const activeLiveExam = useMemo(() => {
    if (liveExamCards.length === 0) return null;
    if (liveExamId) {
      const found = liveExamCards.find((c) => String(c.examId) === String(liveExamId));
      if (found) return found;
    }
    return liveExamCards[0];
  }, [liveExamCards, liveExamId]);

  const liveMonitorTimeline = useMemo(() => {
    if (!activeLiveExam) return { submittedRows: [], pendingStudents: [] };

    const chrono = [...activeLiveExam.attempts].sort(
      (a, b) => new Date(a.end_time || 0).getTime() - new Date(b.end_time || 0).getTime()
    );
    const firstMs = chrono[0]?.end_time ? new Date(chrono[0].end_time).getTime() : null;
    const deadlineMs = activeLiveExam.nearestDeadline
      ? new Date(activeLiveExam.nearestDeadline).getTime()
      : null;

    const submittedRows = chrono.map((att, idx) => {
      const meta = att.answers_json || {};
      const sid = att.student_id ? String(att.student_id) : String(meta.guestId || `guest-att-${att.id}`);
      const sClasses = att.student_id ? classesByStudentId.get(String(att.student_id)) || [] : [];
      const className =
        sClasses.length > 0 ? sClasses.map((c) => c.name).join(', ') : meta.className || 'Tự do';
      const schoolName = meta.schoolName || att.users?.school_name || '';
      const baseContact = att.users?.email || att.users?.phone_number || '';
      const displayContact = [schoolName ? `Trường: ${schoolName}` : '', baseContact]
        .filter(Boolean)
        .join(' • ') || '—';
      const endMs = att.end_time ? new Date(att.end_time).getTime() : null;
      const startMs = meta.startedAt ? new Date(meta.startedAt).getTime() : null;
      const durationSeconds =
        meta.durationSeconds ??
        (startMs && endMs ? Math.max(0, Math.round((endMs - startMs) / 1000)) : null);
      const isLate = Boolean(meta.isLate || (deadlineMs && endMs && endMs > deadlineMs));

      return {
        attempt: att,
        attemptId: att.id,
        rank: idx + 1,
        deltaMs: firstMs && endMs ? Math.max(0, endMs - firstMs) : 0,
        studentId: sid,
        studentName: att.users?.full_name || meta.studentName || 'Học sinh ẩn danh',
        contact: displayContact,
        schoolName,
        className,
        gradeLabel: activeLiveExam.gradeLabel,
        subjectName: activeLiveExam.subjectName,
        startedAt: meta.startedAt || null,
        submittedAt: att.end_time,
        durationSeconds,
        score: Number(att.total_score ?? 0),
        isLate,
        violations: Number(meta.violations || 0),
      };
    });

    const sortedRows = [...submittedRows];
    if (liveSortMode === 'latest') {
      sortedRows.sort((a, b) => b.rank - a.rank);
    } else if (liveSortMode === 'score') {
      sortedRows.sort((a, b) => b.score - a.score || a.rank - b.rank);
    }

    // Học sinh thuộc các lớp được giao đề nhưng CHƯA NỘP bài
    const submittedIds = new Set(submittedRows.map((r) => r.studentId));
    const pendingStudents = [];
    const seenPending = new Set();
    for (const ac of activeLiveExam.assignedClasses) {
      for (const m of membersByClassId.get(String(ac.classId)) || []) {
        const sid = String(m.student_id);
        if (submittedIds.has(sid) || seenPending.has(sid)) continue;
        seenPending.add(sid);
        pendingStudents.push({
          studentId: sid,
          studentName: m.users?.full_name || 'Học sinh chưa cập nhật tên',
          contact: m.users?.email || m.users?.phone_number || '—',
          className: ac.className,
        });
      }
    }

    return { submittedRows: sortedRows, pendingStudents };
  }, [activeLiveExam, classesByStudentId, membersByClassId, liveSortMode]);

  // =========================================================================
  // TỔNG KẾT CHI TIẾT KHI BẤM VÀO 1 ĐỀ ĐÃ GIAO (CHIA THEO TỪNG LỚP)
  // =========================================================================
  const openedExam = useMemo(
    () => examSummaries.find((e) => String(e.examId) === String(openedExamId)) || null,
    [examSummaries, openedExamId]
  );

  const openedExamSections = useMemo(() => {
    if (!openedExam) return [];

    // Đếm số lượt làm của từng học sinh trong đề này (để đánh dấu Lần 1, Lần 2...)
    const attemptsByStudent = new Map();
    const chronoAttempts = [...openedExam.attempts].sort(
      (a, b) => new Date(a.end_time || 0) - new Date(b.end_time || 0)
    );
    const attemptOrderMap = new Map();
    for (const att of chronoAttempts) {
      const sid = att.student_id
        ? String(att.student_id)
        : String(att.answers_json?.guestId || `guest-att-${att.id}`);
      const count = (attemptsByStudent.get(sid) || 0) + 1;
      attemptsByStudent.set(sid, count);
      attemptOrderMap.set(att.id, count);
    }

    const buildSection = ({ key, className, folderName, deadline, assignedAt, memberList, sectionAttempts }) => {
      const deadlineMs = deadline ? new Date(deadline).getTime() : null;
      const rows = [];
      const submittedStudentIds = new Set();

      // 1. Mọi lượt đã nộp thuộc lớp/nhóm này (mới nhất lên đầu)
      for (const att of sectionAttempts) {
        const meta = att.answers_json || {};
        const sid = att.student_id
          ? String(att.student_id)
          : String(meta.guestId || `guest-att-${att.id}`);
        submittedStudentIds.add(sid);
        const submitMs = att.end_time ? new Date(att.end_time).getTime() : null;
        const isLate = Boolean(deadlineMs && submitMs && submitMs > deadlineMs);
        const orderInfo = submissionOrderByAttemptId.get(att.id);
        const startMs = meta.startedAt ? new Date(meta.startedAt).getTime() : null;
        const durationSeconds =
          meta.durationSeconds ??
          (startMs && submitMs ? Math.max(0, Math.round((submitMs - startMs) / 1000)) : null);
        const schoolName = meta.schoolName || att.users?.school_name || '';
        const baseContact = att.users?.email || att.users?.phone_number || '';
        const displayContact = [schoolName ? `Trường: ${schoolName}` : '', baseContact]
          .filter(Boolean)
          .join(' • ') || '—';
        rows.push({
          rowKey: `att-${att.id}`,
          attemptId: att.id,
          attemptObj: att,
          studentId: sid,
          studentName: att.users?.full_name || meta.studentName || 'Học sinh ẩn danh',
          contact: displayContact,
          schoolName,
          className: className === 'Tự do / Khách ngoài' && meta.className ? meta.className : className,
          subjectName: openedExam.subjectName,
          examTitle: openedExam.examTitle,
          score: Number(att.total_score ?? 0),
          startedAt: meta.startedAt || null,
          submittedAt: att.end_time,
          durationSeconds,
          submissionRank: orderInfo?.rank || null,
          deltaMs: orderInfo?.deltaMs ?? 0,
          status: 'submitted',
          isLate,
          attemptNumber: attemptOrderMap.get(att.id) || 1,
          totalAttemptsOfStudent: attemptsByStudent.get(sid) || 1,
        });
      }

      // 2. Học sinh trong lớp chưa làm bài
      for (const m of memberList || []) {
        const sid = String(m.student_id);
        if (submittedStudentIds.has(sid)) continue;
        rows.push({
          rowKey: `notdone-${key}-${sid}`,
          attemptId: null,
          studentId: sid,
          studentName: m.users?.full_name || 'Học sinh chưa cập nhật tên',
          contact: m.users?.email || m.users?.phone_number || '—',
          className,
          subjectName: openedExam.subjectName,
          examTitle: openedExam.examTitle,
          score: null,
          submittedAt: null,
          status: 'not_done',
          isLate: false,
          attemptNumber: 0,
          totalAttemptsOfStudent: 0,
        });
      }

      const submittedRows = rows.filter((r) => r.status === 'submitted');
      const scores = submittedRows.map((r) => r.score);
      const avg =
        scores.length > 0
          ? (scores.reduce((acc, s) => acc + s, 0) / scores.length).toFixed(2)
          : '0.00';

      return {
        key,
        className,
        folderName,
        deadline,
        assignedAt,
        totalMembers: memberList ? memberList.length : submittedStudentIds.size,
        submittedCount: submittedStudentIds.size,
        notDoneCount: rows.filter((r) => r.status === 'not_done').length,
        lateCount: rows.filter((r) => r.isLate).length,
        avg,
        rows,
      };
    };

    const sections = [];
    const coveredAttemptIds = new Set();

    // Tạo khối riêng cho từng lớp đã được giao đề
    for (const ac of openedExam.assignments) {
      const cid = String(ac.class_id);
      const clsObj = classes.find((c) => String(c.id) === cid);
      const className = ac.classes?.name || clsObj?.name || 'Lớp học';
      const memberList = membersByClassId.get(cid) || [];
      const memberIds = new Set(memberList.map((m) => String(m.student_id)));
      const secAttempts = openedExam.attempts.filter((att) =>
        memberIds.has(String(att.student_id))
      );
      secAttempts.forEach((a) => coveredAttemptIds.add(a.id));

      sections.push(
        buildSection({
          key: cid,
          className,
          folderName: ac.folder_id ? folderNameById.get(String(ac.folder_id)) || 'Thư mục' : 'Chung',
          deadline: ac.deadline || openedExam.examEndTime || null,
          assignedAt: ac.assigned_at || null,
          memberList,
          sectionAttempts: secAttempts,
        })
      );
    }

    // Các lượt làm của học sinh thuộc lớp khác (chưa nằm trong danh sách giao trực tiếp) -> gom theo lớp học sinh đó
    const remainingAttempts = openedExam.attempts.filter((a) => !coveredAttemptIds.has(a.id));
    if (remainingAttempts.length > 0) {
      const byExtraClass = new Map();
      const guestAttempts = [];
      for (const att of remainingAttempts) {
        const sClasses = classesByStudentId.get(String(att.student_id)) || [];
        if (sClasses.length > 0) {
          const primaryCls = sClasses[0];
          const cid = String(primaryCls.id);
          if (!byExtraClass.has(cid)) {
            byExtraClass.set(cid, { cls: primaryCls, list: [] });
          }
          byExtraClass.get(cid).list.push(att);
        } else {
          guestAttempts.push(att);
        }
      }

      for (const [cid, { cls, list }] of byExtraClass.entries()) {
        sections.push(
          buildSection({
            key: `extra-${cid}`,
            className: cls.name,
            folderName: 'Thi tự do / Kho đề',
            deadline: openedExam.examEndTime || null,
            assignedAt: null,
            memberList: null,
            sectionAttempts: list,
          })
        );
      }

      if (guestAttempts.length > 0) {
        sections.push(
          buildSection({
            key: 'guest',
            className: 'Thí sinh tự do (Chưa vào lớp)',
            folderName: 'Kho đề tự do',
            deadline: openedExam.examEndTime || null,
            assignedAt: null,
            memberList: null,
            sectionAttempts: guestAttempts,
          })
        );
      }
    }

    return sections;
  }, [openedExam, classes, membersByClassId, classesByStudentId, folderNameById, submissionOrderByAttemptId]);

  const filteredDetailSections = useMemo(() => {
    const kw = detailSearch.trim().toLowerCase();
    return openedExamSections
      .filter((sec) => detailClassTab === 'all' || sec.key === detailClassTab)
      .map((sec) => {
        const rows = sec.rows
          .filter((r) => {
            if (detailStatusFilter === 'submitted' && r.status !== 'submitted') return false;
            if (detailStatusFilter === 'not_done' && r.status !== 'not_done') return false;
            if (detailStatusFilter === 'late' && !r.isLate) return false;
            if (kw) {
              const hit =
                r.studentName.toLowerCase().includes(kw) ||
                r.contact.toLowerCase().includes(kw) ||
                r.className.toLowerCase().includes(kw);
              if (!hit) return false;
            }
            return true;
          })
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === 'submitted' ? -1 : 1;
            if (a.status !== 'submitted') return 0;
            if (detailSortMode === 'earliest') {
              return (a.submissionRank || 9999) - (b.submissionRank || 9999);
            }
            if (detailSortMode === 'score') {
              return (b.score || 0) - (a.score || 0);
            }
            return new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime();
          });
        return { ...sec, filteredRows: rows };
      });
  }, [openedExamSections, detailClassTab, detailStatusFilter, detailSearch, detailSortMode]);

  // Thống kê KPI tổng cho màn chi tiết đề đang mở (theo tab lớp đang chọn)
  const detailKpi = useMemo(() => {
    const allRows = filteredDetailSections.flatMap((s) => s.filteredRows);
    const submitted = allRows.filter((r) => r.status === 'submitted');
    const notDone = allRows.filter((r) => r.status === 'not_done');
    const scores = submitted.map((r) => r.score);
    const avg =
      scores.length > 0
        ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)
        : '0.00';
    const max = scores.length > 0 ? Math.max(...scores).toFixed(2) : '—';
    const min = scores.length > 0 ? Math.min(...scores).toFixed(2) : '—';
    const gioi = scores.filter((s) => s >= 8).length;
    const kha = scores.filter((s) => s >= 6.5 && s < 8).length;
    const tb = scores.filter((s) => s >= 5 && s < 6.5).length;
    const yeu = scores.filter((s) => s < 5).length;
    return {
      totalRows: allRows.length,
      submittedCount: submitted.length,
      notDoneCount: notDone.length,
      lateCount: submitted.filter((r) => r.isLate).length,
      avg,
      max,
      min,
      gioi,
      kha,
      tb,
      yeu,
    };
  }, [filteredDetailSections]);

  // =========================================================================
  // XUẤT EXCEL / CSV ĐẦY ĐỦ CÁC CỘT (LỚP, MÔN, KỲ KIỂM TRA, GIỜ & NGÀY NỘP)
  // =========================================================================
  const buildDetailedRowsExport = useCallback((rows, { title, subtitle, filename }) => {
    const headers = [
      'STT',
      'Họ và tên học sinh',
      'Email / SĐT',
      'Lớp học',
      'Môn học',
      'Tên kỳ kiểm tra / Đề thi',
      'Điểm số',
      'Xếp loại',
      'Giờ nộp',
      'Ngày nộp',
      'Trạng thái',
    ];
    const dataRows = rows.map((r, idx) => {
      const rank = r.status === 'submitted' ? classifyScore(r.score).label : 'Chưa làm';
      const statusText =
        r.status === 'not_done' ? 'Chưa làm' : r.isLate ? 'Đã nộp (Trễ hạn)' : 'Đã nộp';
      return [
        idx + 1,
        r.studentName,
        r.contact,
        r.className,
        r.subjectName,
        r.examTitle,
        r.status === 'submitted' ? r.score : '',
        rank,
        r.submittedAt ? formatTimeOnly(r.submittedAt) : '—',
        r.submittedAt ? formatDateOnly(r.submittedAt) : '—',
        statusText,
      ];
    });

    const submitted = rows.filter((r) => r.status === 'submitted');
    const scores = submitted.map((r) => Number(r.score || 0));
    const avg =
      scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '0.00';
    const max = scores.length > 0 ? Math.max(...scores).toFixed(2) : '0';

    return {
      filename,
      sheetName: 'TongKetDiem',
      title,
      subtitle: `${subtitle} • Xuất lúc: ${formatFullDateTime(new Date())}`,
      headers,
      rows: dataRows,
      summaryLines: [
        `Đã nộp: ${submitted.length} / ${rows.length} dòng | Điểm trung bình: ${avg} / 10 | Cao nhất: ${max} / 10`,
      ],
    };
  }, []);

  const handleExportOpenedExam = (format = 'xls', specificSection = null) => {
    if (!openedExam) return;
    const rows = specificSection
      ? specificSection.filteredRows
      : filteredDetailSections.flatMap((s) => s.filteredRows);
    const classTitle = specificSection
      ? `Lớp ${specificSection.className}`
      : detailClassTab === 'all'
      ? 'Tất cả các lớp'
      : openedExamSections.find((s) => s.key === detailClassTab)?.className || 'Lớp học';

    const payload = buildDetailedRowsExport(rows, {
      title: `TỔNG KẾT ĐIỂM: ${openedExam.examTitle}`,
      subtitle: `Môn: ${openedExam.subjectName} • ${classTitle}`,
      filename: `TongKet_${openedExam.examTitle}_${classTitle}`,
    });
    if (format === 'csv') exportTableToCsv(payload);
    else exportTableToExcel(payload);
  };

  const handleExportOverall = (format = 'xls') => {
    const rows = filteredAttempts.map((item) => {
      const sClasses = classesByStudentId.get(String(item.student_id)) || [];
      return {
        studentName: item.users?.full_name || 'Học sinh ẩn danh',
        contact: item.users?.email || item.users?.phone_number || '—',
        className: sClasses.length > 0 ? sClasses.map((c) => c.name).join(', ') : 'Tự do',
        subjectName: item.exams?.subjects?.name || 'Môn chung',
        examTitle: item.exams?.title || 'Đề thi đã bị xóa',
        score: Number(item.total_score ?? 0),
        submittedAt: item.end_time,
        status: 'submitted',
        isLate: false,
      };
    });

    const payload = buildDetailedRowsExport(rows, {
      title: 'BẢNG TỔNG ĐIỂM HỌC SINH - ONL-LEARNING',
      subtitle:
        selectedClassId === 'all'
          ? 'Tất cả lớp học'
          : `Lớp: ${classes.find((c) => String(c.id) === String(selectedClassId))?.name || ''}`,
      filename: 'Bang_Tong_Diem_OnlLearning',
    });
    if (format === 'csv') exportTableToCsv(payload);
    else exportTableToExcel(payload);
  };

  const handleOpenExamSummary = (examId) => {
    setOpenedExamId(String(examId));
    setDetailClassTab('all');
    setDetailStatusFilter('all');
    setDetailSearch('');
  };

  const overallAvgScore = useMemo(() => {
    if (filteredAttempts.length === 0) return '0.00';
    const sum = filteredAttempts.reduce((acc, a) => acc + Number(a.total_score || 0), 0);
    return (sum / filteredAttempts.length).toFixed(2);
  }, [filteredAttempts]);

  // =========================================================================
  // RENDER MÀN HÌNH TỔNG KẾT CHI TIẾT 1 ĐỀ ĐÃ GIAO (KHI BẤM VÀO ĐỀ)
  // =========================================================================
  if (openedExam) {
    return (
      <div className="space-y-6 pb-6">
        {/* BANNER HEADER KỲ KIỂM TRA VỚI NÚT KÍNH MỜ */}
        <div className="relative rounded-3xl overflow-hidden shadow-lg border border-white/60">
          <img
            src="/images/hero-home-bg.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#255456]/94 via-[#007575]/90 to-[#20B2AA]/82" />

          <div className="relative z-10 p-6 md:p-7 text-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setOpenedExamId(null)}
                className="ios-glass-btn-dark inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black text-white"
              >
                <ArrowLeft size={15} /> Quay lại danh sách đề đã giao
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportOpenedExam('xls')}
                  className="bg-[#7FFFD4] hover:bg-white text-[#255456] px-4 py-2 rounded-xl font-black text-xs inline-flex items-center gap-1.5 shadow-md transition-colors"
                >
                  <FileSpreadsheet size={15} /> Xuất Excel tổng kết
                </button>
                <button
                  type="button"
                  onClick={() => handleExportOpenedExam('csv')}
                  className="ios-glass-btn-dark text-white px-3.5 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Download size={14} /> CSV
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="bg-white/20 backdrop-blur-md text-[#7FFFD4] font-black px-3 py-1 rounded-full inline-flex items-center gap-1">
                  <BookOpen size={13} /> Môn: {openedExam.subjectName}
                </span>
                {openedExam.grade && (
                  <span className="bg-white/15 backdrop-blur-md text-white font-bold px-3 py-1 rounded-full">
                    {openedExam.grade}
                  </span>
                )}
                <span className="bg-white/15 backdrop-blur-md text-[#AFEEEE] font-bold px-3 py-1 rounded-full inline-flex items-center gap-1">
                  <Clock size={12} /> {openedExam.duration} phút • {openedExam.totalQuestions} câu
                </span>
              </div>

              <h2 className="text-2xl md:text-3xl font-black leading-tight">
                {openedExam.examTitle}
              </h2>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#AFEEEE]">
                {openedExam.latestAssignedAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#7FFFD4]" /> Giao lúc:{' '}
                    <strong className="text-white">
                      {formatFullDateTime(openedExam.latestAssignedAt)}
                    </strong>
                  </span>
                )}
                {openedExam.examStartTime && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={13} className="text-[#7FFFD4]" /> Mở đề:{' '}
                    <strong className="text-white">
                      {formatFullDateTime(openedExam.examStartTime)}
                    </strong>
                  </span>
                )}
                {openedExam.nearestDeadline && (
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle size={13} className="text-amber-300" /> Hạn nộp / Đóng đề:{' '}
                    <strong className="text-amber-200">
                      {formatFullDateTime(openedExam.nearestDeadline)}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 4 THẺ KPI TỔNG KẾT + PHỔ ĐIỂM */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-[#AFEEEE] p-4 shadow-xs">
            <div className="text-xs font-bold uppercase text-[#5F9EA0]">Tiến độ nộp bài</div>
            <div className="text-2xl font-black text-[#255456] mt-1">
              {detailKpi.submittedCount}{' '}
              <span className="text-sm font-bold text-[#5F9EA0]">
                / {detailKpi.totalRows} lượt & HS
              </span>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              Chưa làm: <strong className="text-amber-600">{detailKpi.notDoneCount}</strong>
              {detailKpi.lateCount > 0 && (
                <>
                  {' '}
                  • Nộp trễ: <strong className="text-red-600">{detailKpi.lateCount}</strong>
                </>
              )}
            </div>
          </div>

          <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-[#AFEEEE] p-4 shadow-xs">
            <div className="text-xs font-bold uppercase text-[#5F9EA0]">Điểm trung bình</div>
            <div className="text-2xl font-black text-[#008B8B] mt-1">
              {detailKpi.avg} <span className="text-sm font-bold text-[#5F9EA0]">/ 10</span>
            </div>
            <div className="text-xs text-gray-500 mt-1">Tính trên các lượt đã nộp bài</div>
          </div>

          <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-[#AFEEEE] p-4 shadow-xs">
            <div className="text-xs font-bold uppercase text-[#5F9EA0]">Cao nhất / Thấp nhất</div>
            <div className="text-2xl font-black text-[#006D5B] mt-1">
              {detailKpi.max}{' '}
              <span className="text-sm font-bold text-gray-400">/ {detailKpi.min}</span>
            </div>
            <div className="text-xs text-gray-500 mt-1">Biên độ điểm của kỳ kiểm tra</div>
          </div>

          <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-[#AFEEEE] p-4 shadow-xs">
            <div className="text-xs font-bold uppercase text-[#5F9EA0]">Phổ xếp loại điểm</div>
            <div className="grid grid-cols-4 gap-1.5 mt-2 text-center">
              <div className="bg-[#7FFFD4]/30 rounded-lg py-1">
                <div className="text-sm font-black text-[#006D5B]">{detailKpi.gioi}</div>
                <div className="text-[10px] font-bold text-[#006D5B]">Giỏi</div>
              </div>
              <div className="bg-[#AFEEEE]/45 rounded-lg py-1">
                <div className="text-sm font-black text-[#007575]">{detailKpi.kha}</div>
                <div className="text-[10px] font-bold text-[#007575]">Khá</div>
              </div>
              <div className="bg-amber-50 rounded-lg py-1">
                <div className="text-sm font-black text-amber-700">{detailKpi.tb}</div>
                <div className="text-[10px] font-bold text-amber-700">TB</div>
              </div>
              <div className="bg-red-50 rounded-lg py-1">
                <div className="text-sm font-black text-red-600">{detailKpi.yeu}</div>
                <div className="text-[10px] font-bold text-red-600">&lt;5đ</div>
              </div>
            </div>
          </div>
        </div>

        {/* THANH CHIA TAB THEO TỪNG LỚP + LỌC TRẠNG THÁI + TÌM HỌC SINH */}
        <div className="bg-white/90 rounded-2xl border border-[#AFEEEE] p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase text-[#5F9EA0] mr-1 inline-flex items-center gap-1">
              <Users size={14} /> Chọn theo lớp:
            </span>
            <button
              type="button"
              onClick={() => setDetailClassTab('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                detailClassTab === 'all'
                  ? 'bg-[#008B8B] text-white shadow-sm'
                  : 'bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] hover:bg-[#AFEEEE]/40'
              }`}
            >
              Tất cả các lớp ({openedExamSections.length})
            </button>
            {openedExamSections.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => setDetailClassTab(sec.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  detailClassTab === sec.key
                    ? 'bg-[#008B8B] text-white shadow-sm'
                    : 'bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] hover:bg-[#AFEEEE]/40'
                }`}
              >
                {sec.className} ({sec.submittedCount}/{sec.totalMembers})
              </button>
            ))}
          </div>

          <div className="flex flex-col md:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
              <input
                type="text"
                value={detailSearch}
                onChange={(e) => setDetailSearch(e.target.value)}
                placeholder="Tìm tên học sinh, email hoặc số điện thoại trong kỳ kiểm tra này..."
                className="w-full pl-10 pr-4 py-2 bg-[#F4FAFA] border border-[#5F9EA0]/35 rounded-xl text-sm outline-none focus:border-[#008B8B]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 items-center">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'submitted', label: 'Đã nộp' },
                { id: 'not_done', label: 'Chưa làm' },
                { id: 'late', label: 'Nộp trễ' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setDetailStatusFilter(st.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    detailStatusFilter === st.id
                      ? 'bg-[#255456] text-white border-[#255456]'
                      : 'bg-white text-[#367588] border-[#AFEEEE] hover:bg-[#F4FAFA]'
                  }`}
                >
                  {st.label}
                </button>
              ))}

              <select
                value={detailSortMode}
                onChange={(e) => setDetailSortMode(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-[#48D1CC] bg-[#F4FAFA] text-[#007575] outline-none"
                title="Sắp xếp thứ tự học sinh"
              >
                <option value="earliest">⏱️ Nộp sớm nhất trước (#1, #2...)</option>
                <option value="latest">🆕 Mới nộp nhất lên đầu</option>
                <option value="score">🏆 Điểm cao → Thấp</option>
              </select>
            </div>
          </div>
        </div>

        {/* BẢNG TỔNG KẾT CHIA RÕ TỪNG MỤC THEO TỪNG LỚP */}
        <div className="space-y-5">
          {filteredDetailSections.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#AFEEEE] p-12 text-center text-gray-500">
              Chưa có dữ liệu học sinh cho kỳ kiểm tra này.
            </div>
          ) : (
            filteredDetailSections.map((sec) => (
              <div
                key={sec.key}
                className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm overflow-hidden"
              >
                {/* Header từng lớp */}
                <div className="bg-gradient-to-r from-[#F4FAFA] to-[#E8F8F8] border-b border-[#AFEEEE]/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-base text-[#255456] flex items-center gap-1.5">
                        <Users size={16} className="text-[#008B8B]" /> {sec.className}
                      </span>
                      <span className="text-[11px] font-bold bg-white border border-[#AFEEEE] text-[#007575] px-2.5 py-0.5 rounded-full">
                        📁 Thư mục: {sec.folderName}
                      </span>
                      <span className="text-[11px] font-bold bg-[#AFEEEE]/50 text-[#006D5B] px-2.5 py-0.5 rounded-full">
                        Đã nộp: {sec.submittedCount}/{sec.totalMembers} • TB: {sec.avg}đ
                      </span>
                    </div>
                    <div className="text-xs text-[#5F9EA0] flex flex-wrap gap-4">
                      {sec.assignedAt && (
                        <span>
                          Giao lúc: <strong className="text-[#255456]">{formatFullDateTime(sec.assignedAt)}</strong>
                        </span>
                      )}
                      {sec.deadline && (
                        <span>
                          Hạn nộp: <strong className="text-red-600">{formatFullDateTime(sec.deadline)}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportOpenedExam('xls', sec)}
                    className="inline-flex items-center gap-1.5 bg-[#006D5B] hover:bg-[#255456] text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors"
                  >
                    <FileSpreadsheet size={14} /> Xuất Excel lớp này
                  </button>
                </div>

                {/* Bảng danh sách học sinh của lớp đó */}
                <div className="overflow-x-auto">
                  {sec.filteredRows.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-500">
                      Không có học sinh nào khớp bộ lọc trong lớp này.
                    </div>
                  ) : (
                    <table className="w-full text-left text-sm min-w-[920px]">
                      <thead className="bg-[#F4FAFA]/70 border-b border-gray-100 text-[11px] text-[#5F9EA0] uppercase">
                        <tr>
                          <th className="p-3.5">Thứ tự nộp</th>
                          <th className="p-3.5">Học sinh</th>
                          <th className="p-3.5">Lớp</th>
                          <th className="p-3.5">Môn học</th>
                          <th className="p-3.5 text-center">Điểm & Xếp loại</th>
                          <th className="p-3.5">Giờ nộp & Thời gian làm</th>
                          <th className="p-3.5">Trạng thái</th>
                          <th className="p-3.5 text-right">Lịch sử bài làm</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {sec.filteredRows.map((row) => {
                          const rank = classifyScore(row.score);
                          return (
                            <tr
                              key={row.rowKey}
                              className="hover:bg-[#F4FAFA]/75 transition-colors"
                            >
                              <td className="p-3.5 whitespace-nowrap">
                                {row.submissionRank ? (
                                  <div>
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-black ${
                                        row.submissionRank === 1
                                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                          : row.submissionRank === 2
                                          ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                          : row.submissionRank === 3
                                          ? 'bg-orange-100 text-orange-800 border border-orange-300'
                                          : 'bg-[#F4FAFA] text-[#007575] border border-[#AFEEEE]'
                                      }`}
                                    >
                                      #{row.submissionRank}
                                    </span>
                                    <div className="text-[10px] text-[#5F9EA0] font-semibold mt-0.5">
                                      {row.submissionRank === 1 ? 'Nộp đầu tiên' : formatTimeDeltaVN(row.deltaMs)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-300 font-bold">—</span>
                                )}
                              </td>
                              <td className="p-3.5">
                                <div className="font-bold text-[#255456] flex items-center gap-1.5">
                                  <span>{row.studentName}</span>
                                  {row.totalAttemptsOfStudent > 1 && row.status === 'submitted' && (
                                    <span className="text-[10px] font-black bg-[#AFEEEE]/50 text-[#007575] px-1.5 py-0.5 rounded">
                                      Lần {row.attemptNumber}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-gray-400">{row.contact}</div>
                              </td>
                              <td className="p-3.5">
                                <span className="text-xs font-bold bg-[#AFEEEE]/40 text-[#007575] px-2.5 py-1 rounded-full whitespace-nowrap">
                                  {row.className}
                                </span>
                              </td>
                              <td className="p-3.5 text-xs font-bold text-[#367588]">
                                {row.subjectName}
                              </td>
                              <td className="p-3.5 text-center">
                                {row.status === 'submitted' ? (
                                  <div className="inline-flex flex-col items-center gap-0.5">
                                    <span className="font-black text-lg text-[#008B8B] leading-none">
                                      {row.score}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${rank.cls}`}
                                    >
                                      {rank.label}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-gray-300 font-bold">—</span>
                                )}
                              </td>
                              <td className="p-3.5">
                                {row.submittedAt ? (
                                  <div className="space-y-0.5">
                                    <div className="text-xs font-black text-[#255456] flex items-center gap-1">
                                      <Clock size={12} className="text-[#008B8B]" />
                                      {formatTimeOnly(row.submittedAt)} • {formatDateOnly(row.submittedAt)}
                                    </div>
                                    {row.durationSeconds ? (
                                      <div className="text-[11px] font-bold text-[#007575] flex items-center gap-1">
                                        <Timer size={11} /> Làm trong: {formatDurationVN(row.durationSeconds)}
                                      </div>
                                    ) : null}
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-400">Chưa làm bài</span>
                                )}
                              </td>
                              <td className="p-3.5">
                                {row.status === 'not_done' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full whitespace-nowrap">
                                    <UserX size={13} /> Chưa làm
                                  </span>
                                ) : row.isLate ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full whitespace-nowrap">
                                    <AlertTriangle size={13} /> Nộp trễ
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006D5B] bg-[#7FFFD4]/35 px-2.5 py-1 rounded-full whitespace-nowrap">
                                    <CheckCircle2 size={13} /> Đúng hạn
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 text-right">
                                {row.attemptId ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openAttemptHistory(row.attemptObj, row.className)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold transition-colors whitespace-nowrap"
                                    >
                                      <History size={13} /> Lịch sử bài
                                    </button>
                                    <Link
                                      to={`/result?attemptId=${row.attemptId}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
                                      title="Mở trang kết quả đầy đủ"
                                    >
                                      <Eye size={13} />
                                    </Link>
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-300">—</span>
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
            ))
          )}
        </div>

        {historyModalData && (
          <AttemptHistoryModal
            attempt={historyModalData.attempt}
            allAttemptsOfStudent={historyModalData.allAttemptsOfStudent}
            submissionRank={historyModalData.submissionRank}
            totalSubmissionsInExam={historyModalData.totalSubmissionsInExam}
            onClose={() => setHistoryModalData(null)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER MÀN HÌNH CHÍNH: THƯ MỤC KHỐI->LỚP->THƯ MỤC + THEO DÕI THI + LỊCH SỬ
  // =========================================================================
  const liveCountNow = liveExamCards.filter((c) => c.windowInfo.phase === 'live').length;

  return (
    <div className="space-y-5 pb-4">
      {/* HEADER + CHUYỂN 3 CHẾ ĐỘ + BẬT THÔNG BÁO MÁY + XUẤT EXCEL */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 border-b border-[#AFEEEE]/60 pb-5">
        <div>
          <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2">
            <BarChart3 className="text-[#008B8B]" size={26} /> Quản lý Điểm Số, Giờ Thi &amp; Lịch Sử
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            Phân loại theo <strong>Khối 10/11/12 → Lớp → Thư mục đề</strong> • Theo dõi trực tiếp ai nộp trước/sau • Tổng{' '}
            <strong>{filteredAttempts.length}</strong> lượt nộp • TB:{' '}
            <strong className="text-[#008B8B]">{overallAvgScore} / 10</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] text-xs font-bold gap-1">
            <button
              type="button"
              onClick={() => {
                setViewMode('live');
                setSearchParams({ tab: 'live' });
              }}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'live'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-red-600 hover:bg-red-50'
              }`}
            >
              <Radio size={14} className={liveCountNow > 0 ? 'animate-pulse' : ''} />
              Theo dõi giờ thi {liveCountNow > 0 ? `(${liveCountNow} đang thi)` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('by_exam');
                setSearchParams({});
              }}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'by_exam' ? 'bg-[#008B8B] text-white shadow-xs' : 'text-[#367588]'
              }`}
            >
              <Layers size={14} /> Đề theo thư mục ({filteredExamSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setSearchParams({ tab: 'list' });
              }}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'list' ? 'bg-[#008B8B] text-white shadow-xs' : 'text-[#367588]'
              }`}
            >
              <History size={14} /> Lịch sử bài làm ({filteredAttempts.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleDesktopAlert}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border transition-all ${
              desktopAlertOn
                ? 'bg-[#7FFFD4]/35 text-[#006D5B] border-[#20B2AA]'
                : 'bg-white text-[#367588] border-[#AFEEEE] hover:border-[#008B8B]'
            }`}
            title="Bật thông báo nổi lên màn hình máy tính mỗi khi học sinh nộp bài"
          >
            {desktopAlertOn ? (
              <>
                <BellRing size={14} className="text-[#008B8B]" /> Thông báo máy: BẬT
              </>
            ) : (
              <>
                <BellOff size={14} /> Bật thông báo lên máy
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleExportOverall('xls')}
            className="flex items-center gap-1.5 bg-[#006D5B] text-white px-3.5 py-2 rounded-xl hover:bg-[#255456] shadow-sm font-bold text-xs transition-colors"
          >
            <FileSpreadsheet size={15} /> Excel
          </button>
          <button
            type="button"
            onClick={() => handleExportOverall('csv')}
            className="ios-glass-btn flex items-center gap-1 text-[#007575] px-3 py-2 rounded-xl font-bold text-xs"
          >
            <Download size={14} /> CSV
          </button>
        </div>
      </div>

      {/* CÂY THƯ MỤC 3 TẦNG: KHỐI 10/11/12 -> LỚP -> THƯ MỤC ĐỀ */}
      <GradeClassFolderExplorer
        selectedGrade={selectedGrade}
        onSelectGrade={setSelectedGrade}
        gradeCounts={folderExplorerStats.gradeCounts}
        classesInGrade={classesInSelectedGrade}
        selectedClassId={selectedClassId}
        onSelectClass={setSelectedClassId}
        classCounts={folderExplorerStats.classCounts}
        unassignedClassCount={folderExplorerStats.unassignedClassCount}
        foldersInScope={foldersInSelectedClass}
        selectedFolderId={selectedFolderId}
        onSelectFolder={setSelectedFolderId}
        folderCounts={folderExplorerStats.folderCounts}
        onClassesMutated={() => fetchAll(true)}
        itemUnitLabel="đề"
        rightSlot={
          <button
            type="button"
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#007575] text-xs font-bold border border-[#AFEEEE] transition-colors"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Làm mới dữ liệu
          </button>
        }
      />

      {/* BỘ LỌC NHANH: TÌM KIẾM + MÔN HỌC + ĐỀ THI */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm đề kiểm tra, môn học, tên lớp, học sinh..."
            className="w-full pl-9 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
          />
        </div>

        <div className="md:col-span-3 relative">
          <BookOpen size={15} className="absolute left-3 top-3 text-[#5F9EA0]" />
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full pl-8 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm font-medium text-[#255456] focus:border-[#008B8B] outline-none"
          >
            <option value="all">Tất cả môn học</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 relative">
          <Filter size={15} className="absolute left-3 top-3 text-[#5F9EA0]" />
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full pl-8 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm font-medium text-[#255456] focus:border-[#008B8B] outline-none"
          >
            <option value="all">Tất cả kỳ kiểm tra ({examOptions.length})</option>
            {examOptions.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20 text-[#008B8B]">
          <Loader2 className="animate-spin" size={40} />
        </div>
      ) : viewMode === 'live' ? (
        /* ================================================================= */
        /* CHẾ ĐỘ 0: THEO DÕI GIỜ KIỂM TRA TRỰC TIẾP (AI NỘP TRƯỚC / SAU)    */
        /* ================================================================= */
        <div className="space-y-5">
          {/* Thanh trạng thái đồng hồ trực tiếp */}
          <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] text-white rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-black text-[#7FFFD4] uppercase tracking-wider">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-ping inline-block" />
                Phòng theo dõi giờ kiểm tra trực tiếp
              </div>
              <div className="text-lg sm:text-xl font-black">
                {activeLiveExam
                  ? `Môn ${activeLiveExam.subjectName} — ${activeLiveExam.examTitle}`
                  : 'Chưa có bài kiểm tra nào trong mục đang chọn'}
              </div>
              {activeLiveExam && (
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#AFEEEE]">
                  <span>📁 {activeLiveExam.gradeLabel}</span>
                  {activeLiveExam.assignedClasses.length > 0 && (
                    <span>
                      🏫 Lớp: {activeLiveExam.assignedClasses.map((c) => c.className).join(', ')}
                    </span>
                  )}
                  <span>
                    ⏱️ Khung giờ:{' '}
                    {activeLiveExam.examStartTime ? formatFullDateTime(activeLiveExam.examStartTime) : 'Mở tự do'}
                    {activeLiveExam.nearestDeadline
                      ? ` → ${formatFullDateTime(activeLiveExam.nearestDeadline)}`
                      : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="bg-white/15 backdrop-blur-md rounded-2xl px-4 py-2 text-right border border-white/25">
                <div className="text-[10px] uppercase font-bold text-[#AFEEEE]">Giờ hệ thống</div>
                <div className="font-mono text-xl font-black tracking-wider">
                  {new Date(nowMs).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              </div>
              {activeLiveExam?.windowInfo?.phase === 'live' &&
                activeLiveExam.windowInfo.remainingSeconds !== null && (
                  <div className="bg-red-500/90 rounded-2xl px-4 py-2 text-right border border-red-300/60">
                    <div className="text-[10px] uppercase font-bold text-red-100">Còn lại</div>
                    <div className="font-mono text-xl font-black">
                      {formatDurationVN(activeLiveExam.windowInfo.remainingSeconds)}
                    </div>
                  </div>
                )}
            </div>
          </div>

          {/* Chọn bài kiểm tra để theo dõi */}
          {liveExamCards.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {liveExamCards.slice(0, 9).map((card) => {
                const isSelected = activeLiveExam && String(activeLiveExam.examId) === String(card.examId);
                const phase = card.windowInfo.phase;
                return (
                  <button
                    key={card.examId}
                    type="button"
                    onClick={() => setLiveExamId(card.examId)}
                    className={`text-left p-4 rounded-2xl border-2 transition-all space-y-2 ${
                      isSelected
                        ? 'bg-[#AFEEEE]/30 border-[#008B8B] shadow-sm'
                        : 'bg-white border-[#AFEEEE]/70 hover:border-[#48D1CC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                          phase === 'live'
                            ? 'bg-red-100 text-red-700'
                            : phase === 'upcoming'
                            ? 'bg-amber-100 text-amber-800'
                            : phase === 'open'
                            ? 'bg-[#7FFFD4]/40 text-[#006D5B]'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {phase === 'live' ? '🔴 Đang kiểm tra' : card.windowInfo.label}
                      </span>
                      <span className="text-[11px] font-black text-[#007575]">
                        {card.subjectName} • {card.gradeLabel}
                      </span>
                    </div>
                    <div className="font-black text-sm text-[#255456] line-clamp-1">
                      {card.examTitle}
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#5F9EA0] font-bold">
                      <span>
                        Đã nộp: <strong className="text-[#006D5B]">{card.totalAttempts}</strong>
                        {card.totalAssignedStudents > 0 ? ` / ${card.totalAssignedStudents} HS` : ' lượt'}
                      </span>
                      {card.assignedClasses.length > 0 && (
                        <span className="truncate max-w-[140px]">
                          Lớp: {card.assignedClasses.map((c) => c.className).join(', ')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Bảng Thứ Tự Nộp Bài Theo Thời Gian (#1 Sớm nhất -> Sau cùng) */}
          {activeLiveExam && (
            <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-[#F4FAFA] border-b border-[#AFEEEE]/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-[#255456] flex items-center gap-2">
                    <Clock size={18} className="text-[#008B8B]" /> Thứ Tự Nộp Bài Theo Thời Gian (
                    {liveMonitorTimeline.submittedRows.length} đã nộp
                    {liveMonitorTimeline.pendingStudents.length > 0
                      ? ` • ${liveMonitorTimeline.pendingStudents.length} chưa nộp`
                      : ''}
                    )
                  </h3>
                  <p className="text-xs text-[#5F9EA0] mt-0.5">
                    Tự động cập nhật tức thì khi có học sinh nộp bài — bấm <strong>Xem lịch sử</strong> để xem chi tiết từng câu làm bài.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={liveSortMode}
                    onChange={(e) => setLiveSortMode(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#48D1CC] text-xs font-bold text-[#007575] outline-none"
                  >
                    <option value="earliest">⏱️ Nộp sớm nhất trước (#1, #2, #3...)</option>
                    <option value="latest">🆕 Vừa nộp xong lên đầu</option>
                    <option value="score">🏆 Điểm cao → Thấp</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleOpenExamSummary(activeLiveExam.examId)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold"
                  >
                    Mở tổng kết lớp
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                {liveMonitorTimeline.submittedRows.length === 0 ? (
                  <div className="p-12 text-center text-gray-400 space-y-1">
                    <Clock size={36} className="mx-auto text-[#5F9EA0]/50" />
                    <p className="font-bold text-[#255456]">Chưa có học sinh nào nộp bài cho đề này.</p>
                    <p className="text-xs">
                      Khi học sinh nộp bài, hệ thống sẽ hiện ngay tên, thời gian nộp &amp; phát thông báo lên máy tính của bạn!
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left text-sm min-w-[920px]">
                    <thead className="bg-[#FAFDFD] border-b border-gray-100 text-[11px] uppercase text-[#5F9EA0]">
                      <tr>
                        <th className="p-3.5">Thứ tự nộp</th>
                        <th className="p-3.5">Học sinh</th>
                        <th className="p-3.5">Lớp / Khối</th>
                        <th className="p-3.5">Môn thi</th>
                        <th className="p-3.5">Giờ vào → Giờ nộp</th>
                        <th className="p-3.5">Thời gian làm</th>
                        <th className="p-3.5 text-center">Điểm</th>
                        <th className="p-3.5">Trạng thái</th>
                        <th className="p-3.5 text-right">Lịch sử bài</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {liveMonitorTimeline.submittedRows.map((row) => {
                        const medal =
                          row.rank === 1
                            ? '🥇 #1'
                            : row.rank === 2
                            ? '🥈 #2'
                            : row.rank === 3
                            ? '🥉 #3'
                            : `#${row.rank}`;
                        return (
                          <tr key={row.attemptId} className="hover:bg-[#F4FAFA]/70 transition-colors">
                            <td className="p-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-black ${
                                  row.rank <= 3
                                    ? 'bg-amber-50 text-amber-800 border border-amber-300'
                                    : 'bg-[#F4FAFA] text-[#007575] border border-[#AFEEEE]'
                                }`}
                              >
                                {medal}
                              </span>
                              <div className="text-[10px] font-bold text-[#5F9EA0] mt-0.5">
                                {row.rank === 1 ? 'Nộp đầu tiên' : formatTimeDeltaVN(row.deltaMs)}
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="font-bold text-[#255456]">{row.studentName}</div>
                              <div className="text-xs text-gray-400">{row.contact}</div>
                            </td>
                            <td className="p-3.5">
                              <span className="text-xs font-bold bg-[#AFEEEE]/45 text-[#007575] px-2.5 py-0.5 rounded-full">
                                {row.className}
                              </span>
                              <div className="text-[10px] text-gray-500 mt-0.5">{row.gradeLabel}</div>
                            </td>
                            <td className="p-3.5 text-xs font-bold text-[#367588]">{row.subjectName}</td>
                            <td className="p-3.5">
                              <div className="text-xs font-black text-[#255456]">
                                {row.startedAt ? `${formatTimeOnly(row.startedAt)} → ` : ''}
                                {formatTimeOnly(row.submittedAt)}
                              </div>
                              <div className="text-[11px] text-gray-400">
                                {formatDateOnly(row.submittedAt)}
                              </div>
                            </td>
                            <td className="p-3.5 text-xs font-bold text-[#007575]">
                              {formatDurationVN(row.durationSeconds)}
                              {row.violations > 0 && (
                                <div className="text-[10px] text-amber-700 font-bold">
                                  ⚠️ Rời tab {row.violations} lần
                                </div>
                              )}
                            </td>
                            <td className="p-3.5 text-center font-black text-base text-[#008B8B]">
                              {row.score.toFixed(2)}
                            </td>
                            <td className="p-3.5">
                              {row.isLate ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-600 border border-red-200">
                                  <AlertTriangle size={12} /> Nộp trễ
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#7FFFD4]/35 text-[#006D5B]">
                                  <CheckCircle2 size={12} /> Đúng giờ
                                </span>
                              )}
                            </td>
                            <td className="p-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => openAttemptHistory(row.attempt, row.className)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold transition-colors whitespace-nowrap"
                              >
                                <History size={13} /> Xem lịch sử
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Danh sách học sinh đang làm / chưa nộp */}
              {liveMonitorTimeline.pendingStudents.length > 0 && (
                <div className="px-5 py-4 bg-amber-50/50 border-t border-amber-200/70 space-y-2">
                  <div className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                    <UserX size={14} className="text-amber-600" /> Học sinh chưa nộp bài (
                    {liveMonitorTimeline.pendingStudents.length} em):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {liveMonitorTimeline.pendingStudents.map((st) => (
                      <span
                        key={st.studentId}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-amber-200 text-xs font-bold text-amber-900"
                      >
                        <span>{st.studentName}</span>
                        <span className="text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                          {st.className}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'by_exam' ? (
        /* CHẾ ĐỘ 1: THẺ TỪNG ĐỀ ĐÃ GIAO / KỲ KIỂM TRA — BẤM VÀO XEM TỔNG KẾT CHI TIẾT */
        filteredExamSummaries.length === 0 ? (
          <div className="bg-white/90 rounded-2xl border border-dashed border-[#5F9EA0]/50 p-14 text-center space-y-2 text-gray-500">
            <Award size={44} className="mx-auto text-[#5F9EA0]/50" />
            <p className="font-bold text-[#255456]">Chưa có đề đã giao hoặc lượt thi nào khớp bộ lọc.</p>
            <p className="text-xs">Hãy giao bài cho lớp tại mục Danh sách Đề thi hoặc bỏ bớt bộ lọc.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredExamSummaries.map((item) => {
              const completionPct =
                item.totalAssignedStudents > 0
                  ? Math.round((item.submittedAssignedCount / item.totalAssignedStudents) * 100)
                  : 0;

              return (
                <div
                  key={item.examId}
                  onClick={() => handleOpenExamSummary(item.examId)}
                  className="bg-white/85 backdrop-blur-md rounded-3xl border border-white ring-1 ring-[#AFEEEE]/90 hover:ring-[#008B8B] shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all p-5 flex flex-col justify-between gap-4 cursor-pointer group"
                >
                  <div className="space-y-3">
                    {/* Nhãn Môn học + Khối + Các lớp được giao */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="bg-[#AFEEEE]/50 text-[#007575] px-2.5 py-1 rounded-full text-xs font-black inline-flex items-center gap-1">
                          <BookOpen size={12} /> {item.subjectName}
                        </span>
                        {item.grade && (
                          <span className="bg-[#F4FAFA] text-[#367588] border border-[#AFEEEE] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                            {item.grade}
                          </span>
                        )}
                        {item.assignedClasses.length > 0 ? (
                          item.assignedClasses.slice(0, 3).map((ac) => (
                            <span
                              key={ac.assignmentId}
                              className="bg-[#7FFFD4]/30 text-[#006D5B] px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <Users size={11} /> {ac.className}
                            </span>
                          ))
                        ) : (
                          <span className="bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                            Thi tự do
                          </span>
                        )}
                        {item.assignedClasses.length > 3 && (
                          <span className="text-[11px] font-bold text-[#5F9EA0]">
                            +{item.assignedClasses.length - 3} lớp
                          </span>
                        )}
                      </div>

                      <span className="text-xs font-black bg-[#008B8B]/10 text-[#007575] px-2.5 py-1 rounded-xl shrink-0">
                        TB: {item.avg}đ
                      </span>
                    </div>

                    {/* Tên kỳ kiểm tra */}
                    <h3 className="text-lg font-black text-[#255456] group-hover:text-[#008B8B] transition-colors line-clamp-2 leading-snug">
                      {item.examTitle}
                    </h3>

                    {/* Thông tin thời gian đầy đủ */}
                    <div className="bg-[#F4FAFA]/90 border border-[#AFEEEE]/70 rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-600">
                      <div className="flex items-center gap-1.5">
                        <Clock size={13} className="text-[#008B8B] shrink-0" />
                        <span>
                          Thời lượng: <strong>{item.duration}p</strong> ({item.totalQuestions} câu)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-[#008B8B] shrink-0" />
                        <span className="truncate">
                          Nộp gần nhất:{' '}
                          <strong>
                            {item.latestAttemptTime
                              ? formatFullDateTime(item.latestAttemptTime)
                              : 'Chưa có'}
                          </strong>
                        </span>
                      </div>
                      {item.latestAssignedAt && (
                        <div className="flex items-center gap-1.5">
                          <Calendar size={13} className="text-[#5F9EA0] shrink-0" />
                          <span className="truncate">
                            Giao lúc: <strong>{formatFullDateTime(item.latestAssignedAt)}</strong>
                          </span>
                        </div>
                      )}
                      {item.nearestDeadline && (
                        <div className="flex items-center gap-1.5 text-red-600">
                          <AlertTriangle size={13} className="shrink-0" />
                          <span className="truncate">
                            Hạn nộp: <strong>{formatFullDateTime(item.nearestDeadline)}</strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Tiến độ lớp nếu có sĩ số */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[#367588]">
                        <span>
                          {item.totalAssignedStudents > 0
                            ? `Hoàn thành lớp: ${item.submittedAssignedCount}/${item.totalAssignedStudents} học sinh (${completionPct}%)`
                            : `Tổng số lượt đã nộp: ${item.totalAttempts} lượt`}
                        </span>
                        <span>
                          Cao: <strong className="text-[#006D5B]">{item.max}</strong> • Thấp:{' '}
                          <strong>{item.min}</strong>
                        </span>
                      </div>
                      {item.totalAssignedStudents > 0 && (
                        <div className="h-2 rounded-full bg-[#AFEEEE]/45 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#008B8B] to-[#20B2AA] transition-all"
                            style={{ width: `${completionPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Chân thẻ */}
                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#5F9EA0]">
                      {item.totalAttempts} lượt bài đã lưu
                    </span>
                    <span className="inline-flex items-center gap-1.5 bg-[#008B8B] group-hover:bg-[#006D5B] text-white px-4 py-2 rounded-xl font-bold text-xs shadow-xs transition-colors">
                      Xem tổng kết chi tiết <ChevronRight size={15} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* CHẾ ĐỘ 2: BẢNG PHẲNG TẤT CẢ LƯỢT THI (ĐẦY ĐỦ LỚP, MÔN, KỲ KIỂM TRA, GIỜ & NGÀY) */
        <div className="bg-white rounded-2xl shadow-sm border border-[#AFEEEE]/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-[#F4FAFA] border-b border-[#AFEEEE]/70 text-[#367588] text-[11px] uppercase tracking-wider">
                <th className="p-4">STT</th>
                <th className="p-4">Học sinh</th>
                <th className="p-4">Lớp</th>
                <th className="p-4">Môn học</th>
                <th className="p-4">Tên kỳ kiểm tra / Đề thi</th>
                <th className="p-4 text-center">Điểm & Xếp loại</th>
                <th className="p-4">Thời gian nộp đầy đủ</th>
                <th className="p-4">Trạng thái</th>
                <th className="p-4 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredAttempts.length === 0 ? (
                <tr>
                  <td colSpan="9" className="p-12 text-center text-gray-400 font-medium">
                    Không tìm thấy lượt làm bài nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredAttempts.map((item, idx) => {
                  const sClasses = classesByStudentId.get(String(item.student_id)) || [];
                  const rank = classifyScore(item.total_score);
                  return (
                    <tr key={item.id} className="hover:bg-[#F4FAFA]/70 transition-colors">
                      <td className="p-4 font-bold text-gray-400">{idx + 1}</td>
                      <td className="p-4">
                        <div className="font-bold text-[#255456]">
                          {item.users?.full_name || 'Học sinh ẩn danh'}
                        </div>
                        <div className="text-xs text-gray-400">
                          {item.users?.email || item.users?.phone_number || '—'}
                        </div>
                      </td>
                      <td className="p-4">
                        {sClasses.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {sClasses.map((c) => (
                              <span
                                key={c.id}
                                className="text-[11px] font-bold bg-[#AFEEEE]/45 text-[#007575] px-2.5 py-0.5 rounded-full"
                              >
                                {c.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Tự do</span>
                        )}
                      </td>
                      <td className="p-4 text-xs font-bold text-[#367588]">
                        {item.exams?.subjects?.name || 'Môn chung'}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => handleOpenExamSummary(item.exam_id)}
                          className="text-left font-bold text-[#255456] hover:text-[#008B8B] hover:underline line-clamp-1 max-w-[240px]"
                          title="Bấm để mở bảng tổng kết của kỳ kiểm tra này"
                        >
                          {item.exams?.title || 'Đề thi đã bị xóa'}
                        </button>
                      </td>
                      <td className="p-4 text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span className="font-black text-lg text-[#008B8B] leading-none">
                            {item.total_score}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${rank.cls}`}>
                            {rank.label}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="text-xs font-black text-[#255456] flex items-center gap-1">
                          <Clock size={12} className="text-[#008B8B]" />
                          {formatTimeOnly(item.end_time)}
                        </div>
                        <div className="text-[11px] text-gray-500 flex items-center gap-1">
                          <Calendar size={11} className="text-[#5F9EA0]" />
                          {formatDateOnly(item.end_time)}
                        </div>
                      </td>
                      <td className="p-4">
                        {item.status === 'submitted' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#006D5B] bg-[#7FFFD4]/35 px-2.5 py-1 rounded-full">
                            <UserCheck size={13} /> Đã nộp
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                            <UserX size={13} /> Đang thi
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              openAttemptHistory(
                                item,
                                sClasses.length > 0 ? sClasses.map((c) => c.name).join(', ') : 'Tự do'
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            <History size={13} /> Lịch sử bài
                          </button>
                          <Link
                            to={`/result?attemptId=${item.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors"
                            title="Mở trang kết quả"
                          >
                            <Eye size={13} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {historyModalData && (
        <AttemptHistoryModal
          attempt={historyModalData.attempt}
          allAttemptsOfStudent={historyModalData.allAttemptsOfStudent}
          submissionRank={historyModalData.submissionRank}
          totalSubmissionsInExam={historyModalData.totalSubmissionsInExam}
          onClose={() => setHistoryModalData(null)}
        />
      )}
    </div>
  );
}
