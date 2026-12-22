import React, { useEffect, useRef, useState } from 'react';
import { Folder, FolderOpen, GraduationCap, ChevronRight, Home, Settings2 } from 'lucide-react';
import { GRADE_BUCKETS, getGradeLabel, isClassArchived } from '../utils/gradeHierarchy';
import SchoolYearManagerModal from './SchoolYearManagerModal';

/**
 * Thanh điều hướng thư mục 3 tầng dùng chung cho mọi trang quản trị Giáo viên:
 *   Cấp 1: Khối (Khối 10 / Khối 11 / Khối 12 / ĐGNL & Khác)
 *   Cấp 2: Lớp học thuộc khối đó (VD: 10A1, 12A1...)
 *   Cấp 3: Thư mục đề / tài liệu bên trong lớp hoặc kho đề
 *
 * Kèm thanh Breadcrumb rõ ràng để bấm nhảy ngược lại từng cấp bất cứ lúc nào.
 */
export default function GradeClassFolderExplorer({
  selectedGrade = 'all',
  onSelectGrade,
  gradeCounts = {},
  classesInGrade = [],
  selectedClassId = 'all',
  onSelectClass,
  classCounts = {},
  unassignedClassCount = null,
  foldersInScope = [],
  selectedFolderId = 'all',
  onSelectFolder,
  folderCounts = {},
  showUnassignedClassOption = true,
  showFolderLevel = true,
  showManageClassesButton = true,
  onClassesMutated = null,
  itemUnitLabel = 'mục',
  rightSlot = null,
}) {
  const [showYearModal, setShowYearModal] = useState(false);
  const hadValidClassSelectionRef = useRef(false);
  const activeClasses = classesInGrade.filter((c) => !isClassArchived(c));
  const archivedClassCount = classesInGrade.length - activeClasses.length;
  const activeClassObj = activeClasses.find((c) => String(c.id) === String(selectedClassId)) || null;
  const activeFolderObj = foldersInScope.find((f) => String(f.id) === String(selectedFolderId)) || null;

  useEffect(() => {
    if (selectedClassId === 'all' || selectedClassId === 'unassigned') {
      hadValidClassSelectionRef.current = false;
      return;
    }
    if (activeClassObj) {
      hadValidClassSelectionRef.current = true;
    } else if (hadValidClassSelectionRef.current) {
      hadValidClassSelectionRef.current = false;
      onSelectClass?.('all');
      onSelectFolder?.('all');
    }
  }, [selectedClassId, activeClassObj, onSelectClass, onSelectFolder]);

  return (
    <div className="bg-white/95 rounded-2xl border border-[#AFEEEE] shadow-xs p-4 space-y-3.5">
      {/* BREADCRUMB ĐƯỜNG DẪN THƯ MỤC HIỆN TẠI */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#AFEEEE]/60">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#367588]">
          <button
            type="button"
            onClick={() => {
              onSelectGrade?.('all');
              onSelectClass?.('all');
              onSelectFolder?.('all');
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
              selectedGrade === 'all' && selectedClassId === 'all' && selectedFolderId === 'all'
                ? 'bg-[#008B8B] text-white font-black'
                : 'bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 text-[#007575]'
            }`}
          >
            <Home size={13} /> Tất cả Khối
          </button>

          {selectedGrade !== 'all' && (
            <>
              <ChevronRight size={14} className="text-[#5F9EA0]" />
              <button
                type="button"
                onClick={() => {
                  onSelectClass?.('all');
                  onSelectFolder?.('all');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                  selectedClassId === 'all' && selectedFolderId === 'all'
                    ? 'bg-[#008B8B] text-white font-black'
                    : 'bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 text-[#007575]'
                }`}
              >
                <FolderOpen size={13} /> {getGradeLabel(selectedGrade)}
              </button>
            </>
          )}

          {selectedClassId !== 'all' && (
            <>
              <ChevronRight size={14} className="text-[#5F9EA0]" />
              <button
                type="button"
                onClick={() => onSelectFolder?.('all')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                  selectedFolderId === 'all'
                    ? 'bg-[#008B8B] text-white font-black'
                    : 'bg-[#F4FAFA] hover:bg-[#AFEEEE]/45 text-[#007575]'
                }`}
              >
                <GraduationCap size={13} />{' '}
                {selectedClassId === 'unassigned'
                  ? 'Chưa gắn lớp'
                  : activeClassObj
                  ? `Lớp ${activeClassObj.name}`
                  : 'Lớp đã chọn'}
              </button>
            </>
          )}

          {selectedFolderId !== 'all' && (
            <>
              <ChevronRight size={14} className="text-[#5F9EA0]" />
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#006D5B] text-white font-black">
                <Folder size={13} />{' '}
                {selectedFolderId === 'unassigned' || selectedFolderId === 'general'
                  ? 'Chưa phân thư mục / Chung'
                  : activeFolderObj?.name || 'Thư mục'}
              </span>
            </>
          )}
        </div>

        {rightSlot}
      </div>

      {/* CẤP 1: THƯ MỤC KHỐI (KHỐI 10 / KHỐI 11 / KHỐI 12 / ĐGNL) */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#5F9EA0]">
          1. Chọn Khối Lớp
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectGrade?.('all');
              onSelectClass?.('all');
              onSelectFolder?.('all');
            }}
            className={`px-3 py-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
              selectedGrade === 'all'
                ? 'bg-[#AFEEEE]/45 border-[#008B8B] text-[#006D5B] shadow-xs'
                : 'bg-[#FAFDFD] border-[#AFEEEE]/60 text-[#367588] hover:border-[#48D1CC]'
            }`}
          >
            <span className="font-black text-xs truncate">📁 Tất cả khối</span>
            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white text-[#007575] shrink-0">
              {gradeCounts.all ?? 0}
            </span>
          </button>

          {GRADE_BUCKETS.map((g) => {
            const active = selectedGrade === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  onSelectGrade?.(g.id);
                  onSelectClass?.('all');
                  onSelectFolder?.('all');
                }}
                className={`px-3 py-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#AFEEEE]/50 border-[#008B8B] text-[#006D5B] shadow-xs'
                    : 'bg-[#FAFDFD] border-[#AFEEEE]/60 text-[#255456] hover:border-[#48D1CC]'
                }`}
              >
                <span className="font-black text-xs truncate inline-flex items-center gap-1.5">
                  {active ? (
                    <FolderOpen size={15} className="text-[#008B8B] shrink-0" />
                  ) : (
                    <Folder size={15} className="text-[#5F9EA0] shrink-0" />
                  )}
                  <span className="truncate">{g.label}</span>
                </span>
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white text-[#007575] shrink-0">
                  {gradeCounts[g.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* CẤP 2: THƯ MỤC LỚP HỌC TRONG KHỐI + NÚT THÊM / SỬA / XÓA LỚP CUỐI NĂM */}
      {(activeClasses.length > 0 || showManageClassesButton || (showUnassignedClassOption && unassignedClassCount !== null)) && (
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#5F9EA0]">
              2. Chọn Lớp {selectedGrade !== 'all' ? `thuộc ${getGradeLabel(selectedGrade)}` : '(tất cả các khối)'}
              {archivedClassCount > 0 && (
                <span className="ml-1.5 text-[10px] font-bold normal-case text-gray-400">
                  (đã ẩn {archivedClassCount} lớp năm cũ)
                </span>
              )}
            </div>
            {showManageClassesButton && (
              <button
                type="button"
                onClick={() => setShowYearModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F4FAFA] hover:bg-[#008B8B] text-[#007575] hover:text-white border border-[#48D1CC]/70 text-[11px] font-black transition-colors shadow-2xs"
                title="Thêm, sửa tên/khối, lên lớp tự động hoặc xóa các lớp khi hết năm học"
              >
                <Settings2 size={13} /> Thêm / Sửa / Xóa lớp (Cuối năm)
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectClass?.('all');
                onSelectFolder?.('all');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                selectedClassId === 'all'
                  ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-xs'
                  : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE] hover:border-[#48D1CC]'
              }`}
            >
              <span>Tất cả lớp ({activeClasses.length})</span>
            </button>

            {activeClasses.map((cls) => {
              const active = String(selectedClassId) === String(cls.id);
              const count = classCounts[String(cls.id)] ?? 0;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => {
                    onSelectClass?.(String(cls.id));
                    onSelectFolder?.('all');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-xs'
                      : 'bg-white text-[#255456] border-[#AFEEEE] hover:border-[#008B8B] hover:bg-[#F4FAFA]'
                  }`}
                >
                  <GraduationCap size={14} className={active ? 'text-[#7FFFD4]' : 'text-[#008B8B]'} />
                  <span>{cls.name}</span>
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F4FAFA] text-[#367588]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {showUnassignedClassOption && unassignedClassCount !== null && (
              <button
                type="button"
                onClick={() => {
                  onSelectClass?.('unassigned');
                  onSelectFolder?.('all');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                  selectedClassId === 'unassigned'
                    ? 'bg-[#255456] text-white border-[#255456]'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-[#5F9EA0]'
                }`}
              >
                <span>📦 Kho chung / Chưa gắn lớp</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                    selectedClassId === 'unassigned'
                      ? 'bg-white/20 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {unassignedClassCount}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* CẤP 3: THƯ MỤC ĐỀ / BÀI HỌC TRONG LỚP HOẶC KHO ĐÃ CHỌN */}
      {showFolderLevel && foldersInScope.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="text-[11px] font-black uppercase tracking-wider text-[#5F9EA0]">
            3. Thư Mục {activeClassObj ? `trong lớp ${activeClassObj.name}` : `đề / chuyên đề`} ({foldersInScope.length})
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelectFolder?.('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                selectedFolderId === 'all'
                  ? 'bg-[#006D5B] text-white border-[#006D5B] shadow-xs'
                  : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE] hover:border-[#48D1CC]'
              }`}
            >
              📂 Tất cả thư mục
            </button>

            <button
              type="button"
              onClick={() => onSelectFolder?.('general')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                selectedFolderId === 'general' || selectedFolderId === 'unassigned'
                  ? 'bg-[#006D5B] text-white border-[#006D5B]'
                  : 'bg-white text-gray-600 border-[#AFEEEE] hover:border-[#48D1CC]'
              }`}
            >
              <span>📁 Chung / Chưa phân mục</span>
              {folderCounts.general !== undefined && (
                <span className="text-[10px] font-black opacity-80">({folderCounts.general})</span>
              )}
            </button>

            {foldersInScope.map((folder) => {
              const active = String(selectedFolderId) === String(folder.id);
              const count = folderCounts[String(folder.id)];
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => onSelectFolder?.(String(folder.id))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#006D5B] text-white border-[#006D5B] shadow-xs'
                      : 'bg-white text-[#007575] border-[#AFEEEE] hover:border-[#008B8B] hover:bg-[#F4FAFA]'
                  }`}
                >
                  <Folder size={13} className={active ? 'text-[#7FFFD4]' : 'text-[#008B8B]'} />
                  <span>{folder.name}</span>
                  {count !== undefined && (
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-[#F4FAFA] text-[#367588]'
                      }`}
                    >
                      {count} {itemUnitLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showYearModal && (
        <SchoolYearManagerModal
          onClose={() => setShowYearModal(false)}
          onChanged={() => onClassesMutated?.()}
        />
      )}
    </div>
  );
}
