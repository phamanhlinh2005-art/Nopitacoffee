import { ChiNhanh, IngredientLot, Order, Product, StockVoucher } from '../types';

export interface ProductSalesSummary {
  productId: string;
  name: string;
  quantity: number;
  revenue: number;
}

export interface CategorySalesSummary {
  name: string;
  value: number;
}

export interface FinancialSummary {
  branchId: string;
  scopedOrders: Order[];
  paidOrders: Order[];
  completedPaidOrders: Order[];
  paidOrdersCount: number;
  completedPaidOrdersCount: number;
  totalRevenue: number;
  cashRevenue: number;
  nonCashRevenue: number;
  importVouchers: StockVoucher[];
  totalImportCost: number;
  grossProfit: number;
  grossProfitMargin: number;
  averageOrderValue: number;
  topProducts: ProductSalesSummary[];
  categorySales: CategorySalesSummary[];
}

export interface BranchFinancialRow {
  branchId: string;
  code: string;
  name: string;
  fullName: string;
  revenue: number;
  importCost: number;
  importVoucherCount: number;
  grossProfit: number;
  grossProfitMargin: number;
  orderCount: number;
  completedOrderCount: number;
}

export const getOrderBranchId = (order: Pick<Order, 'branchId'>): string => {
  return order.branchId || 'CN-CG';
};

export const getVoucherBranchId = (voucher: Pick<StockVoucher, 'branchId'>): string => {
  return voucher.branchId || 'CN-CG';
};

/**
 * Đơn hàng được ghi nhận doanh thu: đã thanh toán và không ở trạng thái đã hủy.
 * Dùng thống nhất giữa Quản trị viên, Cửa hàng trưởng, Thu ngân và báo cáo xuất file.
 */
export const isPaidRevenueOrder = (
  order: Pick<Order, 'paymentStatus' | 'status'>
): boolean => {
  return order.paymentStatus === 'Đã thanh toán' && order.status !== 'Đã hủy';
};

/**
 * Phiếu nhập kho được ghi nhận vào chi phí (`PhieuNhapKho.tongChiPhi`):
 * chỉ tính các phiếu Nhập kho đã được duyệt & nhập kho thực tế (`status === 'Đã nhập'`).
 */
export const isApprovedImportVoucher = (
  voucher: Pick<StockVoucher, 'type' | 'status'>
): boolean => {
  return voucher.type === 'Nhập kho' && voucher.status === 'Đã nhập';
};

/**
 * Chi phí thực tế của một phiếu nhập kho (ưu tiên `tongChiPhi`, fallback từ chi tiết dòng/lô).
 */
export const getVoucherCost = (
  voucher: StockVoucher,
  lots: IngredientLot[]
): number => {
  if (typeof voucher.tongChiPhi === 'number' && !Number.isNaN(voucher.tongChiPhi)) {
    return voucher.tongChiPhi;
  }
  return (voucher.lines || []).reduce((lineSum, line) => {
    const unitPrice =
      line.unitPrice ??
      lots.find((l) => line.lotsUsed?.some((u) => u.lotId === l.id))?.unitPrice ??
      0;
    return lineSum + line.quantity * unitPrice;
  }, 0);
};

/**
 * Single Source of Truth cho toàn bộ chỉ tiêu Doanh thu, Chi phí nhập kho, Lợi nhuận gộp,
 * Top sản phẩm bán chạy và Cơ cấu doanh thu theo nhóm sản phẩm.
 *
 * Khi `branchId` là `'ALL'` hoặc undefined -> tính tổng toàn chuỗi.
 * Khi `branchId` là mã chi nhánh cụ thể (vd: `'CN-CG'`, `'CN-HK'`) -> tính chính xác cho chi nhánh đó.
 */
export const computeFinancialSummary = ({
  orders,
  stockVouchers,
  lots,
  products,
  branchId = 'ALL',
}: {
  orders: Order[];
  stockVouchers: StockVoucher[];
  lots: IngredientLot[];
  products: Product[];
  branchId?: string;
}): FinancialSummary => {
  const isAll = !branchId || branchId === 'ALL';

  const scopedOrders = isAll
    ? orders
    : orders.filter((o) => getOrderBranchId(o) === branchId);

  const paidOrders = scopedOrders.filter(isPaidRevenueOrder);
  const completedPaidOrders = paidOrders.filter((o) => o.status === 'Hoàn tất');

  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const cashRevenue = paidOrders
    .filter((o) => o.paymentMethod.includes('Tiền mặt'))
    .reduce((sum, o) => sum + o.total, 0);
  const nonCashRevenue = totalRevenue - cashRevenue;

  const importVouchers = stockVouchers.filter(
    (v) => isApprovedImportVoucher(v) && (isAll || getVoucherBranchId(v) === branchId)
  );
  const totalImportCost = importVouchers.reduce(
    (sum, v) => sum + getVoucherCost(v, lots),
    0
  );

  const grossProfit = totalRevenue - totalImportCost;
  const grossProfitMargin =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0;
  const averageOrderValue =
    paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  // Phân bổ doanh thu thực thu (order.total) theo tỷ trọng giá trị từng dòng món
  // để tổng doanh thu theo nhóm sản phẩm khớp 100% với totalRevenue.
  const productMap = new Map<string, ProductSalesSummary>();
  const categoryMap = new Map<string, number>();

  for (const order of paidOrders) {
    const lines = order.lines || [];
    const grossSum = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
    let allocatedSoFar = 0;

    lines.forEach((line, idx) => {
      const lineGross = line.unitPrice * line.quantity;
      const isLast = idx === lines.length - 1;
      const lineNet = isLast
        ? Math.max(0, order.total - allocatedSoFar)
        : grossSum > 0
        ? Math.round((lineGross / grossSum) * order.total)
        : 0;
      allocatedSoFar += lineNet;

      const existingProd = productMap.get(line.productId);
      if (existingProd) {
        existingProd.quantity += line.quantity;
        existingProd.revenue += lineNet;
      } else {
        productMap.set(line.productId, {
          productId: line.productId,
          name: line.productName,
          quantity: line.quantity,
          revenue: lineNet,
        });
      }

      const prodObj = products.find((p) => p.id === line.productId);
      const catName = prodObj?.category || 'Khác';
      categoryMap.set(catName, (categoryMap.get(catName) || 0) + lineNet);
    });
  }

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 8);

  const categorySales = Array.from(categoryMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  return {
    branchId: isAll ? 'ALL' : branchId,
    scopedOrders,
    paidOrders,
    completedPaidOrders,
    paidOrdersCount: paidOrders.length,
    completedPaidOrdersCount: completedPaidOrders.length,
    totalRevenue,
    cashRevenue,
    nonCashRevenue,
    importVouchers,
    totalImportCost,
    grossProfit,
    grossProfitMargin,
    averageOrderValue,
    topProducts,
    categorySales,
  };
};

/**
 * Bảng đối chiếu doanh thu, chi phí nhập kho và lợi nhuận gộp theo từng chi nhánh.
 * Luôn sử dụng cùng một hàm `computeFinancialSummary` nên tổng các chi nhánh = tổng toàn chuỗi.
 */
export const computeBranchComparison = ({
  branches,
  orders,
  stockVouchers,
  lots,
  products,
}: {
  branches: ChiNhanh[];
  orders: Order[];
  stockVouchers: StockVoucher[];
  lots: IngredientLot[];
  products: Product[];
}): BranchFinancialRow[] => {
  return branches.map((b) => {
    const summary = computeFinancialSummary({
      orders,
      stockVouchers,
      lots,
      products,
      branchId: b.id,
    });
    return {
      branchId: b.id,
      code: b.code,
      name: b.name.replace('Chi nhánh ', ''),
      fullName: b.name,
      revenue: summary.totalRevenue,
      importCost: summary.totalImportCost,
      importVoucherCount: summary.importVouchers.length,
      grossProfit: summary.grossProfit,
      grossProfitMargin: summary.grossProfitMargin,
      orderCount: summary.paidOrdersCount,
      completedOrderCount: summary.completedPaidOrdersCount,
    };
  });
};

/**
 * Sao chép chuỗi an toàn hoạt động cả trong iframe bị giới hạn Clipboard API.
 */
export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

// ============================================================================
// MULTI-PERIOD SCIENTIFIC REPORTING ENGINE (SHARED BY MANAGER & ADMIN)
// ============================================================================

export type ReportPeriodMode = 'shift' | 'day' | 'week' | 'month' | 'quarter' | 'custom';
export type ShiftSlotKey = 'ALL' | 'Ca Sáng' | 'Ca Chiều' | 'Ca Tối';

export interface DateRangeResult {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

export interface ShiftBreakdownRow {
  slot: Exclude<ShiftSlotKey, 'ALL'>;
  timeRange: string;
  orderCount: number;
  revenue: number;
  cashRevenue: number;
  nonCashRevenue: number;
  averageOrderValue: number;
}

export interface PeriodTrendPoint {
  key: string;
  label: string;
  revenue: number;
  importCost: number;
  grossProfit: number;
  orderCount: number;
}

export interface PaymentBreakdownRow {
  method: string;
  orderCount: number;
  revenue: number;
  sharePct: number;
}

export const getLocalDateISOToday = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const formatISODateVN = (iso: string): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const getOrderDateISO = (order: Pick<Order, 'shiftDate' | 'createdAtMs'>): string => {
  if (order.shiftDate && /^\d{4}-\d{2}-\d{2}$/.test(order.shiftDate)) {
    return order.shiftDate;
  }
  if (typeof order.createdAtMs === 'number' && Number.isFinite(order.createdAtMs)) {
    const dt = new Date(order.createdAtMs);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return getLocalDateISOToday();
};

export const getVoucherDateISO = (voucher: Pick<StockVoucher, 'date'>): string => {
  if (voucher.date && /^\d{4}-\d{2}-\d{2}$/.test(voucher.date)) {
    return voucher.date;
  }
  return getLocalDateISOToday();
};

export const getOrderShiftSlot = (order: Pick<Order, 'createdAt'>): Exclude<ShiftSlotKey, 'ALL'> => {
  const match = (order.createdAt || '').match(/(\d{1,2}):(\d{2})/);
  const hour = match ? Number(match[1]) : 9;
  if (hour < 12) return 'Ca Sáng';
  if (hour < 18) return 'Ca Chiều';
  return 'Ca Tối';
};

export const getVoucherShiftSlot = (voucher: Pick<StockVoucher, 'timestamp'>): Exclude<ShiftSlotKey, 'ALL'> => {
  const match = (voucher.timestamp || '').match(/(\d{1,2}):(\d{2})/);
  const hour = match ? Number(match[1]) : 8;
  if (hour < 12) return 'Ca Sáng';
  if (hour < 18) return 'Ca Chiều';
  return 'Ca Tối';
};

const toISO = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parseISO = (iso: string): Date => {
  const [y, m, d] = (iso || getLocalDateISOToday()).split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
};

export const getDateRangeForPeriod = (
  mode: ReportPeriodMode,
  anchorDate: string,
  customFrom?: string,
  customTo?: string
): DateRangeResult => {
  const baseISO = /^\d{4}-\d{2}-\d{2}$/.test(anchorDate) ? anchorDate : getLocalDateISOToday();
  const base = parseISO(baseISO);

  if (mode === 'shift' || mode === 'day') {
    return {
      startDate: baseISO,
      endDate: baseISO,
      label: mode === 'shift' ? `Theo ca • Ngày ${formatISODateVN(baseISO)}` : `Ngày ${formatISODateVN(baseISO)}`,
    };
  }

  if (mode === 'week') {
    // Tuần theo chuẩn Việt Nam: Thứ 2 → Chủ nhật
    const dayOfWeek = base.getDay(); // 0=CN, 1=T2..6=T7
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const s = toISO(mon);
    const e = toISO(sun);
    return {
      startDate: s,
      endDate: e,
      label: `Tuần (${formatISODateVN(s)} – ${formatISODateVN(e)})`,
    };
  }

  if (mode === 'month') {
    const first = new Date(base.getFullYear(), base.getMonth(), 1);
    const last = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    const s = toISO(first);
    const e = toISO(last);
    return {
      startDate: s,
      endDate: e,
      label: `Tháng ${String(base.getMonth() + 1).padStart(2, '0')}/${base.getFullYear()}`,
    };
  }

  if (mode === 'quarter') {
    const qIdx = Math.floor(base.getMonth() / 3); // 0..3
    const first = new Date(base.getFullYear(), qIdx * 3, 1);
    const last = new Date(base.getFullYear(), qIdx * 3 + 3, 0);
    const s = toISO(first);
    const e = toISO(last);
    return {
      startDate: s,
      endDate: e,
      label: `Quý ${qIdx + 1}/${base.getFullYear()} (${formatISODateVN(s)} – ${formatISODateVN(e)})`,
    };
  }

  // custom
  const f = customFrom && /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : baseISO;
  const t = customTo && /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : f;
  const startDate = f <= t ? f : t;
  const endDate = f <= t ? t : f;
  return {
    startDate,
    endDate,
    label: `Từ ${formatISODateVN(startDate)} đến ${formatISODateVN(endDate)}`,
  };
};

export const filterDataByPeriod = ({
  orders,
  stockVouchers,
  mode,
  anchorDate,
  customFrom,
  customTo,
  shiftSlot = 'ALL',
}: {
  orders: Order[];
  stockVouchers: StockVoucher[];
  mode: ReportPeriodMode;
  anchorDate: string;
  customFrom?: string;
  customTo?: string;
  shiftSlot?: ShiftSlotKey;
}) => {
  const range = getDateRangeForPeriod(mode, anchorDate, customFrom, customTo);

  const filteredOrders = orders.filter((o) => {
    const d = getOrderDateISO(o);
    if (d < range.startDate || d > range.endDate) return false;
    if (mode === 'shift' && shiftSlot !== 'ALL') {
      return getOrderShiftSlot(o) === shiftSlot;
    }
    return true;
  });

  const filteredVouchers = stockVouchers.filter((v) => {
    const d = getVoucherDateISO(v);
    if (d < range.startDate || d > range.endDate) return false;
    if (mode === 'shift' && shiftSlot !== 'ALL') {
      return getVoucherShiftSlot(v) === shiftSlot;
    }
    return true;
  });

  return {
    range,
    orders: filteredOrders,
    stockVouchers: filteredVouchers,
  };
};

export const computeShiftBreakdown = ({
  orders,
  branchId,
  dateISO,
}: {
  orders: Order[];
  branchId: string;
  dateISO: string;
}): ShiftBreakdownRow[] => {
  const slots: { slot: Exclude<ShiftSlotKey, 'ALL'>; timeRange: string }[] = [
    { slot: 'Ca Sáng', timeRange: '06:00 – 11:59' },
    { slot: 'Ca Chiều', timeRange: '12:00 – 17:59' },
    { slot: 'Ca Tối', timeRange: '18:00 – 23:59' },
  ];

  const dayOrders = orders.filter(
    (o) =>
      (branchId === 'ALL' || getOrderBranchId(o) === branchId) &&
      getOrderDateISO(o) === dateISO &&
      isPaidRevenueOrder(o)
  );

  return slots.map(({ slot, timeRange }) => {
    const slotOrders = dayOrders.filter((o) => getOrderShiftSlot(o) === slot);
    const revenue = slotOrders.reduce((s, o) => s + o.total, 0);
    const cashRevenue = slotOrders
      .filter((o) => o.paymentMethod.includes('Tiền mặt'))
      .reduce((s, o) => s + o.total, 0);
    const nonCashRevenue = revenue - cashRevenue;
    return {
      slot,
      timeRange,
      orderCount: slotOrders.length,
      revenue,
      cashRevenue,
      nonCashRevenue,
      averageOrderValue: slotOrders.length > 0 ? Math.round(revenue / slotOrders.length) : 0,
    };
  });
};

export const computePaymentBreakdown = (paidOrders: Order[]): PaymentBreakdownRow[] => {
  const totalRev = paidOrders.reduce((s, o) => s + o.total, 0);
  const map = new Map<string, { orderCount: number; revenue: number }>();

  for (const o of paidOrders) {
    const method = o.paymentMethod || 'Khác';
    const cur = map.get(method) || { orderCount: 0, revenue: 0 };
    cur.orderCount += 1;
    cur.revenue += o.total;
    map.set(method, cur);
  }

  return Array.from(map.entries())
    .map(([method, stats]) => ({
      method,
      orderCount: stats.orderCount,
      revenue: stats.revenue,
      sharePct: totalRev > 0 ? Math.round((stats.revenue / totalRev) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);
};

export const computePeriodTrendSeries = ({
  orders,
  stockVouchers,
  lots,
  mode,
  startDate,
  endDate,
  branchId = 'ALL',
}: {
  orders: Order[];
  stockVouchers: StockVoucher[];
  lots: IngredientLot[];
  mode: ReportPeriodMode;
  startDate: string;
  endDate: string;
  branchId?: string;
}): PeriodTrendPoint[] => {
  const isAll = !branchId || branchId === 'ALL';
  const paidOrders = orders.filter(
    (o) => (isAll || getOrderBranchId(o) === branchId) && isPaidRevenueOrder(o)
  );
  const approvedVouchers = stockVouchers.filter(
    (v) => (isAll || getVoucherBranchId(v) === branchId) && isApprovedImportVoucher(v)
  );

  // Mode: shift hoặc day -> biểu đồ theo khung giờ trong ngày (07h -> 22h)
  if (mode === 'shift' || mode === 'day') {
    const hours = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
    return hours.map((h) => {
      const hOrders = paidOrders.filter((o) => {
        const m = (o.createdAt || '').match(/(\d{1,2}):/);
        const oh = m ? Number(m[1]) : 9;
        return oh === h;
      });
      const hVouchers = approvedVouchers.filter((v) => {
        const m = (v.timestamp || '').match(/(\d{1,2}):/);
        const vh = m ? Number(m[1]) : 7;
        return vh === h || (h === 7 && vh < 7);
      });
      const revenue = hOrders.reduce((s, o) => s + o.total, 0);
      const importCost = hVouchers.reduce((s, v) => s + getVoucherCost(v, lots), 0);
      return {
        key: `${String(h).padStart(2, '0')}:00`,
        label: `${String(h).padStart(2, '0')}h`,
        revenue,
        importCost,
        grossProfit: revenue - importCost,
        orderCount: hOrders.length,
      };
    });
  }

  // Mode: quarter hoặc custom > 45 ngày -> nhóm theo Tháng (MM/YYYY)
  const startDt = parseISO(startDate);
  const endDt = parseISO(endDate);
  const spanDays = Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400_000) + 1);

  if (mode === 'quarter' || spanDays > 45) {
    const buckets: { key: string; label: string }[] = [];
    const cur = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
    const limit = new Date(endDt.getFullYear(), endDt.getMonth(), 1);
    while (cur <= limit) {
      const ym = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
      buckets.push({
        key: ym,
        label: `Tháng ${String(cur.getMonth() + 1).padStart(2, '0')}/${cur.getFullYear()}`,
      });
      cur.setMonth(cur.getMonth() + 1);
    }

    return buckets.map((b) => {
      const mOrders = paidOrders.filter((o) => getOrderDateISO(o).startsWith(b.key));
      const mVouchers = approvedVouchers.filter((v) => getVoucherDateISO(v).startsWith(b.key));
      const revenue = mOrders.reduce((s, o) => s + o.total, 0);
      const importCost = mVouchers.reduce((s, v) => s + getVoucherCost(v, lots), 0);
      return {
        key: b.key,
        label: b.label,
        revenue,
        importCost,
        grossProfit: revenue - importCost,
        orderCount: mOrders.length,
      };
    });
  }

  // Mode: week, month, hoặc custom <= 45 ngày -> nhóm theo từng ngày
  const dayBuckets: string[] = [];
  const cur = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate());
  while (cur <= endDt) {
    dayBuckets.push(toISO(cur));
    cur.setDate(cur.getDate() + 1);
  }

  return dayBuckets.map((iso) => {
    const dOrders = paidOrders.filter((o) => getOrderDateISO(o) === iso);
    const dVouchers = approvedVouchers.filter((v) => getVoucherDateISO(v) === iso);
    const revenue = dOrders.reduce((s, o) => s + o.total, 0);
    const importCost = dVouchers.reduce((s, v) => s + getVoucherCost(v, lots), 0);
    const [, m, d] = iso.split('-');
    return {
      key: iso,
      label: `${d}/${m}`,
      revenue,
      importCost,
      grossProfit: revenue - importCost,
      orderCount: dOrders.length,
    };
  });
};
