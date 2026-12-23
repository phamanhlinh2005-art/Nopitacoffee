import { NhatKyHoatDong } from '../types';

export type AuditCategoryKey =
  | 'all'
  | 'ban_hang'
  | 'kho'
  | 'phe_duyet_ca'
  | 'thuc_don_km'
  | 'nhan_su_bao_mat';

export interface AuditCategoryMeta {
  key: Exclude<AuditCategoryKey, 'all'>;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const AUDIT_CATEGORIES: AuditCategoryMeta[] = [
  {
    key: 'ban_hang',
    label: 'Bán hàng & Bàn',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  {
    key: 'kho',
    label: 'Kho & Nhập xuất',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
    dotClass: 'bg-amber-500',
  },
  {
    key: 'phe_duyet_ca',
    label: 'Phê duyệt & Ca',
    badgeClass: 'bg-blue-50 text-blue-800 border border-blue-200',
    dotClass: 'bg-blue-500',
  },
  {
    key: 'thuc_don_km',
    label: 'Thực đơn & KM',
    badgeClass: 'bg-purple-50 text-purple-800 border border-purple-200',
    dotClass: 'bg-purple-500',
  },
  {
    key: 'nhan_su_bao_mat',
    label: 'Nhân sự & Bảo mật',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    dotClass: 'bg-rose-500',
  },
];

export const classifyAuditLog = (log: NhatKyHoatDong): AuditCategoryMeta => {
  const actionLower = (log.action || '').toLowerCase();
  const text = `${log.action} ${log.targetType} ${log.details}`.toLowerCase();

  // Ưu tiên nhóm Nhân sự & Bảo mật cho toàn bộ sự kiện đăng nhập, đăng xuất và bảo mật tài khoản
  // (kể cả tài khoản nhanvienkho / vai trò Nhân viên kho có chứa từ "kho")
  if (
    actionLower.includes('đăng nhập') ||
    actionLower.includes('đăng xuất') ||
    actionLower.includes('đổi mật khẩu') ||
    actionLower.includes('khóa tài khoản') ||
    actionLower.includes('mở khóa') ||
    actionLower.includes('phân quyền') ||
    text.includes('đăng nhập hệ thống') ||
    text.includes('đăng xuất hệ thống')
  ) {
    return AUDIT_CATEGORIES[4]; // nhan_su_bao_mat
  }

  if (
    text.includes('nhập kho') ||
    text.includes('xuất hủy') ||
    text.includes('kiểm kê') ||
    text.includes('tồn kho') ||
    text.includes('định mức') ||
    text.includes('kho') ||
    text.includes('nguyên liệu') ||
    log.targetType === 'NguyenLieu' ||
    log.targetType === 'PhieuKho'
  ) {
    return AUDIT_CATEGORIES[1]; // kho
  }

  if (
    text.includes('duyệt') ||
    text.includes('từ chối') ||
    text.includes('mở ca') ||
    text.includes('đóng ca') ||
    text.includes('thu phát sinh') ||
    text.includes('chi phát sinh') ||
    text.includes('thu/chi ca') ||
    text.includes('phân ca') ||
    text.includes('lịch ca') ||
    text.includes('báo cáo') ||
    log.targetType === 'PheDuyet' ||
    log.targetType === 'CaLamViec' ||
    log.targetType === 'Ca' ||
    log.targetType === 'BaoCaoTaiChinh'
  ) {
    return AUDIT_CATEGORIES[2]; // phe_duyet_ca
  }

  if (
    text.includes('thực đơn') ||
    text.includes('công thức') ||
    text.includes('giá bán') ||
    text.includes('sản phẩm') ||
    text.includes('khuyến mãi') ||
    text.includes('voucher') ||
    log.targetType === 'SanPham' ||
    log.targetType === 'CongThuc' ||
    log.targetType === 'KhuyenMai'
  ) {
    return AUDIT_CATEGORIES[3]; // thuc_don_km
  }

  if (
    text.includes('nhân viên') ||
    text.includes('nhân sự') ||
    text.includes('tài khoản') ||
    text.includes('mật khẩu') ||
    text.includes('khóa') ||
    text.includes('đăng nhập') ||
    text.includes('đăng xuất') ||
    text.includes('phân quyền') ||
    text.includes('chi nhánh') ||
    log.targetType === 'NhanVien' ||
    log.targetType === 'VaiTro' ||
    log.targetType === 'ChiNhanh'
  ) {
    return AUDIT_CATEGORIES[4]; // nhan_su_bao_mat
  }

  return AUDIT_CATEGORIES[0]; // ban_hang
};

/**
 * Chuẩn hóa timestamp của NhatKyHoatDong sang ngày YYYY-MM-DD (nếu có ngày trong chuỗi) để hỗ trợ lọc ngày.
 * Nếu timestamp chỉ chứa giờ (vd: "09:15" hoặc "09:15:20") thì mặc định là hôm nay.
 */
export const extractAuditDateISO = (timestamp: string, todayISO: string): string => {
  const isoMatch = (timestamp || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const vnMatch = (timestamp || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (vnMatch) {
    return `${vnMatch[3]}-${vnMatch[2].padStart(2, '0')}-${vnMatch[1].padStart(2, '0')}`;
  }

  return todayISO;
};

export const exportAuditLogsToCsv = (logs: NhatKyHoatDong[], filenamePrefix: string) => {
  const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
  const header = 'Thoi gian,Phan nhom,Nguoi thuc hien,Vai tro,Chi nhanh,Hanh dong,Doi tuong,Chi tiet nghiep vu';
  const rows = logs.map((log) => {
    const cat = classifyAuditLog(log);
    return [
      escapeCsv(log.timestamp),
      escapeCsv(cat.label),
      escapeCsv(log.performerName),
      escapeCsv(log.role),
      escapeCsv(log.branchId),
      escapeCsv(log.action),
      escapeCsv(`${log.targetType} #${log.targetId}`),
      escapeCsv(log.details),
    ].join(',');
  });
  const csvContent = '\uFEFF' + [header, ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
