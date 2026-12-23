import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore } from '../store';
import { Role, ChiNhanh, VaiTro, CupSize, RecipeItem, Promotion, PromotionCategory, Product } from '../types';
import {
  ShieldAlert,
  Building2,
  Users,
  KeyRound,
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Plus,
  Edit2,
  Trash2,
  Save,
  Check,
  X,
  Layers,
  Search,
  BarChart3,
  Coffee,
  ClipboardList,
  Sparkles,
  TrendingUp,
  DollarSign,
  Phone,
  MapPin,
  Tag,
  Calendar,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  Download,
  CreditCard,
  Activity,
} from 'lucide-react';
import {
  exportFinancialReportToExcel,
  exportFinancialReportToPdfFile,
  FinancialReportPayload,
} from '../utils/reportExporter';
import {
  computeFinancialSummary,
  computeBranchComparison,
  getVoucherCost,
  ReportPeriodMode,
  getLocalDateISOToday,
  formatISODateVN,
  filterDataByPeriod,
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

const PROMO_CATEGORIES: PromotionCategory[] = [
  'Phiếu giảm phần trăm (%)',
  'Phiếu giảm tiền trực tiếp (VND)',
  'Phiếu giờ vàng (Happy Hour)',
  'Phiếu tri ân Hội viên',
  'Phiếu khai trương / Sự kiện',
];

const getTodayISO = () => getLocalDateISOToday();

const formatDateVN = (iso?: string) => formatISODateVN(iso || '');
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

export const AdminDashboard: React.FC = () => {
  const {
    branches,
    tables,
    staffList,
    roles,
    orders,
    products,
    recipes,
    ingredients,
    lots,
    giuRecords,
    stockVouchers,
    promotions,
    auditLogs,
    currentShift,
    currentUser,
    hasPermission,
    addBranch,
    updateBranch,
    updateRolePermissions,
    toggleStaffLock,
    resetStaffPassword,
    addStaff,
    updateStaff,
    deleteStaff,
    addProduct,
    updateProduct,
    updateProductPrice,
    toggleProductActive,
    updateRecipe,
    calculateRecipeCost,
    getAvailableStock,
    getProductMaxQty,
    addPromotion,
    updatePromotion,
    togglePromotionActive,
    deletePromotion,
    addAuditLog,
    pendingNav,
    clearPendingNav,
  } = useAppStore();
  void giuRecords;

  const canOverview = hasPermission('report.view');
  const canBranches = hasPermission('branches.manage');
  const canRbac = hasPermission('rbac.manage');
  const canStaff = hasPermission('staff.all');
  const canEditMenu = hasPermission('menu.manage');
  const canEditRecipe = hasPermission('recipe.edit');
  const canMenu = canEditMenu || hasPermission('recipe.view') || canEditRecipe;
  const canPromos = hasPermission('promo.manage');
  const canAudit = hasPermission('audit.all');

  const [activeTab, setActiveTab] = useState<
    'overview' | 'branches' | 'rbac' | 'staff' | 'menu' | 'promos' | 'audit'
  >('overview');
  const [highlightedVoucherId, setHighlightedVoucherId] = useState<string | null>(null);

  const allowedTabs = useMemo(() => {
    const tabs: Array<'overview' | 'branches' | 'rbac' | 'staff' | 'menu' | 'promos' | 'audit'> = [];
    if (canOverview) tabs.push('overview');
    if (canBranches) tabs.push('branches');
    if (canRbac) tabs.push('rbac');
    if (canStaff) tabs.push('staff');
    if (canMenu) tabs.push('menu');
    if (canPromos) tabs.push('promos');
    if (canAudit) tabs.push('audit');
    return tabs;
  }, [canOverview, canBranches, canRbac, canStaff, canMenu, canPromos, canAudit]);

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
      setHighlightedVoucherId(targetId);
      setTimeout(() => {
        document.getElementById(`admin-voucher-${targetId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      setTimeout(() => setHighlightedVoucherId(null), 5000);
    }
    clearPendingNav();
  }, [pendingNav, clearPendingNav, allowedTabs]);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // New Branch Modal
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);
  const [newBranchCode, setNewBranchCode] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [newBranchManager, setNewBranchManager] = useState('');

  // Edit Branch Modal
  const [editingBranch, setEditingBranch] = useState<{
    id: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    managerName: string;
  } | null>(null);

  // Edit Role Modal / Permission Picker
  const [editingRole, setEditingRole] = useState<VaiTro | null>(null);
  const [editingPermissions, setEditingPermissions] = useState<string[]>([]);

  // Staff Search & Filter
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [staffBranchFilter, setStaffBranchFilter] = useState('ALL');
  const [adminMenuCategory, setAdminMenuCategory] = useState<string>('Tất cả');
  const [adminMenuSearch, setAdminMenuSearch] = useState<string>('');

  // Admin Menu Product Info Edit State (Chỉnh sửa Tên món, Nhóm & Giá S/M/L toàn chuỗi)
  const [editingProduct, setEditingProduct] = useState<{
    id: string;
    name: string;
    category: Product['category'];
    priceS: number;
    priceM: number;
    priceL: number;
  } | null>(null);

  // Admin Add New Product Modal State (Tab 5: Thực đơn & Công thức Chuỗi)
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [newProdCode, setNewProdCode] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<string>('Cà phê');
  const [newProdPriceS, setNewProdPriceS] = useState<number>(35000);
  const [newProdPriceM, setNewProdPriceM] = useState<number>(45000);
  const [newProdPriceL, setNewProdPriceL] = useState<number>(55000);
  const [newProdHasOptions, setNewProdHasOptions] = useState<boolean>(true);
  const [newProdImageUrl, setNewProdImageUrl] = useState<string>('');
  const [newProdDesc, setNewProdDesc] = useState<string>('');
  const [addProdError, setAddProdError] = useState<string | null>(null);

  const openAddProductModal = () => {
    const existingNums = products
      .map((p) => {
        const m = p.code.match(/\d+/);
        return m ? Number(m[0]) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const nextNum = Math.max(products.length, ...existingNums) + 1;
    setNewProdCode(`SP${String(nextNum).padStart(3, '0')}`);
    setNewProdName('');
    setNewProdCategory('Cà phê');
    setNewProdPriceS(35000);
    setNewProdPriceM(45000);
    setNewProdPriceL(55000);
    setNewProdHasOptions(true);
    setNewProdImageUrl('');
    setNewProdDesc('');
    setAddProdError(null);
    setShowAddProductModal(true);
  };

  // Admin Executive Report Period State (Chỉ từ Ngày trở lên — KHÔNG có Theo ca)
  const todayISO = getLocalDateISOToday();
  type AdminPeriodMode = Exclude<ReportPeriodMode, 'shift'>;
  const [adminPeriodMode, setAdminPeriodMode] = useState<AdminPeriodMode>('day');
  const [adminAnchorDate, setAdminAnchorDate] = useState<string>(() => getLocalDateISOToday());
  const [adminCustomFrom, setAdminCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [adminCustomTo, setAdminCustomTo] = useState<string>(() => getLocalDateISOToday());

  // New Staff Modal
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<Role>('Phục vụ');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffBranch, setNewStaffBranch] = useState('CN-CG');

  // Edit Staff Modal
  const [editingStaff, setEditingStaff] = useState<{
    id: string;
    name: string;
    role: Role;
    phone: string;
    branchId: string;
  } | null>(null);

  // Recipe Editing State (B4: Admin & Pha chế can edit recipes)
  const [editingRecipe, setEditingRecipe] = useState<{
    productId: string;
    size: CupSize;
    items: RecipeItem[];
  } | null>(null);

  // Scientific Global Audit Filters
  const [auditQuery, setAuditQuery] = useState('');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<AuditCategoryKey>('all');
  const [auditBranchFilter, setAuditBranchFilter] = useState<string>('ALL');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('ALL');
  const [auditDateFilter, setAuditDateFilter] = useState<string>('');

  // Per-Branch Promotion Management State
  const [promoBranchFilter, setPromoBranchFilter] = useState<string>('ALL_FILTER');
  const [promoSearchQuery, setPromoSearchQuery] = useState<string>('');
  const [showPromoModal, setShowPromoModal] = useState<boolean>(false);
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoFormCode, setPromoFormCode] = useState<string>('');
  const [promoFormName, setPromoFormName] = useState<string>('');
  const [promoFormCategory, setPromoFormCategory] = useState<PromotionCategory>('Phiếu giảm tiền trực tiếp (VND)');
  const [promoFormBranchId, setPromoFormBranchId] = useState<string>('CN-CG');
  const [promoFormType, setPromoFormType] = useState<'pct' | 'amt'>('amt');
  const [promoFormValue, setPromoFormValue] = useState<number>(20000);
  const [promoFormMinOrder, setPromoFormMinOrder] = useState<number>(50000);
  const [promoFormMaxUses, setPromoFormMaxUses] = useState<number>(100);
  const [promoFormStartDate, setPromoFormStartDate] = useState<string>(() => getTodayISO());
  const [promoFormEndDate, setPromoFormEndDate] = useState<string>('2026-12-31');
  const [promoFormActive, setPromoFormActive] = useState<boolean>(true);
  const [promoFormNote, setPromoFormNote] = useState<string>('');

  const openCreatePromoModal = (defaultBranchId: string = 'CN-CG') => {
    setModalError(null);
    setEditingPromoId(null);
    setPromoFormCode('');
    setPromoFormName('');
    setPromoFormCategory('Phiếu giảm tiền trực tiếp (VND)');
    setPromoFormBranchId(defaultBranchId);
    setPromoFormType('amt');
    setPromoFormValue(20000);
    setPromoFormMinOrder(50000);
    setPromoFormMaxUses(100);
    setPromoFormStartDate(getTodayISO());
    setPromoFormEndDate('2026-12-31');
    setPromoFormActive(true);
    setPromoFormNote('');
    setShowPromoModal(true);
  };

  const openEditPromoModal = (promo: Promotion) => {
    setModalError(null);
    setEditingPromoId(promo.id);
    setPromoFormCode(promo.code);
    setPromoFormName(promo.name || '');
    setPromoFormCategory(
      promo.voucherCategory || (promo.type === 'pct' ? 'Phiếu giảm phần trăm (%)' : 'Phiếu giảm tiền trực tiếp (VND)')
    );
    setPromoFormBranchId(promo.branchId || 'ALL');
    setPromoFormType(promo.type);
    setPromoFormValue(promo.value);
    setPromoFormMinOrder(promo.minOrderValue);
    setPromoFormMaxUses(promo.maxUses);
    setPromoFormStartDate(promo.startDate);
    setPromoFormEndDate(promo.endDate);
    setPromoFormActive(promo.isActive);
    setPromoFormNote(promo.note || '');
    setShowPromoModal(true);
  };

  const handleSavePromotion = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const payload = {
      code: promoFormCode.trim().toUpperCase(),
      name: promoFormName.trim() || `Phiếu ${promoFormCode.trim().toUpperCase()}`,
      voucherCategory: promoFormCategory,
      branchId: promoFormBranchId,
      type: promoFormType,
      value: Number(promoFormValue) || 0,
      minOrderValue: Math.max(0, Number(promoFormMinOrder) || 0),
      maxUses: Math.max(1, Number(promoFormMaxUses) || 1),
      startDate: promoFormStartDate,
      endDate: promoFormEndDate,
      isActive: promoFormActive,
      note: promoFormNote.trim() || undefined,
    };

    const res = editingPromoId
      ? updatePromotion(editingPromoId, payload)
      : addPromotion(payload);

    if (!res.success) {
      setModalError(res.error || 'Không thể lưu phiếu khuyến mãi.');
      return;
    }

    const branchLabel =
      payload.branchId === 'ALL'
        ? 'Toàn hệ thống'
        : branches.find((b) => b.id === payload.branchId)?.name || payload.branchId;

    showNotice(
      'ok',
      editingPromoId
        ? `Đã cập nhật phiếu khuyến mãi ${payload.code} (${branchLabel})!`
        : `Đã cấp phát phiếu khuyến mãi ${payload.code} cho ${branchLabel} (hiệu lực ${formatDateVN(payload.startDate)} → ${formatDateVN(payload.endDate)})!`
    );
    setModalError(null);
    setShowPromoModal(false);
  };

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  // Multi-period Chain Financial Summary (Single Source of Truth — đồng bộ tuyệt đối với Cửa hàng trưởng)
  const adminFiltered = useMemo(
    () =>
      filterDataByPeriod({
        orders,
        stockVouchers,
        mode: adminPeriodMode,
        anchorDate: adminAnchorDate,
        customFrom: adminCustomFrom,
        customTo: adminCustomTo,
      }),
    [orders, stockVouchers, adminPeriodMode, adminAnchorDate, adminCustomFrom, adminCustomTo]
  );

  const chainSummary = useMemo(
    () =>
      computeFinancialSummary({
        orders: adminFiltered.orders,
        stockVouchers: adminFiltered.stockVouchers,
        lots,
        products,
        branchId: 'ALL',
      }),
    [adminFiltered, lots, products]
  );

  const totalRevenue = chainSummary.totalRevenue;
  const paidOrdersCount = chainSummary.paidOrdersCount;
  const completedOrdersCount = chainSummary.completedPaidOrdersCount;
  const chainImportVouchers = chainSummary.importVouchers;
  const totalImportCost = chainSummary.totalImportCost;
  const chainGrossProfit = chainSummary.grossProfit;
  const chainGrossProfitMargin = chainSummary.grossProfitMargin;

  // Branch comparison chart & reconciliation table data (tổng các chi nhánh === tổng toàn chuỗi)
  const branchComparisonData = useMemo(
    () =>
      computeBranchComparison({
        branches,
        orders: adminFiltered.orders,
        stockVouchers: adminFiltered.stockVouchers,
        lots,
        products,
      }),
    [branches, adminFiltered, lots, products]
  );

  const adminTrendSeries = useMemo(
    () =>
      computePeriodTrendSeries({
        orders: adminFiltered.orders,
        stockVouchers: adminFiltered.stockVouchers,
        lots,
        mode: adminPeriodMode,
        startDate: adminFiltered.range.startDate,
        endDate: adminFiltered.range.endDate,
        branchId: 'ALL',
      }),
    [adminFiltered, lots, adminPeriodMode]
  );

  const adminPaymentBreakdown = useMemo(
    () => computePaymentBreakdown(chainSummary.paidOrders),
    [chainSummary.paidOrders]
  );

  const PIE_COLORS = ['#7d6254', '#4f7d5c', '#6366f1', '#0ea5e9', '#d97706'];
  const adminPeriodLabel = adminFiltered.range.label;

  // Scientific Global Audit Log Analytics
  const auditCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: auditLogs.length };
    AUDIT_CATEGORIES.forEach((c) => {
      counts[c.key] = 0;
    });
    auditLogs.forEach((log) => {
      const cat = classifyAuditLog(log);
      counts[cat.key] = (counts[cat.key] || 0) + 1;
    });
    return counts;
  }, [auditLogs]);

  const auditAvailableRoles = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.role))).sort(),
    [auditLogs]
  );

  const filteredGlobalAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditCategoryFilter !== 'all' && classifyAuditLog(log).key !== auditCategoryFilter) {
        return false;
      }
      if (auditBranchFilter !== 'ALL' && log.branchId !== auditBranchFilter) {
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
          log.branchId.toLowerCase().includes(q) ||
          log.targetId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, auditCategoryFilter, auditBranchFilter, auditRoleFilter, auditDateFilter, auditQuery, todayISO]);

  const todayGlobalAuditCount = useMemo(
    () => auditLogs.filter((l) => extractAuditDateISO(l.timestamp, todayISO) === todayISO).length,
    [auditLogs, todayISO]
  );

  const buildChainReportPayload = (): FinancialReportPayload => {
    const nowFormatted = `${adminPeriodLabel} (Xuất lúc ${new Date().toLocaleDateString('vi-VN')} ${new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    })})`;
    const chainVirtualBranch: ChiNhanh = {
      id: 'ALL',
      code: 'ALL',
      name: 'Toàn chuỗi NOPITA Coffee',
      address: 'Hệ thống toàn quốc (Cầu Giấy & Hoàn Kiếm)',
      phone: '1900 6868',
      managerName: currentUser?.name || 'Quản trị viên',
      isActive: true,
    };
    return {
      branch: chainVirtualBranch,
      branchId: 'ALL',
      exporterName: currentUser?.name || 'Quản trị viên',
      exporterRole: currentUser?.role || 'Quản trị viên',
      shift: currentShift,
      reportDate: nowFormatted,
      totalRevenue,
      totalCost: totalImportCost,
      grossProfit: chainGrossProfit,
      grossProfitMargin: chainGrossProfitMargin,
      paidOrdersCount,
      averageOrderValue: chainSummary.averageOrderValue,
      orders: chainSummary.scopedOrders,
      importVouchers: chainImportVouchers,
      topProducts: chainSummary.topProducts,
      categorySales: chainSummary.categorySales,
      shiftTrend: [],
    };
  };

  const handleExportChainExcel = () => {
    exportFinancialReportToExcel(buildChainReportPayload());
    addAuditLog(
      'Xuất báo cáo Excel toàn chuỗi',
      'BaoCaoTaiChinh',
      'ALL',
      `Xuất báo cáo kỳ [${adminPeriodLabel}] toàn chuỗi (${totalRevenue.toLocaleString('vi-VN')} đ) ra Excel`
    );
    showNotice('ok', `Đã xuất Báo cáo Toàn chuỗi (${adminPeriodLabel}) ra file Excel (.xls)!`);
  };

  const handleExportChainPdf = () => {
    exportFinancialReportToPdfFile(buildChainReportPayload());
    addAuditLog(
      'Xuất báo cáo PDF toàn chuỗi',
      'BaoCaoTaiChinh',
      'ALL',
      `Xuất báo cáo kỳ [${adminPeriodLabel}] toàn chuỗi (${totalRevenue.toLocaleString('vi-VN')} đ) ra PDF`
    );
    showNotice('ok', `Đã tải xuống Báo cáo Toàn chuỗi (${adminPeriodLabel}) định dạng PDF (.pdf)!`);
  };

  // Handle Add Branch
  const handleCreateBranch = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!newBranchCode.trim() || !newBranchName.trim()) {
      setModalError('Vui lòng nhập mã và tên chi nhánh!');
      return;
    }
    const res = addBranch({
      code: newBranchCode.trim().toUpperCase(),
      name: newBranchName.trim(),
      address: newBranchAddress.trim() || 'Chưa cập nhật địa chỉ',
      phone: newBranchPhone.trim() || '024.xxxx.xxxx',
      managerName: newBranchManager.trim() || 'Chưa chỉ định',
      isActive: true,
    });
    if (!res.success) {
      setModalError(res.error || 'Tạo chi nhánh thất bại!');
    } else {
      showNotice('ok', `Đã thêm chi nhánh mới: ${newBranchName}!`);
      setModalError(null);
      setShowAddBranchModal(false);
      setNewBranchCode('');
      setNewBranchName('');
      setNewBranchAddress('');
      setNewBranchPhone('');
      setNewBranchManager('');
    }
  };

  // Handle Add Staff
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!newStaffName.trim()) {
      setModalError('Vui lòng nhập họ và tên nhân viên!');
      return;
    }
    const targetBranch = newStaffRole === 'Quản trị viên' ? 'ALL' : newStaffBranch;
    const res = await addStaff(newStaffName, newStaffRole, newStaffPhone, targetBranch);
    if (!res.success) {
      setModalError(res.error || 'Thêm nhân viên thất bại');
    } else {
      showNotice('ok', `Đã cấp tài khoản cho ${newStaffName}. Mật khẩu tạm: ${res.tempPassword}`);
      setModalError(null);
      setShowAddStaffModal(false);
      setNewStaffName('');
      setNewStaffPhone('');
    }
  };

  // Available permissions pool (khớp 100% với hasPermission trong store & INITIAL_ROLES)
  const ALL_SYSTEM_PERMISSIONS = [
    { code: 'admin.all', label: 'Toàn quyền Quản trị tối cao (Admin All)' },
    { code: 'branches.manage', label: 'Quản trị chi nhánh (Thêm/Sửa/Khóa chi nhánh)' },
    { code: 'rbac.manage', label: 'Quản trị ma trận phân quyền RBAC' },
    { code: 'staff.all', label: 'Quản trị tài khoản nhân sự toàn chuỗi' },
    { code: 'manager.all', label: 'Quyền Cửa hàng trưởng chi nhánh' },
    { code: 'approval.manage', label: 'Phê duyệt từ xa (Hủy đơn/Hoàn tiền/Nhập kho)' },
    { code: 'report.view', label: 'Xem báo cáo tài chính & Lãi gộp' },
    { code: 'staff.manage', label: 'Quản trị tài khoản & phân bổ nhân sự chi nhánh' },
    { code: 'tables.qr', label: 'Quản lý sơ đồ bàn & In mã QR gọi món' },
    { code: 'promo.manage', label: 'Cấu hình chương trình khuyến mãi' },
    { code: 'promo.apply', label: 'Áp mã khuyến mãi cho đơn hàng' },
    { code: 'menu.manage', label: 'Quản lý thực đơn, giá bán & trạng thái kinh doanh' },
    { code: 'recipe.edit', label: 'Cập nhật định mức công thức pha chế' },
    { code: 'recipe.view', label: 'Xem công thức & hướng dẫn pha chế' },
    { code: 'shift.manage', label: 'Quản lý mở/đóng ca & Chốt Z-Report' },
    { code: 'order.pos', label: 'Tạo đơn hàng tại quầy POS' },
    { code: 'orders.view', label: 'Xem & tra cứu danh sách đơn hàng' },
    { code: 'payment.settle', label: 'Thu tiền mặt / Quét thẻ / QR' },
    { code: 'member.manage', label: 'Đăng ký & Tích điểm hội viên' },
    { code: 'expense.manage', label: 'Quản lý thu chi phát sinh trong ca' },
    { code: 'tables.view', label: 'Xem trạng thái sơ đồ bàn' },
    { code: 'tables.status', label: 'Chuyển bàn, ghép bàn, dọn bàn' },
    { code: 'order.create', label: 'Ghi order tại bàn cho khách' },
    { code: 'order.serve', label: 'Bưng nước & Bấm trả món hoàn tất' },
    { code: 'kds.view', label: 'Xem màn hình KDS pha chế' },
    { code: 'kds.brew', label: 'Bấm Bắt đầu pha & Hoàn thành trừ kho FEFO' },
    { code: 'warehouse.view', label: 'Xem tồn kho thực tế & Tồn khả dụng' },
    { code: 'warehouse.import', label: 'Lập phiếu nhập kho theo lô & HSD' },
    { code: 'warehouse.scrap', label: 'Lập phiếu xuất hủy hao hụt' },
    { code: 'warehouse.audit', label: 'Chốt kiểm kê kho định kỳ' },
    { code: 'suppliers.view', label: 'Xem danh sách nhà cung cấp' },
    { code: 'audit.branch', label: 'Xem nhật ký hoạt động chi nhánh' },
    { code: 'audit.all', label: 'Xem nhật ký kiểm toán toàn chuỗi' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Admin Central Header */}
      <div className="bg-gradient-to-r from-[#4a382d] via-[#5c4639] to-[#7d6254] text-white rounded-3xl p-6 shadow-lg border border-[#3d2e25] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-400 text-stone-900 flex items-center justify-center font-black shadow-md ring-4 ring-white/10">
            <ShieldAlert size={30} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-widest uppercase px-2 py-0.5 rounded-full bg-amber-400 text-stone-900">
                HQ Master Control
              </span>
              <span className="text-xs text-amber-200 font-semibold">• Toàn quyền hệ thống</span>
            </div>
            <h1 className="text-2xl font-mont font-black tracking-wide mt-1">
              Bảng Quản Trị Hệ Thống Chuỗi
            </h1>
          </div>
        </div>

        {/* Global Key Stats Pills */}
        <div className="flex items-center gap-3">
          <div className="bg-black/25 px-4 py-2 rounded-2xl border border-white/10 text-center">
            <div className="text-[10px] text-amber-200 font-bold uppercase tracking-wider">Chi nhánh</div>
            <div className="text-xl font-mono font-black">{branches.length} cơ sở</div>
          </div>
          <div className="bg-black/25 px-4 py-2 rounded-2xl border border-white/10 text-center">
            <div className="text-[10px] text-amber-200 font-bold uppercase tracking-wider">Nhân sự chuỗi</div>
            <div className="text-xl font-mono font-black">{staffList.length} tài khoản</div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      {allowedTabs.length > 0 && (
        <div className="w-full bg-white dark:bg-stone-800 rounded-2xl p-2 shadow-sm border border-stone-200 dark:border-stone-700 flex flex-wrap items-center gap-1.5">
          {[
            { id: 'overview', label: '1. Tổng quan Toàn Chuỗi', icon: BarChart3, allowed: canOverview },
            { id: 'branches', label: '2. Quản lý Chi nhánh Chuỗi', icon: Building2, allowed: canBranches },
            { id: 'rbac', label: '3. Ma trận Phân quyền (RBAC)', icon: Layers, allowed: canRbac },
            { id: 'staff', label: '4. Tài khoản & Mở khóa', icon: Users, allowed: canStaff },
            { id: 'menu', label: '5. Thực đơn & Công thức Chuỗi', icon: Coffee, allowed: canMenu },
            { id: 'promos', label: '6. Khuyến mãi Theo Cửa hàng', icon: Tag, allowed: canPromos },
            { id: 'audit', label: '7. Nhật ký Kiểm toán Chuỗi', icon: ClipboardList, allowed: canAudit },
          ]
            .filter((tab) => tab.allowed)
            .map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                    activeTab === tab.id
                      ? 'bg-[#7d6254] text-white shadow font-extrabold'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700/50'
                  }`}
                >
                  <Icon size={15} className="shrink-0" />
                  {tab.label}
                </button>
              );
            })}
        </div>
      )}

      {/* Global Alert Notification */}
      {notice && (
        <div
          className={`p-4 rounded-2xl flex items-center gap-3 text-xs font-bold shadow ${
            notice.type === 'ok'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-red-50 text-red-900 border border-red-200'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{notice.text}</span>
        </div>
      )}

      {allowedTabs.length === 0 && (
        <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-10 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
            <Lock size={22} />
          </div>
          <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
            Tài khoản chưa được cấp quyền trên Bảng Quản Trị Hệ Thống
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Các quyền truy cập mục quản trị hiện đang bị tắt trong Ma trận Phân quyền (RBAC).
          </p>
        </div>
      )}

      {/* TAB CONTENT WITH TRANSITIONS */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: 'easeInOut' }}
          className="w-full space-y-6"
        >
          {/* TAB 1: TỔNG QUAN & BÁO CÁO ĐA KỲ TOÀN CHUỖI (TỪ NGÀY TRỞ LÊN — KHÔNG THEO CA) */}
          {activeTab === 'overview' && canOverview && (
            <div className="space-y-6">
              {/* Executive Scientific Period Control Bar */}
              <div className="bg-white dark:bg-stone-800 p-5 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                      <BarChart3 className="text-[#7d6254]" size={19} />
                      Báo Cáo Điều Hành Toàn Chuỗi ({branches.length} Chi nhánh)
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Kỳ báo cáo đang xem:{' '}
                      <span className="font-bold text-[#7d6254]">{adminPeriodLabel}</span> •{' '}
                      {paidOrdersCount} đơn đã thu • {chainImportVouchers.length} phiếu nhập kho
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleExportChainExcel}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition active:scale-95"
                    >
                      <FileSpreadsheet size={15} className="shrink-0" />
                      <span>Xuất Excel (.xls)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportChainPdf}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition active:scale-95"
                    >
                      <FileText size={15} className="shrink-0" />
                      <span>Xuất PDF (.pdf)</span>
                    </button>
                  </div>
                </div>

                {/* Period Buttons (Day, Week, Month, Quarter, Custom — NO Shift mode) */}
                <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl overflow-x-auto max-w-full no-scrollbar">
                    {(
                      [
                        { id: 'day', label: 'Trong ngày' },
                        { id: 'week', label: 'Trong tuần' },
                        { id: 'month', label: 'Trong tháng' },
                        { id: 'quarter', label: 'Trong quý' },
                        { id: 'custom', label: 'Tùy chỉnh ngày' },
                      ] as { id: AdminPeriodMode; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAdminPeriodMode(item.id)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                          adminPeriodMode === item.id
                            ? 'bg-[#7d6254] text-white shadow-xs'
                            : 'text-stone-600 hover:bg-white/80 hover:text-stone-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {adminPeriodMode === 'custom' ? (
                      <>
                        <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5 whitespace-nowrap shrink-0">
                          <span className="text-stone-500 font-semibold">Từ:</span>
                          <input
                            type="date"
                            value={adminCustomFrom}
                            onChange={(e) => setAdminCustomFrom(e.target.value)}
                            className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5 whitespace-nowrap shrink-0">
                          <span className="text-stone-500 font-semibold">Đến:</span>
                          <input
                            type="date"
                            value={adminCustomTo}
                            onChange={(e) => setAdminCustomTo(e.target.value)}
                            className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            d.setDate(d.getDate() - 6);
                            setAdminCustomFrom(
                              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                            );
                            setAdminCustomTo(todayISO);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 font-bold text-stone-700 whitespace-nowrap shrink-0"
                        >
                          7 ngày
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            d.setDate(d.getDate() - 29);
                            setAdminCustomFrom(
                              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                            );
                            setAdminCustomTo(todayISO);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 font-bold text-stone-700 whitespace-nowrap shrink-0"
                        >
                          30 ngày
                        </button>
                      </>
                    ) : (
                      <>
                        <label className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5 whitespace-nowrap shrink-0">
                          <Calendar size={13} className="text-[#7d6254] shrink-0" />
                          <span className="text-stone-500 font-semibold">Ngày mốc:</span>
                          <input
                            type="date"
                            value={adminAnchorDate}
                            onChange={(e) => setAdminAnchorDate(e.target.value)}
                            className="bg-transparent font-mono font-bold text-stone-800 outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setAdminAnchorDate(todayISO)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 font-bold whitespace-nowrap shrink-0"
                        >
                          Hôm nay
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Executive Metrics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                    <span>1. DOANH THU TOÀN CHUỖI</span>
                    <DollarSign className="text-emerald-500" size={18} />
                  </div>
                  <div className="text-2xl font-black font-mono text-emerald-600">
                    {totalRevenue.toLocaleString('vi-VN')} đ
                  </div>
                  <div className="text-[11px] text-stone-500 font-semibold mt-1 flex items-center gap-1">
                    <TrendingUp size={12} className="text-emerald-600" />
                    {paidOrdersCount} đơn đã thu ({completedOrdersCount} hoàn tất)
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                    <span>2. CHI PHÍ NHẬP KHO</span>
                    <Layers className="text-amber-500" size={18} />
                  </div>
                  <div className="text-2xl font-black font-mono text-amber-600">
                    {Math.round(totalImportCost).toLocaleString('vi-VN')} đ
                  </div>
                  <div className="text-[11px] text-stone-500 font-semibold mt-1">
                    Từ {chainImportVouchers.length} phiếu nhập kho đã duyệt trong kỳ
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                    <span>3. LỢI NHUẬN GỘP CHUỖI</span>
                    <CheckCircle2 className="text-blue-500" size={18} />
                  </div>
                  <div
                    className={`text-2xl font-black font-mono ${
                      chainGrossProfit >= 0 ? 'text-[#7d6254] dark:text-amber-300' : 'text-red-600'
                    }`}
                  >
                    {Math.round(chainGrossProfit).toLocaleString('vi-VN')} đ
                  </div>
                  <div className="text-[11px] text-blue-600 font-semibold mt-1">
                    Biên lợi nhuận gộp toàn chuỗi: {chainGrossProfitMargin}%
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-stone-500 text-xs font-bold mb-2">
                    <span>4. GIÁ TRỊ TB / ĐƠN (AOV)</span>
                    <CreditCard className="text-indigo-500" size={18} />
                  </div>
                  <div className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100">
                    {chainSummary.averageOrderValue.toLocaleString('vi-VN')} đ
                  </div>
                  <div className="text-[11px] text-stone-500 font-semibold mt-1">
                    {staffList.filter((s) => s.isLocked).length > 0 ? (
                      <span className="text-red-600">
                        {staffList.filter((s) => s.isLocked).length} tài khoản đang bị khóa
                      </span>
                    ) : (
                      `TM: ${chainSummary.cashRevenue.toLocaleString('vi-VN')} đ • CK: ${chainSummary.nonCashRevenue.toLocaleString('vi-VN')} đ`
                    )}
                  </div>
                </div>
              </div>

              {/* Multi-period Chain Trend Chart */}
              <div className="bg-white dark:bg-stone-800 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                    <Activity className="text-[#7d6254]" size={18} />
                    Xu Hướng Doanh Thu – Chi Phí – Lợi Nhuận Gộp Toàn Chuỗi ({adminPeriodLabel})
                  </h3>
                  <span className="text-xs font-mono font-bold px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200">
                    Tổng doanh thu kỳ: {totalRevenue.toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={adminTrendSeries} margin={{ top: 10, right: 20, left: 5, bottom: 10 }}>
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

              {/* Bảng Đối Chiếu Doanh Thu & Lợi Nhuận Gộp Theo Chi Nhánh */}
              <div className="bg-white dark:bg-stone-800 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                      Đối Chiếu Doanh Thu &amp; Lợi Nhuận Gộp Theo Từng Chi Nhánh ({adminPeriodLabel})
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Số liệu từng chi nhánh đồng bộ 100% với màn hình Báo cáo của Cửa hàng trưởng cùng kỳ.
                    </p>
                  </div>
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3 font-bold whitespace-nowrap">Chi nhánh</th>
                        <th className="p-3 font-bold whitespace-nowrap">Cửa hàng trưởng</th>
                        <th className="p-3 font-bold text-center whitespace-nowrap">Đơn đã thu</th>
                        <th className="p-3 font-bold text-right whitespace-nowrap">Doanh thu đã thu</th>
                        <th className="p-3 font-bold text-right whitespace-nowrap">Chi phí nhập kho</th>
                        <th className="p-3 font-bold text-right whitespace-nowrap">Lợi nhuận gộp</th>
                        <th className="p-3 font-bold text-center whitespace-nowrap">Biên lãi gộp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                      {branchComparisonData.map((row) => {
                        const branchObj = branches.find((b) => b.id === row.branchId);
                        return (
                          <tr key={row.branchId} className="hover:bg-stone-50/80 dark:hover:bg-stone-700/20">
                            <td className="p-3 font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                              <span>{row.fullName}</span>
                              <span className="ml-2 font-mono text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-700 text-[#7d6254] dark:text-amber-300 whitespace-nowrap shrink-0">
                                {row.branchId}
                              </span>
                            </td>
                            <td className="p-3 text-stone-600 dark:text-stone-300 whitespace-nowrap">
                              {branchObj?.managerName || '—'}
                            </td>
                            <td className="p-3 text-center font-mono tabular-nums font-bold whitespace-nowrap">{row.orderCount} đơn</td>
                            <td className="p-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                              {row.revenue.toLocaleString('vi-VN')} đ
                            </td>
                            <td className="p-3 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                              {Math.round(row.importCost).toLocaleString('vi-VN')} đ
                              <span className="block text-[10px] font-normal text-stone-400">
                                ({row.importVoucherCount} phiếu)
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono tabular-nums font-black text-[#7d6254] dark:text-amber-200 whitespace-nowrap">
                              {Math.round(row.grossProfit).toLocaleString('vi-VN')} đ
                            </td>
                            <td className="p-3 text-center font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                              {row.grossProfitMargin}%
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-amber-50/80 dark:bg-stone-900/80 border-t-2 border-[#7d6254]/40 font-bold">
                        <td className="p-3 text-stone-900 dark:text-stone-100 whitespace-nowrap" colSpan={2}>
                          TỔNG TOÀN CHUỖI ({branches.length} chi nhánh)
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums text-stone-900 dark:text-stone-100 whitespace-nowrap">
                          {paidOrdersCount} đơn
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                          {totalRevenue.toLocaleString('vi-VN')} đ
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300 whitespace-nowrap">
                          {Math.round(totalImportCost).toLocaleString('vi-VN')} đ
                        </td>
                        <td className="p-3 text-right font-mono tabular-nums font-black text-[#7d6254] dark:text-amber-300 whitespace-nowrap">
                          {Math.round(chainGrossProfit).toLocaleString('vi-VN')} đ
                        </td>
                        <td className="p-3 text-center font-mono tabular-nums text-blue-700 dark:text-blue-300 whitespace-nowrap">
                          {chainGrossProfitMargin}%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3-column Scientific Breakdown: Payment Methods + Top Products + Category Pie */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-stone-800 p-5 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                  <h4 className="font-bold text-stone-900 text-sm flex items-center gap-2">
                    <CreditCard size={15} className="text-[#7d6254]" />
                    Cơ cấu thanh toán toàn chuỗi
                  </h4>
                  {adminPaymentBreakdown.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-400 italic">
                      Chưa phát sinh giao dịch trong kỳ.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {adminPaymentBreakdown.map((pm) => (
                        <div key={pm.method} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-stone-800">{pm.method}</span>
                            <span className="font-mono font-bold text-[#7d6254]">
                              {pm.revenue.toLocaleString('vi-VN')} đ ({pm.sharePct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#7d6254] rounded-full"
                              style={{ width: `${Math.max(4, pm.sharePct)}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-stone-400">{pm.orderCount} đơn hàng</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-stone-800 p-5 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                  <h4 className="font-bold text-stone-900 text-sm">Top sản phẩm bán chạy toàn chuỗi</h4>
                  {chainSummary.topProducts.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-400 italic">
                      Chưa có đơn hàng trong kỳ.
                    </div>
                  ) : (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chainSummary.topProducts} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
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

                <div className="bg-white dark:bg-stone-800 p-5 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                  <h4 className="font-bold text-stone-900 text-sm">Cơ cấu doanh thu theo nhóm món</h4>
                  {chainSummary.categorySales.length === 0 ? (
                    <div className="py-10 text-center text-xs text-stone-400 italic">
                      Chưa có dữ liệu nhóm món trong kỳ.
                    </div>
                  ) : (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chainSummary.categorySales}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={72}
                            label={({ name, percent }: { name?: string; percent?: number }) =>
                              `${name || ''}: ${((percent ?? 0) * 100).toFixed(0)}%`
                            }
                          >
                            {chainSummary.categorySales.map((_, idx) => (
                              <Cell key={`admin-pie-${idx}`} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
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

              {/* Multi-Branch Comparison Bar Chart */}
              <div className="bg-white dark:bg-stone-800 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                    So Sánh Doanh Thu, Chi Phí Nhập Kho &amp; Số Đơn Theo Chi Nhánh ({adminPeriodLabel})
                  </h3>
                  <span className="text-xs font-mono font-bold px-3 py-1 bg-stone-100 dark:bg-stone-700 rounded-lg">
                    Đồng bộ toàn chuỗi
                  </span>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={branchComparisonData} margin={{ top: 20, right: 30, left: 10, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 'bold' }} />
                      <YAxis yAxisId="left" orientation="left" stroke="#7d6254" tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" stroke="#d97706" tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          name === 'Số đơn hàng' ? `${val} đơn` : `${Number(val).toLocaleString('vi-VN')} đ`,
                          name,
                        ]}
                      />
                      <Legend />
                      <Bar yAxisId="left" dataKey="revenue" name="Doanh thu (VND)" fill="#7d6254" radius={[6, 6, 0, 0]} />
                      <Bar yAxisId="left" dataKey="importCost" name="Chi phí nhập kho (VND)" fill="#ef4444" radius={[6, 6, 0, 0]} />
                      <Bar yAxisId="right" dataKey="orderCount" name="Số đơn hàng" fill="#d97706" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Phiếu Nhập Kho toàn chuỗi trong kỳ */}
              <div className="bg-white dark:bg-stone-800 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                    Bảng Kê Phiếu Nhập Kho Toàn Chuỗi Trong Kỳ ({adminPeriodLabel})
                  </h3>
                  <span className="text-xs font-mono font-bold px-3 py-1 bg-amber-50 dark:bg-amber-950/40 text-[#7d6254] dark:text-amber-300 rounded-lg border border-amber-200 dark:border-amber-800">
                    Tổng chi phí kỳ: {Math.round(totalImportCost).toLocaleString('vi-VN')} đ ({chainImportVouchers.length} phiếu)
                  </span>
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3 font-bold whitespace-nowrap">Mã Phiếu</th>
                        <th className="p-3 font-bold whitespace-nowrap">Chi nhánh</th>
                        <th className="p-3 font-bold whitespace-nowrap">Ngày / Giờ</th>
                        <th className="p-3 font-bold whitespace-nowrap">Nhà cung cấp</th>
                        <th className="p-3 font-bold whitespace-nowrap">Người nhập</th>
                        <th className="p-3 font-bold whitespace-nowrap">Chi tiết lô nhập</th>
                        <th className="p-3 font-bold text-right whitespace-nowrap">Tổng chi phí</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                      {chainImportVouchers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-stone-400 italic">
                            Không phát sinh phiếu nhập kho nào trong kỳ {adminPeriodLabel}.
                          </td>
                        </tr>
                      ) : (
                        chainImportVouchers.map((v) => (
                          <tr
                            key={v.id}
                            id={`admin-voucher-${v.id}`}
                            className={`transition-colors ${
                              highlightedVoucherId === v.id
                                ? 'bg-amber-100/90 dark:bg-amber-900/40 ring-2 ring-inset ring-amber-500'
                                : 'hover:bg-stone-50/80 dark:hover:bg-stone-700/20'
                            }`}
                          >
                            <td className="p-3 font-mono font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">{v.id}</td>
                            <td className="p-3 font-mono font-bold text-[#7d6254] dark:text-amber-300 whitespace-nowrap">
                              {v.branchId || 'CN-CG'}
                            </td>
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

          {/* TAB 2: QUẢN LÝ CHUỖI CHI NHÁNH (QUYỀN DUY NHẤT CỦA ADMIN) */}
          {activeTab === 'branches' && canBranches && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                  <Building2 className="text-[#7d6254]" size={20} />
                  Danh Sách & Quản Trị Chi Nhánh Chuỗi
                </h3>

                <button
                  onClick={() => {
                    setModalError(null);
                    setShowAddBranchModal(true);
                  }}
                  className="px-4 py-2.5 bg-[#7d6254] hover:bg-[#685145] text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow"
                >
                  <Plus size={15} className="shrink-0" />
                  Khai Trương Chi Nhánh Mới
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {branches.map((b) => {
                  const branchTables = tables.filter((t) => t.branchId === b.id);
                  const branchStaff = staffList.filter((s) => s.branchId === b.id);

                  return (
                    <div
                      key={b.id}
                      className="bg-white dark:bg-stone-800 rounded-3xl p-6 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4 relative min-w-0 flex flex-col justify-between h-full"
                    >
                      <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-mont font-black text-lg text-stone-900 dark:text-stone-100">
                              {b.name}
                            </h4>
                            <span className="font-mono text-xs px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-700 font-bold text-[#7d6254] dark:text-[#c4a482] whitespace-nowrap shrink-0">
                              {b.code} ({b.id})
                            </span>
                          </div>
                          <p className="text-xs text-stone-500 mt-1 flex items-center gap-1 break-words">
                            <MapPin size={13} className="shrink-0" /> {b.address}
                          </p>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 ${
                            b.isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-stone-100 text-stone-600 dark:bg-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {b.isActive ? 'Đang hoạt động' : 'Tạm dừng'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-700/80 text-xs">
                        <div className="min-w-0">
                          <span className="text-stone-400 block text-[11px]">Cửa hàng trưởng:</span>
                          <span className="font-bold text-stone-800 dark:text-stone-200">
                            {b.managerName || 'Chưa chỉ định'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-stone-400 block text-[11px]">Hotline:</span>
                          <span className="font-bold font-mono text-stone-800 dark:text-stone-200 whitespace-nowrap">{b.phone}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-stone-400 block text-[11px]">Bàn phục vụ:</span>
                          <span className="font-bold text-[#7d6254] dark:text-amber-300 whitespace-nowrap">{branchTables.length} bàn</span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-stone-400 block text-[11px]">Nhân sự phụ trách:</span>
                          <span className="font-bold text-stone-800 dark:text-stone-200 whitespace-nowrap">{branchStaff.length} người</span>
                        </div>
                      </div>
                      </div>

                      {/* Admin Controls */}
                      <div className="flex gap-2 pt-2 border-t border-stone-100 dark:border-stone-700">
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setEditingBranch({
                              id: b.id,
                              code: b.code,
                              name: b.name,
                              address: b.address,
                              phone: b.phone,
                              managerName: b.managerName || '',
                            });
                          }}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-100 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white text-stone-700 dark:text-stone-200 transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Edit2 size={13} className="shrink-0" />
                          Chỉnh sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateBranch(b.id, { isActive: !b.isActive });
                            showNotice('ok', `Đã đổi trạng thái hoạt động của ${b.name}`);
                          }}
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                            b.isActive
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                              : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                          }`}
                        >
                          {b.isActive ? 'Tạm ngưng hoạt động' : 'Kích hoạt mở lại'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: MA TRẬN PHÂN QUYỀN RBAC (QUYỀN ĐỘC QUYỀN CỦA ADMIN) */}
          {activeTab === 'rbac' && canRbac && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                  <Layers className="text-[#7d6254]" size={20} />
                  Ma Trận Phân Quyền Vai Trò Hệ Thống (RBAC Matrix)
                </h3>
              </div>

              {/* Roles Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {roles.map((role) => {
                  return (
                    <div
                      key={role.id}
                      className="bg-white dark:bg-stone-800 rounded-3xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-3 flex flex-col justify-between h-full min-w-0"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-mont font-black text-base text-stone-900 dark:text-stone-100 truncate">
                            {role.name}
                          </h4>
                          <span className="font-mono text-[10px] bg-stone-100 dark:bg-stone-700 px-2 py-0.5 rounded font-bold whitespace-nowrap shrink-0">
                            {role.permissions.length} quyền
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 mt-1 leading-relaxed">{role.description}</p>

                        <div className="mt-3 space-y-1">
                          <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider block">
                            Các quyền cấp phép (Permissions):
                          </span>
                          <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto no-scrollbar">
                            {role.permissions.map((p) => (
                              <span
                                key={p}
                                className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-900 text-[10px] font-mono font-bold text-[#7d6254] dark:text-[#c4a482] border border-stone-200 dark:border-stone-700 whitespace-nowrap"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          setEditingRole(role);
                          setEditingPermissions([...role.permissions]);
                        }}
                        className="w-full py-2 px-3 bg-stone-100 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Edit2 size={13} className="shrink-0" />
                        Chỉnh sửa phân quyền vai trò
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: QUẢN LÝ TOÀN BỘ TÀI KHOẢN & MỞ KHÓA KHẨN CẤP */}
          {activeTab === 'staff' && canStaff && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                  <Users className="text-[#7d6254]" size={20} />
                  Quản Lý Danh Sách Tài Khoản Toàn Chuỗi & Mở Khóa (B3)
                </h3>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Tìm tên, username, SĐT..."
                      value={staffSearchQuery}
                      onChange={(e) => setStaffSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-600 text-xs bg-white dark:bg-stone-900"
                    />
                    <Search size={14} className="absolute left-2.5 top-2 text-stone-400" />
                  </div>

                  <select
                    value={staffBranchFilter}
                    onChange={(e) => setStaffBranchFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-600 text-xs bg-white dark:bg-stone-900 font-semibold"
                  >
                    <option value="ALL">Tất cả chi nhánh</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => {
                      setModalError(null);
                      setShowAddStaffModal(true);
                    }}
                    className="px-3 py-1.5 bg-[#7d6254] hover:bg-[#685145] text-white rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow"
                  >
                    <Plus size={14} className="shrink-0" /> Thêm nhân sự
                  </button>
                </div>
              </div>

              {/* Staff Table */}
              <div className="bg-white dark:bg-stone-800 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 dark:bg-stone-900/60 text-stone-500 font-bold border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3.5 whitespace-nowrap">Họ và tên</th>
                        <th className="p-3.5 whitespace-nowrap">Tên đăng nhập</th>
                        <th className="p-3.5 whitespace-nowrap">Vai trò</th>
                        <th className="p-3.5 whitespace-nowrap">Chi nhánh phụ trách</th>
                        <th className="p-3.5 whitespace-nowrap">Số điện thoại</th>
                        <th className="p-3.5 whitespace-nowrap">Trạng thái tài khoản</th>
                        <th className="p-3.5 text-right whitespace-nowrap">Thao tác Quản trị</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/60">
                      {staffList
                        .filter((s) => {
                          const matchesBranch = staffBranchFilter === 'ALL' || s.branchId === staffBranchFilter || s.branchId === 'ALL';
                          const q = staffSearchQuery.toLowerCase();
                          const matchesQ =
                            !q ||
                            s.name.toLowerCase().includes(q) ||
                            s.username.toLowerCase().includes(q) ||
                            (s.phone && s.phone.includes(q));
                          return matchesBranch && matchesQ;
                        })
                        .map((staff) => {
                          const isSelf = currentUser?.id === staff.id;
                          return (
                            <tr key={staff.id} className="hover:bg-stone-50/60 dark:hover:bg-stone-700/30">
                              <td className="p-3.5 font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                                {staff.name}
                                {isSelf && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-stone-200 dark:bg-stone-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                                    Bạn
                                  </span>
                                )}
                                {staff.mustChangePassword && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold whitespace-nowrap shrink-0">
                                    Bắt buộc đổi MK
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 font-mono font-semibold text-stone-600 dark:text-stone-300 whitespace-nowrap">
                                {staff.username}
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center whitespace-nowrap shrink-0 ${
                                    staff.role === 'Quản trị viên'
                                      ? 'bg-amber-100 text-amber-900'
                                      : staff.role === 'Cửa hàng trưởng'
                                      ? 'bg-blue-100 text-blue-900'
                                      : 'bg-stone-100 text-stone-700 dark:bg-stone-700 dark:text-stone-300'
                                  }`}
                                >
                                  {staff.role}
                                </span>
                              </td>
                              <td className="p-3.5 font-semibold text-stone-600 dark:text-stone-300 whitespace-nowrap">
                                {staff.branchId === 'ALL'
                                  ? 'Toàn chuỗi (ALL)'
                                  : branches.find((b) => b.id === staff.branchId)?.name || staff.branchId}
                              </td>
                              <td className="p-3.5 font-mono tabular-nums whitespace-nowrap">{staff.phone}</td>
                              <td className="p-3.5 whitespace-nowrap">
                                {staff.isLocked ? (
                                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                    <Lock size={12} className="shrink-0" /> Bị khóa
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                    <Check size={12} className="shrink-0" /> Bình thường
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => {
                                      setModalError(null);
                                      setEditingStaff({
                                        id: staff.id,
                                        name: staff.name,
                                        role: staff.role,
                                        phone: staff.phone || '',
                                        branchId: staff.branchId || 'CN-CG',
                                      });
                                    }}
                                    className="px-2 py-1 bg-stone-100 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                                    title="Chỉnh sửa thông tin & vai trò"
                                  >
                                    <Edit2 size={12} className="shrink-0" /> Sửa
                                  </button>

                                  {staff.isLocked ? (
                                    <button
                                      onClick={() => {
                                        const res = toggleStaffLock(staff.id);
                                        if (res.success) {
                                          showNotice('ok', `Đã mở khóa tài khoản cho ${staff.name}!`);
                                        } else {
                                          showNotice('err', res.error || 'Không thể mở khóa');
                                        }
                                      }}
                                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                    >
                                      <Unlock size={12} className="shrink-0" /> Mở khóa
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => {
                                        const res = toggleStaffLock(staff.id);
                                        if (res.success) {
                                          showNotice('ok', `Đã khóa tài khoản của ${staff.name}`);
                                        } else {
                                          showNotice('err', res.error || 'Không thể khóa tài khoản này');
                                        }
                                      }}
                                      className="px-2 py-1 bg-stone-100 dark:bg-stone-700 hover:bg-red-500 hover:text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                                    >
                                      <Lock size={12} className="shrink-0" /> Khóa
                                    </button>
                                  )}

                                  <button
                                    onClick={async () => {
                                      const res = await resetStaffPassword(staff.id);
                                      if (res.success) {
                                        showNotice('ok', `Mật khẩu mới của ${staff.username}: ${res.tempPassword}`);
                                      } else {
                                        showNotice('err', res.error || 'Không thể cấp lại mật khẩu');
                                      }
                                    }}
                                    className="px-2 py-1 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-900 dark:text-amber-200 rounded-lg font-bold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                    title="Cấp mật khẩu tạm thời"
                                  >
                                    <KeyRound size={12} className="shrink-0" /> Reset MK
                                  </button>

                                  <button
                                    onClick={() => {
                                      const res = deleteStaff(staff.id);
                                      if (res.success) {
                                        showNotice('ok', `Đã xóa tài khoản ${staff.username} (${staff.name}).`);
                                      } else {
                                        showNotice('err', res.error || 'Không thể xóa tài khoản này');
                                      }
                                    }}
                                    className="px-2 py-1 bg-red-50 dark:bg-red-950/40 hover:bg-red-600 text-red-700 dark:text-red-300 hover:text-white rounded-lg font-semibold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                                    title="Xóa tài khoản"
                                  >
                                    <Trash2 size={12} className="shrink-0" /> Xóa
                                  </button>
                                </div>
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

          {/* TAB 5: THỰC ĐƠN & CÔNG THỨC CHUỖI (ADMIN ĐƯỢC SỬA TÊN MÓN, GIÁ S/M/L & CÔNG THỨC) */}
          {activeTab === 'menu' && canMenu && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                    Chuẩn Hóa Thực Đơn &amp; Công Thức Toàn Chuỗi ({products.length} sản phẩm)
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    Quản trị viên có thể chỉnh sửa tên món, nhóm thực đơn, bảng giá S/M/L, định mức công thức và trạng thái bán.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canEditMenu && (
                    <button
                      type="button"
                      onClick={openAddProductModal}
                      className="px-3.5 py-1.5 rounded-xl bg-[#7d6254] hover:bg-[#664e42] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap shrink-0"
                    >
                      <Plus size={14} /> Thêm món mới
                    </button>
                  )}
                  <div className="relative">
                    <input
                      type="text"
                      value={adminMenuSearch}
                      onChange={(e) => setAdminMenuSearch(e.target.value)}
                      placeholder="Tìm tên món, mã món..."
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/40 w-48"
                    />
                    <Search size={13} className="absolute left-2.5 top-2 text-stone-400" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                    {['Tất cả', 'Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setAdminMenuCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
                          adminMenuCategory === cat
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

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {products
                  .filter((p) => adminMenuCategory === 'Tất cả' || p.category === adminMenuCategory)
                  .filter((p) => {
                    const q = adminMenuSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.name.toLowerCase().includes(q) ||
                      p.code.toLowerCase().includes(q) ||
                      p.category.toLowerCase().includes(q)
                    );
                  })
                  .map((p) => {
                    const recipe = recipes.find((r) => r.productId === p.id);
                    const costM = calculateRecipeCost(p.id, 'M');
                    const priceM = p.priceBySize.M;
                    const marginPct = priceM > 0 ? Math.round(((priceM - costM) / priceM) * 100) : 0;

                    const isEditingInfo = editingProduct?.id === p.id;
                    const isEditingThis = editingRecipe?.productId === p.id;
                    const currentSize: CupSize = isEditingThis ? editingRecipe.size : 'M';
                    const itemsToShow = isEditingThis
                      ? editingRecipe.items
                      : recipe?.recipesBySize[currentSize] || recipe?.recipesBySize.M || [];
                    const maxInfo = getProductMaxQty(p.id, currentSize, []);

                    return (
                      <div
                        key={p.id}
                        className={`bg-white dark:bg-stone-800 rounded-3xl p-5 border shadow-sm space-y-3 flex flex-col justify-between h-full min-w-0 ${
                          isEditingInfo ? 'border-[#7d6254] ring-2 ring-[#7d6254]/20' : 'border-stone-200 dark:border-stone-700'
                        }`}
                      >
                        <div className="space-y-3 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              {isEditingInfo ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <select
                                      value={editingProduct.category}
                                      onChange={(e) =>
                                        setEditingProduct({
                                          ...editingProduct,
                                          category: e.target.value as Product['category'],
                                        })
                                      }
                                      className="px-2 py-1 rounded-lg border border-stone-300 bg-stone-50 text-[11px] font-bold"
                                    >
                                      {(['Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'] as Product['category'][]).map((c) => (
                                        <option key={c} value={c}>
                                          {c}
                                        </option>
                                      ))}
                                    </select>
                                    <span className="text-[10px] font-mono text-stone-400 whitespace-nowrap">{p.code}</span>
                                  </div>
                                  <input
                                    type="text"
                                    value={editingProduct.name}
                                    onChange={(e) =>
                                      setEditingProduct({ ...editingProduct, name: e.target.value })
                                    }
                                    placeholder="Nhập tên món..."
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#7d6254] text-sm font-bold text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                                  />
                                </div>
                              ) : (
                                <>
                                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider whitespace-nowrap">
                                    {p.category} · {p.code}
                                  </span>
                                  <h4 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base line-clamp-2 leading-snug mt-0.5">
                                    {p.name}
                                  </h4>
                                </>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold whitespace-nowrap shrink-0">
                                Lãi {marginPct}%
                              </span>
                              {!p.isActive ? (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-bold whitespace-nowrap shrink-0">
                                  Tạm ngừng bán
                                </span>
                              ) : maxInfo.maxQty <= 0 ? (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 font-bold whitespace-nowrap shrink-0">
                                  Hết nguyên liệu
                                </span>
                              ) : maxInfo.maxQty <= 5 ? (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 font-bold whitespace-nowrap shrink-0">
                                  Đáp ứng: {maxInfo.maxQty}
                                </span>
                              ) : (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold whitespace-nowrap shrink-0">
                                  Đáp ứng: {maxInfo.maxQty}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Product Pricing & Quick Edit Panel */}
                          <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-700/80 text-xs space-y-2">
                            {isEditingInfo ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-3 gap-2">
                                  <label className="space-y-0.5">
                                    <span className="text-[10px] font-bold text-stone-500">Giá S (đ)</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={1000}
                                      value={editingProduct.priceS}
                                      onChange={(e) =>
                                        setEditingProduct({ ...editingProduct, priceS: Number(e.target.value) })
                                      }
                                      className="w-full px-2 py-1 rounded-lg border border-stone-300 bg-white font-mono text-right"
                                    />
                                  </label>
                                  <label className="space-y-0.5">
                                    <span className="text-[10px] font-bold text-[#7d6254]">Giá M (đ)*</span>
                                    <input
                                      type="number"
                                      min={1000}
                                      step={1000}
                                      value={editingProduct.priceM}
                                      onChange={(e) =>
                                        setEditingProduct({ ...editingProduct, priceM: Number(e.target.value) })
                                      }
                                      className="w-full px-2 py-1 rounded-lg border border-[#7d6254] bg-white font-mono font-bold text-right"
                                    />
                                  </label>
                                  <label className="space-y-0.5">
                                    <span className="text-[10px] font-bold text-stone-500">Giá L (đ)</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={1000}
                                      value={editingProduct.priceL}
                                      onChange={(e) =>
                                        setEditingProduct({ ...editingProduct, priceL: Number(e.target.value) })
                                      }
                                      className="w-full px-2 py-1 rounded-lg border border-stone-300 bg-white font-mono text-right"
                                    />
                                  </label>
                                </div>
                                <div className="flex gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingProduct(null)}
                                    className="flex-1 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-700 font-bold text-[11px]"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const trimmed = editingProduct.name.trim();
                                      if (!trimmed) {
                                        showNotice('err', 'Tên món không được để trống.');
                                        return;
                                      }
                                      const res = updateProduct(p.id, {
                                        name: trimmed,
                                        category: editingProduct.category,
                                        priceBySize: {
                                          S: editingProduct.priceS > 0 ? editingProduct.priceS : undefined,
                                          M: editingProduct.priceM,
                                          L: editingProduct.priceL > 0 ? editingProduct.priceL : undefined,
                                        },
                                      });
                                      if (!res.success) {
                                        showNotice('err', res.error || 'Không thể cập nhật thông tin sản phẩm.');
                                        return;
                                      }
                                      setEditingProduct(null);
                                      showNotice('ok', `Đã cập nhật tên & bảng giá cho "${trimmed}" trên toàn chuỗi!`);
                                    }}
                                    className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1"
                                  >
                                    <Save size={12} /> Lưu tên &amp; giá
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-stone-400">Bảng giá S / M / L:</span>
                                  <span className="font-mono font-bold text-[#7d6254]">
                                    {p.priceBySize.S ? `${(p.priceBySize.S / 1000).toFixed(0)}k` : '—'} /{' '}
                                    {priceM.toLocaleString('vi-VN')} đ /{' '}
                                    {p.priceBySize.L ? `${(p.priceBySize.L / 1000).toFixed(0)}k` : '—'}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-stone-400">Giá vốn nguyên liệu (COGS):</span>
                                  <span className="font-mono">{costM.toLocaleString('vi-VN')} đ</span>
                                </div>
                                {canEditMenu && (
                                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingProduct({
                                          id: p.id,
                                          name: p.name,
                                          category: p.category,
                                          priceS: p.priceBySize.S || 0,
                                          priceM: p.priceBySize.M,
                                          priceL: p.priceBySize.L || 0,
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:border-[#7d6254] hover:text-[#7d6254] text-stone-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition"
                                    >
                                      <Edit2 size={11} className="shrink-0" /> Sửa tên &amp; giá
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = toggleProductActive(p.id);
                                        if (res.success) {
                                          showNotice(
                                            'ok',
                                            `Đã chuyển "${p.name}" sang trạng thái ${p.isActive ? 'Tạm ngừng bán' : 'Đang kinh doanh'}.`
                                          );
                                        } else {
                                          showNotice('err', res.error || 'Không thể cập nhật trạng thái sản phẩm.');
                                        }
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap shrink-0 transition ${
                                        p.isActive
                                          ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                          : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                      }`}
                                    >
                                      {p.isActive ? 'Tạm ngừng bán' : 'Mở bán lại'}
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>

                          {/* Recipe Ingredients List & Editor */}
                          {recipe && (
                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-stone-500 text-[11px] truncate">
                                  Định mức công thức (Size {currentSize}):
                                </span>
                                {!isEditingThis ? (
                                  canEditRecipe ? (
                                    <button
                                      onClick={() =>
                                        setEditingRecipe({
                                          productId: p.id,
                                          size: 'M',
                                          items: recipe.recipesBySize.M.map((i) => ({ ...i })),
                                        })
                                      }
                                      className="px-2 py-0.5 rounded bg-[#7d6254] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 hover:bg-[#684f42]"
                                    >
                                      <Edit2 size={11} className="shrink-0" /> Sửa công thức
                                    </button>
                                  ) : null
                                ) : (
                                  <div className="flex gap-1">
                                    {(['S', 'M', 'L'] as CupSize[]).map((sz) => (
                                      <button
                                        key={sz}
                                        onClick={() =>
                                          setEditingRecipe({
                                            productId: p.id,
                                            size: sz,
                                            items: (recipe.recipesBySize[sz] || []).map((i) => ({ ...i })),
                                          })
                                        }
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                          editingRecipe.size === sz
                                            ? 'bg-[#7d6254] text-white'
                                            : 'bg-stone-200 dark:bg-stone-700'
                                        }`}
                                      >
                                        {sz}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {itemsToShow.length === 0 && !isEditingThis && (
                                <div className="py-1.5 px-2.5 rounded-lg bg-stone-50 dark:bg-stone-900/40 border border-dashed border-stone-200 dark:border-stone-700 text-[11px] text-stone-400 italic">
                                  Chưa cấu hình định mức nguyên liệu — bấm &ldquo;Sửa công thức&rdquo; để bổ sung.
                                </div>
                              )}

                              {itemsToShow.map((it, idx) => {
                                const ing = ingredients.find((x) => x.id === it.ingredientId);
                                const liveAvail = getAvailableStock(it.ingredientId);
                                const isNotEnough = liveAvail < it.quantity;
                                const isLowStock = ing ? liveAvail < ing.minStock : false;
                                return (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2 py-1 px-2 rounded bg-stone-50 dark:bg-stone-900/40"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-medium text-stone-700 dark:text-stone-300 truncate">
                                        {ing?.name || it.ingredientId}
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
                                      <div className="flex items-center gap-1 shrink-0">
                                        <input
                                          type="number"
                                          min={1}
                                          value={it.quantity}
                                          onChange={(e) => {
                                            const val = Math.max(1, Number(e.target.value) || 1);
                                            const nextItems = editingRecipe.items.map((item, i) =>
                                              i === idx ? { ...item, quantity: val } : item
                                            );
                                            setEditingRecipe({ ...editingRecipe, items: nextItems });
                                          }}
                                          className="w-16 px-1.5 py-0.5 border border-[#7d6254] rounded text-right font-mono font-bold bg-white dark:bg-stone-900"
                                        />
                                        <span className="text-[10px] text-stone-400">{ing?.unit}</span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextItems = editingRecipe.items.filter((_, i) => i !== idx);
                                            setEditingRecipe({ ...editingRecipe, items: nextItems });
                                          }}
                                          title="Xóa nguyên liệu khỏi công thức"
                                          className="p-1 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 transition"
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="font-mono font-bold text-[#7d6254] shrink-0">
                                        {it.quantity} {ing?.unit}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}

                              {isEditingThis && (() => {
                                const availableToAdd = ingredients.filter(
                                  (ing) => !editingRecipe.items.some((it) => it.ingredientId === ing.id)
                                );
                                if (availableToAdd.length === 0) return null;
                                return (
                                  <div className="pt-1">
                                    <select
                                      value=""
                                      onChange={(e) => {
                                        const ingId = e.target.value;
                                        if (!ingId) return;
                                        setEditingRecipe({
                                          ...editingRecipe,
                                          items: [...editingRecipe.items, { ingredientId: ingId, quantity: 10 }],
                                        });
                                      }}
                                      className="w-full px-2 py-1.5 rounded-lg border border-dashed border-[#7d6254]/60 bg-stone-50 dark:bg-stone-900 text-[11px] font-semibold text-[#7d6254] outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                                    >
                                      <option value="">+ Thêm nguyên liệu vào công thức...</option>
                                      {availableToAdd.map((ing) => (
                                        <option key={ing.id} value={ing.id}>
                                          {ing.name} ({ing.unit})
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>

                        {isEditingThis && (
                          <div className="flex gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                            <button
                              onClick={() => setEditingRecipe(null)}
                              className="flex-1 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-700 text-xs font-bold"
                            >
                              Hủy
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
                                    `Đã cập nhật công thức ${p.name} (Size ${editingRecipe.size}) trên toàn chuỗi!`
                                  );
                                  setEditingRecipe(null);
                                } else {
                                  showNotice('err', res.error || 'Cập nhật công thức thất bại');
                                }
                              }}
                              className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <Save size={13} /> Lưu công thức
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 7: NHẬT KÝ KIỂM TOÁN TOÀN CHUỖI KHOA HỌC */}
          {activeTab === 'audit' && canAudit && (
            <div className="space-y-4">
              {/* 4 Summary KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
                  <div className="text-[11px] font-bold uppercase text-stone-500">Tổng nhật ký toàn chuỗi</div>
                  <div className="text-2xl font-black font-mono text-stone-900 mt-1">{auditLogs.length}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">
                    Hiển thị {filteredGlobalAuditLogs.length} bản ghi khớp lọc
                  </div>
                </div>
                <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
                  <div className="text-[11px] font-bold uppercase text-stone-500">Phát sinh hôm nay</div>
                  <div className="text-2xl font-black font-mono text-emerald-600 mt-1">{todayGlobalAuditCount}</div>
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
                    {auditCategoryCounts.thuc_don_km || 0} thực đơn/KM • {auditCategoryCounts.nhan_su_bao_mat || 0} bảo mật
                  </div>
                </div>
              </div>

              {/* Filter & Search Toolbar */}
              <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-mont font-bold text-stone-900 text-base flex items-center gap-2">
                      <ClipboardList className="text-[#7d6254]" size={19} />
                      Nhật Ký Kiểm Toán Hoạt Động Toàn Chuỗi
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Phân loại theo nghiệp vụ, lọc theo chi nhánh, vai trò, ngày và xuất file kiểm toán CSV.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportAuditLogsToCsv(filteredGlobalAuditLogs, 'nhat_ky_kiem_toan_toan_chuoi');
                        showNotice('ok', `Đã xuất ${filteredGlobalAuditLogs.length} dòng nhật ký toàn chuỗi ra CSV!`);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <Download size={13} className="shrink-0" />
                      Xuất CSV ({filteredGlobalAuditLogs.length})
                    </button>
                    {(auditCategoryFilter !== 'all' ||
                      auditBranchFilter !== 'ALL' ||
                      auditRoleFilter !== 'ALL' ||
                      auditDateFilter ||
                      auditQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAuditCategoryFilter('all');
                          setAuditBranchFilter('ALL');
                          setAuditRoleFilter('ALL');
                          setAuditDateFilter('');
                          setAuditQuery('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw size={12} className="shrink-0" />
                        Xóa bộ lọc
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Filter Chips */}
                <div className="flex items-center gap-1.5 pt-2 border-t border-stone-100 overflow-x-auto max-w-full no-scrollbar">
                  <span className="text-[11px] font-bold text-stone-500 inline-flex items-center gap-1 mr-1 whitespace-nowrap shrink-0">
                    <Filter size={12} className="shrink-0" /> Phân nhóm:
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuditCategoryFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition ${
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition inline-flex items-center justify-center gap-1.5 ${
                        auditCategoryFilter === cat.key
                          ? 'bg-[#7d6254] text-white'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          auditCategoryFilter === cat.key ? 'bg-amber-300' : cat.dotClass
                        }`}
                      />
                      {cat.label} ({auditCategoryCounts[cat.key] || 0})
                    </button>
                  ))}
                </div>

                {/* Search + Branch + Role + Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Tìm hành động, người thực hiện, mã..."
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                    />
                    <Search size={14} className="absolute left-2.5 top-2.5 text-stone-400" />
                  </div>

                  <select
                    value={auditBranchFilter}
                    onChange={(e) => setAuditBranchFilter(e.target.value)}
                    className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700 outline-none"
                  >
                    <option value="ALL">Tất cả chi nhánh</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>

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

              {/* Scientific Table */}
              <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
                      <tr>
                        <th className="p-3.5 whitespace-nowrap">Thời gian / CN</th>
                        <th className="p-3.5 whitespace-nowrap">Phân nhóm</th>
                        <th className="p-3.5 whitespace-nowrap">Người thực hiện</th>
                        <th className="p-3.5 whitespace-nowrap">Hành động &amp; Đối tượng</th>
                        <th className="p-3.5 whitespace-nowrap">Chi tiết nghiệp vụ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredGlobalAuditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-stone-400 italic">
                            Không có bản ghi nhật ký nào phù hợp với bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        filteredGlobalAuditLogs.slice(0, 120).map((log) => {
                          const cat = classifyAuditLog(log);
                          return (
                            <tr key={log.id} className="hover:bg-stone-50/80 transition-colors">
                              <td className="p-3.5 font-mono tabular-nums text-stone-500 whitespace-nowrap align-top">
                                <div className="font-semibold text-stone-700">{log.timestamp}</div>
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-[#7d6254] font-bold text-[10px] whitespace-nowrap">
                                  {log.branchId}
                                </span>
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
                              <td className="p-3.5 align-top whitespace-nowrap">
                                <div className="font-bold text-[#7d6254]">{log.action}</div>
                                <div className="text-[11px] font-mono text-stone-400 mt-0.5">
                                  {log.targetType} #{log.targetId}
                                </div>
                              </td>
                              <td className="p-3.5 text-stone-700 leading-relaxed min-w-[220px] whitespace-normal break-words align-top">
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

          {/* TAB 6: CẤP PHÁT & QUẢN LÝ KHUYẾN MÃI CHO TỪNG CỬA HÀNG */}
          {activeTab === 'promos' && canPromos && (
            <div className="space-y-6">
              {/* Header & Issue Action */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-700 pb-4">
                  <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base flex items-center gap-2">
                    <Tag className="text-[#7d6254]" size={18} />
                    Cấp Phát & Quản Lý Phiếu Khuyến Mãi Theo Từng Cửa Hàng
                  </h3>
                  <button
                    type="button"
                    onClick={() => openCreatePromoModal(promoBranchFilter !== 'ALL_FILTER' ? promoBranchFilter : 'CN-CG')}
                    className="px-4 py-2.5 rounded-xl bg-[#7d6254] hover:bg-[#664f43] text-white text-xs font-bold shadow-sm transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95"
                  >
                    <Plus size={15} className="shrink-0" />
                    <span>Cấp phiếu khuyến mãi mới</span>
                  </button>
                </div>

                {/* Per-Store Allocation Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                        Áp dụng Toàn Hệ Thống
                      </div>
                      <div className="text-xl font-black font-mono tabular-nums text-amber-900 dark:text-amber-200 mt-0.5">
                        {promotions.filter((p) => (p.branchId || 'ALL') === 'ALL').length}{' '}
                        <span className="text-xs font-semibold">phiếu</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreatePromoModal('ALL')}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0"
                    >
                      + Cấp toàn chuỗi
                    </button>
                  </div>

                  {branches.map((b) => {
                    const branchPromos = promotions.filter((p) => p.branchId === b.id);
                    const activeCount = branchPromos.filter((p) => p.isActive).length;
                    return (
                      <div
                        key={b.id}
                        className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 flex items-center justify-between gap-2 min-w-0"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#7d6254] dark:text-amber-300 uppercase truncate">
                            {b.name} ({b.id})
                          </div>
                          <div className="text-xl font-black font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
                            {branchPromos.length}{' '}
                            <span className="text-xs font-semibold">phiếu riêng</span>
                          </div>
                          <div className="text-[10px] text-emerald-600 font-semibold">
                            Đang bật: {activeCount} phiếu riêng + {promotions.filter((p) => (p.branchId || 'ALL') === 'ALL' && p.isActive).length} toàn chuỗi
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCreatePromoModal(b.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#7d6254] hover:bg-[#664f43] text-white text-[11px] font-bold whitespace-nowrap shrink-0"
                        >
                          + Cấp riêng
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-1.5 text-xs overflow-x-auto max-w-full no-scrollbar">
                    <span className="font-bold text-stone-500 mr-1 whitespace-nowrap shrink-0">Lọc cửa hàng:</span>
                    {[
                      { id: 'ALL_FILTER', label: `Tất cả (${promotions.length})` },
                      { id: 'ALL', label: 'Toàn hệ thống' },
                      ...branches.map((b) => ({ id: b.id, label: b.name })),
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPromoBranchFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap shrink-0 transition ${
                          promoBranchFilter === opt.id
                            ? 'bg-[#7d6254] text-white shadow-xs'
                            : 'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-2.5 text-stone-400" />
                    <input
                      type="text"
                      value={promoSearchQuery}
                      onChange={(e) => setPromoSearchQuery(e.target.value)}
                      placeholder="Tìm mã phiếu, loại phiếu..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Promotions Table */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3.5 font-bold whitespace-nowrap">Mã & Tên phiếu</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Cửa hàng được cấp</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Loại phiếu khuyến mãi</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Mức giảm giá</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Đơn tối thiểu</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Thời gian hiệu lực</th>
                        <th className="p-3.5 font-bold text-center whitespace-nowrap">Lượt dùng</th>
                        <th className="p-3.5 font-bold text-center whitespace-nowrap">Trạng thái</th>
                        <th className="p-3.5 font-bold text-center whitespace-nowrap">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                      {promotions
                        .filter((p) => {
                          const targetB = p.branchId || 'ALL';
                          if (promoBranchFilter !== 'ALL_FILTER' && targetB !== promoBranchFilter) {
                            return false;
                          }
                          if (promoSearchQuery.trim()) {
                            const q = promoSearchQuery.trim().toLowerCase();
                            return (
                              p.code.toLowerCase().includes(q) ||
                              (p.name || '').toLowerCase().includes(q) ||
                              (p.voucherCategory || '').toLowerCase().includes(q)
                            );
                          }
                          return true;
                        })
                        .map((p) => {
                          const today = getTodayISO();
                          const isExpired = Boolean(p.endDate && today > p.endDate);
                          const isUpcoming = Boolean(p.startDate && today < p.startDate);
                          const targetBranchObj = branches.find((b) => b.id === p.branchId);
                          return (
                            <tr key={p.id} className="hover:bg-stone-50/70 dark:hover:bg-stone-700/20">
                              <td className="p-3.5 min-w-[180px] whitespace-normal break-words">
                                <div className="font-mono font-black text-sm text-[#7d6254] dark:text-amber-300 whitespace-nowrap">
                                  {p.code}
                                </div>
                                <div className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                                  {p.name || 'Chương trình khuyến mãi'}
                                </div>
                                {p.note && (
                                  <div className="text-[10px] text-stone-400 mt-0.5" title={p.note}>
                                    {p.note}
                                  </div>
                                )}
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                                    (p.branchId || 'ALL') === 'ALL'
                                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                                  }`}
                                >
                                  <Building2 size={12} className="shrink-0" />
                                  {(p.branchId || 'ALL') === 'ALL'
                                    ? 'Toàn hệ thống'
                                    : targetBranchObj?.name || p.branchId}
                                </span>
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold text-[11px] whitespace-nowrap">
                                  {p.voucherCategory || (p.type === 'pct' ? 'Phiếu giảm phần trăm (%)' : 'Phiếu giảm tiền trực tiếp (VND)')}
                                </span>
                              </td>
                              <td className="p-3.5 text-right font-mono tabular-nums font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {p.type === 'pct' ? `-${p.value}%` : `-${p.value.toLocaleString('vi-VN')} đ`}
                              </td>
                              <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                                {p.minOrderValue.toLocaleString('vi-VN')} đ
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <div className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-bold text-stone-700 dark:text-stone-200 whitespace-nowrap">
                                  <Calendar size={12} className="text-[#7d6254] shrink-0" />
                                  <span>
                                    {formatDateVN(p.startDate)} → {formatDateVN(p.endDate)}
                                  </span>
                                </div>
                              </td>
                              <td className="p-3.5 text-center font-mono tabular-nums font-bold whitespace-nowrap">
                                {p.usedCount} / {p.maxUses}
                              </td>
                              <td className="p-3.5 text-center whitespace-nowrap">
                                {!p.isActive ? (
                                  <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-600 text-[10px] font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0">
                                    Tạm ngưng
                                  </span>
                                ) : isExpired ? (
                                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0">
                                    Đã hết hạn
                                  </span>
                                ) : isUpcoming ? (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0">
                                    Sắp áp dụng
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0">
                                    Đang hiệu lực
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditPromoModal(p)}
                                    className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white text-stone-700 dark:text-stone-200 transition shrink-0"
                                    title="Chỉnh sửa mức giá, cửa hàng & thời gian hiệu lực"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = togglePromotionActive(p.id);
                                      if (res.success) {
                                        showNotice('ok', `${p.isActive ? 'Đã tạm ngưng' : 'Đã kích hoạt'} phiếu ${p.code}`);
                                      } else {
                                        showNotice('err', res.error || 'Không thể cập nhật trạng thái phiếu.');
                                      }
                                    }}
                                    className={`p-1.5 rounded-lg transition shrink-0 ${
                                      p.isActive
                                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                        : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    }`}
                                    title={p.isActive ? 'Tạm ngưng áp dụng' : 'Kích hoạt lại'}
                                  >
                                    {p.isActive ? <Lock size={13} /> : <Unlock size={13} />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = deletePromotion(p.id);
                                      if (res.success) {
                                        showNotice('ok', `Đã xóa phiếu khuyến mãi ${p.code}`);
                                      } else {
                                        showNotice('err', res.error || 'Không thể xóa phiếu khuyến mãi.');
                                      }
                                    }}
                                    className="p-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 transition shrink-0"
                                    title="Xóa phiếu khuyến mãi"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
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
        </motion.div>
      </AnimatePresence>

      {/* MODAL: CẤP PHÁT / CHỈNH SỬA PHIẾU KHUYẾN MÃI CHO CỬA HÀNG */}
      {showPromoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-stone-700">
              <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Tag className="text-[#7d6254]" size={18} />
                {editingPromoId
                  ? 'Chỉnh Sửa Phiếu Khuyến Mãi Cửa Hàng'
                  : 'Cấp Phát Phiếu Khuyến Mãi Cho Cửa Hàng'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPromoModal(false)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePromotion} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Cửa hàng / Chi nhánh được cấp (*):</label>
                  <select
                    value={promoFormBranchId}
                    onChange={(e) => setPromoFormBranchId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                  >
                    <option value="ALL">Toàn hệ thống (Tất cả cửa hàng)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Loại phiếu khuyến mãi (*):</label>
                  <select
                    value={promoFormCategory}
                    onChange={(e) => {
                      const cat = e.target.value as PromotionCategory;
                      setPromoFormCategory(cat);
                      if (cat === 'Phiếu giảm phần trăm (%)') {
                        setPromoFormType('pct');
                        if (promoFormValue > 100) setPromoFormValue(15);
                      } else if (cat === 'Phiếu giảm tiền trực tiếp (VND)') {
                        setPromoFormType('amt');
                        if (promoFormValue <= 100) setPromoFormValue(20000);
                      }
                    }}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                  >
                    {PROMO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Mã phiếu khuyến mãi (*):</label>
                  <input
                    type="text"
                    required
                    placeholder="VD: CG25K, HKVIP15, SUMMER20"
                    value={promoFormCode}
                    onChange={(e) => setPromoFormCode(e.target.value.toUpperCase())}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">Tên chương trình khuyến mãi:</label>
                  <input
                    type="text"
                    placeholder="VD: Ưu đãi khai trương Chi nhánh Cầu Giấy"
                    value={promoFormName}
                    onChange={(e) => setPromoFormName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                  />
                </div>
              </div>

              {/* Discount Type & Value */}
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 space-y-3">
                <div className="font-bold text-stone-800 dark:text-stone-200">
                  Mức giảm giá & Điều kiện áp dụng
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPromoFormType('amt');
                      if (promoFormValue <= 100) setPromoFormValue(20000);
                    }}
                    className={`py-2 px-3 rounded-xl font-bold border transition ${
                      promoFormType === 'amt'
                        ? 'bg-[#7d6254] text-white border-[#7d6254]'
                        : 'bg-white dark:bg-stone-800 border-stone-300 dark:border-stone-600 text-stone-600'
                    }`}
                  >
                    Giảm số tiền cố định (VND)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPromoFormType('pct');
                      if (promoFormValue > 100) setPromoFormValue(15);
                    }}
                    className={`py-2 px-3 rounded-xl font-bold border transition ${
                      promoFormType === 'pct'
                        ? 'bg-[#7d6254] text-white border-[#7d6254]'
                        : 'bg-white dark:bg-stone-800 border-stone-300 dark:border-stone-600 text-stone-600'
                    }`}
                  >
                    Giảm theo phần trăm (%)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold mb-1">
                      Mức giảm ({promoFormType === 'pct' ? '%' : 'VND'}) (*):
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={promoFormType === 'pct' ? 100 : undefined}
                      value={promoFormValue}
                      onChange={(e) => setPromoFormValue(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Đơn tối thiểu (VND):</label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={promoFormMinOrder}
                      onChange={(e) => setPromoFormMinOrder(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Số lượt cấp tối đa:</label>
                    <input
                      type="number"
                      min={1}
                      value={promoFormMaxUses}
                      onChange={(e) => setPromoFormMaxUses(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Validity Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1 flex items-center gap-1">
                    <Calendar size={13} className="text-[#7d6254]" />
                    <span>Ngày bắt đầu hiệu lực (*):</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={promoFormStartDate}
                    onChange={(e) => setPromoFormStartDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 flex items-center gap-1">
                    <Calendar size={13} className="text-[#7d6254]" />
                    <span>Ngày kết thúc hiệu lực (*):</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={promoFormEndDate}
                    onChange={(e) => setPromoFormEndDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Ghi chú / Điều kiện áp dụng (Tùy chọn):</label>
                <input
                  type="text"
                  placeholder="VD: Áp dụng cho khách dùng tại bàn & quét mã QR..."
                  value={promoFormNote}
                  onChange={(e) => setPromoFormNote(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <label className="flex items-center gap-2 font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={promoFormActive}
                  onChange={(e) => setPromoFormActive(e.target.checked)}
                  className="w-4 h-4 accent-[#7d6254]"
                />
                <span>Kích hoạt áp dụng ngay khi trong thời gian hiệu lực</span>
              </label>

              {modalError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setShowPromoModal(false);
                  }}
                  className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#685145] text-white font-bold rounded-xl shadow flex items-center justify-center gap-1.5"
                >
                  <Save size={15} />
                  <span>{editingPromoId ? 'Lưu cập nhật phiếu' : 'Xác nhận cấp phát phiếu'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: THÊM CHI NHÁNH MỚI */}
      {showAddBranchModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Building2 className="text-[#7d6254]" size={18} />
                Khai Trương Chi Nhánh Mới
              </h3>
              <button onClick={() => setShowAddBranchModal(false)} className="text-stone-400 hover:text-stone-700 p-1">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateBranch} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Mã chi nhánh (viết tắt):</label>
                <input
                  type="text"
                  required
                  placeholder="VD: NOPITA-TX (Thanh Xuân)"
                  value={newBranchCode}
                  onChange={(e) => setNewBranchCode(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Tên chi nhánh:</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Chi nhánh Thanh Xuân"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Địa chỉ chi nhánh:</label>
                <input
                  type="text"
                  placeholder="VD: 182 Nguyễn Trãi, Thanh Xuân, Hà Nội"
                  value={newBranchAddress}
                  onChange={(e) => setNewBranchAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Hotline:</label>
                <input
                  type="text"
                  placeholder="VD: 024.3855.9988"
                  value={newBranchPhone}
                  onChange={(e) => setNewBranchPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Cửa hàng trưởng phụ trách:</label>
                <input
                  type="text"
                  placeholder="VD: Hoàng Minh Châu"
                  value={newBranchManager}
                  onChange={(e) => setNewBranchManager(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              {modalError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setShowAddBranchModal(false);
                  }}
                  className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#685145] text-white font-bold rounded-xl shadow"
                >
                  Xác nhận tạo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: THÊM NHÂN SỰ MỚI */}
      {showAddStaffModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Users className="text-[#7d6254]" size={18} />
                Cấp Tài Khoản Nhân Sự Mới (Toàn Chuỗi)
              </h3>
              <button onClick={() => setShowAddStaffModal(false)} className="text-stone-400 hover:text-stone-700 p-1">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Họ và tên:</label>
                <input
                  type="text"
                  required
                  placeholder="VD: Trần Văn Toàn"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Vai trò phân công:</label>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as Role)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                >
                  <option value="Phục vụ">Phục vụ</option>
                  <option value="Thu ngân">Thu ngân</option>
                  <option value="Pha chế">Pha chế</option>
                  <option value="Nhân viên kho">Nhân viên kho</option>
                  <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
                  <option value="Quản trị viên">Quản trị viên</option>
                </select>
              </div>

              {newStaffRole !== 'Quản trị viên' && (
                <div>
                  <label className="block font-bold mb-1">Phân bổ chi nhánh:</label>
                  <select
                    value={newStaffBranch}
                    onChange={(e) => setNewStaffBranch(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">Số điện thoại liên hệ:</label>
                <input
                  type="text"
                  placeholder="VD: 0912345678"
                  value={newStaffPhone}
                  onChange={(e) => setNewStaffPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              {modalError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setShowAddStaffModal(false);
                  }}
                  className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl shadow"
                >
                  Cấp tài khoản & Mật khẩu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHỈNH SỬA TÀI KHOẢN NHÂN SỰ (B3: ADMIN QUẢN LÝ TOÀN BỘ) */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100">
                Chỉnh Sửa Tài Khoản Nhân Sự
              </h3>
              <button onClick={() => setEditingStaff(null)} className="text-stone-400 hover:text-stone-700 p-1">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Họ và tên:</label>
                <input
                  type="text"
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Vai trò:</label>
                <select
                  value={editingStaff.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as Role;
                    setEditingStaff({
                      ...editingStaff,
                      role: nextRole,
                      branchId:
                        nextRole === 'Quản trị viên'
                          ? 'ALL'
                          : editingStaff.branchId === 'ALL'
                          ? branches[0]?.id || 'CN-CG'
                          : editingStaff.branchId,
                    });
                  }}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                >
                  <option value="Phục vụ">Phục vụ</option>
                  <option value="Thu ngân">Thu ngân</option>
                  <option value="Pha chế">Pha chế</option>
                  <option value="Nhân viên kho">Nhân viên kho</option>
                  <option value="Cửa hàng trưởng">Cửa hàng trưởng</option>
                  <option value="Quản trị viên">Quản trị viên</option>
                </select>
              </div>

              {editingStaff.role !== 'Quản trị viên' && (
                <div>
                  <label className="block font-bold mb-1">Chi nhánh:</label>
                  <select
                    value={editingStaff.branchId === 'ALL' ? branches[0]?.id || 'CN-CG' : editingStaff.branchId}
                    onChange={(e) => setEditingStaff({ ...editingStaff, branchId: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-bold"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.id})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">Số điện thoại:</label>
                <input
                  type="text"
                  value={editingStaff.phone}
                  onChange={(e) => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900"
                />
              </div>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setEditingStaff(null);
                }}
                className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  const resolvedBranchId =
                    editingStaff.role === 'Quản trị viên'
                      ? 'ALL'
                      : editingStaff.branchId === 'ALL'
                      ? branches[0]?.id || 'CN-CG'
                      : editingStaff.branchId;
                  const res = updateStaff(editingStaff.id, {
                    name: editingStaff.name,
                    role: editingStaff.role,
                    phone: editingStaff.phone,
                    branchId: resolvedBranchId,
                  });
                  if (res.success) {
                    showNotice('ok', `Đã cập nhật tài khoản ${editingStaff.name}!`);
                    setModalError(null);
                    setEditingStaff(null);
                  } else {
                    setModalError(res.error || 'Cập nhật thất bại');
                  }
                }}
                className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl shadow"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CHỈNH SỬA PHÂN QUYỀN VAI TRÒ (RBAC) */}
      {editingRole && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <div>
                <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Layers className="text-[#7d6254]" size={18} />
                  Phân Quyền Vai Trò: <span className="text-[#7d6254]">{editingRole.name}</span>
                </h3>
                <p className="text-xs text-stone-500">{editingRole.description}</p>
              </div>
              <button onClick={() => setEditingRole(null)} className="text-stone-400 hover:text-stone-700 p-1">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-bold text-stone-600 dark:text-stone-300 block">
                Chọn các quyền thực thi cho vai trò này:
              </label>

              <div className="max-h-80 overflow-y-auto space-y-1.5 p-3 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700">
                {ALL_SYSTEM_PERMISSIONS.map((perm) => {
                  const isChecked = editingPermissions.includes(perm.code);
                  return (
                    <label
                      key={perm.code}
                      className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          if (isChecked) {
                            setEditingPermissions(editingPermissions.filter((c) => c !== perm.code));
                          } else {
                            setEditingPermissions([...editingPermissions, perm.code]);
                          }
                        }}
                        className="rounded text-[#7d6254] focus:ring-[#7d6254]"
                      />
                      <div>
                        <span className="font-mono font-bold text-stone-800 dark:text-stone-200 block">
                          {perm.code}
                        </span>
                        <span className="text-[11px] text-stone-500">{perm.label}</span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = updateRolePermissions(editingRole.id, editingPermissions);
                  if (!res.success) {
                    showNotice('err', res.error || 'Bạn không có quyền chỉnh sửa ma trận phân quyền.');
                    return;
                  }
                  showNotice('ok', `Đã cập nhật bảng quyền cho vai trò ${editingRole.name}!`);
                  setEditingRole(null);
                }}
                className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs shadow"
              >
                Lưu Thay Đổi Phân Quyền
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CHỈNH SỬA THÔNG TIN CHI NHÁNH */}
      {editingBranch && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200 dark:border-stone-700">
              <h3 className="font-mont font-bold text-base text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Building2 className="text-[#7d6254]" size={18} />
                Chỉnh Sửa Chi Nhánh ({editingBranch.id})
              </h3>
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                className="text-stone-400 hover:text-stone-700 p-1"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setModalError(null);
                if (!editingBranch.name.trim()) {
                  setModalError('Tên chi nhánh không được để trống!');
                  return;
                }
                const res = updateBranch(editingBranch.id, {
                  name: editingBranch.name.trim(),
                  address: editingBranch.address.trim(),
                  phone: editingBranch.phone.trim(),
                  managerName: editingBranch.managerName.trim(),
                });
                if (!res.success) {
                  setModalError(res.error || 'Không thể cập nhật chi nhánh.');
                  return;
                }
                showNotice('ok', `Đã cập nhật thông tin chi nhánh ${editingBranch.name.trim()}!`);
                setModalError(null);
                setEditingBranch(null);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="font-bold text-stone-600 dark:text-stone-300 block mb-1">
                  Tên chi nhánh
                </label>
                <input
                  type="text"
                  required
                  value={editingBranch.name}
                  onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-600 outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-stone-600 dark:text-stone-300 block mb-1">
                  Địa chỉ
                </label>
                <input
                  type="text"
                  value={editingBranch.address}
                  onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-600 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-stone-600 dark:text-stone-300 block mb-1">
                    Hotline
                  </label>
                  <input
                    type="text"
                    value={editingBranch.phone}
                    onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-600 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-stone-600 dark:text-stone-300 block mb-1">
                    Cửa hàng trưởng
                  </label>
                  <input
                    type="text"
                    value={editingBranch.managerName}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, managerName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-600 outline-none"
                  />
                </div>
              </div>
              {modalError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setEditingBranch(null);
                  }}
                  className="flex-1 py-2.5 bg-stone-100 dark:bg-stone-700 font-bold rounded-xl text-xs"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs shadow flex items-center justify-center gap-1.5"
                >
                  <Save size={14} />
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Thêm Món Mới (Quản trị viên - Tab 5: Thực đơn & Công thức Chuỗi) */}
      {showAddProductModal && canEditMenu && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 border border-stone-200 dark:border-stone-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <div>
                <h3 className="font-mont font-bold text-stone-900 dark:text-stone-100 text-base">
                  Thêm Món Mới Vào Thực Đơn Chuỗi
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Món mới sẽ đồng bộ tức thì lên POS, Phục vụ, QR tại bàn và tự khởi tạo khung công thức để cấu hình định mức.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddProductModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700 transition"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAddProdError(null);
                const fallbackImg =
                  products.find((p) => p.category === newProdCategory)?.imageUrl ||
                  products[0]?.imageUrl ||
                  '';
                const res = addProduct({
                  code: newProdCode.trim().toUpperCase(),
                  name: newProdName.trim(),
                  category: newProdCategory,
                  priceBySize: newProdHasOptions
                    ? {
                        ...(newProdPriceS > 0 ? { S: newProdPriceS } : {}),
                        M: newProdPriceM,
                        ...(newProdPriceL > 0 ? { L: newProdPriceL } : {}),
                      }
                    : { M: newProdPriceM },
                  hasOptions: newProdHasOptions,
                  imageUrl: newProdImageUrl.trim() || fallbackImg,
                  description: newProdDesc.trim() || undefined,
                  isActive: true,
                });
                if (!res.success) {
                  setAddProdError(res.error || 'Không thể thêm món mới.');
                  return;
                }
                setShowAddProductModal(false);
                setAdminMenuCategory('Tất cả');
                setAdminMenuSearch('');
                showNotice('ok', `Đã thêm món "${newProdName.trim()}" (${newProdCode.trim().toUpperCase()}) vào thực đơn toàn chuỗi!`);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Mã món (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={newProdCode}
                    onChange={(e) => {
                      setNewProdCode(e.target.value.toUpperCase());
                      setAddProdError(null);
                    }}
                    placeholder="VD: SP025"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Tên món (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={newProdName}
                    onChange={(e) => {
                      setNewProdName(e.target.value);
                      setAddProdError(null);
                    }}
                    placeholder="VD: Matcha Latte Kem Muối"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Danh mục (*)
                  </label>
                  <select
                    value={newProdCategory}
                    onChange={(e) => {
                      const cat = e.target.value;
                      setNewProdCategory(cat);
                      setNewProdHasOptions(cat !== 'Bánh');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40 font-semibold"
                  >
                    {['Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'].map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newProdHasOptions}
                    onChange={(e) => setNewProdHasOptions(e.target.checked)}
                    className="accent-[#7d6254] w-4 h-4"
                  />
                  <span className="font-semibold text-stone-700 dark:text-stone-200">
                    Có tùy chọn đồ uống (Size / Đường / Đá)
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-stone-600 dark:text-stone-300 mb-1">
                    Giá Size S (đ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={!newProdHasOptions}
                    value={newProdHasOptions ? newProdPriceS : 0}
                    onChange={(e) => setNewProdPriceS(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono tabular-nums text-right disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#7d6254] dark:text-amber-300 mb-1">
                    {newProdHasOptions ? 'Giá Size M (*)' : 'Giá bán (*)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={1000}
                    value={newProdPriceM}
                    onChange={(e) => {
                      setNewProdPriceM(Math.max(0, Number(e.target.value)));
                      setAddProdError(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border-2 border-[#7d6254] bg-white dark:bg-stone-900 font-mono tabular-nums font-bold text-right"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-600 dark:text-stone-300 mb-1">
                    Giá Size L (đ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    disabled={!newProdHasOptions}
                    value={newProdHasOptions ? newProdPriceL : 0}
                    onChange={(e) => setNewProdPriceL(Math.max(0, Number(e.target.value)))}
                    className="w-full px-2.5 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 font-mono tabular-nums text-right disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Mô tả ngắn
                </label>
                <input
                  type="text"
                  value={newProdDesc}
                  onChange={(e) => setNewProdDesc(e.target.value)}
                  placeholder="VD: Trà xanh Nhật Bản đánh mịn kết hợp kem muối béo nhẹ..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                  Đường dẫn ảnh minh họa (để trống để tự dùng ảnh mẫu theo danh mục)
                </label>
                <div className="flex items-center gap-3">
                  <img
                    src={
                      newProdImageUrl.trim() ||
                      products.find((p) => p.category === newProdCategory)?.imageUrl ||
                      products[0]?.imageUrl ||
                      ''
                    }
                    alt="Xem trước ảnh món"
                    className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 shrink-0"
                  />
                  <input
                    type="text"
                    value={newProdImageUrl}
                    onChange={(e) => setNewProdImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-stone-50 dark:bg-stone-900 outline-none focus:ring-2 focus:ring-[#7d6254]/40"
                  />
                </div>
              </div>

              {addProdError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{addProdError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 font-bold transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#664e42] text-white font-bold shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <Plus size={14} /> Thêm vào thực đơn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
