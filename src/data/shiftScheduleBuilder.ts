import {
  DayOfWeekCode,
  NhanVien,
  Role,
  ShiftScheduleEntry,
  ShiftTimeSlot,
} from '../types';

export const WEEK_DAY_CODES: DayOfWeekCode[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const SHIFT_SLOT_AM: ShiftTimeSlot = 'Ca Sáng (07:00 - 15:00)';
export const SHIFT_SLOT_MID: ShiftTimeSlot = 'Ca Cao Điểm (11:00 - 14:30)';
export const SHIFT_SLOT_PM: ShiftTimeSlot = 'Ca Chiều (15:00 - 22:30)';

export interface DailyShiftPlanTemplate {
  role: Role;
  shiftSlot: ShiftTimeSlot;
  station: string;
  tasks: string[];
  note?: string;
}

/**
 * Định mức nhân sự chuẩn mỗi ngày (100% đồng đều T2 -> CN):
 * - Ca Sáng (07:00 - 15:00): 1 Thu ngân + 2 Pha chế + 2 Phục vụ + 1 Nhân viên kho (6 người)
 * - Ca Cao Điểm (11:00 - 14:30): 1 Thu ngân + 2 Pha chế + 2 Phục vụ (5 người tăng cường)
 * - Ca Chiều (15:00 - 22:30): 1 Thu ngân + 2 Pha chế + 2 Phục vụ + 1 Nhân viên kho (6 người)
 * Tổng: 17 lượt trực/ngày (6 Phục vụ, 6 Pha chế, 3 Thu ngân, 2 Nhân viên kho).
 */
export const DAILY_ROLE_TARGETS: Record<Role, number> = {
  'Quản trị viên': 0,
  'Cửa hàng trưởng': 0,
  'Phục vụ': 6,
  'Pha chế': 6,
  'Thu ngân': 3,
  'Nhân viên kho': 2,
};

const DAILY_PLAN_BY_ROLE: Record<'Phục vụ' | 'Pha chế' | 'Thu ngân' | 'Nhân viên kho', DailyShiftPlanTemplate[]> = {
  'Thu ngân': [
    {
      role: 'Thu ngân',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Quầy POS Chính (Tầng 1)',
      tasks: [
        'Kiểm đếm quỹ tiền mặt đầu ca & mở ca làm việc trên hệ thống POS',
        'Tiếp nhận gọi món tại quầy (chọn Size S/M/L, mức đường/đá, mã giảm giá)',
        'Xử lý thanh toán Tiền mặt / QR / Thẻ & in phiếu hóa đơn cho khách',
      ],
      note: 'Giữ chìa khóa két thu ngân & mở ca sáng',
    },
    {
      role: 'Thu ngân',
      shiftSlot: SHIFT_SLOT_MID,
      station: 'Quầy Thu ngân & Giao hàng',
      tasks: [
        'Tiếp nhận gọi món tại quầy (chọn Size S/M/L, mức đường/đá, mã giảm giá)',
        'Xử lý thanh toán Tiền mặt / QR / Thẻ & in phiếu hóa đơn cho khách',
      ],
      note: 'Hỗ trợ cao điểm trưa & kiểm tra đơn mang về',
    },
    {
      role: 'Thu ngân',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Quầy POS Chính (Tầng 1)',
      tasks: [
        'Tiếp nhận gọi món tại quầy (chọn Size S/M/L, mức đường/đá, mã giảm giá)',
        'Xử lý thanh toán Tiền mặt / QR / Thẻ & in phiếu hóa đơn cho khách',
        'Đối soát doanh thu thực tế, lập biên bản bàn giao và chốt ca cuối ngày',
      ],
      note: 'Đối soát & chốt ca cuối ngày',
    },
  ],
  'Pha chế': [
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Quầy Bar Espresso & Máy Pha',
      tasks: [
        'Kiểm tra áp suất máy Espresso, chuẩn bị bình ủ trà & topping đầu ca',
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Lưu ý thực hiện đúng mức giảm đường/đá và ghi chú riêng của khách hàng',
      ],
      note: 'Phụ trách chính quầy máy Espresso',
    },
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Quầy Trà Trái Cây & Topping',
      tasks: [
        'Kiểm tra áp suất máy Espresso, chuẩn bị bình ủ trà & topping đầu ca',
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Lưu ý thực hiện đúng mức giảm đường/đá và ghi chú riêng của khách hàng',
      ],
    },
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_MID,
      station: 'Quầy Bar Espresso & Máy Pha',
      tasks: [
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Lưu ý thực hiện đúng mức giảm đường/đá và ghi chú riêng của khách hàng',
      ],
      note: 'Tăng cường tốc độ ra món giờ cao điểm trưa',
    },
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_MID,
      station: 'Quầy Bánh Ngọt & Đóng Gói',
      tasks: [
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Lưu ý thực hiện đúng mức giảm đường/đá và ghi chú riêng của khách hàng',
      ],
    },
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Quầy Bar Espresso & Máy Pha',
      tasks: [
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Lưu ý thực hiện đúng mức giảm đường/đá và ghi chú riêng của khách hàng',
        'Vệ sinh máy pha, cối xay và báo cáo nguyên vật liệu sắp chạm ngưỡng an toàn',
      ],
    },
    {
      role: 'Pha chế',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Quầy Trà Trái Cây & Topping',
      tasks: [
        'Nhận đơn từ màn hình KDS, pha chế chuẩn định lượng công thức S/M/L',
        'Vệ sinh máy pha, cối xay và báo cáo nguyên vật liệu sắp chạm ngưỡng an toàn',
      ],
    },
  ],
  'Phục vụ': [
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Khu vực Tầng 1 (Bàn 01 - 05)',
      tasks: [
        'Đón khách, xếp bàn & hướng dẫn khách quét mã QR đặt món tại bàn',
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
        'Dọn bàn, lau khử khuẩn & kiểm tra thẻ QR bàn sau khi khách rời đi',
      ],
    },
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Khu vực Tầng 2 (Bàn 06 - 09)',
      tasks: [
        'Đón khách, xếp bàn & hướng dẫn khách quét mã QR đặt món tại bàn',
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
        'Hỗ trợ khách tùy chỉnh yêu cầu thêm (nước lọc, khăn giấy, gộp bàn)',
      ],
    },
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_MID,
      station: 'Khu vực Tầng 2 (Bàn 06 - 09)',
      tasks: [
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
        'Dọn bàn, lau khử khuẩn & kiểm tra thẻ QR bàn sau khi khách rời đi',
      ],
      note: 'Tăng cường bưng món & xoay vòng bàn giờ trưa',
    },
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_MID,
      station: 'Khu vực Sân vườn (Bàn 10 - 12)',
      tasks: [
        'Đón khách, xếp bàn & hướng dẫn khách quét mã QR đặt món tại bàn',
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
      ],
    },
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Khu vực Tầng 1 (Bàn 01 - 05)',
      tasks: [
        'Đón khách, xếp bàn & hướng dẫn khách quét mã QR đặt món tại bàn',
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
        'Dọn bàn, lau khử khuẩn & kiểm tra thẻ QR bàn sau khi khách rời đi',
      ],
    },
    {
      role: 'Phục vụ',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Khu vực Sân vườn (Bàn 10 - 12)',
      tasks: [
        'Nhận món hoàn tất từ quầy KDS và phục vụ đúng bàn khách',
        'Dọn bàn, lau khử khuẩn & kiểm tra thẻ QR bàn sau khi khách rời đi',
        'Hỗ trợ khách tùy chỉnh yêu cầu thêm (nước lọc, khăn giấy, gộp bàn)',
      ],
    },
  ],
  'Nhân viên kho': [
    {
      role: 'Nhân viên kho',
      shiftSlot: SHIFT_SLOT_AM,
      station: 'Kho Nguyên Liệu Chính',
      tasks: [
        'Kiểm tra tồn kho đầu ca và rà soát hạn sử dụng các lô hàng theo chuẩn FEFO',
        'Tiếp nhận hàng từ nhà cung cấp & lập Phiếu Nhập Kho (PhieuNhapKho)',
        'Bổ sung nguyên vật liệu pha chế và bao bì (ly, nắp, ống hút) lên quầy Bar',
      ],
    },
    {
      role: 'Nhân viên kho',
      shiftSlot: SHIFT_SLOT_PM,
      station: 'Kho Lạnh Bảo Quản Sữa & Bánh',
      tasks: [
        'Bổ sung nguyên vật liệu pha chế và bao bì (ly, nắp, ống hút) lên quầy Bar',
        'Thực hiện kiểm kê định kỳ và lập phiếu hủy lô hàng hư hỏng/quá hạn',
      ],
    },
  ],
};

/**
 * Tự động tạo lịch làm việc 7 ngày (T2 -> CN) đồng đều tuyệt đối cho một chi nhánh:
 * - Xoay vòng tuần tự (round-robin) cho từng vị trí giúp mọi nhân viên có số ca/tuần cân bằng (5-6 ca/tuần),
 *   có ngày nghỉ xen kẽ và không bị xếp trùng 2 ca trong cùng 1 khung giờ.
 */
export function buildBalancedBranchWeeklySchedule(
  branchId: string,
  staffPool: NhanVien[]
): ShiftScheduleEntry[] {
  const entries: ShiftScheduleEntry[] = [];
  const roles: Array<'Thu ngân' | 'Pha chế' | 'Phục vụ' | 'Nhân viên kho'> = [
    'Thu ngân',
    'Pha chế',
    'Phục vụ',
    'Nhân viên kho',
  ];

  const branchKey = branchId.toLowerCase().replace(/[^a-z0-9]/g, '');

  for (const role of roles) {
    const roleStaff = staffPool.filter(
      (s) => s.branchId === branchId && s.role === role && !s.isLocked
    );
    if (roleStaff.length === 0) continue;

    const templates = DAILY_PLAN_BY_ROLE[role];
    let cursor = 0;

    WEEK_DAY_CODES.forEach((day, dayIdx) => {
      const usedInSlot = new Set<string>();

      templates.forEach((tpl, tplIdx) => {
        // Chọn nhân viên tiếp theo theo xoay vòng, tránh trùng trong cùng 1 khung ca
        let chosen: NhanVien | null = null;
        for (let attempt = 0; attempt < roleStaff.length; attempt++) {
          const candidate = roleStaff[(cursor + attempt) % roleStaff.length];
          const slotKey = `${tpl.shiftSlot}::${candidate.id}`;
          if (!usedInSlot.has(slotKey)) {
            chosen = candidate;
            cursor = (cursor + attempt + 1) % roleStaff.length;
            usedInSlot.add(slotKey);
            break;
          }
        }
        if (!chosen) return;

        const roleSlug =
          role === 'Thu ngân'
            ? 'tn'
            : role === 'Pha chế'
            ? 'pc'
            : role === 'Phục vụ'
            ? 'pv'
            : 'kh';

        entries.push({
          id: `sch-bal-${branchKey}-${day.toLowerCase()}-${roleSlug}-${tplIdx + 1}`,
          branchId,
          dayOfWeek: day,
          shiftSlot: tpl.shiftSlot,
          staffId: chosen.id,
          staffName: chosen.name,
          position: role,
          station: tpl.station,
          tasks: [...tpl.tasks],
          status: dayIdx <= 4 ? 'Đã xác nhận' : 'Đã phân công',
          note: tpl.note,
        });
      });
    });
  }

  return entries;
}
