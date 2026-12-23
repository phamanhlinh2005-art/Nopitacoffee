import { create } from 'zustand';
import {
  Ingredient,
  IngredientLot,
  Product,
  Recipe,
  Order,
  OrderLine,
  GiuNguyenLieuRecord,
  StockVoucher,
  Shift,
  ShiftTransaction,
  NhanVien,
  Member,
  Promotion,
  ApprovalRequest,
  Ban,
  ChiNhanh,
  DanhMuc,
  NhaCungCap,
  Supplier,
  SystemConfig,
  VaiTro,
  NhatKyHoatDong,
  CanhBao,
  Role,
  CupSize,
  OrderStatus,
  SoKhoEntry,
  CartStockConflict,
  ShiftScheduleEntry,
  DayOfWeekCode,
} from './types';

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  expiryWarningDays: 7,
  slowMovingDays: 30,
  slowMovingMinRatio: 0.5,
  slaWarningMinutes: 5,
  slaCriticalMinutes: 10,
};
import {
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_ROLES,
  INITIAL_SUPPLIERS,
  INITIAL_INGREDIENTS,
  INITIAL_LOTS,
  INITIAL_PRODUCTS,
  INITIAL_RECIPES,
  INITIAL_STAFF,
  INITIAL_TABLES,
  INITIAL_MEMBERS,
  INITIAL_PROMOTIONS,
  INITIAL_APPROVALS,
  INITIAL_STOCK_VOUCHERS,
  INITIAL_STOCK_LEDGER,
  INITIAL_AUDIT_LOGS,
  INITIAL_SHIFT_SCHEDULES,
  createInitialDemoOrders,
  createInitialOpenShift,
  getToppingOption,
} from './data/initialData';
import { buildBalancedBranchWeeklySchedule } from './data/shiftScheduleBuilder';
import { hashPassword, generateSalt } from './utils/crypto';
import {
  calculateOrderLoyaltyPricing,
  findMemberByPhone,
  getMemberTier,
  normalizeMember,
  normalizePhone,
  POINT_VALUE_VND,
} from './utils/loyalty';

export const NOTIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // Tự động xóa thông báo sau 1 tuần (7 ngày)

export interface NotificationNavTarget {
  tab: string;
  label: string;
  highlightId?: string;
  ts?: number;
}

export interface AppNotification {
  id: string;
  type: 'order' | 'ready' | 'alert' | 'success';
  title: string;
  message: string;
  timestamp: string;
  createdAtMs?: number;
  isRead?: boolean;
  readBy?: string[];
  dismissedBy?: string[];
  targetRoles?: Role[];
  branchId?: string;
  orderId?: string;
  voucherId?: string;
  requestId?: string;
}

export const getNotificationReaderKey = (user: NhanVien | null): string | null => {
  if (!user) return null;
  return user.id || user.username || user.role;
};

export const isNotificationReadByUser = (n: AppNotification, user: NhanVien | null): boolean => {
  const key = getNotificationReaderKey(user);
  if (!key) return true;
  if (Array.isArray(n.readBy)) {
    return n.readBy.includes(key);
  }
  return Boolean(n.isRead);
};

export const resolveNotificationDestination = (
  n: AppNotification,
  role: Role
): NotificationNavTarget => {
  const text = `${n.title} ${n.message}`.toLowerCase();
  const id = n.id || '';

  // Try to extract voucherId (NKxxx / XK-HUY-xxx / XKxxx) or orderId (ORD-xxx) from text if not explicitly stored
  const extractedVoucherId =
    n.voucherId ||
    (text.match(/\b(?:xk-huy-\d+|nk\d+|xk\d+)\b/i)?.[0]?.toUpperCase() ?? undefined);
  const extractedOrderId =
    n.orderId || (text.match(/\bord-\d+\b/i)?.[0]?.toUpperCase() ?? undefined);
  const extractedReqId =
    n.requestId || (text.match(/\breq-\d+\b/i)?.[0]?.toUpperCase() ?? undefined);

  if (role === 'Nhân viên kho') {
    if (id.startsWith('notif-disposed-')) {
      return {
        tab: 'vouchers',
        label: 'Sổ phiếu kho (Biên bản xuất hủy)',
        highlightId: extractedVoucherId,
      };
    }
    if (
      id.startsWith('notif-exp-') ||
      id.startsWith('notif-expired-') ||
      text.includes('sắp hết hạn') ||
      text.includes('hết hạn')
    ) {
      return { tab: 'lots', label: 'Lô hàng (FEFO) & Hạn dùng' };
    }
    if (
      id.startsWith('notif-low') ||
      id.startsWith('notif-shortage-') ||
      text.includes('sắp hết') ||
      text.includes('thiếu nguyên liệu') ||
      text.includes('dưới mức tối thiểu') ||
      text.includes('tồn kho thấp')
    ) {
      return { tab: 'stock', label: 'Tồn kho & Định mức' };
    }
    return {
      tab: 'vouchers',
      label: 'Sổ phiếu kho',
      highlightId: extractedVoucherId,
    };
  }

  if (role === 'Cửa hàng trưởng') {
    if (
      id.startsWith('notif-imp-') ||
      id.startsWith('notif-audit-req-') ||
      id.startsWith('notif-refund-req-') ||
      id.startsWith('notif-app-') ||
      id.startsWith('notif-rej-') ||
      text.includes('duyệt') ||
      text.includes('kiểm kê') ||
      text.includes('hoàn tiền') ||
      text.includes('từ chối') ||
      text.includes('hủy đơn')
    ) {
      return {
        tab: 'approvals',
        label: 'Duyệt từ xa',
        highlightId: extractedReqId || extractedVoucherId || extractedOrderId,
      };
    }
    if (
      id.startsWith('notif-shortage-') ||
      id.startsWith('notif-exp-') ||
      id.startsWith('notif-expired-') ||
      text.includes('thiếu nguyên liệu') ||
      text.includes('sắp hết hạn') ||
      text.includes('hết hạn')
    ) {
      return {
        tab: 'inventory',
        label: 'Kho & Cảnh báo chi nhánh',
      };
    }
    if (
      id.startsWith('notif-shift-diff-') ||
      text.includes('chốt ca') ||
      text.includes('chênh lệch')
    ) {
      return { tab: 'audit', label: 'Nhật ký & Đối soát ca' };
    }
    if (id.startsWith('notif-dir-imp-') || text.includes('nhập kho')) {
      return { tab: 'reports', label: 'Báo cáo & Chi phí nhập kho', highlightId: extractedVoucherId };
    }
    return { tab: 'overview', label: 'Tổng quan chi nhánh' };
  }

  if (role === 'Thu ngân') {
    if (
      id.startsWith('notif-table-transfer-') ||
      id.startsWith('notif-table-merge-') ||
      text.includes('chuyển bàn') ||
      text.includes('gộp bàn')
    ) {
      return {
        tab: 'sodoban',
        label: 'Sơ đồ bàn',
        highlightId: extractedOrderId,
      };
    }
    if (
      id.startsWith('notif-low') ||
      text.includes('sắp hết') ||
      text.includes('tồn kho thấp')
    ) {
      return { tab: 'order', label: 'Màn POS gọi món' };
    }
    return {
      tab: 'donhang',
      label: 'Danh sách đơn hàng',
      highlightId: extractedOrderId,
    };
  }

  if (role === 'Phục vụ') {
    if (id.startsWith('notif-ready-') || n.type === 'ready' || text.includes('sẵn sàng')) {
      return {
        tab: 'ready',
        label: 'Món sẵn sàng phục vụ',
        highlightId: extractedOrderId,
      };
    }
    return {
      tab: 'tables',
      label: 'Sơ đồ bàn',
      highlightId: extractedOrderId,
    };
  }

  if (role === 'Pha chế') {
    return {
      tab: 'columns',
      label: 'Màn hình pha chế (KDS)',
      highlightId: extractedOrderId,
    };
  }

  // Quản trị viên
  if (
    id.startsWith('notif-admin-imp-') ||
    id.startsWith('notif-admin-dir-imp-') ||
    text.includes('nhập nguyên liệu') ||
    text.includes('nhập kho')
  ) {
    return {
      tab: 'overview',
      label: 'Tổng quan & Sổ nhập kho chuỗi',
      highlightId: extractedVoucherId,
    };
  }
  return { tab: 'audit', label: 'Nhật ký hệ thống' };
};

export const pruneExpiredNotifications = (list: AppNotification[], nowMs: number = Date.now()): AppNotification[] => {
  return list
    .map((n) => (n.createdAtMs ? n : { ...n, createdAtMs: nowMs }))
    .filter((n) => nowMs - (n.createdAtMs || nowMs) < NOTIFICATION_TTL_MS);
};

export const isNotificationVisibleForUser = (n: AppNotification, user: NhanVien | null): boolean => {
  if (!user) return false;
  if (n.createdAtMs && Date.now() - n.createdAtMs >= NOTIFICATION_TTL_MS) return false;
  const readerKey = getNotificationReaderKey(user);
  if (readerKey && Array.isArray(n.dismissedBy) && n.dismissedBy.includes(readerKey)) {
    return false;
  }
  // Thông báo "Món sẵn sàng" chỉ dành cho nhân viên trực sàn (Phục vụ, Thu ngân), KHÔNG gửi tới Cửa hàng trưởng / Quản trị viên
  const isReadyFloorNotif =
    n.type === 'ready' ||
    (n.id || '').startsWith('notif-ready-') ||
    (n.title || '').toLowerCase().includes('món sẵn sàng');
  if (isReadyFloorNotif && user.role !== 'Phục vụ' && user.role !== 'Thu ngân') {
    return false;
  }
  if (n.targetRoles && n.targetRoles.length > 0 && !n.targetRoles.includes(user.role)) {
    return false;
  }
  if (
    n.branchId &&
    n.branchId !== 'ALL' &&
    user.role !== 'Quản trị viên' &&
    user.branchId &&
    user.branchId !== 'ALL' &&
    n.branchId !== user.branchId
  ) {
    return false;
  }
  return true;
};

// B1. Cấp bậc vai trò: Quản trị viên (3) > Cửa hàng trưởng (2) > Thu ngân, Phục vụ, Pha chế, Nhân viên kho (1)
export const getRoleLevel = (role?: Role | null): number => {
  if (!role) return 0;
  if (role === 'Quản trị viên') return 3;
  if (role === 'Cửa hàng trưởng') return 2;
  return 1;
};

export interface ProductMaxQtyResult {
  maxQty: number; // Số lượng tối đa của dòng/món này có thể đạt được (đã trừ các dòng khác trong giỏ)
  remainingAddable: number; // Số lượng có thể bấm thêm nữa ngoài số đã có trong giỏ
  limitingIngredientId: string;
  limitingIngredientName: string;
}

export interface AppStore {
  // Theme (Locked to Light Mode)
  theme: 'light';

  // Session & Authentication
  currentUser: NhanVien | null;
  activeRole: Role | null;
  sessionExpiresAt: number | null;
  activeBranchId: string;
  setActiveBranchId: (branchId: string) => void;

  // Auth Actions
  login: (username: string, password: string) => Promise<{ success: boolean; requiresPasswordChange?: boolean; error?: string }>;
  logout: () => void;
  changePassword: (oldPw: string, newPw: string) => Promise<{ success: boolean; error?: string }>;

  // Relational Entities
  branches: ChiNhanh[];
  categories: DanhMuc[];
  roles: VaiTro[];
  suppliers: NhaCungCap[];
  staffList: NhanVien[];
  tables: Ban[];
  ingredients: Ingredient[];
  lots: IngredientLot[];
  products: Product[];
  recipes: Recipe[];
  orders: Order[];
  giuRecords: GiuNguyenLieuRecord[];
  stockVouchers: StockVoucher[];
  stockLedger: SoKhoEntry[];
  shifts: Shift[];
  currentShift: Shift;
  members: Member[];
  promotions: Promotion[];
  approvals: ApprovalRequest[];
  auditLogs: NhatKyHoatDong[];
  alerts: CanhBao[];
  notifications: AppNotification[];
  shiftSchedules: ShiftScheduleEntry[];
  systemConfig: SystemConfig;
  updateSystemConfig: (partial: Partial<SystemConfig>) => void;
  syncFromStorage: () => void;

  // Inventory & Availability Checkers (A1, A2, A3, A4)
  getActualStock: (ingredientId: string) => number;
  getReservedStock: (ingredientId: string) => number;
  getAvailableStock: (ingredientId: string) => number;
  getExpiredPendingStock: (ingredientId: string) => number;
  getProductMaxQty: (
    productId: string,
    size?: CupSize,
    cartLines?: OrderLine[],
    excludeLineId?: string
  ) => ProductMaxQtyResult;
  getToppingMaxQty: (
    toppingName: string,
    cartLines?: OrderLine[]
  ) => { maxQty: number; ingredientName: string; isOutOfStock: boolean };
  validateCartBeforeSubmit: (lines: OrderLine[]) => {
    valid: boolean;
    conflicts: CartStockConflict[];
  };
  checkProductAvailability: (productId: string, size?: CupSize, quantity?: number) => { isAvailable: boolean; missingIngredients: string[] };
  checkOrderLinesAvailability: (lines: OrderLine[]) => { isAvailable: boolean; missingIngredients: string[] };
  calculateRecipeCost: (productId: string, size?: CupSize) => number;
  autoExpireLots: () => { expiredCount: number; vouchersCreated: string[] };

  // RBAC Helpers (B1-B5)
  getVisibleStaffForCurrentUser: () => NhanVien[];
  hasPermission: (permCode: string) => boolean;

  // Order Lifecycle
  createOrder: (params: {
    tableNumber: number | null;
    tableCode?: string;
    branchId?: string;
    type: 'Tại bàn' | 'Mang đi';
    lines: OrderLine[];
    paymentMethod: string;
    isPaidOnline?: boolean;
    cashGiven?: number;
    promoCode?: string;
    memberPhone?: string;
    pointsToUse?: number;
    customerNote?: string;
    createdBy?: string;
  }) => { success: boolean; orderId?: string; error?: string; conflicts?: CartStockConflict[] };

  appendItemsToOrder: (
    orderId: string,
    newLines: OrderLine[],
    options?: { note?: string; performedBy?: string }
  ) => { success: boolean; orderId?: string; error?: string; conflicts?: CartStockConflict[] };

  startBrewingOrder: (orderId: string) => { success: boolean; error?: string };
  completeBrewingOrder: (orderId: string) => { success: boolean; error?: string };
  toggleOrderLineDone: (
    orderId: string,
    lineId: string
  ) => { success: boolean; autoCompleted?: boolean; error?: string };
  reportIngredientShortage: (
    ingredientId: string,
    note: string
  ) => { success: boolean; alertId?: string; error?: string };
  acknowledgeKdsCancelAlert: (orderId?: string) => void;
  serveOrder: (orderId: string) => { success: boolean; error?: string };
  cancelOrder: (orderId: string, reason: string) => { success: boolean; requiresApproval?: boolean; error?: string };
  requestRefund: (orderId: string, reason: string) => { success: boolean; error?: string };
  approveRequest: (requestId: string) => { success: boolean; error?: string };
  rejectRequest: (requestId: string, reason: string) => { success: boolean; error?: string };

  // Table Management
  transferTable: (fromTableId: number, toTableId: number) => { success: boolean; error?: string };
  mergeTables: (sourceTableId: number, targetTableId: number) => { success: boolean; error?: string };

  // Cashier & Payment
  openShift: (initialCash: number, openedDate?: string) => { success: boolean; error?: string };
  addShiftTransaction: (
    type: 'thu' | 'chi',
    amount: number,
    reason: string
  ) => { success: boolean; transaction?: ShiftTransaction; error?: string };
  deleteShiftTransaction: (txId: string) => { success: boolean; error?: string };
  closeShift: (actualCash: number, explanationNote: string, leftForNextShift: number) => { success: boolean; error?: string; shift?: Shift };
  payOrder: (orderId: string, method: string, amountGiven?: number) => { success: boolean; change?: number; error?: string };
  applyPromoToOrder: (orderId: string, code: string) => { success: boolean; error?: string };
  removePromoFromOrder: (orderId: string) => void;
  applyMemberPoints: (orderId: string, points: number) => { success: boolean; error?: string };
  attachMemberToOrder: (orderId: string, phone: string, pointsToUse?: number) => { success: boolean; error?: string };

  // Membership & Staff (Strict RBAC B2, B3, B5)
  registerMember: (name: string, phone: string, email?: string) => { success: boolean; member?: Member; error?: string };
  addStaff: (name: string, role: Role, phone: string, branchId: string) => Promise<{ success: boolean; tempPassword?: string; error?: string }>;
  updateStaff: (staffId: string, updates: { name?: string; phone?: string; role?: Role; branchId?: string }) => { success: boolean; error?: string };
  toggleStaffLock: (staffId: string) => { success: boolean; error?: string };
  resetStaffPassword: (staffId: string) => Promise<{ success: boolean; tempPassword?: string; error?: string }>;
  deleteStaff: (staffId: string) => { success: boolean; error?: string };

  // Weekly Staff Shift Scheduling & Task Assignment
  addShiftSchedule: (entry: Omit<ShiftScheduleEntry, 'id'>) => { success: boolean; error?: string };
  updateShiftSchedule: (id: string, updates: Partial<ShiftScheduleEntry>) => { success: boolean; error?: string };
  deleteShiftSchedule: (id: string) => { success: boolean; error?: string };
  copyShiftScheduleDay: (fromDay: DayOfWeekCode, toDay: DayOfWeekCode, branchId: string) => { success: boolean; count?: number; error?: string };
  autoBalanceWeeklySchedule: (branchId: string) => { success: boolean; count?: number; error?: string };

  // Inventory & Warehouse
  receiveStockLot: (ingredientId: string, quantity: number, unitPrice: number, expiryDate: string | null, supplierName?: string, shiftLabel?: string) => { success: boolean; error?: string };
  requestStockImportApproval: (ingredientId: string, quantity: number, unitPrice: number, expiryDate: string | null, supplierName?: string, shiftLabel?: string) => { success: boolean; voucherId?: string; error?: string };
  receiveDailyIceShift: (kgQuantity: number, shiftLabel: string, supplierName?: string, unitPricePerKg?: number) => { success: boolean; lotId?: string; error?: string };
  createScrapVoucher: (lotId: string, quantity: number, reason: string) => { success: boolean; error?: string };
  createExpiredDisposalVoucher: (
    lotIds: string[],
    note?: string
  ) => {
    success: boolean;
    voucherId?: string;
    voucher?: StockVoucher;
    disposedCount?: number;
    totalCost?: number;
    error?: string;
  };
  submitInventoryAudit: (
    auditCounts: Record<string, number>,
    reason?: string
  ) => { success: boolean; pendingApproval?: boolean; voucherId?: string; requestId?: string; error?: string };
  updateIngredientMinStock: (ingredientId: string, minStock: number) => { success: boolean; error?: string };
  scanExpiringLotAlerts: () => { expiringCount: number; expiredCount: number };

  // Supplier Management (UC-12 S-2)
  addSupplier: (supplier: Omit<Supplier, 'id'>) => { success: boolean; supplier?: Supplier; error?: string };
  updateSupplier: (id: string, updates: Partial<Omit<Supplier, 'id'>>) => { success: boolean; error?: string };
  deleteSupplier: (id: string) => { success: boolean; error?: string };

  // Recipes, Products & Menu Management
  updateProduct: (
    productId: string,
    updates: {
      name?: string;
      category?: string;
      priceBySize?: { S?: number; M: number; L?: number };
      description?: string;
    }
  ) => { success: boolean; error?: string };
  updateProductPrice: (productId: string, priceBySize: { S?: number; M: number; L?: number }) => { success: boolean; error?: string };
  updateProductImage: (productId: string, imageUrl: string) => { success: boolean; error?: string };
  toggleProductActive: (productId: string) => { success: boolean; error?: string };
  updateRecipe: (productId: string, size: CupSize, items: { ingredientId: string; quantity: number }[]) => { success: boolean; error?: string };
  addProduct: (product: Omit<Product, 'id'>) => { success: boolean; error?: string };

  // Branch, Promotions & System Administration (Quản trị viên only)
  addBranch: (branch: Omit<ChiNhanh, 'id'>) => { success: boolean; branchId?: string; error?: string };
  updateBranch: (id: string, updates: Partial<ChiNhanh>) => { success: boolean; error?: string };
  updateRolePermissions: (roleId: string, permissions: string[]) => { success: boolean; error?: string };
  addTable: (table: Omit<Ban, 'id'>) => { success: boolean; error?: string };
  addPromotion: (promo: Omit<Promotion, 'id' | 'usedCount'>) => { success: boolean; promoId?: string; error?: string };
  updatePromotion: (promoId: string, updates: Partial<Promotion>) => { success: boolean; error?: string };
  togglePromotionActive: (promoId: string) => { success: boolean; error?: string };
  deletePromotion: (promoId: string) => { success: boolean; error?: string };

  // Audit Log & Alerts
  addAuditLog: (action: string, targetType: string, targetId: string, details: string) => void;
  markAlertRead: (alertId: string) => void;

  // In-app Notifications & Deep Navigation
  pendingNav: NotificationNavTarget | null;
  navigateFromNotification: (target: NotificationNavTarget) => void;
  clearPendingNav: () => void;
  addNotification: (notif: Omit<AppNotification, 'id' | 'timestamp'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  pruneOldNotifications: () => void;
  dismissNotification: (id: string) => void;
  resetSystemData: () => void;
}

const STORAGE_KEY = 'nopita_coffee_app_enterprise_v4';
const BROADCAST_CHANNEL_NAME = 'nopita_coffee_sync';

export const TAB_ID = typeof window !== 'undefined'
  ? `tab_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
  : 'tab_server';

export type SyncAction =
  | 'ORDER_CREATED'
  | 'BREWING_STARTED'
  | 'BREWING_COMPLETED'
  | 'ORDER_SERVED'
  | 'ORDER_CANCELED'
  | 'ORDER_PAID'
  | 'STOCK_RECEIVED'
  | 'STOCK_SCRAPPED'
  | 'AUDIT_SUBMITTED'
  | 'APPROVAL_RESOLVED'
  | 'SHIFT_CHANGED'
  | 'TABLE_UPDATED'
  | 'LOW_STOCK_ALERT'
  | 'STATE_SYNC';

export interface BroadcastSyncMessage {
  type: SyncAction;
  senderTabId: string;
  timestamp: number;
  payload: {
    orders?: Order[];
    giuRecords?: GiuNguyenLieuRecord[];
    lots?: IngredientLot[];
    ingredients?: Ingredient[];
    stockVouchers?: StockVoucher[];
    stockLedger?: SoKhoEntry[];
    shifts?: Shift[];
    currentShift?: Shift;
    approvals?: ApprovalRequest[];
    members?: Member[];
    products?: Product[];
    recipes?: Recipe[];
    promotions?: Promotion[];
    tables?: Ban[];
    staffList?: NhanVien[];
    branches?: ChiNhanh[];
    roles?: VaiTro[];
    auditLogs?: NhatKyHoatDong[];
    alerts?: CanhBao[];
    notifications?: AppNotification[];
    shiftSchedules?: ShiftScheduleEntry[];
  };
  meta?: {
    orderId?: string;
    tableNumber?: number | null;
    actionDescription?: string;
    lowStockWarnings?: string[];
  };
}

let broadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
} catch (e) {
  console.warn('BroadcastChannel not supported');
}

export const broadcastAction = (
  type: SyncAction,
  data: Partial<AppStore>,
  meta?: { orderId?: string; tableNumber?: number | null; actionDescription?: string; lowStockWarnings?: string[] }
) => {
  if (!broadcastChannel) return;
  try {
    const message: BroadcastSyncMessage = {
      type,
      senderTabId: TAB_ID,
      timestamp: Date.now(),
      payload: {
        orders: data.orders,
        giuRecords: data.giuRecords,
        lots: data.lots,
        ingredients: data.ingredients,
        stockVouchers: data.stockVouchers,
        stockLedger: data.stockLedger,
        shifts: data.shifts,
        currentShift: data.currentShift,
        approvals: data.approvals,
        members: data.members,
        products: data.products,
        recipes: data.recipes,
        promotions: data.promotions,
        tables: data.tables,
        staffList: data.staffList,
        branches: data.branches,
        roles: data.roles,
        auditLogs: data.auditLogs,
        alerts: data.alerts,
        notifications: data.notifications,
        shiftSchedules: data.shiftSchedules,
      },
      meta,
    };
    broadcastChannel.postMessage(message);
  } catch (err) {
    console.error('Failed to broadcast action', err);
  }
};

const SHIFT_CLOSED_ERROR =
  'Thu ngân chưa mở ca làm việc! Mọi thao tác đặt món, pha chế, phục vụ, thanh toán và kho đều bị khóa cho đến khi Thu ngân mở ca.';

const getLocalTodayDateStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Chuẩn kiểm tra lô nguyên liệu đã hết hạn sử dụng theo ngày địa phương:
 * - Bỏ qua nhóm tiêu hao theo ngày / không có hạn sử dụng (Đá viên hoặc expiryDate rỗng/null).
 * - So sánh lot.expiryDate với đầu ngày hôm nay theo giờ địa phương: nếu expiryDate < today => true.
 */
export const isLotExpired = (lot: IngredientLot, ingredients?: Ingredient[]): boolean => {
  if (!lot) return false;
  if (lot.ingredientId === 'ing-ice') return false;
  if (ingredients) {
    const ing = ingredients.find((i) => i.id === lot.ingredientId);
    if (ing?.isDailyConsumable) return false;
  }
  const rawExp = (lot.expiryDate || '').trim();
  if (!rawExp) return false;

  const isoMatch = rawExp.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const todayStr = getLocalTodayDateStr();
    return rawExp < todayStr;
  }

  const parsedMs = new Date(rawExp).getTime();
  if (Number.isNaN(parsedMs)) return false;
  const now = new Date();
  const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return parsedMs < startOfTodayMs;
};

export const isPromotionValidForBranch = (
  promo: Promotion,
  branchId: string,
  refDate?: string
): { valid: boolean; reason?: string } => {
  if (!promo.isActive) {
    return { valid: false, reason: 'Phiếu khuyến mãi đã tạm ngưng áp dụng.' };
  }
  const targetBranch = promo.branchId || 'ALL';
  if (targetBranch !== 'ALL' && branchId && targetBranch !== branchId) {
    return { valid: false, reason: 'Phiếu khuyến mãi này không áp dụng cho chi nhánh hiện tại.' };
  }
  const today = refDate || getLocalTodayDateStr();
  if (promo.startDate && today < promo.startDate) {
    return {
      valid: false,
      reason: `Phiếu chỉ có hiệu lực từ ngày ${promo.startDate.split('-').reverse().join('/')}.`,
    };
  }
  if (promo.endDate && today > promo.endDate) {
    return {
      valid: false,
      reason: `Phiếu đã hết hạn vào ngày ${promo.endDate.split('-').reverse().join('/')}.`,
    };
  }
  if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) {
    return { valid: false, reason: 'Phiếu khuyến mãi đã hết lượt sử dụng.' };
  }
  return { valid: true };
};

const INITIAL_SHIFT: Shift = createInitialOpenShift();

let sharedAudioCtx: AudioContext | null = null;
const playBeep = (freq = 587.33, type: OscillatorType = 'sine', duration = 0.15) => {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, sharedAudioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, sharedAudioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, sharedAudioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + duration);
  } catch (_) {}
};

export const useAppStore = create<AppStore>((set, get) => {
  // Load initial state from localStorage
  let loadedState: any = {};
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        loadedState = JSON.parse(saved);
      }
      // Đánh dấu cờ cũ để không tự đóng Ca #1 của bộ dữ liệu demo
      if (!localStorage.getItem('nopita_shift_lock_migrated_v1')) {
        localStorage.setItem('nopita_shift_lock_migrated_v1', '1');
      }
      // Bổ sung an toàn nhân sự đầy đủ, khuyến mãi theo chi nhánh & lịch ca 7 ngày vào dữ liệu đã lưu (không ghi đè dữ liệu người dùng tạo)
      if (!localStorage.getItem('nopita_staff_promo_expand_v1')) {
        if (Array.isArray(loadedState.staffList)) {
          const existingStaffIds = new Set(loadedState.staffList.map((s: NhanVien) => s.id));
          const missingStaff = INITIAL_STAFF.filter((s) => !existingStaffIds.has(s.id));
          loadedState.staffList = [...loadedState.staffList, ...missingStaff];
        }
        if (Array.isArray(loadedState.promotions)) {
          const initialPromoById = new Map(INITIAL_PROMOTIONS.map((p) => [p.id, p]));
          loadedState.promotions = loadedState.promotions.map((p: Promotion) => {
            const seed = initialPromoById.get(p.id);
            if (!seed) return p;
            return {
              ...seed,
              ...p,
              branchId: p.branchId || seed.branchId,
              voucherCategory: p.voucherCategory || seed.voucherCategory,
              name: p.name || seed.name,
              endDate: p.endDate < '2026-12-31' && p.id === 'pr-02' ? seed.endDate : p.endDate,
            };
          });
          const existingPromoIds = new Set(loadedState.promotions.map((p: Promotion) => p.id));
          const missingPromos = INITIAL_PROMOTIONS.filter((p) => !existingPromoIds.has(p.id));
          loadedState.promotions = [...loadedState.promotions, ...missingPromos];
        }
        if (Array.isArray(loadedState.shiftSchedules)) {
          const existingSchIds = new Set(loadedState.shiftSchedules.map((s: ShiftScheduleEntry) => s.id));
          const missingSchedules = INITIAL_SHIFT_SCHEDULES.filter((s) => !existingSchIds.has(s.id));
          loadedState.shiftSchedules = [...loadedState.shiftSchedules, ...missingSchedules];
        }
        localStorage.setItem('nopita_staff_promo_expand_v1', '1');
      }
      // Bổ sung tăng cường đội ngũ Phục vụ/Pha chế & chuẩn hóa lịch ca 7 ngày đồng đều (17 ca/ngày: 6 Phục vụ, 6 Pha chế, 3 Thu ngân, 2 Kho)
      // Ghi ngược trực tiếp vào STORAGE_KEY để tránh mất dữ liệu khi F5/tải lại trang
      if (saved && !localStorage.getItem('nopita_balanced_shift_schedule_v3')) {
        if (Array.isArray(loadedState.staffList)) {
          const existingStaffIds = new Set(loadedState.staffList.map((s: NhanVien) => s.id));
          const missingStaff = INITIAL_STAFF.filter((s) => !existingStaffIds.has(s.id));
          loadedState.staffList = [...loadedState.staffList, ...missingStaff];
        } else {
          loadedState.staffList = [...INITIAL_STAFF];
        }
        if (Array.isArray(loadedState.promotions)) {
          const initialPromoById = new Map(INITIAL_PROMOTIONS.map((p) => [p.id, p]));
          loadedState.promotions = loadedState.promotions.map((p: Promotion) => {
            const seed = initialPromoById.get(p.id);
            if (!seed) return p;
            return {
              ...seed,
              ...p,
              branchId: p.branchId || seed.branchId,
              voucherCategory: p.voucherCategory || seed.voucherCategory,
              name: p.name || seed.name,
            };
          });
          const existingPromoIds = new Set(loadedState.promotions.map((p: Promotion) => p.id));
          const missingPromos = INITIAL_PROMOTIONS.filter((p) => !existingPromoIds.has(p.id));
          loadedState.promotions = [...loadedState.promotions, ...missingPromos];
        } else {
          loadedState.promotions = [...INITIAL_PROMOTIONS];
        }
        const staffForSchedule: NhanVien[] = loadedState.staffList;
        const otherBranchSchedules = Array.isArray(loadedState.shiftSchedules)
          ? loadedState.shiftSchedules.filter(
              (s: ShiftScheduleEntry) => s.branchId !== 'CN-CG' && s.branchId !== 'CN-HK'
            )
          : [];
        loadedState.shiftSchedules = [
          ...otherBranchSchedules,
          ...buildBalancedBranchWeeklySchedule('CN-CG', staffForSchedule),
          ...buildBalancedBranchWeeklySchedule('CN-HK', staffForSchedule),
        ];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(loadedState));
        localStorage.setItem('nopita_balanced_shift_schedule_v2', '1');
        localStorage.setItem('nopita_balanced_shift_schedule_v3', '1');
      }
      // Cập nhật tên Cửa hàng trưởng CN-CG từ Vũ Thùy Linh -> Hoàng Thị Mai Luân & dọn thông báo quá 7 ngày
      if (saved && !localStorage.getItem('nopita_manager_rename_v4')) {
        if (Array.isArray(loadedState.branches)) {
          loadedState.branches = loadedState.branches.map((b: ChiNhanh) =>
            b.managerName === 'Vũ Thùy Linh' ? { ...b, managerName: 'Hoàng Thị Mai Luân' } : b
          );
        }
        if (Array.isArray(loadedState.staffList)) {
          loadedState.staffList = loadedState.staffList.map((s: NhanVien) =>
            s.name === 'Vũ Thùy Linh' ? { ...s, name: 'Hoàng Thị Mai Luân' } : s
          );
        }
        if (Array.isArray(loadedState.auditLogs)) {
          loadedState.auditLogs = loadedState.auditLogs.map((l: NhatKyHoatDong) =>
            l.performerName === 'Vũ Thùy Linh' ? { ...l, performerName: 'Hoàng Thị Mai Luân' } : l
          );
        }
        if (loadedState.currentUser && loadedState.currentUser.name === 'Vũ Thùy Linh') {
          loadedState.currentUser = { ...loadedState.currentUser, name: 'Hoàng Thị Mai Luân' };
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(loadedState));
        localStorage.setItem('nopita_manager_rename_v4', '1');
      }
      // Bổ sung thực đơn phong phú (35 sản phẩm, 5 danh mục) + 20 nguyên liệu, lô FEFO & công thức chuẩn hóa mới
      if (saved && !localStorage.getItem('nopita_rich_menu_v5')) {
        const mergeById = <T extends { id: string }>(existing: T[] | undefined, seeds: T[]): T[] => {
          const base = Array.isArray(existing) ? existing : [];
          const existingIds = new Set(base.map((item) => item.id));
          return [...base, ...seeds.filter((s) => !existingIds.has(s.id))];
        };

        loadedState.categories = mergeById(loadedState.categories, INITIAL_CATEGORIES);
        loadedState.suppliers = mergeById(loadedState.suppliers, INITIAL_SUPPLIERS);
        loadedState.ingredients = mergeById(loadedState.ingredients, INITIAL_INGREDIENTS);
        loadedState.lots = mergeById(loadedState.lots, INITIAL_LOTS);
        loadedState.products = mergeById(loadedState.products, INITIAL_PRODUCTS);

        const upgradedRecipeIds = new Set([
          'prod-tra-thach-dao',
          'prod-tra-thach-vai',
          'prod-tra-dao-cam-sa',
          'prod-cold-brew-cam-sa',
          'prod-tra-olong-kem-cheese',
        ]);
        const canonicalRecipesByProd = new Map(INITIAL_RECIPES.map((r) => [r.productId, r]));
        const savedRecipes: Recipe[] = Array.isArray(loadedState.recipes)
          ? loadedState.recipes.map((r: Recipe) =>
              upgradedRecipeIds.has(r.productId) && canonicalRecipesByProd.has(r.productId)
                ? canonicalRecipesByProd.get(r.productId)!
                : r
            )
          : [];
        const savedRecipeIds = new Set(savedRecipes.map((r) => r.productId));
        loadedState.recipes = [
          ...savedRecipes,
          ...INITIAL_RECIPES.filter((r) => !savedRecipeIds.has(r.productId)),
        ];

        localStorage.setItem(STORAGE_KEY, JSON.stringify(loadedState));
        localStorage.setItem('nopita_rich_menu_v5', '1');
      }
      // Đồng bộ bộ dữ liệu demo doanh thu đa chi nhánh (CN-CG + CN-HK), phiếu nhập kho & Ca #1 đang mở (1 lần duy nhất)
      if (saved && !localStorage.getItem('nopita_demo_revenue_sync_v6')) {
        const mergeById = <T extends { id: string }>(existing: T[] | undefined, seeds: T[]): T[] => {
          const base = Array.isArray(existing) ? existing : [];
          const existingIds = new Set(base.map((item) => item.id));
          return [...base, ...seeds.filter((s) => !existingIds.has(s.id))];
        };

        const openDemoShift = createInitialOpenShift();
        if (!loadedState.currentShift || loadedState.currentShift.id === 0) {
          loadedState.currentShift = openDemoShift;
          loadedState.shifts = Array.isArray(loadedState.shifts) && loadedState.shifts.length > 0
            ? [openDemoShift, ...loadedState.shifts]
            : [openDemoShift];
        }

        const shiftDate = loadedState.currentShift?.openedDate || openDemoShift.openedDate;
        const demoOrders = createInitialDemoOrders(shiftDate);
        loadedState.orders = mergeById(loadedState.orders, demoOrders);

        // Đồng bộ phiếu nhập kho CN-CG & CN-HK và chuẩn hóa NK015 (20.000 ml × 30 đ = 600.000 đ) nếu vẫn đang chờ duyệt
        const mergedVouchers = mergeById(loadedState.stockVouchers, INITIAL_STOCK_VOUCHERS).map((v) => {
          if (v.id === 'NK015' && v.status === 'Chờ duyệt' && v.lines?.[0]?.quantity === 60000) {
            return {
              ...v,
              tongChiPhi: 600000,
              reason: 'Nhập bổ sung sữa tươi Dalat Milk 20.000 ml cho ca chiều (20.000 ml × 30 đ/ml = 600.000 đ)',
              lines: v.lines.map((line, idx) =>
                idx === 0 ? { ...line, quantity: 20000, unitPrice: 30 } : line
              ),
            };
          }
          return v;
        });
        loadedState.stockVouchers = mergedVouchers;

        // Đồng bộ REQ-001 (DH0231) và REQ-002 (NK015) nếu vẫn đang Chờ duyệt
        const mergedApprovals = mergeById(loadedState.approvals, INITIAL_APPROVALS).map((a) => {
          if (a.id === 'REQ-002' && a.status === 'Chờ duyệt' && a.meta?.quantity === 60000) {
            const canonical = INITIAL_APPROVALS.find((seed) => seed.id === 'REQ-002');
            return canonical ? { ...a, ...canonical, status: a.status } : a;
          }
          if (a.id === 'REQ-001' && a.status === 'Chờ duyệt') {
            const canonical = INITIAL_APPROVALS.find((seed) => seed.id === 'REQ-001');
            return canonical ? { ...a, ...canonical, status: a.status } : a;
          }
          return a;
        });
        loadedState.approvals = mergedApprovals;

        loadedState.stockLedger = mergeById(loadedState.stockLedger, INITIAL_STOCK_LEDGER);
        loadedState.auditLogs = mergeById(loadedState.auditLogs, INITIAL_AUDIT_LOGS);

        // Đồng bộ trạng thái bàn Bàn 03 (DH0234) & Bàn 05 (DH0231) nếu các đơn này vẫn đang hoạt động
        if (Array.isArray(loadedState.tables)) {
          const activeDH0234 = loadedState.orders.find(
            (o: Order) => o.id === 'DH0234' && o.status !== 'Hoàn tất' && o.status !== 'Đã hủy'
          );
          const activeDH0231 = loadedState.orders.find(
            (o: Order) => o.id === 'DH0231' && o.status !== 'Hoàn tất' && o.status !== 'Đã hủy'
          );
          loadedState.tables = loadedState.tables.map((t: Ban) => {
            if (t.branchId === 'CN-CG' && t.id === 3 && activeDH0234 && t.status === 'Trống') {
              return { ...t, status: 'Có khách', currentOrderId: 'DH0234' };
            }
            if (t.branchId === 'CN-CG' && t.id === 5 && activeDH0231 && t.status === 'Trống') {
              return { ...t, status: 'Có khách', currentOrderId: 'DH0231' };
            }
            return t;
          });
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(loadedState));
        localStorage.setItem('nopita_demo_revenue_sync_v6', '1');
      }
      // Tự động xóa các thông báo quá 7 ngày (1 tuần) khi tải lại trang
      if (Array.isArray(loadedState.notifications)) {
        loadedState.notifications = pruneExpiredNotifications(loadedState.notifications);
      }
      // Chuẩn hóa Đá viên là vật tư tiêu hao theo ca/ngày (không theo dõi HSD dài ngày) & khóa Light mode
      loadedState.theme = 'light';
      if (Array.isArray(loadedState.ingredients)) {
        loadedState.ingredients = loadedState.ingredients.map((ing: Ingredient) =>
          ing.id === 'ing-ice'
            ? { ...ing, isDailyConsumable: true, minStock: Math.max(ing.minStock || 0, 5000) }
            : ing
        );
      }
      if (Array.isArray(loadedState.lots)) {
        let iceNormalized = false;
        const restoredLegacyAutoVoucherIds = new Set<string>();
        loadedState.lots = loadedState.lots.map((lot: IngredientLot) => {
          if (lot.ingredientId === 'ing-ice') {
            if (lot.id === 'LOT-IC01' && lot.expiryDate === '2026-11-13') {
              iceNormalized = true;
              return {
                ...lot,
                quantity: 30000,
                remaining: 30000,
                receivedDate: getLocalTodayDateStr(),
                expiryDate: null,
                shiftLabel: lot.shiftLabel || 'Ca Sáng',
                note: lot.note || 'Đá viên giao đầu ca sáng (30 kg)',
              };
            }
            if (lot.expiryDate !== null) {
              iceNormalized = true;
              return { ...lot, expiryDate: null, shiftLabel: lot.shiftLabel || 'Ca Sáng' };
            }
          }
          // Di chuyển các lô hết hạn từng bị tự động xóa về 0 ở bản cũ (XK-HETHAN-*) sang trạng thái "Hết hạn — Chờ xuất hủy"
          if (
            lot.remaining === 0 &&
            (lot.expiredAutoScrappedQty || 0) > 0 &&
            !lot.disposedAt &&
            (!lot.expiredVoucherId || lot.expiredVoucherId.startsWith('XK-HETHAN-'))
          ) {
            if (lot.expiredVoucherId) {
              restoredLegacyAutoVoucherIds.add(lot.expiredVoucherId);
            }
            const restoredLot: IngredientLot = {
              ...lot,
              remaining: lot.expiredAutoScrappedQty || 0,
            };
            delete restoredLot.expiredAutoScrappedQty;
            delete restoredLot.expiredVoucherId;
            return restoredLot;
          }
          return lot;
        });
        if (restoredLegacyAutoVoucherIds.size > 0) {
          if (Array.isArray(loadedState.stockVouchers)) {
            loadedState.stockVouchers = loadedState.stockVouchers.filter(
              (v: StockVoucher) => !restoredLegacyAutoVoucherIds.has(v.id)
            );
          }
          if (Array.isArray(loadedState.stockLedger)) {
            loadedState.stockLedger = loadedState.stockLedger.filter(
              (e: SoKhoEntry) =>
                !(
                  e.type === 'Xuất hủy tự động (Hết hạn)' &&
                  e.voucherId &&
                  restoredLegacyAutoVoucherIds.has(e.voucherId)
                )
            );
          }
        }
        if (iceNormalized && Array.isArray(loadedState.ingredients)) {
          const totalIce = loadedState.lots
            .filter((l: IngredientLot) => l.ingredientId === 'ing-ice' && l.remaining > 0)
            .reduce((s: number, l: IngredientLot) => s + l.remaining, 0);
          loadedState.ingredients = loadedState.ingredients.map((ing: Ingredient) =>
            ing.id === 'ing-ice' ? { ...ing, currentStock: totalIce } : ing
          );
        }
      }
      if (Array.isArray(loadedState.alerts)) {
        loadedState.alerts = loadedState.alerts.filter(
          (a: CanhBao) =>
            !(
              a.id === 'alt-expired-LOT-IC01' ||
              a.id === 'alt-exp-LOT-IC01' ||
              a.id.startsWith('alt-expired-auto-')
            )
        );
      }
    } catch (e) {
      console.error('Failed to parse localStorage state', e);
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', 'light');
  }

  // Session verification: if session expired, clear user
  let initialUser: NhanVien | null = null;
  let initialRole: Role | null = null;
  if (loadedState.currentUser && loadedState.sessionExpiresAt && loadedState.sessionExpiresAt > Date.now()) {
    initialUser = loadedState.currentUser;
    initialRole = loadedState.activeRole || loadedState.currentUser.role;
  }

  // A4: Synchronous localStorage persistence so F5 / reload never loses or resets stock state
  const persistToLocalStorage = () => {
    if (typeof window === 'undefined') return;
    try {
      const full = get();
      const stateToSave = {
        theme: full.theme,
        currentUser: full.currentUser,
        activeRole: full.activeRole,
        sessionExpiresAt: full.sessionExpiresAt,
        activeBranchId: full.activeBranchId,
        branches: full.branches,
        categories: full.categories,
        roles: full.roles,
        suppliers: full.suppliers,
        staffList: full.staffList,
        tables: full.tables,
        ingredients: full.ingredients,
        lots: full.lots,
        products: full.products,
        recipes: full.recipes,
        orders: full.orders,
        giuRecords: full.giuRecords,
        stockVouchers: full.stockVouchers,
        stockLedger: full.stockLedger,
        shifts: full.shifts,
        currentShift: full.currentShift,
        members: full.members,
        promotions: full.promotions,
        approvals: full.approvals,
        auditLogs: full.auditLogs,
        alerts: full.alerts,
        notifications: full.notifications,
        shiftSchedules: full.shiftSchedules,
        systemConfig: full.systemConfig,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch (e) {
      console.error('Error saving to localStorage', e);
    }
  };

  const syncState = (
    partial: Partial<AppStore>,
    actionType: SyncAction = 'STATE_SYNC',
    meta?: { orderId?: string; tableNumber?: number | null; actionDescription?: string; lowStockWarnings?: string[] }
  ) => {
    set(partial);
    persistToLocalStorage();
    broadcastAction(actionType, partial, meta);
  };

  // Sinh mã định danh duy nhất không bao giờ trùng lặp (LOT-, NK, XK, KK, REQ-)
  const generateUniqueCode = (prefix: string, existingIds: string[], pad = 3): string => {
    const existingSet = new Set(existingIds);
    const regex = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`);
    let maxNum = 0;
    for (const id of existingIds) {
      const m = id.match(regex);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    let nextNum = maxNum + 1;
    let candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
    while (existingSet.has(candidate)) {
      nextNum += 1;
      candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
    }
    return candidate;
  };

  // Luôn đồng bộ Ingredient.currentStock = Σ(lots.remaining > 0 && !isLotExpired(lot)) (Single Source of Truth — tuyệt đối không tính lô hết hạn)
  const reconcileIngredientsWithLots = (
    ingredients: Ingredient[],
    lots: IngredientLot[],
    costPriceOverride?: { ingredientId: string; unitPrice: number }
  ): Ingredient[] => {
    const stockByIng = new Map<string, number>();
    for (const lot of lots) {
      if (lot.remaining > 0 && !isLotExpired(lot, ingredients)) {
        stockByIng.set(lot.ingredientId, (stockByIng.get(lot.ingredientId) || 0) + lot.remaining);
      }
    }
    return ingredients.map((ing) => {
      const exactStock = stockByIng.get(ing.id) || 0;
      const updatedCost =
        costPriceOverride && costPriceOverride.ingredientId === ing.id && costPriceOverride.unitPrice > 0
          ? costPriceOverride.unitPrice
          : ing.costPrice;
      return {
        ...ing,
        currentStock: exactStock,
        costPrice: updatedCost,
      };
    });
  };

  // Đồng bộ tự động danh sách cảnh báo tồn kho (kho_min, sap_het_han, kho_hethan) & dọn cảnh báo phiếu nhập đã xử lý
  const reconcileStockAlerts = (
    ingredients: Ingredient[],
    lots: IngredientLot[],
    giuRecords: GiuNguyenLieuRecord[],
    existingAlerts: CanhBao[],
    branchId: string,
    resolvedVoucherId?: string,
    expiryWarningDays: number = DEFAULT_SYSTEM_CONFIG.expiryWarningDays
  ): CanhBao[] => {
    const nowMs = Date.now();
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const actualByIng = new Map<string, number>();
    for (const lot of lots) {
      if (lot.remaining > 0 && !isLotExpired(lot, ingredients)) {
        actualByIng.set(lot.ingredientId, (actualByIng.get(lot.ingredientId) || 0) + lot.remaining);
      }
    }
    const reservedByIng = new Map<string, number>();
    for (const r of giuRecords) {
      if (r.status === 'Đang giữ') {
        reservedByIng.set(r.ingredientId, (reservedByIng.get(r.ingredientId) || 0) + r.quantity);
      }
    }

    // Giữ lại các cảnh báo thủ công (loại bỏ cảnh báo tự động cũ kho_min / sap_het_han / kho_hethan để tái tính chính xác)
    const manualAlerts = existingAlerts.filter((a) => {
      if (a.type === 'kho_min' || a.type === 'sap_het_han' || a.type === 'kho_hethan') {
        return false;
      }
      if (
        resolvedVoucherId &&
        a.type === 'nhap_kho_cho_duyet' &&
        (a.title.includes(resolvedVoucherId) || a.message.includes(resolvedVoucherId))
      ) {
        return false;
      }
      return true;
    });

    const existingById = new Map(existingAlerts.map((a) => [a.id, a]));

    const activeMinAlerts: CanhBao[] = [];
    for (const ing of ingredients) {
      const actual = actualByIng.get(ing.id) || 0;
      const reserved = reservedByIng.get(ing.id) || 0;
      const available = Math.max(0, actual - reserved);
      if (available <= ing.minStock) {
        const alertId = `alt-min-${ing.id}`;
        const prev = existingById.get(alertId);
        const isOut = available <= 0;
        const title = isOut
          ? `Hết nguyên liệu: ${ing.name}`
          : `Nguyên liệu dưới định mức: ${ing.name}`;
        const message = isOut
          ? `${ing.name} đã hết tồn còn hạn (0 ${ing.unit}). Các sản phẩm dùng nguyên liệu này đã tự động khóa bán.`
          : `${ing.name} chỉ còn ${available.toLocaleString('vi-VN')} ${ing.unit} còn hạn (định mức tối thiểu: ${ing.minStock.toLocaleString('vi-VN')} ${ing.unit}). Vui lòng lập phiếu nhập kho.`;
        activeMinAlerts.push({
          id: alertId,
          branchId,
          type: 'kho_min',
          title,
          message,
          timestamp: prev && prev.title === title ? prev.timestamp : nowStr,
          isRead: prev && prev.title === title ? prev.isRead : false,
        });
      }
    }

    // UC-12 E-2: Cảnh báo lô sắp hết hạn (<= expiryWarningDays) và lô hết hạn chưa kịp xử lý
    const activeExpiryAlerts: CanhBao[] = [];
    for (const lot of lots) {
      if (lot.remaining <= 0 || !lot.expiryDate) continue;
      const ing = ingredients.find((i) => i.id === lot.ingredientId);
      if (ing?.isDailyConsumable) continue;

      const ingName = ing?.name || lot.ingredientId;
      const unit = ing?.unit || '';

      if (isLotExpired(lot, ingredients)) {
        const alertId = `alt-expired-${lot.id}`;
        const prev = existingById.get(alertId);
        const title = `Lô hết hạn chờ xuất hủy: ${ingName} (${lot.id})`;
        const message = `Lô ${lot.id} (${ingName}) đã hết hạn ngày ${lot.expiryDate}, còn ${lot.remaining.toLocaleString('vi-VN')} ${unit} đã bị khóa bán. Vui lòng kiểm đếm và lập phiếu xuất hủy.`;
        activeExpiryAlerts.push({
          id: alertId,
          branchId,
          type: 'kho_hethan',
          title,
          message,
          timestamp: prev ? prev.timestamp : nowStr,
          isRead: prev ? prev.isRead : false,
        });
        continue;
      }

      const expEndMs = new Date(`${lot.expiryDate}T23:59:59`).getTime();
      if (Number.isNaN(expEndMs)) continue;
      const daysLeft = Math.floor((expEndMs - nowMs) / (24 * 60 * 60 * 1000));
      if (daysLeft >= 0 && daysLeft <= expiryWarningDays) {
        const alertId = `alt-exp-${lot.id}`;
        const prev = existingById.get(alertId);
        const daysLabel = daysLeft === 0 ? 'hết hạn hôm nay' : `còn ${daysLeft} ngày`;
        const title = `Lô sắp hết hạn (${daysLabel}): ${ingName}`;
        const message = `Lô ${lot.id} (${ingName}) còn ${lot.remaining.toLocaleString('vi-VN')} ${unit}, HSD ${lot.expiryDate} (${daysLabel}). Ưu tiên xuất FEFO hoặc xử lý hủy cận date.`;
        activeExpiryAlerts.push({
          id: alertId,
          branchId,
          type: 'sap_het_han',
          title,
          message,
          timestamp: prev && prev.title === title ? prev.timestamp : nowStr,
          isRead: prev && prev.title === title ? prev.isRead : false,
        });
      }
    }

    return [...manualAlerts, ...activeExpiryAlerts, ...activeMinAlerts];
  };

  // Đẩy thông báo chuông (AppNotification) không trùng lặp cho các lô kho_hethan (chờ xuất hủy) & sap_het_han tới Kho / CHT / Admin
  const mergeExpiryNotifications = (
    alerts: CanhBao[],
    existingNotifications: AppNotification[]
  ): AppNotification[] => {
    const existingIds = new Set(existingNotifications.map((n) => n.id));
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const added: AppNotification[] = [];
    for (const alt of alerts) {
      if (
        alt.type === 'kho_hethan' &&
        alt.id.startsWith('alt-expired-') &&
        !alt.id.startsWith('alt-expired-auto-')
      ) {
        const lotKey = alt.id.replace(/^alt-expired-/, '');
        const notifId = `notif-expired-pending-${lotKey}`;
        if (existingIds.has(notifId)) continue;
        existingIds.add(notifId);
        added.push({
          id: notifId,
          type: 'alert',
          title: `🚫 ${alt.title}`,
          message: alt.message,
          timestamp: nowStr,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Nhân viên kho', 'Cửa hàng trưởng', 'Quản trị viên'],
          branchId: 'ALL',
        });
        continue;
      }
      if (alt.type !== 'sap_het_han') continue;
      const notifId = `notif-exp-${alt.id.replace(/^alt-exp-/, '')}`;
      if (existingIds.has(notifId)) continue;
      existingIds.add(notifId);
      added.push({
        id: notifId,
        type: 'alert',
        title: `⏰ ${alt.title}`,
        message: alt.message,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Nhân viên kho', 'Cửa hàng trưởng', 'Quản trị viên'],
        branchId: 'ALL',
      });
    }
    if (added.length === 0) return pruneExpiredNotifications(existingNotifications);
    return pruneExpiredNotifications([...added, ...existingNotifications]);
  };

  /**
   * Đồng bộ trạng thái khóa hàng hết hạn trên snapshot (KHÔNG tự xóa remaining về 0 trong im lặng):
   * - Giữ nguyên lot.remaining của các lô đã hết hạn ở trạng thái "Hết hạn — Chờ xuất hủy" để Kho/CHT kiểm đếm & lập phiếu xuất hủy chính thức.
   * - Đồng bộ lại ingredients.currentStock CHỈ tính các lô còn hạn (!isLotExpired) -> POS/Phục vụ/QR/KDS khóa bán 100%.
   * - Tạo cảnh báo kho_hethan (chờ xuất hủy), kho_min (khi tồn đạt chuẩn tụt dưới định mức) và thông báo chuông không trùng lặp.
   */
  const applyAutoExpireLotsToSnapshot = (snapshot: {
    ingredients: Ingredient[];
    lots: IngredientLot[];
    giuRecords: GiuNguyenLieuRecord[];
    stockVouchers: StockVoucher[];
    stockLedger: SoKhoEntry[];
    auditLogs: NhatKyHoatDong[];
    alerts: CanhBao[];
    notifications: AppNotification[];
    branchId: string;
    expiryWarningDays?: number;
  }): {
    changed: boolean;
    expiredCount: number;
    vouchersCreated: string[];
    ingredients: Ingredient[];
    lots: IngredientLot[];
    stockVouchers: StockVoucher[];
    stockLedger: SoKhoEntry[];
    auditLogs: NhatKyHoatDong[];
    alerts: CanhBao[];
    notifications: AppNotification[];
  } => {
    const expiredPendingLots = snapshot.lots.filter(
      (lot) => lot.remaining > 0 && isLotExpired(lot, snapshot.ingredients)
    );

    const updatedIngredients = reconcileIngredientsWithLots(snapshot.ingredients, snapshot.lots);
    const updatedAlerts = reconcileStockAlerts(
      updatedIngredients,
      snapshot.lots,
      snapshot.giuRecords,
      snapshot.alerts,
      snapshot.branchId,
      undefined,
      snapshot.expiryWarningDays ?? DEFAULT_SYSTEM_CONFIG.expiryWarningDays
    );
    const updatedNotifications = mergeExpiryNotifications(updatedAlerts, snapshot.notifications);

    const stockChanged = updatedIngredients.some((ing, idx) => {
      const prev = snapshot.ingredients[idx];
      return !prev || prev.currentStock !== ing.currentStock;
    });
    const alertsChanged =
      updatedAlerts.length !== snapshot.alerts.length ||
      updatedAlerts.some((a, idx) => snapshot.alerts[idx]?.id !== a.id || snapshot.alerts[idx]?.message !== a.message);
    const notifsChanged = updatedNotifications.length !== snapshot.notifications.length;

    return {
      changed: stockChanged || alertsChanged || notifsChanged,
      expiredCount: expiredPendingLots.length,
      vouchersCreated: [],
      ingredients: updatedIngredients,
      lots: snapshot.lots,
      stockVouchers: snapshot.stockVouchers,
      stockLedger: snapshot.stockLedger,
      auditLogs: snapshot.auditLogs,
      alerts: updatedAlerts,
      notifications: updatedNotifications,
    };
  };

  // Pull fresh inventory & transactional state from localStorage before critical validations (A3 multi-tab concurrency)
  const syncLatestStockFromStorage = () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const updates: Partial<AppStore> = {};
      if (Array.isArray(parsed.lots)) updates.lots = parsed.lots;
      if (Array.isArray(parsed.giuRecords)) updates.giuRecords = parsed.giuRecords;
      if (Array.isArray(parsed.ingredients)) updates.ingredients = parsed.ingredients;
      if (Array.isArray(parsed.orders)) updates.orders = parsed.orders;
      if (Array.isArray(parsed.stockVouchers)) updates.stockVouchers = parsed.stockVouchers;
      if (Array.isArray(parsed.stockLedger)) updates.stockLedger = parsed.stockLedger;
      if (parsed.currentShift) updates.currentShift = parsed.currentShift;
      if (Array.isArray(parsed.shifts)) updates.shifts = parsed.shifts;
      if (Array.isArray(parsed.approvals)) updates.approvals = parsed.approvals;
      if (Array.isArray(parsed.products)) updates.products = parsed.products;
      if (Array.isArray(parsed.recipes)) updates.recipes = parsed.recipes;
      if (Array.isArray(parsed.alerts)) updates.alerts = parsed.alerts;
      if (Array.isArray(parsed.suppliers)) updates.suppliers = parsed.suppliers;
      if (parsed.systemConfig && typeof parsed.systemConfig === 'object') {
        updates.systemConfig = { ...DEFAULT_SYSTEM_CONFIG, ...parsed.systemConfig };
      }
      if (Array.isArray(parsed.notifications)) {
        updates.notifications = pruneExpiredNotifications(parsed.notifications);
      }
      if (Array.isArray(parsed.promotions)) updates.promotions = parsed.promotions;
      if (Array.isArray(parsed.tables)) updates.tables = parsed.tables;
      if (Array.isArray(parsed.auditLogs)) updates.auditLogs = parsed.auditLogs;
      if (Array.isArray(parsed.shiftSchedules)) updates.shiftSchedules = parsed.shiftSchedules;
      if (Array.isArray(parsed.members)) {
        updates.members = parsed.members.map((m: Member) => normalizeMember(m));
      }

      if (updates.ingredients && updates.lots) {
        const cur = get();
        const expiredPass = applyAutoExpireLotsToSnapshot({
          ingredients: updates.ingredients,
          lots: updates.lots,
          giuRecords: updates.giuRecords || cur.giuRecords,
          stockVouchers: updates.stockVouchers || cur.stockVouchers,
          stockLedger: updates.stockLedger || cur.stockLedger,
          auditLogs: updates.auditLogs || cur.auditLogs,
          alerts: updates.alerts || cur.alerts,
          notifications: updates.notifications || cur.notifications,
          branchId: cur.activeBranchId || 'CN-CG',
          expiryWarningDays:
            updates.systemConfig?.expiryWarningDays ?? cur.systemConfig?.expiryWarningDays,
        });
        updates.ingredients = expiredPass.ingredients;
        updates.lots = expiredPass.lots;
        if (expiredPass.changed) {
          updates.stockVouchers = expiredPass.stockVouchers;
          updates.stockLedger = expiredPass.stockLedger;
          updates.auditLogs = expiredPass.auditLogs;
          updates.alerts = expiredPass.alerts;
          updates.notifications = expiredPass.notifications;
        }
      }
      if (Object.keys(updates).length > 0) {
        set(updates);
      }
    } catch (_) {}
  };

  // Đồng bộ khóa bán lô hết hạn & cập nhật cảnh báo chờ xuất hủy (không xóa remaining về 0 trong im lặng)
  const autoExpireLots = (): { expiredCount: number; vouchersCreated: string[] } => {
    const state = get();
    const res = applyAutoExpireLotsToSnapshot({
      ingredients: state.ingredients,
      lots: state.lots,
      giuRecords: state.giuRecords,
      stockVouchers: state.stockVouchers,
      stockLedger: state.stockLedger,
      auditLogs: state.auditLogs,
      alerts: state.alerts,
      notifications: state.notifications,
      branchId: state.activeBranchId || 'CN-CG',
      expiryWarningDays: state.systemConfig?.expiryWarningDays,
    });

    if (res.changed) {
      syncState(
        {
          ingredients: res.ingredients,
          alerts: res.alerts,
          notifications: res.notifications,
        },
        'LOW_STOCK_ALERT',
        {
          actionDescription:
            res.expiredCount > 0
              ? `Khóa bán ${res.expiredCount} lô nguyên liệu hết hạn chờ xuất hủy`
              : 'Đồng bộ cảnh báo hạn sử dụng nguyên liệu',
        }
      );
    }
    return { expiredCount: res.expiredCount, vouchersCreated: res.vouchersCreated };
  };

  // A1: Tồn đạt chuẩn = tổng các lô CÒN HẠN trong kho (tuyệt đối loại bỏ lô hết hạn)
  const getActualStock = (ingredientId: string): number => {
    const state = get();
    return state.lots
      .filter(
        (lot) =>
          lot.ingredientId === ingredientId &&
          lot.remaining > 0 &&
          !isLotExpired(lot, state.ingredients)
      )
      .reduce((sum, lot) => sum + lot.remaining, 0);
  };

  // A1b: Tồn hết hạn chờ xuất hủy = tổng các lô ĐÃ HẾT HẠN có remaining > 0 (đã khóa bán, chờ Kho/CHT lập phiếu xuất hủy)
  const getExpiredPendingStock = (ingredientId: string): number => {
    const state = get();
    return state.lots
      .filter(
        (lot) =>
          lot.ingredientId === ingredientId &&
          lot.remaining > 0 &&
          isLotExpired(lot, state.ingredients)
      )
      .reduce((sum, lot) => sum + lot.remaining, 0);
  };

  // A1: Đang giữ = tổng lượng đã giữ cho các đơn chưa pha xong
  const getReservedStock = (ingredientId: string): number => {
    const state = get();
    return state.giuRecords
      .filter((r) => r.ingredientId === ingredientId && r.status === 'Đang giữ')
      .reduce((sum, r) => sum + r.quantity, 0);
  };

  // A1: KHẢ DỤNG = tồn đạt chuẩn (còn hạn) − đang giữ (con số duy nhất dùng để quyết định bán được hay không)
  const getAvailableStock = (ingredientId: string): number => {
    return Math.max(0, getActualStock(ingredientId) - getReservedStock(ingredientId));
  };

  // A2: maxQty(món, size) = min trên các nguyên liệu của công thức của floor(KHẢ DỤNG_nguyên_liệu_còn_hạn / định lượng)
  // Tính cả các dòng (và topping) đã có trong giỏ hiện tại
  const getProductMaxQty = (
    productId: string,
    size: CupSize = 'M',
    cartLines: OrderLine[] = [],
    excludeLineId?: string
  ): ProductMaxQtyResult => {
    const state = get();
    const recipe = state.recipes.find((r) => r.productId === productId);
    if (!recipe) {
      return {
        maxQty: 999,
        remainingAddable: 999,
        limitingIngredientId: '',
        limitingIngredientName: '',
      };
    }

    const items = (recipe.recipesBySize as any)[size] || recipe.recipesBySize.M || [];
    if (items.length === 0) {
      return {
        maxQty: 999,
        remainingAddable: 999,
        limitingIngredientId: '',
        limitingIngredientName: '',
      };
    }

    const usedByOtherLines: Record<string, number> = {};
    let currentLineQtyInCart = 0;

    for (const line of cartLines) {
      if (excludeLineId) {
        if (line.id === excludeLineId) {
          currentLineQtyInCart += line.quantity;
          continue;
        }
      } else {
        if (line.productId === productId && line.size === size) {
          currentLineQtyInCart += line.quantity;
          continue;
        }
      }

      const lineRecipe = state.recipes.find((r) => r.productId === line.productId);
      if (lineRecipe) {
        const lineItems = (lineRecipe.recipesBySize as any)[line.size] || lineRecipe.recipesBySize.M || [];
        for (const li of lineItems) {
          usedByOtherLines[li.ingredientId] = (usedByOtherLines[li.ingredientId] || 0) + li.quantity * line.quantity;
        }
      }
      for (const topName of line.toppings || []) {
        const topOpt = getToppingOption(topName);
        if (topOpt?.ingredientId && topOpt.ingredientQty) {
          usedByOtherLines[topOpt.ingredientId] =
            (usedByOtherLines[topOpt.ingredientId] || 0) + topOpt.ingredientQty * line.quantity;
        }
      }
    }

    let minMaxQty = Infinity;
    let limitingIngredientId = '';
    let limitingIngredientName = '';

    for (const item of items) {
      if (item.quantity <= 0) continue;
      const totalAvail = getAvailableStock(item.ingredientId);
      const occupiedByOthers = usedByOtherLines[item.ingredientId] || 0;
      const netAvailForThis = Math.max(0, totalAvail - occupiedByOthers);
      const possibleQty = Math.floor(netAvailForThis / item.quantity);

      if (possibleQty < minMaxQty) {
        minMaxQty = possibleQty;
        limitingIngredientId = item.ingredientId;
        const ing = state.ingredients.find((i) => i.id === item.ingredientId);
        limitingIngredientName = ing ? ing.name : item.ingredientId;
      }
    }

    const finalMaxQty = minMaxQty === Infinity ? 0 : Math.max(0, minMaxQty);
    const remainingAddable = Math.max(0, finalMaxQty - currentLineQtyInCart);

    return {
      maxQty: finalMaxQty,
      remainingAddable,
      limitingIngredientId,
      limitingIngredientName,
    };
  };

  // Kiểm tra tồn khả dụng còn hạn cho từng Topping (có tính phần nguyên liệu đã nằm trong giỏ)
  const getToppingMaxQty = (
    toppingName: string,
    cartLines: OrderLine[] = []
  ): { maxQty: number; ingredientName: string; isOutOfStock: boolean } => {
    const topOpt = getToppingOption(toppingName);
    if (!topOpt?.ingredientId || !topOpt.ingredientQty || topOpt.ingredientQty <= 0) {
      return { maxQty: 999, ingredientName: '', isOutOfStock: false };
    }
    const state = get();
    const ingId = topOpt.ingredientId;
    const ing = state.ingredients.find((i) => i.id === ingId);
    let usedInCart = 0;
    for (const line of cartLines) {
      const lineRecipe = state.recipes.find((r) => r.productId === line.productId);
      if (lineRecipe) {
        const lineItems = (lineRecipe.recipesBySize as any)[line.size] || lineRecipe.recipesBySize.M || [];
        for (const li of lineItems) {
          if (li.ingredientId === ingId) {
            usedInCart += li.quantity * line.quantity;
          }
        }
      }
      for (const tn of line.toppings || []) {
        const t = getToppingOption(tn);
        if (t?.ingredientId === ingId && t.ingredientQty) {
          usedInCart += t.ingredientQty * line.quantity;
        }
      }
    }
    const netAvail = Math.max(0, getAvailableStock(ingId) - usedInCart);
    const maxQty = Math.floor(netAvail / topOpt.ingredientQty);
    return {
      maxQty,
      ingredientName: ing?.name || ingId,
      isOutOfStock: maxQty <= 0,
    };
  };

  // A3: Kiểm tra lại giỏ hàng với dữ liệu mới nhất + tự động trừ lô hết hạn TRƯỚC khi gửi đơn
  const validateCartBeforeSubmit = (lines: OrderLine[]) => {
    syncLatestStockFromStorage();
    autoExpireLots();
    const conflicts: CartStockConflict[] = [];

    // Duyệt tuần tự từng dòng và tích lũy lượng nguyên liệu (công thức + topping) đã dùng bởi các dòng đứng trước
    const state = get();
    const runningUsed: Record<string, number> = {};

    for (const line of lines) {
      const prod = state.products.find((p) => p.id === line.productId);
      if (prod && !prod.isActive) {
        conflicts.push({
          lineId: line.id,
          productId: line.productId,
          productName: line.productName,
          size: line.size,
          requestedQty: line.quantity,
          availableMaxQty: 0,
          limitingIngredientName: 'Sản phẩm đang tạm ngừng kinh doanh',
        });
        continue;
      }

      // Gom tổng định lượng nguyên liệu cần cho 1 đơn vị của dòng này (công thức + topping đi kèm)
      const perUnitNeed: Record<string, number> = {};
      const recipe = state.recipes.find((r) => r.productId === line.productId);
      if (recipe) {
        const items = (recipe.recipesBySize as any)[line.size] || recipe.recipesBySize.M || [];
        for (const item of items) {
          if (item.quantity > 0) {
            perUnitNeed[item.ingredientId] = (perUnitNeed[item.ingredientId] || 0) + item.quantity;
          }
        }
      }
      for (const topName of line.toppings || []) {
        const topOpt = getToppingOption(topName);
        if (topOpt?.ingredientId && topOpt.ingredientQty && topOpt.ingredientQty > 0) {
          perUnitNeed[topOpt.ingredientId] =
            (perUnitNeed[topOpt.ingredientId] || 0) + topOpt.ingredientQty;
        }
      }

      const neededEntries = Object.entries(perUnitNeed);
      if (neededEntries.length === 0) continue;

      let lineMaxPossible = Infinity;
      let limitingName = '';

      for (const [ingId, unitQty] of neededEntries) {
        const avail = Math.max(0, getAvailableStock(ingId) - (runningUsed[ingId] || 0));
        const possible = Math.floor(avail / unitQty);
        if (possible < lineMaxPossible) {
          lineMaxPossible = possible;
          const ing = state.ingredients.find((i) => i.id === ingId);
          const hasExpiredStock = state.lots.some(
            (l) =>
              l.ingredientId === ingId &&
              ((l.remaining > 0 && isLotExpired(l, state.ingredients)) ||
                (l.expiredDisposedQty || 0) > 0 ||
                (l.expiredAutoScrappedQty || 0) > 0)
          );
          const baseName = ing ? ing.name : ingId;
          limitingName =
            possible <= 0 && hasExpiredStock
              ? `${baseName} (không còn đủ lô còn hạn)`
              : baseName;
        }
      }

      const maxAllowed = lineMaxPossible === Infinity ? 0 : Math.max(0, lineMaxPossible);
      if (line.quantity > maxAllowed) {
        conflicts.push({
          lineId: line.id,
          productId: line.productId,
          productName: line.productName,
          size: line.size,
          requestedQty: line.quantity,
          availableMaxQty: maxAllowed,
          limitingIngredientName: limitingName,
        });
        for (const [ingId, unitQty] of neededEntries) {
          runningUsed[ingId] = (runningUsed[ingId] || 0) + unitQty * maxAllowed;
        }
      } else {
        for (const [ingId, unitQty] of neededEntries) {
          runningUsed[ingId] = (runningUsed[ingId] || 0) + unitQty * line.quantity;
        }
      }
    }

    return {
      valid: conflicts.length === 0,
      conflicts,
    };
  };

  const calculateRecipeCost = (productId: string, size: CupSize = 'M'): number => {
    const state = get();
    const recipe = state.recipes.find((r) => r.productId === productId);
    if (!recipe) return 0;
    const items = (recipe.recipesBySize as any)[size] || recipe.recipesBySize.M || [];
    return items.reduce((sum: number, item: any) => {
      const ing = state.ingredients.find((i) => i.id === item.ingredientId);
      return sum + (ing ? ing.costPrice * item.quantity : 0);
    }, 0);
  };

  const checkProductAvailability = (productId: string, size: CupSize = 'M', quantity = 1) => {
    const state = get();
    const recipe = state.recipes.find((r) => r.productId === productId);
    if (!recipe) return { isAvailable: true, missingIngredients: [] };
    const items = (recipe.recipesBySize as any)[size] || recipe.recipesBySize.M || [];
    const missing: string[] = [];

    for (const item of items) {
      const available = getAvailableStock(item.ingredientId);
      const needed = item.quantity * quantity;
      if (available < needed) {
        const ing = state.ingredients.find((i) => i.id === item.ingredientId);
        missing.push(ing ? `${ing.name} (cần ${needed}${ing.unit}, còn ${available}${ing.unit})` : item.ingredientId);
      }
    }

    return {
      isAvailable: missing.length === 0,
      missingIngredients: missing,
    };
  };

  const checkOrderLinesAvailability = (lines: OrderLine[]) => {
    const state = get();
    const totalNeeded: Record<string, number> = {};

    for (const line of lines) {
      const recipe = state.recipes.find((r) => r.productId === line.productId);
      if (recipe) {
        const items = (recipe.recipesBySize as any)[line.size] || recipe.recipesBySize.M || [];
        for (const item of items) {
          totalNeeded[item.ingredientId] = (totalNeeded[item.ingredientId] || 0) + item.quantity * line.quantity;
        }
      }
      for (const topName of line.toppings || []) {
        const topOpt = getToppingOption(topName);
        if (topOpt?.ingredientId && topOpt.ingredientQty) {
          totalNeeded[topOpt.ingredientId] =
            (totalNeeded[topOpt.ingredientId] || 0) + topOpt.ingredientQty * line.quantity;
        }
      }
    }

    const missing: string[] = [];
    for (const [ingId, needed] of Object.entries(totalNeeded)) {
      const available = getAvailableStock(ingId);
      if (available < needed) {
        const ing = state.ingredients.find((i) => i.id === ingId);
        missing.push(ing ? `${ing.name} (cần ${needed} ${ing.unit}, còn khả dụng ${available} ${ing.unit})` : ingId);
      }
    }

    return {
      isAvailable: missing.length === 0,
      missingIngredients: missing,
    };
  };

  // B2: Danh sách nhân viên hiển thị theo phân quyền
  const getVisibleStaffForCurrentUser = (): NhanVien[] => {
    const state = get();
    const user = state.currentUser;
    if (!user) return [];
    if (user.role === 'Quản trị viên') {
      return state.staffList;
    }
    if (user.role === 'Cửa hàng trưởng') {
      // CHT chỉ thấy nhân viên cấp 1 (Thu ngân, Phục vụ, Pha chế, Nhân viên kho) thuộc CHI NHÁNH CỦA MÌNH
      return state.staffList.filter(
        (s) => s.branchId === user.branchId && getRoleLevel(s.role) === 1
      );
    }
    return [];
  };

  const hasPermission = (permCode: string): boolean => {
    const state = get();
    const user = state.currentUser;
    if (!user) return false;
    const roleObj = state.roles.find((r) => r.name === user.role);
    if (!roleObj) return false;
    if (roleObj.permissions.includes(permCode)) return true;
    // Giữ quyền rbac.manage khi admin.all còn bật để Quản trị viên không bị tự khóa khỏi trang phân quyền
    if (permCode === 'rbac.manage' && roleObj.permissions.includes('admin.all')) return true;
    return false;
  };

  const hasAnyPermission = (permCodes: string[]): boolean => {
    return permCodes.some((code) => hasPermission(code));
  };

  // Helper for adding Audit Logs
  const addAuditLog = (action: string, targetType: string, targetId: string, details: string) => {
    const state = get();
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const logItem: NhatKyHoatDong = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: nowStr,
      performerId: state.currentUser?.id || 'guest',
      performerName: state.currentUser?.name || 'Khách (QR)',
      role: state.activeRole || 'Phục vụ',
      branchId: state.currentUser?.branchId && state.currentUser.branchId !== 'ALL' ? state.currentUser.branchId : state.activeBranchId,
      action,
      targetType,
      targetId,
      details,
    };
    syncState({ auditLogs: [logItem, ...state.auditLogs] });
  };

  // Setup cross-tab sync listener (BroadcastChannel + window storage event)
  const handleExternalSyncPayload = (
    type: SyncAction,
    payload: BroadcastSyncMessage['payload'],
    meta?: BroadcastSyncMessage['meta']
  ) => {
    const updates: Partial<AppStore> = {};
    if (payload.orders) updates.orders = payload.orders;
    if (payload.giuRecords) updates.giuRecords = payload.giuRecords;
    if (payload.lots) updates.lots = payload.lots;
    if (payload.ingredients) updates.ingredients = payload.ingredients;
    if (payload.stockVouchers) updates.stockVouchers = payload.stockVouchers;
    if (payload.stockLedger) updates.stockLedger = payload.stockLedger;
    if (payload.shifts) updates.shifts = payload.shifts;
    if (payload.currentShift) updates.currentShift = payload.currentShift;
    if (payload.approvals) updates.approvals = payload.approvals;
    if (payload.members) updates.members = payload.members.map((m) => normalizeMember(m));
    if (payload.products) updates.products = payload.products;
    if (payload.recipes) updates.recipes = payload.recipes;
    if (payload.promotions) updates.promotions = payload.promotions;
    if (payload.tables) updates.tables = payload.tables;
    if (payload.staffList) updates.staffList = payload.staffList;
    if (payload.branches) updates.branches = payload.branches;
    if (payload.roles) updates.roles = payload.roles;
    if (payload.auditLogs) updates.auditLogs = payload.auditLogs;
    if (payload.alerts) updates.alerts = payload.alerts;
    if (payload.notifications) updates.notifications = payload.notifications;
    if (payload.shiftSchedules) updates.shiftSchedules = payload.shiftSchedules;

    if (updates.ingredients || updates.lots) {
      const cur = get();
      const nextIngs = updates.ingredients || cur.ingredients;
      const nextLots = updates.lots || cur.lots;
      const expiredPass = applyAutoExpireLotsToSnapshot({
        ingredients: nextIngs,
        lots: nextLots,
        giuRecords: updates.giuRecords || cur.giuRecords,
        stockVouchers: updates.stockVouchers || cur.stockVouchers,
        stockLedger: updates.stockLedger || cur.stockLedger,
        auditLogs: updates.auditLogs || cur.auditLogs,
        alerts: updates.alerts || cur.alerts,
        notifications: updates.notifications || cur.notifications,
        branchId: cur.activeBranchId || 'CN-CG',
        expiryWarningDays: cur.systemConfig?.expiryWarningDays,
      });
      updates.ingredients = expiredPass.ingredients;
      updates.lots = expiredPass.lots;
      if (expiredPass.changed) {
        updates.stockVouchers = expiredPass.stockVouchers;
        updates.stockLedger = expiredPass.stockLedger;
        updates.auditLogs = expiredPass.auditLogs;
        updates.alerts = expiredPass.alerts;
        updates.notifications = expiredPass.notifications;
      }
    }

    set(updates);

    const myRole = get().activeRole;
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    // A3: Khi tồn của một món giảm xuống <= 5 do đơn của người khác, nhân viên (Phục vụ, Thu ngân) nhận thông báo toast
    if (
      type === 'ORDER_CREATED' &&
      meta?.lowStockWarnings &&
      meta.lowStockWarnings.length > 0 &&
      (myRole === 'Phục vụ' || myRole === 'Thu ngân')
    ) {
      const warningNotifs: AppNotification[] = meta.lowStockWarnings.map((msg, idx) => ({
        id: `notif-lowstock-${Date.now()}-${idx}`,
        type: 'alert',
        title: 'Cảnh báo sắp hết món',
        message: msg,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
        orderId: meta.orderId,
      }));
      set({ notifications: pruneExpiredNotifications([...warningNotifs, ...get().notifications]) });
      playBeep(523.25, 'sine', 0.18);
    }

    if (type === 'ORDER_CREATED' && myRole === 'Pha chế') {
      playBeep(659.25, 'triangle', 0.25);
    } else if (type === 'BREWING_COMPLETED' && (myRole === 'Phục vụ' || myRole === 'Thu ngân')) {
      playBeep(523.25, 'sine', 0.15);
      setTimeout(() => playBeep(659.25, 'triangle', 0.25), 120);
    } else if (
      type === 'TABLE_UPDATED' &&
      (myRole === 'Thu ngân' || myRole === 'Phục vụ' || myRole === 'Pha chế')
    ) {
      playBeep(587.33, 'sine', 0.16);
      setTimeout(() => playBeep(783.99, 'triangle', 0.18), 110);
    } else if (type === 'ORDER_CANCELED' && myRole === 'Pha chế') {
      playBeep(330, 'sawtooth', 0.25);
    }
  };

  if (broadcastChannel) {
    broadcastChannel.onmessage = (event: MessageEvent<BroadcastSyncMessage>) => {
      const { type, senderTabId, payload, meta } = event.data || {};
      if (!type || senderTabId === TAB_ID) return;
      handleExternalSyncPayload(type, payload, meta);
    };
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          const cur = get();
          const expiredPass = applyAutoExpireLotsToSnapshot({
            ingredients: parsed.ingredients || cur.ingredients,
            lots: parsed.lots || cur.lots,
            giuRecords: parsed.giuRecords || cur.giuRecords,
            stockVouchers: parsed.stockVouchers || cur.stockVouchers,
            stockLedger: parsed.stockLedger || cur.stockLedger,
            auditLogs: parsed.auditLogs || cur.auditLogs,
            alerts: parsed.alerts || cur.alerts,
            notifications: parsed.notifications
              ? pruneExpiredNotifications(parsed.notifications)
              : cur.notifications,
            branchId: parsed.activeBranchId || cur.activeBranchId || 'CN-CG',
            expiryWarningDays:
              parsed.systemConfig?.expiryWarningDays ?? cur.systemConfig?.expiryWarningDays,
          });
          set({
            orders: parsed.orders || cur.orders,
            giuRecords: parsed.giuRecords || cur.giuRecords,
            lots: expiredPass.lots,
            ingredients: expiredPass.ingredients,
            stockVouchers: expiredPass.stockVouchers,
            stockLedger: expiredPass.stockLedger,
            shifts: parsed.shifts || cur.shifts,
            currentShift: parsed.currentShift || cur.currentShift,
            tables: parsed.tables || cur.tables,
            staffList: parsed.staffList || cur.staffList,
            branches: parsed.branches || cur.branches,
            roles: parsed.roles || cur.roles,
            members: Array.isArray(parsed.members) ? parsed.members.map((m: Member) => normalizeMember(m)) : cur.members,
            recipes: parsed.recipes || cur.recipes,
            products: parsed.products || cur.products,
            approvals: parsed.approvals || cur.approvals,
            auditLogs: expiredPass.auditLogs,
            alerts: expiredPass.alerts,
            notifications: expiredPass.notifications,
            promotions: parsed.promotions || cur.promotions,
            shiftSchedules: parsed.shiftSchedules || cur.shiftSchedules,
          });
        } catch (_) {}
      }
    });
  }

  return {
    theme: 'light',

    currentUser: initialUser,
    activeRole: initialRole,
    sessionExpiresAt: loadedState.sessionExpiresAt || null,
    activeBranchId: loadedState.activeBranchId || 'CN-CG',
    setActiveBranchId: (branchId) => syncState({ activeBranchId: branchId }),

    // Authentication: Real Web Crypto SHA-256 + Salt verification (with alias & whitespace resilience)
    login: async (username, password) => {
      syncLatestStockFromStorage();
      const state = get();
      const rawKey = username.trim().toLowerCase();
      const aliasMap: Record<string, string> = {
        admin: 'quantri',
        manager: 'cuahangtruong',
        manager1: 'cuahangtruong',
        cashier: 'thungan',
        cashier1: 'thungan',
        waiter: 'phucvu',
        waiter1: 'phucvu',
        barista: 'phache',
        barista1: 'phache',
        warehouse: 'nhanvienkho',
        warehouse1: 'nhanvienkho',
      };
      const userKey = aliasMap[rawKey] || rawKey;
      const user = state.staffList.find((s) => s.username.toLowerCase() === userKey);

      if (!user) {
        return { success: false, error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' };
      }

      // UC-02: Kiểm tra trạng thái khóa tài khoản TRƯỚC khi kiểm tra mật khẩu (tuyệt đối không cho vượt qua khóa)
      if (user.isLocked) {
        return {
          success: false,
          error:
            'Tài khoản đã bị khóa do nhập sai mật khẩu nhiều lần hoặc bị quản trị viên khóa. Vui lòng liên hệ Cửa hàng trưởng hoặc Quản trị viên để mở khóa.',
        };
      }

      // UC-02: Chỉ xác thực bằng mã băm SHA-256 + salt (không có mật khẩu mặc định / backdoor)
      const computedHash = await hashPassword(password, user.salt);
      const isPasswordMatch = computedHash === user.passwordHash;

      if (!isPasswordMatch) {
        const newFailed = (user.failedAttempts || 0) + 1;
        const isNowLocked = newFailed >= 5;
        const updatedStaff = state.staffList.map((s) =>
          s.id === user.id ? { ...s, failedAttempts: newFailed, isLocked: isNowLocked } : s
        );

        if (isNowLocked) {
          const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
          const lockAudit: NhatKyHoatDong = {
            id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            timestamp: nowStr,
            performerId: user.id,
            performerName: user.name,
            role: user.role,
            branchId: user.branchId === 'ALL' ? state.activeBranchId : user.branchId,
            action: 'Khóa tài khoản tự động',
            targetType: 'NhanVien',
            targetId: user.id,
            details: `Tài khoản ${user.username} (${user.name}) bị khóa tự động sau 5 lần nhập sai mật khẩu liên tiếp`,
          };
          syncState({
            staffList: updatedStaff,
            auditLogs: [lockAudit, ...state.auditLogs],
          });
          return {
            success: false,
            error:
              'Tài khoản đã bị khóa do nhập sai mật khẩu 5 lần liên tiếp. Vui lòng liên hệ Cửa hàng trưởng hoặc Quản trị viên để mở khóa!',
          };
        }

        syncState({ staffList: updatedStaff });

        return {
          success: false,
          error: `Mật khẩu không chính xác (lần ${newFailed}/5). Nhập sai 5 lần tài khoản sẽ bị khóa!`,
        };
      }

      const updatedStaff = state.staffList.map((s) =>
        s.id === user.id ? { ...s, failedAttempts: 0 } : s
      );

      const sessionExpiresAt = Date.now() + 8 * 3600 * 1000;
      const targetBranch = user.branchId === 'ALL' ? state.activeBranchId : user.branchId;

      syncState({
        currentUser: { ...user, failedAttempts: 0 },
        activeRole: user.role,
        activeBranchId: targetBranch,
        sessionExpiresAt,
        staffList: updatedStaff,
      });

      addAuditLog('Đăng nhập hệ thống', 'NhanVien', user.id, `Đăng nhập thành công với vai trò ${user.role}`);

      if (user.mustChangePassword) {
        return { success: true, requiresPasswordChange: true };
      }

      return { success: true };
    },

    logout: () => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser) {
        addAuditLog('Đăng xuất hệ thống', 'NhanVien', state.currentUser.id, `Đăng xuất tài khoản ${state.currentUser.username}`);
      }
      syncState({ currentUser: null, activeRole: null, sessionExpiresAt: null });
    },

    changePassword: async (oldPw, newPw) => {
      const state = get();
      const user = state.currentUser;
      if (!user) return { success: false, error: 'Chưa đăng nhập.' };

      const oldHash = await hashPassword(oldPw, user.salt);
      if (oldHash !== user.passwordHash) {
        return { success: false, error: 'Mật khẩu cũ không chính xác.' };
      }

      if (newPw.length < 6) {
        return { success: false, error: 'Mật khẩu mới phải có tối thiểu 6 ký tự.' };
      }

      if (oldPw === newPw) {
        return { success: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
      }

      const newSalt = generateSalt(16);
      const newHash = await hashPassword(newPw, newSalt);

      const updatedStaff = state.staffList.map((s) =>
        s.id === user.id
          ? { ...s, passwordHash: newHash, salt: newSalt, mustChangePassword: false, failedAttempts: 0 }
          : s
      );

      syncState({
        staffList: updatedStaff,
        currentUser: { ...user, passwordHash: newHash, salt: newSalt, mustChangePassword: false },
      });

      addAuditLog('Đổi mật khẩu', 'NhanVien', user.id, `Đổi mật khẩu thành công cho tài khoản ${user.username}`);
      return { success: true };
    },

    // Relational Collections
    branches: loadedState.branches || INITIAL_BRANCHES,
    categories: (() => {
      const saved: DanhMuc[] = loadedState.categories || INITIAL_CATEGORIES;
      const missing = INITIAL_CATEGORIES.filter((c) => !saved.some((s) => s.id === c.id));
      return [...saved, ...missing];
    })(),
    roles: (() => {
      const saved: VaiTro[] = loadedState.roles || INITIAL_ROLES;
      const missing = INITIAL_ROLES.filter((ir) => !saved.some((r) => r.id === ir.id));
      return [...saved, ...missing];
    })(),
    suppliers: (() => {
      const saved: NhaCungCap[] = loadedState.suppliers || INITIAL_SUPPLIERS;
      const missing = INITIAL_SUPPLIERS.filter((sup) => !saved.some((s) => s.id === sup.id));
      return [...saved, ...missing];
    })(),
    staffList: loadedState.staffList || INITIAL_STAFF,
    tables: loadedState.tables || INITIAL_TABLES,
    ...(() => {
      const savedIngs: Ingredient[] = loadedState.ingredients || INITIAL_INGREDIENTS;
      const missingIngs = INITIAL_INGREDIENTS.filter((initIng) => !savedIngs.some((s) => s.id === initIng.id));
      const mergedIngs = [...savedIngs, ...missingIngs];

      const savedLots: IngredientLot[] = loadedState.lots || INITIAL_LOTS;
      const missingLots = INITIAL_LOTS.filter((initLot) => !savedLots.some((s) => s.id === initLot.id));
      const hydratedLots = [...savedLots, ...missingLots];

      // Luôn chuẩn hóa Ingredient.currentStock = Σ(lots.remaining > 0) ngay khi khởi tạo
      const hydratedIngredients = reconcileIngredientsWithLots(mergedIngs, hydratedLots);

      const savedProducts: Product[] = (loadedState.products || INITIAL_PRODUCTS).map((p: Product) => {
        const canonical = INITIAL_PRODUCTS.find((ip) => ip.id === p.id);
        if (canonical && (!p.imageUrl || p.imageUrl.includes('loremflickr.com'))) {
          return { ...p, imageUrl: canonical.imageUrl };
        }
        return p;
      });
      const missingProducts = INITIAL_PRODUCTS.filter((initProd) => !savedProducts.some((s) => s.id === initProd.id));
      const hydratedProducts = [...savedProducts, ...missingProducts];

      const savedRecipes: Recipe[] = loadedState.recipes || INITIAL_RECIPES;
      const missingRecipes = INITIAL_RECIPES.filter((initRec) => !savedRecipes.some((s) => s.productId === initRec.productId));
      const hydratedRecipes = [...savedRecipes, ...missingRecipes];

      const hydratedGiuRecords: GiuNguyenLieuRecord[] = loadedState.giuRecords || [];
      const hydratedApprovals: ApprovalRequest[] = loadedState.approvals || INITIAL_APPROVALS;

      // Đồng bộ phiếu nhập kho khởi tạo nếu chưa có trong bộ nhớ
      let hydratedVouchers: StockVoucher[] = Array.isArray(loadedState.stockVouchers)
        ? loadedState.stockVouchers
        : [...INITIAL_STOCK_VOUCHERS];
      const pendingSeedReq = hydratedApprovals.find((a) => a.id === 'REQ-002' && a.status === 'Chờ duyệt');
      if (pendingSeedReq && !hydratedVouchers.some((v) => v.id === 'NK015')) {
        const existingVoucherIds = new Set(hydratedVouchers.map((v) => v.id));
        hydratedVouchers = [
          ...hydratedVouchers,
          ...INITIAL_STOCK_VOUCHERS.filter((v) => !existingVoucherIds.has(v.id)),
        ];
      }

      const initialOpenShift = createInitialOpenShift();
      const hydratedCurrentShift: Shift = loadedState.currentShift || initialOpenShift;
      const hydratedShifts: Shift[] =
        Array.isArray(loadedState.shifts) && loadedState.shifts.length > 0
          ? loadedState.shifts
          : [hydratedCurrentShift];
      const hydratedOrders: Order[] = Array.isArray(loadedState.orders)
        ? loadedState.orders
        : createInitialDemoOrders(hydratedCurrentShift.openedDate || initialOpenShift.openedDate);
      const hydratedLedger: SoKhoEntry[] = Array.isArray(loadedState.stockLedger)
        ? loadedState.stockLedger
        : [...INITIAL_STOCK_LEDGER];

      const hydratedBranchId = loadedState.activeBranchId || 'CN-CG';
      const hydratedSystemConfig: SystemConfig = {
        ...DEFAULT_SYSTEM_CONFIG,
        ...(loadedState.systemConfig || {}),
      };
      const hydratedAuditLogs: NhatKyHoatDong[] = loadedState.auditLogs || INITIAL_AUDIT_LOGS;
      const hydratedAlertsInitial = reconcileStockAlerts(
        hydratedIngredients,
        hydratedLots,
        hydratedGiuRecords,
        loadedState.alerts || [],
        hydratedBranchId,
        undefined,
        hydratedSystemConfig.expiryWarningDays
      );
      const hydratedNotificationsInitial = mergeExpiryNotifications(
        hydratedAlertsInitial,
        loadedState.notifications || []
      );

      // Tự động kiểm tra & trừ các lô đã hết hạn ngay khi khởi tạo store (chống bán hàng hết hạn)
      const initialExpiredPass = applyAutoExpireLotsToSnapshot({
        ingredients: hydratedIngredients,
        lots: hydratedLots,
        giuRecords: hydratedGiuRecords,
        stockVouchers: hydratedVouchers,
        stockLedger: hydratedLedger,
        auditLogs: hydratedAuditLogs,
        alerts: hydratedAlertsInitial,
        notifications: hydratedNotificationsInitial,
        branchId: hydratedBranchId,
        expiryWarningDays: hydratedSystemConfig.expiryWarningDays,
      });

      if (initialExpiredPass.changed && typeof window !== 'undefined') {
        setTimeout(() => {
          try {
            syncState({});
          } catch (_) {}
        }, 0);
      }

      return {
        ingredients: initialExpiredPass.ingredients,
        lots: initialExpiredPass.lots,
        products: hydratedProducts,
        recipes: hydratedRecipes,
        orders: hydratedOrders,
        giuRecords: hydratedGiuRecords,
        stockVouchers: initialExpiredPass.stockVouchers,
        stockLedger: initialExpiredPass.stockLedger,
        shifts: hydratedShifts,
        currentShift: hydratedCurrentShift,
        members: (loadedState.members || INITIAL_MEMBERS).map((m: Member) => normalizeMember(m)),
        promotions: loadedState.promotions || INITIAL_PROMOTIONS,
        approvals: hydratedApprovals,
        auditLogs: initialExpiredPass.auditLogs,
        alerts: initialExpiredPass.alerts,
        notifications: initialExpiredPass.notifications,
        pendingNav: null,
        shiftSchedules: loadedState.shiftSchedules || INITIAL_SHIFT_SCHEDULES,
        systemConfig: hydratedSystemConfig,
      };
    })(),

    updateSystemConfig: (partial) => {
      const state = get();
      const nextConfig: SystemConfig = { ...state.systemConfig, ...partial };
      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId,
        undefined,
        nextConfig.expiryWarningDays
      );
      const updatedNotifications = mergeExpiryNotifications(updatedAlerts, state.notifications);
      syncState(
        { systemConfig: nextConfig, alerts: updatedAlerts, notifications: updatedNotifications },
        'STATE_SYNC',
        { actionDescription: 'Cập nhật cấu hình cảnh báo hệ thống' }
      );
    },

    syncFromStorage: () => {
      syncLatestStockFromStorage();
      autoExpireLots();
    },

    getActualStock,
    getReservedStock,
    getAvailableStock,
    getExpiredPendingStock,
    getProductMaxQty,
    getToppingMaxQty,
    validateCartBeforeSubmit,
    checkProductAvailability,
    checkOrderLinesAvailability,
    calculateRecipeCost,
    autoExpireLots,
    getVisibleStaffForCurrentUser,
    hasPermission,

    // Step 1: Create Order & Hold Ingredients Immediately (A3, A4)
    createOrder: ({
      tableNumber,
      tableCode,
      branchId,
      type,
      lines,
      paymentMethod,
      isPaidOnline = false,
      cashGiven,
      promoCode,
      memberPhone,
      pointsToUse = 0,
      customerNote,
      createdBy = 'Nhân viên',
    }) => {
      // Đồng bộ lại tồn kho mới nhất & tự động xuất hủy lô hết hạn trước khi kiểm tra (A3)
      syncLatestStockFromStorage();
      autoExpireLots();
      const state = get();
      const targetBranch = branchId || state.activeBranchId;

      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }

      if (state.currentUser) {
        if (!hasAnyPermission(['order.create', 'order.pos'])) {
          return {
            success: false,
            error: 'Tài khoản của bạn không có quyền tạo đơn hàng (order.create / order.pos).',
          };
        }
        if (isPaidOnline && !hasPermission('payment.settle')) {
          return {
            success: false,
            error: 'Tài khoản của bạn không có quyền thu tiền / thanh toán ngay (payment.settle).',
          };
        }
        if (promoCode && promoCode.trim() && !hasAnyPermission(['promo.apply', 'promo.manage'])) {
          return {
            success: false,
            error: 'Tài khoản của bạn không có quyền áp dụng mã khuyến mãi (promo.apply).',
          };
        }
      }

      // Kiểm tra tồn kho chi tiết từng món + topping trên 100% lô còn hạn (A3)
      const validation = validateCartBeforeSubmit(lines);
      if (!validation.valid) {
        const msgList = validation.conflicts.map(
          (c) =>
            c.availableMaxQty <= 0
              ? `${c.productName} (Size ${c.size}): Đã hết nguyên liệu còn hạn (${c.limitingIngredientName})`
              : `${c.productName} (Size ${c.size}): Hiện chỉ còn tối đa ${c.availableMaxQty} (${c.limitingIngredientName})`
        );
        return {
          success: false,
          error: msgList.join(' | '),
          conflicts: validation.conflicts,
        };
      }

      // Ghi nhận maxQty của từng món TRƯỚC khi đơn này giữ nguyên liệu (để phát hiện món vừa tụt xuống <= 5)
      const prevMaxQtyByProduct: Record<string, number> = {};
      for (const prod of state.products) {
        prevMaxQtyByProduct[prod.id] = getProductMaxQty(prod.id, 'M', []).maxQty;
      }

      const orderId = `DH${Math.floor(1000 + Math.random() * 9000)}`;
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      const subtotal = lines.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0);

      let discount = 0;
      let appliedPromoId: string | null = null;
      if (promoCode) {
        const promo = state.promotions.find((p) => p.code.toUpperCase() === promoCode.trim().toUpperCase());
        const refDate = state.currentShift.openedDate || getLocalTodayDateStr();
        if (promo && isPromotionValidForBranch(promo, targetBranch, refDate).valid && subtotal >= promo.minOrderValue) {
          discount = promo.type === 'pct' ? Math.round((subtotal * promo.value) / 100) : Math.min(promo.value, subtotal);
          appliedPromoId = promo.id;
        }
      }

      const member = findMemberByPhone(state.members, memberPhone);
      const pricing = calculateOrderLoyaltyPricing({
        subtotal,
        promoDiscount: discount,
        member,
        requestedPointsToUse: pointsToUse,
      });

      const actualPointsUsed = pricing.pointsUsed;
      const tierDiscount = pricing.tierDiscount;
      const tierDiscountPct = pricing.tierDiscountPct;
      const total = pricing.total;
      const pointsEarned = pricing.pointsEarned;

      // Cập nhật điểm hội viên ngay trong giao dịch tạo đơn:
      // - Luôn trừ điểm quy đổi ngay khi đặt đơn để tránh dùng trùng cùng số điểm trên nhiều đơn chưa thanh toán
      // - Nếu thanh toán ngay (isPaidOnline): cộng điểm tích lũy và xét lên hạng thẻ (100 Bạc, 300 Vàng, 500 Kim cương) ngay lập tức
      let updatedMembers = state.members;
      const pointsUsedDeducted = Boolean(member && actualPointsUsed > 0);
      const pointsEarnedCredited = Boolean(member && isPaidOnline && pointsEarned > 0);
      let memberTierAfterOrder = member?.tier;

      if (member && (pointsUsedDeducted || pointsEarnedCredited)) {
        updatedMembers = state.members.map((m) => {
          if (m.id !== member.id) return m;
          const afterDeduct = Math.max(0, m.points - (pointsUsedDeducted ? actualPointsUsed : 0));
          const nextPoints = afterDeduct + (pointsEarnedCredited ? pointsEarned : 0);
          const nextTotalAccumulated =
            Math.max(m.totalAccumulatedPoints, m.points) + (pointsEarnedCredited ? pointsEarned : 0);
          const nextTier = getMemberTier(nextTotalAccumulated);
          memberTierAfterOrder = nextTier;
          return {
            ...m,
            points: nextPoints,
            totalAccumulatedPoints: nextTotalAccumulated,
            tier: nextTier,
          };
        });
      }

      // Tổng hợp lượng giữ theo nguyên liệu cho đơn này (bao gồm cả nguyên liệu Topping nếu có)
      const holdSummaryByIng: Record<string, number> = {};
      const newGiuRecords: GiuNguyenLieuRecord[] = [];
      for (const line of lines) {
        const recipe = state.recipes.find((r) => r.productId === line.productId);
        if (recipe) {
          const items = (recipe.recipesBySize as any)[line.size] || recipe.recipesBySize.M || [];
          for (const item of items) {
            const holdQty = item.quantity * line.quantity;
            holdSummaryByIng[item.ingredientId] = (holdSummaryByIng[item.ingredientId] || 0) + holdQty;
            newGiuRecords.push({
              id: `GIU-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              orderId,
              ingredientId: item.ingredientId,
              quantity: holdQty,
              status: 'Đang giữ',
              createdAt: nowStr,
            });
          }
        }
        // Giữ thêm nguyên liệu cho Topping (nếu topping có liên kết kho)
        for (const topName of line.toppings || []) {
          const topOpt = getToppingOption(topName);
          if (topOpt?.ingredientId && topOpt.ingredientQty) {
            const topHoldQty = topOpt.ingredientQty * line.quantity;
            holdSummaryByIng[topOpt.ingredientId] =
              (holdSummaryByIng[topOpt.ingredientId] || 0) + topHoldQty;
            newGiuRecords.push({
              id: `GIU-TOP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              orderId,
              ingredientId: topOpt.ingredientId,
              quantity: topHoldQty,
              status: 'Đang giữ',
              createdAt: nowStr,
            });
          }
        }
      }

      // A4: Ghi sổ kho (SoKhoEntry) cho từng nguyên liệu bị giữ
      const newLedgerEntries: SoKhoEntry[] = [];
      for (const [ingId, holdQty] of Object.entries(holdSummaryByIng)) {
        const ing = state.ingredients.find((i) => i.id === ingId);
        const actualBefore = getActualStock(ingId);
        const reservedBefore = getReservedStock(ingId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);
        const reservedAfter = reservedBefore + holdQty;
        const availableAfter = Math.max(0, actualBefore - reservedAfter);

        newLedgerEntries.push({
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Giữ nguyên liệu',
          orderId,
          ingredientId: ingId,
          ingredientName: ing ? ing.name : ingId,
          unit: ing ? ing.unit : '',
          deltaActual: 0,
          deltaReserved: holdQty,
          deltaAvailable: -holdQty,
          actualBefore,
          actualAfter: actualBefore,
          reservedBefore,
          reservedAfter,
          availableBefore,
          availableAfter,
          performer: state.currentUser?.name || createdBy,
          note: `Tạm giữ nguyên liệu ngay khi đặt đơn ${orderId}`,
        });
      }

      const initialHistory: Order['history'] = [
        {
          id: `hist-${Date.now()}-1`,
          timestamp: nowStr,
          toStatus: 'Mới',
          performer: createdBy,
          reason: 'Tạo đơn hàng thành công, hệ thống đã giữ nguyên liệu theo công thức',
        },
      ];

      if (isPaidOnline) {
        const loyaltyNote =
          member && (tierDiscount > 0 || actualPointsUsed > 0 || pointsEarned > 0)
            ? ` | Hội viên ${member.name} (${member.tier}${tierDiscountPct > 0 ? ` -${tierDiscountPct}%` : ''})${
                actualPointsUsed > 0 ? `, đổi ${actualPointsUsed} điểm (-${(actualPointsUsed * POINT_VALUE_VND).toLocaleString('vi-VN')}đ)` : ''
              }${pointsEarned > 0 ? `, tích lũy +${pointsEarned} điểm` : ''}${
                memberTierAfterOrder && memberTierAfterOrder !== member.tier
                  ? ` → Thăng hạng ${memberTierAfterOrder}!`
                  : ''
              }`
            : '';
        initialHistory.push({
          id: `hist-${Date.now()}-2`,
          timestamp: nowStr,
          toStatus: 'Đã thanh toán',
          performer: state.currentUser?.name || createdBy,
          reason: `Đã thanh toán ngay thành công qua ${paymentMethod}${loyaltyNote}`,
        });
      }

      const newOrder: Order = {
        id: orderId,
        branchId: targetBranch,
        shiftId: state.currentShift.id,
        shiftDate: state.currentShift.openedDate || getLocalTodayDateStr(),
        tableNumber: type === 'Tại bàn' ? tableNumber : null,
        tableCode: tableCode || null,
        type,
        lines: lines.map((l) => ({ ...l, status: 'Chờ pha' })),
        subtotal,
        discount,
        pointsUsed: actualPointsUsed,
        total,
        status: 'Mới',
        paymentStatus: isPaidOnline ? 'Đã thanh toán' : 'Chưa thanh toán',
        paymentMethod,
        paidAt: isPaidOnline ? nowStr : undefined,
        createdAt: nowStr,
        createdAtMs: Date.now(),
        createdBy,
        memberPhone: member?.phone || (memberPhone ? normalizePhone(memberPhone) : undefined),
        memberName: member?.name,
        memberTier: member?.tier,
        memberTierDiscountPct: tierDiscountPct,
        memberTierDiscount: tierDiscount,
        pointsEarned,
        pointsUsedDeducted,
        pointsEarnedCredited,
        pointsReversed: false,
        promoCode,
        customerNote: customerNote?.trim() || undefined,
        cashGiven: isPaidOnline ? (cashGiven !== undefined ? cashGiven : total) : undefined,
        cashChange:
          isPaidOnline && paymentMethod.includes('Tiền mặt') && cashGiven !== undefined
            ? Math.max(0, cashGiven - total)
            : isPaidOnline
            ? 0
            : undefined,
        history: initialHistory,
      };

      playBeep(659.25, 'triangle', 0.2);

      let updatedTables = state.tables;
      if (type === 'Tại bàn' && tableNumber) {
        updatedTables = state.tables.map((t) =>
          t.id === tableNumber && t.branchId === targetBranch
            ? { ...t, status: 'Có khách' as const, currentOrderId: orderId }
            : t
        );
      }

      // Cập nhật state trước để tính maxQty mới sau khi giữ
      const nextGiuRecords = [...state.giuRecords, ...newGiuRecords];
      set({
        orders: [newOrder, ...state.orders],
        giuRecords: nextGiuRecords,
        stockLedger: [...newLedgerEntries, ...state.stockLedger],
        tables: updatedTables,
      });

      // A3: Kiểm tra xem có món nào vừa giảm xuống <= 5 sau đơn này không
      const lowStockWarnings: string[] = [];
      for (const prod of state.products) {
        const newMax = getProductMaxQty(prod.id, 'M', []).maxQty;
        const oldMax = prevMaxQtyByProduct[prod.id] ?? 999;
        const unitLabel = prod.category === 'Bánh' ? 'cái' : 'ly';
        if (newMax < oldMax && newMax <= 5) {
          if (newMax === 0) {
            lowStockWarnings.push(`${prod.name} vừa hết nguyên liệu (còn 0 ${unitLabel})`);
          } else {
            lowStockWarnings.push(`${prod.name} chỉ còn tối đa ${newMax} ${unitLabel}`);
          }
        }
      }

      const localNotifs: AppNotification[] = lowStockWarnings.map((msg, idx) => ({
        id: `notif-low-${Date.now()}-${idx}`,
        type: 'alert',
        title: 'Cảnh báo tồn kho món thấp',
        message: msg,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
        branchId: targetBranch,
        orderId,
      }));

      // Khách thanh toán xong -> Thông báo có đơn mới cho nhân viên (Thu ngân, Phục vụ, Pha chế), không gửi cho Quản trị viên & Cửa hàng trưởng
      if (isPaidOnline) {
        localNotifs.unshift({
          id: `notif-new-paid-${orderId}-${Date.now()}`,
          type: 'order',
          title: `Đơn mới đã thanh toán – ${type === 'Tại bàn' ? `Bàn ${tableNumber}` : 'Mang đi'}`,
          message: `Đơn #${orderId} (${total.toLocaleString('vi-VN')} đ · ${paymentMethod}) đã thanh toán thành công. Vui lòng tiếp nhận pha chế & phục vụ!`,
          timestamp: nowStr,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
          branchId: targetBranch,
          orderId,
        });
      }

      const updatedPromotions = appliedPromoId
        ? state.promotions.map((p) => (p.id === appliedPromoId ? { ...p, usedCount: p.usedCount + 1 } : p))
        : state.promotions;

      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        nextGiuRecords,
        state.alerts,
        targetBranch
      );

      syncState(
        {
          orders: [newOrder, ...state.orders],
          giuRecords: nextGiuRecords,
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          tables: updatedTables,
          promotions: updatedPromotions,
          members: updatedMembers,
          alerts: updatedAlerts,
          notifications: pruneExpiredNotifications([...localNotifs, ...state.notifications]),
        },
        'ORDER_CREATED',
        {
          orderId,
          tableNumber,
          actionDescription: `Đơn ${orderId} được tạo thành công`,
          lowStockWarnings,
        }
      );

      addAuditLog(
        'Tạo đơn hàng',
        'DonHang',
        orderId,
        `Tạo đơn ${orderId} (${type === 'Tại bàn' ? `Bàn ${tableNumber}` : 'Mang đi'}) – Tổng: ${total.toLocaleString('vi-VN')} VND`
      );

      return { success: true, orderId };
    },

    // UC-04 S-1: Gọi thêm món vào đơn hàng đang mở của bàn (kiểm tra tồn 2 bước, giữ nguyên liệu & đẩy bổ sung xuống KDS)
    appendItemsToOrder: (orderId, newLines, options) => {
      syncLatestStockFromStorage();
      autoExpireLots();
      const state = get();
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      if (state.currentUser && !hasAnyPermission(['order.create', 'order.pos'])) {
        return {
          success: false,
          error: 'Tài khoản của bạn không có quyền gọi thêm món (order.create / order.pos).',
        };
      }
      if (!newLines || newLines.length === 0) {
        return { success: false, error: 'Vui lòng chọn ít nhất một món để gọi thêm.' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) {
        return { success: false, error: 'Không tìm thấy đơn hàng để gọi thêm món.' };
      }
      if (order.status === 'Đã hủy') {
        return { success: false, error: 'Đơn hàng đã bị hủy, không thể gọi thêm món.' };
      }
      if (order.paymentStatus === 'Đã thanh toán') {
        return {
          success: false,
          error: 'Đơn hàng đã thanh toán hoàn tất. Vui lòng tạo đơn mới cho lượt gọi thêm này!',
        };
      }

      // Kiểm tra tồn kho khả dụng 2 bước (100% lô còn hạn) trước khi giữ
      const validation = validateCartBeforeSubmit(newLines);
      if (!validation.valid) {
        const msgList = validation.conflicts.map(
          (c) =>
            c.availableMaxQty <= 0
              ? `${c.productName} (Size ${c.size}): Đã hết nguyên liệu còn hạn (${c.limitingIngredientName})`
              : `${c.productName} (Size ${c.size}): Hiện chỉ còn tối đa ${c.availableMaxQty} (${c.limitingIngredientName})`
        );
        return {
          success: false,
          error: msgList.join(' | '),
          conflicts: validation.conflicts,
        };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const performer = options?.performedBy || state.currentUser?.name || 'Phục vụ';

      // Tạo GiuNguyenLieu cho các món gọi thêm (gồm cả topping)
      const holdSummaryByIng: Record<string, number> = {};
      const newGiuRecords: GiuNguyenLieuRecord[] = [];
      for (const line of newLines) {
        const recipe = state.recipes.find((r) => r.productId === line.productId);
        if (recipe) {
          const items = (recipe.recipesBySize as any)[line.size] || recipe.recipesBySize.M || [];
          for (const item of items) {
            const holdQty = item.quantity * line.quantity;
            holdSummaryByIng[item.ingredientId] = (holdSummaryByIng[item.ingredientId] || 0) + holdQty;
            newGiuRecords.push({
              id: `GIU-ADD-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              orderId,
              ingredientId: item.ingredientId,
              quantity: holdQty,
              status: 'Đang giữ',
              createdAt: nowStr,
            });
          }
        }
        for (const topName of line.toppings || []) {
          const topOpt = getToppingOption(topName);
          if (topOpt?.ingredientId && topOpt.ingredientQty) {
            const topHoldQty = topOpt.ingredientQty * line.quantity;
            holdSummaryByIng[topOpt.ingredientId] =
              (holdSummaryByIng[topOpt.ingredientId] || 0) + topHoldQty;
            newGiuRecords.push({
              id: `GIU-TOP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              orderId,
              ingredientId: topOpt.ingredientId,
              quantity: topHoldQty,
              status: 'Đang giữ',
              createdAt: nowStr,
            });
          }
        }
      }

      // Ghi sổ kho biến động giữ nguyên liệu
      const newLedgerEntries: SoKhoEntry[] = [];
      for (const [ingId, holdQty] of Object.entries(holdSummaryByIng)) {
        const ing = state.ingredients.find((i) => i.id === ingId);
        const actualBefore = getActualStock(ingId);
        const reservedBefore = getReservedStock(ingId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);
        const reservedAfter = reservedBefore + holdQty;
        const availableAfter = Math.max(0, actualBefore - reservedAfter);

        newLedgerEntries.push({
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Giữ nguyên liệu',
          orderId,
          ingredientId: ingId,
          ingredientName: ing ? ing.name : ingId,
          unit: ing ? ing.unit : '',
          deltaActual: 0,
          deltaReserved: holdQty,
          deltaAvailable: -holdQty,
          actualBefore,
          actualAfter: actualBefore,
          reservedBefore,
          reservedAfter,
          availableBefore,
          availableAfter,
          performer,
          note: `Giữ nguyên liệu cho món gọi thêm vào đơn ${orderId}`,
        });
      }

      const appendedLines: OrderLine[] = newLines.map((l) => ({
        ...l,
        id: l.id || `add-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        status: 'Chờ pha' as const,
      }));
      const mergedLines = [...order.lines, ...appendedLines];
      const newSubtotal = mergedLines.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0);

      // Tính lại giảm giá khuyến mãi & ưu đãi hạng hội viên
      let newDiscount = order.discount;
      if (order.promoCode) {
        const promo = state.promotions.find(
          (p) => p.code.toUpperCase() === order.promoCode!.trim().toUpperCase()
        );
        const refDate = order.shiftDate || state.currentShift.openedDate || getLocalTodayDateStr();
        if (promo && isPromotionValidForBranch(promo, order.branchId, refDate).valid && newSubtotal >= promo.minOrderValue) {
          newDiscount =
            promo.type === 'pct'
              ? Math.round((newSubtotal * promo.value) / 100)
              : Math.min(promo.value, newSubtotal);
        } else {
          newDiscount = 0;
        }
      }

      const member = findMemberByPhone(state.members, order.memberPhone);
      const pricing = calculateOrderLoyaltyPricing({
        subtotal: newSubtotal,
        promoDiscount: newDiscount,
        member,
        requestedPointsToUse: order.pointsUsed || 0,
      });

      const addedQtyTotal = appendedLines.reduce((s, l) => s + l.quantity, 0);
      const addedSummary = appendedLines.map((l) => `${l.quantity}x ${l.productName} (${l.size})`).join(', ');
      const nextStatus: OrderStatus =
        order.status === 'Sẵn sàng' || order.status === 'Hoàn tất' ? 'Mới' : order.status;

      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          lines: mergedLines,
          subtotal: newSubtotal,
          discount: newDiscount,
          memberTierDiscount: pricing.tierDiscount,
          memberTierDiscountPct: pricing.tierDiscountPct,
          total: pricing.total,
          pointsEarned: pricing.pointsEarned,
          status: nextStatus,
          customerNote: options?.note?.trim()
            ? [o.customerNote, options.note.trim()].filter(Boolean).join(' | ')
            : o.customerNote,
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              fromStatus: o.status,
              toStatus: nextStatus,
              performer,
              reason: `Gọi thêm ${addedQtyTotal} món vào đơn hiện có: ${addedSummary}`,
            },
          ],
        };
      });

      const nextGiuRecords = [...state.giuRecords, ...newGiuRecords];
      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        nextGiuRecords,
        state.alerts,
        order.branchId
      );

      const kdsNotif: AppNotification = {
        id: `notif-append-${orderId}-${Date.now()}`,
        type: 'order',
        title: `Gọi thêm món – Đơn #${orderId} (${order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'})`,
        message: `${performer} vừa gọi thêm ${addedQtyTotal} món (${addedSummary}) vào đơn #${orderId}. Tổng mới: ${pricing.total.toLocaleString('vi-VN')} đ.`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Pha chế', 'Thu ngân', 'Phục vụ'],
        branchId: order.branchId,
        orderId,
      };

      playBeep(659.25, 'triangle', 0.2);
      setTimeout(() => playBeep(880, 'sine', 0.16), 140);

      syncState(
        {
          orders: updatedOrders,
          giuRecords: nextGiuRecords,
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          alerts: updatedAlerts,
          notifications: pruneExpiredNotifications([kdsNotif, ...state.notifications]),
        },
        'ORDER_CREATED',
        {
          orderId,
          tableNumber: order.tableNumber,
          actionDescription: `Gọi thêm ${addedQtyTotal} món vào đơn ${orderId}`,
        }
      );

      addAuditLog(
        'Gọi thêm món',
        'DonHang',
        orderId,
        `Bổ sung ${addedQtyTotal} món (${addedSummary}) vào đơn ${orderId} – Tổng mới: ${pricing.total.toLocaleString('vi-VN')} VND`
      );

      return { success: true, orderId };
    },

    // Step 2: Start Brewing on KDS (Cho phép tiếp tục pha chế nốt đơn đã đẩy xuống dù Thu ngân đã chốt ca)
    startBrewingOrder: (orderId) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasPermission('kds.brew')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền pha chế / cập nhật KDS (kds.brew).' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || order.status !== 'Mới') return { success: false, error: 'Không tìm thấy đơn ở trạng thái Mới' };

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          status: 'Đang pha chế' as OrderStatus,
          lines: o.lines.map((l) => ({ ...l, status: 'Đang pha' as const })),
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              fromStatus: o.status,
              toStatus: 'Đang pha chế',
              performer: state.currentUser?.name || 'Pha chế (KDS)',
              reason: 'Barista bắt đầu pha chế đơn hàng',
            },
          ],
        };
      });

      playBeep(440, 'sine', 0.1);
      syncState(
        { orders: updatedOrders },
        'BREWING_STARTED',
        { orderId, actionDescription: `Barista bắt đầu pha chế đơn ${orderId}` }
      );

      addAuditLog('Bắt đầu pha chế', 'DonHang', orderId, `Pha chế bắt đầu thực hiện đơn ${orderId}`);
      return { success: true };
    },

    // Step 3: A4 - Khi Pha chế bấm "Xong": tồn thực tế giảm x và đang giữ giảm x trong CÙNG MỘT giao dịch
    // nên KHẢ DỤNG KHÔNG ĐỔI. Cấm thứ tự nhả giữ trước rồi trừ tồn sau!
    // Cho phép hoàn tất nốt đơn đã đẩy xuống KDS ngay cả khi Thu ngân đã chốt ca.
    completeBrewingOrder: (orderId) => {
      syncLatestStockFromStorage();
      autoExpireLots();
      const state = get();
      if (state.currentUser && !hasPermission('kds.brew')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền hoàn thành pha chế (kds.brew).' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng' };

      if (order.status === 'Sẵn sàng' || order.status === 'Hoàn tất') {
        return { success: false, error: 'Đơn hàng này đã được trừ kho và hoàn thành pha chế trước đó.' };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = new Date().toISOString().split('T')[0];

      // Ưu tiên lấy đúng lượng nguyên liệu đã tạm giữ cho đơn hàng này (đảm bảo Δ Thực tế === Δ Đang giữ kể cả khi công thức thay đổi giữa chừng)
      const activeHoldsForOrder = state.giuRecords.filter(
        (r) => r.orderId === orderId && r.status === 'Đang giữ'
      );
      const neededSummary: Record<string, number> = {};
      if (activeHoldsForOrder.length > 0) {
        for (const rec of activeHoldsForOrder) {
          neededSummary[rec.ingredientId] = (neededSummary[rec.ingredientId] || 0) + rec.quantity;
        }
      } else {
        for (const line of order.lines) {
          const recipe = state.recipes.find((r) => r.productId === line.productId);
          if (recipe) {
            const items = (recipe.recipesBySize as any)[line.size] || recipe.recipesBySize.M || [];
            for (const item of items) {
              neededSummary[item.ingredientId] = (neededSummary[item.ingredientId] || 0) + item.quantity * line.quantity;
            }
          }
          for (const topName of line.toppings || []) {
            const topOpt = getToppingOption(topName);
            if (topOpt?.ingredientId && topOpt.ingredientQty) {
              neededSummary[topOpt.ingredientId] =
                (neededSummary[topOpt.ingredientId] || 0) + topOpt.ingredientQty * line.quantity;
            }
          }
        }
      }

      const updatedLots = state.lots.map((lot) => ({ ...lot }));
      const voucherLines: StockVoucher['lines'] = [];
      const newLedgerEntries: SoKhoEntry[] = [];
      const voucherId = generateUniqueCode('XK', state.stockVouchers.map((v) => v.id));

      for (const [ingId, quantityNeeded] of Object.entries(neededSummary)) {
        const ing = state.ingredients.find((i) => i.id === ingId);
        const actualBefore = getActualStock(ingId);
        const reservedBefore = getReservedStock(ingId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);

        let remainingToDeduct = quantityNeeded;
        const usedLotsForThisIng: { lotId: string; quantity: number }[] = [];

        // CẤM TUYỆT ĐỐI xuất/trừ vào lô đã hết hạn: bắt buộc lọc !isLotExpired trước khi sắp xếp FEFO
        const eligibleLots = updatedLots
          .filter(
            (l) =>
              l.ingredientId === ingId &&
              l.remaining > 0 &&
              !isLotExpired(l, state.ingredients)
          )
          .sort((a, b) => {
            if (a.expiryDate && b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
            if (a.expiryDate && !b.expiryDate) return -1;
            if (!a.expiryDate && b.expiryDate) return 1;
            return a.receivedDate.localeCompare(b.receivedDate);
          });

        for (const lot of eligibleLots) {
          if (remainingToDeduct <= 0) break;
          const take = Math.min(lot.remaining, remainingToDeduct);
          lot.remaining -= take;
          remainingToDeduct -= take;
          usedLotsForThisIng.push({ lotId: lot.id, quantity: take });
        }

        const deductedActual = quantityNeeded - remainingToDeduct;
        const actualAfter = Math.max(0, actualBefore - deductedActual);
        const reservedAfter = Math.max(0, reservedBefore - quantityNeeded);
        // Vì actual giảm x và reserved giảm x cùng lúc nên availableAfter === availableBefore
        const availableAfter = Math.max(0, actualAfter - reservedAfter);

        newLedgerEntries.push({
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Xuất pha chế (FEFO)',
          orderId: order.id,
          voucherId,
          ingredientId: ingId,
          ingredientName: ing ? ing.name : ingId,
          unit: ing ? ing.unit : '',
          deltaActual: -deductedActual,
          deltaReserved: -quantityNeeded,
          deltaAvailable: availableAfter - availableBefore,
          actualBefore,
          actualAfter,
          reservedBefore,
          reservedAfter,
          availableBefore,
          availableAfter,
          performer: state.currentUser?.name || 'Pha chế (KDS)',
          note: `Hoàn tất pha chế đơn ${order.id} (Tồn thực tế -${deductedActual}, Đang giữ -${quantityNeeded}, Khả dụng giữ nguyên ${availableAfter})`,
        });

        voucherLines.push({
          ingredientId: ingId,
          quantity: quantityNeeded,
          lotsUsed: usedLotsForThisIng,
          shortage: remainingToDeduct > 0 ? remainingToDeduct : 0,
        });
      }

      const updatedGiuRecords = state.giuRecords.map((r) => {
        if (r.orderId === orderId && r.status === 'Đang giữ') {
          return {
            ...r,
            status: 'Đã trừ' as const,
            settledAt: nowStr,
          };
        }
        return r;
      });

      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        updatedGiuRecords,
        state.alerts,
        order.branchId
      );

      const newVoucher: StockVoucher = {
        id: voucherId,
        branchId: order.branchId,
        type: 'Xuất theo công thức',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser?.name || 'Pha chế (KDS)',
        referenceOrder: order.id,
        reason: `Xuất kho tự động FEFO theo công thức cho đơn ${order.id} (${order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'})`,
        lines: voucherLines,
        status: 'Đã xuất',
      };

      const newNotification: AppNotification = {
        id: `notif-ready-${order.id}-${Date.now()}`,
        type: 'ready',
        title: `Món sẵn sàng – ${order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'}`,
        message: `Đơn ${order.id} đã pha chế xong. Phục vụ vui lòng trả món cho khách!`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Phục vụ', 'Thu ngân'],
        branchId: order.branchId,
        orderId: order.id,
      };

      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          status: 'Sẵn sàng' as OrderStatus,
          lines: o.lines.map((l) => ({ ...l, status: 'Xong' as const })),
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              fromStatus: o.status,
              toStatus: 'Sẵn sàng',
              performer: state.currentUser?.name || 'Pha chế (KDS)',
              reason: `Đã pha chế xong, tự động trừ kho FEFO theo phiếu xuất ${voucherId}`,
            },
          ],
        };
      });

      playBeep(523.25, 'sine', 0.15);
      setTimeout(() => playBeep(659.25, 'triangle', 0.25), 120);

      // CẬP NHẬT TRONG CÙNG MỘT GIAO DỊCH DUY NHẤT (A4)
      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          giuRecords: updatedGiuRecords,
          stockVouchers: [newVoucher, ...state.stockVouchers],
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          orders: updatedOrders,
          alerts: updatedAlerts,
          notifications: pruneExpiredNotifications([newNotification, ...state.notifications]),
        },
        'BREWING_COMPLETED',
        {
          orderId: order.id,
          tableNumber: order.tableNumber,
          actionDescription: `Đã pha chế xong đơn ${order.id} - Tự động trừ kho FEFO theo phiếu ${voucherId}`,
        }
      );

      addAuditLog('Hoàn tất pha chế & Trừ kho FEFO', 'DonHang', order.id, `Đơn ${order.id} hoàn tất pha chế. Tự động xuất kho theo phiếu ${voucherId}`);
      return { success: true };
    },

    // UC-05: Hoàn thành từng món lẻ trên thẻ KDS đang pha chế; khi tất cả món đã Xong thì tự động chốt đơn & trừ kho FEFO
    toggleOrderLineDone: (orderId, lineId) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasPermission('kds.brew')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền cập nhật tiến độ món KDS (kds.brew).' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng.' };
      if (order.status !== 'Đang pha chế') {
        return { success: false, error: 'Chỉ có thể đánh dấu xong từng món khi đơn đang ở trạng thái Đang pha chế.' };
      }

      const targetLine = order.lines.find((l) => l.id === lineId);
      if (!targetLine) return { success: false, error: 'Không tìm thấy dòng món trong đơn hàng.' };

      const nextLineStatus: 'Đang pha' | 'Xong' = targetLine.status === 'Xong' ? 'Đang pha' : 'Xong';
      const nextLines = order.lines.map((l) =>
        l.id === lineId ? { ...l, status: nextLineStatus } : l
      );
      const updatedOrders = state.orders.map((o) =>
        o.id === orderId ? { ...o, lines: nextLines } : o
      );

      syncState({ orders: updatedOrders }, 'STATE_SYNC', {
        orderId,
        actionDescription: `Pha chế cập nhật món "${targetLine.productName}" → ${nextLineStatus}`,
      });

      const allDone = nextLines.length > 0 && nextLines.every((l) => l.status === 'Xong');
      if (allDone) {
        const completeRes = get().completeBrewingOrder(orderId);
        if (!completeRes.success) {
          return { success: false, error: completeRes.error };
        }
        return { success: true, autoCompleted: true };
      }

      playBeep(nextLineStatus === 'Xong' ? 587.33 : 392, 'sine', 0.08);
      return { success: true, autoCompleted: false };
    },

    // UC-05: Pha chế báo thiếu nguyên liệu khẩn tới Cửa hàng trưởng & Nhân viên kho
    reportIngredientShortage: (ingredientId, note) => {
      syncLatestStockFromStorage();
      const state = get();
      const ing = state.ingredients.find((i) => i.id === ingredientId);
      if (!ing) return { success: false, error: 'Không tìm thấy nguyên liệu được chọn.' };

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const reporter = state.currentUser?.name || 'Pha chế (KDS)';
      const avail = getAvailableStock(ing.id);
      const cleanNote = (note || '').trim() || 'Nguyên liệu sắp hết / không đủ pha chế tại quầy bar';
      const alertId = `alt-shortage-${ing.id}-${Date.now()}`;

      const newAlert: CanhBao = {
        id: alertId,
        branchId: state.activeBranchId,
        type: 'thieu_nguyen_lieu',
        title: `KDS báo thiếu nguyên liệu: ${ing.name}`,
        message: `${reporter} báo thiếu ${ing.name} (Khả dụng hiện tại: ${avail.toLocaleString('vi-VN')} ${ing.unit}). Ghi chú: ${cleanNote}`,
        timestamp: nowStr,
        isRead: false,
      };

      const urgentNotif: AppNotification = {
        id: `notif-shortage-${ing.id}-${Date.now()}`,
        type: 'alert',
        title: `🚨 KDS báo thiếu ${ing.name}`,
        message: `${reporter}: "${cleanNote}" (Khả dụng hệ thống: ${avail.toLocaleString('vi-VN')} ${ing.unit}). Vui lòng kiểm tra kho & bổ sung ngay!`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Cửa hàng trưởng', 'Nhân viên kho'],
        branchId: state.activeBranchId,
      };

      playBeep(784, 'triangle', 0.14);
      syncState(
        {
          alerts: [newAlert, ...state.alerts],
          notifications: pruneExpiredNotifications([urgentNotif, ...state.notifications]),
        },
        'LOW_STOCK_ALERT',
        { actionDescription: `KDS báo thiếu nguyên liệu ${ing.name}` }
      );

      addAuditLog(
        'Báo thiếu nguyên liệu (KDS)',
        'NguyenLieu',
        ing.id,
        `${reporter} báo thiếu ${ing.name} (khả dụng ${avail} ${ing.unit}): ${cleanNote}`
      );
      return { success: true, alertId };
    },

    acknowledgeKdsCancelAlert: (orderId) => {
      const state = get();
      const updatedOrders = state.orders.map((o) => {
        if (o.status !== 'Đã hủy' || !o.isAlertOnKDS) return o;
        if (orderId && o.id !== orderId) return o;
        if (!orderId && (o.branchId || 'CN-CG') !== state.activeBranchId) return o;
        return { ...o, isAlertOnKDS: false };
      });
      syncState({ orders: updatedOrders }, 'STATE_SYNC', {
        orderId,
        actionDescription: orderId
          ? `Pha chế đã xác nhận dừng pha đơn hủy ${orderId}`
          : 'Pha chế đã xác nhận toàn bộ cảnh báo đơn hủy',
      });
    },

    // Step 4: Server Delivers Drink ("Trả món" - vẫn cho phép trả nốt đơn đã hoàn tất pha chế sau khi chốt ca)
    serveOrder: (orderId) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasAnyPermission(['order.serve', 'order.pos'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền trả món cho khách (order.serve).' };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng' };

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          status: 'Hoàn tất' as OrderStatus,
          completedAtMs: Date.now(),
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              fromStatus: o.status,
              toStatus: 'Hoàn tất',
              performer: state.currentUser?.name || 'Phục vụ',
              reason: 'Đã giao món tận tay khách hàng',
            },
          ],
        };
      });

      let updatedTables = state.tables;
      if (order.tableNumber && order.paymentStatus === 'Đã thanh toán') {
        const remainingOpenOrders = updatedOrders.filter(
          (o) => o.tableNumber === order.tableNumber && o.status !== 'Hoàn tất' && o.status !== 'Đã hủy'
        );
        if (remainingOpenOrders.length === 0) {
          updatedTables = state.tables.map((t) =>
            t.id === order.tableNumber && t.branchId === order.branchId
              ? { ...t, status: 'Trống' as const, currentOrderId: null }
              : t
          );
        }
      }

      playBeep(880, 'sine', 0.1);
      syncState(
        { orders: updatedOrders, tables: updatedTables },
        'ORDER_SERVED',
        { orderId, actionDescription: `Phục vụ đã trả món đơn ${orderId}` }
      );

      addAuditLog('Trả món', 'DonHang', orderId, `Phục vụ giao món hoàn tất cho đơn ${orderId}`);
      return { success: true };
    },

    // Step 5: Cancel Order (A4: Hoàn phần đã giữ nếu đơn chưa pha xong và ghi sổ kho)
    cancelOrder: (orderId, reason) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng' };
      if (order.status === 'Hoàn tất' || order.status === 'Đã hủy') {
        return { success: false, error: 'Đơn hàng đã hoàn tất hoặc đã hủy trước đó.' };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      if (order.paymentStatus === 'Đã thanh toán') {
        const approvalReq: ApprovalRequest = {
          id: `REQ-${Date.now().toString().slice(-4)}`,
          branchId: order.branchId,
          type: 'Hủy đơn hàng',
          title: `Yêu cầu hủy đơn đã thanh toán ${order.id}`,
          description: `Đơn ${order.id} (${order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'}) – ${order.total.toLocaleString('vi-VN')} VND. Lý do: ${reason}`,
          submittedBy: state.currentUser?.name || 'Nhân viên',
          submittedAt: nowStr,
          status: 'Chờ duyệt',
          orderId: order.id,
          meta: { reason },
        };

        const updatedOrders = state.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                requiresManagerApproval: true,
                approvalType: 'cancel' as const,
                cancelReason: reason,
                history: [
                  ...o.history,
                  {
                    id: `hist-${Date.now()}`,
                    timestamp: nowStr,
                    toStatus: 'Chờ duyệt hủy',
                    performer: state.currentUser?.name || 'Nhân viên',
                    reason: `Gửi yêu cầu hủy đơn đã thanh toán: ${reason}`,
                  },
                ],
              }
            : o
        );

        syncState({
          orders: updatedOrders,
          approvals: [approvalReq, ...state.approvals],
        });

        addAuditLog('Yêu cầu hủy đơn đã TT', 'DonHang', orderId, `Gửi yêu cầu hủy đơn ${orderId} tới CHT duyệt: ${reason}`);
        return { success: true, requiresApproval: true };
      }

      let updatedVouchers = state.stockVouchers;
      let updatedGiuRecords = state.giuRecords;
      const newLedgerEntries: SoKhoEntry[] = [];

      if (order.status === 'Sẵn sàng') {
        const voucherId = `XK-HUY-${Date.now().toString().slice(-4)}`;
        const scrapVoucher: StockVoucher = {
          id: voucherId,
          branchId: order.branchId,
          type: 'Hủy nguyên liệu',
          timestamp: nowStr,
          date: new Date().toISOString().split('T')[0],
          performer: state.currentUser?.name || 'Nhân viên',
          referenceOrder: order.id,
          reason: `Đơn ${order.id} bị hủy sau khi đã pha xong. Ghi nhận hao hụt. Lý do: ${reason}`,
          lines: [],
          status: 'Đã xuất',
        };
        updatedVouchers = [scrapVoucher, ...state.stockVouchers];
      } else {
        // Đơn chưa pha xong -> Hoàn phần đã giữ và ghi sổ kho (A4)
        const heldForOrder = state.giuRecords.filter((r) => r.orderId === orderId && r.status === 'Đang giữ');
        const releasedByIng: Record<string, number> = {};
        for (const r of heldForOrder) {
          releasedByIng[r.ingredientId] = (releasedByIng[r.ingredientId] || 0) + r.quantity;
        }

        for (const [ingId, releaseQty] of Object.entries(releasedByIng)) {
          const ing = state.ingredients.find((i) => i.id === ingId);
          const actualBefore = getActualStock(ingId);
          const reservedBefore = getReservedStock(ingId);
          const availableBefore = Math.max(0, actualBefore - reservedBefore);
          const reservedAfter = Math.max(0, reservedBefore - releaseQty);
          const availableAfter = Math.max(0, actualBefore - reservedAfter);

          newLedgerEntries.push({
            id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            timestamp: nowStr,
            type: 'Hoàn giữ (Hủy đơn)',
            orderId,
            ingredientId: ingId,
            ingredientName: ing ? ing.name : ingId,
            unit: ing ? ing.unit : '',
            deltaActual: 0,
            deltaReserved: -releaseQty,
            deltaAvailable: releaseQty,
            actualBefore,
            actualAfter: actualBefore,
            reservedBefore,
            reservedAfter,
            availableBefore,
            availableAfter,
            performer: state.currentUser?.name || 'Thu ngân',
            note: `Hoàn trả nguyên liệu đang giữ do hủy đơn chưa pha ${orderId} (${reason})`,
          });
        }

        updatedGiuRecords = state.giuRecords.map((r) =>
          r.orderId === orderId && r.status === 'Đang giữ'
            ? { ...r, status: 'Đã hoàn' as const, settledAt: nowStr }
            : r
        );
      }

      let updatedMembers = state.members;
      const shouldReversePoints = Boolean(
        order.memberPhone &&
          !order.pointsReversed &&
          ((order.pointsUsedDeducted && order.pointsUsed > 0) ||
            (order.pointsEarnedCredited && (order.pointsEarned || 0) > 0))
      );
      if (shouldReversePoints) {
        const cleanOrderPhone = normalizePhone(order.memberPhone);
        updatedMembers = state.members.map((m) => {
          if (normalizePhone(m.phone) !== cleanOrderPhone) return m;
          const refundedUsed = order.pointsUsedDeducted ? order.pointsUsed : 0;
          const revokedEarned = order.pointsEarnedCredited ? order.pointsEarned || 0 : 0;
          const nextPoints = Math.max(0, m.points + refundedUsed - revokedEarned);
          const nextTot = Math.max(0, m.totalAccumulatedPoints - revokedEarned);
          return {
            ...m,
            points: nextPoints,
            totalAccumulatedPoints: nextTot,
            tier: getMemberTier(nextTot),
          };
        });
      }

      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          status: 'Đã hủy' as OrderStatus,
          cancelReason: reason,
          pointsReversed: shouldReversePoints ? true : o.pointsReversed,
          isAlertOnKDS: o.status === 'Đang pha chế' || o.status === 'Mới',
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              fromStatus: o.status,
              toStatus: 'Đã hủy',
              performer: state.currentUser?.name || 'Thu ngân',
              reason: `Hủy đơn: ${reason}. Hoàn trả nguyên liệu đang giữ${
                shouldReversePoints && order.pointsUsed > 0 ? ` và hoàn lại ${order.pointsUsed} điểm đã quy đổi` : ''
              }.`,
            },
          ],
        };
      });

      let updatedTables = state.tables;
      if (order.tableNumber) {
        updatedTables = state.tables.map((t) =>
          t.id === order.tableNumber && t.branchId === order.branchId
            ? { ...t, status: 'Trống' as const, currentOrderId: null }
            : t
        );
      }

      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        updatedGiuRecords,
        state.alerts,
        order.branchId
      );

      playBeep(330, 'sawtooth', 0.2);
      syncState(
        {
          orders: updatedOrders,
          giuRecords: updatedGiuRecords,
          stockVouchers: updatedVouchers,
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          tables: updatedTables,
          members: updatedMembers,
          alerts: updatedAlerts,
        },
        'ORDER_CANCELED',
        { orderId, actionDescription: `Hủy đơn ${orderId}: ${reason}` }
      );

      addAuditLog('Hủy đơn hàng', 'DonHang', orderId, `Hủy đơn ${orderId}: ${reason}`);
      return { success: true };
    },

    requestRefund: (orderId, reason) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng' };

      if (order.status === 'Sẵn sàng' || order.status === 'Hoàn tất') {
        return {
          success: false,
          error: `Đơn hàng đang ở trạng thái "${order.status}" nên không được phép hoàn tiền.`,
        };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const approvalReq: ApprovalRequest = {
        id: `REQ-${Date.now().toString().slice(-4)}`,
        branchId: order.branchId,
        type: 'Hoàn tiền',
        title: `Yêu cầu hoàn tiền đơn ${order.id}`,
        description: `Hoàn tiền ${order.total.toLocaleString('vi-VN')} VND cho đơn ${order.id}. Lý do: ${reason}`,
        submittedBy: state.currentUser?.name || 'Thu ngân',
        submittedAt: nowStr,
        status: 'Chờ duyệt',
        orderId: order.id,
        meta: { reason },
      };

      const refundReqNotif: AppNotification = {
        id: `notif-refund-req-${order.id}-${Date.now()}`,
        type: 'alert',
        title: `Chờ duyệt hoàn tiền đơn ${order.id}`,
        message: `${state.currentUser?.name || 'Thu ngân'} gửi yêu cầu hoàn tiền ${order.total.toLocaleString('vi-VN')} đ (${order.paymentMethod}). Lý do: ${reason}`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Cửa hàng trưởng'],
        branchId: order.branchId,
        orderId: order.id,
        requestId: approvalReq.id,
      };

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              requiresManagerApproval: true,
              approvalType: 'refund' as const,
              refundReason: reason,
              paymentStatus: 'Chờ hoàn tiền' as const,
            }
          : o
      );

      syncState({
        orders: updatedOrders,
        approvals: [approvalReq, ...state.approvals],
        notifications: pruneExpiredNotifications([refundReqNotif, ...state.notifications]),
      });

      addAuditLog('Yêu cầu hoàn tiền', 'DonHang', orderId, `Gửi yêu cầu hoàn tiền đơn ${orderId}: ${reason}`);
      return { success: true };
    },

    approveRequest: (requestId) => {
      syncLatestStockFromStorage();
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('approval.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền phê duyệt từ xa (approval.manage).' };
      }

      const req = state.approvals.find((a) => a.id === requestId);
      if (!req) return { success: false, error: 'Không tìm thấy yêu cầu phê duyệt' };

      // Chặn tuyệt đối duyệt lặp / cộng trùng tồn kho (Idempotency guard)
      if (req.status !== 'Chờ duyệt') {
        return {
          success: false,
          error: `Yêu cầu ${req.id} đã được xử lý trước đó (${req.status}), không thể phê duyệt lặp lại.`,
        };
      }

      if (user.role === 'Cửa hàng trưởng' && req.branchId && req.branchId !== user.branchId) {
        return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const newLedgerEntries: SoKhoEntry[] = [];

      if (req.orderId) {
        const order = state.orders.find((o) => o.id === req.orderId);
        if (order) {
          if (req.type === 'Hoàn tiền' && (order.status === 'Sẵn sàng' || order.status === 'Hoàn tất')) {
            return {
              success: false,
              error: `Không thể duyệt hoàn tiền vì đơn ${order.id} đã ở trạng thái "${order.status}".`,
            };
          }
          const heldForOrder = state.giuRecords.filter((r) => r.orderId === order.id && r.status === 'Đang giữ');
          const releasedByIng: Record<string, number> = {};
          for (const r of heldForOrder) {
            releasedByIng[r.ingredientId] = (releasedByIng[r.ingredientId] || 0) + r.quantity;
          }

          for (const [ingId, releaseQty] of Object.entries(releasedByIng)) {
            const ing = state.ingredients.find((i) => i.id === ingId);
            const actualBefore = getActualStock(ingId);
            const reservedBefore = getReservedStock(ingId);
            const availableBefore = Math.max(0, actualBefore - reservedBefore);
            const reservedAfter = Math.max(0, reservedBefore - releaseQty);
            const availableAfter = Math.max(0, actualBefore - reservedAfter);

            newLedgerEntries.push({
              id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              timestamp: nowStr,
              type: 'Hoàn giữ (Hủy đơn)',
              orderId: order.id,
              ingredientId: ingId,
              ingredientName: ing ? ing.name : ingId,
              unit: ing ? ing.unit : '',
              deltaActual: 0,
              deltaReserved: -releaseQty,
              deltaAvailable: releaseQty,
              actualBefore,
              actualAfter: actualBefore,
              reservedBefore,
              reservedAfter,
              availableBefore,
              availableAfter,
              performer: user.name,
              note: `Duyệt hủy đơn ${order.id} – Hoàn trả nguyên liệu đang giữ`,
            });
          }

          let updatedMembers = state.members;
          const shouldReversePoints = Boolean(
            order.memberPhone &&
              !order.pointsReversed &&
              ((order.pointsUsedDeducted && order.pointsUsed > 0) ||
                (order.pointsEarnedCredited && (order.pointsEarned || 0) > 0))
          );
          if (shouldReversePoints) {
            const cleanOrderPhone = normalizePhone(order.memberPhone);
            updatedMembers = state.members.map((m) => {
              if (normalizePhone(m.phone) !== cleanOrderPhone) return m;
              const refundedUsed = order.pointsUsedDeducted ? order.pointsUsed : 0;
              const revokedEarned = order.pointsEarnedCredited ? order.pointsEarned || 0 : 0;
              const nextPoints = Math.max(0, m.points + refundedUsed - revokedEarned);
              const nextTot = Math.max(0, m.totalAccumulatedPoints - revokedEarned);
              return {
                ...m,
                points: nextPoints,
                totalAccumulatedPoints: nextTot,
                tier: getMemberTier(nextTot),
              };
            });
          }

          const updatedOrders = state.orders.map((o) => {
            if (o.id !== order.id) return o;
            return {
              ...o,
              status: 'Đã hủy' as OrderStatus,
              paymentStatus: 'Đã hoàn tiền' as const,
              requiresManagerApproval: false,
              pointsReversed: shouldReversePoints ? true : o.pointsReversed,
              isAlertOnKDS: true,
              history: [
                ...o.history,
                {
                  id: `hist-${Date.now()}`,
                  timestamp: nowStr,
                  fromStatus: o.status,
                  toStatus: 'Đã hủy & Đã hoàn tiền',
                  performer: user.name,
                  reason: `Duyệt yêu cầu: ${req.description}${
                    shouldReversePoints ? ' (Đã đối soát hoàn/thu hồi điểm hội viên)' : ''
                  }`,
                },
              ],
            };
          });

          const updatedGiuRecords = state.giuRecords.map((r) =>
            r.orderId === order.id && r.status === 'Đang giữ'
              ? { ...r, status: 'Đã hoàn' as const, settledAt: nowStr }
              : r
          );

          const updatedAlerts = reconcileStockAlerts(
            state.ingredients,
            state.lots,
            updatedGiuRecords,
            state.alerts,
            req.branchId || order.branchId
          );

          let updatedTables = state.tables;
          if (order.tableNumber) {
            updatedTables = state.tables.map((t) =>
              t.id === order.tableNumber && t.branchId === order.branchId
                ? { ...t, status: 'Trống' as const, currentOrderId: null }
                : t
            );
          }

          const cashierApprovedNotif: AppNotification = {
            id: `notif-refund-ok-${order.id}-${Date.now()}`,
            type: 'success',
            title:
              req.type === 'Hoàn tiền'
                ? `Đã duyệt hoàn tiền đơn ${order.id}`
                : `Đã duyệt hủy đơn ${order.id}`,
            message: `${user.name} đã phê duyệt ${req.type.toLowerCase()} đơn ${order.id} (${order.total.toLocaleString('vi-VN')} đ · ${order.paymentMethod}). Thu ngân có thể hoàn trả tiền cho khách!`,
            timestamp: nowStr,
            createdAtMs: Date.now(),
            isRead: false,
            targetRoles: ['Thu ngân'],
            branchId: req.branchId || order.branchId,
            orderId: order.id,
          };

          syncState(
            {
              orders: updatedOrders,
              giuRecords: updatedGiuRecords,
              stockLedger: [...newLedgerEntries, ...state.stockLedger],
              tables: updatedTables,
              members: updatedMembers,
              alerts: updatedAlerts,
              approvals: state.approvals.map((a) => (a.id === requestId ? { ...a, status: 'Đã duyệt' as const } : a)),
              notifications: pruneExpiredNotifications([cashierApprovedNotif, ...state.notifications]),
            },
            'APPROVAL_RESOLVED',
            { orderId: order.id, actionDescription: `Quản lý đã duyệt yêu cầu ${req.title}` }
          );

          addAuditLog('Duyệt yêu cầu', 'YeuCauPheDuyet', requestId, `Duyệt yêu cầu ${req.title}`);
          return { success: true };
        }
      }

      if (req.type === 'Nhập kho') {
        const todayStr = getLocalTodayDateStr();
        const ingId = req.meta?.ingredientId;
        const ing = state.ingredients.find((i) => i.id === ingId);
        if (!ingId || !ing) {
          return { success: false, error: 'Không tìm thấy nguyên liệu tương ứng trong phiếu nhập kho.' };
        }

        const importQty = Number(req.meta?.quantity);
        if (!Number.isFinite(importQty) || importQty <= 0) {
          return { success: false, error: 'Số lượng nguyên liệu trong phiếu nhập không hợp lệ (phải > 0).' };
        }

        const rawUnitPrice = req.meta?.unitPrice;
        const importUnitPrice =
          rawUnitPrice !== undefined && rawUnitPrice !== null && rawUnitPrice !== ''
            ? Math.max(0, Number(rawUnitPrice))
            : ing.costPrice || 0;
        const tongChiPhi = Math.max(0, importQty * importUnitPrice);

        const voucherId = req.meta?.voucherId || generateUniqueCode('NK', state.stockVouchers.map((v) => v.id));
        const existingVoucher = state.stockVouchers.find((v) => v.id === voucherId);

        // Chặn trùng phiếu nhập kho cấp độ chứng từ (voucher-level idempotency)
        if (existingVoucher && existingVoucher.status === 'Đã nhập') {
          return {
            success: false,
            error: `Phiếu nhập kho ${voucherId} đã được ghi nhận cộng tồn kho trước đó, không thể nhập trùng!`,
          };
        }
        if (existingVoucher && existingVoucher.status === 'Từ chối') {
          return {
            success: false,
            error: `Phiếu nhập kho ${voucherId} đã bị từ chối trước đó.`,
          };
        }

        const actualBefore = getActualStock(ingId);
        const reservedBefore = getReservedStock(ingId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);

        const lotId = generateUniqueCode('LOT-', state.lots.map((l) => l.id));
        const newLot: IngredientLot = {
          id: lotId,
          ingredientId: ingId,
          quantity: importQty,
          remaining: importQty,
          receivedDate: todayStr,
          expiryDate: ing.isDailyConsumable
            ? null
            : req.meta?.expiryDate !== undefined
            ? req.meta.expiryDate
            : null,
          unitPrice: importUnitPrice,
          supplierName: req.meta?.supplierName || 'Nhà cung cấp',
          shiftLabel: req.meta?.shiftLabel || 'Đợt nhập kho',
        };

        const updatedLots = [newLot, ...state.lots];
        const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots, {
          ingredientId: ingId,
          unitPrice: importUnitPrice,
        });

        let updatedVouchers: StockVoucher[];
        if (existingVoucher) {
          updatedVouchers = state.stockVouchers.map((v) =>
            v.id === voucherId
              ? {
                  ...v,
                  status: 'Đã nhập' as const,
                  tongChiPhi,
                  reason: `Đã duyệt phiếu nhập ${voucherId} bởi ${user.name} – Lô ${lotId} (+${importQty.toLocaleString('vi-VN')} ${ing.unit} × ${importUnitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} đ)`,
                  lines: [{ ingredientId: ingId, quantity: importQty, unitPrice: importUnitPrice, lotsUsed: [{ lotId, quantity: importQty }] }],
                }
              : v
          );
        } else {
          const newVoucher: StockVoucher = {
            id: voucherId,
            branchId: req.branchId || state.activeBranchId,
            type: 'Nhập kho',
            timestamp: nowStr,
            date: todayStr,
            performer: user.name,
            supplierName: newLot.supplierName,
            reason: `Duyệt đề xuất nhập kho lô ${lotId} (+${importQty.toLocaleString('vi-VN')} ${ing.unit} × ${importUnitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} đ)`,
            lines: [{ ingredientId: ingId, quantity: importQty, unitPrice: importUnitPrice, lotsUsed: [{ lotId, quantity: importQty }] }],
            tongChiPhi,
            status: 'Đã nhập',
          };
          updatedVouchers = [newVoucher, ...state.stockVouchers];
        }

        const actualAfter = updatedIngredients.find((i) => i.id === ingId)?.currentStock ?? actualBefore + importQty;
        const availableAfter = Math.max(0, actualAfter - reservedBefore);

        const ledgerEntry: SoKhoEntry = {
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Nhập kho',
          voucherId,
          ingredientId: ingId,
          ingredientName: ing.name,
          unit: ing.unit,
          deltaActual: importQty,
          deltaReserved: 0,
          deltaAvailable: availableAfter - availableBefore,
          actualBefore,
          actualAfter,
          reservedBefore,
          reservedAfter: reservedBefore,
          availableBefore,
          availableAfter,
          performer: user.name,
          note: `Duyệt phiếu nhập kho ${voucherId} (${req.title}) – Tồn ${actualBefore.toLocaleString('vi-VN')} → ${actualAfter.toLocaleString('vi-VN')} ${ing.unit} – Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ`,
        };

        const targetBranchId = req.branchId || state.activeBranchId;
        const targetBranchName = state.branches.find((b) => b.id === targetBranchId)?.name || targetBranchId;

        const updatedAlerts = reconcileStockAlerts(
          updatedIngredients,
          updatedLots,
          state.giuRecords,
          state.alerts,
          targetBranchId,
          voucherId
        );

        // Xác định các sản phẩm sử dụng nguyên liệu vừa nhập để ghi nhận rõ trong thông báo/lịch sử
        const affectedProductNames = state.recipes
          .filter((r) => {
            const allItems = [
              ...(r.recipesBySize.S || []),
              ...(r.recipesBySize.M || []),
              ...(r.recipesBySize.L || []),
            ];
            return allItems.some((item) => item.ingredientId === ingId);
          })
          .map((r) => state.products.find((p) => p.id === r.productId)?.name)
          .filter(Boolean) as string[];
        const affectedSummary =
          affectedProductNames.length > 0
            ? ` Đồng bộ tồn cho ${affectedProductNames.length} món (${affectedProductNames.slice(0, 3).join(', ')}${affectedProductNames.length > 3 ? '...' : ''}).`
            : '';

        // Chỉ thông báo cho Cửa hàng trưởng & Nhân viên kho (không gửi nhân viên khác)
        const approvedNotif: AppNotification = {
          id: `notif-app-${Date.now()}`,
          type: 'success',
          title: `Đã duyệt phiếu nhập kho ${voucherId}`,
          message: `${user.name} đã phê duyệt phiếu ${voucherId}: Cộng +${importQty.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (Lô ${lotId} · Tồn mới: ${actualAfter.toLocaleString('vi-VN')} ${ing.unit}).${affectedSummary}`,
          timestamp: nowStr,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Cửa hàng trưởng', 'Nhân viên kho'],
          branchId: targetBranchId,
          voucherId,
          requestId,
        };

        // Quản trị viên nhận thông báo riêng theo đúng cơ sở đã nhập nguyên liệu kho
        const adminImportNotif: AppNotification = {
          id: `notif-admin-imp-${Date.now() + 1}`,
          type: 'success',
          title: `Nhập nguyên liệu kho – ${targetBranchName}`,
          message: `Tại cơ sở ${targetBranchName} đã nhập nguyên liệu kho ${ing.name} (+${importQty.toLocaleString('vi-VN')} ${ing.unit}, tổng ${tongChiPhi.toLocaleString('vi-VN')} đ).`,
          timestamp: nowStr,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Quản trị viên'],
          branchId: targetBranchId,
          voucherId,
        };

        syncState(
          {
            lots: updatedLots,
            ingredients: updatedIngredients,
            stockVouchers: updatedVouchers,
            stockLedger: [ledgerEntry, ...state.stockLedger],
            alerts: updatedAlerts,
            approvals: state.approvals.map((a) => (a.id === requestId ? { ...a, status: 'Đã duyệt' as const } : a)),
            notifications: pruneExpiredNotifications([approvedNotif, adminImportNotif, ...state.notifications]),
          },
          'APPROVAL_RESOLVED',
          { actionDescription: `Quản lý đã duyệt nhập kho ${voucherId} (+${importQty} ${ing.unit} ${ing.name})` }
        );

        addAuditLog(
          'Duyệt nhập kho',
          'PhieuNhapKho',
          voucherId,
          `Duyệt phiếu ${voucherId} (${req.id}): +${importQty.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (Tồn ${actualBefore.toLocaleString('vi-VN')} → ${actualAfter.toLocaleString('vi-VN')} ${ing.unit}, tổng chi phí ${tongChiPhi.toLocaleString('vi-VN')} VND).${affectedSummary}`
        );
        return { success: true };
      }

      if (req.type === 'Điều chỉnh dữ liệu') {
        const todayStr = getLocalTodayDateStr();
        const targetBranchId = req.branchId || state.activeBranchId;

        // UC-12 E-3: Duyệt phiếu kiểm kê điều chỉnh nhiều mặt hàng do Nhân viên kho gửi lên
        if (req.meta?.kind === 'inventory_audit' && Array.isArray(req.meta?.items)) {
          const auditItems = req.meta.items as Array<{
            ingredientId: string;
            countedQty: number;
            systemBefore: number;
            diff: number;
          }>;
          const pendingVoucherId: string =
            req.meta.voucherId || generateUniqueCode('KK', state.stockVouchers.map((v) => v.id));

          const updatedLots = state.lots.map((l) => ({ ...l }));
          const voucherLines: StockVoucher['lines'] = [];
          const newLedgerEntries: SoKhoEntry[] = [];

          for (const item of auditItems) {
            const ing = state.ingredients.find((i) => i.id === item.ingredientId);
            if (!ing) continue;
            const actualBefore = updatedLots
              .filter(
                (l) =>
                  l.ingredientId === item.ingredientId &&
                  l.remaining > 0 &&
                  !isLotExpired(l, state.ingredients)
              )
              .reduce((s, l) => s + l.remaining, 0);
            const reservedBefore = getReservedStock(item.ingredientId);
            const availableBefore = Math.max(0, actualBefore - reservedBefore);
            const diff = item.countedQty - actualBefore;
            if (diff === 0) continue;

            const usedLots: { lotId: string; quantity: number }[] = [];
            if (diff < 0) {
              let toDeduct = Math.abs(diff);
              const ingLots = updatedLots
                .filter(
                  (l) =>
                    l.ingredientId === item.ingredientId &&
                    l.remaining > 0 &&
                    !isLotExpired(l, state.ingredients)
                )
                .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));
              for (const l of ingLots) {
                if (toDeduct <= 0) break;
                const take = Math.min(l.remaining, toDeduct);
                l.remaining -= take;
                toDeduct -= take;
                usedLots.push({ lotId: l.id, quantity: take });
              }
            } else if (diff > 0) {
              const adjLotId = generateUniqueCode('LOT-ADJ-', updatedLots.map((l) => l.id));
              updatedLots.push({
                id: adjLotId,
                ingredientId: item.ingredientId,
                quantity: diff,
                remaining: diff,
                receivedDate: todayStr,
                expiryDate: null,
                unitPrice: ing.costPrice || 0,
                note: `Kiểm kê kho thừa đã duyệt (${pendingVoucherId})`,
              });
              usedLots.push({ lotId: adjLotId, quantity: diff });
            }

            voucherLines.push({
              ingredientId: item.ingredientId,
              quantity: Math.abs(diff),
              lotsUsed: usedLots,
            });

            const actualAfter = updatedLots
              .filter(
                (l) =>
                  l.ingredientId === item.ingredientId &&
                  l.remaining > 0 &&
                  !isLotExpired(l, state.ingredients)
              )
              .reduce((s, l) => s + l.remaining, 0);
            const availableAfter = Math.max(0, actualAfter - reservedBefore);

            newLedgerEntries.push({
              id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
              timestamp: nowStr,
              type: 'Kiểm kê điều chỉnh',
              voucherId: pendingVoucherId,
              ingredientId: item.ingredientId,
              ingredientName: ing.name,
              unit: ing.unit,
              deltaActual: actualAfter - actualBefore,
              deltaReserved: 0,
              deltaAvailable: availableAfter - availableBefore,
              actualBefore,
              actualAfter,
              reservedBefore,
              reservedAfter: reservedBefore,
              availableBefore,
              availableAfter,
              performer: `${req.submittedBy} (Duyệt: ${user.name})`,
              note: `Duyệt kiểm kê ${pendingVoucherId}: ${req.meta.reason || req.description}`,
            });
          }

          const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
          const updatedAlerts = reconcileStockAlerts(
            updatedIngredients,
            updatedLots,
            state.giuRecords,
            state.alerts,
            targetBranchId,
            undefined,
            state.systemConfig.expiryWarningDays
          );

          const hasExistingVoucher = state.stockVouchers.some((v) => v.id === pendingVoucherId);
          const updatedVouchers = hasExistingVoucher
            ? state.stockVouchers.map((v) =>
                v.id === pendingVoucherId
                  ? {
                      ...v,
                      status: 'Đã xuất' as const,
                      lines: voucherLines.length > 0 ? voucherLines : v.lines,
                      reason: `${v.reason || ''} [Đã duyệt bởi ${user.name} lúc ${nowStr}]`.trim(),
                    }
                  : v
              )
            : [
                {
                  id: pendingVoucherId,
                  branchId: targetBranchId,
                  type: 'Kiểm kê điều chỉnh' as const,
                  timestamp: nowStr,
                  date: todayStr,
                  performer: req.submittedBy,
                  reason: `Kiểm kê điều chỉnh đã duyệt (${req.meta.reason || ''})`,
                  lines: voucherLines,
                  status: 'Đã xuất' as const,
                },
                ...state.stockVouchers,
              ];

          const approvedAuditNotif: AppNotification = {
            id: `notif-audit-app-${pendingVoucherId}-${Date.now()}`,
            type: 'success',
            title: `Đã duyệt phiếu kiểm kê ${pendingVoucherId}`,
            message: `${user.name} đã phê duyệt điều chỉnh tồn kho cho ${newLedgerEntries.length} nguyên liệu theo phiếu ${pendingVoucherId}.`,
            timestamp: nowStr,
            createdAtMs: Date.now(),
            isRead: false,
            targetRoles: ['Nhân viên kho', 'Cửa hàng trưởng'],
            branchId: targetBranchId,
            voucherId: pendingVoucherId,
            requestId,
          };

          syncState(
            {
              lots: updatedLots,
              ingredients: updatedIngredients,
              stockVouchers: updatedVouchers,
              stockLedger: [...newLedgerEntries, ...state.stockLedger],
              alerts: updatedAlerts,
              approvals: state.approvals.map((a) =>
                a.id === requestId ? { ...a, status: 'Đã duyệt' as const } : a
              ),
              notifications: mergeExpiryNotifications(updatedAlerts, [
                approvedAuditNotif,
                ...state.notifications,
              ]),
            },
            'APPROVAL_RESOLVED',
            { actionDescription: `Quản lý đã duyệt kiểm kê điều chỉnh kho ${pendingVoucherId}` }
          );

          addAuditLog(
            'Duyệt kiểm kê kho',
            'PhieuKiemKe',
            pendingVoucherId,
            `Duyệt phiếu kiểm kê ${pendingVoucherId} (${newLedgerEntries.length} nguyên liệu điều chỉnh). Lý do: ${req.meta.reason || ''}`
          );
          return { success: true };
        }

        const ingId = req.meta?.ingredientId;
        const ing = state.ingredients.find((i) => i.id === ingId);
        if (!ingId || !ing) {
          return { success: false, error: 'Không tìm thấy nguyên liệu cần điều chỉnh.' };
        }
        const diff = Number(req.meta?.diff);
        if (!Number.isFinite(diff) || diff === 0) {
          return { success: false, error: 'Giá trị điều chỉnh tồn kho không hợp lệ.' };
        }

        const actualBefore = getActualStock(ingId);
        const reservedBefore = getReservedStock(ingId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);

        const updatedLots = state.lots.map((l) => ({ ...l }));
        const usedLots: { lotId: string; quantity: number }[] = [];

        if (diff < 0) {
          let toDeduct = Math.abs(diff);
          const ingLots = updatedLots
            .filter(
              (l) =>
                l.ingredientId === ingId &&
                l.remaining > 0 &&
                !isLotExpired(l, state.ingredients)
            )
            .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));
          for (const l of ingLots) {
            if (toDeduct <= 0) break;
            const take = Math.min(l.remaining, toDeduct);
            l.remaining -= take;
            toDeduct -= take;
            usedLots.push({ lotId: l.id, quantity: take });
          }
        } else if (diff > 0) {
          const adjLotId = generateUniqueCode('LOT-ADJ-', updatedLots.map((l) => l.id));
          updatedLots.push({
            id: adjLotId,
            ingredientId: ingId,
            quantity: diff,
            remaining: diff,
            receivedDate: todayStr,
            expiryDate: null,
            unitPrice: ing.costPrice || 0,
            note: 'Điều chỉnh kiểm kê đã duyệt',
          });
          usedLots.push({ lotId: adjLotId, quantity: diff });
        }

        const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
        const updatedAlerts = reconcileStockAlerts(
          updatedIngredients,
          updatedLots,
          state.giuRecords,
          state.alerts,
          targetBranchId,
          undefined,
          state.systemConfig.expiryWarningDays
        );

        const actualAfter = updatedIngredients.find((i) => i.id === ingId)?.currentStock ?? Math.max(0, actualBefore + diff);
        const availableAfter = Math.max(0, actualAfter - reservedBefore);
        const voucherId = generateUniqueCode('KK', state.stockVouchers.map((v) => v.id));

        const adjVoucher: StockVoucher = {
          id: voucherId,
          branchId: targetBranchId,
          type: 'Kiểm kê điều chỉnh',
          timestamp: nowStr,
          date: todayStr,
          performer: user.name,
          reason: `Duyệt điều chỉnh tồn kho: ${req.title} (${diff > 0 ? `+${diff}` : diff} ${ing.unit})`,
          lines: [{ ingredientId: ingId, quantity: Math.abs(diff), lotsUsed: usedLots }],
          status: 'Đã xuất',
        };

        const ledgerEntry: SoKhoEntry = {
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Kiểm kê điều chỉnh',
          voucherId,
          ingredientId: ingId,
          ingredientName: ing.name,
          unit: ing.unit,
          deltaActual: actualAfter - actualBefore,
          deltaReserved: 0,
          deltaAvailable: availableAfter - availableBefore,
          actualBefore,
          actualAfter,
          reservedBefore,
          reservedAfter: reservedBefore,
          availableBefore,
          availableAfter,
          performer: user.name,
          note: `Duyệt yêu cầu điều chỉnh tồn kho (${req.title})`,
        };

        syncState(
          {
            lots: updatedLots,
            ingredients: updatedIngredients,
            stockVouchers: [adjVoucher, ...state.stockVouchers],
            stockLedger: [ledgerEntry, ...state.stockLedger],
            alerts: updatedAlerts,
            approvals: state.approvals.map((a) => (a.id === requestId ? { ...a, status: 'Đã duyệt' as const } : a)),
          },
          'APPROVAL_RESOLVED',
          { actionDescription: `Quản lý đã duyệt điều chỉnh tồn kho ${req.title}` }
        );

        addAuditLog('Duyệt điều chỉnh tồn', 'PhieuKiemKe', voucherId, `Duyệt điều chỉnh tồn kho: ${req.description}`);
        return { success: true };
      }

      syncState(
        {
          approvals: state.approvals.map((a) => (a.id === requestId ? { ...a, status: 'Đã duyệt' as const } : a)),
        },
        'APPROVAL_RESOLVED',
        { actionDescription: `Quản lý đã duyệt yêu cầu ${req.title}` }
      );

      addAuditLog('Duyệt yêu cầu', 'YeuCauPheDuyet', requestId, `Duyệt yêu cầu ${req.title}`);
      return { success: true };
    },

    rejectRequest: (requestId, reason) => {
      syncLatestStockFromStorage();
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('approval.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền từ chối yêu cầu duyệt (approval.manage).' };
      }

      const req = state.approvals.find((a) => a.id === requestId);
      if (!req) return { success: false, error: 'Không tìm thấy yêu cầu phê duyệt' };

      // Chặn từ chối lại yêu cầu đã xử lý (đặc biệt không được từ chối phiếu đã duyệt nhập kho!)
      if (req.status !== 'Chờ duyệt') {
        return {
          success: false,
          error: `Yêu cầu ${req.id} đã được xử lý trước đó (${req.status}), không thể từ chối lại.`,
        };
      }

      if (user.role === 'Cửa hàng trưởng' && req.branchId && req.branchId !== user.branchId) {
        return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
      }

      if (req.orderId) {
        const nowStrOrder = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const updatedOrders = state.orders.map((o) => {
          if (o.id !== req.orderId) return o;
          return {
            ...o,
            requiresManagerApproval: false,
            paymentStatus: o.paymentStatus === 'Chờ hoàn tiền' ? 'Đã thanh toán' as const : o.paymentStatus,
          };
        });
        const cashierRejectNotif: AppNotification = {
          id: `notif-refund-rej-${req.orderId}-${Date.now()}`,
          type: 'alert',
          title: `Từ chối ${req.type.toLowerCase()} đơn ${req.orderId}`,
          message: `${user.name} đã từ chối yêu cầu ${req.type.toLowerCase()} đơn ${req.orderId}. Lý do: ${reason}`,
          timestamp: nowStrOrder,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Thu ngân'],
          branchId: req.branchId || state.activeBranchId,
          orderId: req.orderId,
        };
        syncState(
          {
            orders: updatedOrders,
            approvals: state.approvals.map((a) =>
              a.id === requestId ? { ...a, status: 'Từ chối' as const, rejectionReason: reason } : a
            ),
            notifications: pruneExpiredNotifications([cashierRejectNotif, ...state.notifications]),
          },
          'APPROVAL_RESOLVED',
          { orderId: req.orderId, actionDescription: `Từ chối yêu cầu: ${reason}` }
        );
        addAuditLog('Từ chối yêu cầu', 'YeuCauPheDuyet', requestId, `Từ chối yêu cầu ${req.title}: ${reason}`);
        return { success: true };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const rejectNotif: AppNotification = {
        id: `notif-rej-${Date.now()}`,
        type: 'alert',
        title: `Từ chối yêu cầu: ${req.title}`,
        message: `${user.name} đã từ chối yêu cầu (${reason}). Tồn kho không thay đổi.`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles:
          req.type === 'Nhập kho' || req.type === 'Điều chỉnh dữ liệu'
            ? ['Cửa hàng trưởng', 'Nhân viên kho']
            : ['Cửa hàng trưởng', 'Thu ngân'],
        branchId: req.branchId || state.activeBranchId,
        voucherId: req.meta?.voucherId,
        requestId,
      };

      let updatedVouchers = state.stockVouchers;
      if ((req.type === 'Nhập kho' || req.type === 'Điều chỉnh dữ liệu') && req.meta?.voucherId) {
        updatedVouchers = state.stockVouchers.map((v) =>
          v.id === req.meta.voucherId
            ? { ...v, status: 'Từ chối' as const, reason: `[ĐÃ TỪ CHỐI DUYỆT: ${reason}] ${v.reason || ''}` }
            : v
        );
      }

      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        state.giuRecords,
        state.alerts,
        req.branchId || state.activeBranchId,
        req.meta?.voucherId
      );

      syncState(
        {
          stockVouchers: updatedVouchers,
          alerts: updatedAlerts,
          approvals: state.approvals.map((a) =>
            a.id === requestId ? { ...a, status: 'Từ chối' as const, rejectionReason: reason } : a
          ),
          notifications: pruneExpiredNotifications([rejectNotif, ...state.notifications]),
        },
        'APPROVAL_RESOLVED',
        { actionDescription: `Từ chối yêu cầu: ${reason}` }
      );
      addAuditLog('Từ chối yêu cầu', 'YeuCauPheDuyet', requestId, `Từ chối yêu cầu ${req.title}: ${reason}`);
      return { success: true };
    },

    // Table Transfer & Merge
    transferTable: (fromTableId, toTableId) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      if (state.currentUser && !hasAnyPermission(['tables.status', 'order.pos', 'tables.qr'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền chuyển bàn (tables.status).' };
      }
      const fromTable = state.tables.find((t) => t.id === fromTableId);
      const toTable = state.tables.find((t) => t.id === toTableId);

      if (!fromTable || !toTable) return { success: false, error: 'Không tìm thấy thông tin bàn' };
      if (toTable.status !== 'Trống') {
        return {
          success: false,
          error: `${toTable.name} hiện đang có khách! Không thể chuyển sang bàn đã có khách — hãy dùng chức năng "Gộp bàn".`,
        };
      }

      const activeOrder = state.orders.find(
        (o) =>
          o.tableNumber === fromTableId &&
          (o.branchId || 'CN-CG') === fromTable.branchId &&
          o.status !== 'Đã hủy' &&
          (o.status !== 'Hoàn tất' || o.paymentStatus === 'Chưa thanh toán')
      );

      if (!activeOrder) return { success: false, error: `${fromTable.name} không có đơn hàng đang mở.` };

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const updatedOrders = state.orders.map((o) =>
        o.id === activeOrder.id
          ? {
              ...o,
              tableNumber: toTable.id,
              tableCode: toTable.code,
              history: [
                ...o.history,
                {
                  id: `hist-${Date.now()}`,
                  timestamp: nowStr,
                  toStatus: o.status,
                  performer: state.currentUser?.name || 'Phục vụ',
                  reason: `Chuyển từ ${fromTable.name} sang ${toTable.name}`,
                },
              ],
            }
          : o
      );

      const updatedTables = state.tables.map((t) => {
        if (t.id === fromTable.id) return { ...t, status: 'Trống' as const, currentOrderId: null };
        if (t.id === toTable.id) return { ...t, status: 'Có khách' as const, currentOrderId: activeOrder.id };
        return t;
      });

      const performerName = state.currentUser?.name || 'Nhân viên';
      const performerRole = state.currentUser?.role || 'Phục vụ';
      const actorReaderKey = getNotificationReaderKey(state.currentUser);
      const transferNotif: AppNotification = {
        id: `notif-table-transfer-${activeOrder.id}-${Date.now()}`,
        type: 'order',
        title: `Chuyển bàn: ${fromTable.name} → ${toTable.name}`,
        message: `${performerName} (${performerRole}) đã chuyển đơn #${activeOrder.id} từ ${fromTable.name} sang ${toTable.name}. Pha chế, Phục vụ và Thu ngân vui lòng cập nhật bàn mới!`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: actorReaderKey ? [actorReaderKey] : [],
        targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
        branchId: fromTable.branchId || activeOrder.branchId || 'CN-CG',
        orderId: activeOrder.id,
      };

      syncState(
        {
          orders: updatedOrders,
          tables: updatedTables,
          notifications: pruneExpiredNotifications([transferNotif, ...state.notifications]),
        },
        'TABLE_UPDATED',
        {
          orderId: activeOrder.id,
          tableNumber: toTable.id,
          actionDescription: `Chuyển đơn từ ${fromTable.name} sang ${toTable.name}`,
        }
      );

      addAuditLog('Chuyển bàn', 'Ban', String(toTable.id), `Chuyển đơn ${activeOrder.id} từ ${fromTable.name} sang ${toTable.name}`);
      return { success: true };
    },

    mergeTables: (sourceTableId, targetTableId) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      if (state.currentUser && !hasAnyPermission(['tables.status', 'order.pos', 'tables.qr'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền gộp bàn (tables.status).' };
      }
      if (sourceTableId === targetTableId) {
        return { success: false, error: 'Không thể gộp một bàn với chính nó.' };
      }
      const sourceTable = state.tables.find((t) => t.id === sourceTableId);
      const targetTable = state.tables.find((t) => t.id === targetTableId);

      if (!sourceTable || !targetTable) return { success: false, error: 'Không tìm thấy bàn' };

      const sourceOrder = state.orders.find(
        (o) =>
          o.tableNumber === sourceTableId &&
          (o.branchId || 'CN-CG') === sourceTable.branchId &&
          o.status !== 'Đã hủy' &&
          (o.status !== 'Hoàn tất' || o.paymentStatus === 'Chưa thanh toán')
      );
      const targetOrder = state.orders.find(
        (o) =>
          o.tableNumber === targetTableId &&
          (o.branchId || 'CN-CG') === targetTable.branchId &&
          o.status !== 'Đã hủy' &&
          (o.status !== 'Hoàn tất' || o.paymentStatus === 'Chưa thanh toán')
      );

      if (!sourceOrder || !targetOrder) {
        return { success: false, error: 'Cả 2 bàn đều phải có đơn hàng đang hoạt động để gộp.' };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const mergedLines = [...targetOrder.lines, ...sourceOrder.lines];
      const mergedSubtotal = mergedLines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
      const member = findMemberByPhone(state.members, targetOrder.memberPhone || sourceOrder.memberPhone);
      const mergedPricing = calculateOrderLoyaltyPricing({
        subtotal: mergedSubtotal,
        promoDiscount: targetOrder.discount + sourceOrder.discount,
        member,
        requestedPointsToUse: (targetOrder.pointsUsed || 0) + (sourceOrder.pointsUsed || 0),
      });

      // Chuyển toàn bộ phiếu giữ nguyên liệu (GiuNguyenLieu) của đơn nguồn sang đơn đích
      const updatedGiuRecords = state.giuRecords.map((g) =>
        g.orderId === sourceOrder.id && g.status === 'Đang giữ'
          ? { ...g, orderId: targetOrder.id }
          : g
      );

      const updatedOrders = state.orders.map((o) => {
        if (o.id === targetOrder.id) {
          return {
            ...o,
            lines: mergedLines,
            subtotal: mergedSubtotal,
            discount: targetOrder.discount + sourceOrder.discount,
            memberTierDiscount: mergedPricing.tierDiscount,
            memberTierDiscountPct: mergedPricing.tierDiscountPct,
            total: mergedPricing.total,
            pointsEarned: mergedPricing.pointsEarned,
            history: [
              ...o.history,
              {
                id: `hist-${Date.now()}`,
                timestamp: nowStr,
                toStatus: o.status,
                performer: state.currentUser?.name || 'Phục vụ',
                reason: `Gộp các món từ đơn ${sourceOrder.id} (${sourceTable.name}) vào đơn này`,
              },
            ],
          };
        }
        if (o.id === sourceOrder.id) {
          return {
            ...o,
            status: 'Đã hủy' as OrderStatus,
            cancelReason: `Gộp vào đơn ${targetOrder.id} (${targetTable.name})`,
            history: [
              ...o.history,
              {
                id: `hist-${Date.now()}`,
                timestamp: nowStr,
                toStatus: 'Đã hủy',
                performer: state.currentUser?.name || 'Phục vụ',
                reason: `Đã gộp vào đơn ${targetOrder.id} (${targetTable.name})`,
              },
            ],
          };
        }
        return o;
      });

      const updatedTables = state.tables.map((t) =>
        t.id === sourceTable.id ? { ...t, status: 'Trống' as const, currentOrderId: null } : t
      );

      const performerName = state.currentUser?.name || 'Nhân viên';
      const performerRole = state.currentUser?.role || 'Phục vụ';
      const actorReaderKey = getNotificationReaderKey(state.currentUser);
      const totalItemsCount = mergedLines.reduce((s, l) => s + l.quantity, 0);
      const mergeNotif: AppNotification = {
        id: `notif-table-merge-${targetOrder.id}-${Date.now()}`,
        type: 'order',
        title: `Gộp bàn: ${sourceTable.name} → ${targetTable.name}`,
        message: `${performerName} (${performerRole}) đã gộp đơn #${sourceOrder.id} (${sourceTable.name}) vào đơn #${targetOrder.id} (${targetTable.name}). Tổng mới: ${mergedPricing.total.toLocaleString('vi-VN')} đ (${totalItemsCount} món).`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: actorReaderKey ? [actorReaderKey] : [],
        targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
        branchId: targetTable.branchId || targetOrder.branchId || 'CN-CG',
        orderId: targetOrder.id,
      };

      syncState(
        {
          orders: updatedOrders,
          tables: updatedTables,
          giuRecords: updatedGiuRecords,
          notifications: pruneExpiredNotifications([mergeNotif, ...state.notifications]),
        },
        'TABLE_UPDATED',
        {
          orderId: targetOrder.id,
          tableNumber: targetTable.id,
          actionDescription: `Gộp ${sourceTable.name} vào ${targetTable.name}`,
        }
      );

      addAuditLog('Gộp bàn', 'Ban', String(targetTable.id), `Gộp bàn ${sourceTable.name} vào ${targetTable.name}`);
      return { success: true };
    },

    // Cashier Shift
    openShift: (initialCash, openedDate) => {
      const state = get();
      if (state.currentUser && !hasPermission('shift.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền mở ca làm việc (shift.manage).' };
      }
      if (!state.currentShift.isClosed) {
        return { success: false, error: 'Quầy đã có một ca đang mở. Vui lòng đóng ca hiện tại trước.' };
      }

      const resolvedDate = openedDate && /^\d{4}-\d{2}-\d{2}$/.test(openedDate)
        ? openedDate
        : getLocalTodayDateStr();
      const [yyyy, mm, dd] = resolvedDate.split('-');
      const displayDate = `${dd}/${mm}/${yyyy}`;

      const newShift: Shift = {
        id: state.shifts.length + 1,
        branchId: state.activeBranchId,
        openedDate: resolvedDate,
        openedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        initialCash,
        openedBy: state.currentUser?.name || 'Thu ngân',
        isClosed: false,
        transactions: [],
      };

      syncState(
        {
          shifts: [...state.shifts, newShift],
          currentShift: newShift,
        },
        'SHIFT_CHANGED',
        { actionDescription: `Mở ca #${newShift.id} ngày ${displayDate} (Tiền đầu ca: ${initialCash.toLocaleString('vi-VN')} VND)` }
      );

      addAuditLog(
        'Mở ca làm việc',
        'Ca',
        `Ca #${newShift.id}`,
        `Mở ca #${newShift.id} ngày ${displayDate}. Tiền đầu ca: ${initialCash.toLocaleString('vi-VN')} VND`
      );
      return { success: true };
    },

    closeShift: (actualCash, explanationNote, leftForNextShift) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasPermission('shift.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền đóng ca làm việc (shift.manage).' };
      }
      const current = state.currentShift;
      if (current.isClosed) {
        return { success: false, error: 'Ca làm việc hiện tại đã được đóng trước đó.' };
      }

      const closedAt = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

      const shiftOrders = state.orders.filter(
        (o) =>
          (o.branchId || 'CN-CG') === state.activeBranchId &&
          (!o.shiftId || o.shiftId === current.id) &&
          o.paymentStatus === 'Đã thanh toán' &&
          o.status !== 'Đã hủy'
      );
      let cashSales = 0;
      let cardSales = 0;
      let qrSales = 0;
      let eWalletSales = 0;

      shiftOrders.forEach((o) => {
        const pm = o.paymentMethod || '';
        if (pm.includes('Tiền mặt')) {
          cashSales += o.total;
        } else if (
          pm.includes('MoMo') ||
          pm.includes('ZaloPay') ||
          pm.includes('VNPay') ||
          (pm.includes('Ví điện tử') && !pm.includes('QR') && !pm.includes('Thẻ'))
        ) {
          eWalletSales += o.total;
        } else if (pm.includes('Thẻ') && !pm.includes('QR')) {
          cardSales += o.total;
        } else {
          qrSales += o.total;
        }
      });

      const shiftTxs = current.transactions || [];
      const otherIn = shiftTxs
        .filter((tx) => tx.type === 'thu')
        .reduce((sum, tx) => sum + tx.amount, 0);
      const otherOut = shiftTxs
        .filter((tx) => tx.type === 'chi')
        .reduce((sum, tx) => sum + tx.amount, 0);

      const expectedCash = current.initialCash + cashSales + otherIn - otherOut;
      const difference = actualCash - expectedCash;

      if (difference !== 0 && !explanationNote.trim()) {
        return {
          success: false,
          error: `Chênh lệch tiền mặt (${difference.toLocaleString('vi-VN')} VND). Bắt buộc phải nhập lý do giải trình!`,
        };
      }

      const snapshot = {
        cashSales,
        cardSales,
        qrSales,
        eWalletSales,
        otherIn,
        otherOut,
        refundsCash: 0,
        expectedCash,
        totalOrders: shiftOrders.length,
        totalRevenue: cashSales + cardSales + qrSales + eWalletSales,
      };

      const updatedShift: Shift = {
        ...current,
        isClosed: true,
        closedAt,
        closedBy: state.currentUser?.name || 'Thu ngân',
        actualCashCounted: actualCash,
        difference,
        explanationNote,
        leftForNextShift,
        snapshot,
      };

      // Nếu chốt ca có chênh lệch tiền mặt -> gửi thông báo ngay cho Cửa hàng trưởng
      const nextNotifications = [...state.notifications];
      if (difference !== 0) {
        const diffLabel = difference > 0 ? `Thừa +${difference.toLocaleString('vi-VN')} đ` : `Thiếu ${difference.toLocaleString('vi-VN')} đ`;
        nextNotifications.unshift({
          id: `notif-shift-diff-${current.id}-${Date.now()}`,
          type: 'alert',
          title: `Chênh lệch chốt ca #${current.id} (${diffLabel})`,
          message: `Thu ngân ${state.currentUser?.name || 'Thu ngân'} vừa gửi chốt ca #${current.id} lệch ${diffLabel} (Hệ thống: ${expectedCash.toLocaleString('vi-VN')} đ · Thực tế két: ${actualCash.toLocaleString('vi-VN')} đ). Giải trình: ${explanationNote.trim()}.`,
          timestamp: closedAt,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Cửa hàng trưởng'],
          branchId: state.activeBranchId,
        });
      }

      syncState(
        {
          currentShift: updatedShift,
          shifts: state.shifts.map((s) => (s.id === current.id ? updatedShift : s)),
          notifications: pruneExpiredNotifications(nextNotifications),
        },
        'SHIFT_CHANGED',
        { actionDescription: `Đóng ca thành công (Chốt tiền: ${actualCash.toLocaleString('vi-VN')} VND)` }
      );

      addAuditLog(
        'Đóng ca (Z-Report)',
        'Ca',
        `Ca #${current.id}`,
        `Đóng ca #${current.id}. Thực tế: ${actualCash.toLocaleString('vi-VN')} VND · Thu phát sinh: +${otherIn.toLocaleString('vi-VN')} đ · Chi phát sinh: -${otherOut.toLocaleString('vi-VN')} đ (Lệch: ${difference.toLocaleString('vi-VN')} đ)`
      );
      return { success: true, shift: updatedShift };
    },

    addShiftTransaction: (type, amount, reason) => {
      const state = get();
      if (state.currentUser && !hasPermission('expense.manage')) {
        return {
          success: false,
          error: 'Tài khoản của bạn không có quyền lập phiếu thu/chi phát sinh trong ca (expense.manage).',
        };
      }
      const current = state.currentShift;
      if (current.isClosed) {
        return { success: false, error: 'Ca làm việc đang đóng. Hãy mở ca trước khi ghi nhận phiếu thu/chi.' };
      }
      const cleanAmount = Math.round(Number(amount) || 0);
      if (cleanAmount <= 0) {
        return { success: false, error: 'Số tiền phải lớn hơn 0 VND.' };
      }
      const cleanReason = reason.trim();
      if (!cleanReason) {
        return { success: false, error: 'Vui lòng nhập lý do thu/chi phát sinh.' };
      }

      const tx: ShiftTransaction = {
        id: `${type === 'thu' ? 'PT' : 'PC'}-${Date.now().toString().slice(-5)}`,
        type,
        amount: cleanAmount,
        reason: cleanReason,
        createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        createdBy: state.currentUser?.name || 'Thu ngân',
      };

      const updatedShift: Shift = {
        ...current,
        transactions: [tx, ...(current.transactions || [])],
      };

      syncState(
        {
          currentShift: updatedShift,
          shifts: state.shifts.map((s) => (s.id === current.id ? updatedShift : s)),
        },
        'SHIFT_CHANGED',
        {
          actionDescription: `${type === 'thu' ? 'Thu' : 'Chi'} phát sinh ca #${current.id}: ${cleanAmount.toLocaleString('vi-VN')} đ (${cleanReason})`,
        }
      );

      addAuditLog(
        type === 'thu' ? 'Lập phiếu thu phát sinh trong ca' : 'Lập phiếu chi phát sinh trong ca',
        'Ca',
        `Ca #${current.id}`,
        `${tx.id} · ${type === 'thu' ? 'Thu' : 'Chi'} ${cleanAmount.toLocaleString('vi-VN')} VND — Lý do: ${cleanReason}`
      );
      return { success: true, transaction: tx };
    },

    deleteShiftTransaction: (txId) => {
      const state = get();
      if (state.currentUser && !hasPermission('expense.manage')) {
        return {
          success: false,
          error: 'Tài khoản của bạn không có quyền xóa phiếu thu/chi phát sinh (expense.manage).',
        };
      }
      const current = state.currentShift;
      if (current.isClosed) {
        return { success: false, error: 'Không thể xóa phiếu thu/chi của ca đã đóng.' };
      }
      const target = (current.transactions || []).find((tx) => tx.id === txId);
      if (!target) {
        return { success: false, error: 'Không tìm thấy phiếu thu/chi cần xóa.' };
      }

      const updatedShift: Shift = {
        ...current,
        transactions: (current.transactions || []).filter((tx) => tx.id !== txId),
      };

      syncState(
        {
          currentShift: updatedShift,
          shifts: state.shifts.map((s) => (s.id === current.id ? updatedShift : s)),
        },
        'SHIFT_CHANGED',
        { actionDescription: `Xóa phiếu ${target.id} khỏi ca #${current.id}` }
      );

      addAuditLog(
        'Xóa phiếu thu/chi ca',
        'Ca',
        `Ca #${current.id}`,
        `Đã xóa phiếu ${target.id} (${target.type === 'thu' ? 'Thu' : 'Chi'} ${target.amount.toLocaleString('vi-VN')} VND — ${target.reason})`
      );
      return { success: true };
    },

    payOrder: (orderId, method, amountGiven) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasPermission('payment.settle')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền thu tiền / thanh toán (payment.settle).' };
      }
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng' };
      if (order.paymentStatus === 'Đã thanh toán') {
        return { success: false, error: 'Đơn hàng này đã được thanh toán trước đó.' };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      let change = 0;
      if (amountGiven && amountGiven > order.total) {
        change = amountGiven - order.total;
      }

      const member = findMemberByPhone(state.members, order.memberPhone);
      const earnedToCredit =
        member && !order.pointsEarnedCredited
          ? order.pointsEarned !== undefined
            ? order.pointsEarned
            : calculateOrderLoyaltyPricing({
                subtotal: order.subtotal,
                promoDiscount: order.discount,
                member,
                requestedPointsToUse: order.pointsUsed,
              }).pointsEarned
          : 0;
      const usedToDeductNow =
        member && !order.pointsUsedDeducted && order.pointsUsed > 0
          ? Math.min(order.pointsUsed, member.points)
          : 0;

      let memberUpdated = state.members;
      let upgradedTierNote = '';
      if (member && (earnedToCredit > 0 || usedToDeductNow > 0)) {
        memberUpdated = state.members.map((m) => {
          if (m.id !== member.id) return m;
          const afterDeduct = Math.max(0, m.points - usedToDeductNow);
          const newPoints = afterDeduct + earnedToCredit;
          const newTot = Math.max(m.totalAccumulatedPoints, m.points) + earnedToCredit;
          const newTier = getMemberTier(newTot);
          if (newTier !== m.tier) {
            upgradedTierNote = ` → Thăng hạng ${newTier}!`;
          }
          return {
            ...m,
            points: newPoints,
            totalAccumulatedPoints: newTot,
            tier: newTier,
          };
        });
      }

      const loyaltyPayNote = member
        ? ` | Hội viên ${member.name}: ${
            order.pointsUsed > 0 ? `đổi ${order.pointsUsed} điểm, ` : ''
          }tích lũy +${earnedToCredit} điểm${upgradedTierNote}`
        : '';

      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          paymentStatus: 'Đã thanh toán' as const,
          paymentMethod: method,
          paidAt: nowStr,
          cashGiven: amountGiven ?? o.total,
          cashChange: change,
          pointsEarned: o.pointsEarnedCredited ? o.pointsEarned : earnedToCredit,
          pointsUsedDeducted: o.pointsUsed > 0 ? true : o.pointsUsedDeducted,
          pointsEarnedCredited: member && earnedToCredit > 0 ? true : o.pointsEarnedCredited,
          history: [
            ...o.history,
            {
              id: `hist-${Date.now()}`,
              timestamp: nowStr,
              toStatus: 'Đã thanh toán',
              performer: state.currentUser?.name || 'Thu ngân',
              reason: `Thu tiền thành công bằng ${method}. Khách đưa ${amountGiven?.toLocaleString('vi-VN') || order.total.toLocaleString('vi-VN')} VND. Thối: ${change.toLocaleString('vi-VN')} VND.${loyaltyPayNote}`,
            },
          ],
        };
      });

      let updatedTables = state.tables;
      if (order.tableNumber && order.status === 'Hoàn tất') {
        updatedTables = state.tables.map((t) =>
          t.id === order.tableNumber && t.branchId === order.branchId
            ? { ...t, status: 'Trống' as const, currentOrderId: null }
            : t
        );
      }

      const paidOrderNotif: AppNotification = {
        id: `notif-paid-${orderId}-${Date.now()}`,
        type: 'order',
        title: `Đơn đã thanh toán – ${order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'}`,
        message: `Đơn #${orderId} (${order.total.toLocaleString('vi-VN')} đ · ${method}) vừa hoàn tất thanh toán. Nhân viên tiếp nhận & xử lý!`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        targetRoles: ['Thu ngân', 'Phục vụ', 'Pha chế'],
        branchId: order.branchId,
        orderId,
      };

      playBeep(784, 'sine', 0.2);
      syncState(
        {
          orders: updatedOrders,
          members: memberUpdated,
          tables: updatedTables,
          notifications: pruneExpiredNotifications([paidOrderNotif, ...state.notifications]),
        },
        'ORDER_PAID',
        { orderId, actionDescription: `Thanh toán thành công đơn ${orderId} (${method})` }
      );

      addAuditLog('Thanh toán đơn hàng', 'DonHang', orderId, `Thu tiền đơn ${orderId}: ${order.total.toLocaleString('vi-VN')} VND qua ${method}${loyaltyPayNote}`);
      return { success: true, change };
    },

    applyPromoToOrder: (orderId, code) => {
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn' };

      const promo = state.promotions.find((p) => p.code.toUpperCase() === code.trim().toUpperCase());
      if (!promo) return { success: false, error: 'Mã khuyến mãi không tồn tại.' };

      const refDate = order.shiftDate || state.currentShift.openedDate || getLocalTodayDateStr();
      const validCheck = isPromotionValidForBranch(promo, order.branchId, refDate);
      if (!validCheck.valid) {
        return { success: false, error: validCheck.reason || 'Mã khuyến mãi không hợp lệ.' };
      }
      if (order.subtotal < promo.minOrderValue) {
        return { success: false, error: `Đơn hàng tối thiểu ${promo.minOrderValue.toLocaleString('vi-VN')} VND để áp mã.` };
      }

      const discount = promo.type === 'pct' ? Math.round((order.subtotal * promo.value) / 100) : Math.min(promo.value, order.subtotal);
      const member = findMemberByPhone(state.members, order.memberPhone);
      const availableWithRefund = member
        ? { ...member, points: member.points + (order.pointsUsedDeducted ? order.pointsUsed : 0) }
        : null;
      const pricing = calculateOrderLoyaltyPricing({
        subtotal: order.subtotal,
        promoDiscount: discount,
        member: availableWithRefund,
        requestedPointsToUse: order.pointsUsed,
      });

      let updatedMembers = state.members;
      if (member && order.pointsUsedDeducted && pricing.pointsUsed !== order.pointsUsed) {
        const diff = order.pointsUsed - pricing.pointsUsed;
        updatedMembers = state.members.map((m) =>
          m.id === member.id ? { ...m, points: Math.max(0, m.points + diff) } : m
        );
      }

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              promoCode: promo.code,
              discount,
              memberTierDiscountPct: pricing.tierDiscountPct,
              memberTierDiscount: pricing.tierDiscount,
              pointsUsed: pricing.pointsUsed,
              total: pricing.total,
              pointsEarned: pricing.pointsEarned,
            }
          : o
      );

      syncState({ orders: updatedOrders, members: updatedMembers });
      return { success: true };
    },

    removePromoFromOrder: (orderId) => {
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return;
      const member = findMemberByPhone(state.members, order.memberPhone);
      const availableWithRefund = member
        ? { ...member, points: member.points + (order.pointsUsedDeducted ? order.pointsUsed : 0) }
        : null;
      const pricing = calculateOrderLoyaltyPricing({
        subtotal: order.subtotal,
        promoDiscount: 0,
        member: availableWithRefund,
        requestedPointsToUse: order.pointsUsed,
      });
      const updatedOrders = state.orders.map((o) => {
        if (o.id !== orderId) return o;
        return {
          ...o,
          promoCode: undefined,
          discount: 0,
          memberTierDiscountPct: pricing.tierDiscountPct,
          memberTierDiscount: pricing.tierDiscount,
          total: pricing.total,
          pointsEarned: pricing.pointsEarned,
        };
      });
      syncState({ orders: updatedOrders });
    },

    applyMemberPoints: (orderId, points) => {
      syncLatestStockFromStorage();
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order || !order.memberPhone) return { success: false, error: 'Chưa gắn hội viên vào đơn' };
      if (order.paymentStatus === 'Đã thanh toán') {
        return { success: false, error: 'Đơn đã thanh toán, không thể thay đổi điểm quy đổi.' };
      }

      const member = findMemberByPhone(state.members, order.memberPhone);
      if (!member) return { success: false, error: 'Không tìm thấy hội viên' };

      const effectiveMemberPoints = member.points + (order.pointsUsedDeducted ? order.pointsUsed : 0);
      const effectiveMember = { ...member, points: effectiveMemberPoints };
      const preview = calculateOrderLoyaltyPricing({
        subtotal: order.subtotal,
        promoDiscount: order.discount,
        member: effectiveMember,
        requestedPointsToUse: points,
      });

      if (points < 0 || points > preview.maxRedeemablePoints) {
        return {
          success: false,
          error: `Số điểm hợp lệ từ 0 đến ${preview.maxRedeemablePoints} điểm (tối đa 50% giá trị đơn).`,
        };
      }

      const updatedMembers = state.members.map((m) =>
        m.id === member.id
          ? { ...m, points: Math.max(0, effectiveMemberPoints - preview.pointsUsed) }
          : m
      );

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              memberTier: member.tier,
              memberTierDiscountPct: preview.tierDiscountPct,
              memberTierDiscount: preview.tierDiscount,
              pointsUsed: preview.pointsUsed,
              pointsUsedDeducted: preview.pointsUsed > 0,
              total: preview.total,
              pointsEarned: preview.pointsEarned,
            }
          : o
      );

      syncState({ orders: updatedOrders, members: updatedMembers });
      return { success: true };
    },

    attachMemberToOrder: (orderId, phone, pointsToUse = 0) => {
      syncLatestStockFromStorage();
      const state = get();
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { success: false, error: 'Không tìm thấy đơn hàng.' };
      if (order.paymentStatus === 'Đã thanh toán') {
        return { success: false, error: 'Đơn hàng đã thanh toán, không thể thay đổi hội viên.' };
      }

      const cleanPhone = normalizePhone(phone);
      const nextMember = cleanPhone ? findMemberByPhone(state.members, cleanPhone) : undefined;
      if (cleanPhone && !nextMember) {
        return { success: false, error: 'Không tìm thấy hội viên với số điện thoại này.' };
      }

      // Refund previously reserved points to previous member (if any)
      let workingMembers = state.members;
      if (order.memberPhone && order.pointsUsedDeducted && order.pointsUsed > 0) {
        const prevClean = normalizePhone(order.memberPhone);
        workingMembers = workingMembers.map((m) =>
          normalizePhone(m.phone) === prevClean
            ? { ...m, points: m.points + order.pointsUsed }
            : m
        );
      }

      const freshNextMember = nextMember
        ? workingMembers.find((m) => m.id === nextMember.id)
        : undefined;

      const pricing = calculateOrderLoyaltyPricing({
        subtotal: order.subtotal,
        promoDiscount: order.discount,
        member: freshNextMember || null,
        requestedPointsToUse: freshNextMember ? pointsToUse : 0,
      });

      if (freshNextMember && pricing.pointsUsed > 0) {
        workingMembers = workingMembers.map((m) =>
          m.id === freshNextMember.id
            ? { ...m, points: Math.max(0, m.points - pricing.pointsUsed) }
            : m
        );
      }

      const updatedOrders = state.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              memberPhone: freshNextMember?.phone,
              memberName: freshNextMember?.name,
              memberTier: freshNextMember?.tier,
              memberTierDiscountPct: pricing.tierDiscountPct,
              memberTierDiscount: pricing.tierDiscount,
              pointsUsed: pricing.pointsUsed,
              pointsUsedDeducted: Boolean(freshNextMember && pricing.pointsUsed > 0),
              total: pricing.total,
              pointsEarned: pricing.pointsEarned,
            }
          : o
      );

      syncState({ orders: updatedOrders, members: workingMembers });
      return { success: true };
    },

    registerMember: (name, phone, email) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasPermission('member.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền quản lý hội viên (member.manage).' };
      }
      if (state.currentShift.isClosed) {
        return { success: false, error: SHIFT_CLOSED_ERROR };
      }
      const cleanPhone = normalizePhone(phone);
      const existing = state.members.find((m) => m.phone === cleanPhone);
      if (existing) {
        return { success: false, error: `Số điện thoại đã có hồ sơ thành viên: ${existing.name} (${existing.tier})` };
      }

      const newMember: Member = {
        id: `mem-${Date.now()}`,
        name: name.trim(),
        phone: cleanPhone,
        email: email?.trim(),
        tier: 'Thành viên',
        points: 0,
        totalAccumulatedPoints: 0,
        createdAt: new Date().toISOString().split('T')[0],
      };

      syncState({ members: [newMember, ...state.members] });
      addAuditLog('Đăng ký hội viên', 'ThanhVien', newMember.id, `Đăng ký hội viên mới ${name} (${cleanPhone})`);
      return { success: true, member: newMember };
    },

    // B2, B3, B5: Quản lý tài khoản nhân viên với kiểm tra quyền RBAC thực tế
    addStaff: async (name, role, phone, branchId) => {
      const state = get();
      const currentUser = state.currentUser;

      if (!currentUser || !hasAnyPermission(['staff.manage', 'staff.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền tạo tài khoản nhân sự (staff.manage / staff.all).' };
      }

      // B2 & B5: Cửa hàng trưởng chỉ được tạo Thu ngân, Phục vụ, Pha chế, Nhân viên kho thuộc chi nhánh của mình
      if (currentUser.role === 'Cửa hàng trưởng') {
        if (getRoleLevel(role) >= 2 || branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
      }

      const tempPassword = `NP@${Math.floor(1000 + Math.random() * 9000)}`;
      const salt = generateSalt(16);
      const passwordHash = await hashPassword(tempPassword, salt);
      const cleanUsername =
        name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 90 + 10);

      const newStaff: NhanVien = {
        id: `st-${Date.now()}`,
        branchId: role === 'Quản trị viên' ? 'ALL' : branchId,
        username: cleanUsername,
        name: name.trim(),
        role,
        phone,
        passwordHash,
        salt,
        isLocked: false,
        failedAttempts: 0,
        mustChangePassword: true,
        createdAt: new Date().toISOString().split('T')[0],
      };

      syncState({ staffList: [...state.staffList, newStaff] });
      addAuditLog(
        'Tạo tài khoản nhân viên',
        'NhanVien',
        newStaff.id,
        `Tạo tài khoản ${cleanUsername} (${name} - ${role}) tại chi nhánh ${newStaff.branchId}`
      );
      return { success: true, tempPassword };
    },

    updateStaff: (staffId, updates) => {
      const state = get();
      const currentUser = state.currentUser;
      const target = state.staffList.find((s) => s.id === staffId);

      if (!currentUser || !target || !hasAnyPermission(['staff.manage', 'staff.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền cập nhật nhân sự (staff.manage / staff.all).' };
      }

      // B2 & B5: Cửa hàng trưởng chỉ được sửa nhân viên cấp 1 thuộc chi nhánh của mình, không được nâng lên CHT/QTV
      if (currentUser.role === 'Cửa hàng trưởng') {
        if (getRoleLevel(target.role) >= 2 || target.branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
        if (updates.role && getRoleLevel(updates.role) >= 2) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
        if (updates.branchId && updates.branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
      }

      // B3: Quản trị viên không được hạ quyền Quản trị viên cuối cùng
      if (currentUser.role === 'Quản trị viên' && target.role === 'Quản trị viên' && updates.role && updates.role !== 'Quản trị viên') {
        const activeAdmins = state.staffList.filter((s) => s.role === 'Quản trị viên' && !s.isLocked);
        if (activeAdmins.length <= 1) {
          return { success: false, error: 'Không thể hạ quyền Quản trị viên cuối cùng của hệ thống' };
        }
      }

      const updatedStaff = state.staffList.map((s) =>
        s.id === staffId
          ? {
              ...s,
              name: updates.name !== undefined ? updates.name.trim() : s.name,
              phone: updates.phone !== undefined ? updates.phone.trim() : s.phone,
              role: updates.role !== undefined ? updates.role : s.role,
              branchId: updates.role === 'Quản trị viên' ? 'ALL' : updates.branchId !== undefined ? updates.branchId : s.branchId,
            }
          : s
      );

      syncState({ staffList: updatedStaff });
      addAuditLog(
        'Cập nhật thông tin tài khoản',
        'NhanVien',
        target.id,
        `Cập nhật tài khoản ${target.username} (${target.name})`
      );
      return { success: true };
    },

    toggleStaffLock: (staffId) => {
      const state = get();
      const currentUser = state.currentUser;
      const target = state.staffList.find((s) => s.id === staffId);

      if (!currentUser || !target || !hasAnyPermission(['staff.manage', 'staff.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền khóa/mở khóa tài khoản (staff.manage / staff.all).' };
      }

      // B3: Không tự khóa tài khoản của chính mình
      if (currentUser.id === target.id) {
        return { success: false, error: 'Không thể tự khóa tài khoản của chính mình' };
      }

      // B2 & B5: CHT không được khóa/mở khóa Quản trị viên, CHT khác hoặc nhân viên chi nhánh khác
      if (currentUser.role === 'Cửa hàng trưởng') {
        if (getRoleLevel(target.role) >= 2 || target.branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
      }

      // B3: Không khóa Quản trị viên cuối cùng
      if (!target.isLocked && target.role === 'Quản trị viên') {
        const activeAdmins = state.staffList.filter((s) => s.role === 'Quản trị viên' && !s.isLocked);
        if (activeAdmins.length <= 1) {
          return { success: false, error: 'Không thể khóa Quản trị viên cuối cùng của hệ thống' };
        }
      }

      const updated = state.staffList.map((s) =>
        s.id === staffId ? { ...s, isLocked: !s.isLocked, failedAttempts: s.isLocked ? 0 : s.failedAttempts } : s
      );
      syncState({ staffList: updated });
      addAuditLog(
        target.isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
        'NhanVien',
        target.id,
        `${target.isLocked ? 'Mở khóa' : 'Khóa'} tài khoản ${target.username} (${target.name})`
      );
      return { success: true };
    },

    resetStaffPassword: async (staffId) => {
      const state = get();
      const currentUser = state.currentUser;
      const target = state.staffList.find((s) => s.id === staffId);

      if (!currentUser || !target || !hasAnyPermission(['staff.manage', 'staff.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền đặt lại mật khẩu (staff.manage / staff.all).' };
      }

      // B2 & B5: CHT không được đặt lại mật khẩu của QTV, CHT khác hoặc nhân viên chi nhánh khác
      if (currentUser.role === 'Cửa hàng trưởng') {
        if (getRoleLevel(target.role) >= 2 || target.branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
      }

      const tempPassword = `NP@${Math.floor(1000 + Math.random() * 9000)}`;
      const newSalt = generateSalt(16);
      const newHash = await hashPassword(tempPassword, newSalt);

      const updated = state.staffList.map((s) =>
        s.id === staffId
          ? { ...s, passwordHash: newHash, salt: newSalt, mustChangePassword: true, isLocked: false, failedAttempts: 0 }
          : s
      );

      syncState({ staffList: updated });
      addAuditLog('Đặt lại mật khẩu', 'NhanVien', target.id, `Đặt lại mật khẩu tạm cho tài khoản ${target.username} (${target.name})`);
      return { success: true, tempPassword };
    },

    deleteStaff: (staffId) => {
      const state = get();
      const currentUser = state.currentUser;
      const target = state.staffList.find((s) => s.id === staffId);

      if (!currentUser || !target || !hasAnyPermission(['staff.manage', 'staff.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền xóa nhân sự (staff.manage / staff.all).' };
      }

      // B3: Không tự xóa tài khoản của chính mình
      if (currentUser.id === target.id) {
        return { success: false, error: 'Không thể tự xóa tài khoản của chính mình' };
      }

      // B2 & B5: CHT chỉ được thao tác trên nhân viên cấp 1 thuộc chi nhánh của mình
      if (currentUser.role === 'Cửa hàng trưởng') {
        if (getRoleLevel(target.role) >= 2 || target.branchId !== currentUser.branchId) {
          return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
        }
      }

      // B3: Không xóa Quản trị viên cuối cùng
      if (target.role === 'Quản trị viên') {
        const admins = state.staffList.filter((s) => s.role === 'Quản trị viên');
        if (admins.length <= 1) {
          return { success: false, error: 'Không thể xóa Quản trị viên cuối cùng của hệ thống' };
        }
      }

      const updated = state.staffList.filter((s) => s.id !== staffId);
      syncState({ staffList: updated });
      addAuditLog('Xóa tài khoản nhân viên', 'NhanVien', target.id, `Xóa tài khoản ${target.username} (${target.name} - ${target.role})`);
      return { success: true };
    },

    receiveStockLot: (ingredientId, quantity, unitPrice, expiryDate, supplierName, shiftLabel) => {
      syncLatestStockFromStorage();
      const state = get();
      if (!state.currentUser) {
        return { success: false, error: 'Vui lòng đăng nhập để thực hiện thao tác nhập kho.' };
      }
      if (!hasAnyPermission(['warehouse.import', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền nhập kho (warehouse.import).' };
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { success: false, error: 'Số lượng nhập kho phải lớn hơn 0.' };
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return { success: false, error: 'Đơn giá nhập kho không được âm.' };
      }
      const ing = state.ingredients.find((i) => i.id === ingredientId);
      if (!ing) {
        return { success: false, error: 'Không tìm thấy nguyên liệu cần nhập kho.' };
      }
      const effectiveExpiry = ing.isDailyConsumable ? null : expiryDate;
      // Nghiệp vụ kho (nhập hàng, kiểm kê, xuất hủy) hoạt động độc lập, không phụ thuộc Thu ngân đã mở ca bán hàng hay chưa.
      // CRITICAL ENFORCEMENT: Nhân viên kho (role level < 2) KHÔNG được tự ý cộng thẳng vào tồn kho
      // mà bắt buộc phải qua bước Chờ Cửa hàng trưởng phê duyệt (requestStockImportApproval)!
      if (getRoleLevel(state.currentUser.role) < 2) {
        const res = get().requestStockImportApproval(
          ingredientId,
          quantity,
          unitPrice,
          effectiveExpiry,
          supplierName,
          shiftLabel
        );
        return { success: res.success, error: res.error };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = getLocalTodayDateStr();

      const actualBefore = getActualStock(ingredientId);
      const reservedBefore = getReservedStock(ingredientId);
      const availableBefore = Math.max(0, actualBefore - reservedBefore);

      const lotId = generateUniqueCode('LOT-', state.lots.map((l) => l.id));
      const resolvedShift =
        shiftLabel || (new Date().getHours() < 14 ? 'Ca Sáng' : 'Ca Chiều');
      const newLot: IngredientLot = {
        id: lotId,
        ingredientId,
        quantity,
        remaining: quantity,
        receivedDate: todayStr,
        expiryDate: effectiveExpiry,
        unitPrice,
        supplierName: supplierName || 'Nhà cung cấp',
        shiftLabel: resolvedShift,
      };

      const updatedLots = [newLot, ...state.lots];
      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots, {
        ingredientId,
        unitPrice,
      });
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId
      );

      const tongChiPhi = Math.max(0, quantity * unitPrice);
      const voucherId = generateUniqueCode('NK', state.stockVouchers.map((v) => v.id));
      const newVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Nhập kho',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser?.name || 'Cửa hàng trưởng',
        supplierName: supplierName || 'Nhà cung cấp',
        reason: `Nhập kho trực tiếp (${resolvedShift}) – Lô ${lotId} (+${quantity.toLocaleString('vi-VN')} ${ing.unit} × ${unitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} đ)`,
        lines: [{ ingredientId, quantity, unitPrice, lotsUsed: [{ lotId, quantity }] }],
        tongChiPhi,
        status: 'Đã nhập',
      };

      const actualAfter = updatedIngredients.find((i) => i.id === ingredientId)?.currentStock ?? actualBefore + quantity;
      const availableAfter = Math.max(0, actualAfter - reservedBefore);

      const ledgerEntry: SoKhoEntry = {
        id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: nowStr,
        type: 'Nhập kho',
        voucherId,
        ingredientId,
        ingredientName: ing.name,
        unit: ing.unit,
        deltaActual: quantity,
        deltaReserved: 0,
        deltaAvailable: availableAfter - availableBefore,
        actualBefore,
        actualAfter,
        reservedBefore,
        reservedAfter: reservedBefore,
        availableBefore,
        availableAfter,
        performer: state.currentUser?.name || 'Cửa hàng trưởng',
        note: `Nhập kho lô mới ${lotId} (${resolvedShift}) từ ${supplierName || 'Nhà cung cấp'} (Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ)`,
      };

      const directBranchName =
        state.branches.find((b) => b.id === state.activeBranchId)?.name || state.activeBranchId;

      const managerStockNotif: AppNotification = {
        id: `notif-dir-imp-${Date.now()}`,
        type: 'success',
        title: `Đã nhập kho phiếu ${voucherId}`,
        message: `${state.currentUser?.name || 'Cửa hàng trưởng'} đã nhập +${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (Lô ${lotId}, ${resolvedShift}, tổng ${tongChiPhi.toLocaleString('vi-VN')} đ).`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: [],
        dismissedBy: [],
        targetRoles: ['Cửa hàng trưởng', 'Nhân viên kho'],
        branchId: state.activeBranchId,
        voucherId,
      };

      const adminDirectNotif: AppNotification = {
        id: `notif-admin-dir-imp-${Date.now() + 1}`,
        type: 'success',
        title: `Nhập nguyên liệu kho – ${directBranchName}`,
        message: `Tại cơ sở ${directBranchName} đã nhập nguyên liệu kho ${ing.name} (+${quantity.toLocaleString('vi-VN')} ${ing.unit}, tổng ${tongChiPhi.toLocaleString('vi-VN')} đ).`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: [],
        dismissedBy: [],
        targetRoles: ['Quản trị viên'],
        branchId: state.activeBranchId,
        voucherId,
      };

      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          stockVouchers: [newVoucher, ...state.stockVouchers],
          stockLedger: [ledgerEntry, ...state.stockLedger],
          alerts: updatedAlerts,
          notifications: pruneExpiredNotifications([managerStockNotif, adminDirectNotif, ...state.notifications]),
        },
        'STOCK_RECEIVED',
        { actionDescription: `Nhập kho lô ${lotId} - Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ` }
      );

      addAuditLog(
        'Nhập kho',
        'PhieuNhapKho',
        voucherId,
        `Nhập lô ${lotId} (${resolvedShift}): +${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} × ${unitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} VND`
      );
      return { success: true };
    },

    requestStockImportApproval: (ingredientId, quantity, unitPrice, expiryDate, supplierName, shiftLabel) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasAnyPermission(['warehouse.import', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền đề xuất nhập kho (warehouse.import).' };
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { success: false, error: 'Số lượng nhập kho phải lớn hơn 0.' };
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return { success: false, error: 'Đơn giá nhập kho không được âm.' };
      }
      const ing = state.ingredients.find((i) => i.id === ingredientId);
      if (!ing) {
        return { success: false, error: 'Không tìm thấy nguyên liệu cần lập phiếu nhập.' };
      }
      const effectiveExpiry = ing.isDailyConsumable ? null : expiryDate;
      const resolvedShift =
        shiftLabel || (new Date().getHours() < 14 ? 'Ca Sáng' : 'Ca Chiều');
      // Nhân viên kho vẫn lập và gửi phiếu nhập kho chờ duyệt bình thường kể cả khi Thu ngân chưa mở ca
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = getLocalTodayDateStr();
      const tongChiPhi = Math.max(0, quantity * unitPrice);
      const submitterLabel = state.currentUser
        ? `${state.currentUser.name} (${state.currentUser.role})`
        : 'Nhân viên kho';

      const voucherId = generateUniqueCode('NK', state.stockVouchers.map((v) => v.id));
      const pendingVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Nhập kho',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser?.name || 'Nhân viên kho',
        supplierName: supplierName || 'Nhà cung cấp',
        reason: `Phiếu nhập kho (${resolvedShift}) chờ Cửa hàng trưởng duyệt (${quantity.toLocaleString('vi-VN')} ${ing.unit} × ${unitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} đ) – Chưa cộng tồn kho`,
        lines: [{ ingredientId, quantity, unitPrice, lotsUsed: [] }],
        tongChiPhi,
        status: 'Chờ duyệt',
      };

      const reqId = generateUniqueCode('REQ-', state.approvals.map((a) => a.id));
      const approvalReq: ApprovalRequest = {
        id: reqId,
        branchId: state.activeBranchId,
        type: 'Nhập kho',
        title: `Duyệt phiếu nhập kho ${voucherId} (${ing.name})`,
        description: `${submitterLabel} lập phiếu ${voucherId} (${resolvedShift}) – Nhập ${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} × ${unitPrice.toLocaleString('vi-VN')} đ = ${tongChiPhi.toLocaleString('vi-VN')} VND từ ${supplierName || 'Nhà cung cấp'} (${ing.isDailyConsumable ? 'Tiêu hao theo ca/ngày' : `HSD: ${effectiveExpiry || 'Không có'}`}).`,
        submittedBy: submitterLabel,
        submittedAt: nowStr,
        status: 'Chờ duyệt',
        meta: {
          voucherId,
          ingredientId,
          quantity,
          unitPrice,
          tongChiPhi,
          expiryDate: effectiveExpiry,
          supplierName: supplierName || 'Nhà cung cấp',
          shiftLabel: resolvedShift,
        },
      };

      const importNotif: AppNotification = {
        id: `notif-imp-${Date.now()}`,
        type: 'alert',
        title: `Chờ duyệt phiếu nhập kho ${voucherId}`,
        message: `${submitterLabel} vừa gửi phiếu nhập ${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (${tongChiPhi.toLocaleString('vi-VN')} đ). Cửa hàng trưởng vui lòng kiểm tra và phê duyệt!`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: [],
        dismissedBy: [],
        targetRoles: ['Cửa hàng trưởng', 'Nhân viên kho'],
        branchId: state.activeBranchId,
        voucherId,
        requestId: reqId,
      };

      const importAlert: CanhBao = {
        id: `alt-imp-${Date.now()}`,
        branchId: state.activeBranchId,
        type: 'nhap_kho_cho_duyet',
        title: `Yêu cầu phê duyệt phiếu nhập kho ${voucherId} (${ing.name})`,
        message: `${submitterLabel} đề xuất nhập ${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ). Lô hàng đang ở trạng thái Chờ duyệt, chưa cộng vào tồn kho.`,
        timestamp: nowStr,
        isRead: false,
      };

      syncState(
        {
          stockVouchers: [pendingVoucher, ...state.stockVouchers],
          approvals: [approvalReq, ...state.approvals],
          notifications: pruneExpiredNotifications([importNotif, ...state.notifications]),
          alerts: [importAlert, ...state.alerts],
        },
        'STATE_SYNC',
        { actionDescription: `Gửi yêu cầu phê duyệt phiếu nhập kho ${voucherId}` }
      );

      addAuditLog(
        'Đề xuất nhập kho chờ duyệt',
        'PhieuNhapKho',
        voucherId,
        `Gửi yêu cầu phê duyệt phiếu nhập ${voucherId} (${reqId}): ${quantity.toLocaleString('vi-VN')} ${ing.unit} ${ing.name} (Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} VND) – Chờ Cửa hàng trưởng duyệt`
      );
      return { success: true, voucherId };
    },

    // Nhập nhanh Đá viên theo ca / ngày (20–50 kg hoặc số lượng tùy chỉnh, không theo dõi HSD)
    receiveDailyIceShift: (kgQuantity, shiftLabel, supplierName, unitPricePerKg) => {
      syncLatestStockFromStorage();
      const state = get();
      if (!state.currentUser) {
        return { success: false, error: 'Vui lòng đăng nhập để ghi nhận nhập đá theo ca.' };
      }
      if (!hasAnyPermission(['warehouse.import', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền nhập kho đá viên (warehouse.import).' };
      }
      if (!Number.isFinite(kgQuantity) || kgQuantity <= 0) {
        return { success: false, error: 'Số lượng đá nhập (kg) phải lớn hơn 0.' };
      }
      const ing = state.ingredients.find((i) => i.id === 'ing-ice');
      if (!ing) {
        return { success: false, error: 'Không tìm thấy mặt hàng Đá viên trong kho.' };
      }

      const gramQty = Math.round(kgQuantity * 1000);
      const unitPricePerGram =
        typeof unitPricePerKg === 'number' && unitPricePerKg >= 0
          ? unitPricePerKg / 1000
          : ing.costPrice || 3;
      const tongChiPhi = Math.round(gramQty * unitPricePerGram);
      const resolvedShift = (shiftLabel || '').trim() || 'Ca Sáng';
      const resolvedSupplier = (supplierName || '').trim() || 'Đá sạch Thiên Hà';
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = getLocalTodayDateStr();

      const actualBefore = getActualStock('ing-ice');
      const reservedBefore = getReservedStock('ing-ice');
      const availableBefore = Math.max(0, actualBefore - reservedBefore);

      const lotId = generateUniqueCode('LOT-ICE-', state.lots.map((l) => l.id));
      const newLot: IngredientLot = {
        id: lotId,
        ingredientId: 'ing-ice',
        quantity: gramQty,
        remaining: gramQty,
        receivedDate: todayStr,
        expiryDate: null,
        unitPrice: unitPricePerGram,
        supplierName: resolvedSupplier,
        shiftLabel: resolvedShift,
        note: `Nhập đá viên theo ca (${kgQuantity} kg · ${resolvedShift})`,
      };

      const updatedLots = [newLot, ...state.lots];
      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId
      );

      const voucherId = generateUniqueCode('NK', state.stockVouchers.map((v) => v.id));
      const newVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Nhập kho',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser.name,
        supplierName: resolvedSupplier,
        reason: `Nhập đá viên theo ca/ngày (${resolvedShift}): +${kgQuantity} kg (${gramQty.toLocaleString('vi-VN')} g) – ${tongChiPhi.toLocaleString('vi-VN')} đ`,
        lines: [{ ingredientId: 'ing-ice', quantity: gramQty, unitPrice: unitPricePerGram, lotsUsed: [{ lotId, quantity: gramQty }] }],
        tongChiPhi,
        status: 'Đã nhập',
      };

      const actualAfter = updatedIngredients.find((i) => i.id === 'ing-ice')?.currentStock ?? actualBefore + gramQty;
      const availableAfter = Math.max(0, actualAfter - reservedBefore);

      const ledgerEntry: SoKhoEntry = {
        id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: nowStr,
        type: 'Nhập kho',
        voucherId,
        ingredientId: 'ing-ice',
        ingredientName: ing.name,
        unit: ing.unit,
        deltaActual: gramQty,
        deltaReserved: 0,
        deltaAvailable: availableAfter - availableBefore,
        actualBefore,
        actualAfter,
        reservedBefore,
        reservedAfter: reservedBefore,
        availableBefore,
        availableAfter,
        performer: state.currentUser.name,
        note: `Nhập đá theo ca (${resolvedShift}): +${kgQuantity} kg từ ${resolvedSupplier}`,
      };

      const iceNotif: AppNotification = {
        id: `notif-ice-${Date.now()}`,
        type: 'success',
        title: `Đã nhập đá viên ${resolvedShift} (+${kgQuantity} kg)`,
        message: `${state.currentUser.name} đã nhập +${kgQuantity} kg đá viên (${lotId}, ${resolvedSupplier}) cho ${resolvedShift}.`,
        timestamp: nowStr,
        createdAtMs: Date.now(),
        isRead: false,
        readBy: [],
        dismissedBy: [],
        targetRoles: ['Nhân viên kho', 'Cửa hàng trưởng'],
        branchId: state.activeBranchId,
        voucherId,
      };

      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          stockVouchers: [newVoucher, ...state.stockVouchers],
          stockLedger: [ledgerEntry, ...state.stockLedger],
          alerts: updatedAlerts,
          notifications: pruneExpiredNotifications([iceNotif, ...state.notifications]),
        },
        'STOCK_RECEIVED',
        { actionDescription: `Nhập đá ${resolvedShift}: +${kgQuantity} kg (${lotId})` }
      );

      addAuditLog(
        'Nhập đá theo ca/ngày',
        'PhieuNhapKho',
        voucherId,
        `Nhập đá viên ${resolvedShift} (${lotId}): +${kgQuantity} kg (${gramQty.toLocaleString('vi-VN')} g) từ ${resolvedSupplier} (${tongChiPhi.toLocaleString('vi-VN')} đ)`
      );

      return { success: true, lotId };
    },

    createScrapVoucher: (lotId, quantity, reason) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasAnyPermission(['warehouse.scrap', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền xuất hủy nguyên liệu (warehouse.scrap).' };
      }
      // Nhân viên kho vẫn xuất hủy lô nguyên liệu hỏng/hết hạn bình thường khi Thu ngân chưa mở ca
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return { success: false, error: 'Số lượng xuất hủy phải lớn hơn 0.' };
      }
      const lot = state.lots.find((l) => l.id === lotId);
      if (!lot || lot.remaining <= 0) {
        return { success: false, error: 'Lô này đã hết tồn hoặc đã được xuất hủy.' };
      }
      if (lot.remaining < quantity) {
        return { success: false, error: 'Số lượng hủy vượt quá tồn còn lại của lô.' };
      }

      const isExpired = isLotExpired(lot, state.ingredients);
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = getLocalTodayDateStr();
      const ing = state.ingredients.find((i) => i.id === lot.ingredientId);
      const actualBefore = getActualStock(lot.ingredientId);
      const reservedBefore = getReservedStock(lot.ingredientId);
      const availableBefore = Math.max(0, actualBefore - reservedBefore);
      const voucherId = generateUniqueCode('XK-HUY-', state.stockVouchers.map((v) => v.id));
      const lossValue = Math.round(quantity * lot.unitPrice);

      const updatedLots = state.lots.map((l) => {
        if (l.id !== lotId) return l;
        const nextRem = Math.max(0, l.remaining - quantity);
        return {
          ...l,
          remaining: nextRem,
          ...(isExpired
            ? {
                expiredDisposedQty: (l.expiredDisposedQty || 0) + quantity,
                disposedAt: `${todayStr} ${nowStr}`,
                disposedVoucherId: voucherId,
              }
            : {}),
        };
      });
      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId,
        undefined,
        state.systemConfig?.expiryWarningDays
      );

      const newVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Hủy nguyên liệu',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser?.name || 'Nhân viên kho',
        supplierName: lot.supplierName,
        reason: `Hủy lô ${lotId}: ${reason}`,
        lines: [
          {
            ingredientId: lot.ingredientId,
            quantity,
            unitPrice: lot.unitPrice,
            expiryDate: lot.expiryDate,
            lotsUsed: [{ lotId, quantity }],
          },
        ],
        tongChiPhi: lossValue,
        status: isExpired ? 'Đã xuất hủy' : 'Đã xuất',
      };

      const actualAfter = isExpired ? actualBefore : Math.max(0, actualBefore - quantity);
      const availableAfter = Math.max(0, actualAfter - reservedBefore);

      const ledgerEntry: SoKhoEntry = {
        id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: nowStr,
        type: isExpired ? 'Xuất hủy (Hết hạn)' : 'Xuất hủy',
        voucherId,
        ingredientId: lot.ingredientId,
        ingredientName: ing ? ing.name : lot.ingredientId,
        unit: ing ? ing.unit : '',
        deltaActual: -quantity,
        deltaReserved: 0,
        deltaAvailable: availableAfter - availableBefore,
        actualBefore,
        actualAfter,
        reservedBefore,
        reservedAfter: reservedBefore,
        availableBefore,
        availableAfter,
        performer: state.currentUser?.name || 'Nhân viên kho',
        note: `Xuất hủy từ lô ${lotId}: ${reason}`,
      };

      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          stockVouchers: [newVoucher, ...state.stockVouchers],
          stockLedger: [ledgerEntry, ...state.stockLedger],
          alerts: updatedAlerts,
        },
        'STOCK_SCRAPPED',
        { actionDescription: `Xuất hủy nguyên liệu lô ${lotId} (${voucherId})` }
      );

      addAuditLog(
        'Xuất hủy kho',
        'PhieuXuatKho',
        voucherId,
        `Xuất hủy ${quantity.toLocaleString('vi-VN')} ${ing?.unit || ''} ${ing?.name || lot.ingredientId} từ lô ${lotId} (Hao hụt: ${lossValue.toLocaleString('vi-VN')} đ). Lý do: ${reason}`
      );
      return { success: true };
    },

    createExpiredDisposalVoucher: (lotIds, note) => {
      syncLatestStockFromStorage();
      const state = get();
      if (state.currentUser && !hasAnyPermission(['warehouse.scrap', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền lập phiếu xuất hủy hàng hết hạn (warehouse.scrap).' };
      }
      const targetIdSet = new Set(lotIds);
      const targetLots = state.lots.filter(
        (l) => targetIdSet.has(l.id) && l.remaining > 0 && isLotExpired(l, state.ingredients)
      );

      if (targetLots.length === 0) {
        return {
          success: false,
          error: 'Không tìm thấy lô nguyên liệu hết hạn nào đang chờ xuất hủy để lập phiếu.',
        };
      }

      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const todayStr = getLocalTodayDateStr();
      const nowMs = Date.now();
      const performerName = state.currentUser?.name || 'Nhân viên kho';
      const voucherId = generateUniqueCode('XK-HUY-', state.stockVouchers.map((v) => v.id));

      let totalCost = 0;
      const voucherLines: StockVoucher['lines'] = [];
      const newLedgerEntries: SoKhoEntry[] = [];
      const disposedSummaryParts: string[] = [];
      const disposedMap = new Map<string, number>();

      for (let idx = 0; idx < targetLots.length; idx++) {
        const lot = targetLots[idx];
        const disposedQty = lot.remaining;
        const lineCost = Math.round(disposedQty * lot.unitPrice);
        totalCost += lineCost;
        disposedMap.set(lot.id, disposedQty);

        const ing = state.ingredients.find((i) => i.id === lot.ingredientId);
        const ingName = ing?.name || lot.ingredientId;
        const unit = ing?.unit || '';

        voucherLines.push({
          ingredientId: lot.ingredientId,
          quantity: disposedQty,
          unitPrice: lot.unitPrice,
          expiryDate: lot.expiryDate,
          lotsUsed: [{ lotId: lot.id, quantity: disposedQty }],
        });

        disposedSummaryParts.push(
          `${lot.id} (${ingName}: ${disposedQty.toLocaleString('vi-VN')} ${unit}, HSD ${lot.expiryDate})`
        );

        const validActual = getActualStock(lot.ingredientId);
        const reserved = getReservedStock(lot.ingredientId);
        const validAvail = Math.max(0, validActual - reserved);

        newLedgerEntries.push({
          id: `SK-HUY-${lot.id}-${nowMs}-${idx}`,
          timestamp: nowStr,
          type: 'Xuất hủy (Hết hạn)',
          voucherId,
          ingredientId: lot.ingredientId,
          ingredientName: ingName,
          unit,
          deltaActual: -disposedQty,
          deltaReserved: 0,
          deltaAvailable: 0,
          actualBefore: validActual,
          actualAfter: validActual,
          reservedBefore: reserved,
          reservedAfter: reserved,
          availableBefore: validAvail,
          availableAfter: validAvail,
          performer: performerName,
          note: `Xuất hủy hàng hết hạn — Lô ${lot.id} (HSD ${lot.expiryDate}) • Hao hụt ${lineCost.toLocaleString('vi-VN')} đ${note?.trim() ? ` • ${note.trim()}` : ''}`,
        });
      }

      const updatedLots = state.lots.map((l) => {
        const dQty = disposedMap.get(l.id);
        if (!dQty) return l;
        return {
          ...l,
          remaining: 0,
          expiredDisposedQty: (l.expiredDisposedQty || 0) + dQty,
          disposedAt: `${todayStr} ${nowStr}`,
          disposedVoucherId: voucherId,
        };
      });

      const trimmedNote = (note || '').trim();
      const newVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Hủy nguyên liệu',
        timestamp: nowStr,
        date: todayStr,
        performer: performerName,
        supplierName:
          targetLots.length === 1 ? targetLots[0].supplierName : `${targetLots.length} lô quá hạn`,
        reason: trimmedNote
          ? `Xuất hủy nguyên liệu hết hạn sử dụng — ${trimmedNote}`
          : 'Xuất hủy nguyên liệu hết hạn sử dụng',
        lines: voucherLines,
        tongChiPhi: totalCost,
        status: 'Đã xuất hủy',
      };

      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId,
        undefined,
        state.systemConfig?.expiryWarningDays
      );

      const disposalNotif: AppNotification = {
        id: `notif-disposed-${voucherId}-${nowMs}`,
        type: 'success',
        title: `🗑️ Đã lập phiếu xuất hủy ${voucherId} (${targetLots.length} lô hết hạn)`,
        message: `${performerName} đã xuất hủy ${targetLots.length} lô quá hạn — Tổng hao hụt: ${totalCost.toLocaleString('vi-VN')} đ.`,
        timestamp: nowStr,
        createdAtMs: nowMs,
        isRead: false,
        targetRoles: ['Nhân viên kho', 'Cửa hàng trưởng', 'Quản trị viên'],
        branchId: state.activeBranchId,
        voucherId,
      };

      const auditEntry: NhatKyHoatDong = {
        id: `log-huy-${voucherId}-${nowMs}`,
        timestamp: nowStr,
        performerId: state.currentUser?.id || 'SYSTEM',
        performerName,
        role: state.currentUser?.role || 'Nhân viên kho',
        branchId: state.activeBranchId,
        action: 'Lập phiếu xuất hủy hàng hết hạn',
        targetType: 'PhieuKho',
        targetId: voucherId,
        details: `Xuất hủy ${targetLots.length} lô hết hạn (${disposedSummaryParts.join('; ')}). Tổng giá trị hao hụt: ${totalCost.toLocaleString('vi-VN')} đ.${trimmedNote ? ` Ghi chú: ${trimmedNote}` : ''}`,
      };

      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          stockVouchers: [newVoucher, ...state.stockVouchers],
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          alerts: updatedAlerts,
          auditLogs: [auditEntry, ...state.auditLogs],
          notifications: pruneExpiredNotifications([disposalNotif, ...state.notifications]),
        },
        'STOCK_SCRAPPED',
        { actionDescription: `Xuất hủy ${targetLots.length} lô hết hạn (${voucherId})` }
      );

      return {
        success: true,
        voucherId,
        voucher: newVoucher,
        disposedCount: targetLots.length,
        totalCost,
      };
    },

    submitInventoryAudit: (auditCounts, reason) => {
      syncLatestStockFromStorage();
      autoExpireLots();
      const state = get();
      if (state.currentUser && !hasAnyPermission(['warehouse.audit', 'manager.all', 'admin.all'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền kiểm kê kho (warehouse.audit).' };
      }
      const todayStr = getLocalTodayDateStr();
      const nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const voucherId = generateUniqueCode('KK', state.stockVouchers.map((v) => v.id));
      const cleanReason = (reason || '').trim();

      // Gom tất cả các nguyên liệu có chênh lệch (chỉ đối chiếu trên lô còn hạn)
      const diffItems: Array<{
        ingredientId: string;
        ingredientName: string;
        unit: string;
        systemBefore: number;
        countedQty: number;
        diff: number;
      }> = [];

      for (const [ingId, rawCountedQty] of Object.entries(auditCounts)) {
        const countedQty = Math.max(0, Number(rawCountedQty) || 0);
        const currentSum = state.lots
          .filter(
            (l) =>
              l.ingredientId === ingId &&
              l.remaining > 0 &&
              !isLotExpired(l, state.ingredients)
          )
          .reduce((s, l) => s + l.remaining, 0);
        const diff = countedQty - currentSum;
        if (diff === 0) continue;
        const ing = state.ingredients.find((i) => i.id === ingId);
        diffItems.push({
          ingredientId: ingId,
          ingredientName: ing?.name || ingId,
          unit: ing?.unit || '',
          systemBefore: currentSum,
          countedQty,
          diff,
        });
      }

      if (diffItems.length === 0) {
        return { success: false, error: 'Không có chênh lệch nào giữa số đếm thực tế và tồn hệ thống.' };
      }

      // UC-12 E-3: Nhân viên kho có chênh lệch phải nhập lý do & gửi Cửa hàng trưởng duyệt trước khi điều chỉnh tồn
      const isWarehouseStaff = state.currentUser?.role === 'Nhân viên kho';
      if (isWarehouseStaff) {
        if (!cleanReason) {
          return {
            success: false,
            error: 'Nhân viên kho bắt buộc nhập lý do chênh lệch kiểm kê để gửi Cửa hàng trưởng phê duyệt.',
          };
        }

        const requestId = generateUniqueCode('REQ-', state.approvals.map((a) => a.id));
        const performerName = state.currentUser?.name || 'Nhân viên kho';
        const diffSummary = diffItems
          .map(
            (d) =>
              `${d.ingredientName}: ${d.systemBefore.toLocaleString('vi-VN')} → ${d.countedQty.toLocaleString('vi-VN')} ${d.unit} (${d.diff > 0 ? `+${d.diff}` : d.diff})`
          )
          .join('; ');

        const pendingVoucher: StockVoucher = {
          id: voucherId,
          branchId: state.activeBranchId,
          type: 'Kiểm kê điều chỉnh',
          timestamp: nowStr,
          date: todayStr,
          performer: performerName,
          reason: `Kiểm kê chênh lệch chờ duyệt (${diffItems.length} NL) — Lý do: ${cleanReason}`,
          lines: diffItems.map((d) => ({
            ingredientId: d.ingredientId,
            quantity: Math.abs(d.diff),
            lotsUsed: [],
          })),
          status: 'Chờ duyệt',
        };

        const approvalReq: ApprovalRequest = {
          id: requestId,
          branchId: state.activeBranchId,
          type: 'Điều chỉnh dữ liệu',
          title: `Duyệt kiểm kê điều chỉnh kho (${voucherId})`,
          description: `${diffSummary}. Lý do: ${cleanReason}`,
          submittedBy: performerName,
          submittedAt: nowStr,
          status: 'Chờ duyệt',
          meta: {
            kind: 'inventory_audit',
            voucherId,
            reason: cleanReason,
            items: diffItems,
          },
        };

        const managerNotif: AppNotification = {
          id: `notif-audit-req-${voucherId}-${Date.now()}`,
          type: 'alert',
          title: `Yêu cầu duyệt kiểm kê kho ${voucherId}`,
          message: `${performerName} gửi phiếu kiểm kê điều chỉnh ${diffItems.length} nguyên liệu (${cleanReason}). Tồn kho chưa thay đổi cho tới khi CHT duyệt.`,
          timestamp: nowStr,
          createdAtMs: Date.now(),
          isRead: false,
          targetRoles: ['Cửa hàng trưởng', 'Quản trị viên'],
          branchId: state.activeBranchId,
          voucherId,
          requestId,
        };

        syncState(
          {
            stockVouchers: [pendingVoucher, ...state.stockVouchers],
            approvals: [approvalReq, ...state.approvals],
            notifications: pruneExpiredNotifications([managerNotif, ...state.notifications]),
          },
          'AUDIT_SUBMITTED',
          { actionDescription: `Gửi phiếu kiểm kê ${voucherId} chờ Cửa hàng trưởng duyệt` }
        );

        addAuditLog(
          'Lập phiếu kiểm kê chờ duyệt',
          'KiemKe',
          voucherId,
          `Gửi phiếu kiểm kê ${voucherId} (${diffItems.length} nguyên liệu chênh lệch) chờ CHT duyệt. Lý do: ${cleanReason}`
        );
        return { success: true, pendingApproval: true, voucherId, requestId };
      }

      // Cửa hàng trưởng / Quản trị viên có quyền duyệt & điều chỉnh tồn kho trực tiếp
      const updatedLots = state.lots.map((l) => ({ ...l }));
      const voucherLines: StockVoucher['lines'] = [];
      const newLedgerEntries: SoKhoEntry[] = [];

      for (const item of diffItems) {
        const ing = state.ingredients.find((i) => i.id === item.ingredientId);
        const actualBefore = item.systemBefore;
        const reservedBefore = getReservedStock(item.ingredientId);
        const availableBefore = Math.max(0, actualBefore - reservedBefore);

        if (item.diff < 0) {
          let toDeduct = Math.abs(item.diff);
          const ingLots = updatedLots
            .filter(
              (l) =>
                l.ingredientId === item.ingredientId &&
                l.remaining > 0 &&
                !isLotExpired(l, state.ingredients)
            )
            .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));

          const usedLots: { lotId: string; quantity: number }[] = [];
          for (const l of ingLots) {
            if (toDeduct <= 0) break;
            const take = Math.min(l.remaining, toDeduct);
            l.remaining -= take;
            toDeduct -= take;
            usedLots.push({ lotId: l.id, quantity: take });
          }
          voucherLines.push({ ingredientId: item.ingredientId, quantity: Math.abs(item.diff), lotsUsed: usedLots });
        } else if (item.diff > 0) {
          const adjLotId = generateUniqueCode('LOT-ADJ-', updatedLots.map((l) => l.id));
          const newLot: IngredientLot = {
            id: adjLotId,
            ingredientId: item.ingredientId,
            quantity: item.diff,
            remaining: item.diff,
            receivedDate: todayStr,
            expiryDate: null,
            unitPrice: ing?.costPrice || 0,
            note: cleanReason ? `Kiểm kê kho thừa (${cleanReason})` : 'Kiểm kê kho thừa',
          };
          updatedLots.push(newLot);
          voucherLines.push({
            ingredientId: item.ingredientId,
            quantity: item.diff,
            lotsUsed: [{ lotId: adjLotId, quantity: item.diff }],
          });
        }

        const actualAfter = Math.max(0, actualBefore + item.diff);
        const availableAfter = Math.max(0, actualAfter - reservedBefore);

        newLedgerEntries.push({
          id: `SK-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: nowStr,
          type: 'Kiểm kê điều chỉnh',
          voucherId,
          ingredientId: item.ingredientId,
          ingredientName: item.ingredientName,
          unit: item.unit,
          deltaActual: item.diff,
          deltaReserved: 0,
          deltaAvailable: availableAfter - availableBefore,
          actualBefore,
          actualAfter,
          reservedBefore,
          reservedAfter: reservedBefore,
          availableBefore,
          availableAfter,
          performer: state.currentUser?.name || 'Quản lý',
          note: `Chốt kiểm kê thực tế (${item.diff > 0 ? `+${item.diff}` : item.diff} ${item.unit})${cleanReason ? ` — ${cleanReason}` : ''}`,
        });
      }

      const updatedIngredients = reconcileIngredientsWithLots(state.ingredients, updatedLots);
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        updatedLots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId,
        undefined,
        state.systemConfig.expiryWarningDays
      );

      const auditVoucher: StockVoucher = {
        id: voucherId,
        branchId: state.activeBranchId,
        type: 'Kiểm kê điều chỉnh',
        timestamp: nowStr,
        date: todayStr,
        performer: state.currentUser?.name || 'Quản lý',
        reason: `Chốt kiểm kê định kỳ thực tế (${newLedgerEntries.length} nguyên liệu có chênh lệch)${cleanReason ? ` — Lý do: ${cleanReason}` : ''}`,
        lines: voucherLines,
        status: 'Đã xuất',
      };

      syncState(
        {
          lots: updatedLots,
          ingredients: updatedIngredients,
          stockVouchers: [auditVoucher, ...state.stockVouchers],
          stockLedger: [...newLedgerEntries, ...state.stockLedger],
          alerts: updatedAlerts,
          notifications: mergeExpiryNotifications(updatedAlerts, state.notifications),
        },
        'AUDIT_SUBMITTED',
        { actionDescription: 'Chốt kiểm kê định kỳ thực tế' }
      );

      addAuditLog('Kiểm kê kho', 'KiemKe', auditVoucher.id, `Chốt kiểm kê thực tế kho định kỳ (${newLedgerEntries.length} mặt hàng điều chỉnh)`);
      return { success: true, pendingApproval: false, voucherId };
    },

    scanExpiringLotAlerts: () => {
      autoExpireLots();
      const state = get();
      const updatedAlerts = reconcileStockAlerts(
        state.ingredients,
        state.lots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId,
        undefined,
        state.systemConfig.expiryWarningDays
      );
      const updatedNotifications = mergeExpiryNotifications(updatedAlerts, state.notifications);
      const expiringCount = updatedAlerts.filter((a) => a.type === 'sap_het_han').length;
      const expiredCount = updatedAlerts.filter((a) => a.type === 'kho_hethan').length;

      const alertsChanged =
        updatedAlerts.length !== state.alerts.length ||
        updatedAlerts.some((a, i) => state.alerts[i]?.id !== a.id || state.alerts[i]?.title !== a.title);
      const notifsChanged = updatedNotifications.length !== state.notifications.length;

      if (alertsChanged || notifsChanged) {
        syncState(
          { alerts: updatedAlerts, notifications: updatedNotifications },
          'LOW_STOCK_ALERT',
          { actionDescription: `Quét cảnh báo hạn dùng: ${expiringCount} lô sắp hết hạn, ${expiredCount} lô đã hết hạn` }
        );
      }
      return { expiringCount, expiredCount };
    },

    addSupplier: (supplierData) => {
      const state = get();
      const name = (supplierData.name || '').trim();
      const phone = (supplierData.phone || '').trim();
      if (!name) return { success: false, error: 'Tên nhà cung cấp không được để trống.' };
      if (!phone) return { success: false, error: 'Số điện thoại nhà cung cấp không được để trống.' };

      const id = generateUniqueCode('ncc-', state.suppliers.map((s) => s.id));
      const code =
        (supplierData.code || '').trim() ||
        `NCC-${String(state.suppliers.length + 1).padStart(2, '0')}`;
      const newSupplier: Supplier = {
        id,
        code,
        name,
        phone,
        email: (supplierData.email || '').trim(),
        address: (supplierData.address || '').trim(),
        contactPerson: (supplierData.contactPerson || '').trim(),
        suppliedIngredientIds: Array.isArray(supplierData.suppliedIngredientIds)
          ? supplierData.suppliedIngredientIds
          : [],
      };

      syncState({ suppliers: [newSupplier, ...state.suppliers] }, 'STATE_SYNC', {
        actionDescription: `Thêm nhà cung cấp ${name}`,
      });
      addAuditLog('Thêm nhà cung cấp', 'NhaCungCap', id, `Thêm nhà cung cấp mới: ${name} (${phone})`);
      return { success: true, supplier: newSupplier };
    },

    updateSupplier: (id, updates) => {
      const state = get();
      const existing = state.suppliers.find((s) => s.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy nhà cung cấp.' };

      const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
      if (!nextName) return { success: false, error: 'Tên nhà cung cấp không được để trống.' };

      const updatedSuppliers = state.suppliers.map((s) =>
        s.id === id
          ? {
              ...s,
              ...updates,
              name: nextName,
              phone: updates.phone !== undefined ? updates.phone.trim() : s.phone,
              email: updates.email !== undefined ? updates.email.trim() : s.email,
              address: updates.address !== undefined ? updates.address.trim() : s.address,
              contactPerson:
                updates.contactPerson !== undefined ? updates.contactPerson.trim() : s.contactPerson,
            }
          : s
      );

      syncState({ suppliers: updatedSuppliers }, 'STATE_SYNC', {
        actionDescription: `Cập nhật nhà cung cấp ${nextName}`,
      });
      addAuditLog('Cập nhật nhà cung cấp', 'NhaCungCap', id, `Cập nhật thông tin nhà cung cấp ${nextName}`);
      return { success: true };
    },

    deleteSupplier: (id) => {
      const state = get();
      const existing = state.suppliers.find((s) => s.id === id);
      if (!existing) return { success: false, error: 'Không tìm thấy nhà cung cấp.' };

      const updatedSuppliers = state.suppliers.filter((s) => s.id !== id);
      syncState({ suppliers: updatedSuppliers }, 'STATE_SYNC', {
        actionDescription: `Xóa nhà cung cấp ${existing.name}`,
      });
      addAuditLog('Xóa nhà cung cấp', 'NhaCungCap', id, `Xóa nhà cung cấp ${existing.name}`);
      return { success: true };
    },

    updateIngredientMinStock: (ingredientId, minStock) => {
      syncLatestStockFromStorage();
      const state = get();
      const user = state.currentUser;
      if (!user || (user.role !== 'Cửa hàng trưởng' && user.role !== 'Quản trị viên' && user.role !== 'Nhân viên kho')) {
        return { success: false, error: 'Bạn không có quyền điều chỉnh định mức tồn kho an toàn.' };
      }
      if (minStock < 0) {
        return { success: false, error: 'Định mức tồn kho an toàn không được nhỏ hơn 0.' };
      }
      const ing = state.ingredients.find((i) => i.id === ingredientId);
      const updatedIngredients = state.ingredients.map((i) =>
        i.id === ingredientId ? { ...i, minStock } : i
      );
      const updatedAlerts = reconcileStockAlerts(
        updatedIngredients,
        state.lots,
        state.giuRecords,
        state.alerts,
        state.activeBranchId
      );
      syncState({ ingredients: updatedIngredients, alerts: updatedAlerts });
      addAuditLog(
        'Cập nhật định mức tồn an toàn',
        'NguyenLieu',
        ingredientId,
        `Điều chỉnh định mức tối thiểu của ${ing?.name || ingredientId} thành ${minStock.toLocaleString('vi-VN')} ${ing?.unit || ''}`
      );
      return { success: true };
    },

    updateProduct: (productId, updates) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('menu.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền chỉnh sửa thực đơn (menu.manage).' };
      }
      const existing = state.products.find((p) => p.id === productId);
      if (!existing) {
        return { success: false, error: 'Không tìm thấy sản phẩm trong thực đơn.' };
      }

      const nextName =
        updates.name !== undefined ? updates.name.trim() : existing.name;
      if (!nextName) {
        return { success: false, error: 'Tên món không được để trống.' };
      }

      const nextPriceBySize = updates.priceBySize
        ? {
            S:
              updates.priceBySize.S && updates.priceBySize.S > 0
                ? Math.round(updates.priceBySize.S)
                : undefined,
            M: Math.round(updates.priceBySize.M),
            L:
              updates.priceBySize.L && updates.priceBySize.L > 0
                ? Math.round(updates.priceBySize.L)
                : undefined,
          }
        : existing.priceBySize;

      if (!Number.isFinite(nextPriceBySize.M) || nextPriceBySize.M <= 0) {
        return { success: false, error: 'Giá bán Size M phải lớn hơn 0.' };
      }

      const nextCategory = updates.category?.trim() || existing.category;
      const nextDesc =
        updates.description !== undefined ? updates.description.trim() : existing.description;

      const updated = state.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              name: nextName,
              category: nextCategory,
              priceBySize: nextPriceBySize,
              description: nextDesc,
            }
          : p
      );

      const changes: string[] = [];
      if (nextName !== existing.name) {
        changes.push(`Đổi tên: "${existing.name}" → "${nextName}"`);
      }
      if (nextCategory !== existing.category) {
        changes.push(`Nhóm: ${existing.category} → ${nextCategory}`);
      }
      if (
        nextPriceBySize.S !== existing.priceBySize.S ||
        nextPriceBySize.M !== existing.priceBySize.M ||
        nextPriceBySize.L !== existing.priceBySize.L
      ) {
        changes.push(
          `Giá S/M/L: ${nextPriceBySize.S ? nextPriceBySize.S.toLocaleString('vi-VN') : '-'} / ${nextPriceBySize.M.toLocaleString('vi-VN')} / ${nextPriceBySize.L ? nextPriceBySize.L.toLocaleString('vi-VN') : '-'} đ`
        );
      }

      syncState(
        { products: updated },
        'STATE_SYNC',
        { actionDescription: `Cập nhật món ${nextName}` }
      );
      addAuditLog(
        'Cập nhật thực đơn',
        'SanPham',
        productId,
        changes.length > 0
          ? `${existing.code}: ${changes.join(' | ')}`
          : `Cập nhật thông tin món ${nextName} (${existing.code})`
      );
      return { success: true };
    },

    updateProductPrice: (productId, priceBySize) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
      }

      const updated = state.products.map((p) => (p.id === productId ? { ...p, priceBySize } : p));
      syncState({ products: updated });
      addAuditLog('Cập nhật giá bán', 'SanPham', productId, `Cập nhật bảng giá cho sản phẩm ${productId}`);
      return { success: true };
    },

    updateProductImage: (productId, imageUrl) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Bạn không có quyền thực hiện thao tác này' };
      }

      const updated = state.products.map((p) => (p.id === productId ? { ...p, imageUrl } : p));
      syncState({ products: updated });
      addAuditLog('Cập nhật ảnh món', 'SanPham', productId, `Cập nhật hình ảnh mới cho món ${productId}`);
      return { success: true };
    },

    toggleProductActive: (productId) => {
      syncLatestStockFromStorage();
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('menu.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền bật/tắt món trong thực đơn (menu.manage).' };
      }
      const prod = state.products.find((p) => p.id === productId);
      if (!prod) return { success: false, error: 'Không tìm thấy sản phẩm.' };
      const nextActive = !prod.isActive;
      const updated = state.products.map((p) => (p.id === productId ? { ...p, isActive: nextActive } : p));
      syncState(
        { products: updated },
        'STATE_SYNC',
        { actionDescription: `${nextActive ? 'Mở bán lại' : 'Tạm ngừng kinh doanh'} sản phẩm ${prod.name}` }
      );
      addAuditLog(
        nextActive ? 'Mở bán sản phẩm' : 'Tạm ngừng sản phẩm',
        'SanPham',
        productId,
        `${nextActive ? 'Mở bán lại' : 'Tạm ngừng kinh doanh'} sản phẩm ${prod.name} (${prod.code})`
      );
      return { success: true };
    },

    updateRecipe: (productId, size, items) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('recipe.edit')) {
        return {
          success: false,
          error: 'Tài khoản của bạn không có quyền chỉnh sửa công thức & định mức (recipe.edit).',
        };
      }

      const existing = state.recipes.find((r) => r.productId === productId);
      let updatedRecipes: Recipe[];

      if (existing) {
        updatedRecipes = state.recipes.map((r) => {
          if (r.productId !== productId) return r;
          return {
            ...r,
            recipesBySize: {
              ...r.recipesBySize,
              [size]: items,
            },
          };
        });
      } else {
        updatedRecipes = [
          ...state.recipes,
          {
            productId,
            recipesBySize: {
              M: items,
              [size]: items,
            },
          },
        ];
      }

      syncState({ recipes: updatedRecipes });
      addAuditLog('Cập nhật công thức', 'CongThuc', productId, `Cập nhật định lượng size ${size} cho món ${productId}`);
      return { success: true };
    },

    addProduct: (newProd) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !hasPermission('menu.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền thêm món vào thực đơn (menu.manage).' };
      }

      const trimmedName = (newProd.name || '').trim();
      if (!trimmedName) {
        return { success: false, error: 'Tên sản phẩm không được để trống.' };
      }
      if (!newProd.priceBySize?.M || newProd.priceBySize.M <= 0) {
        return { success: false, error: 'Giá bán mặc định (Size M) phải lớn hơn 0 VND.' };
      }

      const nextCodeNum = state.products.length + 1;
      const cleanCode = (newProd.code || `SP${String(nextCodeNum).padStart(3, '0')}`).trim().toUpperCase();
      if (state.products.some((p) => p.code.toUpperCase() === cleanCode)) {
        return { success: false, error: `Mã món "${cleanCode}" đã tồn tại trong thực đơn.` };
      }

      const product: Product = {
        ...newProd,
        id: `prod-${Date.now()}`,
        code: cleanCode,
        name: trimmedName,
      };
      const defaultRecipe: Recipe = {
        productId: product.id,
        recipesBySize: product.hasOptions
          ? {
              ...(product.priceBySize.S ? { S: [] } : {}),
              M: [],
              ...(product.priceBySize.L ? { L: [] } : {}),
            }
          : { M: [] },
      };

      syncState(
        {
          products: [product, ...state.products],
          recipes: [...state.recipes, defaultRecipe],
        },
        'STATE_SYNC',
        { actionDescription: `Thêm món mới ${product.name} (${product.code})` }
      );
      addAuditLog(
        'Thêm món mới',
        'SanPham',
        product.id,
        `Thêm món "${product.name}" (${product.code} · ${product.category} · ${product.priceBySize.M.toLocaleString('vi-VN')} đ) vào thực đơn chuỗi`
      );
      return { success: true };
    },

    // B3, B4, B5: Quản lý chi nhánh và phân quyền chỉ dành cho Quản trị viên
    addBranch: (newB) => {
      const state = get();
      if (!state.currentUser || !hasPermission('branches.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền thêm chi nhánh (branches.manage).' };
      }

      const branchId = `CN-${newB.code.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || Date.now().toString().slice(-4)}`;
      if (state.branches.some((b) => b.id === branchId || b.code === newB.code)) {
        return { success: false, error: 'Mã chi nhánh đã tồn tại trong hệ thống!' };
      }
      const branch: ChiNhanh = { ...newB, id: branchId };
      syncState({ branches: [...state.branches, branch] });
      addAuditLog('Tạo chi nhánh', 'ChiNhanh', branchId, `Thêm chi nhánh mới: ${branch.name} (${branch.code})`);
      return { success: true, branchId };
    },

    updateBranch: (id, updates) => {
      const state = get();
      if (!state.currentUser || !hasPermission('branches.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền cập nhật chi nhánh (branches.manage).' };
      }

      const updated = state.branches.map((b) => (b.id === id ? { ...b, ...updates } : b));
      syncState({ branches: updated });
      addAuditLog('Cập nhật chi nhánh', 'ChiNhanh', id, `Cập nhật thông tin chi nhánh ${id}`);
      return { success: true };
    },

    updateRolePermissions: (roleId, permissions) => {
      const state = get();
      if (!state.currentUser || !hasPermission('rbac.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền chỉnh sửa ma trận phân quyền (rbac.manage).' };
      }

      const updated = state.roles.map((r) => (r.id === roleId ? { ...r, permissions } : r));
      syncState({ roles: updated }, 'STATE_SYNC', {
        actionDescription: `Cập nhật ma trận phân quyền cho vai trò ${roleId}`,
      });
      addAuditLog('Phân quyền vai trò', 'VaiTro', roleId, `Cập nhật quyền cho vai trò ${roleId}`);
      return { success: true };
    },

    addTable: (newTable) => {
      const state = get();
      const user = state.currentUser;
      if (!user || !hasAnyPermission(['tables.qr', 'branches.manage'])) {
        return { success: false, error: 'Tài khoản của bạn không có quyền thêm bàn mới (tables.qr).' };
      }

      const trimmedName = (newTable.name || '').trim();
      const cleanCode = (newTable.code || '').trim().toUpperCase();
      if (!trimmedName) {
        return { success: false, error: 'Tên bàn không được để trống.' };
      }
      if (!cleanCode) {
        return { success: false, error: 'Mã bàn / Mã QR không được để trống.' };
      }
      if (state.tables.some((t) => t.branchId === newTable.branchId && t.code.toUpperCase() === cleanCode)) {
        return { success: false, error: `Mã bàn "${cleanCode}" đã tồn tại tại chi nhánh này.` };
      }

      const nextId = Math.max(0, ...state.tables.map((t) => t.id)) + 1;
      const table: Ban = {
        ...newTable,
        id: nextId,
        name: trimmedName,
        code: cleanCode,
        area: (newTable.area || 'Tầng 1').trim(),
        seats: Math.max(1, Math.round(Number(newTable.seats) || 2)),
      };
      syncState({ tables: [...state.tables, table] });
      addAuditLog(
        'Tạo bàn mới',
        'Ban',
        String(nextId),
        `Thêm ${table.name} (${table.code} · ${table.area} · ${table.seats} chỗ) tại ${table.branchId}`
      );
      return { success: true };
    },

    addAuditLog,

    markAlertRead: (alertId) => {
      const state = get();
      const updated = state.alerts.map((a) => (a.id === alertId ? { ...a, isRead: true } : a));
      syncState({ alerts: updated });
    },

    navigateFromNotification: (target) => {
      set({ pendingNav: { ...target, ts: Date.now() } });
    },

    clearPendingNav: () => {
      set({ pendingNav: null });
    },

    addNotification: (notif) => {
      const state = get();
      const newNotif: AppNotification = {
        ...notif,
        id: `notif-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: notif.createdAtMs || Date.now(),
        isRead: false,
        readBy: notif.readBy ? [...notif.readBy] : [],
        dismissedBy: notif.dismissedBy ? [...notif.dismissedBy] : [],
      };
      syncState({ notifications: pruneExpiredNotifications([newNotif, ...state.notifications]) });
    },

    markNotificationRead: (id) => {
      const state = get();
      const readerKey = getNotificationReaderKey(state.currentUser);
      if (!readerKey) return;
      syncState({
        notifications: pruneExpiredNotifications(
          state.notifications.map((n) => {
            if (n.id !== id) return n;
            const prevReadBy = Array.isArray(n.readBy) ? n.readBy : [];
            if (prevReadBy.includes(readerKey)) return n;
            return { ...n, readBy: [...prevReadBy, readerKey] };
          })
        ),
      });
    },

    markAllNotificationsRead: () => {
      const state = get();
      const user = state.currentUser;
      const readerKey = getNotificationReaderKey(user);
      if (!readerKey) return;
      syncState({
        notifications: pruneExpiredNotifications(
          state.notifications.map((n) => {
            if (!isNotificationVisibleForUser(n, user)) return n;
            const prevReadBy = Array.isArray(n.readBy) ? n.readBy : [];
            if (prevReadBy.includes(readerKey)) return n;
            return { ...n, readBy: [...prevReadBy, readerKey] };
          })
        ),
      });
    },

    pruneOldNotifications: () => {
      const state = get();
      const pruned = pruneExpiredNotifications(state.notifications);
      if (pruned.length !== state.notifications.length) {
        syncState({ notifications: pruned });
      }
    },

    dismissNotification: (id) => {
      const state = get();
      const readerKey = getNotificationReaderKey(state.currentUser);
      if (!readerKey) return;
      syncState({
        notifications: pruneExpiredNotifications(
          state.notifications.map((n) => {
            if (n.id !== id) return n;
            const prevDismissed = Array.isArray(n.dismissedBy) ? n.dismissedBy : [];
            if (prevDismissed.includes(readerKey)) return n;
            return { ...n, dismissedBy: [...prevDismissed, readerKey] };
          })
        ),
      });
    },

    addShiftSchedule: (entry) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Chỉ Cửa hàng trưởng hoặc Quản trị viên mới được phân ca làm việc.' };
      }
      // B2: Cửa hàng trưởng chỉ được xếp ca cho nhân viên thuộc chi nhánh của mình
      if (user.role === 'Cửa hàng trưởng' && entry.branchId !== user.branchId) {
        return { success: false, error: 'Bạn chỉ được phép xếp lịch ca cho nhân sự thuộc chi nhánh của mình.' };
      }

      const duplicate = state.shiftSchedules.find(
        (s) =>
          s.branchId === entry.branchId &&
          s.dayOfWeek === entry.dayOfWeek &&
          s.shiftSlot === entry.shiftSlot &&
          s.staffId === entry.staffId
      );
      if (duplicate) {
        return {
          success: false,
          error: `Nhân viên ${entry.staffName} đã được xếp vào ${entry.shiftSlot} ngày ${entry.dayOfWeek} rồi!`,
        };
      }

      const newEntry: ShiftScheduleEntry = {
        ...entry,
        id: `sch-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      };
      syncState({ shiftSchedules: [...state.shiftSchedules, newEntry] });
      addAuditLog(
        'Phân công lịch ca tuần',
        'LichCaTuan',
        newEntry.id,
        `Xếp ${entry.staffName} (${entry.position}) vào ${entry.shiftSlot} ngày ${entry.dayOfWeek} tại ${entry.station} (${entry.tasks.length} nhiệm vụ)`
      );
      return { success: true };
    },

    updateShiftSchedule: (id, updates) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Chỉ Cửa hàng trưởng hoặc Quản trị viên mới được chỉnh sửa lịch ca.' };
      }
      const existing = state.shiftSchedules.find((s) => s.id === id);
      if (!existing) {
        return { success: false, error: 'Không tìm thấy ca làm việc cần sửa.' };
      }
      if (user.role === 'Cửa hàng trưởng' && existing.branchId !== user.branchId) {
        return { success: false, error: 'Không thể chỉnh sửa lịch ca của chi nhánh khác.' };
      }

      const updated = state.shiftSchedules.map((s) => (s.id === id ? { ...s, ...updates } : s));
      syncState({ shiftSchedules: updated });
      addAuditLog(
        'Cập nhật phân công ca',
        'LichCaTuan',
        id,
        `Cập nhật ca làm việc của ${existing.staffName} (${existing.dayOfWeek} - ${existing.shiftSlot})`
      );
      return { success: true };
    },

    deleteShiftSchedule: (id) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Chỉ Cửa hàng trưởng hoặc Quản trị viên mới được xóa lịch ca.' };
      }
      const existing = state.shiftSchedules.find((s) => s.id === id);
      if (!existing) {
        return { success: false, error: 'Không tìm thấy ca làm việc.' };
      }
      if (user.role === 'Cửa hàng trưởng' && existing.branchId !== user.branchId) {
        return { success: false, error: 'Không thể xóa lịch ca của chi nhánh khác.' };
      }

      syncState({ shiftSchedules: state.shiftSchedules.filter((s) => s.id !== id) });
      addAuditLog(
        'Xóa phân công ca',
        'LichCaTuan',
        id,
        `Gỡ ca ${existing.shiftSlot} ngày ${existing.dayOfWeek} của ${existing.staffName}`
      );
      return { success: true };
    },

    copyShiftScheduleDay: (fromDay, toDay, branchId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Bạn không có quyền sao chép lịch ca.' };
      }
      if (fromDay === toDay) {
        return { success: false, error: 'Ngày nguồn và ngày đích phải khác nhau.' };
      }
      const sourceEntries = state.shiftSchedules.filter(
        (s) => s.branchId === branchId && s.dayOfWeek === fromDay
      );
      if (sourceEntries.length === 0) {
        return { success: false, error: `Ngày ${fromDay} chưa có ca làm việc nào để sao chép.` };
      }

      const clonedEntries: ShiftScheduleEntry[] = [];
      for (const src of sourceEntries) {
        const alreadyExists = state.shiftSchedules.some(
          (s) =>
            s.branchId === branchId &&
            s.dayOfWeek === toDay &&
            s.shiftSlot === src.shiftSlot &&
            s.staffId === src.staffId
        );
        if (!alreadyExists) {
          clonedEntries.push({
            ...src,
            id: `sch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            dayOfWeek: toDay,
            status: 'Đã phân công',
          });
        }
      }

      if (clonedEntries.length === 0) {
        return { success: false, error: `Tất cả nhân sự của ngày ${fromDay} đã có trong ngày ${toDay}.` };
      }

      syncState({ shiftSchedules: [...state.shiftSchedules, ...clonedEntries] });
      addAuditLog(
        'Sao chép lịch ca tuần',
        'LichCaTuan',
        `${fromDay}->${toDay}`,
        `Sao chép ${clonedEntries.length} phân công ca từ ${fromDay} sang ${toDay} (${branchId})`
      );
      return { success: true, count: clonedEntries.length };
    },

    autoBalanceWeeklySchedule: (branchId) => {
      const state = get();
      const user = state.currentUser;
      if (!user || getRoleLevel(user.role) < 2) {
        return { success: false, error: 'Bạn không có quyền tự động xếp lịch ca.' };
      }
      const generated = buildBalancedBranchWeeklySchedule(branchId, state.staffList);
      if (generated.length === 0) {
        return { success: false, error: `Chi nhánh ${branchId} chưa có nhân sự vận hành đang hoạt động để xếp ca.` };
      }
      const otherBranches = state.shiftSchedules.filter((s) => s.branchId !== branchId);
      syncState({ shiftSchedules: [...otherBranches, ...generated] });
      addAuditLog(
        'Tự động xếp ca cân bằng tuần',
        'LichCaTuan',
        branchId,
        `Phân bổ đồng đều ${generated.length} lượt ca trong tuần T2-CN (6 Phục vụ, 6 Pha chế, 3 Thu ngân, 2 Kho/ngày) cho ${branchId}`
      );
      return { success: true, count: generated.length };
    },

    // Promotions Management (dành cho Quản trị viên & Cửa hàng trưởng)
    addPromotion: (promoData) => {
      const state = get();
      if (!state.currentUser || !hasPermission('promo.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền cấp phát phiếu khuyến mãi (promo.manage).' };
      }
      const cleanCode = promoData.code.trim().toUpperCase();
      if (!cleanCode) {
        return { success: false, error: 'Vui lòng nhập mã phiếu khuyến mãi.' };
      }
      if (state.promotions.some((p) => p.code.toUpperCase() === cleanCode)) {
        return { success: false, error: `Mã phiếu khuyến mãi "${cleanCode}" đã tồn tại trong hệ thống.` };
      }
      if (promoData.value <= 0) {
        return { success: false, error: 'Mức giảm giá phải lớn hơn 0.' };
      }
      if (promoData.type === 'pct' && promoData.value > 100) {
        return { success: false, error: 'Mức giảm theo phần trăm không được vượt quá 100%.' };
      }
      if (!promoData.startDate || !promoData.endDate || promoData.endDate < promoData.startDate) {
        return { success: false, error: 'Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.' };
      }

      const promoId = `pr-${Date.now().toString().slice(-5)}`;
      const newPromo: Promotion = {
        ...promoData,
        id: promoId,
        code: cleanCode,
        branchId: promoData.branchId || 'ALL',
        usedCount: 0,
        issuedBy: `${state.currentUser.name} (${state.currentUser.role})`,
      };

      const targetBranchName =
        newPromo.branchId === 'ALL'
          ? 'Toàn hệ thống'
          : state.branches.find((b) => b.id === newPromo.branchId)?.name || newPromo.branchId;

      syncState(
        { promotions: [newPromo, ...state.promotions] },
        'STATE_SYNC',
        { actionDescription: `Cấp phiếu khuyến mãi ${cleanCode} cho ${targetBranchName}` }
      );

      addAuditLog(
        'Cấp phiếu khuyến mãi',
        'KhuyenMai',
        cleanCode,
        `Cấp phiếu ${cleanCode} (${newPromo.voucherCategory || (newPromo.type === 'pct' ? 'Giảm %' : 'Giảm tiền')}) cho ${targetBranchName}, mức giảm ${
          newPromo.type === 'pct' ? `${newPromo.value}%` : `${newPromo.value.toLocaleString('vi-VN')} đ`
        }, hiệu lực ${newPromo.startDate} → ${newPromo.endDate}`
      );
      return { success: true, promoId };
    },

    updatePromotion: (promoId, updates) => {
      const state = get();
      if (!state.currentUser || !hasPermission('promo.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền chỉnh sửa phiếu khuyến mãi (promo.manage).' };
      }
      const existing = state.promotions.find((p) => p.id === promoId);
      if (!existing) return { success: false, error: 'Không tìm thấy phiếu khuyến mãi.' };

      const merged = { ...existing, ...updates };
      if (updates.code !== undefined) {
        const cleanCode = updates.code.trim().toUpperCase();
        if (!cleanCode) return { success: false, error: 'Mã phiếu không được để trống.' };
        if (state.promotions.some((p) => p.id !== promoId && p.code.toUpperCase() === cleanCode)) {
          return { success: false, error: `Mã phiếu "${cleanCode}" đã tồn tại.` };
        }
        merged.code = cleanCode;
      }
      if (merged.value <= 0) {
        return { success: false, error: 'Mức giảm giá phải lớn hơn 0.' };
      }
      if (merged.type === 'pct' && merged.value > 100) {
        return { success: false, error: 'Mức giảm theo phần trăm không được vượt quá 100%.' };
      }
      if (merged.startDate && merged.endDate && merged.endDate < merged.startDate) {
        return { success: false, error: 'Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.' };
      }

      const updatedList = state.promotions.map((p) => (p.id === promoId ? merged : p));
      syncState({ promotions: updatedList }, 'STATE_SYNC', {
        actionDescription: `Cập nhật phiếu khuyến mãi ${merged.code}`,
      });
      addAuditLog('Cập nhật khuyến mãi', 'KhuyenMai', merged.code, `Cập nhật phiếu ${merged.code} (${merged.branchId || 'ALL'})`);
      return { success: true };
    },

    togglePromotionActive: (promoId) => {
      const state = get();
      if (!state.currentUser || !hasPermission('promo.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền bật/tắt phiếu khuyến mãi (promo.manage).' };
      }
      const existing = state.promotions.find((p) => p.id === promoId);
      if (!existing) return { success: false, error: 'Không tìm thấy phiếu khuyến mãi.' };
      const nextActive = !existing.isActive;
      const updatedList = state.promotions.map((p) =>
        p.id === promoId ? { ...p, isActive: nextActive } : p
      );
      syncState({ promotions: updatedList }, 'STATE_SYNC', {
        actionDescription: `${nextActive ? 'Kích hoạt' : 'Tạm ngưng'} phiếu ${existing.code}`,
      });
      addAuditLog(
        nextActive ? 'Kích hoạt khuyến mãi' : 'Tạm ngưng khuyến mãi',
        'KhuyenMai',
        existing.code,
        `${nextActive ? 'Kích hoạt lại' : 'Tạm ngưng'} phiếu ${existing.code}`
      );
      return { success: true };
    },

    deletePromotion: (promoId) => {
      const state = get();
      if (!state.currentUser || !hasPermission('promo.manage')) {
        return { success: false, error: 'Tài khoản của bạn không có quyền xóa phiếu khuyến mãi (promo.manage).' };
      }
      const existing = state.promotions.find((p) => p.id === promoId);
      if (!existing) return { success: false, error: 'Không tìm thấy phiếu khuyến mãi.' };
      syncState(
        { promotions: state.promotions.filter((p) => p.id !== promoId) },
        'STATE_SYNC',
        { actionDescription: `Xóa phiếu khuyến mãi ${existing.code}` }
      );
      addAuditLog('Xóa khuyến mãi', 'KhuyenMai', existing.code, `Xóa phiếu khuyến mãi ${existing.code}`);
      return { success: true };
    },

    resetSystemData: () => {
      if (typeof window !== 'undefined') {
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem('nopita_coffee_app_enterprise_v3');
          localStorage.removeItem('nopita_coffee_app_enterprise_v2');
          localStorage.removeItem('nopita_coffee_app_enterprise_v1');
        } catch (_) {}
      }

      const freshShift = createInitialOpenShift();
      const freshExpiredPass = applyAutoExpireLotsToSnapshot({
        ingredients: INITIAL_INGREDIENTS.map((i) => ({ ...i })),
        lots: INITIAL_LOTS.map((l) => ({ ...l })),
        giuRecords: [],
        stockVouchers: [...INITIAL_STOCK_VOUCHERS],
        stockLedger: [...INITIAL_STOCK_LEDGER],
        auditLogs: [...INITIAL_AUDIT_LOGS],
        alerts: [],
        notifications: [],
        branchId: 'CN-CG',
        expiryWarningDays: DEFAULT_SYSTEM_CONFIG.expiryWarningDays,
      });
      const freshState: Partial<AppStore> = {
        currentUser: null,
        activeRole: null,
        sessionExpiresAt: null,
        activeBranchId: 'CN-CG',
        branches: [...INITIAL_BRANCHES],
        categories: [...INITIAL_CATEGORIES],
        roles: [...INITIAL_ROLES],
        suppliers: [...INITIAL_SUPPLIERS],
        staffList: [...INITIAL_STAFF],
        tables: [...INITIAL_TABLES],
        ingredients: freshExpiredPass.ingredients,
        lots: freshExpiredPass.lots,
        products: [...INITIAL_PRODUCTS],
        recipes: [...INITIAL_RECIPES],
        orders: createInitialDemoOrders(freshShift.openedDate),
        giuRecords: [],
        stockVouchers: freshExpiredPass.stockVouchers,
        stockLedger: freshExpiredPass.stockLedger,
        shifts: [freshShift],
        currentShift: freshShift,
        members: [...INITIAL_MEMBERS],
        promotions: [...INITIAL_PROMOTIONS],
        approvals: [...INITIAL_APPROVALS],
        auditLogs: freshExpiredPass.auditLogs,
        alerts: freshExpiredPass.alerts,
        notifications: freshExpiredPass.notifications,
        shiftSchedules: [...INITIAL_SHIFT_SCHEDULES],
        systemConfig: { ...DEFAULT_SYSTEM_CONFIG },
      };

      syncState(freshState, 'STATE_SYNC', {
        actionDescription: 'Khôi phục toàn bộ dữ liệu hệ thống về trạng thái gốc ban đầu',
      });
    },
  };
});

// Tự động quét & xuất hủy lô hết hạn định kỳ mỗi 60 giây trên toàn hệ thống (áp dụng cho cả POS, Phục vụ, QR, KDS, Kho, CHT, Admin)
if (typeof window !== 'undefined') {
  const w = window as unknown as { __nopitaAutoExpireTimer?: number };
  if (w.__nopitaAutoExpireTimer) {
    window.clearInterval(w.__nopitaAutoExpireTimer);
  }
  w.__nopitaAutoExpireTimer = window.setInterval(() => {
    try {
      useAppStore.getState().autoExpireLots();
    } catch (_) {}
  }, 60_000);
}
