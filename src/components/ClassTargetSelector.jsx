import React, { useMemo, useState } from 'react';
import { Globe, Target, Plus, X, Users, Check, Sparkles } from 'lucide-react';
import { normalizeGradeId } from '../utils/gradeHierarchy';
import {
  STANDARD_CLASSES_BY_GRADE,
  canonicalClassKey,
  normalizeTargetClassesList,
} from '../utils/courseClassTarget';

/**
 * Bộ chọn phạm vi đăng Khóa học / Bài giảng:
 *  - Chế độ 1: Đăng cho TOÀN KHỐI (VD: toàn Khối 12 — mọi lớp 12A1..12A10 đều thấy)
 *  - Chế độ 2: Chọn đích danh 1 hoặc nhiều LỚP CỤ THỂ (lấy từ Lớp đã tạo trong "Lớp & Học viên"
 *              + gợi ý 10 lớp chuẩn 12A1..12A10 / 11A1..11A10 / 10A1..10A10 + gõ thêm lớp tùy ý)
 */
export default function ClassTargetSelector({
  grade = 'Khối 12',
  value = [],
  onChange,
  createdClasses = [],
  label = 'Phạm vi lớp áp dụng',
  wholeGradeHelper = 'Mọi học sinh thuộc khối này đều vào xem & học được',
  compact = false,
}) {
  const [customClassInput, setCustomClassInput] = useState('');
  const [forceSpecificMode, setForceSpecificMode] = useState(false);

  const selectedList = useMemo(() => normalizeTargetClassesList(value), [value]);
  const selectedKeys = useMemo(
    () => new Set(selectedList.map(canonicalClassKey)),
    [selectedList]
  );

  const isSpecificMode = forceSpecificMode || selectedList.length > 0;
  const gradeId = normalizeGradeId(grade);
  const gradeDisplay = grade && grade !== 'Tất cả khối' ? grade : 'Tất cả các khối';

  // Lớp giáo viên đã tạo trong "Lớp & Học viên" — ưu tiên lớp cùng khối lên trước
  const createdSameGrade = useMemo(() => {
    if (gradeId === 'other') return createdClasses;
    return createdClasses.filter((c) => c.gradeId === gradeId);
  }, [createdClasses, gradeId]);

  const createdOtherGrades = useMemo(() => {
    if (gradeId === 'other') return [];
    return createdClasses.filter((c) => c.gradeId !== gradeId);
  }, [createdClasses, gradeId]);

  // 10 lớp chuẩn theo khối (VD: 12A1..12A10) trừ các lớp đã nằm trong createdSameGrade để đỡ trùng lặp
  const standardPresets = useMemo(() => {
    const base = STANDARD_CLASSES_BY_GRADE[gradeId] || [];
    const createdKeys = new Set(createdSameGrade.map((c) => canonicalClassKey(c.name)));
    return base.filter((name) => !createdKeys.has(canonicalClassKey(name)));
  }, [gradeId, createdSameGrade]);

  const toggleClass = (className) => {
    const clean = String(className || '').trim();
    if (!clean) return;
    const key = canonicalClassKey(clean);
    if (selectedKeys.has(key)) {
      const next = selectedList.filter((item) => canonicalClassKey(item) !== key);
      onChange(next);
    } else {
      onChange([...selectedList, clean]);
    }
  };

  const selectAllCreatedOfGrade = () => {
    const names = createdSameGrade.map((c) => c.name);
    onChange(normalizeTargetClassesList([...selectedList, ...names]));
  };

  const selectAllStandardOfGrade = () => {
    const names = STANDARD_CLASSES_BY_GRADE[gradeId] || [];
    onChange(normalizeTargetClassesList([...selectedList, ...names]));
  };

  const handleAddCustom = () => {
    const raw = customClassInput.trim();
    if (!raw) return;
    const added = normalizeTargetClassesList(raw);
    onChange(normalizeTargetClassesList([...selectedList, ...added]));
    setCustomClassInput('');
  };

  const switchToWholeGrade = () => {
    setForceSpecificMode(false);
    onChange([]);
  };

  const switchToSpecific = () => {
    setForceSpecificMode(true);
  };

  return (
    <div
      className={`bg-white rounded-2xl border border-[#AFEEEE] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 md:p-5 space-y-3.5'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-[#008B8B] flex items-center gap-1.5">
            <Target size={14} /> {label}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5">
            {isSpecificMode
              ? 'Chỉ định cụ thể các lớp được giao khóa/bài giảng này (học sinh đúng lớp sẽ thấy nổi bật ngay).'
              : wholeGradeHelper}
          </p>
        </div>

        {/* 2 nút chọn chế độ: Toàn Khối vs Lớp Cụ Thể */}
        <div className="inline-flex items-center bg-[#F4FAFA] p-1 rounded-xl border border-[#AFEEEE] shrink-0 self-start">
          <button
            type="button"
            onClick={switchToWholeGrade}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              !isSpecificMode
                ? 'bg-[#008B8B] text-white shadow-xs'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <Globe size={13} /> Toàn {gradeDisplay}
          </button>
          <button
            type="button"
            onClick={switchToSpecific}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
              isSpecificMode
                ? 'bg-[#008B8B] text-white shadow-xs'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <Users size={13} /> Chọn lớp cụ thể
            {selectedList.length > 0 && (
              <span className="bg-white/25 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                {selectedList.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {isSpecificMode && (
        <div className="space-y-3 pt-2 border-t border-[#AFEEEE]/60">
          {/* Nhóm 1: Các lớp đã tạo trong mục "Lớp & Học viên" */}
          {createdSameGrade.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-[#255456] inline-flex items-center gap-1">
                  <Sparkles size={12} className="text-[#008B8B]" /> Lớp đã tạo trong &ldquo;Lớp &amp; Học viên&rdquo; ({createdSameGrade.length})
                </span>
                <button
                  type="button"
                  onClick={selectAllCreatedOfGrade}
                  className="text-[11px] font-bold text-[#008B8B] hover:underline"
                >
                  Chọn tất cả lớp đã tạo
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {createdSameGrade.map((cls) => {
                  const active = selectedKeys.has(canonicalClassKey(cls.name));
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => toggleClass(cls.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-xs'
                          : 'bg-[#E8F8F8] text-[#007575] border-[#48D1CC]/70 hover:bg-[#AFEEEE]/60'
                      }`}
                    >
                      {active && <Check size={12} />}
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lớp đã tạo thuộc khối khác (nếu giáo viên muốn giao chéo lớp) */}
          {createdOtherGrades.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#5F9EA0]">
                Lớp đã tạo thuộc khối khác ({createdOtherGrades.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {createdOtherGrades.map((cls) => {
                  const active = selectedKeys.has(canonicalClassKey(cls.name));
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => toggleClass(cls.name)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#008B8B] text-white border-[#008B8B]'
                          : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE] hover:border-[#008B8B]'
                      }`}
                    >
                      {active && <Check size={11} />}
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nhóm 2: Gợi ý nhanh 10 lớp chuẩn theo Khối (12A1..12A10, 11A1..11A10, 10A1..10A10) */}
          {standardPresets.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#5F9EA0]">
                  Chọn nhanh lớp theo {gradeDisplay} ({standardPresets[0]} → {standardPresets[standardPresets.length - 1]})
                </span>
                <button
                  type="button"
                  onClick={selectAllStandardOfGrade}
                  className="text-[11px] font-bold text-[#008B8B] hover:underline"
                >
                  Chọn cả 10 lớp
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {standardPresets.map((clsName) => {
                  const active = selectedKeys.has(canonicalClassKey(clsName));
                  return (
                    <button
                      key={clsName}
                      type="button"
                      onClick={() => toggleClass(clsName)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#008B8B] text-white border-[#008B8B]'
                          : 'bg-white text-[#255456] border-gray-200 hover:border-[#008B8B] hover:bg-[#F4FAFA]'
                      }`}
                    >
                      {active && <Check size={11} />}
                      {clsName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Nhóm 3: Tự nhập thêm tên lớp (VD: 12B1, 12 Chuyên Lý...) */}
          <div className="flex gap-2">
            <input
              type="text"
              value={customClassInput}
              onChange={(e) => setCustomClassInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
              placeholder="Gõ thêm tên lớp (VD: 12B1, 12C2 — cách nhau bằng dấu phẩy)..."
              className="flex-1 px-3 py-1.5 text-xs bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] outline-none"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              className="px-3 py-1.5 bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1 shrink-0"
            >
              <Plus size={13} /> Thêm lớp
            </button>
          </div>

          {/* Danh sách chip các lớp đang được chọn */}
          {selectedList.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 bg-[#F4FAFA] p-2.5 rounded-xl border border-[#AFEEEE]/80">
              <span className="text-[11px] font-black text-[#007575] mr-1">
                Đã chọn ({selectedList.length} lớp):
              </span>
              {selectedList.map((clsName) => (
                <span
                  key={clsName}
                  className="inline-flex items-center gap-1 bg-white border border-[#48D1CC] text-[#006D5B] text-xs font-bold px-2.5 py-0.5 rounded-full shadow-2xs"
                >
                  {clsName}
                  <button
                    type="button"
                    onClick={() => toggleClass(clsName)}
                    className="text-gray-400 hover:text-red-500"
                    title="Bỏ chọn lớp này"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => onChange([])}
                className="ml-auto text-[11px] font-bold text-red-500 hover:underline"
              >
                Xóa tất cả
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-medium">
              Bạn chưa chọn lớp cụ thể nào — nếu lưu ngay, hệ thống sẽ áp dụng cho <strong>Toàn {gradeDisplay}</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
