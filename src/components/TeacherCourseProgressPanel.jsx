import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  Clock,
  Video,
  Search,
  Download,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  FolderOpen,
  PlayCircle,
  AlertCircle,
  BookOpen,
  RefreshCw,
  GraduationCap,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import {
  GRADE_BUCKETS,
  getClassGradeId,
  normalizeGradeId,
} from '../utils/gradeHierarchy';
import {
  canonicalClassKey,
  getLessonRequiredMinutes,
  matchTargetScope,
} from '../utils/courseClassTarget';
import {
  computeCourseProgressSummary,
  computeLessonProgressMetrics,
  fetchAllProgressRecordsForTeacher,
  formatMinutesShort,
  formatMmSs,
  formatRemainingTime,
  resolveStudentClassLabel,
} from '../utils/courseProgressSync';
import { getUserSchoolName } from '../utils/schoolMeta';
import { exportTableToExcel } from '../utils/excelExport';
import { formatVietnamDateTime } from '../utils/examGrading';

/**
 * Bảng theo dõi Tiến độ Khóa học & Xem video của Học sinh chia rõ theo từng Lớp cho Giáo viên:
 *  - Bước 1: Chọn Khối / Khóa học -> hiển thị danh sách từng Lớp (12A1, 12A2... từ "Lớp & Học viên" + lớp HS tham gia)
 *  - Bước 2: Bấm vào từng Lớp -> xem danh sách toàn bộ Học sinh của lớp đó (số bài hoàn thành, %, thời gian học/còn lại, trạng thái xem video)
 *  - Bước 3: Bấm vào từng Học sinh -> xem chi tiết từng bài giảng (20 phút, % bài, đã xem hết video hay chưa) + xuất Excel
 */
export default function TeacherCourseProgressPanel({
  courses = [],
  lessons = [],
  createdClasses = [],
  selectedGradeFolder = 'all',
}) {
  const [loading, setLoading] = useState(true);
  const [progressRecords, setProgressRecords] = useState([]);
  const [classMembersByClassId, setClassMembersByClassId] = useState({});
  const [selectedCourseId, setSelectedCourseId] = useState('all');
  const [selectedClassKey, setSelectedClassKey] = useState(null); // null -> xem lưới các lớp; string -> xem danh sách HS lớp đó
  const [searchStudent, setSearchStudent] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'completed' | 'in_progress' | 'no_video' | 'not_started'
  const [expandedStudentKey, setExpandedStudentKey] = useState(null);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [progRes, membersRes] = await Promise.all([
        fetchAllProgressRecordsForTeacher(),
        supabase
          .from('class_members')
          .select('class_id, student_id, joined_at, users(id, full_name, email, school_name)'),
      ]);

      setProgressRecords(progRes.records || []);

      const grouped = {};
      if (!membersRes.error && Array.isArray(membersRes.data)) {
        for (const row of membersRes.data) {
          if (!row?.class_id || !row?.student_id) continue;
          const cid = String(row.class_id);
          if (!grouped[cid]) grouped[cid] = [];
          grouped[cid].push({
            studentId: String(row.student_id),
            studentName: row.users?.full_name || 'Học sinh',
            studentEmail: row.users?.email || '',
            studentSchool: getUserSchoolName(row.users || { id: row.student_id }),
          });
        }
      }
      setClassMembersByClassId(grouped);
    } catch (err) {
      console.error('Lỗi tải thống kê tiến độ khóa học:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  // Danh sách khóa học theo khối đang chọn
  const visibleCourses = useMemo(() => {
    if (selectedGradeFolder === 'all') return courses;
    return courses.filter((c) => normalizeGradeId(c.grade || c.title) === selectedGradeFolder);
  }, [courses, selectedGradeFolder]);

  // Bản đồ bài giảng theo course_id
  const lessonsByCourseId = useMemo(() => {
    const map = {};
    for (const l of lessons) {
      const cid = String(l.course_id || 'standalone');
      if (!map[cid]) map[cid] = [];
      map[cid].push(l);
    }
    return map;
  }, [lessons]);

  // Danh sách bài giảng mục tiêu đang thống kê (của 1 khóa cụ thể hoặc tất cả khóa có bài giảng)
  const activeCoursesScope = useMemo(() => {
    if (selectedCourseId !== 'all') {
      const found = courses.find((c) => String(c.id) === String(selectedCourseId));
      return found ? [found] : [];
    }
    // Ưu tiên các khóa có bài giảng thực tế
    const withLessons = visibleCourses.filter((c) => (lessonsByCourseId[String(c.id)] || []).length > 0);
    return withLessons.length > 0 ? withLessons : visibleCourses;
  }, [courses, visibleCourses, selectedCourseId, lessonsByCourseId]);

  const targetLessons = useMemo(() => {
    const list = [];
    const seen = new Set();
    for (const c of activeCoursesScope) {
      for (const l of lessonsByCourseId[String(c.id)] || []) {
        if (!seen.has(String(l.id))) {
          seen.add(String(l.id));
          list.push({ ...l, _courseTitle: c.title });
        }
      }
    }
    // Nếu đang xem tất cả khóa -> gồm luôn bài giảng tự do nếu không có khóa được chọn
    if (selectedCourseId === 'all' && selectedGradeFolder === 'all') {
      for (const l of lessonsByCourseId['standalone'] || []) {
        if (!seen.has(String(l.id))) {
          seen.add(String(l.id));
          list.push({ ...l, _courseTitle: 'Bài giảng tự do' });
        }
      }
    }
    return list;
  }, [activeCoursesScope, lessonsByCourseId, selectedCourseId, selectedGradeFolder]);

  // Map student_id -> { lessonId -> record }
  const progressByStudentId = useMemo(() => {
    const map = {};
    for (const rec of progressRecords) {
      const sid = String(rec.student_id);
      if (!map[sid]) map[sid] = {};
      map[sid][String(rec.lesson_id)] = rec;
    }
    return map;
  }, [progressRecords]);

  // Gom toàn bộ các LỚP (từ lớp đã tạo trong AdminClasses + lớp thực tế học sinh ghi khi học)
  const classBuckets = useMemo(() => {
    const bucketsMap = new Map(); // canonicalKey -> { key, name, gradeId, classId, studentsMap: Map<studentId, studentInfo> }

    const ensureBucket = (className, gradeIdOverride = null, classId = null) => {
      const cleanName = resolveStudentClassLabel(className);
      const isUnassigned = cleanName === 'Chưa gắn lớp';
      const key = isUnassigned ? '__UNASSIGNED__' : canonicalClassKey(cleanName);
      if (!bucketsMap.has(key)) {
        bucketsMap.set(key, {
          key,
          name: cleanName,
          gradeId: gradeIdOverride || (isUnassigned ? 'other' : normalizeGradeId(cleanName)),
          classId: classId || null,
          studentsMap: new Map(),
        });
      }
      const b = bucketsMap.get(key);
      if (classId && !b.classId) b.classId = classId;
      return b;
    };

    // 1. Đưa các lớp đã tạo trong "Lớp & Học viên" vào trước (lọc theo khối & khóa học nếu đang chọn khóa cụ thể)
    const selectedCourseObj =
      selectedCourseId !== 'all'
        ? courses.find((c) => String(c.id) === String(selectedCourseId))
        : null;

    for (const cls of createdClasses) {
      const gId = getClassGradeId(cls);
      if (selectedGradeFolder !== 'all' && gId !== selectedGradeFolder) continue;

      // Nếu đang lọc 1 khóa có chỉ định lớp cụ thể -> vẫn hiện lớp khớp (và lớp nào có HS học khóa đó sẽ được thêm ở bước 2)
      if (selectedCourseObj) {
        const scope = matchTargetScope(selectedCourseObj.grade, selectedCourseObj.targetClasses, [
          cls.name,
        ]);
        if (!scope.matched) continue;
      }

      const bucket = ensureBucket(cls.name, gId, cls.id);
      const members = classMembersByClassId[String(cls.id)] || [];
      for (const m of members) {
        bucket.studentsMap.set(String(m.studentId), {
          studentId: String(m.studentId),
          studentName: m.studentName,
          studentClass: cls.name,
          studentSchool: m.studentSchool || '',
          isEnrolledMember: true,
        });
      }
    }

    // 2. Gắn thêm học sinh có tiến độ thực tế trong `progressRecords`
    const targetLessonIds = new Set(targetLessons.map((l) => String(l.id)));
    const studentClassLookupFromMembers = new Map();
    for (const cls of createdClasses) {
      for (const m of classMembersByClassId[String(cls.id)] || []) {
        if (!studentClassLookupFromMembers.has(String(m.studentId))) {
          studentClassLookupFromMembers.set(String(m.studentId), cls);
        }
      }
    }

    for (const rec of progressRecords) {
      if (targetLessonIds.size > 0 && !targetLessonIds.has(String(rec.lesson_id))) continue;

      const sid = String(rec.student_id);
      const memberCls = studentClassLookupFromMembers.get(sid);
      const resolvedClass = rec.student_class?.trim() || memberCls?.name || 'Chưa gắn lớp';
      const resolvedGrade = memberCls
        ? getClassGradeId(memberCls)
        : normalizeGradeId(resolvedClass);

      if (
        selectedGradeFolder !== 'all' &&
        resolvedClass !== 'Chưa gắn lớp' &&
        resolvedGrade !== selectedGradeFolder
      ) {
        continue;
      }

      const bucket = ensureBucket(resolvedClass, resolvedGrade, memberCls?.id || null);
      const existing = bucket.studentsMap.get(sid);
      bucket.studentsMap.set(sid, {
        studentId: sid,
        studentName: rec.student_name || existing?.studentName || 'Học sinh',
        studentClass: resolvedClass,
        studentSchool: rec.student_school || existing?.studentSchool || '',
        isEnrolledMember: Boolean(existing?.isEnrolledMember),
      });
    }

    // 3. Tính toán thống kê chi tiết cho từng học sinh & tổng hợp từng lớp
    const result = Array.from(bucketsMap.values()).map((bucket) => {
      const students = Array.from(bucket.studentsMap.values()).map((stu) => {
        const stuProgressMap = progressByStudentId[stu.studentId] || {};
        // Chỉ lấy bài giảng phù hợp với lớp này (hoặc toàn khối)
        const applicableLessons = targetLessons.filter((l) => {
          if (!Array.isArray(l.targetClasses) || l.targetClasses.length === 0) return true;
          if (bucket.key === '__UNASSIGNED__') return true;
          return l.targetClasses.some(
            (tc) => canonicalClassKey(tc) === canonicalClassKey(bucket.name)
          );
        });
        const evalLessons = applicableLessons.length > 0 ? applicableLessons : targetLessons;
        const summary = computeCourseProgressSummary(
          { lessonsCount: evalLessons.length },
          evalLessons,
          stuProgressMap
        );

        const lessonDetails = evalLessons.map((lesson) => {
          const rec = stuProgressMap[String(lesson.id)];
          const reqMin = getLessonRequiredMinutes(lesson);
          const hasVideo = Boolean(lesson.video_url && String(lesson.video_url).trim());
          const metrics = computeLessonProgressMetrics({
            watchedSeconds: rec?.watched_seconds || 0,
            requiredSeconds: reqMin * 60,
            hasVideo,
            videoWatchedSeconds: rec?.video_watched_seconds || 0,
            videoDurationSeconds: rec?.video_duration_seconds || 0,
            videoPercent: rec?.video_percent || 0,
            videoCompleted: rec?.video_completed || false,
          });
          return {
            lessonId: lesson.id,
            title: lesson.title,
            courseTitle: lesson._courseTitle || '',
            requiredMinutes: reqMin,
            hasVideo,
            metrics,
            lastAccessedAt: rec?.last_accessed_at || null,
          };
        });

        return {
          ...stu,
          summary,
          lessonDetails,
        };
      });

      students.sort((a, b) => {
        if (b.summary.percent !== a.summary.percent) return b.summary.percent - a.summary.percent;
        return a.studentName.localeCompare(b.studentName, 'vi');
      });

      const totalStudents = students.length;
      const completedStudents = students.filter((s) => s.summary.isCourseCompleted).length;
      const startedStudents = students.filter((s) => s.summary.startedLessons > 0).length;
      const watchedVideoStudents = students.filter((s) => s.summary.videoCompletedCount > 0).length;
      const avgPercent =
        totalStudents > 0
          ? Math.round(students.reduce((acc, s) => acc + s.summary.percent, 0) / totalStudents)
          : 0;

      return {
        ...bucket,
        students,
        totalStudents,
        completedStudents,
        startedStudents,
        watchedVideoStudents,
        avgPercent,
      };
    });

    // Sắp xếp: Lớp thật lên trước theo tên tự nhiên (10A1..12A10), "Chưa gắn lớp" xuống cuối
    result.sort((a, b) => {
      if (a.key === '__UNASSIGNED__') return 1;
      if (b.key === '__UNASSIGNED__') return -1;
      return a.name.localeCompare(b.name, 'vi', { numeric: true });
    });

    return result;
  }, [
    createdClasses,
    classMembersByClassId,
    progressRecords,
    progressByStudentId,
    targetLessons,
    selectedGradeFolder,
    selectedCourseId,
    courses,
  ]);

  const activeClassBucket = useMemo(
    () => classBuckets.find((b) => b.key === selectedClassKey) || null,
    [classBuckets, selectedClassKey]
  );

  // Lọc danh sách học sinh bên trong lớp đang mở
  const filteredStudents = useMemo(() => {
    if (!activeClassBucket) return [];
    const kw = searchStudent.trim().toLowerCase();
    return activeClassBucket.students.filter((stu) => {
      const matchKw =
        !kw ||
        stu.studentName.toLowerCase().includes(kw) ||
        (stu.studentSchool || '').toLowerCase().includes(kw);
      if (!matchKw) return false;
      if (statusFilter === 'completed') return stu.summary.isCourseCompleted;
      if (statusFilter === 'in_progress') {
        return stu.summary.startedLessons > 0 && !stu.summary.isCourseCompleted;
      }
      if (statusFilter === 'not_started') return stu.summary.startedLessons === 0;
      if (statusFilter === 'no_video') {
        return (
          stu.summary.videoLessonsCount > 0 &&
          stu.summary.videoCompletedCount < stu.summary.videoLessonsCount
        );
      }
      return true;
    });
  }, [activeClassBucket, searchStudent, statusFilter]);

  const handleExportClassExcel = () => {
    if (!activeClassBucket || filteredStudents.length === 0) {
      alert('Không có dữ liệu học sinh trong lớp này để xuất Excel.');
      return;
    }
    const courseLabel =
      selectedCourseId === 'all'
        ? 'Tất cả khóa học'
        : courses.find((c) => String(c.id) === String(selectedCourseId))?.title || 'Khóa học';

    exportTableToExcel({
      filename: `Tien_Do_Khoa_Hoc_${activeClassBucket.name}`,
      sheetName: `Lop_${activeClassBucket.name}`,
      title: `BÁO CÁO TIẾN ĐỘ HỌC KHÓA HỌC - LỚP ${activeClassBucket.name.toUpperCase()}`,
      subtitle: `Phạm vi: ${courseLabel} • Tổng số bài: ${targetLessons.length} • Xuất lúc ${formatVietnamDateTime(
        new Date().toISOString()
      )}`,
      headers: [
        'STT',
        'Họ và tên học sinh',
        'Lớp',
        'Trường',
        'Bài đã xong',
        'Tiến độ (%)',
        'Thời gian đã học',
        'Thời gian còn lại',
        'Trạng thái xem Video',
        'Lần học gần nhất',
      ],
      rows: filteredStudents.map((stu, idx) => {
        const s = stu.summary;
        const videoText =
          s.videoLessonsCount === 0
            ? 'Không có video'
            : s.videoCompletedCount === s.videoLessonsCount
            ? `Đã xem hết (${s.videoCompletedCount}/${s.videoLessonsCount} video)`
            : s.videoStartedCount > 0
            ? `Đang xem (${s.videoCompletedCount}/${s.videoLessonsCount} video xong)`
            : `Chưa xem video (0/${s.videoLessonsCount})`;
        return [
          idx + 1,
          stu.studentName,
          stu.studentClass,
          stu.studentSchool || '—',
          `${s.completedLessons}/${s.totalLessons} bài`,
          s.percent,
          formatMinutesShort(s.totalWatchedSeconds),
          s.isCourseCompleted ? 'Đã hoàn thành' : formatRemainingTime(s.remainingSeconds),
          videoText,
          s.lastAccessedAt ? formatVietnamDateTime(s.lastAccessedAt) : 'Chưa học',
        ];
      }),
      summaryLines: [
        `Sĩ số lớp: ${activeClassBucket.totalStudents} học sinh | Hoàn thành 100%: ${activeClassBucket.completedStudents} HS | Tiến độ trung bình: ${activeClassBucket.avgPercent}%`,
      ],
    });
  };

  // Nhóm lớp theo Khối khi đang xem tổng quan
  const groupedByGrade = useMemo(() => {
    const map = {};
    for (const g of GRADE_BUCKETS) map[g.id] = [];
    for (const b of classBuckets) {
      const gId = map[b.gradeId] ? b.gradeId : 'other';
      map[gId].push(b);
    }
    return GRADE_BUCKETS.map((g) => ({ ...g, items: map[g.id] })).filter((g) => g.items.length > 0);
  }, [classBuckets]);

  return (
    <div className="space-y-6">
      {/* THANH LỌC KHÓA HỌC & LÀM MỚI */}
      <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-[#008B8B]">
            <BookOpen size={15} /> Lọc khóa học:
          </div>
          <select
            value={selectedCourseId}
            onChange={(e) => {
              setSelectedCourseId(e.target.value);
              setSelectedClassKey(null);
            }}
            className="flex-1 min-w-[220px] max-w-md px-3.5 py-2 bg-white border border-[#5F9EA0]/45 rounded-xl text-sm font-bold text-[#255456] focus:border-[#008B8B] outline-none"
          >
            <option value="all">
              Tất cả khóa học trong khối ({visibleCourses.length} khóa • {targetLessons.length} bài)
            </option>
            {visibleCourses.map((c) => {
              const cnt = (lessonsByCourseId[String(c.id)] || []).length;
              return (
                <option key={c.id} value={c.id}>
                  [{c.grade}] {c.title} ({cnt} bài giảng)
                </option>
              );
            })}
          </select>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#48D1CC] text-[#007575] hover:bg-[#AFEEEE]/40 text-xs font-black transition-colors shrink-0"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới dữ liệu
        </button>
      </div>

      {/* ================================================================= */}
      {/* CHẾ ĐỘ A: DANH SÁCH CÁC LỚP CHIA THEO KHỐI (BẤM VÀO LỚP ĐỂ XEM HS) */}
      {/* ================================================================= */}
      {!activeClassBucket ? (
        loading ? (
          <div className="py-12 text-center text-[#008B8B] font-bold">
            Đang tổng hợp tiến độ học tập theo từng lớp...
          </div>
        ) : classBuckets.length === 0 ? (
          <div className="bg-white border border-dashed border-[#5F9EA0]/50 rounded-3xl p-12 text-center space-y-2">
            <Users size={42} className="mx-auto text-[#5F9EA0]/50" />
            <h3 className="font-black text-[#255456] text-lg">Chưa có lớp học hoặc lượt học nào</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              Hãy tạo lớp trong mục <strong>Lớp &amp; Học viên</strong> (VD: 12A1, 12A2...) hoặc chờ học sinh mở học bài giảng — hệ thống sẽ tự động chia nhóm và hiện tiến độ tại đây.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByGrade.map((group) => (
              <div key={group.id} className="space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black border ${group.badgeCls}`}
                  >
                    📁 {group.label}
                  </span>
                  <span className="text-xs font-bold text-[#5F9EA0]">
                    {group.items.length} lớp học
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {group.items.map((bucket) => (
                    <button
                      key={bucket.key}
                      type="button"
                      onClick={() => {
                        setSelectedClassKey(bucket.key);
                        setSearchStudent('');
                        setStatusFilter('all');
                        setExpandedStudentKey(null);
                      }}
                      className="ios-tap text-left bg-white hover:bg-[#FAFDFD] border-2 border-[#AFEEEE]/85 hover:border-[#008B8B] rounded-2xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-3 group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white flex items-center justify-center shrink-0 shadow-xs">
                            <FolderOpen size={19} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-black text-[#255456] text-base truncate group-hover:text-[#008B8B]">
                              {bucket.name === 'Chưa gắn lớp' ? 'Học sinh tự do' : `Lớp ${bucket.name}`}
                            </div>
                            <div className="text-[11px] font-semibold text-[#5F9EA0]">
                              {bucket.totalStudents} học sinh • {bucket.startedStudents} đã vào học
                            </div>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-black px-2 py-0.5 rounded-full shrink-0 ${
                            bucket.avgPercent >= 80
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : bucket.avgPercent > 0
                              ? 'bg-[#AFEEEE]/50 text-[#007575]'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {bucket.avgPercent}%
                        </span>
                      </div>

                      {/* Thanh tiến độ trung bình của cả lớp */}
                      <div className="space-y-1.5">
                        <div className="w-full h-2 rounded-full bg-[#E8F4F4] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#008B8B] to-[#20B2AA] transition-all duration-500"
                            style={{ width: `${bucket.avgPercent}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 size={12} /> Xong 100%: {bucket.completedStudents}/{bucket.totalStudents}
                          </span>
                          <span className="text-[#007575] inline-flex items-center gap-1">
                            <Video size={12} /> Xem video: {bucket.watchedVideoStudents}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] font-black text-[#008B8B] group-hover:translate-x-0.5 transition-transform pt-1 border-t border-gray-100">
                        Bấm xem danh sách học sinh lớp này →
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* ================================================================= */
        /* CHẾ ĐỘ B: DANH SÁCH CHI TIẾT HỌC SINH CỦA LỚP ĐANG CHỌN            */
        /* ================================================================= */
        <div className="space-y-4">
          <div className="bg-white border border-[#AFEEEE] rounded-2xl p-4 md:p-5 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedClassKey(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 border border-[#AFEEEE] text-[#007575] font-black text-xs transition-colors"
                >
                  <ArrowLeft size={14} /> Chọn lớp khác
                </button>
                <div>
                  <h3 className="text-lg font-black text-[#255456] flex items-center gap-2">
                    <GraduationCap size={20} className="text-[#008B8B]" />
                    {activeClassBucket.name === 'Chưa gắn lớp'
                      ? 'Học sinh tự do (Chưa gắn lớp)'
                      : `Lớp ${activeClassBucket.name}`}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Sĩ số: <strong>{activeClassBucket.totalStudents}</strong> HS • Hoàn thành 100%:{' '}
                    <strong className="text-emerald-700">{activeClassBucket.completedStudents}</strong> •
                    Tiến độ TB: <strong className="text-[#008B8B]">{activeClassBucket.avgPercent}%</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportClassExcel}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-colors shrink-0"
              >
                <Download size={15} /> Xuất Excel tiến độ lớp
              </button>
            </div>

            {/* Tìm kiếm & Lọc trạng thái */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search size={15} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                <input
                  type="text"
                  value={searchStudent}
                  onChange={(e) => setSearchStudent(e.target.value)}
                  placeholder="Tìm theo tên học sinh hoặc tên trường..."
                  className="w-full pl-9 pr-3 py-2 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm outline-none focus:border-[#008B8B]"
                />
              </div>
              <div className="md:col-span-6 flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: `Tất cả (${activeClassBucket.totalStudents})` },
                  { id: 'completed', label: 'Hoàn thành 100%' },
                  { id: 'in_progress', label: 'Đang học' },
                  { id: 'no_video', label: 'Chưa xem hết video' },
                  { id: 'not_started', label: 'Chưa học' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      statusFilter === opt.id
                        ? 'bg-[#008B8B] text-white border-[#008B8B]'
                        : 'bg-white text-[#367588] border-[#AFEEEE] hover:bg-[#F4FAFA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* BẢNG DANH SÁCH HỌC SINH */}
          {filteredStudents.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#5F9EA0]/50 p-10 text-center text-sm text-gray-500">
              Không có học sinh nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="bg-[#F4FAFA] border-b border-[#AFEEEE] text-[11px] font-black uppercase text-[#367588]">
                      <th className="py-3 px-4">Học sinh</th>
                      <th className="py-3 px-3 text-center">Bài đã xong</th>
                      <th className="py-3 px-3 w-48">Tiến độ khóa (%)</th>
                      <th className="py-3 px-3">Thời gian học</th>
                      <th className="py-3 px-3">Trạng thái xem Video</th>
                      <th className="py-3 px-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {filteredStudents.map((stu) => {
                      const s = stu.summary;
                      const isExpanded = expandedStudentKey === stu.studentId;
                      return (
                        <React.Fragment key={stu.studentId}>
                          <tr
                            onClick={() =>
                              setExpandedStudentKey(isExpanded ? null : stu.studentId)
                            }
                            className="hover:bg-[#F4FAFA]/80 cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#255456]">{stu.studentName}</div>
                              <div className="text-[11px] text-[#5F9EA0]">
                                {stu.studentClass}
                                {stu.studentSchool ? ` • 🏫 ${stu.studentSchool}` : ''}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 text-center">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                                  s.isCourseCompleted
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : s.completedLessons > 0
                                    ? 'bg-[#AFEEEE]/45 text-[#007575]'
                                    : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                {s.completedLessons}/{s.totalLessons} bài
                              </span>
                            </td>

                            <td className="py-3.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2.5 rounded-full bg-gray-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      s.percent >= 100
                                        ? 'bg-emerald-500'
                                        : s.percent > 0
                                        ? 'bg-[#008B8B]'
                                        : 'bg-gray-300'
                                    }`}
                                    style={{ width: `${s.percent}%` }}
                                  />
                                </div>
                                <span className="font-black text-xs text-[#255456] w-9 text-right">
                                  {s.percent}%
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 px-3">
                              <div className="text-xs font-bold text-[#255456] inline-flex items-center gap-1">
                                <Clock size={12} className="text-[#008B8B]" />
                                {formatMinutesShort(s.totalWatchedSeconds)} /{' '}
                                {formatMinutesShort(s.totalRequiredSeconds)}
                              </div>
                              <div className="text-[11px] text-gray-500">
                                {s.isCourseCompleted
                                  ? '✅ Đủ thời lượng hoàn thành'
                                  : formatRemainingTime(s.remainingSeconds, { compact: true })}
                              </div>
                            </td>

                            <td className="py-3.5 px-3">
                              {s.videoLessonsCount === 0 ? (
                                <span className="text-xs font-semibold text-gray-400">
                                  Không có video
                                </span>
                              ) : s.videoCompletedCount === s.videoLessonsCount ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                                  <PlayCircle size={13} /> Đã xem hết ({s.videoCompletedCount}/
                                  {s.videoLessonsCount})
                                </span>
                              ) : s.videoStartedCount > 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg">
                                  <Video size={13} /> Đang xem ({s.videoCompletedCount}/
                                  {s.videoLessonsCount} xong)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                                  <AlertCircle size={13} /> Chưa xem video
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#008B8B] hover:underline"
                              >
                                {isExpanded ? (
                                  <>
                                    Thu gọn <ChevronUp size={14} />
                                  </>
                                ) : (
                                  <>
                                    Xem bài <ChevronDown size={14} />
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>

                          {/* BẢNG CHI TIẾT TỪNG BÀI GIẢNG KHI BẤM VÀO HỌC SINH */}
                          {isExpanded && (
                            <tr className="bg-[#FAFDFD]">
                              <td colSpan={6} className="p-4 border-t border-[#AFEEEE]/60">
                                <div className="space-y-2">
                                  <div className="text-xs font-black text-[#007575] uppercase">
                                    Chi tiết từng bài giảng của {stu.studentName} ({stu.lessonDetails.length} bài)
                                  </div>
                                  {stu.lessonDetails.length === 0 ? (
                                    <p className="text-xs text-gray-500">
                                      Khóa học hiện chưa có bài giảng thực tế nào được tải lên.
                                    </p>
                                  ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      {stu.lessonDetails.map((ld, idx) => (
                                        <div
                                          key={ld.lessonId}
                                          className="bg-white rounded-xl border border-[#AFEEEE] p-3 flex flex-col gap-2"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="font-bold text-xs text-[#255456] truncate">
                                                Bài {idx + 1}: {ld.title}
                                              </div>
                                              {ld.courseTitle && (
                                                <div className="text-[10px] text-[#5F9EA0] truncate">
                                                  {ld.courseTitle}
                                                </div>
                                              )}
                                            </div>
                                            <span
                                              className={`text-[11px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                                                ld.metrics.isCompleted
                                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                  : ld.metrics.progressPercent > 0
                                                  ? 'bg-[#AFEEEE]/50 text-[#007575]'
                                                  : 'bg-gray-100 text-gray-500'
                                              }`}
                                            >
                                              {ld.metrics.isCompleted
                                                ? '100% ✓'
                                                : `${ld.metrics.progressPercent}%`}
                                            </span>
                                          </div>

                                          <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
                                            <div
                                              className={`h-full rounded-full ${
                                                ld.metrics.isCompleted
                                                  ? 'bg-emerald-500'
                                                  : 'bg-[#008B8B]'
                                              }`}
                                              style={{ width: `${ld.metrics.progressPercent}%` }}
                                            />
                                          </div>

                                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                                            <span>
                                              ⏱️ Học:{' '}
                                              <strong>{formatMmSs(ld.metrics.watchedSeconds)}</strong> /{' '}
                                              {ld.requiredMinutes}:00
                                              {!ld.metrics.isCompleted && (
                                                <span className="text-[#007575] ml-1">
                                                  ({formatRemainingTime(ld.metrics.remainingSeconds, { compact: true })})
                                                </span>
                                              )}
                                            </span>
                                            <span>
                                              {!ld.hasVideo ? (
                                                <span className="text-gray-400">Không có video</span>
                                              ) : ld.metrics.videoCompleted ? (
                                                <span className="text-emerald-700 font-bold">
                                                  🎬 Đã xem hết video ({ld.metrics.videoPercent}%)
                                                </span>
                                              ) : ld.metrics.videoPercent > 0 ? (
                                                <span className="text-sky-700 font-bold">
                                                  🎬 Đang xem video ({ld.metrics.videoPercent}%)
                                                </span>
                                              ) : (
                                                <span className="text-amber-700 font-bold">
                                                  🎬 Chưa xem video
                                                </span>
                                              )}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
