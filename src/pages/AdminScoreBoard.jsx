import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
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
} from 'lucide-react';
import { fetchFoldersByClassIds } from '../utils/classFolderSync';
import { exportTableToExcel, exportTableToCsv } from '../utils/excelExport';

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
  const [attempts, setAttempts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [classMembers, setClassMembers] = useState([]);
  const [classFolders, setClassFolders] = useState([]);
  const [examAssignments, setExamAssignments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  // Chế độ tổng quan: mặc định theo từng Đề đã giao / Kỳ kiểm tra
  const [viewMode, setViewMode] = useState('by_exam'); // 'by_exam' | 'list'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [selectedFolderId, setSelectedFolderId] = useState('all');
  const [selectedExamId, setSelectedExamId] = useState('all');

  // Khi giáo viên bấm vào 1 đề đã giao để xem tổng kết đầy đủ
  const [openedExamId, setOpenedExamId] = useState(null);
  const [detailClassTab, setDetailClassTab] = useState('all'); // 'all' | classId | 'guest'
  const [detailStatusFilter, setDetailStatusFilter] = useState('all'); // 'all' | 'submitted' | 'not_done' | 'late'
  const [detailSearch, setDetailSearch] = useState('');

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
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
              id, exam_id, student_id, total_score, end_time, status,
              exams ( id, title, grade, duration, total_questions, start_time, end_time, subject_id, subjects(id, name) ),
              users ( id, full_name, email, phone_number )
            `
            )
            .order('end_time', { ascending: false }),
          classQuery,
          supabase.from('subjects').select('*').order('name'),
        ]);

        if (attRes.error) throw attRes.error;
        const clsList = clsRes.data || [];
        setAttempts(attRes.data || []);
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
      }
    };

    fetchAll();
  }, []);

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
    if (selectedClassId === 'all') return [];
    return classFolders.filter((f) => String(f.class_id) === String(selectedClassId));
  }, [classFolders, selectedClassId]);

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

        return {
          ...entry,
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

  const examOptions = useMemo(
    () => examSummaries.map((e) => ({ id: e.examId, title: e.examTitle })),
    [examSummaries]
  );

  // Lọc danh sách Đề đã giao / Kỳ kiểm tra
  const filteredExamSummaries = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    return examSummaries.filter((item) => {
      if (selectedSubjectId !== 'all' && String(item.subjectId) !== String(selectedSubjectId)) {
        return false;
      }
      if (selectedExamId !== 'all' && String(item.examId) !== String(selectedExamId)) {
        return false;
      }
      if (selectedClassId !== 'all') {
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
    selectedSubjectId,
    selectedExamId,
    selectedClassId,
    selectedFolderId,
    searchTerm,
    classesByStudentId,
  ]);

  // Lọc danh sách lượt nộp phẳng (View 2)
  const filteredAttempts = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    let allowedExamIdsByFolder = null;
    if (selectedClassId !== 'all' && selectedFolderId !== 'all') {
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
      if (selectedClassId !== 'all') {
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
    selectedClassId,
    selectedFolderId,
    selectedSubjectId,
    selectedExamId,
    searchTerm,
  ]);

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
      const sid = String(att.student_id);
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
        const sid = String(att.student_id);
        submittedStudentIds.add(sid);
        const submitMs = att.end_time ? new Date(att.end_time).getTime() : null;
        const isLate = Boolean(deadlineMs && submitMs && submitMs > deadlineMs);
        rows.push({
          rowKey: `att-${att.id}`,
          attemptId: att.id,
          studentId: sid,
          studentName: att.users?.full_name || 'Học sinh ẩn danh',
          contact: att.users?.email || att.users?.phone_number || '—',
          className,
          subjectName: openedExam.subjectName,
          examTitle: openedExam.examTitle,
          score: Number(att.total_score ?? 0),
          submittedAt: att.end_time,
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
  }, [openedExam, classes, membersByClassId, classesByStudentId, folderNameById]);

  const filteredDetailSections = useMemo(() => {
    const kw = detailSearch.trim().toLowerCase();
    return openedExamSections
      .filter((sec) => detailClassTab === 'all' || sec.key === detailClassTab)
      .map((sec) => {
        const rows = sec.rows.filter((r) => {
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
        });
        return { ...sec, filteredRows: rows };
      });
  }, [openedExamSections, detailClassTab, detailStatusFilter, detailSearch]);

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

            <div className="flex flex-wrap gap-1.5">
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
                          <th className="p-3.5">STT</th>
                          <th className="p-3.5">Học sinh</th>
                          <th className="p-3.5">Lớp</th>
                          <th className="p-3.5">Môn học</th>
                          <th className="p-3.5">Tên kỳ kiểm tra</th>
                          <th className="p-3.5 text-center">Điểm & Xếp loại</th>
                          <th className="p-3.5">Thời gian làm / nộp</th>
                          <th className="p-3.5">Trạng thái</th>
                          <th className="p-3.5 text-right">Xem bài</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {sec.filteredRows.map((row, idx) => {
                          const rank = classifyScore(row.score);
                          return (
                            <tr
                              key={row.rowKey}
                              className="hover:bg-[#F4FAFA]/75 transition-colors"
                            >
                              <td className="p-3.5 font-bold text-gray-400">{idx + 1}</td>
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
                              <td className="p-3.5 text-xs font-semibold text-[#255456] max-w-[200px] truncate" title={row.examTitle}>
                                {row.examTitle}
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
                                      {formatTimeOnly(row.submittedAt)}
                                    </div>
                                    <div className="text-[11px] text-gray-500 flex items-center gap-1">
                                      <Calendar size={11} className="text-[#5F9EA0]" />
                                      {formatDateOnly(row.submittedAt)}
                                    </div>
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
                                  <Link
                                    to={`/result?attemptId=${row.attemptId}`}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
                                  >
                                    <Eye size={13} /> Xem lỗi sai
                                  </Link>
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
      </div>
    );
  }

  // =========================================================================
  // RENDER MÀN HÌNH CHÍNH: DANH SÁCH ĐỀ ĐÃ GIAO / KỲ KIỂM TRA & BẢNG TỔNG HỢP
  // =========================================================================
  return (
    <div className="space-y-6 pb-4">
      {/* HEADER + CHUYỂN CHẾ ĐỘ + NÚT XUẤT EXCEL */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-[#AFEEEE]/60 pb-5">
        <div>
          <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2">
            <BarChart3 className="text-[#008B8B]" size={26} /> Quản lý Điểm Số & Tổng Kết Kỳ Thi
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            Bấm vào bất kỳ đề đã giao nào để xem tổng kết chi tiết theo từng lớp, môn học, điểm và giờ làm bài • Tổng{' '}
            <strong>{filteredAttempts.length}</strong> lượt nộp • TB:{' '}
            <strong className="text-[#008B8B]">{overallAvgScore} / 10</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('by_exam')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'by_exam' ? 'bg-[#008B8B] text-white shadow-xs' : 'text-[#367588]'
              }`}
            >
              <Layers size={14} /> Đề đã giao ({filteredExamSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'list' ? 'bg-[#008B8B] text-white shadow-xs' : 'text-[#367588]'
              }`}
            >
              <FileText size={14} /> Tất cả lượt nộp ({filteredAttempts.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleExportOverall('xls')}
            className="flex items-center gap-2 bg-[#006D5B] text-white px-4 py-2.5 rounded-xl hover:bg-[#255456] shadow-sm font-bold text-xs sm:text-sm transition-colors"
          >
            <FileSpreadsheet size={16} /> Xuất Excel (.xls)
          </button>
          <button
            type="button"
            onClick={() => handleExportOverall('csv')}
            className="ios-glass-btn flex items-center gap-1.5 text-[#007575] px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm"
          >
            <Download size={15} /> CSV
          </button>
        </div>
      </div>

      {/* BỘ LỌC ĐA CHIỀU: TÌM KIẾM + LỚP + MÔN HỌC + THƯ MỤC + ĐỀ THI */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-3 relative">
          <Search size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm đề, môn, lớp, học sinh..."
            className="w-full pl-9 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
          />
        </div>

        <div className="xl:col-span-2 relative">
          <Users size={15} className="absolute left-3 top-3 text-[#5F9EA0]" />
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setSelectedFolderId('all');
            }}
            className="w-full pl-8 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm font-medium text-[#255456] focus:border-[#008B8B] outline-none"
          >
            <option value="all">Tất cả lớp ({classes.length})</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Lớp: {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div className="xl:col-span-2 relative">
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

        <div className="xl:col-span-2 relative">
          <Folder size={15} className="absolute left-3 top-3 text-[#5F9EA0]" />
          <select
            disabled={selectedClassId === 'all'}
            value={selectedFolderId}
            onChange={(e) => setSelectedFolderId(e.target.value)}
            className="w-full pl-8 pr-3 py-2.5 bg-white/90 border border-[#5F9EA0]/40 rounded-xl text-sm font-medium text-[#255456] focus:border-[#008B8B] outline-none disabled:bg-[#F4FAFA] disabled:text-gray-400"
          >
            <option value="all">Mọi thư mục</option>
            <option value="general">Thư mục Chung</option>
            {foldersInSelectedClass.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div className="xl:col-span-3 relative">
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
                        <Link
                          to={`/result?attemptId=${item.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold transition-colors"
                        >
                          <Eye size={13} /> Xem lỗi sai
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
