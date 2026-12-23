export type Role =
  | 'Phục vụ'
  | 'Thu ngân'
  | 'Pha chế'
  | 'Nhân viên kho'
  | 'Cửa hàng trưởng'
  | 'Quản trị viên';

export type OrderStatus =
  | 'Mới'
  | 'Đang pha chế'
  | 'Sẵn sàng'
  | 'Hoàn tất'
  | 'Đã hủy';

export type PaymentStatus =
  | 'Chưa thanh toán'
  | 'Đã thanh toán'
  | 'Chờ hoàn tiền'
  | 'Đã hoàn tiền';

export type PaymentMethod =
  | 'Tiền mặt'
  | 'Thẻ / Ví điện tử / QR'
  | 'Thẻ'
  | 'Chuyển khoản / QR';

export type CupSize = 'S' | 'M' | 'L';

// 1. Chi Nhánh
export interface ChiNhanh {
  id: string; // 'CN-CG', 'CN-HK'
  code: string;
  name: string;
  address: string;
  phone: string;
  managerName?: string;
  isActive: boolean;
}

// 2. Bàn & Mã QR
export interface Ban {
  id: number;
  branchId: string; // Khóa ngoại n–1 ChiNhanh
  code: string; // e.g. 'BAN-05-8942'
  name: string; // e.g. 'Bàn 05'
  area: string; // 'Tầng 1', 'Tầng 2', 'Sân vườn'
  status: 'Trống' | 'Có khách' | 'Chờ thanh toán';
  currentOrderId?: string | null;
  seats: number;
}

// 3. Phân quyền & Vai trò
export interface Quyen {
  id: string;
  code: string; // 'pos.order', 'kds.brew', 'warehouse.manage', 'manager.view', 'admin.all'
  name: string;
  module: string;
}

export interface VaiTro {
  id: string;
  name: Role;
  description: string;
  permissions: string[]; // danh sách code quyền
}

// 4. Nhân viên
export interface NhanVien {
  id: string;
  branchId: string; // 'CN-CG', 'CN-HK' hoặc 'ALL' với Quản trị viên
  username: string;
  name: string;
  role: Role;
  phone?: string;
  passwordHash: string;
  salt: string;
  isLocked: boolean;
  failedAttempts: number;
  mustChangePassword?: boolean;
  createdAt: string;
}

// Backward compatibility alias for Staff
export type Staff = NhanVien;

// 5. Topping có phụ phí (UC-04 & UC-07)
export interface ToppingOption {
  id: string;
  name: string;
  price: number; // VND
  ingredientId?: string; // Liên kết nguyên liệu kho (nếu có)
  ingredientQty?: number; // Định lượng nguyên liệu trừ kho cho 1 phần topping
}

// 5b. Chi tiết dòng đơn hàng
export interface OrderLine {
  id: string;
  productId: string;
  productName: string;
  size: CupSize;
  sugar: number; // 0, 30, 50, 70, 100
  ice: number; // 0, 30, 50, 100
  toppings: string[];
  unitPrice: number;
  quantity: number;
  note?: string;
  status?: 'Chờ' | 'Chờ pha' | 'Đang pha' | 'Xong';
  refundedQty?: number;
}

// 6. Lịch sử trạng thái đơn
export interface StatusHistory {
  id: string;
  timestamp: string;
  fromStatus?: string;
  toStatus: string;
  performer: string;
  reason?: string;
}

// 7. Giữ nguyên liệu (Tồn khả dụng giảm, tồn thực tế chưa đổi)
export interface GiuNguyenLieuRecord {
  id: string;
  orderId: string;
  ingredientId: string;
  quantity: number;
  status: 'Đang giữ' | 'Đã trừ' | 'Đã hoàn' | 'Hao hụt';
  createdAt: string;
  settledAt?: string;
}

// 8. Đơn hàng
export interface Order {
  id: string; // e.g. DH1024
  branchId: string; // Khóa ngoại ChiNhanh
  shiftId?: number; // Khóa ngoại Ca
  shiftDate?: string; // Ngày mở ca (YYYY-MM-DD)
  tableNumber: number | null; // null for mang đi
  tableCode?: string | null;
  type: 'Tại bàn' | 'Mang đi';
  lines: OrderLine[];
  subtotal: number;
  discount: number;
  pointsUsed: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  paidAt?: string;
  completedAtMs?: number;
  createdAt: string;
  createdAtMs?: number;
  createdBy: string;
  memberPhone?: string;
  memberName?: string;
  memberTier?: Member['tier'];
  memberTierDiscountPct?: number;
  memberTierDiscount?: number;
  pointsEarned?: number;
  pointsUsedDeducted?: boolean;
  pointsEarnedCredited?: boolean;
  pointsReversed?: boolean;
  promoCode?: string;
  customerNote?: string;
  history: StatusHistory[];
  cancelReason?: string;
  refundReason?: string;
  partialRefunds?: { amount: number; time: string; reason: string; shiftId: number }[];
  requiresManagerApproval?: boolean;
  approvalType?: 'cancel' | 'refund';
  isAlertOnKDS?: boolean; // When canceled during brewing
  cashGiven?: number; // Tiền khách đưa (nếu thanh toán tiền mặt)
  cashChange?: number; // Tiền thối lại
}

// 9. Hội viên & Tích điểm
export interface Member {
  id: string;
  name: string;
  phone: string;
  email?: string;
  tier: 'Thành viên' | 'Bạc' | 'Vàng' | 'Kim cương';
  points: number;
  totalAccumulatedPoints: number;
  createdAt: string;
}

// 10. Nhà cung cấp (UC-12 S-2)
export interface Supplier {
  id: string;
  code?: string;
  name: string;
  phone: string;
  email?: string;
  address: string;
  contactPerson?: string;
  suppliedIngredientIds?: string[];
}

export type NhaCungCap = Supplier;

// 11. Lô nguyên liệu (FEFO)
export interface IngredientLot {
  id: string; // e.g. LOT-CF01
  ingredientId: string; // Khóa ngoại NguyenLieu
  quantity: number;
  remaining: number;
  receivedDate: string; // YYYY-MM-DD
  expiryDate: string | null; // YYYY-MM-DD (null = không có HSD)
  unitPrice: number;
  supplierName?: string;
  supplierId?: string;
  shiftLabel?: string; // Ca / đợt nhập trong ngày (VD: Ca Sáng, Ca Chiều, Đợt 1)
  note?: string;
  expiredDisposedQty?: number; // Số lượng hết hạn đã lập phiếu xuất hủy chính thức
  disposedAt?: string; // Thời điểm lập phiếu xuất hủy hàng hết hạn
  disposedVoucherId?: string; // Mã phiếu xuất hủy XK-HUY-xxx
  expiredAutoScrappedQty?: number; // Tương thích dữ liệu cũ (nếu có)
  expiredAutoScrappedAt?: string;
  expiredVoucherId?: string;
}

// 12. Nguyên liệu
export interface Ingredient {
  id: string;
  name: string;
  unit: string; // 'g', 'ml', 'cái'
  currentStock: number; // tính từ tổng remaining các lô
  minStock: number;
  costPrice: number; // VND per unit
  isPackaging?: boolean; // ly, nap, ong hut
  isDailyConsumable?: boolean; // Vật tư tiêu hao trong ngày/ca (như Đá viên - không theo dõi HSD dài ngày)
  imageUrl?: string;
}

// 13. Công thức theo Size
export interface RecipeItem {
  ingredientId: string;
  quantity: number; // định lượng cho 1 ly theo size
}

export interface Recipe {
  productId: string;
  recipesBySize: {
    S?: RecipeItem[];
    M: RecipeItem[];
    L?: RecipeItem[];
  };
}

// 14. Danh mục sản phẩm
export interface DanhMuc {
  id: string;
  code: string;
  name: string;
  order: number;
}

// 15. Sản phẩm
export interface Product {
  id: string;
  code: string; // SP001
  name: string;
  categoryId?: string;
  category: string; // 'Cà phê' | 'Trà' | 'Bánh'
  priceBySize: {
    S?: number;
    M: number;
    L?: number;
  };
  hasOptions: boolean; // sugar, ice, size
  imageUrl: string;
  description?: string;
  isActive: boolean;
}

// 16. Phiếu xuất/nhập/hủy kho (PhieuNhapKho / StockVoucher)
export interface StockVoucherLine {
  ingredientId: string;
  quantity: number;
  unitPrice?: number;
  expiryDate?: string | null;
  lotsUsed: { lotId: string; quantity: number }[];
  shortage?: number;
}

export interface StockVoucher {
  id: string; // XK001, NK001, KK001, XK-HUY-001
  branchId?: string;
  type: 'Xuất theo công thức' | 'Hủy nguyên liệu' | 'Nhập kho' | 'Kiểm kê điều chỉnh';
  timestamp: string;
  date: string;
  performer: string;
  referenceOrder?: string;
  supplierName?: string;
  reason?: string;
  lines: StockVoucherLine[];
  tongChiPhi?: number; // Tổng chi phí nhập kho hoặc tổng giá trị hao hụt xuất hủy
  status: 'Đã xuất' | 'Đã xuất hủy' | 'Đã hoàn kho' | 'Đã nhập' | 'Chờ duyệt' | 'Từ chối';
}

export type PhieuNhapKho = StockVoucher;

// 17. Ca làm việc (Shift) & Phiếu Thu/Chi phát sinh trong ca
export interface ShiftTransaction {
  id: string;
  type: 'thu' | 'chi';
  amount: number;
  reason: string;
  createdAt: string;
  createdBy: string;
}

export interface Shift {
  id: number;
  branchId?: string;
  openedDate?: string; // Ngày mở ca (YYYY-MM-DD)
  openedAt: string;
  closedAt?: string;
  initialCash: number;
  openedBy?: string;
  closedBy?: string;
  isClosed: boolean;
  transactions?: ShiftTransaction[];
  actualCashCounted?: number;
  difference?: number;
  explanationNote?: string;
  leftForNextShift?: number;
  snapshot?: {
    cashSales: number;
    cardSales: number;
    qrSales: number;
    eWalletSales?: number;
    otherIn: number;
    otherOut: number;
    refundsCash: number;
    expectedCash: number;
    totalOrders: number;
    totalRevenue: number;
  };
}

// 18. Khuyến mãi (Quản trị viên cấp phát cho từng cửa hàng / toàn hệ thống)
export type PromotionCategory =
  | 'Phiếu giảm phần trăm (%)'
  | 'Phiếu giảm tiền trực tiếp (VND)'
  | 'Phiếu giờ vàng (Happy Hour)'
  | 'Phiếu tri ân Hội viên'
  | 'Phiếu khai trương / Sự kiện';

export interface Promotion {
  id: string;
  code: string;
  name?: string;
  voucherCategory?: PromotionCategory;
  branchId?: string; // 'ALL' (Toàn hệ thống) hoặc mã chi nhánh cụ thể ('CN-CG', 'CN-HK', ...)
  type: 'pct' | 'amt';
  value: number; // % hoặc VND
  minOrderValue: number;
  maxUses: number;
  usedCount: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  issuedBy?: string;
  note?: string;
}

// 19. Yêu cầu phê duyệt từ xa
export interface ApprovalRequest {
  id: string;
  branchId?: string;
  type: 'Hủy đơn hàng' | 'Hoàn tiền' | 'Nhập kho' | 'Điều chỉnh dữ liệu' | 'Cảnh báo';
  title: string;
  description: string;
  submittedBy: string;
  submittedAt: string;
  status: 'Chờ duyệt' | 'Đã duyệt' | 'Từ chối' | 'Cảnh báo';
  orderId?: string;
  rejectionReason?: string;
  meta?: any;
}

// 20. Bàn (TableItem alias)
export type TableItem = Ban;

// 21. Nhật ký hoạt động (Audit Log)
export interface NhatKyHoatDong {
  id: string;
  timestamp: string;
  performerId: string;
  performerName: string;
  role: Role;
  branchId: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}

// 22. Cảnh báo kho & hệ thống
export interface CanhBao {
  id: string;
  branchId: string;
  type:
    | 'kho_min'
    | 'kho_hethan'
    | 'sap_het_han'
    | 'thieu_nguyen_lieu'
    | 'huy_don'
    | 'lech_tien'
    | 'nhap_kho_cho_duyet';
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
}

// 22b. Cấu hình cảnh báo hệ thống (UC-05 & UC-12)
export interface SystemConfig {
  expiryWarningDays: number; // Mặc định 7 ngày
  slowMovingDays: number; // Mặc định 30 ngày
  slowMovingMinRatio: number; // Mặc định 0.5 (50%)
  slaWarningMinutes: number; // Mặc định 5 phút
  slaCriticalMinutes: number; // Mặc định 10 phút
}

// 23. Sổ kho (Biến động tồn thực tế, đang giữ, khả dụng)
export interface SoKhoEntry {
  id: string;
  timestamp: string;
  type:
    | 'Giữ nguyên liệu'
    | 'Xuất pha chế (FEFO)'
    | 'Hoàn giữ (Hủy đơn)'
    | 'Nhập kho'
    | 'Xuất hủy'
    | 'Xuất hủy (Hết hạn)'
    | 'Xuất hủy tự động (Hết hạn)'
    | 'Kiểm kê điều chỉnh';
  orderId?: string;
  voucherId?: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  deltaActual: number;
  deltaReserved: number;
  deltaAvailable: number;
  actualBefore: number;
  actualAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  availableBefore: number;
  availableAfter: number;
  performer: string;
  note?: string;
}

// 24. Xung đột tồn kho khi đặt đơn (A3)
export interface CartStockConflict {
  lineId: string;
  productId: string;
  productName: string;
  size: CupSize;
  requestedQty: number;
  availableMaxQty: number;
  limitingIngredientName: string;
}

// 25. Lịch trình ca làm việc trong tuần & Phân công nhiệm vụ
export type DayOfWeekCode = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';

export type ShiftTimeSlot =
  | 'Ca Sáng (07:00 - 15:00)'
  | 'Ca Chiều (15:00 - 22:30)'
  | 'Ca Cao Điểm (11:00 - 14:30)';

export interface ShiftScheduleEntry {
  id: string;
  branchId: string;
  dayOfWeek: DayOfWeekCode;
  shiftSlot: ShiftTimeSlot;
  staffId: string;
  staffName: string;
  position: Role; // 'Phục vụ' | 'Thu ngân' | 'Pha chế' | 'Nhân viên kho'
  station: string; // Khu vực / Vị trí trực cụ thể
  tasks: string[]; // Danh sách nhiệm vụ cụ thể trong ca
  status: 'Đã phân công' | 'Đã xác nhận' | 'Xin đổi ca';
  note?: string;
}


