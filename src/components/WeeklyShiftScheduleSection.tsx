import React, { useState, useMemo, useEffect } from 'react';
import { useAppStore } from '../store';
import {
  DayOfWeekCode,
  ShiftTimeSlot,
  ShiftScheduleEntry,
  Role,
} from '../types';
import {
  DEFAULT_TASKS_BY_POSITION,
  DEFAULT_STATIONS_BY_POSITION,
} from '../data/initialData';
import { DAILY_ROLE_TARGETS } from '../data/shiftScheduleBuilder';
import {
  Calendar,
  Clock,
  Plus,
  CheckCircle2,
  Edit2,
  Trash2,
  Copy,
  Users,
  MapPin,
  ClipboardList,
  Check,
  X,
  Printer,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

const getCurrentWeekDays = (): { code: DayOfWeekCode; label: string; dateLabel: string }[] => {
  const now = new Date();
  const day = now.getDay(); // 0 = CN, 1 = T2 ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const meta: { code: DayOfWeekCode; label: string }[] = [
    { code: 'T2', label: 'Thứ 2' },
    { code: 'T3', label: 'Thứ 3' },
    { code: 'T4', label: 'Thứ 4' },
    { code: 'T5', label: 'Thứ 5' },
    { code: 'T6', label: 'Thứ 6' },
    { code: 'T7', label: 'Thứ 7' },
    { code: 'CN', label: 'Chủ Nhật' },
  ];
  return meta.map((m, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return { ...m, dateLabel: `${dd}/${mm}` };
  });
};

const DAYS_OF_WEEK = getCurrentWeekDays();

const SHIFT_SLOTS: ShiftTimeSlot[] = [
  'Ca Sáng (07:00 - 15:00)',
  'Ca Cao Điểm (11:00 - 14:30)',
  'Ca Chiều (15:00 - 22:30)',
];

const POSITION_ROLES: Role[] = ['Phục vụ', 'Thu ngân', 'Pha chế', 'Nhân viên kho'];

interface WeeklyShiftScheduleSectionProps {
  branchId: string;
  branchName: string;
  onShowNotice: (type: 'ok' | 'err', text: string) => void;
}

export const WeeklyShiftScheduleSection: React.FC<WeeklyShiftScheduleSectionProps> = ({
  branchId,
  branchName,
  onShowNotice,
}) => {
  const {
    shiftSchedules,
    getVisibleStaffForCurrentUser,
    addShiftSchedule,
    updateShiftSchedule,
    deleteShiftSchedule,
    copyShiftScheduleDay,
    autoBalanceWeeklySchedule,
  } = useAppStore();

  const branchStaff = getVisibleStaffForCurrentUser();

  const [selectedDay, setSelectedDay] = useState<DayOfWeekCode>('T2');
  const [viewMode, setViewMode] = useState<'day_detail' | 'week_matrix'>('day_detail');
  const [positionFilter, setPositionFilter] = useState<'ALL' | Role>('ALL');
  const [copyTargetDay, setCopyTargetDay] = useState<DayOfWeekCode>('T3');

  // Form Modal State for Creating / Editing a Shift Assignment
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [formDay, setFormDay] = useState<DayOfWeekCode>('T2');
  const [formSlot, setFormSlot] = useState<ShiftTimeSlot>('Ca Sáng (07:00 - 15:00)');
  const [formStaffId, setFormStaffId] = useState<string>(branchStaff[0]?.id || '');
  const [formPosition, setFormPosition] = useState<Role>(branchStaff[0]?.role || 'Phục vụ');
  const [formStation, setFormStation] = useState<string>(
    DEFAULT_STATIONS_BY_POSITION[branchStaff[0]?.role || 'Phục vụ']?.[0] || 'Khu vực Tầng 1'
  );
  const [formTasks, setFormTasks] = useState<string[]>(
    DEFAULT_TASKS_BY_POSITION[branchStaff[0]?.role || 'Phục vụ']?.slice(0, 3) || []
  );
  const [customTaskInput, setCustomTaskInput] = useState('');
  const [formStatus, setFormStatus] = useState<'Đã phân công' | 'Đã xác nhận' | 'Xin đổi ca'>('Đã phân công');
  const [formNote, setFormNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Giữ copyTargetDay luôn khác selectedDay (tránh lỗi sao chép T3 -> T3 khi chuyển sang Thứ 3)
  useEffect(() => {
    if (copyTargetDay === selectedDay) {
      const nextValid = DAYS_OF_WEEK.find((d) => d.code !== selectedDay)?.code || 'T2';
      setCopyTargetDay(nextValid);
    }
  }, [selectedDay, copyTargetDay]);

  // Operational staff belonging strictly to this branch (for full daily & weekly scheduling)
  const operationalBranchStaff = useMemo(
    () =>
      branchStaff.filter(
        (s) =>
          (s.branchId === branchId || s.branchId === 'ALL') &&
          POSITION_ROLES.includes(s.role)
      ),
    [branchStaff, branchId]
  );

  const allBranchSchedules = useMemo(
    () => shiftSchedules.filter((s) => s.branchId === branchId),
    [shiftSchedules, branchId]
  );

  // Filter schedules strictly to this branch + position filter
  const branchSchedules = useMemo(
    () =>
      allBranchSchedules.filter(
        (s) => positionFilter === 'ALL' || s.position === positionFilter
      ),
    [allBranchSchedules, positionFilter]
  );

  const daySchedules = useMemo(
    () => branchSchedules.filter((s) => s.dayOfWeek === selectedDay),
    [branchSchedules, selectedDay]
  );

  // Weekly shift count per staff member
  const staffWeeklyShiftCount = useMemo(() => {
    const map: Record<string, number> = {};
    allBranchSchedules.forEach((s) => {
      map[s.staffId] = (map[s.staffId] || 0) + 1;
    });
    return map;
  }, [allBranchSchedules]);

  // Open Modal for New Assignment
  const openCreateModal = (day: DayOfWeekCode = selectedDay, slot: ShiftTimeSlot = 'Ca Sáng (07:00 - 15:00)') => {
    const staffPool = operationalBranchStaff.length > 0 ? operationalBranchStaff : branchStaff;
    const defaultStaff = staffPool[0];
    const role: Role = defaultStaff && POSITION_ROLES.includes(defaultStaff.role) ? defaultStaff.role : 'Phục vụ';
    setEditingEntryId(null);
    setFormDay(day);
    setFormSlot(slot);
    setFormStaffId(defaultStaff?.id || '');
    setFormPosition(role);
    setFormStation(DEFAULT_STATIONS_BY_POSITION[role]?.[0] || 'Khu vực Tầng 1');
    setFormTasks([...(DEFAULT_TASKS_BY_POSITION[role]?.slice(0, 3) || [])]);
    setCustomTaskInput('');
    setFormStatus('Đã phân công');
    setFormNote('');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Modal for Editing Existing Assignment
  const openEditModal = (entry: ShiftScheduleEntry) => {
    setEditingEntryId(entry.id);
    setFormDay(entry.dayOfWeek);
    setFormSlot(entry.shiftSlot);
    setFormStaffId(entry.staffId);
    setFormPosition(entry.position);
    setFormStation(entry.station);
    setFormTasks([...entry.tasks]);
    setCustomTaskInput('');
    setFormStatus(entry.status);
    setFormNote(entry.note || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleStaffSelectionChange = (newStaffId: string) => {
    setFormStaffId(newStaffId);
    const staffObj = branchStaff.find((s) => s.id === newStaffId);
    if (staffObj) {
      setFormPosition(staffObj.role);
      setFormStation(DEFAULT_STATIONS_BY_POSITION[staffObj.role]?.[0] || 'Quầy chính');
      setFormTasks([...(DEFAULT_TASKS_BY_POSITION[staffObj.role]?.slice(0, 3) || [])]);
    }
  };

  const handlePositionSelectionChange = (newPos: Role) => {
    setFormPosition(newPos);
    setFormStation(DEFAULT_STATIONS_BY_POSITION[newPos]?.[0] || 'Quầy chính');
    setFormTasks([...(DEFAULT_TASKS_BY_POSITION[newPos]?.slice(0, 3) || [])]);
  };

  const toggleTaskInForm = (taskText: string) => {
    if (formTasks.includes(taskText)) {
      setFormTasks(formTasks.filter((t) => t !== taskText));
    } else {
      setFormTasks([...formTasks, taskText]);
    }
  };

  const handleAddCustomTask = () => {
    const trimmed = customTaskInput.trim();
    if (!trimmed) return;
    if (!formTasks.includes(trimmed)) {
      setFormTasks([...formTasks, trimmed]);
    }
    setCustomTaskInput('');
  };

  const handleSaveSchedule = () => {
    setFormError(null);
    const staffObj = branchStaff.find((s) => s.id === formStaffId);
    if (!staffObj) {
      setFormError('Vui lòng chọn nhân viên để phân ca.');
      return;
    }
    if (formTasks.length === 0) {
      setFormError('Vui lòng chọn hoặc nhập ít nhất 1 nhiệm vụ cụ thể trong ca cho nhân viên.');
      return;
    }

    if (editingEntryId) {
      const res = updateShiftSchedule(editingEntryId, {
        dayOfWeek: formDay,
        shiftSlot: formSlot,
        staffId: staffObj.id,
        staffName: staffObj.name,
        position: formPosition,
        station: formStation,
        tasks: formTasks,
        status: formStatus,
        note: formNote.trim() || undefined,
      });
      if (res.success) {
        onShowNotice('ok', `Đã cập nhật phân công ca & nhiệm vụ cho ${staffObj.name}!`);
        setIsModalOpen(false);
      } else {
        setFormError(res.error || 'Không thể cập nhật ca.');
      }
    } else {
      const res = addShiftSchedule({
        branchId,
        dayOfWeek: formDay,
        shiftSlot: formSlot,
        staffId: staffObj.id,
        staffName: staffObj.name,
        position: formPosition,
        station: formStation,
        tasks: formTasks,
        status: formStatus,
        note: formNote.trim() || undefined,
      });
      if (res.success) {
        onShowNotice(
          'ok',
          `Đã xếp lịch ${formSlot} (${formDay}) cho ${staffObj.name} (${formPosition}) với ${formTasks.length} nhiệm vụ!`
        );
        setSelectedDay(formDay);
        setIsModalOpen(false);
      } else {
        setFormError(res.error || 'Không thể tạo lịch ca.');
      }
    }
  };

  const getPositionBadgeStyle = (pos: Role) => {
    switch (pos) {
      case 'Thu ngân':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300';
      case 'Pha chế':
        return 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300';
      case 'Phục vụ':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-300';
      case 'Nhân viên kho':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300';
      default:
        return 'bg-stone-100 text-stone-800';
    }
  };

  // Summary metrics for the week
  const totalShiftsThisWeek = branchSchedules.length;
  const confirmedShiftsCount = branchSchedules.filter((s) => s.status === 'Đã xác nhận').length;
  const totalAssignedTasksCount = branchSchedules.reduce((sum, s) => sum + s.tasks.length, 0);

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Controls */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-700 pb-4">
          <div className="flex items-center gap-2">
            <Calendar className="text-[#7d6254]" size={20} />
            <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
              Quản Lý Lịch Trình Ca Làm Việc Trong Tuần & Phân Công Nhiệm Vụ ({branchName})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = autoBalanceWeeklySchedule(branchId);
                if (res.success) {
                  onShowNotice(
                    'ok',
                    `Đã tự động xếp lại ${res.count} lượt ca đồng đều 7 ngày (6 Phục vụ, 6 Pha chế, 3 Thu ngân, 2 Kho mỗi ngày) cho ${branchName}!`
                  );
                } else {
                  onShowNotice('err', res.error || 'Không thể tự động xếp lịch ca.');
                }
              }}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95"
              title="Tự động chia ca đồng đều cả 7 ngày cho toàn bộ nhân sự vận hành của chi nhánh"
            >
              <RefreshCw size={14} className="shrink-0" />
              <span>Tự động xếp ca cân bằng tuần</span>
            </button>

            <button
              type="button"
              onClick={() => openCreateModal(selectedDay, 'Ca Sáng (07:00 - 15:00)')}
              className="px-4 py-2.5 rounded-xl bg-[#7d6254] hover:bg-[#664f43] text-white text-xs font-bold shadow-sm transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95"
            >
              <Plus size={15} className="shrink-0" />
              <span>Phân công ca & Giao nhiệm vụ mới</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              title="In bảng phân ca làm việc tuần dán tại quầy"
            >
              <Printer size={14} className="shrink-0" />
              <span>In lịch ca tuần</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700">
            <div className="text-[11px] font-bold text-stone-500 uppercase">Tổng lượt ca trong tuần</div>
            <div className="text-xl font-black font-mono text-stone-900 dark:text-stone-100 mt-1">
              {totalShiftsThisWeek} <span className="text-xs font-semibold">lượt phân ca</span>
            </div>
            <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">
              Đã xác nhận: {confirmedShiftsCount}/{totalShiftsThisWeek} ca
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/50">
            <div className="text-[11px] font-bold text-blue-800 dark:text-blue-300 uppercase">
              Vị trí Phục vụ & Thu ngân
            </div>
            <div className="text-xl font-black font-mono text-blue-700 dark:text-blue-400 mt-1">
              {
                branchSchedules.filter(
                  (s) => s.position === 'Phục vụ' || s.position === 'Thu ngân'
                ).length
              }{' '}
              <span className="text-xs font-semibold">ca trực sảnh/POS</span>
            </div>
            <div className="text-[10px] text-blue-600/80 dark:text-blue-300/80 mt-0.5">
              Đón khách QR, bưng món & thu ngân
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50">
            <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase">
              Vị trí Pha chế & Kho
            </div>
            <div className="text-xl font-black font-mono text-amber-700 dark:text-amber-400 mt-1">
              {
                branchSchedules.filter(
                  (s) => s.position === 'Pha chế' || s.position === 'Nhân viên kho'
                ).length
              }{' '}
              <span className="text-xs font-semibold">ca trực Bar/Kho</span>
            </div>
            <div className="text-[10px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
              Trực KDS, định lượng S/M/L & FEFO
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50">
            <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
              Tổng đầu việc đã giao
            </div>
            <div className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-400 mt-1">
              {totalAssignedTasksCount} <span className="text-xs font-semibold">nhiệm vụ</span>
            </div>
            <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
              Checklist chi tiết theo từng vị trí
            </div>
          </div>
        </div>

        {/* View Switcher & Position Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl text-xs font-bold overflow-x-auto max-w-full no-scrollbar">
            <button
              type="button"
              onClick={() => setViewMode('day_detail')}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${
                viewMode === 'day_detail'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              Xếp ca theo ngày & Checklist nhiệm vụ
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week_matrix')}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${
                viewMode === 'week_matrix'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              Xếp ca theo tuần (Ma trận Thứ 2 – CN)
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar">
            <span className="text-xs font-bold text-stone-500 whitespace-nowrap shrink-0">Lọc vị trí:</span>
            {(['ALL', ...POSITION_ROLES] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPositionFilter(pos)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                  positionFilter === pos
                    ? 'bg-[#4a382d] text-white'
                    : 'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                }`}
              >
                {pos === 'ALL' ? 'Tất cả vị trí' : pos}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: DAY DETAIL & TASK CHECKLIST */}
      {viewMode === 'day_detail' && (
        <div className="space-y-4">
          {/* 7-Day Selector Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
            {DAYS_OF_WEEK.map((d) => {
              const countInDay = branchSchedules.filter((s) => s.dayOfWeek === d.code).length;
              const isSelected = selectedDay === d.code;
              return (
                <button
                  key={d.code}
                  type="button"
                  onClick={() => setSelectedDay(d.code)}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-md'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-[#7d6254]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm">{d.label}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                      }`}
                    >
                      {d.dateLabel}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] font-bold mt-2 ${
                      isSelected ? 'text-amber-200' : 'text-[#7d6254] dark:text-amber-300'
                    }`}
                  >
                    {countInDay} nhân sự trực
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick Copy Day Toolbar */}
          <div className="bg-stone-50 dark:bg-stone-900/50 p-3.5 rounded-2xl border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-stone-800 dark:text-stone-200">
              <Clock size={15} className="text-[#7d6254]" />
              <span>
                Đang xem lịch phân ca ngày{' '}
                <strong className="text-[#7d6254] dark:text-amber-300">
                  {DAYS_OF_WEEK.find((d) => d.code === selectedDay)?.label} ({selectedDay})
                </strong>{' '}
                — {daySchedules.length} lượt phân công
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-stone-500 font-semibold">Sao chép lịch ngày {selectedDay} sang:</span>
              <select
                value={copyTargetDay}
                onChange={(e) => setCopyTargetDay(e.target.value as DayOfWeekCode)}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 font-bold text-xs"
              >
                {DAYS_OF_WEEK.filter((d) => d.code !== selectedDay).map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label} ({d.dateLabel})
                  </option>
                ))}
              </select>
                  <button
                    type="button"
                    onClick={() => {
                      const res = copyShiftScheduleDay(selectedDay, copyTargetDay, branchId);
                      if (res.success) {
                        onShowNotice(
                          'ok',
                          `Đã sao chép ${res.count} phân công ca & nhiệm vụ từ ${selectedDay} sang ${copyTargetDay}!`
                        );
                      } else {
                        onShowNotice('err', res.error || 'Không thể sao chép lịch ca.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white text-stone-800 dark:text-stone-200 font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Copy size={13} className="shrink-0" />
                    <span>Sao chép lịch ngày</span>
                  </button>
                </div>
              </div>

          {/* Daily Role Coverage Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {POSITION_ROLES.map((pos) => {
              const roleDayEntries = allBranchSchedules.filter(
                (s) => s.dayOfWeek === selectedDay && s.position === pos
              );
              const assignedForDay = roleDayEntries.length;
              const target = DAILY_ROLE_TARGETS[pos] || 2;
              const poolCount = operationalBranchStaff.filter((st) => st.role === pos).length;
              const amCount = roleDayEntries.filter((s) => s.shiftSlot === SHIFT_SLOTS[0]).length;
              const midCount = roleDayEntries.filter((s) => s.shiftSlot === SHIFT_SLOTS[1]).length;
              const pmCount = roleDayEntries.filter((s) => s.shiftSlot === SHIFT_SLOTS[2]).length;
              const meetsTarget = assignedForDay >= target;
              return (
                <div
                  key={pos}
                  className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-stone-800 dark:text-stone-100">{pos}</div>
                    <div className="text-[10px] text-stone-500">
                      Đội ngũ: {poolCount} người · Sáng {amCount} / Trưa {midCount} / Chiều {pmCount}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[11px] shrink-0 ${
                      meetsTarget
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {assignedForDay}/{target} ca
                  </span>
                </div>
              );
            })}
          </div>

          {/* Shift Slots Breakdown for Selected Day */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {SHIFT_SLOTS.map((slot) => {
              const slotEntries = daySchedules.filter((s) => s.shiftSlot === slot);
              const slotRoleCounts = POSITION_ROLES.map((pos) => ({
                pos,
                count: slotEntries.filter((e) => e.position === pos).length,
              })).filter((r) => r.count > 0);
              return (
                <div
                  key={slot}
                  className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm flex flex-col justify-between overflow-hidden min-w-0"
                >
                  <div>
                    {/* Slot Header */}
                    <div className="p-4 bg-stone-50 dark:bg-stone-900/70 border-b border-stone-200 dark:border-stone-700 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm truncate">{slot}</h4>
                          <span className="text-[11px] text-stone-500">
                            {slotEntries.length} nhân viên được phân công
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCreateModal(selectedDay, slot)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#7d6254]/15 hover:bg-[#7d6254] text-[#7d6254] hover:text-white text-xs font-bold transition inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Plus size={13} className="shrink-0" />
                          <span>Thêm người</span>
                        </button>
                      </div>
                      {slotRoleCounts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {slotRoleCounts.map((r) => (
                            <span
                              key={r.pos}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap shrink-0 ${getPositionBadgeStyle(
                                r.pos
                              )}`}
                            >
                              {r.count} {r.pos}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Assigned Staff Cards */}
                    <div className="p-4 space-y-3">
                      {slotEntries.length === 0 ? (
                        <div className="py-8 text-center text-xs text-stone-400 border border-dashed border-stone-200 dark:border-stone-700 rounded-xl">
                          Chưa có nhân viên nào trong {slot}.
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => openCreateModal(selectedDay, slot)}
                              className="text-[#7d6254] dark:text-amber-300 font-bold underline"
                            >
                              + Phân công nhân viên ngay
                            </button>
                          </div>
                        </div>
                      ) : (
                        slotEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/50 dark:bg-stone-900/40 space-y-2.5 hover:border-[#7d6254] transition"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-stone-900 dark:text-stone-100 text-xs">
                                    {entry.staffName}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap shrink-0 ${getPositionBadgeStyle(
                                      entry.position
                                    )}`}
                                  >
                                    {entry.position}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 text-[11px] text-stone-500 mt-1">
                                  <MapPin size={12} className="text-[#7d6254] shrink-0" />
                                  <span>Vị trí trực: <strong className="text-stone-700 dark:text-stone-300">{entry.station}</strong></span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(entry)}
                                  className="p-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 hover:text-[#7d6254] shrink-0"
                                  title="Chỉnh sửa ca & nhiệm vụ"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = deleteShiftSchedule(entry.id);
                                    if (res.success) {
                                      onShowNotice('ok', `Đã gỡ phân công ca của ${entry.staffName}.`);
                                    } else {
                                      onShowNotice('err', res.error || 'Lỗi xóa phân công ca');
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-red-500 hover:bg-red-50 shrink-0"
                                  title="Xóa ca này"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>

                            {/* Specific Tasks List */}
                            <div className="space-y-1 pt-1 border-t border-stone-200/70 dark:border-stone-700/70">
                              <div className="text-[10px] font-bold uppercase text-stone-400 flex items-center gap-1">
                                <ClipboardList size={11} className="shrink-0" />
                                <span>Nhiệm vụ cụ thể trong ca ({entry.tasks.length}):</span>
                              </div>
                              <ul className="space-y-1">
                                {entry.tasks.map((task, idx) => (
                                  <li
                                    key={idx}
                                    className="text-[11px] text-stone-700 dark:text-stone-300 flex items-start gap-1.5 leading-snug"
                                  >
                                    <CheckCircle2
                                      size={12}
                                      className="text-emerald-600 shrink-0 mt-0.5"
                                    />
                                    <span>{task}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {entry.note && (
                              <div className="text-[11px] italic text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 rounded-lg break-words">
                                Ghi chú: {entry.note}
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
                              <span
                                className={`px-2 py-0.5 rounded font-bold whitespace-nowrap shrink-0 ${
                                  entry.status === 'Đã xác nhận'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : entry.status === 'Xin đổi ca'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-300'
                                }`}
                              >
                                {entry.status}
                              </span>

                              {entry.status !== 'Đã xác nhận' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateShiftSchedule(entry.id, { status: 'Đã xác nhận' });
                                    onShowNotice('ok', `Đã xác nhận lịch trực cho ${entry.staffName}!`);
                                  }}
                                  className="text-emerald-600 hover:underline font-bold whitespace-nowrap shrink-0"
                                >
                                  Đánh dấu đã xác nhận
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: FULL WEEK 7-DAY MATRIX */}
      {viewMode === 'week_matrix' && (
        <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-stone-50 dark:bg-stone-900/70 text-stone-700 dark:text-stone-200 border-b border-stone-200 dark:border-stone-700">
                <tr>
                  <th className="p-3 font-bold border-r border-stone-200 dark:border-stone-700 w-44 whitespace-nowrap">
                    Khung Ca / Ngày
                  </th>
                  {DAYS_OF_WEEK.map((d) => {
                    const dayCount = branchSchedules.filter((s) => s.dayOfWeek === d.code).length;
                    return (
                      <th
                        key={d.code}
                        className="p-3 font-bold text-center border-r border-stone-200 dark:border-stone-700 min-w-[155px] whitespace-nowrap"
                      >
                        <div>{d.label}</div>
                        <div className="text-[10px] font-mono tabular-nums text-stone-400">
                          {d.dateLabel} · <span className="text-emerald-600 dark:text-emerald-400 font-bold">{dayCount} ca</span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-700">
                {SHIFT_SLOTS.map((slot) => (
                  <tr key={slot} className="align-top">
                    <td className="p-3 font-bold text-stone-900 dark:text-stone-100 bg-stone-50/50 dark:bg-stone-900/40 border-r border-stone-200 dark:border-stone-700 whitespace-nowrap">
                      <div>{slot}</div>
                    </td>
                    {DAYS_OF_WEEK.map((d) => {
                      const cellEntries = branchSchedules.filter(
                        (s) => s.dayOfWeek === d.code && s.shiftSlot === slot
                      );
                      return (
                        <td
                          key={d.code}
                          className="p-2 border-r border-stone-200 dark:border-stone-700 space-y-2"
                        >
                          {cellEntries.map((entry) => (
                            <div
                              key={entry.id}
                              onClick={() => openEditModal(entry)}
                              className="p-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 hover:border-[#7d6254] cursor-pointer space-y-1 transition min-w-0"
                            >
                              <div className="font-bold text-stone-900 dark:text-stone-100 text-[11px] truncate">
                                {entry.staffName}
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border whitespace-nowrap shrink-0 ${getPositionBadgeStyle(
                                    entry.position
                                  )}`}
                                >
                                  {entry.position}
                                </span>
                                <span className="text-[9px] text-stone-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                                  {entry.tasks.length} việc
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-500 truncate" title={entry.station}>
                                {entry.station}
                              </div>
                            </div>
                          ))}

                          <button
                            type="button"
                            onClick={() => openCreateModal(d.code, slot)}
                            className="w-full py-1 rounded-lg border border-dashed border-stone-300 dark:border-stone-700 text-[10px] font-bold text-stone-400 hover:text-[#7d6254] hover:border-[#7d6254] whitespace-nowrap transition"
                          >
                            + Phân ca
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Weekly Staff Roster Workload Overview */}
          <div className="p-4 border-t border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-bold text-xs text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                <Users size={14} className="text-[#7d6254] shrink-0" />
                <span>
                  Tổng hợp phân bổ nhân sự trong tuần ({operationalBranchStaff.length} nhân viên vận hành tại {branchName})
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {operationalBranchStaff.map((st) => {
                const staffShifts = allBranchSchedules.filter((s) => s.staffId === st.id);
                const daysWorked = Array.from(new Set(staffShifts.map((s) => s.dayOfWeek)));
                return (
                  <div
                    key={st.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 text-xs min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-stone-900 dark:text-stone-100 truncate">{st.name}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold border whitespace-nowrap shrink-0 ${getPositionBadgeStyle(
                            st.role
                          )}`}
                        >
                          {st.role}
                        </span>
                        <span className="text-[10px] text-stone-500 truncate">
                          {daysWorked.length > 0 ? daysWorked.join(', ') : 'Chưa xếp ca'}
                        </span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-[#f6eee6] dark:bg-stone-700 font-mono tabular-nums font-bold text-[11px] text-[#7d6254] dark:text-amber-300 whitespace-nowrap shrink-0">
                      {staffShifts.length} ca
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT SHIFT SCHEDULE & SPECIFIC POSITION TASKS */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4 text-xs my-8">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <div className="flex items-center gap-2">
                <Users className="text-[#7d6254]" size={18} />
                <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                  {editingEntryId
                    ? 'Chỉnh Sửa Phân Công Ca & Nhiệm Vụ Cụ Thể'
                    : 'Tạo Lịch Phân Công Ca & Giao Nhiệm Vụ Theo Vị Trí'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Ngày trong tuần:
                </label>
                <select
                  value={formDay}
                  onChange={(e) => setFormDay(e.target.value as DayOfWeekCode)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-bold"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label} ({d.dateLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Khung ca làm việc:
                </label>
                <select
                  value={formSlot}
                  onChange={(e) => setFormSlot(e.target.value as ShiftTimeSlot)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-bold"
                >
                  {SHIFT_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Nhân viên thuộc chi nhánh ({branchId}):
                </label>
                <select
                  value={formStaffId}
                  onChange={(e) => handleStaffSelectionChange(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-bold"
                >
                  {(operationalBranchStaff.length > 0 ? operationalBranchStaff : branchStaff).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} — ({st.role} · {staffWeeklyShiftCount[st.id] || 0} ca/tuần)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Vị trí phân công trong ca:
                </label>
                <select
                  value={formPosition}
                  onChange={(e) => handlePositionSelectionChange(e.target.value as Role)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-bold"
                >
                  {POSITION_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Khu vực / Quầy trực cụ thể:
                </label>
                <input
                  type="text"
                  list="station-options"
                  value={formStation}
                  onChange={(e) => setFormStation(e.target.value)}
                  placeholder="VD: Quầy POS Chính / Khu vực Tầng 1"
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-semibold"
                />
                <datalist id="station-options">
                  {(DEFAULT_STATIONS_BY_POSITION[formPosition] || []).map((st) => (
                    <option key={st} value={st} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                  Trạng thái xác nhận ca:
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-bold"
                >
                  <option value="Đã phân công">Đã phân công</option>
                  <option value="Đã xác nhận">Đã xác nhận</option>
                  <option value="Xin đổi ca">Xin đổi ca</option>
                </select>
              </div>
            </div>

            {/* Specific Task Assignment Checklist for the Position */}
            <div className="space-y-2.5 pt-2 border-t border-stone-200 dark:border-stone-700">
              <div className="flex items-center justify-between">
                <label className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                  <ClipboardList size={15} className="text-[#7d6254]" />
                  <span>
                    Phân công nhiệm vụ cụ thể cho vị trí <strong className="text-[#7d6254]">{formPosition}</strong> ({formTasks.length} nhiệm vụ đã chọn):
                  </span>
                </label>
              </div>

              {/* Standard Suggested Tasks for Selected Position */}
              <div className="space-y-1.5 max-h-44 overflow-y-auto p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                {(DEFAULT_TASKS_BY_POSITION[formPosition] || []).map((stdTask) => {
                  const isChecked = formTasks.includes(stdTask);
                  return (
                    <div
                      key={stdTask}
                      onClick={() => toggleTaskInForm(stdTask)}
                      className={`p-2 rounded-lg border cursor-pointer flex items-center gap-2 transition ${
                        isChecked
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-stone-900 dark:text-stone-100 font-semibold'
                          : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-500'
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                          isChecked ? 'bg-emerald-600 text-white' : 'border border-stone-300'
                        }`}
                      >
                        {isChecked && <Check size={11} />}
                      </div>
                      <span>{stdTask}</span>
                    </div>
                  );
                })}

                {/* Also show any custom tasks added by the manager */}
                {formTasks
                  .filter((t) => !(DEFAULT_TASKS_BY_POSITION[formPosition] || []).includes(t))
                  .map((customTask) => (
                    <div
                      key={customTask}
                      onClick={() => toggleTaskInForm(customTask)}
                      className="p-2 rounded-lg border bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 text-stone-900 dark:text-stone-100 font-semibold cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded bg-amber-600 text-white flex items-center justify-center shrink-0">
                          <Check size={11} />
                        </div>
                        <span>{customTask}</span>
                      </div>
                      <span className="text-[10px] text-amber-700 font-bold">Nhiệm vụ riêng</span>
                    </div>
                  ))}
              </div>

              {/* Add Custom Specific Task */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTaskInput}
                  onChange={(e) => setCustomTaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTask();
                    }
                  }}
                  placeholder={`Nhập thêm nhiệm vụ cụ thể cho ${formPosition} trong ca này...`}
                  className="flex-1 p-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTask}
                  className="px-3 py-2 rounded-xl bg-stone-200 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white font-bold transition"
                >
                  + Thêm nhiệm vụ
                </button>
              </div>
            </div>

            {/* Shift Note */}
            <div>
              <label className="block font-bold mb-1 text-stone-700 dark:text-stone-300">
                Ghi chú dặn dò riêng cho nhân viên trong ca (Tùy chọn):
              </label>
              <input
                type="text"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder="VD: Chuẩn bị thêm 2 bình cốt trà đào trước 11h00 trưa..."
                className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
              />
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-700">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 font-bold text-stone-700 dark:text-stone-200"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveSchedule}
                className="px-5 py-2 rounded-xl bg-[#7d6254] hover:bg-[#664f43] text-white font-bold shadow flex items-center gap-1.5"
              >
                <CheckCircle2 size={15} />
                <span>{editingEntryId ? 'Lưu cập nhật ca' : 'Xác nhận phân ca & Giao việc'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
