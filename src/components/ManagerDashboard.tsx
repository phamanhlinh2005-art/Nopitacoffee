import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore } from '../store';
import { CupSize, Role, Ban, RecipeItem, Product } from '../types';
import { ProductImage } from './ProductImage';
import { WeeklyShiftScheduleSection } from './WeeklyShiftScheduleSection';
import { WarehouseScreen } from './WarehouseScreen';
import { QRCodeSVG } from 'qrcode.react';
import {
  Boxes,
  LayoutDashboard,
  Coffee,
  BookOpen,
  Users,
  Calendar,
  Tag,
  ShieldCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Lock,
  Unlock,
  KeyRound,
  Plus,
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Percent,
  Download,
  Printer,
  Check,
  X,
  Edit2,
  Save,
  QrCode,
  ClipboardList,
  GitBranch,
  ExternalLink,
  Copy,
  Search,
  Activity,
  Clock,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  CreditCard,
} from 'lucide-react';
import {
  exportFinancialReportToExcel,
  exportFinancialReportToPdfFile,
  FinancialReportPayload,
} from '../utils/reportExporter';
import {
  computeFinancialSummary,
  getVoucherCost,
  copyTextToClipboard,
  isPaidRevenueOrder,
  ReportPeriodMode,
  ShiftSlotKey,
  getLocalDateISOToday,
  formatISODateVN,
  filterDataByPeriod,
  computeShiftBreakdown,
  computePaymentBreakdown,
  computePeriodTrendSeries,
} from '../utils/revenueAnalytics';
import {
  AUDIT_CATEGORIES,
  AuditCategoryKey,
  classifyAuditLog,
  extractAuditDateISO,
  exportAuditLogsToCsv,
} from '../utils/auditHelper';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

export const ManagerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const {
    products,
    recipes,
    ingredients,
    lots,
    giuRecords,
    stockVouchers,
    orders,
    promotions,
    approvals,
    currentShift,
    branches,
    tables,
    auditLogs,
    currentUser,
    activeBranchId,
    suppliers,
    roles,
    hasPermission,
    updateProduct,
    updateProductPrice,
    toggleProductActive,
    updateRecipe,
    addStaff,
    updateStaff,
    toggleStaffLock,
    resetStaffPassword,
    approveRequest,
    rejectRequest,
    calculateRecipeCost,
    getActualStock,
    getReservedStock,
    getAvailableStock,
    getProductMaxQty,
    receiveStockLot,
    updateIngredientMinStock,
    getVisibleStaffForCurrentUser,
    addTable,
    addAuditLog,
    pendingNav,
    clearPendingNav,
  } = useAppStore();
  void roles;

  const canOverview =
    hasPermission('report.view') || hasPermission('manager.all') || hasPermission('warehouse.view');
  const canInventory = hasPermission('warehouse.view');
  const canTables = hasPermission('tables.qr');
  const canApprovals = hasPermission('approval.manage');
  const canMenu = hasPermission('menu.manage');
  const canRecipes = hasPermission('recipe.view') || hasPermission('recipe.edit');
  const canEditRecipes = hasPermission('recipe.edit');
  const canStaff = hasPermission('staff.manage');
  const canSchedules = hasPermission('staff.manage');
  const canPromos = hasPermission('promo.manage');
  const canReports = hasPermission('report.view');
  const canAudit = hasPermission('audit.branch');
  const canQuickImport =
    hasPermission('warehouse.import') || hasPermission('manager.all') || hasPermission('admin.all');

  const myBranchId =
    currentUser?.branchId && currentUser.branchId !== 'ALL'
      ? currentUser.branchId
      : activeBranchId || 'CN-CG';
  const myBranch = branches.find((b) => b.id === myBranchId);

  // B2: Danh sách tài khoản ở màn Quản lý nhân sự của CHT CHỈ gồm các vai trò cấp dưới thuộc CHI NHÁNH CỦA MÌNH
  const visibleBranchStaff = getVisibleStaffForCurrentUser();

  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'inventory'
    | 'tables'
    | 'menu'
    | 'recipes'
    | 'staff'
    | 'schedules'
    | 'promos'
    | 'approvals'
    | 'reports'
    | 'audit'
  >('overview');
  const [highlightedApprovalKey, setHighlightedApprovalKey] = useState<string | null>(null);

  const allowedTabs = useMemo(() => {
    const tabs: Array<
      | 'overview'
      | 'inventory'
      | 'tables'
      | 'approvals'
      | 'menu'
      | 'recipes'
      | 'staff'
      | 'schedules'
      | 'promos'
      | 'reports'
      | 'audit'
    > = [];
    if (canOverview) tabs.push('overview');
    if (canInventory) tabs.push('inventory');
    if (canTables) tabs.push('tables');
    if (canApprovals) tabs.push('approvals');
    if (canMenu) tabs.push('menu');
    if (canRecipes) tabs.push('recipes');
    if (canStaff) tabs.push('staff');
    if (canSchedules) tabs.push('schedules');
    if (canPromos) tabs.push('promos');
    if (canReports) tabs.push('reports');
    if (canAudit) tabs.push('audit');
    return tabs;
  }, [
    canOverview,
    canInventory,
    canTables,
    canApprovals,
    canMenu,
    canRecipes,
    canStaff,
    canSchedules,
    canPromos,
    canReports,
    canAudit,
  ]);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  useEffect(() => {
    if (!pendingNav) return;
    if (allowedTabs.includes(pendingNav.tab as any)) {
      setActiveTab(pendingNav.tab as (typeof allowedTabs)[number]);
    }
    if (pendingNav.highlightId) {
      const targetId = pendingNav.highlightId;
      setHighlightedApprovalKey(targetId);
      setTimeout(() => {
        document.getElementById(`manager-approval-${targetId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      setTimeout(() => setHighlightedApprovalKey(null), 5000);
    }
    clearPendingNav();
  }, [pendingNav, clearPendingNav, allowedTabs]);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Table QR modal state
  const [selectedTableForQR, setSelectedTableForQR] = useState<Ban | null>(null);

  // Scientific Audit Log filters
  const todayISO = getLocalDateISOToday();
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<AuditCategoryKey>('all');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('ALL');
  const [auditDateFilter, setAuditDateFilter] = useState<string>('');

  // Menu editing state (CHT được chỉnh sửa Tên món, Nhóm & Giá S/M/L)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState<string>('');
  const [editProductCategory, setEditProductCategory] = useState<Product['category']>('Cà phê');
  const [editPriceS, setEditPriceS] = useState<number>(0);
  const [editPriceM, setEditPriceM] = useState<number>(0);
  const [editPriceL, setEditPriceL] = useState<number>(0);
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('Tất cả');
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');
  const [recipeCategoryFilter, setRecipeCategoryFilter] = useState<string>('Tất cả');

  // Scientific Multi-Period Report State (Theo ca, Ngày, Tuần, Tháng, Quý, Tùy chỉnh ngày)
  const [reportPeriodMode, setReportPeriodMode] = useState<ReportPeriodMode>('day');
  const [reportAnchorDate, setReportAnchorDate] = useState<string>(() => getLocalDateISOToday());
  const [reportCustomFrom, setReportCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [reportCustomTo, setReportCustomTo] = useState<string>(() => getLocalDateISOToday());
  const [reportShiftSlot, setReportShiftSlot] = useState<ShiftSlotKey>('ALL');

  // Recipe editing state (Chỉ cấp Quản lý được chỉnh sửa công thức)
  const [editingRecipe, setEditingRecipe] = useState<{
    productId: string;
    size: CupSize;
    items: RecipeItem[];
  } | null>(null);
  const [viewRecipeSizes, setViewRecipeSizes] = useState<Record<string, CupSize>>({});

  // New staff form state (B2: ONLY Level 1 roles allowed)
  const LEVEL_1_ROLES: Role[] = ['Phục vụ', 'Thu ngân', 'Pha chế', 'Nhân viên kho'];
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<Role>('Phục vụ');
  const [newStaffPhone, setNewStaffPhone] = useState('');

  // Edit staff modal state (Level 1 staff in own branch)
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffRole, setEditStaffRole] = useState<Role>('Phục vụ');
  const [editStaffPhone, setEditStaffPhone] = useState('');

  // Rejection reason modal
  const [rejectReqId, setRejectReqId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('Không phù hợp chính sách');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Safety Stock Statistical Table state (Thống kê nguyên vật liệu sắp hết dựa trên định mức tồn kho an toàn)
  const [stockFilterMode, setStockFilterMode] = useState<'need_reorder' | 'below_min' | 'all'>('need_reorder');
  const [stockCategoryFilter, setStockCategoryFilter] = useState<'all' | 'ingredient' | 'packaging'>('all');
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [editingMinStockId, setEditingMinStockId] = useState<string | null>(null);
  const [editingMinStockVal, setEditingMinStockVal] = useState<number>(0);

  // Proactive Purchase Order / Restock Modal state
  const [restockModalItem, setRestockModalItem] = useState<{
    ingredientId: string;
    ingredientName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    supplierName: string;
    expiryDate: string;
  } | null>(null);

  // Add Table modal state (Tab 3: Bàn & Mã QR)
  const [showAddTableModal, setShowAddTableModal] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableCode, setNewTableCode] = useState('');
  const [newTableArea, setNewTableArea] = useState('Tầng 1');
  const [newTableSeats, setNewTableSeats] = useState<number>(4);
  const [addTableError, setAddTableError] = useState<string | null>(null);

  const openAddTableModal = () => {
    const branchTables = tables.filter((t) => t.branchId === myBranchId);
    const nextNum = branchTables.length + 1;
    const padded = String(nextNum).padStart(2, '0');
    const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
    setNewTableName(`Bàn ${padded}`);
    setNewTableCode(`BAN-${padded}-${randSuffix}`);
    setNewTableArea('Tầng 1');
    setNewTableSeats(4);
    setAddTableError(null);
    setShowAddTableModal(true);
  };

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  // Thống kê chi tiết nguyên vật liệu theo định mức tồn kho an toàn
  const safetyStockStats = useMemo(() => {
    return ingredients
      .map((ing) => {
        const actual = getActualStock(ing.id);
        const reserved = getReservedStock(ing.id);
        const available = getAvailableStock(ing.id);
        const minStock = ing.minStock;
        // Định mức tồn kho an toàn (Safety Stock) = 150% định mức tối thiểu (làm tròn lên)
        const safetyStock = Math.max(minStock + 1, Math.ceil(minStock * 1.5));

        let statusLevel: 'out' | 'below_min' | 'near_safety' | 'safe' = 'safe';
        let statusLabel = 'Đạt chuẩn an toàn';
        let statusPriority = 4;

        if (available <= 0) {
          statusLevel = 'out';
          statusLabel = 'Hết hàng (Khẩn cấp)';
          statusPriority = 1;
        } else if (available <= minStock) {
          statusLevel = 'below_min';
          statusLabel = 'Dưới mức tối thiểu';
          statusPriority = 2;
        } else if (available <= safetyStock) {
          statusLevel = 'near_safety';
          statusLabel = 'Sắp chạm ngưỡng an toàn';
          statusPriority = 3;
        }

        const safetyCoveragePct =
          safetyStock > 0 ? Math.min(200, Math.round((available / safetyStock) * 100)) : 100;

        // Lượng thiếu hụt so với định mức an toàn
        const shortageToSafety = Math.max(0, safetyStock - available);
        // Lượng đề xuất đặt hàng chủ động (để đưa tồn kho lên mức 2x định mức an toàn)
        const targetRestockLevel = safetyStock * 2;
        const suggestedOrderQty =
          available <= safetyStock
            ? Math.max(minStock, targetRestockLevel - available)
            : minStock;
        const estimatedOrderCost = suggestedOrderQty * ing.costPrice;

        // Tìm nhà cung cấp gần nhất từ các lô hàng của nguyên liệu này
        const latestLot = lots.find((l) => l.ingredientId === ing.id && l.supplierName);
        const defaultSupplier =
          latestLot?.supplierName ||
          (ing.isPackaging ? 'Bao bì Tân Phát' : suppliers[0]?.name || 'Công ty Cà phê Việt');

        // Các món trong thực đơn phụ thuộc vào nguyên liệu này
        const dependentProducts = recipes
          .filter((r) => {
            const mItems = r.recipesBySize.M || [];
            return mItems.some((item) => item.ingredientId === ing.id);
          })
          .map((r) => products.find((p) => p.id === r.productId)?.name)
          .filter(Boolean) as string[];

        return {
          ...ing,
          actual,
          reserved,
          available,
          minStock,
          safetyStock,
          statusLevel,
          statusLabel,
          statusPriority,
          safetyCoveragePct,
          shortageToSafety,
          suggestedOrderQty,
          estimatedOrderCost,
          defaultSupplier,
          dependentProducts,
        };
      })
      .sort((a, b) => {
        if (a.statusPriority !== b.statusPriority) return a.statusPriority - b.statusPriority;
        return a.safetyCoveragePct - b.safetyCoveragePct;
      });
  }, [ingredients, lots, giuRecords, recipes, products, suppliers, orders]);

  const filteredSafetyStockStats = useMemo(() => {
    return safetyStockStats.filter((item) => {
      if (stockFilterMode === 'need_reorder' && item.statusLevel === 'safe') return false;
      if (
        stockFilterMode === 'below_min' &&
        item.statusLevel !== 'out' &&
        item.statusLevel !== 'below_min'
      ) {
        return false;
      }
      if (stockCategoryFilter === 'ingredient' && item.isPackaging) return false;
      if (stockCategoryFilter === 'packaging' && !item.isPackaging) return false;
      if (stockSearchQuery.trim()) {
        const q = stockSearchQuery.toLowerCase();
        const matchName = item.name.toLowerCase().includes(q);
        const matchId = item.id.toLowerCase().includes(q);
        const matchSupplier = item.defaultSupplier.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchSupplier) return false;
      }
      return true;
    });
  }, [safetyStockStats, stockFilterMode, stockCategoryFilter, stockSearchQuery]);

  const outOfStockCount = safetyStockStats.filter((i) => i.statusLevel === 'out').length;
  const belowMinCount = safetyStockStats.filter((i) => i.statusLevel === 'below_min').length;
  const nearSafetyCount = safetyStockStats.filter((i) => i.statusLevel === 'near_safety').length;
  const totalNeedReorderCount = outOfStockCount + belowMinCount + nearSafetyCount;
  const totalSuggestedRestockCost = safetyStockStats
    .filter((i) => i.statusLevel !== 'safe')
    .reduce((sum, i) => sum + i.estimatedOrderCost, 0);

  // Calculations for Overview (Hôm nay) — Single Source of Truth đồng bộ 100% với Quản trị viên & Thu ngân
  const todayFiltered = useMemo(
    () =>
      filterDataByPeriod({
        orders,
        stockVouchers,
        mode: 'day',
        anchorDate: todayISO,
      }),
    [orders, stockVouchers, todayISO]
  );

  const financialSummary = useMemo(
    () =>
      computeFinancialSummary({
        orders: todayFiltered.orders,
        stockVouchers: todayFiltered.stockVouchers,
        lots,
        products,
        branchId: myBranchId,
      }),
    [todayFiltered, lots, products, myBranchId]
  );

  const branchOrders = financialSummary.scopedOrders;
  const totalRevenue = financialSummary.totalRevenue;
  const branchImportVouchers = financialSummary.importVouchers;
  const totalCost = financialSummary.totalImportCost;
  const grossProfit = financialSummary.grossProfit;
  const grossProfitMargin = financialSummary.grossProfitMargin;
  const topProductsData = financialSummary.topProducts;
  const pieData = financialSummary.categorySales;
  const PIE_COLORS = ['#7d6254', '#4f7d5c', '#6366f1', '#0ea5e9', '#d97706'];

  // Multi-period Scientific Report Calculations (Tab 9: Báo cáo & Lãi gộp)
  const reportFiltered = useMemo(
    () =>
      filterDataByPeriod({
        orders,
        stockVouchers,
        mode: reportPeriodMode,
        anchorDate: reportAnchorDate,
        customFrom: reportCustomFrom,
        customTo: reportCustomTo,
        shiftSlot: reportPeriodMode === 'shift' ? reportShiftSlot : 'ALL',
      }),
    [orders, stockVouchers, reportPeriodMode, reportAnchorDate, reportCustomFrom, reportCustomTo, reportShiftSlot]
  );

  const reportSummary = useMemo(
    () =>
      computeFinancialSummary({
        orders: reportFiltered.orders,
        stockVouchers: reportFiltered.stockVouchers,
        lots,
        products,
        branchId: myBranchId,
      }),
    [reportFiltered, lots, products, myBranchId]
  );

  const reportShiftBreakdown = useMemo(
    () =>
      computeShiftBreakdown({
        orders,
        branchId: myBranchId,
        dateISO: reportAnchorDate,
      }),
    [orders, myBranchId, reportAnchorDate]
  );

  const reportPaymentBreakdown = useMemo(
    () => computePaymentBreakdown(reportSummary.paidOrders),
    [reportSummary.paidOrders]
  );

  const reportTrendSeries = useMemo(
    () =>
      computePeriodTrendSeries({
        orders: reportFiltered.orders,
        stockVouchers: reportFiltered.stockVouchers,
        lots,
        mode: reportPeriodMode,
        startDate: reportFiltered.range.startDate,
        endDate: reportFiltered.range.endDate,
        branchId: myBranchId,
      }),
    [reportFiltered, lots, reportPeriodMode, myBranchId]
  );

  const reportPeriodLabel =
    reportPeriodMode === 'shift' && reportShiftSlot !== 'ALL'
      ? `${reportShiftSlot} • Ngày ${formatISODateVN(reportAnchorDate)}`
      : reportFiltered.range.label;

  // Scientific Branch Audit Logs (Tab 10)
  const branchAuditLogs = useMemo(
    () => auditLogs.filter((log) => log.branchId === myBranchId),
    [auditLogs, myBranchId]
  );

  const auditCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: branchAuditLogs.length };
    AUDIT_CATEGORIES.forEach((c) => {
      counts[c.key] = 0;
    });
    branchAuditLogs.forEach((log) => {
      const cat = classifyAuditLog(log);
      counts[cat.key] = (counts[cat.key] || 0) + 1;
    });
    return counts;
  }, [branchAuditLogs]);

  const auditAvailableRoles = useMemo(
    () => Array.from(new Set(branchAuditLogs.map((l) => l.role))).sort(),
    [branchAuditLogs]
  );

  const filteredBranchAuditLogs = useMemo(() => {
    const q = auditSearchQuery.trim().toLowerCase();
    return branchAuditLogs.filter((log) => {
      if (auditCategoryFilter !== 'all' && classifyAuditLog(log).key !== auditCategoryFilter) {
        return false;
      }
      if (auditRoleFilter !== 'ALL' && log.role !== auditRoleFilter) {
        return false;
      }
      if (auditDateFilter) {
        const logDate = extractAuditDateISO(log.timestamp, todayISO);
        if (logDate !== auditDateFilter) return false;
      }
      if (q) {
        return (
          log.performerName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          log.role.toLowerCase().includes(q) ||
          log.targetId.toLowerCase().includes(q) ||
          log.targetType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [branchAuditLogs, auditCategoryFilter, auditRoleFilter, auditDateFilter, auditSearchQuery, todayISO]);

  const todayAuditCount = useMemo(
    () => branchAuditLogs.filter((l) => extractAuditDateISO(l.timestamp, todayISO) === todayISO).length,
    [branchAuditLogs, todayISO]
  );

  // Real-time Shift Revenue Trend (LineChart data)
  const [lineChartMode, setLineChartMode] = useState<'stream' | 'hourly'>('stream');
  const [nowClock, setNowClock] = useState<string>(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNowClock(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const parseMinutes = (hhmm: string): number => {
    const clean = (hhmm || '07:00').replace(/[^0-9:]/g, '');
    const parts = clean.split(':');
    const h = parseInt(parts[0] || '7', 10);
    const m = parseInt(parts[1] || '0', 10);
    return (isNaN(h) ? 7 : h) * 60 + (isNaN(m) ? 0 : m);
  };

  const formatMinutes = (mins: number): string => {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const shiftRevenueTrendData = useMemo(() => {
    const shiftStartStr = currentShift.openedAt || '07:00';
    const startMin = parseMinutes(shiftStartStr);
    const currentMin = Math.max(startMin + 60, parseMinutes(nowClock));

    const paidOrders = branchOrders
      .filter((o) => isPaidRevenueOrder(o))
      .map((o) => {
        const payHist = [...(o.history || [])]
          .reverse()
          .find((h) => h.toStatus?.includes('Đã thanh toán') || h.reason?.includes('Thanh toán'));
        const timeStr = payHist?.timestamp || o.createdAt || nowClock;
        return {
          id: o.id,
          time: timeStr,
          minutes: parseMinutes(timeStr),
          amount: o.total,
        };
      })
      .sort((a, b) => a.minutes - b.minutes);

    if (lineChartMode === 'hourly') {
      const startHour = Math.floor(startMin / 60);
      const endHour = Math.max(startHour + 4, Math.ceil(currentMin / 60));
      const slots: {
        time: string;
        revenue: number;
        cumulativeRevenue: number;
        orderCount: number;
        note: string;
      }[] = [];

      let runningTotal = 0;
      for (let h = startHour; h <= Math.min(23, endHour); h++) {
        const slotStart = h * 60;
        const slotEnd = h * 60 + 59;
        const inSlot = paidOrders.filter((p) => p.minutes >= slotStart && p.minutes <= slotEnd);
        const slotRev = inSlot.reduce((s, p) => s + p.amount, 0);
        runningTotal += slotRev;
        slots.push({
          time: `${String(h).padStart(2, '0')}:00`,
          revenue: slotRev,
          cumulativeRevenue: runningTotal,
          orderCount: inSlot.length,
          note: inSlot.length > 0 ? `${inSlot.length} đơn đã thu` : 'Chưa phát sinh đơn',
        });
      }
      return slots;
    }

    // Stream mode: shift start -> each hourly checkpoint & each real-time paid order -> current clock
    const rawEvents: { minutes: number; time: string; amount: number; orderId?: string }[] = [
      { minutes: startMin, time: `${shiftStartStr} (Mở ca)`, amount: 0 },
    ];

    const startHour = Math.floor(startMin / 60) + 1;
    const endHour = Math.floor(currentMin / 60);
    for (let h = startHour; h <= endHour; h++) {
      const m = h * 60;
      const hasOrderAtExactMinute = paidOrders.some((p) => Math.abs(p.minutes - m) <= 1);
      if (!hasOrderAtExactMinute) {
        rawEvents.push({ minutes: m, time: formatMinutes(m), amount: 0 });
      }
    }

    paidOrders.forEach((p) => {
      rawEvents.push({
        minutes: p.minutes,
        time: `${p.time} (${p.id})`,
        amount: p.amount,
        orderId: p.id,
      });
    });

    if (!paidOrders.some((p) => Math.abs(p.minutes - currentMin) <= 1)) {
      rawEvents.push({
        minutes: currentMin,
        time: `${nowClock} (Hiện tại)`,
        amount: 0,
      });
    }

    rawEvents.sort((a, b) => a.minutes - b.minutes);

    let cumulative = 0;
    return rawEvents.map((ev) => {
      cumulative += ev.amount;
      return {
        time: ev.time,
        revenue: ev.amount,
        cumulativeRevenue: cumulative,
        orderCount: ev.orderId ? 1 : 0,
        note: ev.orderId ? `Đơn ${ev.orderId}` : 'Mốc thời gian ca',
      };
    });
  }, [branchOrders, currentShift.openedAt, nowClock, lineChartMode]);

  const paidOrdersCount = financialSummary.paidOrdersCount;
  const averageOrderValue = financialSummary.averageOrderValue;

  const pendingApprovalsCount = approvals.filter(
    (a) =>
      a.status === 'Chờ duyệt' &&
      (currentUser?.role === 'Quản trị viên' || !a.branchId || a.branchId === myBranchId)
  ).length;

  // Financial Report Print/PDF Preview Modal state
  const [showFinancialPrintModal, setShowFinancialPrintModal] = useState(false);

  const buildReportPayload = (): FinancialReportPayload => {
    const nowFormatted = `${reportPeriodLabel} (Xuất lúc ${new Date().toLocaleDateString('vi-VN')} ${new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    })})`;
    return {
      branch: myBranch,
      branchId: myBranchId,
      exporterName: currentUser?.name || 'Cửa hàng trưởng',
      exporterRole: currentUser?.role || 'Cửa hàng trưởng',
      shift: currentShift,
      reportDate: nowFormatted,
      totalRevenue: reportSummary.totalRevenue,
      totalCost: reportSummary.totalImportCost,
      grossProfit: reportSummary.grossProfit,
      grossProfitMargin: reportSummary.grossProfitMargin,
      paidOrdersCount: reportSummary.paidOrdersCount,
      averageOrderValue: reportSummary.averageOrderValue,
      orders: reportSummary.scopedOrders,
      importVouchers: reportSummary.importVouchers,
      topProducts: reportSummary.topProducts,
      categorySales: reportSummary.categorySales,
      shiftTrend: shiftRevenueTrendData,
    };
  };

  const handleExportExcel = () => {
    const payload = buildReportPayload();
    exportFinancialReportToExcel(payload);
    addAuditLog(
      'Xuất báo cáo Excel',
      'BaoCaoTaiChinh',
      myBranchId,
      `Xuất báo cáo kỳ [${reportPeriodLabel}] chi nhánh ${myBranchId} ra file Excel (.xls)`
    );
    showNotice(
      'ok',
      `Đã xuất Báo cáo Tài chính (${reportPeriodLabel}) chi nhánh ${myBranchId} ra file Excel (.xls)!`
    );
  };

  const handleExportPdf = () => {
    const payload = buildReportPayload();
    exportFinancialReportToPdfFile(payload);
    addAuditLog(
      'Xuất báo cáo PDF',
      'BaoCaoTaiChinh',
      myBranchId,
      `Xuất báo cáo kỳ [${reportPeriodLabel}] chi nhánh ${myBranchId} ra file PDF (.pdf)`
    );
    showNotice(
      'ok',
      `Đã tải xuống Báo cáo Tài chính (${reportPeriodLabel}) chi nhánh ${myBranchId} định dạng PDF!`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Tab Navigation */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 shadow-sm border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7d6254]/15 dark:bg-[#7d6254]/30 flex items-center justify-center text-[#7d6254] dark:text-[#c4a482]">
            <LayoutDashboard size={22} />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100">
              Bảng Điều Hành Cửa Hàng Trưởng
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#7d6254]/15 text-[#7d6254] dark:text-amber-300">
              {myBranch ? `${myBranch.name} (${myBranch.id})` : `Chi nhánh (${myBranchId})`}
            </span>
          </div>
        </div>

        {/* Tab Switcher (B2: Không có tab Vai trò/Quyền, không có tab Chi nhánh) */}
        {allowedTabs.length > 0 && (
          <div className="w-full flex flex-wrap items-center gap-1.5 bg-stone-100 dark:bg-stone-900/60 p-1.5 rounded-xl">
            {[
              { id: 'overview', label: '1. Tổng quan', icon: LayoutDashboard, allowed: canOverview },
              {
                id: 'inventory',
                label: '2. Kho & Cảnh báo',
                icon: Boxes,
                badge: totalNeedReorderCount,
                allowed: canInventory,
              },
              { id: 'tables', label: '3. Bàn & Mã QR', icon: QrCode, allowed: canTables },
              {
                id: 'approvals',
                label: '4. Duyệt từ xa',
                icon: ShieldCheck,
                badge: pendingApprovalsCount,
                allowed: canApprovals,
              },
              { id: 'menu', label: '5. Thực đơn & Giá', icon: Coffee, allowed: canMenu },
              { id: 'recipes', label: '6. Công thức & Định mức', icon: BookOpen, allowed: canRecipes },
              { id: 'staff', label: '7. Nhân sự Chi nhánh', icon: Users, allowed: canStaff },
              { id: 'schedules', label: '8. Lịch ca & Nhiệm vụ', icon: Calendar, allowed: canSchedules },
              { id: 'promos', label: '9. Khuyến mãi', icon: Tag, allowed: canPromos },
              { id: 'reports', label: '10. Báo cáo & Lãi gộp', icon: BarChart3, allowed: canReports },
              { id: 'audit', label: '11. Nhật ký Chi nhánh', icon: ClipboardList, allowed: canAudit },
            ]
              .filter((tab) => tab.allowed)
              .map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-2.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition relative ${
                      activeTab === tab.id
                        ? 'bg-[#7d6254] text-white shadow font-bold'
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                    }`}
                  >
                    <Icon size={14} />
                    {tab.label}
                    {tab.badge ? (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] inline-flex items-center justify-center font-bold leading-none whitespace-nowrap shrink-0">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* Notice alert */}
      {notice && (
        <div
          className={`p-4 rounded-xl flex items-center gap-3 text-sm shadow ${
            notice.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span className="font-medium">{notice.text}</span>
        </div>
      )}

      {allowedTabs.length === 0 && (
        <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-10 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
            <Lock size={22} />
          </div>
          <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
            Tài khoản chưa được cấp quyền trên Bảng Điều Hành Cửa Hàng Trưởng
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Quản trị viên đã tắt các quyền điều hành tương ứng trong Ma trận Phân quyền (RBAC). Vui lòng liên hệ Quản trị viên để được cấp lại quyền.
          </p>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: 'easeInOut' }}
          className="w-full"
        >
          {/* TAB 1: TỔNG QUAN */}
          {activeTab === 'overview' && canOverview && (
        <div className="space-y-6">
          {/* Key Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                <span>DOANH THU ĐÃ THU</span>
                <DollarSign className="text-emerald-500" size={18} />
              </div>
              <div className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100">
                {totalRevenue.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                <TrendingUp size={12} />
                {paidOrdersCount} đơn thanh toán ({myBranchId})
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                <span>CHI PHÍ NHẬP KHO</span>
                <ShoppingBag className="text-amber-500" size={18} />
              </div>
              <div className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100">
                {Math.round(totalCost).toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-stone-400 mt-1">
                Tổng chi phí từ {branchImportVouchers.length} phiếu nhập kho
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                <span>LỢI NHUẬN GỘP</span>
                <Percent className="text-blue-500" size={18} />
              </div>
              <div className="text-2xl font-black font-mono text-[#7d6254] dark:text-[#c4a482]">
                {Math.round(grossProfit).toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-blue-600 font-semibold mt-1">
                Doanh thu − Tổng chi phí nhập kho ({grossProfitMargin}%)
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                <span>TRẠNG THÁI CA & DUYỆT</span>
                <ShieldCheck className="text-purple-500" size={18} />
              </div>
              <div className="text-2xl font-black text-stone-900 dark:text-stone-100">
                {currentShift.isClosed ? 'Đã đóng ca' : `Ca #${currentShift.id} (Mở)`}
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                {pendingApprovalsCount > 0 ? (
                  <span className="text-red-500 font-bold">{pendingApprovalsCount} yêu cầu chờ duyệt!</span>
                ) : (
                  'Không có yêu cầu chờ duyệt'
                )}
              </div>
            </div>
          </div>

          {/* Real-time Shift Revenue Trend LineChart */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                  <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-1.5">
                    <Activity className="text-[#7d6254]" size={17} />
                    Biểu Đồ Đường Doanh Thu Theo Thời Gian Thực Trong Ca Làm Việc (Ca #{currentShift.id})
                  </h3>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 text-[11px] font-semibold inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
                  <Clock size={13} className="text-[#7d6254] shrink-0" />
                  <span>AOV: <strong className="font-mono tabular-nums">{averageOrderValue.toLocaleString('vi-VN')} đ/đơn</strong></span>
                </div>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap shrink-0"
                  title="Xuất báo cáo doanh thu & tài chính ra file Excel (.xls 4 Sheet)"
                >
                  <FileSpreadsheet size={13} />
                  <span>Xuất Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFinancialPrintModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition whitespace-nowrap shrink-0"
                  title="Xem bản in A4 và tải xuống file PDF (.pdf)"
                >
                  <FileText size={13} />
                  <span>Xuất PDF / In</span>
                </button>

                <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl text-[11px] font-bold overflow-x-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => setLineChartMode('stream')}
                    className={`px-2.5 py-1 rounded-lg transition whitespace-nowrap shrink-0 ${
                      lineChartMode === 'stream'
                        ? 'bg-[#7d6254] text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Theo dòng thời gian thực
                  </button>
                  <button
                    type="button"
                    onClick={() => setLineChartMode('hourly')}
                    className={`px-2.5 py-1 rounded-lg transition whitespace-nowrap shrink-0 ${
                      lineChartMode === 'hourly'
                        ? 'bg-[#7d6254] text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Theo khung giờ ca
                  </button>
                </div>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={shiftRevenueTrendData} margin={{ top: 12, right: 24, left: 8, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.22} />
                  <XAxis
                    dataKey="time"
                    tick={{ fontSize: 11, fontWeight: 600 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(val: number) =>
                      val >= 1000000
                        ? `${(val / 1000000).toFixed(1)}M`
                        : val >= 1000
                        ? `${Math.round(val / 1000)}k`
                        : `${val}`
                    }
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${Number(val).toLocaleString('vi-VN')} đ`, name]}
                    labelFormatter={(label) => `Thời điểm: ${label}`}
                    contentStyle={{
                      borderRadius: 12,
                      fontSize: 12,
                      border: '1px solid #d6cfc7',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                  <Line
                    type="monotone"
                    dataKey="cumulativeRevenue"
                    name="Doanh thu lũy kế ca (VND)"
                    stroke="#7d6254"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#7d6254', strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 6, fill: '#4a382d' }}
                    isAnimationActive={true}
                  />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    name="Doanh thu phát sinh tại mốc (VND)"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    strokeDasharray="4 4"
                    dot={{ r: 3.5, fill: '#10b981' }}
                    activeDot={{ r: 5, fill: '#059669' }}
                    isAnimationActive={true}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* BẢNG THỐNG KÊ NGUYÊN VẬT LIỆU SẮP HẾT DỰA TRÊN ĐỊNH MỨC TỒN KHO AN TOÀN */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
            {/* Header & Quick Batch Order Button */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-700 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="text-amber-500" size={19} />
                  <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                    Bảng Thống Kê Nguyên Vật Liệu Sắp Hết & Định Mức Tồn Kho An Toàn
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    {totalNeedReorderCount} mặt hàng cần đặt
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canInventory && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('inventory')}
                    className="px-3.5 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-700 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Boxes size={15} />
                    <span>Mở Kho chi nhánh</span>
                  </button>
                )}
                {totalNeedReorderCount > 0 && canQuickImport && (
                  <button
                    type="button"
                    onClick={() => {
                      const defaultExpiry = new Date(Date.now() + 90 * 86400000)
                        .toISOString()
                        .split('T')[0];
                      const itemsToOrder = safetyStockStats.filter((i) => i.statusLevel !== 'safe');
                      let orderedCount = 0;
                      let totalSpent = 0;
                      itemsToOrder.forEach((item) => {
                        const res = receiveStockLot(
                          item.id,
                          item.suggestedOrderQty,
                          item.costPrice,
                          item.isPackaging ? null : defaultExpiry,
                          item.defaultSupplier
                        );
                        if (res.success) {
                          orderedCount++;
                          totalSpent += item.suggestedOrderQty * item.costPrice;
                        }
                      });
                      if (orderedCount > 0) {
                        showNotice(
                          'ok',
                          `Đã đặt hàng & lập ${orderedCount} Phiếu Nhập Kho bổ sung thành công (Tổng chi phí: ${totalSpent.toLocaleString('vi-VN')} đ)!`
                        );
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#7d6254] hover:bg-[#664f43] text-white text-xs font-bold shadow-sm transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-95"
                  >
                    <Plus size={15} />
                    <span>
                      Đặt hàng nhanh tất cả ({totalNeedReorderCount} NVL •{' '}
                      {totalSuggestedRestockCost.toLocaleString('vi-VN')} đ)
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50">
                <div className="text-[11px] font-bold text-red-700 dark:text-red-300 uppercase">
                  1. Đã hết hàng (Khả dụng = 0)
                </div>
                <div className="text-xl font-black font-mono text-red-600 dark:text-red-400 mt-1">
                  {outOfStockCount} <span className="text-xs font-semibold">mặt hàng</span>
                </div>
                <div className="text-[10px] text-red-600/80 dark:text-red-300/80 mt-0.5">
                  Đang tự động khóa món liên quan trên POS/QR
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50">
                <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                  2. Dưới mức tối thiểu (≤ Min)
                </div>
                <div className="text-xl font-black font-mono text-amber-700 dark:text-amber-400 mt-1">
                  {belowMinCount} <span className="text-xs font-semibold">mặt hàng</span>
                </div>
                <div className="text-[10px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                  Cần ưu tiên đặt hàng bổ sung trong ca
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/50">
                <div className="text-[11px] font-bold text-blue-800 dark:text-blue-300 uppercase">
                  3. Sắp chạm ngưỡng an toàn
                </div>
                <div className="text-xl font-black font-mono text-blue-700 dark:text-blue-400 mt-1">
                  {nearSafetyCount} <span className="text-xs font-semibold">mặt hàng</span>
                </div>
                <div className="text-[10px] text-blue-700/80 dark:text-blue-300/80 mt-0.5">
                  Tồn khả dụng ≤ 150% định mức tối thiểu
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-100/90 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700">
                <div className="text-[11px] font-bold text-stone-600 dark:text-stone-300 uppercase">
                  4. Dự toán chi phí đặt bù
                </div>
                <div className="text-xl font-black font-mono text-[#7d6254] dark:text-[#c4a482] mt-1">
                  {totalSuggestedRestockCost.toLocaleString('vi-VN')} đ
                </div>
                <div className="text-[10px] text-stone-500 mt-0.5">
                  Tính theo định mức nhập bù chuẩn an toàn
                </div>
              </div>
            </div>

            {/* Filter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-stone-100 dark:bg-stone-900 p-1 rounded-xl text-xs font-bold overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setStockFilterMode('need_reorder')}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                    stockFilterMode === 'need_reorder'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  Cần chủ động đặt hàng ({totalNeedReorderCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStockFilterMode('below_min')}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                    stockFilterMode === 'below_min'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  Khẩn cấp / Dưới mức tối thiểu ({outOfStockCount + belowMinCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStockFilterMode('all')}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                    stockFilterMode === 'all'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  Tất cả nguyên vật liệu ({safetyStockStats.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={stockCategoryFilter}
                  onChange={(e) => setStockCategoryFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold outline-none"
                >
                  <option value="all">Tất cả nhóm NVL</option>
                  <option value="ingredient">Nguyên liệu pha chế & Bánh</option>
                  <option value="packaging">Bao bì & Vật tư tiêu hao</option>
                </select>

                <div className="relative">
                  <input
                    type="text"
                    value={stockSearchQuery}
                    onChange={(e) => setStockSearchQuery(e.target.value)}
                    placeholder="Tìm tên NVL, mã, nhà cung cấp..."
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs outline-none w-56"
                  />
                  <Search size={14} className="absolute left-2.5 top-2 text-stone-400" />
                </div>
              </div>
            </div>

            {/* Statistical Table */}
            <div className="w-full overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-900/70 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="p-3 font-bold whitespace-nowrap">Nguyên vật liệu & Món ảnh hưởng</th>
                    <th className="p-3 font-bold text-right whitespace-nowrap">Tồn thực tế / Đang giữ</th>
                    <th className="p-3 font-bold text-right whitespace-nowrap">Tồn khả dụng</th>
                    <th className="p-3 font-bold text-center whitespace-nowrap">Định mức Tối thiểu / An toàn</th>
                    <th className="p-3 font-bold text-center whitespace-nowrap">Tỷ lệ phủ an toàn</th>
                    <th className="p-3 font-bold text-center whitespace-nowrap">Mức độ cảnh báo</th>
                    <th className="p-3 font-bold text-right whitespace-nowrap">Đề xuất đặt hàng & Chi phí</th>
                    <th className="p-3 font-bold text-center whitespace-nowrap">Chủ động đặt hàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                  {filteredSafetyStockStats.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-stone-400">
                        Không có nguyên vật liệu nào trong bộ lọc hiện tại. Bấm{' '}
                        <button
                          type="button"
                          onClick={() => setStockFilterMode('all')}
                          className="text-[#7d6254] font-bold underline"
                        >
                          Xem tất cả nguyên vật liệu ({safetyStockStats.length})
                        </button>{' '}
                        để kiểm tra toàn bộ định mức tồn kho an toàn.
                      </td>
                    </tr>
                  ) : (
                    filteredSafetyStockStats.map((item) => {
                      const isEditingMin = editingMinStockId === item.id;
                      return (
                        <tr
                          key={item.id}
                          className={`transition ${
                            item.statusLevel === 'out'
                              ? 'bg-red-50/50 dark:bg-red-950/20 hover:bg-red-50/80'
                              : item.statusLevel === 'below_min'
                              ? 'bg-amber-50/40 dark:bg-amber-950/15 hover:bg-amber-50/70'
                              : item.statusLevel === 'near_safety'
                              ? 'bg-blue-50/30 dark:bg-blue-950/10 hover:bg-blue-50/50'
                              : 'hover:bg-stone-50/80 dark:hover:bg-stone-700/20'
                          }`}
                        >
                          {/* Col 1: Name, Code, Affected Menu Items */}
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-stone-900 dark:text-stone-100 text-xs">
                                {item.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-stone-100 dark:bg-stone-700 text-stone-500 dark:text-stone-300">
                                {item.id}
                              </span>
                              {item.isPackaging && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-stone-200 dark:bg-stone-600 text-stone-700 dark:text-stone-200">
                                  Bao bì
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              NCC: <strong className="text-stone-700 dark:text-stone-300">{item.defaultSupplier}</strong>
                            </div>
                            {item.dependentProducts.length > 0 && (
                              <div className="text-[10px] text-stone-400 mt-0.5 line-clamp-1" title={item.dependentProducts.join(', ')}>
                                Món dùng ({item.dependentProducts.length}): {item.dependentProducts.slice(0, 3).join(', ')}
                                {item.dependentProducts.length > 3 ? ` +${item.dependentProducts.length - 3} món` : ''}
                              </div>
                            )}
                          </td>

                          {/* Col 2: Actual / Reserved */}
                          <td className="p-3 text-right font-mono">
                            <div className="text-stone-800 dark:text-stone-200 font-semibold">
                              Thực tế: {item.actual.toLocaleString('vi-VN')} {item.unit}
                            </div>
                            <div className="text-[11px] text-amber-600 dark:text-amber-400">
                              Đang giữ: {item.reserved.toLocaleString('vi-VN')} {item.unit}
                            </div>
                          </td>

                          {/* Col 3: Available Stock */}
                          <td className="p-3 text-right font-mono">
                            <div
                              className={`text-sm font-black ${
                                item.statusLevel === 'out'
                                  ? 'text-red-600 dark:text-red-400'
                                  : item.statusLevel === 'below_min'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : item.statusLevel === 'near_safety'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {item.available.toLocaleString('vi-VN')} {item.unit}
                            </div>
                            {item.shortageToSafety > 0 ? (
                              <div className="text-[10px] text-red-500 font-semibold">
                                Thiếu hụt: -{item.shortageToSafety.toLocaleString('vi-VN')} {item.unit} so với mức an toàn
                              </div>
                            ) : (
                              <div className="text-[10px] text-emerald-600">
                                Dư an toàn: +{(item.available - item.safetyStock).toLocaleString('vi-VN')} {item.unit}
                              </div>
                            )}
                          </td>

                          {/* Col 4: Min Stock & Safety Stock (Editable MinStock) */}
                          <td className="p-3 text-center font-mono">
                            {isEditingMin ? (
                              <div className="flex items-center justify-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={editingMinStockVal}
                                  onChange={(e) => setEditingMinStockVal(Number(e.target.value))}
                                  className="w-20 px-2 py-1 rounded border border-stone-300 dark:border-stone-600 text-right font-mono bg-white dark:bg-stone-900 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = updateIngredientMinStock(item.id, editingMinStockVal);
                                    if (res.success) {
                                      setEditingMinStockId(null);
                                      showNotice(
                                        'ok',
                                        `Đã cập nhật định mức tối thiểu của ${item.name} thành ${editingMinStockVal.toLocaleString('vi-VN')} ${item.unit}!`
                                      );
                                    } else {
                                      showNotice('err', res.error || 'Lỗi cập nhật định mức');
                                    }
                                  }}
                                  className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-700"
                                  title="Lưu định mức"
                                >
                                  <Check size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMinStockId(null)}
                                  className="p-1 rounded bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200"
                                  title="Hủy"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-center">
                                <div className="flex items-center gap-1 text-stone-700 dark:text-stone-300">
                                  <span>Tối thiểu: <strong>{item.minStock.toLocaleString('vi-VN')}</strong></span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMinStockId(item.id);
                                      setEditingMinStockVal(item.minStock);
                                    }}
                                    className="text-stone-400 hover:text-[#7d6254] p-0.5"
                                    title="Điều chỉnh định mức tồn tối thiểu"
                                  >
                                    <Edit2 size={11} />
                                  </button>
                                </div>
                                <div className="text-[11px] font-bold text-[#7d6254] dark:text-amber-300">
                                  An toàn: {item.safetyStock.toLocaleString('vi-VN')} {item.unit}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Col 5: Coverage Bar */}
                          <td className="p-3 text-center">
                            <div className="w-28 mx-auto space-y-1">
                              <div className="flex justify-between text-[10px] font-mono font-bold">
                                <span>{item.safetyCoveragePct}%</span>
                                <span className="text-stone-400">Mốc 100%</span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    item.statusLevel === 'out'
                                      ? 'bg-red-600'
                                      : item.statusLevel === 'below_min'
                                      ? 'bg-amber-500'
                                      : item.statusLevel === 'near_safety'
                                      ? 'bg-blue-500'
                                      : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${Math.min(100, item.safetyCoveragePct)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Col 6: Status Badge */}
                          <td className="p-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase whitespace-nowrap shrink-0 ${
                                item.statusLevel === 'out'
                                  ? 'bg-red-100 text-red-800 dark:bg-red-950/80 dark:text-red-300 border border-red-300'
                                  : item.statusLevel === 'below_min'
                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300'
                                  : item.statusLevel === 'near_safety'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-300'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                              }`}
                            >
                              {item.statusLabel}
                            </span>
                          </td>

                          {/* Col 7: Suggested Reorder Qty & Cost */}
                          <td className="p-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="font-bold text-stone-900 dark:text-stone-100">
                              Đề xuất: +{item.suggestedOrderQty.toLocaleString('vi-VN')} {item.unit}
                            </div>
                            <div className="text-[11px] text-[#7d6254] dark:text-amber-300 font-bold">
                              ≈ {item.estimatedOrderCost.toLocaleString('vi-VN')} đ
                            </div>
                            <div className="text-[10px] text-stone-400">
                              ({item.costPrice.toLocaleString('vi-VN')} đ/{item.unit})
                            </div>
                          </td>

                          {/* Col 8: Proactive Order Button */}
                          <td className="p-3 text-center whitespace-nowrap">
                            {canQuickImport ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const defaultExpiry = new Date(Date.now() + 90 * 86400000)
                                    .toISOString()
                                    .split('T')[0];
                                  setRestockModalItem({
                                    ingredientId: item.id,
                                    ingredientName: item.name,
                                    unit: item.unit,
                                    quantity: item.suggestedOrderQty,
                                    unitPrice: item.costPrice,
                                    supplierName: item.defaultSupplier,
                                    expiryDate:
                                      item.isPackaging ||
                                      ingredients.find((i) => i.id === item.id)?.isDailyConsumable
                                        ? ''
                                        : defaultExpiry,
                                  });
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                                  item.statusLevel === 'out' || item.statusLevel === 'below_min'
                                    ? 'bg-red-600 hover:bg-red-700 text-white'
                                    : item.statusLevel === 'near_safety'
                                    ? 'bg-amber-500 hover:bg-amber-600 text-stone-950'
                                    : 'bg-stone-100 hover:bg-[#7d6254] text-stone-700 hover:text-white dark:bg-stone-700 dark:text-stone-200'
                                }`}
                              >
                                <ShoppingBag size={13} />
                                <span>Đặt hàng ngay</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-stone-400 font-semibold">Chỉ xem</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal / Inline Drawer for Proactive Purchase Order Confirmation */}
            {restockModalItem && (
              <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-stone-900 border-2 border-[#7d6254] shadow-lg space-y-3">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="text-[#7d6254]" size={18} />
                    <div>
                      <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                        Phiếu Đặt Hàng & Nhập Bổ Sung Chủ Động: {restockModalItem.ingredientName}
                      </h4>
                      <p className="text-[11px] text-stone-500">
                        Tự động lập Phiếu Nhập Kho, cộng tồn lô mới theo chuẩn FEFO và ghi nhận chi phí vào Báo cáo lợi nhuận gộp.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestockModalItem(null)}
                    className="p-1 text-stone-400 hover:text-stone-700"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Số lượng đặt nhập ({restockModalItem.unit})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={restockModalItem.quantity}
                      onChange={(e) =>
                        setRestockModalItem({
                          ...restockModalItem,
                          quantity: Math.max(1, Number(e.target.value)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Giá nhập / {restockModalItem.unit} (VND)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={restockModalItem.unitPrice}
                      onChange={(e) =>
                        setRestockModalItem({
                          ...restockModalItem,
                          unitPrice: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Nhà cung cấp
                    </label>
                    <select
                      value={restockModalItem.supplierName}
                      onChange={(e) =>
                        setRestockModalItem({
                          ...restockModalItem,
                          supplierName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-semibold"
                    >
                      {restockModalItem.supplierName &&
                        !suppliers.some((sup) => sup.name === restockModalItem.supplierName) && (
                          <option value={restockModalItem.supplierName}>
                            {restockModalItem.supplierName}
                          </option>
                        )}
                      {suppliers.map((sup) => (
                        <option key={sup.id} value={sup.name}>
                          {sup.name} ({sup.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Hạn sử dụng lô mới (FEFO)
                    </label>
                    <input
                      type="date"
                      value={restockModalItem.expiryDate}
                      onChange={(e) =>
                        setRestockModalItem({
                          ...restockModalItem,
                          expiryDate: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-700">
                  <div className="text-xs">
                    Tổng chi phí phiếu nhập:{' '}
                    <strong className="text-base font-mono font-black text-[#7d6254] dark:text-amber-300">
                      {(restockModalItem.quantity * restockModalItem.unitPrice).toLocaleString('vi-VN')} đ
                    </strong>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRestockModalItem(null)}
                      className="px-3 py-2 rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = receiveStockLot(
                          restockModalItem.ingredientId,
                          restockModalItem.quantity,
                          restockModalItem.unitPrice,
                          restockModalItem.expiryDate ? restockModalItem.expiryDate : null,
                          restockModalItem.supplierName
                        );
                        if (res.success) {
                          const total = restockModalItem.quantity * restockModalItem.unitPrice;
                          showNotice(
                            'ok',
                            `Đã đặt hàng & nhập bổ sung ${restockModalItem.quantity.toLocaleString('vi-VN')} ${restockModalItem.unit} ${restockModalItem.ingredientName} từ ${restockModalItem.supplierName} (Tổng chi phí: ${total.toLocaleString('vi-VN')} đ)!`
                          );
                          setRestockModalItem(null);
                        } else {
                          showNotice('err', res.error || 'Không thể tạo phiếu đặt hàng nhập kho.');
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={15} />
                      <span>Xác nhận Đặt hàng & Nhập kho ngay</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KHO & CẢNH BÁO CHI NHÁNH (NHÚNG ĐẦY ĐỦ MÀN HÌNH KHO HÀNG) */}
      {activeTab === 'inventory' && canInventory && <WarehouseScreen embedded />}

      {/* TAB 5: THỰC ĐƠN & GIÁ */}
      {activeTab === 'menu' && canMenu && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-200 dark:border-stone-700 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                  Danh mục món &amp; Bảng giá S/M/L ({products.length} sản phẩm)
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Cửa hàng trưởng được phép chỉnh sửa tên món, nhóm thực đơn, bảng giá S/M/L và trạng thái kinh doanh.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <input
                    type="text"
                    value={menuSearchQuery}
                    onChange={(e) => setMenuSearchQuery(e.target.value)}
                    placeholder="Tìm tên món, mã món..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/40 w-48"
                  />
                  <Search size={13} className="absolute left-2.5 top-2 text-stone-400" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['Tất cả', 'Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                        menuCategoryFilter === cat
                          ? 'bg-[#7d6254] text-white'
                          : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                      }`}
                    >
                      {cat} ({cat === 'Tất cả' ? products.length : products.filter((p) => p.category === cat).length})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="p-3.5 font-bold whitespace-nowrap">Ảnh</th>
                    <th className="p-3.5 font-bold whitespace-nowrap">Mã &amp; Tên món</th>
                    <th className="p-3.5 font-bold whitespace-nowrap">Nhóm</th>
                    <th className="p-3.5 font-bold text-right whitespace-nowrap">Giá Size S</th>
                    <th className="p-3.5 font-bold text-right whitespace-nowrap">Giá Size M</th>
                    <th className="p-3.5 font-bold text-right whitespace-nowrap">Giá Size L</th>
                    <th className="p-3.5 font-bold text-right whitespace-nowrap">Giá vốn (Cost M)</th>
                    <th className="p-3.5 font-bold text-center whitespace-nowrap">Khả năng đáp ứng</th>
                    <th className="p-3.5 font-bold text-center whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                  {products
                    .filter((prod) => menuCategoryFilter === 'Tất cả' || prod.category === menuCategoryFilter)
                    .filter((prod) => {
                      const q = menuSearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        prod.name.toLowerCase().includes(q) ||
                        prod.code.toLowerCase().includes(q) ||
                        prod.category.toLowerCase().includes(q)
                      );
                    })
                    .map((prod) => {
                      const costM = calculateRecipeCost(prod.id, 'M');
                      const maxInfo = getProductMaxQty(prod.id, 'M', []);
                      const isEditing = editingProductId === prod.id;

                      return (
                        <tr
                          key={prod.id}
                          className={
                            isEditing
                              ? 'bg-amber-50/70 dark:bg-amber-950/20'
                              : 'hover:bg-stone-50/80 dark:hover:bg-stone-700/20'
                          }
                        >
                          <td className="p-3.5 whitespace-nowrap">
                            <ProductImage
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="w-10 h-10 rounded-lg object-cover shrink-0"
                            />
                          </td>
                          <td className="p-3.5 min-w-[200px] whitespace-normal break-words">
                            {isEditing ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  value={editProductName}
                                  onChange={(e) => setEditProductName(e.target.value)}
                                  placeholder="Nhập tên món..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#7d6254] font-bold text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                                />
                                <div className="text-[10px] font-mono text-stone-400">Mã món: {prod.code}</div>
                              </div>
                            ) : (
                              <>
                                <div className="font-bold text-stone-900 dark:text-stone-100">{prod.name}</div>
                                <div className="text-[11px] font-mono text-stone-400">{prod.code}</div>
                              </>
                            )}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            {isEditing ? (
                              <select
                                value={editProductCategory}
                                onChange={(e) => setEditProductCategory(e.target.value as Product['category'])}
                                className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                              >
                                {(['Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'] as Product['category'][]).map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
                                {prod.category}
                              </span>
                            )}
                          </td>

                          {/* Price S */}
                          <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                value={editPriceS}
                                onChange={(e) => setEditPriceS(Number(e.target.value))}
                                className="w-24 px-2 py-1 rounded-lg border border-stone-300 text-right font-mono bg-white dark:bg-stone-900"
                              />
                            ) : prod.priceBySize.S ? (
                              `${prod.priceBySize.S.toLocaleString('vi-VN')} đ`
                            ) : (
                              '-'
                            )}
                          </td>

                          {/* Price M */}
                          <td className="p-3.5 text-right font-mono tabular-nums font-bold text-[#7d6254] dark:text-[#c4a482] whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="number"
                                min={1000}
                                step={1000}
                                value={editPriceM}
                                onChange={(e) => setEditPriceM(Number(e.target.value))}
                                className="w-24 px-2 py-1 rounded-lg border border-[#7d6254] text-right font-mono bg-white dark:bg-stone-900"
                              />
                            ) : (
                              `${prod.priceBySize.M.toLocaleString('vi-VN')} đ`
                            )}
                          </td>

                          {/* Price L */}
                          <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                value={editPriceL}
                                onChange={(e) => setEditPriceL(Number(e.target.value))}
                                className="w-24 px-2 py-1 rounded-lg border border-stone-300 text-right font-mono bg-white dark:bg-stone-900"
                              />
                            ) : prod.priceBySize.L ? (
                              `${prod.priceBySize.L.toLocaleString('vi-VN')} đ`
                            ) : (
                              '-'
                            )}
                          </td>

                          {/* Cost M */}
                          <td className="p-3.5 text-right font-mono tabular-nums text-stone-500 whitespace-nowrap">
                            {costM.toLocaleString('vi-VN')} đ
                          </td>

                          {/* Live Availability & Business Status */}
                          <td className="p-3.5 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-1">
                              {!prod.isActive ? (
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
                                  Tạm ngừng bán
                                </span>
                              ) : maxInfo.maxQty <= 0 ? (
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 border border-red-200 whitespace-nowrap shrink-0">
                                  Hết nguyên liệu
                                </span>
                              ) : maxInfo.maxQty <= 5 ? (
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
                                  Còn tối đa {maxInfo.maxQty}
                                </span>
                              ) : (
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap shrink-0">
                                  Đáp ứng: {maxInfo.maxQty}
                                </span>
                              )}
                              {maxInfo.limitingIngredientName && maxInfo.maxQty <= 5 && (
                                <span className="text-[10px] text-stone-400">
                                  Giới hạn: {maxInfo.limitingIngredientName}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Action buttons */}
                          <td className="p-3.5 text-center whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const trimmedName = editProductName.trim();
                                    if (!trimmedName) {
                                      showNotice('err', 'Tên món không được để trống.');
                                      return;
                                    }
                                    const res = updateProduct(prod.id, {
                                      name: trimmedName,
                                      category: editProductCategory,
                                      priceBySize: {
                                        S: editPriceS > 0 ? editPriceS : undefined,
                                        M: editPriceM,
                                        L: editPriceL > 0 ? editPriceL : undefined,
                                      },
                                    });
                                    if (!res.success) {
                                      showNotice('err', res.error || 'Bạn không có quyền cập nhật thông tin món.');
                                      return;
                                    }
                                    setEditingProductId(null);
                                    showNotice('ok', `Đã cập nhật tên & bảng giá cho "${trimmedName}"!`);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                >
                                  <Save size={13} />
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProductId(null)}
                                  className="p-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-300 inline-flex items-center justify-center shrink-0"
                                  title="Hủy chỉnh sửa"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProductId(prod.id);
                                    setEditProductName(prod.name);
                                    setEditProductCategory(prod.category);
                                    setEditPriceS(prod.priceBySize.S || 0);
                                    setEditPriceM(prod.priceBySize.M);
                                    setEditPriceL(prod.priceBySize.L || 0);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300 hover:bg-[#7d6254] hover:text-white transition inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap shrink-0"
                                >
                                  <Edit2 size={12} />
                                  Sửa tên &amp; giá
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = toggleProductActive(prod.id);
                                    if (res.success) {
                                      showNotice(
                                        'ok',
                                        `Đã chuyển trạng thái "${prod.name}" sang ${prod.isActive ? 'Tạm ngừng bán' : 'Đang kinh doanh'}.`
                                      );
                                    } else {
                                      showNotice('err', res.error || 'Không thể cập nhật trạng thái món.');
                                    }
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition inline-flex items-center justify-center whitespace-nowrap shrink-0 ${
                                    prod.isActive
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                  }`}
                                >
                                  {prod.isActive ? 'Tạm ngừng' : 'Mở bán'}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ĐỊNH LƯỢNG & CÔNG THỨC (CHỈ QUẢN LÝ ĐƯỢC SỬA CÔNG THỨC) */}
      {activeTab === 'recipes' && canRecipes && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {['Tất cả', 'Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setRecipeCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  recipeCategoryFilter === cat
                    ? 'bg-[#7d6254] text-white shadow-xs'
                    : 'bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100'
                }`}
              >
                {cat} ({cat === 'Tất cả' ? products.length : products.filter((p) => p.category === cat).length})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recipes.map((rcp) => {
              const product = products.find((p) => p.id === rcp.productId);
              if (!product) return null;
              if (recipeCategoryFilter !== 'Tất cả' && product.category !== recipeCategoryFilter) return null;

              const isEditingThis = editingRecipe?.productId === rcp.productId;
              const currentSize: CupSize = isEditingThis
                ? editingRecipe.size
                : viewRecipeSizes[rcp.productId] || 'M';
              const itemsToShow = isEditingThis
                ? editingRecipe.items
                : rcp.recipesBySize[currentSize] || rcp.recipesBySize.M || [];

              const costCurrent = calculateRecipeCost(product.id, currentSize);
              const priceCurrent = product.priceBySize[currentSize] || product.priceBySize.M;
              const margin =
                priceCurrent > 0 ? Math.round(((priceCurrent - costCurrent) / priceCurrent) * 100) : 0;
              const maxInfo = getProductMaxQty(product.id, currentSize, []);

              return (
                <div
                  key={rcp.productId}
                  className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-700">
                      <div className="flex items-center gap-3 min-w-0">
                        <ProductImage
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-stone-900 dark:text-stone-100 text-sm truncate">
                              {product.name}
                            </span>
                            {maxInfo.maxQty <= 0 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                                Hết NL
                              </span>
                            ) : maxInfo.maxQty <= 5 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                Đáp ứng: {maxInfo.maxQty}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Đáp ứng: {maxInfo.maxQty}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-400 font-mono">
                            {product.code} · Size {currentSize}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400">
                          Giá vốn ({currentSize}): {costCurrent.toLocaleString('vi-VN')} đ
                        </div>
                        <div className="text-[10px] text-stone-500">Lãi gộp: {margin}%</div>
                      </div>
                    </div>

                    {/* Size Switcher & Edit Action */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {(['S', 'M', 'L'] as CupSize[]).map((sz) => (
                          <button
                            key={sz}
                            onClick={() => {
                              if (isEditingThis) {
                                setEditingRecipe({
                                  productId: rcp.productId,
                                  size: sz,
                                  items: (rcp.recipesBySize[sz] || rcp.recipesBySize.M || []).map((i) => ({
                                    ...i,
                                  })),
                                });
                              } else {
                                setViewRecipeSizes((prev) => ({ ...prev, [rcp.productId]: sz }));
                              }
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                              currentSize === sz
                                ? 'bg-[#7d6254] text-white'
                                : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            Size {sz}
                          </button>
                        ))}
                      </div>

                      {!isEditingThis && canEditRecipes && (
                        <button
                          onClick={() =>
                            setEditingRecipe({
                              productId: rcp.productId,
                              size: currentSize,
                              items: (rcp.recipesBySize[currentSize] || rcp.recipesBySize.M || []).map(
                                (i) => ({ ...i })
                              ),
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#7d6254] hover:bg-[#664f43] text-white text-xs font-bold flex items-center gap-1 transition"
                        >
                          <Edit2 size={12} /> Sửa công thức
                        </button>
                      )}
                    </div>

                    {/* Recipe items */}
                    <div className="space-y-1.5 text-xs">
                      <div className="text-[11px] font-bold text-stone-500">
                        Định mức pha chế chuẩn (Size {currentSize}):
                      </div>
                      {itemsToShow.map((item, idx) => {
                        const ing = ingredients.find((i) => i.id === item.ingredientId);
                        const liveAvail = getAvailableStock(item.ingredientId);
                        const isNotEnough = liveAvail < item.quantity;
                        const isLowStock = ing ? liveAvail < ing.minStock : false;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded bg-stone-50 dark:bg-stone-900/40"
                          >
                            <div className="min-w-0">
                              <div className="text-stone-800 dark:text-stone-200 font-medium truncate">
                                {ing?.name || item.ingredientId}
                              </div>
                              <div
                                className={`text-[10px] font-mono font-semibold ${
                                  isNotEnough
                                    ? 'text-red-600 dark:text-red-400'
                                    : isLowStock
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                Kho khả dụng: {liveAvail.toLocaleString('vi-VN')} {ing?.unit}
                              </div>
                            </div>
                            {isEditingThis ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <input
                                  type="number"
                                  min={1}
                                  value={item.quantity}
                                  onChange={(e) => {
                                    const val = Math.max(1, Number(e.target.value) || 1);
                                    const nextItems = editingRecipe.items.map((it, i) =>
                                      i === idx ? { ...it, quantity: val } : it
                                    );
                                    setEditingRecipe({ ...editingRecipe, items: nextItems });
                                  }}
                                  className="w-20 px-2 py-0.5 border border-[#7d6254] rounded text-right font-mono font-bold bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                                />
                                <span className="text-[11px] text-stone-500 font-mono">{ing?.unit}</span>
                              </div>
                            ) : (
                              <span className="font-mono text-[#7d6254] dark:text-amber-400 font-bold shrink-0">
                                {item.quantity} {ing?.unit}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {isEditingThis && (
                    <div className="flex gap-2 pt-3 border-t border-stone-200 dark:border-stone-700">
                      <button
                        onClick={() => setEditingRecipe(null)}
                        className="flex-1 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold flex items-center justify-center gap-1 hover:bg-stone-300 transition"
                      >
                        <X size={13} /> Hủy
                      </button>
                      <button
                        onClick={() => {
                          const res = updateRecipe(
                            editingRecipe.productId,
                            editingRecipe.size,
                            editingRecipe.items
                          );
                          if (res.success) {
                            showNotice(
                              'ok',
                              `Đã cập nhật định mức công thức cho ${product.name} (Size ${editingRecipe.size})!`
                            );
                            setEditingRecipe(null);
                          } else {
                            showNotice(
                              'err',
                              res.error || 'Bạn không có quyền thực hiện thao tác này'
                            );
                          }
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <Save size={13} /> Lưu định mức
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: NHÂN VIÊN CHI NHÁNH (B2: CHỈ GỒM 4 VAI TRÒ CẤP DƯỚI THUỘC CHI NHÁNH CỦA MÌNH) */}
      {activeTab === 'staff' && canStaff && (
        <div className="space-y-4">
          <div className="flex items-center justify-end gap-3 flex-wrap text-xs">
            <span className="font-mono font-bold text-[#7d6254]">
              Tổng: {visibleBranchStaff.length} nhân sự cấp dưới ({myBranchId})
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('schedules')}
              className="px-3 py-1.5 rounded-xl bg-[#7d6254] hover:bg-[#664f43] text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
            >
              <Calendar size={13} />
              <span>Xếp lịch ca tuần & Giao nhiệm vụ</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Staff list (2 cols) */}
            <div className="lg:col-span-2 min-w-0 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-stone-200 dark:border-stone-700">
                <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                  Danh sách nhân sự cấp dưới thuộc {myBranch?.name || myBranchId}
                </h3>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                    <tr>
                      <th className="p-3.5 font-bold whitespace-nowrap">Tài khoản</th>
                      <th className="p-3.5 font-bold whitespace-nowrap">Họ và tên</th>
                      <th className="p-3.5 font-bold whitespace-nowrap">Vai trò</th>
                      <th className="p-3.5 font-bold whitespace-nowrap">SĐT</th>
                      <th className="p-3.5 font-bold text-center whitespace-nowrap">Trạng thái</th>
                      <th className="p-3.5 font-bold text-center whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                    {visibleBranchStaff.map((st) => (
                      <tr key={st.id} className="hover:bg-stone-50/80 dark:hover:bg-stone-700/20">
                        <td className="p-3.5 font-mono font-bold text-stone-700 dark:text-stone-300 whitespace-nowrap">{st.username}</td>
                        <td className="p-3.5 font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">{st.name}</td>
                        <td className="p-3.5 font-medium whitespace-nowrap">{st.role}</td>
                        <td className="p-3.5 font-mono tabular-nums text-stone-500 whitespace-nowrap">{st.phone}</td>
                        <td className="p-3.5 text-center whitespace-nowrap">
                          {st.isLocked ? (
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 whitespace-nowrap shrink-0">
                              Đã khóa
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 whitespace-nowrap shrink-0">
                              Hoạt động
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => {
                                setEditingStaffId(st.id);
                                setEditStaffName(st.name);
                                setEditStaffRole(st.role);
                                setEditStaffPhone(st.phone || '');
                              }}
                              className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-[#7d6254] hover:text-white inline-flex items-center justify-center shrink-0"
                              title="Sửa thông tin nhân sự cấp dưới"
                            >
                              <Edit2 size={14} />
                            </button>

                            <button
                              onClick={() => {
                                const res = toggleStaffLock(st.id);
                                if (res.success) {
                                  showNotice('ok', `${st.isLocked ? 'Mở khóa' : 'Khóa'} tài khoản ${st.username} thành công!`);
                                } else {
                                  showNotice('err', res.error || 'Bạn không có quyền thực hiện thao tác này');
                                }
                              }}
                              className={`p-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center shrink-0 ${
                                st.isLocked
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-red-50 text-red-700 hover:bg-red-100'
                              }`}
                              title={st.isLocked ? 'Mở khóa' : 'Khóa'}
                            >
                              {st.isLocked ? <Unlock size={14} /> : <Lock size={14} />}
                            </button>

                            <button
                              onClick={async () => {
                                const res = await resetStaffPassword(st.id);
                                if (res.success) {
                                  showNotice('ok', `Đã cấp mật khẩu tạm: ${res.tempPassword} cho nhân viên ${st.name}!`);
                                } else {
                                  showNotice('err', res.error || 'Bạn không có quyền thực hiện thao tác này');
                                }
                              }}
                              className="p-1.5 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 inline-flex items-center justify-center shrink-0"
                              title="Cấp lại mật khẩu"
                            >
                              <KeyRound size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Add new staff form (1 col) - B2: ONLY 4 subordinate roles */}
            <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                <Plus size={16} />
                Thêm nhân sự cấp dưới ({myBranchId})
              </h3>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Họ tên nhân viên:</label>
                  <input
                    type="text"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="VD: Nguyễn Văn A"
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">Vai trò cấp dưới (Chi nhánh {myBranchId}):</label>
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as Role)}
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  >
                    {LEVEL_1_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Số điện thoại:</label>
                  <input
                    type="text"
                    value={newStaffPhone}
                    onChange={(e) => setNewStaffPhone(e.target.value)}
                    placeholder="VD: 0988776655"
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>

                <button
                  disabled={!newStaffName.trim()}
                  onClick={async () => {
                    const res = await addStaff(newStaffName, newStaffRole, newStaffPhone, myBranchId);
                    if (res.success) {
                      showNotice('ok', `Đã tạo nhân viên ${newStaffName} (${newStaffRole}). Mật khẩu tạm: ${res.tempPassword}`);
                      setNewStaffName('');
                      setNewStaffPhone('');
                    } else {
                      showNotice('err', res.error || 'Bạn không có quyền thực hiện thao tác này');
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#7d6254] text-white font-bold text-xs hover:bg-[#685145] transition disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Tạo tài khoản &amp; Cấp mật khẩu
                </button>
              </div>
            </div>
          </div>

          {/* Modal sửa nhân sự cấp dưới (B2: không có tùy chọn CHT hay QTV) */}
          {editingStaffId && (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-stone-200 dark:border-stone-700 text-xs">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-2">
                  <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">
                    Chỉnh sửa nhân sự cấp dưới ({myBranchId})
                  </h4>
                  <button onClick={() => setEditingStaffId(null)} className="text-stone-400 hover:text-stone-700">
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block font-bold mb-1">Họ và tên:</label>
                    <input
                      type="text"
                      value={editStaffName}
                      onChange={(e) => setEditStaffName(e.target.value)}
                      className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Vai trò cấp dưới:</label>
                    <select
                      value={editStaffRole}
                      onChange={(e) => setEditStaffRole(e.target.value as Role)}
                      className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                    >
                      {LEVEL_1_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Số điện thoại:</label>
                    <input
                      type="text"
                      value={editStaffPhone}
                      onChange={(e) => setEditStaffPhone(e.target.value)}
                      className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => setEditingStaffId(null)}
                    className="px-4 py-2 rounded-lg bg-stone-100 dark:bg-stone-700 font-semibold"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={() => {
                      const res = updateStaff(editingStaffId, {
                        name: editStaffName,
                        role: editStaffRole,
                        phone: editStaffPhone,
                      });
                      if (res.success) {
                        showNotice('ok', `Đã cập nhật thông tin nhân viên ${editStaffName}!`);
                        setEditingStaffId(null);
                      } else {
                        showNotice('err', res.error || 'Bạn không có quyền thực hiện thao tác này');
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-[#7d6254] text-white font-bold hover:bg-[#685145]"
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: LỊCH TRÌNH CA LÀM VIỆC TRONG TUẦN & PHÂN CÔNG NHIỆM VỤ */}
      {activeTab === 'schedules' && canSchedules && (
        <WeeklyShiftScheduleSection
          branchId={myBranchId}
          branchName={myBranch?.name || myBranchId}
          onShowNotice={showNotice}
        />
      )}

      {/* TAB 8: KHUYẾN MÃI */}
      {activeTab === 'promos' && canPromos && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-200 dark:border-stone-700 flex justify-between items-center">
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                Phiếu Khuyến Mãi & Voucher Được Cấp Cho {myBranch?.name || myBranchId}
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="p-3.5 font-bold">Mã & Chương trình</th>
                    <th className="p-3.5 font-bold">Loại phiếu</th>
                    <th className="p-3.5 font-bold">Phạm vi áp dụng</th>
                    <th className="p-3.5 font-bold text-right">Mức giảm</th>
                    <th className="p-3.5 font-bold text-right">Đơn tối thiểu</th>
                    <th className="p-3.5 font-bold">Thời gian hiệu lực</th>
                    <th className="p-3.5 font-bold text-center">Đã dùng / Tối đa</th>
                    <th className="p-3.5 font-bold text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                  {promotions
                    .filter((p) => (p.branchId || 'ALL') === 'ALL' || p.branchId === myBranchId)
                    .map((p) => {
                      const todayISO = new Date().toISOString().split('T')[0];
                      const isExpired = Boolean(p.endDate && todayISO > p.endDate);
                      const isUpcoming = Boolean(p.startDate && todayISO < p.startDate);
                      const fmt = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : '—');
                      return (
                        <tr key={p.id} className="hover:bg-stone-50/80 dark:hover:bg-stone-700/20">
                          <td className="p-3.5">
                            <div className="font-mono font-bold text-[#7d6254] dark:text-[#c4a482]">{p.code}</div>
                            <div className="text-[11px] text-stone-600 dark:text-stone-300">{p.name || 'Ưu đãi'}</div>
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-700 font-semibold text-[11px]">
                              {p.voucherCategory || (p.type === 'pct' ? 'Giảm theo %' : 'Giảm tiền trực tiếp')}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                (p.branchId || 'ALL') === 'ALL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {(p.branchId || 'ALL') === 'ALL' ? 'Toàn hệ thống' : `Riêng ${myBranch?.name || myBranchId}`}
                            </span>
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {p.type === 'pct' ? `-${p.value}%` : `-${p.value.toLocaleString('vi-VN')} đ`}
                          </td>
                          <td className="p-3.5 text-right font-mono">{p.minOrderValue.toLocaleString('vi-VN')} đ</td>
                          <td className="p-3.5 font-mono text-[11px] whitespace-nowrap">
                            {fmt(p.startDate)} → {fmt(p.endDate)}
                          </td>
                          <td className="p-3.5 text-center font-mono">
                            {p.usedCount} / {p.maxUses}
                          </td>
                          <td className="p-3.5 text-center">
                            {!p.isActive ? (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-stone-100 text-stone-500">
                                Tạm ngưng
                              </span>
                            ) : isExpired ? (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-700">
                                Hết hạn
                              </span>
                            ) : isUpcoming ? (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-700">
                                Sắp áp dụng
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                Đang hiệu lực
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: DUYỆT TỪ XA */}
      {activeTab === 'approvals' && canApprovals && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="p-3.5 font-bold whitespace-nowrap">Mã YC</th>
                    <th className="p-3.5 font-bold whitespace-nowrap">Loại yêu cầu</th>
                    <th className="p-3.5 font-bold whitespace-nowrap">Nội dung / Diễn giải</th>
                    <th className="p-3.5 font-bold whitespace-nowrap">Người gửi &amp; Giờ</th>
                    <th className="p-3.5 font-bold text-center whitespace-nowrap">Trạng thái</th>
                    <th className="p-3.5 font-bold text-center whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                  {approvals
                    .filter(
                      (req) =>
                        currentUser?.role === 'Quản trị viên' ||
                        !req.branchId ||
                        req.branchId === myBranchId
                    )
                    .map((req) => {
                    const isHighlighted =
                      !!highlightedApprovalKey &&
                      (req.id === highlightedApprovalKey ||
                        req.meta?.voucherId === highlightedApprovalKey ||
                        req.orderId === highlightedApprovalKey);
                    const rowDomId = isHighlighted
                      ? `manager-approval-${highlightedApprovalKey}`
                      : `manager-approval-${req.id}`;
                    return (
                    <tr
                      key={req.id}
                      id={rowDomId}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-amber-100/90 dark:bg-amber-900/40 ring-2 ring-inset ring-amber-500'
                          : 'hover:bg-stone-50/80 dark:hover:bg-stone-700/20'
                      }`}
                    >
                      <td className="p-3.5 font-mono font-bold text-stone-700 dark:text-stone-300 whitespace-nowrap">{req.id}</td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            req.type === 'Hủy đơn hàng'
                              ? 'bg-red-100 text-red-800'
                              : req.type === 'Hoàn tiền'
                              ? 'bg-purple-100 text-purple-800'
                              : req.type === 'Điều chỉnh dữ liệu'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {req.type}
                        </span>
                      </td>
                      <td className="p-3.5 min-w-[220px] max-w-md whitespace-normal break-words">
                        <div className="font-bold text-stone-900 dark:text-stone-100">{req.title}</div>
                        <div className="text-stone-500 text-[11px]">{req.description}</div>
                        {req.type === 'Điều chỉnh dữ liệu' &&
                          req.meta?.kind === 'inventory_audit' &&
                          Array.isArray(req.meta?.items) && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {req.meta.items.map(
                                (
                                  it: {
                                    ingredientId: string;
                                    ingredientName?: string;
                                    unit?: string;
                                    diff: number;
                                  },
                                  idx: number
                                ) => (
                                  <span
                                    key={idx}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border whitespace-nowrap ${
                                      it.diff > 0
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                    }`}
                                  >
                                    {it.ingredientName || it.ingredientId}:{' '}
                                    {it.diff > 0 ? `+${it.diff}` : it.diff} {it.unit || ''}
                                  </span>
                                )
                              )}
                            </div>
                          )}
                        {req.status === 'Từ chối' && req.rejectionReason && (
                          <div className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-1">
                            Lý do từ chối: {req.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-stone-500 whitespace-nowrap">
                        {req.submittedBy} • {req.submittedAt}
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            req.status === 'Chờ duyệt'
                              ? 'bg-amber-100 text-amber-800 animate-pulse'
                              : req.status === 'Đã duyệt'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap">
                        {req.status === 'Chờ duyệt' ? (
                          <div className="inline-flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const res = approveRequest(req.id);
                                if (!res.success) {
                                  showNotice('err', res.error || 'Không thể phê duyệt yêu cầu.');
                                  return;
                                }
                                showNotice('ok', `Đã duyệt yêu cầu ${req.id} thành công!`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                            >
                              <Check size={14} />
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReqId(req.id);
                                setRejectReason(
                                  req.type === 'Nhập kho'
                                    ? 'Số lượng / đơn giá nhập kho chưa khớp chứng từ thực tế'
                                    : 'Yêu cầu chưa đủ cơ sở phê duyệt'
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 transition inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                            >
                              <X size={14} />
                              Từ chối
                            </button>
                          </div>
                        ) : (
                          <span className="text-stone-400 italic whitespace-nowrap">Đã xử lý</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: BÁO CÁO & LÃI GỘP KHOA HỌC ĐA KỲ */}
      {activeTab === 'reports' && canReports && (
        <div className="space-y-6">
          {/* Header + Period Controls Bar */}
          <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                  <BarChart3 className="text-[#7d6254]" size={19} />
                  Báo Cáo Tài Chính &amp; Lợi Nhuận Gộp ({myBranch?.name || myBranchId})
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Kỳ báo cáo đang xem:{' '}
                  <span className="font-bold text-[#7d6254]">{reportPeriodLabel}</span> •{' '}
                  {reportSummary.paidOrdersCount} đơn đã thu • {reportSummary.importVouchers.length} phiếu nhập kho
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
                  title="Xuất sổ báo cáo tài chính kỳ đang xem ra file Excel (.xls)"
                >
                  <FileSpreadsheet size={15} />
                  <span>Xuất Excel (.xls)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
                  title="Tải xuống trực tiếp file Báo cáo Tài chính PDF (.pdf)"
                >
                  <FileText size={15} />
                  <span>Xuất PDF (.pdf)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFinancialPrintModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
                  title="Xem biểu mẫu Báo cáo tài chính chuẩn A4 và In ấn"
                >
                  <Printer size={15} />
                  <span>Xem &amp; In A4</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const csvContent =
                      '\uFEFFKy Bao Cao,Hang Muc,Gia Tri (VND)\n' +
                      `"${reportPeriodLabel}","Doanh thu da thu",${reportSummary.totalRevenue}\n` +
                      `"${reportPeriodLabel}","Tong chi phi nhap kho",${reportSummary.totalImportCost}\n` +
                      `"${reportPeriodLabel}","Loi nhuan gop",${reportSummary.grossProfit}\n\n` +
                      'San Pham,So Luong,Doanh Thu\n' +
                      reportSummary.topProducts.map((e) => `"${e.name}",${e.quantity},${e.revenue}`).join('\n');
                    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.setAttribute('href', url);
                    link.setAttribute(
                      'download',
                      `bao_cao_${reportPeriodMode}_${myBranchId}_${reportFiltered.range.startDate}.csv`
                    );
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                    showNotice('ok', `Đã tải xuống báo cáo CSV (${reportPeriodLabel}) chi nhánh ${myBranchId}!`);
                  }}
                  className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold hover:bg-stone-200 flex items-center gap-1.5"
                >
                  <Download size={14} />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Period Mode Selector & Date Pickers */}
            <div className="pt-3 border-t border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'shift', label: 'Theo ca' },
                    { id: 'day', label: 'Trong ngày' },
                    { id: 'week', label: 'Trong tuần' },
                    { id: 'month', label: 'Trong tháng' },
                    { id: 'quarter', label: 'Trong quý' },
                    { id: 'custom', label: 'Tùy chỉnh ngày' },
                  ] as { id: ReportPeriodMode; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setReportPeriodMode(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                      reportPeriodMode === item.id
                        ? 'bg-[#7d6254] text-white shadow-xs'
                        : 'text-stone-600 hover:bg-white/80 hover:text-stone-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {reportPeriodMode === 'custom' ? (
                  <>
                    <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
                      <span className="text-stone-500 font-semibold">Từ:</span>
                      <input
                        type="date"
                        value={reportCustomFrom}
                        onChange={(e) => setReportCustomFrom(e.target.value)}
                        className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
                      <span className="text-stone-500 font-semibold">Đến:</span>
                      <input
                        type="date"
                        value={reportCustomTo}
                        onChange={(e) => setReportCustomTo(e.target.value)}
                        className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 6);
                        setReportCustomFrom(
                          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                        );
                        setReportCustomTo(todayISO);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 font-bold text-stone-700"
                    >
                      7 ngày
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 29);
                        setReportCustomFrom(
                          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                        );
                        setReportCustomTo(todayISO);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 font-bold text-stone-700"
                    >
                      30 ngày
                    </button>
                  </>
                ) : (
                  <>
                    <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
                      <Calendar size={13} className="text-[#7d6254]" />
                      <span className="text-stone-500 font-semibold">Ngày mốc:</span>
                      <input
                        type="date"
                        value={reportAnchorDate}
                        onChange={(e) => setReportAnchorDate(e.target.value)}
                        className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setReportAnchorDate(todayISO);
                        setReportShiftSlot('ALL');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 font-bold"
                    >
                      Hôm nay
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Shift slot sub-filter when in "Theo ca" mode */}
            {reportPeriodMode === 'shift' && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-dashed border-stone-200 text-xs">
                <span className="font-bold text-stone-500 flex items-center gap-1">
                  <Clock size={13} className="text-[#7d6254]" /> Chọn ca làm việc:
                </span>
                {(
                  [
                    { id: 'ALL', label: 'Tất cả ca trong ngày' },
                    { id: 'Ca Sáng', label: 'Ca Sáng (06:00 – 11:59)' },
                    { id: 'Ca Chiều', label: 'Ca Chiều (12:00 – 17:59)' },
                    { id: 'Ca Tối', label: 'Ca Tối (18:00 – 23:59)' },
                  ] as { id: ShiftSlotKey; label: string }[]
                ).map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setReportShiftSlot(slot.id)}
                    className={`px-3 py-1 rounded-lg font-bold transition border ${
                      reportShiftSlot === slot.id
                        ? 'bg-amber-100 border-amber-400 text-amber-950'
                        : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4 Scientific KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
                <span>1. Doanh thu đã thu</span>
                <DollarSign size={16} className="text-emerald-600" />
              </div>
              <div className="text-2xl font-black font-mono text-emerald-600 mt-1.5">
                {reportSummary.totalRevenue.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                {reportSummary.paidOrdersCount} đơn đã thanh toán ({reportSummary.completedPaidOrdersCount} hoàn tất)
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
                <span>2. Chi phí nhập kho</span>
                <ShoppingBag size={16} className="text-amber-600" />
              </div>
              <div className="text-2xl font-black font-mono text-amber-600 mt-1.5">
                {Math.round(reportSummary.totalImportCost).toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                Từ {reportSummary.importVouchers.length} phiếu nhập kho đã duyệt trong kỳ
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
                <span>3. Lợi nhuận gộp</span>
                <TrendingUp size={16} className="text-[#7d6254]" />
              </div>
              <div
                className={`text-2xl font-black font-mono mt-1.5 ${
                  reportSummary.grossProfit >= 0 ? 'text-[#7d6254] dark:text-amber-300' : 'text-red-600'
                }`}
              >
                {Math.round(reportSummary.grossProfit).toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-blue-600 font-semibold mt-1">
                Biên lợi nhuận gộp: {reportSummary.grossProfitMargin}%
              </div>
            </div>

            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 uppercase">
                <span>4. Giá trị TB / đơn</span>
                <CreditCard size={16} className="text-indigo-600" />
              </div>
              <div className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100 mt-1.5">
                {reportSummary.averageOrderValue.toLocaleString('vi-VN')} đ
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                TM: {reportSummary.cashRevenue.toLocaleString('vi-VN')} đ • CK/Thẻ:{' '}
                {reportSummary.nonCashRevenue.toLocaleString('vi-VN')} đ
              </div>
            </div>
          </div>

          {/* Shift Breakdown Table (Displayed when in "Theo ca" mode) */}
          {reportPeriodMode === 'shift' && (
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                  <Clock size={16} className="text-[#7d6254]" />
                  Phân Tích Doanh Thu Theo Từng Ca — Ngày {formatISODateVN(reportAnchorDate)}
                </h4>
                <span className="text-[11px] text-stone-500">
                  Bấm vào từng dòng ca để lọc nhanh toàn bộ báo cáo theo ca đó
                </span>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                    <tr>
                      <th className="p-3 font-bold whitespace-nowrap">Ca làm việc</th>
                      <th className="p-3 font-bold whitespace-nowrap">Khung giờ</th>
                      <th className="p-3 font-bold text-center whitespace-nowrap">Số đơn</th>
                      <th className="p-3 font-bold text-right whitespace-nowrap">Tiền mặt</th>
                      <th className="p-3 font-bold text-right whitespace-nowrap">Chuyển khoản / Thẻ / Ví</th>
                      <th className="p-3 font-bold text-right whitespace-nowrap">Tổng doanh thu ca</th>
                      <th className="p-3 font-bold text-right whitespace-nowrap">TB / đơn (AOV)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {reportShiftBreakdown.map((row) => {
                      const isSelected = reportShiftSlot === row.slot;
                      return (
                        <tr
                          key={row.slot}
                          onClick={() => setReportShiftSlot(isSelected ? 'ALL' : row.slot)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-amber-50 font-semibold' : 'hover:bg-stone-50'
                          }`}
                        >
                          <td className="p-3 font-bold text-stone-900 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isSelected ? 'bg-[#7d6254]' : 'bg-stone-300'
                                }`}
                              />
                              {row.slot}
                            </span>
                          </td>
                          <td className="p-3 font-mono tabular-nums text-stone-500 whitespace-nowrap">{row.timeRange}</td>
                          <td className="p-3 text-center font-mono tabular-nums font-bold whitespace-nowrap">{row.orderCount}</td>
                          <td className="p-3 text-right font-mono tabular-nums text-stone-700 whitespace-nowrap">
                            {row.cashRevenue.toLocaleString('vi-VN')} đ
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums text-stone-700 whitespace-nowrap">
                            {row.nonCashRevenue.toLocaleString('vi-VN')} đ
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                            {row.revenue.toLocaleString('vi-VN')} đ
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums text-stone-600 whitespace-nowrap">
                            {row.averageOrderValue.toLocaleString('vi-VN')} đ
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Multi-period Revenue / Cost / Gross Profit Trend Chart */}
          <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                <Activity className="text-[#7d6254]" size={16} />
                Biểu Đồ Doanh Thu – Chi Phí Nhập Kho – Lợi Nhuận Gộp ({reportPeriodLabel})
              </h4>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                Tổng doanh thu kỳ: {reportSummary.totalRevenue.toLocaleString('vi-VN')} đ
              </span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reportTrendSeries} margin={{ top: 10, right: 20, left: 5, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis
                    tick={{ fontSize: 10 }}
                    tickFormatter={(val: number) =>
                      Math.abs(val) >= 1000000
                        ? `${(val / 1000000).toFixed(1)}M`
                        : Math.abs(val) >= 1000
                        ? `${Math.round(val / 1000)}k`
                        : `${val}`
                    }
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${Number(val).toLocaleString('vi-VN')} đ`, name]}
                    contentStyle={{ borderRadius: 10, fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="revenue" name="Doanh thu (VND)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="importCost" name="Chi phí nhập kho (VND)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="grossProfit" name="Lợi nhuận gộp (VND)" fill="#7d6254" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Analytics Grid: Payment Methods + Category Pie + Top Products */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Payment method breakdown */}
            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
              <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm flex items-center gap-2">
                <CreditCard size={15} className="text-[#7d6254]" />
                Cơ cấu phương thức thanh toán
              </h4>
              {reportPaymentBreakdown.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400 italic">
                  Không có giao dịch thanh toán trong kỳ đã chọn.
                </div>
              ) : (
                <div className="space-y-3">
                  {reportPaymentBreakdown.map((pm) => (
                    <div key={pm.method} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-stone-800">{pm.method}</span>
                        <span className="font-mono font-bold text-[#7d6254]">
                          {pm.revenue.toLocaleString('vi-VN')} đ ({pm.sharePct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#7d6254] rounded-full transition-all"
                          style={{ width: `${Math.max(4, pm.sharePct)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-stone-400">{pm.orderCount} đơn hàng</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top selling products bar chart */}
            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
              <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                Top món bán chạy ({myBranchId})
              </h4>
              {reportSummary.topProducts.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400 italic">
                  Chưa phát sinh đơn bán trong kỳ.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reportSummary.topProducts} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip
                        formatter={(val: any) => [`${val} ly`, 'Số lượng']}
                        contentStyle={{ borderRadius: 8, fontSize: 12 }}
                      />
                      <Bar dataKey="quantity" fill="#7d6254" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Category revenue pie chart */}
            <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
              <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                Cơ cấu doanh thu theo nhóm
              </h4>
              {reportSummary.categorySales.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400 italic">
                  Chưa có dữ liệu nhóm sản phẩm trong kỳ.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={reportSummary.categorySales}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={75}
                        label={({ name, percent }: { name?: string; percent?: number }) =>
                          `${name || ''}: ${((percent ?? 0) * 100).toFixed(0)}%`
                        }
                      >
                        {reportSummary.categorySales.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: any) => [`${Number(val).toLocaleString('vi-VN')} đ`, 'Doanh thu']} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Import Vouchers Ledger Table for Selected Period */}
          <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                Bảng Kê Phiếu Nhập Kho Trong Kỳ ({reportPeriodLabel})
              </h4>
              <span className="text-xs font-mono font-bold text-[#7d6254] dark:text-amber-300">
                Tổng chi phí kỳ: {Math.round(reportSummary.totalImportCost).toLocaleString('vi-VN')} đ (
                {reportSummary.importVouchers.length} phiếu)
              </span>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                  <tr>
                    <th className="p-3 font-bold whitespace-nowrap">Mã Phiếu</th>
                    <th className="p-3 font-bold whitespace-nowrap">Ngày / Giờ</th>
                    <th className="p-3 font-bold whitespace-nowrap">Nhà cung cấp</th>
                    <th className="p-3 font-bold whitespace-nowrap">Người nhập</th>
                    <th className="p-3 font-bold whitespace-nowrap">Diễn giải lô nhập</th>
                    <th className="p-3 font-bold text-right whitespace-nowrap">Tổng chi phí</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                  {reportSummary.importVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-stone-400 italic">
                        Không phát sinh phiếu nhập kho nào trong kỳ {reportPeriodLabel} tại chi nhánh {myBranchId}.
                      </td>
                    </tr>
                  ) : (
                    reportSummary.importVouchers.map((v) => (
                      <tr key={v.id} className="hover:bg-stone-50/80 dark:hover:bg-stone-700/20">
                        <td className="p-3 font-mono font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">{v.id}</td>
                        <td className="p-3 font-mono tabular-nums text-stone-500 whitespace-nowrap">
                          {formatISODateVN(v.date)} {v.timestamp}
                        </td>
                        <td className="p-3 font-medium whitespace-nowrap">{v.supplierName || 'Nhà cung cấp'}</td>
                        <td className="p-3 whitespace-nowrap">{v.performer}</td>
                        <td className="p-3 text-stone-600 dark:text-stone-300 min-w-[200px] whitespace-normal break-words">{v.reason}</td>
                        <td className="p-3 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                          {Math.round(getVoucherCost(v, lots)).toLocaleString('vi-VN')} đ
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: BÀN & MÃ QR (B2: CHỈ XEM BÀN CỦA CHI NHÁNH MÌNH) */}
      {activeTab === 'tables' && canTables && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                Quản lý Bàn &amp; Mã QR Gọi Món Tại Bàn ({myBranch?.name || myBranchId})
              </h3>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Phạm vi chi nhánh {myBranch?.name || myBranchId} · {tables.filter((t) => t.branchId === myBranchId).length} bàn hoạt động
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={openAddTableModal}
                className="px-3.5 py-2 rounded-xl bg-[#7d6254] hover:bg-[#664e42] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
              >
                <Plus size={15} /> Thêm bàn mới
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {tables
              .filter((t) => t.branchId === myBranchId)
              .map((table) => {
                const qrUrl = `${window.location.origin}/#/qr/${table.branchId}/${table.code}`;
                const branchObj = branches.find((b) => b.id === table.branchId);

                return (
                  <div
                    key={table.id}
                    className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-col justify-between hover:border-[#7d6254] transition group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <h4 className="font-extrabold text-base text-stone-900 dark:text-stone-100 font-heading">
                            {table.name}
                          </h4>
                          <span className="text-[11px] text-stone-500 font-medium">
                            {table.area} · {table.seats} chỗ
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            table.status === 'Trống'
                              ? 'bg-emerald-100 text-emerald-800'
                              : table.status === 'Có khách'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {table.status}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-700/80 mb-3 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedTableForQR(table)}
                          className="p-1.5 bg-white rounded-lg border border-stone-200 shadow-2xs shrink-0 hover:scale-105 transition"
                          title="Phóng to & In mã QR bàn"
                        >
                          <QRCodeSVG value={qrUrl} size={60} level="M" bgColor="#ffffff" fgColor="#1c1917" />
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[11px]">
                            <span className="text-stone-400 block">Mã bàn QR:</span>
                            <span className="font-mono font-bold text-[#7d6254] dark:text-[#c4a482] truncate block">
                              {table.code}
                            </span>
                          </div>
                          <div className="text-[11px]">
                            <span className="text-stone-400 block">Chi nhánh:</span>
                            <span className="font-semibold text-stone-700 dark:text-stone-300 truncate block">
                              {branchObj ? branchObj.name : table.branchId}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-stone-100 dark:border-stone-700">
                      <button
                        onClick={() => setSelectedTableForQR(table)}
                        className="w-full py-1.5 px-3 bg-[#7d6254] hover:bg-[#684f42] text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        <QrCode size={14} />
                        Xem & In mã QR bàn
                      </button>

                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(qrUrl);
                            showNotice(
                              ok ? 'ok' : 'err',
                              ok
                                ? `Đã sao chép link gọi món cho ${table.name}!`
                                : 'Không thể sao chép tự động, vui lòng sao chép thủ công.'
                            );
                          }}
                          className="flex-1 py-1.5 px-2 bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 rounded-lg text-[11px] font-semibold transition flex items-center justify-center gap-1"
                          title="Sao chép link gọi món"
                        >
                          <Copy size={12} />
                          Chép link
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/qr/${table.branchId}/${table.code}`)}
                          className="py-1.5 px-2.5 bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 rounded-lg text-[11px] font-semibold transition flex items-center justify-center gap-1"
                          title="Mở trang gọi món khách hàng"
                        >
                          <ExternalLink size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 10: NHẬT KÝ HOẠT ĐỘNG CHI NHÁNH KHOA HỌC */}
      {activeTab === 'audit' && canAudit && (
        <div className="space-y-4">
          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-stone-500">Tổng nhật ký chi nhánh</div>
              <div className="text-2xl font-black font-mono text-stone-900 mt-1">{branchAuditLogs.length}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">Hiển thị {filteredBranchAuditLogs.length} bản ghi khớp lọc</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-stone-500">Phát sinh hôm nay</div>
              <div className="text-2xl font-black font-mono text-emerald-600 mt-1">{todayAuditCount}</div>
              <div className="text-[11px] text-stone-400 mt-0.5">Ngày {formatISODateVN(todayISO)}</div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-stone-500">Kho &amp; Phê duyệt</div>
              <div className="text-2xl font-black font-mono text-amber-600 mt-1">
                {(auditCategoryCounts.kho || 0) + (auditCategoryCounts.phe_duyet_ca || 0)}
              </div>
              <div className="text-[11px] text-stone-400 mt-0.5">
                {auditCategoryCounts.kho || 0} kho • {auditCategoryCounts.phe_duyet_ca || 0} duyệt &amp; ca
              </div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
              <div className="text-[11px] font-bold uppercase text-stone-500">Thực đơn &amp; Bảo mật</div>
              <div className="text-2xl font-black font-mono text-[#7d6254] mt-1">
                {(auditCategoryCounts.thuc_don_km || 0) + (auditCategoryCounts.nhan_su_bao_mat || 0)}
              </div>
              <div className="text-[11px] text-stone-400 mt-0.5">
                {auditCategoryCounts.thuc_don_km || 0} thực đơn/KM • {auditCategoryCounts.nhan_su_bao_mat || 0} nhân sự
              </div>
            </div>
          </div>

          {/* Filter & Search Toolbar */}
          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-stone-900 text-base flex items-center gap-2">
                  <ClipboardList className="text-[#7d6254]" size={18} />
                  Nhật Ký Hoạt Động Chi Nhánh ({myBranch?.name || myBranchId})
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Phân loại tự động theo nhóm nghiệp vụ, hỗ trợ lọc theo vai trò, ngày và xuất dữ liệu kiểm tra.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportAuditLogsToCsv(filteredBranchAuditLogs, `nhat_ky_${myBranchId}`);
                    showNotice('ok', `Đã xuất ${filteredBranchAuditLogs.length} dòng nhật ký chi nhánh ${myBranchId} ra CSV!`);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Download size={13} />
                  Xuất CSV ({filteredBranchAuditLogs.length})
                </button>
                {(auditCategoryFilter !== 'all' || auditRoleFilter !== 'ALL' || auditDateFilter || auditSearchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuditCategoryFilter('all');
                      setAuditRoleFilter('ALL');
                      setAuditDateFilter('');
                      setAuditSearchQuery('');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold flex items-center gap-1"
                  >
                    <RotateCcw size={12} />
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-100">
              <span className="text-[11px] font-bold text-stone-500 flex items-center gap-1 mr-1">
                <Filter size={12} /> Phân nhóm:
              </span>
              <button
                type="button"
                onClick={() => setAuditCategoryFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  auditCategoryFilter === 'all'
                    ? 'bg-[#7d6254] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Tất cả ({auditCategoryCounts.all || 0})
              </button>
              {AUDIT_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setAuditCategoryFilter(cat.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                    auditCategoryFilter === cat.key
                      ? 'bg-[#7d6254] text-white'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${auditCategoryFilter === cat.key ? 'bg-amber-300' : cat.dotClass}`} />
                  {cat.label} ({auditCategoryCounts[cat.key] || 0})
                </button>
              ))}
            </div>

            {/* Search + Role + Date Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Tìm người thực hiện, hành động, mã đối tượng..."
                  value={auditSearchQuery}
                  onChange={(e) => setAuditSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                />
                <Search size={14} className="absolute left-2.5 top-2.5 text-stone-400" />
              </div>

              <select
                value={auditRoleFilter}
                onChange={(e) => setAuditRoleFilter(e.target.value)}
                className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700 outline-none"
              >
                <option value="ALL">Tất cả vai trò ({auditAvailableRoles.length})</option>
                {auditAvailableRoles.map((r) => (
                  <option key={r} value={r}>
                    Vai trò: {r}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 bg-stone-50 border border-stone-200 rounded-xl px-3 py-1.5">
                <Calendar size={13} className="text-stone-400 shrink-0" />
                <input
                  type="date"
                  value={auditDateFilter}
                  onChange={(e) => setAuditDateFilter(e.target.value)}
                  className="w-full bg-transparent text-xs font-mono text-stone-700 outline-none"
                />
                {auditDateFilter && (
                  <button
                    type="button"
                    onClick={() => setAuditDateFilter('')}
                    className="text-stone-400 hover:text-stone-700"
                    title="Bỏ lọc ngày"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Scientific Audit Table */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
                  <tr>
                    <th className="p-3.5 whitespace-nowrap">Thời gian</th>
                    <th className="p-3.5 whitespace-nowrap">Phân nhóm</th>
                    <th className="p-3.5 whitespace-nowrap">Người thực hiện</th>
                    <th className="p-3.5 whitespace-nowrap">Hành động &amp; Đối tượng</th>
                    <th className="p-3.5 whitespace-nowrap">Chi tiết nghiệp vụ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredBranchAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-stone-400 italic">
                        Không có bản ghi nhật ký nào phù hợp với bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    filteredBranchAuditLogs.slice(0, 100).map((log) => {
                      const cat = classifyAuditLog(log);
                      return (
                        <tr key={log.id} className="hover:bg-stone-50/80 transition-colors">
                          <td className="p-3.5 font-mono tabular-nums text-stone-500 whitespace-nowrap align-top">
                            <div className="font-semibold text-stone-700">{log.timestamp}</div>
                            <div className="text-[10px] text-stone-400">{log.branchId}</div>
                          </td>
                          <td className="p-3.5 whitespace-nowrap align-top">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${cat.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cat.dotClass}`} />
                              {cat.label}
                            </span>
                          </td>
                          <td className="p-3.5 whitespace-nowrap align-top">
                            <div className="font-bold text-stone-900">{log.performerName}</div>
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 font-semibold text-[10px] whitespace-nowrap">
                              {log.role}
                            </span>
                          </td>
                          <td className="p-3.5 align-top min-w-[180px] whitespace-normal break-words">
                            <div className="font-bold text-[#7d6254]">{log.action}</div>
                            <div className="text-[11px] font-mono text-stone-400 mt-0.5 whitespace-nowrap">
                              {log.targetType} #{log.targetId}
                            </div>
                          </td>
                          <td className="p-3.5 text-stone-700 leading-relaxed min-w-[220px] max-w-md whitespace-normal break-words align-top">
                            {log.details}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* QR CARD PRINT / PREVIEW MODAL */}
      {selectedTableForQR && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#b9a496]/50 text-center space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Thẻ Đặt Bàn Mã QR Chính Thức
              </span>
              <button
                onClick={() => setSelectedTableForQR(null)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Printable Card Area */}
            <div className="p-5 rounded-2xl bg-amber-50/50 dark:bg-stone-900 border-2 border-dashed border-[#7d6254] space-y-3">
              <div className="flex items-center justify-center gap-2">
                <Coffee className="text-[#7d6254]" size={20} />
                <h3 className="font-mont font-black tracking-wider text-lg text-[#7d6254]">
                  NOPITA COFFEE
                </h3>
              </div>
              <p className="text-[11px] text-stone-500 font-semibold uppercase tracking-wider">
                {branches.find((b) => b.id === selectedTableForQR.branchId)?.name || 'Chi nhánh Cầu Giấy'}
              </p>

              <div className="py-2">
                <span className="text-3xl font-mont font-black text-stone-900 dark:text-stone-100">
                  {selectedTableForQR.name}
                </span>
                <p className="text-xs text-stone-500 mt-0.5">
                  {selectedTableForQR.area} · {selectedTableForQR.seats} chỗ ngồi
                </p>
              </div>

              {/* Genuine Scannable ISO/IEC 18004 QR Code (qrcode.react) */}
              <div className="w-48 h-48 mx-auto bg-white p-3 rounded-2xl shadow-md border-2 border-[#7d6254] flex flex-col items-center justify-center relative">
                <QRCodeSVG
                  value={`${window.location.origin}/#/qr/${selectedTableForQR.branchId}/${selectedTableForQR.code}`}
                  size={164}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#1c1917"
                  includeMargin={false}
                />
              </div>

              <div className="text-[11px] space-y-0.5 text-stone-600 dark:text-stone-300">
                <p className="font-bold text-[#7d6254]">Quét mã để gọi món ngay tại bàn</p>
                <p className="font-mono text-[10px] text-stone-400">{selectedTableForQR.code}</p>
                <p className="text-[10px] text-stone-500 pt-1">
                  Wi-Fi: <strong className="text-stone-800 dark:text-stone-200">NOPITA_Guest</strong> | Pass: <strong className="text-stone-800 dark:text-stone-200">nopita2026</strong>
                </p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="space-y-2">
              <button
                onClick={() => window.print()}
                className="w-full py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow"
              >
                <Printer size={15} />
                In Thẻ Bàn Này (Khổ 10x15cm)
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/#/qr/${selectedTableForQR.branchId}/${selectedTableForQR.code}`;
                    const ok = await copyTextToClipboard(url);
                    showNotice(
                      ok ? 'ok' : 'err',
                      ok
                        ? 'Đã sao chép link gọi món!'
                        : 'Không thể sao chép tự động, vui lòng sao chép thủ công.'
                    );
                  }}
                  className="flex-1 py-2 bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <Copy size={13} />
                  Sao chép link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetPath = `/qr/${selectedTableForQR.branchId}/${selectedTableForQR.code}`;
                    setSelectedTableForQR(null);
                    navigate(targetPath);
                  }}
                  className="flex-1 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <ExternalLink size={13} />
                  Mở link khách
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FINANCIAL STATEMENT PDF / PRINT PREVIEW MODAL (CHUẨN A4) */}
      {showFinancialPrintModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-4xl w-full my-8 shadow-2xl border border-stone-200 dark:border-stone-700 overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Action Bar */}
            <div className="p-4 bg-[#7d6254] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <FileText size={18} />
                <div>
                  <h3 className="font-bold text-sm">
                    Báo Cáo Doanh Thu & Tài Chính Chuẩn In Ấn / Lưu Trữ ({myBranch?.name || myBranchId})
                  </h3>
                  <p className="text-[11px] text-amber-200">
                    Hỗ trợ tải trực tiếp File PDF (.pdf), File Excel (.xls 4 Sheet) hoặc In ấn biểu mẫu A4
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <FileSpreadsheet size={14} />
                  <span>Tải Excel (.xls)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="px-3 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Download size={14} />
                  <span>Tải File PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black flex items-center gap-1.5 shadow"
                >
                  <Printer size={14} />
                  <span>In Báo Cáo A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFinancialPrintModal(false)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* A4 Printable Sheet Content */}
            <div className="p-6 sm:p-8 overflow-y-auto space-y-6 bg-white text-stone-900 text-xs">
              {/* Document Letterhead */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#7d6254] pb-4">
                <div>
                  <div className="text-lg font-black tracking-wider text-[#7d6254]">
                    CHUỖI CỬA HÀNG CÀ PHÊ NOPITA COFFEE
                  </div>
                  <div className="font-bold text-stone-800 mt-0.5">
                    Đơn vị: {myBranch?.name || myBranchId} (Mã CN: {myBranchId})
                  </div>
                  <div className="text-stone-500">
                    Địa chỉ: {myBranch?.address || 'Hà Nội'} • Điện thoại: {myBranch?.phone || '1900 6868'}
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-stone-600">
                  <div className="font-bold text-stone-900">MẪU BÁO CÁO TÀI CHÍNH CA / NGÀY</div>
                  <div>Số chứng từ: BC-{myBranchId}-CA{currentShift.id}</div>
                  <div>Ngày lập: {new Date().toLocaleDateString('vi-VN')} {nowClock}</div>
                  <div>Người lập: {currentUser?.name || 'Cửa hàng trưởng'}</div>
                </div>
              </div>

              <div className="text-center space-y-1">
                <h2 className="text-xl font-black uppercase text-stone-900">
                  BÁO CÁO DOANH THU, CHI PHÍ NHẬP KHO &amp; LỢI NHUẬN GỘP
                </h2>
                <p className="text-stone-500">
                  Kỳ báo cáo: <span className="font-bold text-stone-800">{reportPeriodLabel}</span> — Chi nhánh {myBranch?.name || myBranchId}
                </p>
              </div>

              {/* Section I: Financial Summary Table */}
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-[#7d6254] uppercase">
                  I. Bảng Tổng Hợp Kết Quả Kinh Doanh &amp; Lợi Nhuận Gộp
                </h4>
                <table className="w-full border-collapse border border-stone-300 text-xs">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="border border-stone-300 p-2.5 text-left">Chỉ tiêu tài chính</th>
                      <th className="border border-stone-300 p-2.5 text-right">Giá trị (VND)</th>
                      <th className="border border-stone-300 p-2.5 text-left">Căn cứ / Thuyết minh</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-stone-300 p-2.5 font-semibold">
                        1. Tổng doanh thu bán hàng đã thu
                      </td>
                      <td className="border border-stone-300 p-2.5 text-right font-mono font-bold text-emerald-700">
                        {reportSummary.totalRevenue.toLocaleString('vi-VN')} đ
                      </td>
                      <td className="border border-stone-300 p-2.5 text-stone-600">
                        Tổng hợp từ {reportSummary.paidOrdersCount} đơn hàng đã thanh toán (AOV:{' '}
                        {reportSummary.averageOrderValue.toLocaleString('vi-VN')} đ/đơn)
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-stone-300 p-2.5 font-semibold">
                        2. Tổng chi phí nhập kho
                      </td>
                      <td className="border border-stone-300 p-2.5 text-right font-mono font-bold text-amber-700">
                        {Math.round(reportSummary.totalImportCost).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="border border-stone-300 p-2.5 text-stone-600">
                        Tổng hợp từ {reportSummary.importVouchers.length} phiếu nhập kho (Số lượng nhập × Giá nhập lô)
                      </td>
                    </tr>
                    <tr className="bg-amber-50/70 font-bold">
                      <td className="border border-stone-300 p-2.5 text-stone-900">
                        3. Lợi nhuận gộp thực tế (1 − 2)
                      </td>
                      <td className="border border-stone-300 p-2.5 text-right font-mono text-sm text-[#7d6254]">
                        {Math.round(reportSummary.grossProfit).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="border border-stone-300 p-2.5 text-stone-800">
                        Tỷ suất lợi nhuận gộp: {reportSummary.grossProfitMargin}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Section II: Revenue by Product */}
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-[#7d6254] uppercase">
                  II. Thống Kê Doanh Thu Theo Mặt Hàng Bán Chạy
                </h4>
                <table className="w-full border-collapse border border-stone-300 text-xs">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="border border-stone-300 p-2 text-center w-12">STT</th>
                      <th className="border border-stone-300 p-2 text-left">Tên sản phẩm</th>
                      <th className="border border-stone-300 p-2 text-center">Số lượng bán</th>
                      <th className="border border-stone-300 p-2 text-right">Doanh thu (VND)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportSummary.topProducts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="border border-stone-300 p-4 text-center text-stone-400 italic">
                          Chưa phát sinh đơn hàng bán ra trong kỳ báo cáo.
                        </td>
                      </tr>
                    ) : (
                      reportSummary.topProducts.map((prod, idx) => (
                        <tr key={prod.name}>
                          <td className="border border-stone-300 p-2 text-center font-mono">{idx + 1}</td>
                          <td className="border border-stone-300 p-2 font-semibold">{prod.name}</td>
                          <td className="border border-stone-300 p-2 text-center font-mono">{prod.quantity}</td>
                          <td className="border border-stone-300 p-2 text-right font-mono font-bold">
                            {prod.revenue.toLocaleString('vi-VN')} đ
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Section III: Stock Import Vouchers */}
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-[#7d6254] uppercase">
                  III. Bảng Kê Chi Phí Phiếu Nhập Kho
                </h4>
                <table className="w-full border-collapse border border-stone-300 text-xs">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="border border-stone-300 p-2 text-left">Mã phiếu</th>
                      <th className="border border-stone-300 p-2 text-left">Ngày giờ</th>
                      <th className="border border-stone-300 p-2 text-left">Nhà cung cấp</th>
                      <th className="border border-stone-300 p-2 text-left">Diễn giải lô nhập</th>
                      <th className="border border-stone-300 p-2 text-right">Tổng chi phí (VND)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportSummary.importVouchers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="border border-stone-300 p-4 text-center text-stone-400 italic">
                          Chưa phát sinh phiếu nhập kho trong kỳ báo cáo.
                        </td>
                      </tr>
                    ) : (
                      reportSummary.importVouchers.map((v) => (
                        <tr key={v.id}>
                          <td className="border border-stone-300 p-2 font-mono font-bold">{v.id}</td>
                          <td className="border border-stone-300 p-2 font-mono">
                            {formatISODateVN(v.date)} {v.timestamp}
                          </td>
                          <td className="border border-stone-300 p-2">{v.supplierName || 'Nhà cung cấp'}</td>
                          <td className="border border-stone-300 p-2">{v.reason}</td>
                          <td className="border border-stone-300 p-2 text-right font-mono font-bold">
                            {Math.round(getVoucherCost(v, lots)).toLocaleString('vi-VN')} đ
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Signature Footer */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center">
                <div>
                  <div className="font-bold uppercase text-stone-800">NGƯỜI LẬP BIỂU / KẾ TOÁN CA</div>
                  <div className="text-[11px] text-stone-400 italic">(Ký và ghi rõ họ tên)</div>
                  <div className="h-16" />
                  <div className="font-bold text-stone-900">{currentUser?.name || 'Cửa hàng trưởng'}</div>
                </div>
                <div>
                  <div className="font-bold uppercase text-stone-800">XÁC NHẬN CỦA CỬA HÀNG TRƯỞNG</div>
                  <div className="text-[11px] text-stone-400 italic">(Ký duyệt và đóng dấu chi nhánh)</div>
                  <div className="h-16" />
                  <div className="font-bold text-stone-900">{myBranch?.managerName || currentUser?.name || 'Cửa hàng trưởng'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal từ chối yêu cầu phê duyệt (hiện trên mọi tab kể cả thanh duyệt nhanh ở Tổng quan) */}
      {rejectReqId && (() => {
        const targetReq = approvals.find((a) => a.id === rejectReqId);
        return (
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            onClick={() => {
              setRejectReqId(null);
              setRejectError(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-red-600 dark:text-red-400 text-sm flex items-center gap-1.5">
                    <XCircle size={16} />
                    Từ chối yêu cầu {rejectReqId}
                  </h4>
                  {targetReq && (
                    <p className="text-xs font-semibold text-stone-700 dark:text-stone-200 mt-0.5">
                      {targetReq.type}: {targetReq.title}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRejectReqId(null);
                    setRejectError(null);
                  }}
                  className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-700 text-stone-400"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Vui lòng nhập lý do từ chối để hệ thống gửi thông báo lại cho nhân viên gửi phiếu:
              </p>

              <textarea
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError(null);
                }}
                placeholder="Nhập lý do từ chối cụ thể..."
                className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-red-500"
                rows={3}
              />

              {rejectError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{rejectError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectReqId(null);
                    setRejectError(null);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-xs font-semibold transition"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectError(null);
                    const trimmed = rejectReason.trim() || 'Không đạt yêu cầu phê duyệt';
                    const res = rejectRequest(rejectReqId, trimmed);
                    if (!res.success) {
                      setRejectError(res.error || 'Không thể từ chối yêu cầu.');
                      return;
                    }
                    const voucherLabel = targetReq?.meta?.voucherId
                      ? ` (Phiếu kho ${targetReq.meta.voucherId})`
                      : '';
                    setRejectReqId(null);
                    setRejectError(null);
                    showNotice(
                      'ok',
                      `Đã từ chối yêu cầu ${rejectReqId}${voucherLabel} và gửi thông báo cho nhân viên.`
                    );
                  }}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 shadow-sm transition"
                >
                  Xác nhận từ chối
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Modal Thêm Bàn Mới (Cửa hàng trưởng - Tab 3: Bàn & Mã QR) */}
      {showAddTableModal && canTables && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-2xl max-w-md w-full p-5 border border-stone-200 dark:border-stone-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <div>
                <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                  Thêm Bàn Mới ({myBranch?.name || myBranchId})
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Tạo bàn mới kèm mã QR gọi món tự động cho chi nhánh hiện tại.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTableModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700 transition"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAddTableError(null);
                const res = addTable({
                  branchId: myBranchId,
                  name: newTableName.trim(),
                  code: newTableCode.trim().toUpperCase(),
                  area: newTableArea.trim() || 'Tầng 1',
                  seats: Math.max(1, Number(newTableSeats) || 2),
                  status: 'Trống',
                  currentOrderId: null,
                });
                if (!res.success) {
                  setAddTableError(res.error || 'Không thể thêm bàn mới.');
                  return;
                }
                setShowAddTableModal(false);
                showNotice('ok', `Đã thêm ${newTableName.trim()} (${newTableCode.trim().toUpperCase()}) cho chi nhánh ${myBranch?.name || myBranchId}!`);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Tên bàn (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={newTableName}
                    onChange={(e) => {
                      setNewTableName(e.target.value);
                      setAddTableError(null);
                    }}
                    placeholder="VD: Bàn 13"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Mã bàn / Mã QR (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={newTableCode}
                    onChange={(e) => {
                      setNewTableCode(e.target.value.toUpperCase());
                      setAddTableError(null);
                    }}
                    placeholder="VD: BAN-13-4821"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Khu vực
                  </label>
                  <input
                    type="text"
                    list="manager-table-areas"
                    value={newTableArea}
                    onChange={(e) => setNewTableArea(e.target.value)}
                    placeholder="Tầng 1, Tầng 2, Sân vườn..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40"
                  />
                  <datalist id="manager-table-areas">
                    <option value="Tầng 1" />
                    <option value="Tầng 2" />
                    <option value="Sân vườn" />
                    <option value="Ngoài trời" />
                  </datalist>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Số chỗ ngồi
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newTableSeats}
                    onChange={(e) => setNewTableSeats(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-mono tabular-nums font-bold"
                  />
                </div>
              </div>

              {addTableError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{addTableError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => setShowAddTableModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#664e42] text-white font-bold shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <Plus size={14} /> Tạo bàn &amp; mã QR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
