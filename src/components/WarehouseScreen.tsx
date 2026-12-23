import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { isLotExpired, useAppStore } from '../store';
import { SoKhoEntry, StockVoucher, Supplier } from '../types';
import {
  Boxes,
  Calendar,
  PlusCircle,
  FileText,
  ClipboardCheck,
  AlertTriangle,
  ArrowDownToLine,
  Trash2,
  CheckCircle2,
  Search,
  Check,
  Building2,
  Edit3,
  Download,
  Printer,
  Clock,
  X,
  Phone,
  Mail,
  MapPin,
  Snowflake,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  Filter,
  RotateCcw,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
  BookOpen,
  SlidersHorizontal,
  Lock,
} from 'lucide-react';
import { formatISODateVN, getVoucherBranchId, getVoucherCost } from '../utils/revenueAnalytics';
import { NopitaLogo } from './NopitaLogo';

function getTodayISO(): string {
  return new Date().toLocaleDateString('en-CA');
}

function formatKgEquiv(grams: number): string {
  const kg = grams / 1000;
  return `${kg.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`;
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface WarehouseScreenProps {
  embedded?: boolean;
}

export const WarehouseScreen: React.FC<WarehouseScreenProps> = ({ embedded = false }) => {
  const {
    currentUser,
    activeBranchId,
    branches,
    ingredients,
    lots,
    giuRecords,
    orders,
    products,
    recipes,
    stockVouchers,
    stockLedger,
    approvals,
    suppliers,
    roles,
    systemConfig,
    hasPermission,
    getActualStock,
    getReservedStock,
    getAvailableStock,
    getExpiredPendingStock,
    getProductMaxQty,
    receiveStockLot,
    receiveDailyIceShift,
    requestStockImportApproval,
    createScrapVoucher,
    createExpiredDisposalVoucher,
    submitInventoryAudit,
    scanExpiringLotAlerts,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    pendingNav,
    clearPendingNav,
  } = useAppStore();
  void roles;

  const canViewWarehouse = hasPermission('warehouse.view');
  const canImportWarehouse =
    hasPermission('warehouse.import') || hasPermission('manager.all') || hasPermission('admin.all');
  const canScrapWarehouse =
    hasPermission('warehouse.scrap') || hasPermission('manager.all') || hasPermission('admin.all');
  const canAuditWarehouse =
    hasPermission('warehouse.audit') || hasPermission('manager.all') || hasPermission('admin.all');
  const canViewSuppliers =
    hasPermission('suppliers.view') || hasPermission('manager.all') || hasPermission('admin.all');

  const isManagerOrAdmin =
    currentUser?.role === 'Cửa hàng trưởng' || currentUser?.role === 'Quản trị viên';
  const myBranchId =
    currentUser?.branchId && currentUser.branchId !== 'ALL'
      ? currentUser.branchId
      : activeBranchId || 'CN-CG';
  const visibleVouchers = stockVouchers.filter(
    (v) => currentUser?.role === 'Quản trị viên' || getVoucherBranchId(v) === myBranchId
  );

  const [activeTab, setActiveTab] = useState<
    'stock' | 'ledger' | 'lots' | 'receive' | 'suppliers' | 'vouchers' | 'audit'
  >('stock');
  const [highlightedVoucherId, setHighlightedVoucherId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [lotFilter, setLotFilter] = useState<'all' | 'expired' | 'expiring' | 'slow'>('all');
  const [importDateFilter, setImportDateFilter] = useState<string>('');
  const [expandedIngredientId, setExpandedIngredientId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modal Nhập đá theo ca / ngày
  const [showDailyIceModal, setShowDailyIceModal] = useState(false);
  const [iceKg, setIceKg] = useState<number>(30);
  const [iceShiftLabel, setIceShiftLabel] = useState<'Ca Sáng' | 'Ca Chiều' | 'Bổ sung giữa ca'>('Ca Sáng');
  const [iceSupplierName, setIceSupplierName] = useState<string>('Đá sạch Thiên Hà');
  const [icePricePerKg, setIcePricePerKg] = useState<number>(3000);

  const allowedTabs = useMemo(() => {
    const tabs: Array<'stock' | 'ledger' | 'lots' | 'receive' | 'suppliers' | 'vouchers' | 'audit'> = [];
    if (canViewWarehouse) tabs.push('stock', 'ledger', 'lots');
    if (canImportWarehouse) tabs.push('receive');
    if (canViewSuppliers) tabs.push('suppliers');
    if (canViewWarehouse) tabs.push('vouchers');
    if (canAuditWarehouse) tabs.push('audit');
    return tabs;
  }, [canViewWarehouse, canImportWarehouse, canViewSuppliers, canAuditWarehouse]);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  // Tự động quét & đồng bộ cảnh báo sap_het_han khi vào màn kho hoặc khi lô thay đổi
  useEffect(() => {
    scanExpiringLotAlerts();
  }, [lots, systemConfig?.expiryWarningDays, scanExpiringLotAlerts]);

  useEffect(() => {
    if (embedded || !pendingNav) return;
    if (allowedTabs.includes(pendingNav.tab as any)) {
      setActiveTab(pendingNav.tab as (typeof allowedTabs)[number]);
    }
    if (pendingNav.highlightId) {
      const targetId = pendingNav.highlightId;
      setHighlightedVoucherId(targetId);
      setTimeout(() => {
        document.getElementById(`warehouse-voucher-${targetId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      setTimeout(() => setHighlightedVoucherId(null), 5000);
    }
    clearPendingNav();
  }, [embedded, pendingNav, clearPendingNav, allowedTabs]);

  // Tính toán trạng thái hạn sử dụng & tồn lâu cho tất cả lô hàng (UC-12 E-2)
  // Vật tư tiêu hao theo ca/ngày (như Đá viên) KHÔNG bao giờ bị gắn cảnh báo Hết hạn / Sắp hết hạn / Tồn lâu
  const expiryWarnDays = systemConfig?.expiryWarningDays ?? 7;
  const slowMovingDays = systemConfig?.slowMovingDays ?? 30;
  const slowMovingMinRatio = systemConfig?.slowMovingMinRatio ?? 0.5;

  const analyzedLots = useMemo(() => {
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    return [...lots]
      .sort((a, b) => {
        const ingA = ingredients.find((i) => i.id === a.ingredientId);
        const ingB = ingredients.find((i) => i.id === b.ingredientId);
        const expA = ingA?.isDailyConsumable ? '9999-12-31' : a.expiryDate || '9999';
        const expB = ingB?.isDailyConsumable ? '9999-12-31' : b.expiryDate || '9999';
        if (expA !== expB) return expA.localeCompare(expB);
        return (b.receivedDate || '').localeCompare(a.receivedDate || '');
      })
      .map((lot) => {
        const ing = ingredients.find((i) => i.id === lot.ingredientId);
        const isDailyConsumable = Boolean(ing?.isDailyConsumable);

        let daysLeft: number | null = null;
        if (!isDailyConsumable && lot.expiryDate) {
          const expMs = new Date(`${lot.expiryDate}T23:59:59`).getTime();
          if (!Number.isNaN(expMs)) {
            daysLeft = Math.floor((expMs - nowMs) / dayMs);
          }
        }
        const isExpired = isLotExpired(lot, ingredients);
        const isExpiringSoon =
          !isExpired &&
          !isDailyConsumable &&
          daysLeft !== null &&
          daysLeft >= 0 &&
          daysLeft <= expiryWarnDays &&
          lot.remaining > 0;

        let daysInStock = 0;
        if (lot.receivedDate) {
          const recMs = new Date(`${lot.receivedDate}T00:00:00`).getTime();
          if (!Number.isNaN(recMs)) {
            daysInStock = Math.max(0, Math.floor((nowMs - recMs) / dayMs));
          }
        }
        const remainingRatio = lot.quantity > 0 ? lot.remaining / lot.quantity : 0;
        const isSlowMoving =
          !isDailyConsumable &&
          lot.remaining > 0 &&
          daysInStock > slowMovingDays &&
          remainingRatio > slowMovingMinRatio;

        return {
          lot,
          isDailyConsumable,
          daysLeft,
          isExpired,
          isExpiringSoon,
          daysInStock,
          remainingRatio,
          isSlowMoving,
        };
      });
  }, [lots, ingredients, expiryWarnDays, slowMovingDays, slowMovingMinRatio]);

  const expiredPendingLots = useMemo(
    () => analyzedLots.filter((x) => x.isExpired && x.lot.remaining > 0),
    [analyzedLots]
  );
  const expiredPendingTotalValue = useMemo(
    () =>
      Math.round(
        expiredPendingLots.reduce((sum, x) => sum + x.lot.remaining * x.lot.unitPrice, 0)
      ),
    [expiredPendingLots]
  );
  const expiredLotsCount = analyzedLots.filter((x) => x.isExpired).length;
  const expiringLotsCount = analyzedLots.filter((x) => x.isExpiringSoon).length;
  const slowMovingLotsCount = analyzedLots.filter((x) => x.isSlowMoving).length;

  const filteredAnalyzedLots = analyzedLots.filter((item) => {
    if (importDateFilter && item.lot.receivedDate !== importDateFilter) return false;
    if (lotFilter === 'expired') return item.isExpired;
    if (lotFilter === 'expiring') return item.isExpiringSoon;
    if (lotFilter === 'slow') return item.isSlowMoving;
    return true;
  });

  // Form state for receiving stock
  const [receiveIngId, setReceiveIngId] = useState(ingredients[0]?.id || '');
  const [receiveQty, setReceiveQty] = useState<number>(1000);
  const [receivePrice, setReceivePrice] = useState<number>(ingredients[0]?.costPrice ?? 120);
  const [receiveExpiry, setReceiveExpiry] = useState<string>('2027-06-30');
  const [receiveShiftLabel, setReceiveShiftLabel] = useState<string>('Ca Sáng');
  const [receiveSupplierId, setReceiveSupplierId] = useState<string>(suppliers[0]?.id || '');

  // Đảm bảo receiveSupplierId luôn khớp danh sách suppliers hiện tại
  useEffect(() => {
    if (suppliers.length > 0 && !suppliers.some((s) => s.id === receiveSupplierId)) {
      setReceiveSupplierId(suppliers[0].id);
    }
  }, [suppliers, receiveSupplierId]);

  const selectedReceiveSupplier = suppliers.find((s) => s.id === receiveSupplierId);
  const receiveSupplierName = selectedReceiveSupplier?.name || '';

  const handleSelectReceiveIngredient = (nextIngId: string) => {
    setReceiveIngId(nextIngId);
    const ing = ingredients.find((i) => i.id === nextIngId);
    if (!ing) return;
    setReceivePrice(ing.costPrice);
    setReceiveQty(ing.unit === 'cái' ? 20 : ing.unit === 'kg' ? 5 : 1000);

    // Ưu tiên chọn Nhà cung cấp có cung cấp nguyên liệu này
    const matchingSupplier = suppliers.find((s) => s.suppliedIngredientIds?.includes(nextIngId));
    if (matchingSupplier) {
      setReceiveSupplierId(matchingSupplier.id);
      return;
    }
    const latestLot = lots.find((l) => l.ingredientId === nextIngId && l.supplierName);
    if (latestLot?.supplierName) {
      const byName = suppliers.find((s) => s.name === latestLot.supplierName);
      if (byName) setReceiveSupplierId(byName.id);
    }
  };

  // Supplier CRUD modal state (UC-12 S-2)
  const [supplierSearch, setSupplierSearch] = useState('');
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [selectAfterCreateSupplier, setSelectAfterCreateSupplier] = useState(false);
  const [confirmDeleteSupplierId, setConfirmDeleteSupplierId] = useState<string | null>(null);
  const [supplierForm, setSupplierForm] = useState<{
    name: string;
    phone: string;
    email: string;
    address: string;
    contactPerson: string;
    suppliedIngredientIds: string[];
  }>({
    name: '',
    phone: '',
    email: '',
    address: '',
    contactPerson: '',
    suppliedIngredientIds: [],
  });

  const openAddSupplierModal = (preselectForReceive = false) => {
    setEditingSupplierId(null);
    setSelectAfterCreateSupplier(preselectForReceive);
    setSupplierForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      contactPerson: '',
      suppliedIngredientIds: preselectForReceive && receiveIngId ? [receiveIngId] : [],
    });
    setShowSupplierModal(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplierId(sup.id);
    setSelectAfterCreateSupplier(false);
    setSupplierForm({
      name: sup.name,
      phone: sup.phone,
      email: sup.email || '',
      address: sup.address || '',
      contactPerson: sup.contactPerson || '',
      suppliedIngredientIds: sup.suppliedIngredientIds || [],
    });
    setShowSupplierModal(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSupplierId) {
      const res = updateSupplier(editingSupplierId, supplierForm);
      if (!res.success) {
        showMsg('err', res.error || 'Không thể cập nhật nhà cung cấp.');
        return;
      }
      showMsg('ok', `Đã cập nhật thông tin nhà cung cấp "${supplierForm.name}".`);
      setShowSupplierModal(false);
    } else {
      const res = addSupplier(supplierForm);
      if (!res.success || !res.supplier) {
        showMsg('err', res.error || 'Không thể thêm nhà cung cấp.');
        return;
      }
      if (selectAfterCreateSupplier) {
        setReceiveSupplierId(res.supplier.id);
      }
      showMsg('ok', `Đã thêm nhà cung cấp mới "${res.supplier.name}"!`);
      setShowSupplierModal(false);
    }
  };

  const handleConfirmDeleteSupplier = (id: string) => {
    const target = suppliers.find((s) => s.id === id);
    const res = deleteSupplier(id);
    setConfirmDeleteSupplierId(null);
    if (!res.success) {
      showMsg('err', res.error || 'Không thể xóa nhà cung cấp.');
      return;
    }
    showMsg('ok', `Đã xóa nhà cung cấp "${target?.name || id}".`);
  };

  // Scrap modal state (lô còn hạn bị hỏng / hao hụt)
  const [scrapLotId, setScrapLotId] = useState<string | null>(null);
  const [scrapQty, setScrapQty] = useState<number>(100);
  const [scrapReason, setScrapReason] = useState<string>('Cận date / Hỏng bảo quản');
  const [scrapError, setScrapError] = useState<string | null>(null);

  // Modal xác nhận xuất hủy lô hết hạn (1 lô hoặc gom tất cả lô hết hạn)
  const [disposalTargetLotIds, setDisposalTargetLotIds] = useState<string[] | null>(null);
  const [disposalNote, setDisposalNote] = useState<string>('');
  const [disposalError, setDisposalError] = useState<string | null>(null);

  // Modal xem trước & In biên bản xuất hủy hàng hết hạn
  const [printDisposalVoucher, setPrintDisposalVoucher] = useState<StockVoucher | null>(null);

  // Audit state — always stays synchronized with live lot totals unless explicitly edited by user
  const [editedAuditIds, setEditedAuditIds] = useState<Record<string, boolean>>({});
  const [auditReason, setAuditReason] = useState<string>('');
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    ingredients.forEach((ing) => {
      init[ing.id] = getActualStock(ing.id);
    });
    return init;
  });

  useEffect(() => {
    setAuditCounts((prev) => {
      const next: Record<string, number> = { ...prev };
      ingredients.forEach((ing) => {
        if (!editedAuditIds[ing.id]) {
          next[ing.id] = getActualStock(ing.id);
        }
      });
      return next;
    });
  }, [ingredients, lots, editedAuditIds, getActualStock]);

  const auditDiffSummary = useMemo(() => {
    return ingredients
      .map((ing) => {
        const systemQty = getActualStock(ing.id);
        const countedQty = auditCounts[ing.id] ?? systemQty;
        return { ing, systemQty, countedQty, diff: countedQty - systemQty };
      })
      .filter((x) => x.diff !== 0);
  }, [ingredients, auditCounts, getActualStock]);

  const handleResetAuditToSystem = () => {
    const fresh: Record<string, number> = {};
    ingredients.forEach((ing) => {
      fresh[ing.id] = getActualStock(ing.id);
    });
    setEditedAuditIds({});
    setAuditCounts(fresh);
    setAuditReason('');
  };

  // Report export / print modal state (UC-12)
  const [showReportModal, setShowReportModal] = useState(false);

  const reportData = useMemo(() => {
    const stockRows = ingredients.map((ing) => {
      const actual = getActualStock(ing.id);
      const reserved = getReservedStock(ing.id);
      const avail = getAvailableStock(ing.id);
      const status = avail <= 0 ? 'Hết hàng' : avail < ing.minStock ? 'Dưới tối thiểu' : 'Đủ dùng';
      return {
        id: ing.id,
        name: ing.name,
        unit: ing.unit,
        actual,
        reserved,
        avail,
        minStock: ing.minStock,
        status,
      };
    });

    const riskyLots = analyzedLots.filter(
      (x) => x.isExpired || x.isExpiringSoon || x.isSlowMoving
    );

    const auditHistory = stockLedger.filter((e) => e.type === 'Kiểm kê điều chỉnh');
    const pendingAuditVouchers = visibleVouchers.filter(
      (v) => v.type === 'Kiểm kê điều chỉnh' && v.status === 'Chờ duyệt'
    );

    const scrapVouchers = visibleVouchers.filter((v) => v.type === 'Hủy nguyên liệu');
    const canceledLossRecords = giuRecords.filter((g) => g.status === 'Hao hụt');
    const canceledOrders = orders.filter((o) => o.status === 'Đã hủy');

    return {
      stockRows,
      riskyLots,
      auditHistory,
      pendingAuditVouchers,
      scrapVouchers,
      canceledLossRecords,
      canceledOrders,
    };
  }, [ingredients, analyzedLots, stockLedger, visibleVouchers, giuRecords, orders, getActualStock, getReservedStock, getAvailableStock]);

  const handleExportExcel = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    const nowDisplay = new Date().toLocaleString('vi-VN');

    const stockHtml = reportData.stockRows
      .map(
        (r) => `
        <tr>
          <td>${escapeHtml(r.id)}</td>
          <td>${escapeHtml(r.name)}</td>
          <td>${escapeHtml(r.unit)}</td>
          <td style="text-align:right">${r.actual}</td>
          <td style="text-align:right">${r.reserved}</td>
          <td style="text-align:right"><b>${r.avail}</b></td>
          <td style="text-align:right">${r.minStock}</td>
          <td>${escapeHtml(r.status)}</td>
        </tr>`
      )
      .join('');

    const lotsHtml =
      reportData.riskyLots.length === 0
        ? `<tr><td colspan="7">Không có lô hàng hết hạn, sắp hết hạn hoặc tồn lâu.</td></tr>`
        : reportData.riskyLots
            .map((item) => {
              const ing = ingredients.find((i) => i.id === item.lot.ingredientId);
              const flags: string[] = [];
              if (item.isExpired) flags.push('Đã hết hạn');
              if (item.isExpiringSoon)
                flags.push(
                  item.daysLeft === 0 ? 'Hết hạn hôm nay' : `Sắp hết hạn (còn ${item.daysLeft} ngày)`
                );
              if (item.isSlowMoving)
                flags.push(
                  `Tồn lâu (${item.daysInStock} ngày, còn ${Math.round(item.remainingRatio * 100)}%)`
                );
              return `
        <tr>
          <td>${escapeHtml(item.lot.id)}</td>
          <td>${escapeHtml(ing?.name || item.lot.ingredientId)}</td>
          <td style="text-align:right">${item.lot.remaining} / ${item.lot.quantity} ${escapeHtml(ing?.unit)}</td>
          <td>${escapeHtml(item.lot.receivedDate)}</td>
          <td>${escapeHtml(item.lot.expiryDate || 'Không có HSD')}</td>
          <td>${escapeHtml(item.lot.supplierName || 'N/A')}</td>
          <td>${escapeHtml(flags.join(' | '))}</td>
        </tr>`;
            })
            .join('');

    const auditHtml =
      reportData.auditHistory.length === 0
        ? `<tr><td colspan="7">Chưa có biến động kiểm kê điều chỉnh đã duyệt.</td></tr>`
        : reportData.auditHistory
            .map(
              (e) => `
        <tr>
          <td>${escapeHtml(e.timestamp)}</td>
          <td>${escapeHtml(e.voucherId || '-')}</td>
          <td>${escapeHtml(e.ingredientName)}</td>
          <td style="text-align:right">${e.actualBefore}</td>
          <td style="text-align:right">${e.actualAfter}</td>
          <td style="text-align:right">${e.deltaActual > 0 ? `+${e.deltaActual}` : e.deltaActual} ${escapeHtml(e.unit)}</td>
          <td>${escapeHtml(e.performer)} — ${escapeHtml(e.note || '')}</td>
        </tr>`
            )
            .join('');

    const scrapHtml =
      reportData.scrapVouchers.length === 0 && reportData.canceledLossRecords.length === 0
        ? `<tr><td colspan="6">Chưa ghi nhận xuất hủy hoặc hao hụt hủy đơn.</td></tr>`
        : [
            ...reportData.scrapVouchers.map((v) => {
              const detail = v.lines
                .map((l) => {
                  const ing = ingredients.find((i) => i.id === l.ingredientId);
                  return `${ing?.name || l.ingredientId}: -${l.quantity} ${ing?.unit || ''}`;
                })
                .join('; ');
              return `
        <tr>
          <td>Xuất hủy kho</td>
          <td>${escapeHtml(v.id)}</td>
          <td>${escapeHtml(`${v.date} ${v.timestamp}`)}</td>
          <td>${escapeHtml(v.performer)}</td>
          <td>${escapeHtml(detail)}</td>
          <td>${escapeHtml(v.reason || '')}</td>
        </tr>`;
            }),
            ...reportData.canceledLossRecords.map((g) => {
              const ing = ingredients.find((i) => i.id === g.ingredientId);
              return `
        <tr>
          <td>Hao hụt hủy đơn</td>
          <td>${escapeHtml(g.orderId)}</td>
          <td>${escapeHtml(g.settledAt || g.createdAt)}</td>
          <td>Hệ thống KDS</td>
          <td>${escapeHtml(`${ing?.name || g.ingredientId}: -${g.quantity} ${ing?.unit || ''}`)}</td>
          <td>Hủy đơn khi đang pha chế</td>
        </tr>`;
            }),
          ].join('');

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, sans-serif; font-size: 12px; }
            h2 { color: #5c4539; margin-bottom: 4px; }
            h3 { color: #7d6254; margin-top: 18px; margin-bottom: 6px; }
            table { border-collapse: collapse; width: 100%; margin-bottom: 12px; }
            th, td { border: 1px solid #bbb; padding: 6px 8px; }
            th { background: #f3ece4; font-weight: bold; }
          </style>
        </head>
        <body>
          <h2>NOPITA COFFEE — BÁO CÁO TỔNG HỢP KHO HÀNG (${escapeHtml(myBranchId)})</h2>
          <p>Thời điểm xuất: ${escapeHtml(nowDisplay)} | Người lập: ${escapeHtml(currentUser?.name || 'Nhân viên kho')}</p>

          <h3>1. Tồn kho nguyên liệu 3 cột (Tồn thực tế - Đang giữ = Khả dụng)</h3>
          <table>
            <thead>
              <tr>
                <th>Mã NL</th><th>Tên nguyên liệu</th><th>ĐVT</th><th>Tồn thực tế</th><th>Đang giữ</th><th>Khả dụng</th><th>Mức tối thiểu</th><th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>${stockHtml}</tbody>
          </table>

          <h3>2. Danh sách lô hàng sắp hết hạn (&le; ${expiryWarnDays} ngày), đã hết hạn &amp; tồn lâu (&gt; ${slowMovingDays} ngày, &gt; ${Math.round(slowMovingMinRatio * 100)}%)</h3>
          <table>
            <thead>
              <tr>
                <th>Mã Lô</th><th>Nguyên liệu</th><th>Còn lại / Nhập</th><th>Ngày nhập</th><th>Hạn sử dụng</th><th>Nhà cung cấp</th><th>Cảnh báo</th>
              </tr>
            </thead>
            <tbody>${lotsHtml}</tbody>
          </table>

          <h3>3. Chênh lệch kiểm kê điều chỉnh</h3>
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th><th>Mã phiếu</th><th>Nguyên liệu</th><th>Trước kiểm kê</th><th>Sau kiểm kê</th><th>Chênh lệch</th><th>Người thực hiện &amp; Ghi chú</th>
              </tr>
            </thead>
            <tbody>${auditHtml}</tbody>
          </table>

          <h3>4. Hao hụt xuất hủy &amp; Hủy đơn đang pha</h3>
          <table>
            <thead>
              <tr>
                <th>Loại hao hụt</th><th>Mã chứng từ / Đơn</th><th>Thời gian</th><th>Người thực hiện</th><th>Chi tiết nguyên liệu</th><th>Lý do</th>
              </tr>
            </thead>
            <tbody>${scrapHtml}</tbody>
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_cao_kho_NOPITA_${myBranchId}_${todayStr}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showMsg('ok', `Đã xuất file Excel báo cáo kho (Bao_cao_kho_NOPITA_${myBranchId}_${todayStr}.xls)!`);
  };

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 5500);
  };

  const handleReceiveStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveIngId || receiveQty <= 0) {
      showMsg('err', 'Vui lòng điền đầy đủ thông tin số lượng hợp lệ.');
      return;
    }
    if (!receiveSupplierName) {
      showMsg('err', 'Vui lòng chọn Nhà cung cấp từ danh sách (hoặc bấm Thêm nhanh NCC).');
      return;
    }
    const targetIng = ingredients.find((i) => i.id === receiveIngId);
    const effectiveExpiry = targetIng?.isDailyConsumable ? null : receiveExpiry || null;
    const tongChiPhi = Math.max(0, receiveQty * receivePrice);

    // Nếu là Nhân viên kho (không phải CHT/Admin): BẮT BUỘC tạo phiếu Chờ duyệt và gửi thông báo cho CHT, KHÔNG cộng tồn kho ngay
    if (!isManagerOrAdmin) {
      const res = requestStockImportApproval(
        receiveIngId,
        receiveQty,
        receivePrice,
        effectiveExpiry,
        receiveSupplierName,
        receiveShiftLabel
      );
      if (res.success) {
        showMsg(
          'ok',
          `Đã lập phiếu ${res.voucherId} (${receiveShiftLabel}) ở trạng thái "Chờ duyệt" (NCC: ${receiveSupplierName}, tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ) và gửi thông báo tới Cửa hàng trưởng! Tồn kho CHƯA cộng cho đến khi Cửa hàng trưởng phê duyệt.`
        );
        setActiveTab('vouchers');
      } else {
        showMsg('err', res.error || 'Không thể lập phiếu nhập kho.');
      }
      return;
    }

    const res = receiveStockLot(
      receiveIngId,
      receiveQty,
      receivePrice,
      effectiveExpiry,
      receiveSupplierName,
      receiveShiftLabel
    );
    if (!res.success) {
      showMsg('err', res.error || 'Không thể nhập kho.');
      return;
    }
    showMsg(
      'ok',
      `Nhập kho trực tiếp thành công lô mới (${receiveShiftLabel}) cho "${targetIng?.name}" (NCC: ${receiveSupplierName})! Tổng chi phí: ${tongChiPhi.toLocaleString('vi-VN')} đ.`
    );
    setActiveTab('lots');
  };

  const handleRequestImportApproval = () => {
    if (!receiveIngId || receiveQty <= 0) {
      showMsg('err', 'Vui lòng điền đầy đủ thông tin số lượng hợp lệ.');
      return;
    }
    if (!receiveSupplierName) {
      showMsg('err', 'Vui lòng chọn Nhà cung cấp.');
      return;
    }
    const targetIng = ingredients.find((i) => i.id === receiveIngId);
    const effectiveExpiry = targetIng?.isDailyConsumable ? null : receiveExpiry || null;
    const tongChiPhi = Math.max(0, receiveQty * receivePrice);
    const res = requestStockImportApproval(
      receiveIngId,
      receiveQty,
      receivePrice,
      effectiveExpiry,
      receiveSupplierName,
      receiveShiftLabel
    );
    if (res.success) {
      showMsg(
        'ok',
        `Đã lập phiếu ${res.voucherId} (${receiveShiftLabel} — Chờ duyệt, tổng chi phí = ${tongChiPhi.toLocaleString('vi-VN')} đ) và gửi thông báo phê duyệt tới Cửa hàng trưởng!`
      );
      setActiveTab('vouchers');
    } else {
      showMsg('err', res.error || 'Không thể gửi đề xuất nhập kho.');
    }
  };

  const handleDailyIceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(iceKg) || iceKg <= 0) {
      showMsg('err', 'Vui lòng nhập số kg đá hợp lệ (> 0).');
      return;
    }
    const res = receiveDailyIceShift(
      iceKg,
      iceShiftLabel,
      iceSupplierName.trim() || 'Đá sạch Thiên Hà',
      Math.max(0, icePricePerKg)
    );
    if (!res.success) {
      showMsg('err', res.error || 'Không thể nhập đá viên theo ca.');
      return;
    }
    setShowDailyIceModal(false);
    showMsg(
      'ok',
      `Đã nhập nhanh ${iceKg.toLocaleString('vi-VN')} kg (${(iceKg * 1000).toLocaleString('vi-VN')} g) Đá viên — ${iceShiftLabel} (Mã lô ${res.lotId}, tiêu hao theo ca/ngày).`
    );
    setExpandedIngredientId('ing-ice');
  };

  const handleScrapSubmit = () => {
    if (!scrapLotId) return;
    setScrapError(null);
    if (!Number.isFinite(scrapQty) || scrapQty <= 0) {
      setScrapError('Số lượng xuất hủy phải lớn hơn 0.');
      return;
    }
    const res = createScrapVoucher(scrapLotId, scrapQty, scrapReason);
    if (res.success) {
      showMsg('ok', `Đã xuất hủy ${scrapQty} từ lô ${scrapLotId} thành công.`);
      setScrapLotId(null);
      setScrapError(null);
    } else {
      setScrapError(res.error || 'Lỗi khi xuất hủy.');
    }
  };

  const openExpiredDisposalModal = (lotIds: string[]) => {
    if (lotIds.length === 0) return;
    setDisposalTargetLotIds(lotIds);
    setDisposalNote('');
    setDisposalError(null);
  };

  const handleConfirmExpiredDisposal = () => {
    if (!disposalTargetLotIds || disposalTargetLotIds.length === 0) return;
    setDisposalError(null);
    const res = createExpiredDisposalVoucher(disposalTargetLotIds, disposalNote);
    if (!res.success || !res.voucher) {
      setDisposalError(res.error || 'Không thể lập phiếu xuất hủy hàng hết hạn.');
      return;
    }
    setDisposalTargetLotIds(null);
    setDisposalNote('');
    showMsg(
      'ok',
      `Đã lập phiếu xuất hủy ${res.voucherId} cho ${res.disposedCount} lô hết hạn (Tổng hao hụt: ${(res.totalCost || 0).toLocaleString('vi-VN')} đ).`
    );
    setPrintDisposalVoucher(res.voucher);
  };

  const handleAuditSubmit = () => {
    const res = submitInventoryAudit(auditCounts, auditReason);
    if (!res.success) {
      showMsg('err', res.error || 'Không thể chốt kiểm kê kho.');
      return;
    }
    setEditedAuditIds({});
    setAuditReason('');
    if (res.pendingApproval) {
      showMsg(
        'ok',
        `Đã lập phiếu kiểm kê ${res.voucherId} ở trạng thái "Chờ duyệt" và gửi yêu cầu ${res.requestId} tới Cửa hàng trưởng! Tồn kho thực tế CHƯA điều chỉnh cho đến khi Cửa hàng trưởng phê duyệt.`
      );
    } else {
      showMsg(
        'ok',
        `Đã chốt kết quả kiểm kê ${res.voucherId} và điều chỉnh cân bằng tồn kho thành công!`
      );
    }
    setActiveTab('vouchers');
  };

  const filteredSuppliers = suppliers.filter((s) => {
    const q = supplierSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.address || '').toLowerCase().includes(q)
    );
  });

  // =========================================================================
  // SỔ KHO (LEDGER) — BỘ LỌC, TỔNG HỢP THEO NGUYÊN LIỆU & XUẤT CSV KHOA HỌC
  // =========================================================================
  const [ledgerViewMode, setLedgerViewMode] = useState<'journal' | 'by_ingredient'>('journal');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'ALL' | SoKhoEntry['type']>('ALL');
  const [ledgerIngredientFilter, setLedgerIngredientFilter] = useState<string>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState<string>('');
  const [ledgerSortOrder, setLedgerSortOrder] = useState<'newest' | 'oldest'>('newest');

  const ledgerTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: stockLedger.length,
      'Nhập kho': 0,
      'Xuất pha chế (FEFO)': 0,
      'Giữ nguyên liệu': 0,
      'Hoàn giữ (Hủy đơn)': 0,
      'Xuất hủy': 0,
      'Xuất hủy (Hết hạn)': 0,
      'Xuất hủy tự động (Hết hạn)': 0,
      'Kiểm kê điều chỉnh': 0,
    };
    for (const e of stockLedger) {
      counts[e.type] = (counts[e.type] || 0) + 1;
    }
    return counts;
  }, [stockLedger]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    const list = stockLedger.filter((entry) => {
      if (ledgerTypeFilter !== 'ALL' && entry.type !== ledgerTypeFilter) return false;
      if (ledgerIngredientFilter !== 'ALL' && entry.ingredientId !== ledgerIngredientFilter) {
        return false;
      }
      if (q) {
        const hay = [
          entry.orderId || '',
          entry.voucherId || '',
          entry.ingredientName,
          entry.performer,
          entry.type,
          entry.note || '',
          entry.timestamp,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return ledgerSortOrder === 'newest' ? list : [...list].reverse();
  }, [stockLedger, ledgerTypeFilter, ledgerIngredientFilter, ledgerSearch, ledgerSortOrder]);

  const ledgerSummary = useMemo(() => {
    let inflowCount = 0;
    let outflowCount = 0;
    let holdCount = 0;
    let auditCount = 0;
    const ingIds = new Set<string>();
    for (const e of filteredLedger) {
      ingIds.add(e.ingredientId);
      if (e.type === 'Nhập kho' || e.type === 'Hoàn giữ (Hủy đơn)') inflowCount += 1;
      else if (
        e.type === 'Xuất pha chế (FEFO)' ||
        e.type === 'Xuất hủy' ||
        e.type === 'Xuất hủy (Hết hạn)' ||
        e.type === 'Xuất hủy tự động (Hết hạn)'
      )
        outflowCount += 1;
      else if (e.type === 'Giữ nguyên liệu') holdCount += 1;
      else if (e.type === 'Kiểm kê điều chỉnh') auditCount += 1;
    }
    return {
      totalEntries: stockLedger.length,
      filteredCount: filteredLedger.length,
      inflowCount,
      outflowCount,
      holdCount,
      auditCount,
      distinctIngredients: ingIds.size,
    };
  }, [stockLedger.length, filteredLedger]);

  const ledgerByIngredient = useMemo(() => {
    const map = new Map<
      string,
      {
        ingredientId: string;
        ingredientName: string;
        unit: string;
        category: string;
        entryCount: number;
        totalActualIn: number;
        totalActualOut: number;
        netActual: number;
        netReserved: number;
        netAvailable: number;
        lastTimestamp: string;
        minThreshold: number;
      }
    >();
    for (const e of filteredLedger) {
      const existing = map.get(e.ingredientId);
      const ing = ingredients.find((x) => x.id === e.ingredientId);
      if (!existing) {
        map.set(e.ingredientId, {
          ingredientId: e.ingredientId,
          ingredientName: e.ingredientName,
          unit: e.unit,
          category: ing?.isDailyConsumable
            ? 'Vật tư tiêu hao theo ca'
            : ing?.isPackaging
            ? 'Bao bì / Vật tư'
            : 'Nguyên liệu pha chế',
          entryCount: 1,
          totalActualIn: e.deltaActual > 0 ? e.deltaActual : 0,
          totalActualOut: e.deltaActual < 0 ? Math.abs(e.deltaActual) : 0,
          netActual: e.deltaActual,
          netReserved: e.deltaReserved,
          netAvailable: e.deltaAvailable,
          lastTimestamp: e.timestamp,
          minThreshold: ing?.minStock ?? 0,
        });
      } else {
        existing.entryCount += 1;
        if (e.deltaActual > 0) existing.totalActualIn += e.deltaActual;
        if (e.deltaActual < 0) existing.totalActualOut += Math.abs(e.deltaActual);
        existing.netActual += e.deltaActual;
        existing.netReserved += e.deltaReserved;
        existing.netAvailable += e.deltaAvailable;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.entryCount - a.entryCount);
  }, [filteredLedger, ingredients]);

  const hasActiveLedgerFilters =
    ledgerTypeFilter !== 'ALL' || ledgerIngredientFilter !== 'ALL' || ledgerSearch.trim() !== '';

  const handleResetLedgerFilters = () => {
    setLedgerTypeFilter('ALL');
    setLedgerIngredientFilter('ALL');
    setLedgerSearch('');
  };

  const triggerCsvDownload = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvCell = (val: string | number) => {
      const s = String(val ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const content =
      '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportLedgerCsv = () => {
    const headers = [
      'Thời điểm',
      'Loại biến động',
      'Mã đơn / Phiếu',
      'Nguyên liệu',
      'Đơn vị',
      'Thực tế trước',
      'Δ Thực tế',
      'Thực tế sau',
      'Đang giữ trước',
      'Δ Đang giữ',
      'Đang giữ sau',
      'Khả dụng trước',
      'Δ Khả dụng',
      'Khả dụng sau',
      'Người thực hiện',
      'Ghi chú',
    ];
    const rows = filteredLedger.map((e) => [
      e.timestamp,
      e.type,
      e.orderId || e.voucherId || '',
      e.ingredientName,
      e.unit,
      e.actualBefore,
      e.deltaActual,
      e.actualAfter,
      e.reservedBefore,
      e.deltaReserved,
      e.reservedAfter,
      e.availableBefore,
      e.deltaAvailable,
      e.availableAfter,
      e.performer,
      e.note || '',
    ]);
    triggerCsvDownload(`so-kho-nopita-${getTodayISO()}.csv`, headers, rows);
    showMsg('ok', `Đã xuất ${filteredLedger.length} dòng Sổ kho ra tệp CSV.`);
  };

  const handleJumpToVoucher = (voucherId: string) => {
    setActiveTab('vouchers');
    setVoucherTypeFilter('ALL');
    setVoucherStatusFilter('ALL');
    setVoucherDateFilter('');
    setVoucherSearch('');
    setExpandedVoucherId(voucherId);
    setHighlightedVoucherId(voucherId);
    setTimeout(() => {
      document.getElementById(`warehouse-voucher-${voucherId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 150);
    setTimeout(() => setHighlightedVoucherId(null), 5000);
  };

  // =========================================================================
  // SỔ PHIẾU KHO (VOUCHERS) — BỘ LỌC ĐA CHIỀU, CHI TIẾT LÔ & XUẤT CSV
  // =========================================================================
  const [voucherTypeFilter, setVoucherTypeFilter] = useState<'ALL' | StockVoucher['type']>('ALL');
  const [voucherStatusFilter, setVoucherStatusFilter] = useState<'ALL' | StockVoucher['status']>('ALL');
  const [voucherDateFilter, setVoucherDateFilter] = useState<string>('');
  const [voucherSearch, setVoucherSearch] = useState<string>('');
  const [expandedVoucherId, setExpandedVoucherId] = useState<string | null>(null);

  const voucherTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: visibleVouchers.length,
      'Nhập kho': 0,
      'Xuất theo công thức': 0,
      'Hủy nguyên liệu': 0,
      'Kiểm kê điều chỉnh': 0,
    };
    for (const v of visibleVouchers) {
      counts[v.type] = (counts[v.type] || 0) + 1;
    }
    return counts;
  }, [visibleVouchers]);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return visibleVouchers.filter((v) => {
      if (voucherTypeFilter !== 'ALL' && v.type !== voucherTypeFilter) return false;
      if (voucherStatusFilter !== 'ALL' && v.status !== voucherStatusFilter) return false;
      if (voucherDateFilter && v.date !== voucherDateFilter) return false;
      if (q) {
        const lineNames = (v.lines || [])
          .map((l) => ingredients.find((x) => x.id === l.ingredientId)?.name || l.ingredientId)
          .join(' ');
        const hay = [
          v.id,
          v.type,
          v.performer,
          v.supplierName || '',
          v.reason || '',
          v.referenceOrder || '',
          v.date,
          v.status,
          getVoucherBranchId(v),
          lineNames,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    visibleVouchers,
    voucherTypeFilter,
    voucherStatusFilter,
    voucherDateFilter,
    voucherSearch,
    ingredients,
  ]);

  const voucherStats = useMemo(() => {
    let approvedImportCount = 0;
    let approvedImportCost = 0;
    let pendingCount = 0;
    let exportCount = 0;
    let scrapCount = 0;
    let auditCount = 0;
    for (const v of visibleVouchers) {
      if (v.status === 'Chờ duyệt') pendingCount += 1;
      if (v.type === 'Nhập kho' && v.status === 'Đã nhập') {
        approvedImportCount += 1;
        approvedImportCost += getVoucherCost(v, lots);
      }
      if (v.type === 'Xuất theo công thức') exportCount += 1;
      if (v.type === 'Hủy nguyên liệu') scrapCount += 1;
      if (v.type === 'Kiểm kê điều chỉnh') auditCount += 1;
    }
    const filteredImportCost = filteredVouchers.reduce(
      (sum, v) => (v.type === 'Nhập kho' ? sum + getVoucherCost(v, lots) : sum),
      0
    );
    return {
      totalCount: visibleVouchers.length,
      filteredCount: filteredVouchers.length,
      approvedImportCount,
      approvedImportCost,
      pendingCount,
      exportCount,
      scrapCount,
      auditCount,
      filteredImportCost,
    };
  }, [visibleVouchers, filteredVouchers, lots]);

  const hasActiveVoucherFilters =
    voucherTypeFilter !== 'ALL' ||
    voucherStatusFilter !== 'ALL' ||
    voucherDateFilter !== '' ||
    voucherSearch.trim() !== '';

  const handleResetVoucherFilters = () => {
    setVoucherTypeFilter('ALL');
    setVoucherStatusFilter('ALL');
    setVoucherDateFilter('');
    setVoucherSearch('');
  };

  const handleExportVouchersCsv = () => {
    const headers = [
      'Mã phiếu',
      'Chi nhánh',
      'Loại phiếu',
      'Ngày',
      'Giờ',
      'Nhà cung cấp',
      'Người thực hiện',
      'Mã đơn tham chiếu',
      'Diễn giải',
      'Chi tiết nguyên liệu',
      'Tổng chi phí (VND)',
      'Trạng thái',
    ];
    const rows = filteredVouchers.map((v) => {
      const linesSummary = (v.lines || [])
        .map((l) => {
          const ing = ingredients.find((x) => x.id === l.ingredientId);
          return `${ing?.name || l.ingredientId}: ${l.quantity} ${ing?.unit || ''}`;
        })
        .join(' | ');
      const cost = v.type === 'Nhập kho' ? Math.round(getVoucherCost(v, lots)) : 0;
      return [
        v.id,
        getVoucherBranchId(v),
        v.type,
        formatISODateVN(v.date),
        v.timestamp,
        v.supplierName || '',
        v.performer,
        v.referenceOrder || '',
        v.reason || '',
        linesSummary,
        cost,
        v.status,
      ];
    });
    triggerCsvDownload(`so-phieu-kho-nopita-${getTodayISO()}.csv`, headers, rows);
    showMsg('ok', `Đã xuất ${filteredVouchers.length} phiếu kho ra tệp CSV.`);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 shadow-sm border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7d6254]/15 dark:bg-[#7d6254]/30 flex items-center justify-center text-[#7d6254] dark:text-[#c4a482]">
            <Boxes size={22} />
          </div>
          <div>
            <h2 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100">
              Quản trị Kho &amp; Nguyên vật liệu
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {/* Nhập nhanh Đá viên theo ca / ngày */}
          {canImportWarehouse && (
            <button
              type="button"
              onClick={() => setShowDailyIceModal(true)}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition whitespace-nowrap shrink-0"
            >
              <Snowflake size={14} />
              Nhập đá theo ca / ngày
            </button>
          )}

          {/* Xuất Excel / In báo cáo kho (UC-12) */}
          {canViewWarehouse && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition whitespace-nowrap shrink-0"
            >
              <Download size={14} />
              Xuất Excel / In báo cáo kho
            </button>
          )}

          {/* Tab switchers */}
          {allowedTabs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 bg-stone-100 dark:bg-stone-900/60 p-1 rounded-xl max-w-full">
              {[
                { id: 'stock', label: 'Tồn kho (3 cột)', icon: Boxes, allowed: canViewWarehouse },
                { id: 'ledger', label: 'Sổ kho', icon: FileText, allowed: canViewWarehouse },
                {
                  id: 'lots',
                  label: 'Lô hàng (FEFO)',
                  icon: Calendar,
                  badge: expiredPendingLots.length + expiringLotsCount,
                  allowed: canViewWarehouse,
                },
                { id: 'receive', label: 'Nhập kho', icon: ArrowDownToLine, allowed: canImportWarehouse },
                { id: 'suppliers', label: 'Nhà cung cấp', icon: Building2, allowed: canViewSuppliers },
                { id: 'vouchers', label: 'Sổ phiếu kho', icon: FileText, allowed: canViewWarehouse },
                { id: 'audit', label: 'Kiểm kê', icon: ClipboardCheck, allowed: canAuditWarehouse },
              ]
                .filter((tab) => tab.allowed)
                .map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                        activeTab === tab.id
                          ? 'bg-[#7d6254] text-white shadow'
                          : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                      }`}
                    >
                      <Icon size={14} />
                      {tab.label}
                      {tab.badge && tab.badge > 0 ? (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none whitespace-nowrap shrink-0 ${
                            activeTab === tab.id
                              ? 'bg-white text-red-700'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* Toast Alert */}
      {message && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between gap-3 text-sm shadow print:hidden ${
            message.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {message.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{message.text}</span>
          </div>
          <button type="button" onClick={() => setMessage(null)} className="text-xs font-bold">
            ✕
          </button>
        </div>
      )}

      {allowedTabs.length === 0 && (
        <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-10 text-center space-y-3 shadow-sm print:hidden">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 mx-auto flex items-center justify-center">
            <Lock size={22} />
          </div>
          <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
            Tài khoản chưa được cấp quyền truy cập Kho hàng
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Quản trị viên đã thu hồi các quyền xem/nhập/kiểm kê kho đối với vai trò của bạn trong Ma trận Phân quyền (RBAC). Vui lòng liên hệ Quản trị viên để được cấp lại quyền.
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
          className="w-full print:hidden"
        >
          {/* TAB 1: TỒN KHO NGUYÊN LIỆU & TỒN KHẢ DỤNG + CHI TIẾT ĐỢT NHẬP THEO NGÀY */}
          {activeTab === 'stock' && canViewWarehouse && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="relative min-w-[260px]">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Tìm tên nguyên liệu..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-white border border-stone-200 text-xs focus:ring-2 focus:ring-[#7d6254]"
                  />
                </div>

                {/* Bộ lọc ngày nhập kho cho chi tiết đợt nhập */}
                <div className="flex flex-wrap items-center gap-2 text-xs bg-white px-3 py-1.5 rounded-xl border border-stone-200 shadow-xs">
                  <CalendarDays size={14} className="text-[#7d6254]" />
                  <span className="font-semibold text-stone-600">Lọc đợt nhập theo ngày:</span>
                  <input
                    type="date"
                    value={importDateFilter}
                    onChange={(e) => setImportDateFilter(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-stone-200 text-xs font-mono text-stone-800 bg-stone-50"
                  />
                  <button
                    type="button"
                    onClick={() => setImportDateFilter(getTodayISO())}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                      importDateFilter === getTodayISO()
                        ? 'bg-[#7d6254] text-white'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    Hôm nay
                  </button>
                  {importDateFilter && (
                    <button
                      type="button"
                      onClick={() => setImportDateFilter('')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-stone-100 text-stone-600 hover:bg-stone-200 transition whitespace-nowrap shrink-0"
                    >
                      Tất cả ngày
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                      <tr>
                        <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Mã NL</th>
                        <th className="px-2.5 py-2.5 font-bold whitespace-nowrap">Tên nguyên liệu</th>
                        <th className="px-2 py-2.5 font-bold text-center whitespace-nowrap">ĐVT</th>
                        <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">Tồn đạt chuẩn</th>
                        <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap" title="Đang giữ cho đơn">Đang giữ</th>
                        <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">Khả dụng</th>
                        <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap" title="Mức tối thiểu">Tối thiểu</th>
                        <th className="px-2.5 py-2.5 font-bold text-center whitespace-nowrap">Đợt nhập kho</th>
                        <th className="px-2.5 py-2.5 font-bold text-center whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {ingredients
                        .filter((i) => i.name.toLowerCase().includes(searchTerm.toLowerCase()))
                        .map((ing) => {
                          const actual = getActualStock(ing.id);
                          const reserved = getReservedStock(ing.id);
                          const avail = getAvailableStock(ing.id);
                          const expiredPendingQty = getExpiredPendingStock(ing.id);
                          const pendingImportQty = approvals
                            .filter(
                              (a) =>
                                a.type === 'Nhập kho' &&
                                a.status === 'Chờ duyệt' &&
                                a.meta?.ingredientId === ing.id
                            )
                            .reduce((sum, a) => sum + (Number(a.meta?.quantity) || 0), 0);
                          const linkedProducts = recipes
                            .filter((r) =>
                              (['S', 'M', 'L'] as const).some((sz) =>
                                (r.recipesBySize[sz] || []).some((it) => it.ingredientId === ing.id)
                              )
                            )
                            .map((r) => products.find((p) => p.id === r.productId)?.name)
                            .filter(Boolean) as string[];

                          const ingAllLots = lots
                            .filter((l) => l.ingredientId === ing.id)
                            .sort((a, b) => {
                              const dateCmp = (b.receivedDate || '').localeCompare(a.receivedDate || '');
                              return dateCmp !== 0 ? dateCmp : b.id.localeCompare(a.id);
                            });
                          const ingVisibleLots = importDateFilter
                            ? ingAllLots.filter((l) => l.receivedDate === importDateFilter)
                            : ingAllLots;
                          const latestImportDate = ingAllLots[0]?.receivedDate || '-';
                          const isExpanded = expandedIngredientId === ing.id;

                          const isCritical = avail <= 0;
                          const isLow = avail < ing.minStock && !isCritical;

                          return (
                            <React.Fragment key={ing.id}>
                              <tr
                                onClick={() => setExpandedIngredientId(isExpanded ? null : ing.id)}
                                className={`cursor-pointer transition ${
                                  isExpanded
                                    ? 'bg-[#faf6f2]'
                                    : expiredPendingQty > 0
                                    ? 'bg-red-50/35 hover:bg-red-50/60'
                                    : 'hover:bg-stone-50/80'
                                }`}
                              >
                                <td className="px-2.5 py-2.5 font-mono text-[11px] font-semibold text-stone-500 whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    {isExpanded ? (
                                      <ChevronDown size={13} className="text-[#7d6254] shrink-0" />
                                    ) : (
                                      <ChevronRight size={13} className="text-stone-400 shrink-0" />
                                    )}
                                    <span>{ing.id}</span>
                                  </div>
                                </td>
                                <td className="px-2.5 py-2.5 min-w-[155px] max-w-[240px] whitespace-normal break-words">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="font-bold text-stone-900 leading-snug">{ing.name}</span>
                                    {ing.isDailyConsumable && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 whitespace-nowrap shrink-0">
                                        <Snowflake size={10} /> Theo ca/ngày
                                      </span>
                                    )}
                                  </div>
                                  {expiredPendingQty > 0 && (
                                    <div className="mt-1 flex flex-wrap items-center gap-1">
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-bold leading-snug">
                                        <AlertTriangle size={10} className="shrink-0" />
                                        Hết hạn chờ hủy: {expiredPendingQty.toLocaleString('vi-VN')} {ing.unit}
                                      </span>
                                      {canScrapWarehouse && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setLotFilter('expired');
                                            setActiveTab('lots');
                                          }}
                                          className="px-1.5 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold transition shadow-xs inline-flex items-center justify-center whitespace-nowrap shrink-0"
                                        >
                                          Xuất hủy →
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {linkedProducts.length > 0 && (
                                    <div className="text-[10px] text-stone-400 mt-0.5 line-clamp-1">
                                      Dùng cho {linkedProducts.length} món: {linkedProducts.slice(0, 3).join(', ')}
                                      {linkedProducts.length > 3 ? ` +${linkedProducts.length - 3}` : ''}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2 py-2.5 text-center text-stone-500 whitespace-nowrap">{ing.unit}</td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-bold text-stone-800 whitespace-nowrap">
                                  <div>{actual.toLocaleString('vi-VN')}</div>
                                  {ing.isDailyConsumable && ing.unit === 'g' && (
                                    <div className="text-[10px] font-semibold text-sky-700">
                                      ≈ {formatKgEquiv(actual)}
                                    </div>
                                  )}
                                  {pendingImportQty > 0 && (
                                    <div className="text-[10px] font-semibold text-amber-600">
                                      +{pendingImportQty.toLocaleString('vi-VN')} chờ duyệt
                                    </div>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-600 font-bold whitespace-nowrap">
                                  {reserved.toLocaleString('vi-VN')}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-black text-sm whitespace-nowrap">
                                  <span
                                    className={
                                      isCritical
                                        ? 'text-red-600'
                                        : isLow
                                        ? 'text-amber-600'
                                        : 'text-emerald-600'
                                    }
                                  >
                                    {avail.toLocaleString('vi-VN')}
                                  </span>
                                  {ing.isDailyConsumable && ing.unit === 'g' && (
                                    <div className="text-[10px] font-semibold text-sky-700 font-mono tabular-nums">
                                      ≈ {formatKgEquiv(avail)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-stone-400 whitespace-nowrap">
                                  <div>{ing.minStock.toLocaleString('vi-VN')}</div>
                                  {ing.isDailyConsumable && ing.unit === 'g' && (
                                    <div className="text-[10px] text-stone-400">
                                      ({formatKgEquiv(ing.minStock)})
                                    </div>
                                  )}
                                </td>
                                <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedIngredientId(isExpanded ? null : ing.id);
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition inline-flex flex-col items-center justify-center leading-tight whitespace-nowrap shrink-0 ${
                                      isExpanded
                                        ? 'bg-[#7d6254] text-white border-[#7d6254]'
                                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                                    }`}
                                  >
                                    <span>{ingVisibleLots.length} đợt</span>
                                    {!importDateFilter && latestImportDate !== '-' && (
                                      <span className="text-[9px] font-mono opacity-80">{latestImportDate}</span>
                                    )}
                                  </button>
                                </td>
                                <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                                  {isCritical ? (
                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 text-red-800 border border-red-200 whitespace-nowrap shrink-0">
                                      Hết hàng
                                    </span>
                                  ) : isLow ? (
                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
                                      Dưới tối thiểu
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap shrink-0">
                                      Đủ dùng
                                    </span>
                                  )}
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr className="bg-[#fcfaf8]">
                                  <td colSpan={9} className="p-4 border-t border-b border-stone-200">
                                    <div className="space-y-2.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-bold text-[#5c4539] flex items-center gap-1.5">
                                          <CalendarDays size={14} />
                                          Chi tiết các đợt nhập kho theo ngày — {ing.name}
                                          {importDateFilter && (
                                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-mono">
                                              Ngày {importDateFilter}
                                            </span>
                                          )}
                                        </div>
                                        {canImportWarehouse && (
                                          <div className="flex items-center gap-2">
                                            {ing.isDailyConsumable ? (
                                              <button
                                                type="button"
                                                onClick={() => setShowDailyIceModal(true)}
                                                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                              >
                                                <Snowflake size={12} /> Nhập đá theo ca
                                              </button>
                                            ) : (
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  handleSelectReceiveIngredient(ing.id);
                                                  setActiveTab('receive');
                                                }}
                                                className="px-2.5 py-1 rounded-lg bg-[#7d6254] hover:bg-[#685145] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                              >
                                                <PlusCircle size={12} /> Nhập lô mới
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>

                                      <div className="w-full overflow-x-auto rounded-xl border border-stone-200 bg-white">
                                        <table className="w-full text-left text-[11px]">
                                          <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                                            <tr>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Mã lô</th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Ngày nhập</th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Ca / Đợt nhập</th>
                                              <th className="p-2.5 font-bold text-right whitespace-nowrap">SL nhập ban đầu</th>
                                              <th className="p-2.5 font-bold text-right whitespace-nowrap">Đã xuất</th>
                                              <th className="p-2.5 font-bold text-right whitespace-nowrap">Còn lại</th>
                                              <th className="p-2.5 font-bold text-right whitespace-nowrap">Đơn giá nhập</th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Nhà cung cấp</th>
                                              <th className="p-2.5 font-bold whitespace-nowrap">Hạn sử dụng</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-stone-100">
                                            {ingVisibleLots.length === 0 ? (
                                              <tr>
                                                <td colSpan={9} className="p-4 text-center text-stone-400">
                                                  {importDateFilter
                                                    ? `Không có đợt nhập nào của "${ing.name}" trong ngày ${importDateFilter}.`
                                                    : 'Chưa có lô nhập nào cho nguyên liệu này.'}
                                                </td>
                                              </tr>
                                            ) : (
                                              ingVisibleLots.map((lot) => {
                                                const exportedQty = Math.max(0, lot.quantity - lot.remaining);
                                                const lotExpired = isLotExpired(lot, ingredients);
                                                const disposedQty =
                                                  lot.expiredDisposedQty || lot.expiredAutoScrappedQty || 0;
                                                const disposalVoucherId =
                                                  lot.disposedVoucherId || lot.expiredVoucherId;
                                                return (
                                                  <tr
                                                    key={lot.id}
                                                    className={
                                                      lotExpired && lot.remaining > 0
                                                        ? 'bg-red-50/75'
                                                        : lot.remaining === 0
                                                        ? 'opacity-55'
                                                        : ''
                                                    }
                                                  >
                                                    <td className="p-2.5 font-mono font-bold text-stone-700 whitespace-nowrap">{lot.id}</td>
                                                    <td className="p-2.5 font-mono font-semibold text-stone-700 whitespace-nowrap">
                                                      {lot.receivedDate}
                                                    </td>
                                                    <td className="p-2.5 whitespace-nowrap">
                                                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold text-[10px] whitespace-nowrap">
                                                        {lot.shiftLabel || 'Đợt nhập'}
                                                      </span>
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                                                      {lot.quantity.toLocaleString('vi-VN')} {ing.unit}
                                                      {ing.isDailyConsumable && ing.unit === 'g' && (
                                                        <span className="text-sky-700 ml-1">
                                                          ({formatKgEquiv(lot.quantity)})
                                                        </span>
                                                      )}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums text-amber-700 font-semibold whitespace-nowrap">
                                                      {exportedQty.toLocaleString('vi-VN')} {ing.unit}
                                                      {disposedQty > 0 ? (
                                                        <div className="text-[10px] text-stone-500 font-bold">
                                                          (Đã hủy HSD: {disposedQty.toLocaleString('vi-VN')} {ing.unit})
                                                        </div>
                                                      ) : null}
                                                    </td>
                                                    <td
                                                      className={`p-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                                        lotExpired && lot.remaining > 0
                                                          ? 'text-red-600'
                                                          : 'text-emerald-700'
                                                      }`}
                                                    >
                                                      {lot.remaining.toLocaleString('vi-VN')} {ing.unit}
                                                      {ing.isDailyConsumable && ing.unit === 'g' && (
                                                        <span className="text-sky-700 ml-1">
                                                          ({formatKgEquiv(lot.remaining)})
                                                        </span>
                                                      )}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                                                      {lot.unitPrice.toLocaleString('vi-VN')} đ/{ing.unit}
                                                    </td>
                                                    <td className="p-2.5 text-stone-600 min-w-[160px] whitespace-normal break-words">{lot.supplierName || 'N/A'}</td>
                                                    <td className="p-2.5 whitespace-nowrap">
                                                      {ing.isDailyConsumable ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200 whitespace-nowrap shrink-0">
                                                          <Snowflake size={10} /> Tiêu hao theo ca/ngày
                                                        </span>
                                                      ) : lotExpired && lot.remaining > 0 ? (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                          <span className="font-mono font-bold text-red-700 whitespace-nowrap">
                                                            {lot.expiryDate}
                                                          </span>
                                                          <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                                                            Hết hạn — Đã khóa bán (Chờ xuất hủy)
                                                          </span>
                                                          {canScrapWarehouse && (
                                                            <button
                                                              type="button"
                                                              onClick={() => openExpiredDisposalModal([lot.id])}
                                                              className="px-2 py-0.5 rounded bg-red-700 hover:bg-red-800 text-white text-[10px] font-bold transition whitespace-nowrap shrink-0"
                                                            >
                                                              Xuất hủy
                                                            </button>
                                                          )}
                                                        </div>
                                                      ) : lotExpired && disposedQty > 0 ? (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                          <span className="font-mono text-stone-500 line-through whitespace-nowrap">
                                                            {lot.expiryDate}
                                                          </span>
                                                          <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                                                            Đã xuất hủy
                                                          </span>
                                                          {disposalVoucherId && (
                                                            <button
                                                              type="button"
                                                              onClick={() => handleJumpToVoucher(disposalVoucherId)}
                                                              className="text-[10px] font-mono font-bold text-[#7d6254] hover:underline whitespace-nowrap shrink-0"
                                                            >
                                                              {disposalVoucherId} →
                                                            </button>
                                                          )}
                                                        </div>
                                                      ) : (
                                                        <span className="font-mono text-stone-700 whitespace-nowrap">
                                                          {lot.expiryDate || 'Không có HSD'}
                                                        </span>
                                                      )}
                                                    </td>
                                                  </tr>
                                                );
                                              })
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1B: SỔ KHO (NHẬT KÝ BIẾN ĐỘNG TỒN KHO 3 CỘT & THẺ KHO KHOA HỌC) */}
          {activeTab === 'ledger' && canViewWarehouse && (
            <div className="space-y-4">
              {/* Header + Công thức đối chiếu 3 cột */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#7d6254]/12 text-[#7d6254] dark:text-[#c4a482] flex items-center justify-center shrink-0">
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      Sổ kho &amp; Nhật ký biến động tồn kho
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Đối chiếu nguyên tắc 3 cột:{' '}
                      <span className="font-semibold text-stone-700 dark:text-stone-200">
                        Khả dụng = Tồn thực tế − Đang giữ
                      </span>
                      {' • '}Tự động ghi nhận mọi biến động nhập kho, giữ đơn, xuất FEFO, hủy và kiểm kê.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex bg-stone-100 dark:bg-stone-900/60 p-1 rounded-xl border border-stone-200/80 dark:border-stone-700">
                    <button
                      type="button"
                      onClick={() => setLedgerViewMode('journal')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                        ledgerViewMode === 'journal'
                          ? 'bg-[#7d6254] text-white shadow-sm'
                          : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                      }`}
                    >
                      <FileText size={13} />
                      Nhật ký chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerViewMode('by_ingredient')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                        ledgerViewMode === 'by_ingredient'
                          ? 'bg-[#7d6254] text-white shadow-sm'
                          : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                      }`}
                    >
                      <Layers size={13} />
                      Thẻ kho theo nguyên liệu
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportLedgerCsv}
                    disabled={filteredLedger.length === 0}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Download size={13} />
                    Xuất CSV
                  </button>
                </div>
              </div>

              {/* 4 KPI Cards tổng quan Sổ kho */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-stone-500 dark:text-stone-400">
                    <span>Tổng bút toán sổ kho</span>
                    <BookOpen size={15} className="text-[#7d6254]" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100">
                      {ledgerSummary.filteredCount.toLocaleString('vi-VN')}
                    </span>
                    {hasActiveLedgerFilters && (
                      <span className="text-xs text-stone-400 font-mono">
                        / {ledgerSummary.totalEntries} tổng
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Tác động lên <strong className="text-stone-700 dark:text-stone-200">{ledgerSummary.distinctIngredients}</strong> nguyên liệu
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-800/40 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Nhập kho &amp; Hoàn giữ</span>
                    <ArrowDownRight size={16} className="text-emerald-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300">
                    {ledgerSummary.inflowCount.toLocaleString('vi-VN')}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Nhập mới ({ledgerTypeCounts['Nhập kho'] || 0}) • Hoàn giữ ({ledgerTypeCounts['Hoàn giữ (Hủy đơn)'] || 0})
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-blue-200/80 dark:border-blue-800/40 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-700 dark:text-blue-400">
                    <span>Xuất FEFO &amp; Xuất hủy</span>
                    <ArrowUpRight size={16} className="text-blue-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-blue-700 dark:text-blue-300">
                    {ledgerSummary.outflowCount.toLocaleString('vi-VN')}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Pha chế FEFO ({ledgerTypeCounts['Xuất pha chế (FEFO)'] || 0}) • Hủy ({(ledgerTypeCounts['Xuất hủy'] || 0) + (ledgerTypeCounts['Xuất hủy (Hết hạn)'] || 0) + (ledgerTypeCounts['Xuất hủy tự động (Hết hạn)'] || 0)})
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-amber-200/80 dark:border-amber-800/40 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <span>Giữ đơn &amp; Kiểm kê</span>
                    <Clock size={15} className="text-amber-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-amber-700 dark:text-amber-300">
                    {(ledgerSummary.holdCount + ledgerSummary.auditCount).toLocaleString('vi-VN')}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Giữ nguyên liệu ({ledgerTypeCounts['Giữ nguyên liệu'] || 0}) • Kiểm kê ({ledgerTypeCounts['Kiểm kê điều chỉnh'] || 0})
                  </div>
                </div>
              </div>

              {/* Thanh bộ lọc đa tiêu chí Sổ kho */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm space-y-3">
                {/* Bộ lọc loại biến động dạng nút có bộ đếm */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider mr-1 inline-flex items-center gap-1">
                    <Filter size={12} /> Nghiệp vụ:
                  </span>
                  {(
                    [
                      { key: 'ALL', label: 'Tất cả' },
                      { key: 'Nhập kho', label: 'Nhập kho' },
                      { key: 'Xuất pha chế (FEFO)', label: 'Xuất FEFO' },
                      { key: 'Giữ nguyên liệu', label: 'Giữ nguyên liệu' },
                      { key: 'Hoàn giữ (Hủy đơn)', label: 'Hoàn giữ' },
                      { key: 'Xuất hủy', label: 'Xuất hủy' },
                      { key: 'Xuất hủy (Hết hạn)', label: 'Xuất hủy (Hết hạn)' },
                      { key: 'Kiểm kê điều chỉnh', label: 'Kiểm kê' },
                    ] as const
                  ).map((item) => {
                    const count = ledgerTypeCounts[item.key] || 0;
                    const active = ledgerTypeFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setLedgerTypeFilter(item.key)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 border ${
                          active
                            ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-sm'
                            : 'bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                            active
                              ? 'bg-white/20 text-white'
                              : 'bg-stone-200/80 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Tìm kiếm + Lọc nguyên liệu + Sắp xếp */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      type="text"
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      placeholder="Tìm mã đơn, mã phiếu, nguyên liệu, người thực hiện, ghi chú..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 text-xs focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30 focus:border-[#7d6254]"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <select
                      value={ledgerIngredientFilter}
                      onChange={(e) => setLedgerIngredientFilter(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30 focus:border-[#7d6254]"
                    >
                      <option value="ALL">Tất cả nguyên liệu ({ingredients.length})</option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setLedgerSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                      }
                      className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900/50 hover:bg-stone-100 text-xs font-semibold text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5"
                    >
                      <SlidersHorizontal size={13} />
                      {ledgerSortOrder === 'newest' ? 'Mới nhất trước' : 'Cũ nhất trước'}
                    </button>
                    {hasActiveLedgerFilters && (
                      <button
                        type="button"
                        onClick={handleResetLedgerFilters}
                        className="px-2.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                        title="Xóa toàn bộ bộ lọc"
                      >
                        <RotateCcw size={13} />
                        Xóa lọc
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* CHẾ ĐỘ 1: NHẬT KÝ CHI TIẾT */}
              {ledgerViewMode === 'journal' ? (
                <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                        <tr>
                          <th className="p-3 font-bold whitespace-nowrap">Thời điểm</th>
                          <th className="p-3 font-bold whitespace-nowrap">Nghiệp vụ</th>
                          <th className="p-3 font-bold whitespace-nowrap">Chứng từ</th>
                          <th className="p-3 font-bold">Nguyên liệu &amp; Diễn giải</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Δ Thực tế</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Δ Đang giữ</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">
                            Khả dụng (Trước → Sau)
                          </th>
                          <th className="p-3 font-bold whitespace-nowrap">Người thực hiện</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                        {filteredLedger.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="p-10 text-center text-stone-400">
                              <div className="flex flex-col items-center gap-2">
                                <BookOpen size={28} className="text-stone-300" />
                                <p className="font-semibold text-stone-500">
                                  {stockLedger.length === 0
                                    ? 'Chưa có biến động kho nào phát sinh trong phiên này.'
                                    : 'Không có bút toán nào khớp bộ lọc hiện tại.'}
                                </p>
                                {hasActiveLedgerFilters && (
                                  <button
                                    type="button"
                                    onClick={handleResetLedgerFilters}
                                    className="mt-1 px-3 py-1.5 rounded-lg bg-[#7d6254] text-white text-xs font-bold"
                                  >
                                    Đặt lại bộ lọc
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : (
                          filteredLedger.map((entry) => {
                            const badgeMeta =
                              entry.type === 'Giữ nguyên liệu'
                                ? {
                                    cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                    icon: <Clock size={11} />,
                                  }
                                : entry.type === 'Xuất pha chế (FEFO)'
                                ? {
                                    cls: 'bg-blue-50 text-blue-800 border-blue-200',
                                    icon: <ArrowUpRight size={11} />,
                                  }
                                : entry.type === 'Nhập kho'
                                ? {
                                    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                                    icon: <ArrowDownToLine size={11} />,
                                  }
                                : entry.type === 'Hoàn giữ (Hủy đơn)'
                                ? {
                                    cls: 'bg-teal-50 text-teal-800 border-teal-200',
                                    icon: <RotateCcw size={11} />,
                                  }
                                : entry.type === 'Xuất hủy' ||
                                  entry.type === 'Xuất hủy (Hết hạn)' ||
                                  entry.type === 'Xuất hủy tự động (Hết hạn)'
                                ? {
                                    cls: 'bg-red-50 text-red-700 border-red-200',
                                    icon: <Trash2 size={11} />,
                                  }
                                : {
                                    cls: 'bg-purple-50 text-purple-800 border-purple-200',
                                    icon: <ClipboardCheck size={11} />,
                                  };

                            const hasLinkedVoucher =
                              Boolean(entry.voucherId) &&
                              visibleVouchers.some((v) => v.id === entry.voucherId);

                            return (
                              <tr
                                key={entry.id}
                                className="hover:bg-stone-50/90 dark:hover:bg-stone-700/20 transition-colors"
                              >
                                <td className="p-3 font-mono text-[11px] text-stone-500 whitespace-nowrap">
                                  {entry.timestamp}
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${badgeMeta.cls}`}
                                  >
                                    {badgeMeta.icon}
                                    {entry.type}
                                  </span>
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                  {hasLinkedVoucher && entry.voucherId ? (
                                    <button
                                      type="button"
                                      onClick={() => handleJumpToVoucher(entry.voucherId!)}
                                      className="px-2 py-0.5 rounded-md bg-[#7d6254]/10 hover:bg-[#7d6254]/20 text-[#7d6254] dark:text-[#d7b99b] font-mono font-bold text-[11px] transition"
                                      title="Mở chi tiết phiếu trong Sổ phiếu kho"
                                    >
                                      {entry.voucherId} →
                                    </button>
                                  ) : entry.orderId ? (
                                    <span className="px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-700 font-mono font-bold text-stone-700 dark:text-stone-200 text-[11px]">
                                      {entry.orderId}
                                    </span>
                                  ) : entry.voucherId ? (
                                    <span className="font-mono font-bold text-[#7d6254] text-[11px]">
                                      {entry.voucherId}
                                    </span>
                                  ) : (
                                    <span className="text-stone-300">—</span>
                                  )}
                                </td>
                                <td className="p-3 max-w-xs">
                                  <div className="font-bold text-stone-900 dark:text-stone-100">
                                    {entry.ingredientName}
                                  </div>
                                  {entry.note && (
                                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-1">
                                      {entry.note}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono whitespace-nowrap">
                                  {entry.deltaActual === 0 ? (
                                    <span className="text-stone-300 dark:text-stone-600">—</span>
                                  ) : (
                                    <div>
                                      <div
                                        className={`font-bold ${
                                          entry.deltaActual > 0
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }`}
                                      >
                                        {entry.deltaActual > 0
                                          ? `+${entry.deltaActual.toLocaleString('vi-VN')}`
                                          : entry.deltaActual.toLocaleString('vi-VN')}{' '}
                                        {entry.unit}
                                      </div>
                                      <div className="text-[10px] text-stone-400">
                                        {entry.actualBefore.toLocaleString('vi-VN')} →{' '}
                                        {entry.actualAfter.toLocaleString('vi-VN')}
                                      </div>
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono whitespace-nowrap">
                                  {entry.deltaReserved === 0 ? (
                                    <span className="text-stone-300 dark:text-stone-600">—</span>
                                  ) : (
                                    <div>
                                      <div
                                        className={`font-bold ${
                                          entry.deltaReserved > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-teal-600 dark:text-teal-400'
                                        }`}
                                      >
                                        {entry.deltaReserved > 0
                                          ? `+${entry.deltaReserved.toLocaleString('vi-VN')}`
                                          : entry.deltaReserved.toLocaleString('vi-VN')}{' '}
                                        {entry.unit}
                                      </div>
                                      <div className="text-[10px] text-stone-400">
                                        {entry.reservedBefore.toLocaleString('vi-VN')} →{' '}
                                        {entry.reservedAfter.toLocaleString('vi-VN')}
                                      </div>
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="text-stone-400">
                                      {entry.availableBefore.toLocaleString('vi-VN')}
                                    </span>
                                    <span className="text-stone-300">→</span>
                                    <span
                                      className={`font-black ${
                                        entry.deltaAvailable < 0
                                          ? 'text-red-600 dark:text-red-400'
                                          : entry.deltaAvailable > 0
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-stone-700 dark:text-stone-200'
                                      }`}
                                    >
                                      {entry.availableAfter.toLocaleString('vi-VN')} {entry.unit}
                                    </span>
                                    {entry.deltaAvailable !== 0 && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                          entry.deltaAvailable > 0
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-red-50 text-red-700'
                                        }`}
                                      >
                                        {entry.deltaAvailable > 0
                                          ? `+${entry.deltaAvailable.toLocaleString('vi-VN')}`
                                          : entry.deltaAvailable.toLocaleString('vi-VN')}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="p-3 font-medium text-stone-600 dark:text-stone-300 whitespace-nowrap">
                                  {entry.performer}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* CHẾ ĐỘ 2: THẺ KHO TỔNG HỢP THEO NGUYÊN LIỆU */
                <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-stone-50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                        <tr>
                          <th className="p-3 font-bold whitespace-nowrap">Nguyên liệu</th>
                          <th className="p-3 font-bold text-center whitespace-nowrap">Số bút toán</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Tổng tăng thực tế</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Tổng giảm thực tế</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Biến động ròng</th>
                          <th className="p-3 font-bold text-right whitespace-nowrap">Tồn hiện tại (TT / Giữ / KD)</th>
                          <th className="p-3 font-bold text-center whitespace-nowrap">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                        {ledgerByIngredient.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-10 text-center text-stone-400">
                              Chưa có dữ liệu tổng hợp theo nguyên liệu cho bộ lọc hiện tại.
                            </td>
                          </tr>
                        ) : (
                          ledgerByIngredient.map((row) => {
                            const curActual = getActualStock(row.ingredientId);
                            const curReserved = getReservedStock(row.ingredientId);
                            const curAvail = getAvailableStock(row.ingredientId);
                            const isLow = row.minThreshold > 0 && curAvail <= row.minThreshold;
                            return (
                              <tr
                                key={row.ingredientId}
                                className="hover:bg-stone-50/90 dark:hover:bg-stone-700/20"
                              >
                                <td className="p-3 min-w-[200px] whitespace-normal break-words">
                                  <div className="font-bold text-stone-900 dark:text-stone-100 flex flex-wrap items-center gap-2">
                                    <span>{row.ingredientName}</span>
                                    {isLow && (
                                      <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                                        Dưới mức tối thiểu
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-stone-400">
                                    {row.category} • Gần nhất: {row.lastTimestamp}
                                  </div>
                                </td>
                                <td className="p-3 text-center whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-700 font-mono tabular-nums font-bold text-stone-700 dark:text-stone-200">
                                    {row.entryCount}
                                  </span>
                                </td>
                                <td className="p-3 text-right font-mono tabular-nums font-bold text-emerald-600 whitespace-nowrap">
                                  {row.totalActualIn > 0
                                    ? `+${row.totalActualIn.toLocaleString('vi-VN')} ${row.unit}`
                                    : '—'}
                                </td>
                                <td className="p-3 text-right font-mono tabular-nums font-bold text-red-600 whitespace-nowrap">
                                  {row.totalActualOut > 0
                                    ? `-${row.totalActualOut.toLocaleString('vi-VN')} ${row.unit}`
                                    : '—'}
                                </td>
                                <td className="p-3 text-right font-mono tabular-nums font-black whitespace-nowrap">
                                  <span
                                    className={
                                      row.netActual > 0
                                        ? 'text-emerald-700'
                                        : row.netActual < 0
                                        ? 'text-red-700'
                                        : 'text-stone-400'
                                    }
                                  >
                                    {row.netActual > 0
                                      ? `+${row.netActual.toLocaleString('vi-VN')}`
                                      : row.netActual.toLocaleString('vi-VN')}{' '}
                                    {row.unit}
                                  </span>
                                </td>
                                <td className="p-3 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                                  <span className="font-bold text-stone-800 dark:text-stone-100">
                                    {curActual.toLocaleString('vi-VN')}
                                  </span>
                                  <span className="text-stone-300 mx-1">/</span>
                                  <span className="font-bold text-amber-600">
                                    {curReserved.toLocaleString('vi-VN')}
                                  </span>
                                  <span className="text-stone-300 mx-1">/</span>
                                  <span
                                    className={`font-black ${
                                      isLow ? 'text-red-600' : 'text-emerald-700'
                                    }`}
                                  >
                                    {curAvail.toLocaleString('vi-VN')} {row.unit}
                                  </span>
                                </td>
                                <td className="p-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLedgerIngredientFilter(row.ingredientId);
                                      setLedgerViewMode('journal');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#7d6254]/10 hover:bg-[#7d6254] text-[#7d6254] hover:text-white text-[11px] font-bold transition inline-flex items-center justify-center whitespace-nowrap shrink-0"
                                  >
                                    Xem bút toán →
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LÔ HÀNG THEO HẠN DÙNG (FEFO) & LỊCH SỬ ĐỢT NHẬP THEO NGÀY */}
          {activeTab === 'lots' && canViewWarehouse && (
            <div className="space-y-4">
              {/* Banner đỏ nổi bật khi có lô hết hạn đang chờ xuất hủy */}
              {expiredPendingLots.length > 0 && (
                <div className="rounded-2xl border-2 border-red-300 bg-gradient-to-r from-red-50 via-rose-50 to-red-50 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow">
                      <AlertTriangle size={20} />
                    </div>
                    <div>
                      <div className="text-sm font-black text-red-900 flex flex-wrap items-center gap-2">
                        <span>
                          Phát hiện {expiredPendingLots.length} lô nguyên liệu đã hết hạn đang chờ xuất hủy
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-mono font-bold">
                          Giá trị hao hụt ước tính: {expiredPendingTotalValue.toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                      <p className="text-xs text-red-800/90 mt-0.5">
                        Toàn bộ {expiredPendingLots.length} lô quá hạn đã được <strong>tự động khóa bán 100%</strong> khỏi POS Thu ngân, Phục vụ, QR Khách hàng và KDS. Vui lòng kiểm đếm thực tế và lập phiếu xuất hủy để hoàn tất thủ tục kho.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setLotFilter('expired')}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-red-100 text-red-700 border border-red-300 text-xs font-bold transition inline-flex items-center justify-center whitespace-nowrap shrink-0"
                    >
                      Lọc lô quá hạn ({expiredPendingLots.length})
                    </button>
                    {canScrapWarehouse && (
                      <button
                        type="button"
                        onClick={() =>
                          openExpiredDisposalModal(expiredPendingLots.map((x) => x.lot.id))
                        }
                        className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-md inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
                      >
                        <Trash2 size={14} />
                        Xuất hủy tất cả lô hết hạn ({expiredPendingLots.length} lô)
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
                  <button
                    type="button"
                    onClick={() => setLotFilter('all')}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition inline-flex items-center justify-center whitespace-nowrap shrink-0 ${
                      lotFilter === 'all'
                        ? 'bg-[#7d6254] text-white border-[#7d6254]'
                        : 'bg-white text-stone-700 border-stone-200'
                    }`}
                  >
                    Tất cả lô ({analyzedLots.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLotFilter('expired')}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                      lotFilter === 'expired'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-red-50 text-red-700 border-red-200'
                    }`}
                  >
                    <AlertTriangle size={13} /> Đã hết hạn ({expiredLotsCount}
                    {expiredPendingLots.length > 0 ? ` • ${expiredPendingLots.length} chờ hủy` : ''})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLotFilter('expiring')}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                      lotFilter === 'expiring'
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-orange-50 text-orange-800 border-orange-300'
                    }`}
                  >
                    <Clock size={13} /> Sắp hết hạn ≤ {expiryWarnDays} ngày ({expiringLotsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLotFilter('slow')}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                      lotFilter === 'slow'
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-purple-50 text-purple-800 border-purple-200'
                    }`}
                  >
                    Tồn lâu &gt;{slowMovingDays} ngày ({slowMovingLotsCount})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Bộ lọc ngày nhập kho */}
                  <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-stone-200">
                    <CalendarDays size={13} className="text-[#7d6254] shrink-0" />
                    <input
                      type="date"
                      value={importDateFilter}
                      onChange={(e) => setImportDateFilter(e.target.value)}
                      className="text-xs font-mono text-stone-700 bg-transparent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setImportDateFilter(getTodayISO())}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap shrink-0 ${
                        importDateFilter === getTodayISO()
                          ? 'bg-[#7d6254] text-white'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      Hôm nay
                    </button>
                    {importDateFilter && (
                      <button
                        type="button"
                        onClick={() => setImportDateFilter('')}
                        className="px-2 py-0.5 rounded text-[10px] font-bold bg-stone-100 text-stone-600 hover:bg-stone-200 whitespace-nowrap shrink-0"
                      >
                        Tất cả
                      </button>
                    )}
                  </div>

                  {canImportWarehouse && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDailyIceModal(true)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                      >
                        <Snowflake size={14} />
                        Nhập đá theo ca
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('receive')}
                        className="px-3 py-1.5 rounded-lg bg-[#7d6254] text-white font-bold inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                      >
                        <PlusCircle size={14} />
                        Nhập lô mới
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                      <tr>
                        <th className="p-3.5 font-bold whitespace-nowrap">Mã Lô</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Nguyên liệu</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Ngày nhập &amp; Ca/Đợt</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">SL nhập ban đầu</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Đã xuất</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Còn lại</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Hạn sử dụng / Phân loại (FEFO)</th>
                        <th className="p-3.5 font-bold whitespace-nowrap">Nhà cung cấp</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Đơn giá nhập</th>
                        <th className="p-3.5 font-bold text-center whitespace-nowrap">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredAnalyzedLots.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="p-8 text-center text-stone-400">
                            Không có lô hàng nào phù hợp với bộ lọc đang chọn.
                          </td>
                        </tr>
                      ) : (
                        filteredAnalyzedLots.map((item) => {
                          const {
                            lot,
                            isDailyConsumable,
                            daysLeft,
                            isExpired,
                            isExpiringSoon,
                            daysInStock,
                            remainingRatio,
                            isSlowMoving,
                          } = item;
                          const ing = ingredients.find((i) => i.id === lot.ingredientId);
                          const exportedQty = Math.max(0, lot.quantity - lot.remaining);
                          const isExpiredPending = isExpired && lot.remaining > 0;
                          const disposedQty =
                            lot.expiredDisposedQty || lot.expiredAutoScrappedQty || 0;
                          const isExpiredDisposed = isExpired && lot.remaining === 0 && disposedQty > 0;
                          const disposalVoucherId =
                            lot.disposedVoucherId || lot.expiredVoucherId;
                          const linkedDisposalVoucher = disposalVoucherId
                            ? stockVouchers.find((v) => v.id === disposalVoucherId)
                            : undefined;

                          return (
                            <tr
                              key={lot.id}
                              className={`transition-colors ${
                                isExpiredPending
                                  ? 'bg-red-50/80 hover:bg-red-50'
                                  : isExpiredDisposed
                                  ? 'bg-stone-50/70 opacity-75 hover:bg-stone-100/70'
                                  : lot.remaining === 0
                                  ? 'opacity-45 hover:bg-stone-50/80'
                                  : 'hover:bg-stone-50/80'
                              }`}
                            >
                              <td className="p-3.5 font-mono font-bold text-stone-700 whitespace-nowrap">
                                <div>{lot.id}</div>
                                {disposalVoucherId && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToVoucher(disposalVoucherId)}
                                    className="mt-0.5 text-[10px] font-mono font-bold text-[#7d6254] hover:underline whitespace-nowrap"
                                    title="Mở phiếu xuất hủy trong Sổ phiếu kho"
                                  >
                                    Phiếu: {disposalVoucherId} →
                                  </button>
                                )}
                              </td>
                              <td className="p-3.5 font-bold text-stone-900 min-w-[160px] whitespace-normal break-words">
                                {ing?.name || lot.ingredientId}
                              </td>
                              <td className="p-3.5 whitespace-nowrap">
                                <div className="font-mono font-semibold text-stone-700">{lot.receivedDate}</div>
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-semibold whitespace-nowrap">
                                  {lot.shiftLabel || 'Đợt nhập'}
                                </span>
                              </td>
                              <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                                <div>
                                  {lot.quantity.toLocaleString('vi-VN')} {ing?.unit}
                                </div>
                                {isDailyConsumable && ing?.unit === 'g' && (
                                  <div className="text-[10px] text-sky-700 font-semibold">
                                    ({formatKgEquiv(lot.quantity)})
                                  </div>
                                )}
                              </td>
                              <td className="p-3.5 text-right font-mono tabular-nums text-amber-700 font-semibold whitespace-nowrap">
                                <div>
                                  {exportedQty.toLocaleString('vi-VN')} {ing?.unit}
                                </div>
                                {disposedQty > 0 ? (
                                  <div className="text-[10px] font-bold text-stone-500">
                                    Đã hủy HSD: {disposedQty.toLocaleString('vi-VN')} {ing?.unit}
                                  </div>
                                ) : null}
                              </td>
                              <td
                                className={`p-3.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                  isExpiredPending
                                    ? 'text-red-600'
                                    : isExpiredDisposed
                                    ? 'text-stone-400'
                                    : 'text-emerald-600'
                                }`}
                              >
                                <div>
                                  {lot.remaining.toLocaleString('vi-VN')} {ing?.unit}
                                </div>
                                {isExpiredPending && (
                                  <div className="text-[10px] font-bold text-red-600">
                                    ≈ {Math.round(lot.remaining * lot.unitPrice).toLocaleString('vi-VN')} đ
                                  </div>
                                )}
                                {isDailyConsumable && ing?.unit === 'g' && (
                                  <div className="text-[10px] text-sky-700 font-semibold">
                                    ({formatKgEquiv(lot.remaining)})
                                  </div>
                                )}
                              </td>
                              <td className="p-3.5 min-w-[200px]">
                                {isDailyConsumable ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800 border border-sky-200 whitespace-nowrap shrink-0">
                                    <Snowflake size={11} /> Tiêu hao theo ca/ngày
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] whitespace-nowrap shrink-0 ${
                                        isExpiredPending
                                          ? 'bg-red-100 text-red-800 border border-red-200'
                                          : isExpiredDisposed
                                          ? 'bg-stone-200 text-stone-600 line-through'
                                          : isExpiringSoon
                                          ? 'bg-orange-100 text-orange-800 border border-orange-300'
                                          : 'bg-stone-100 text-stone-700'
                                      }`}
                                    >
                                      {lot.expiryDate || 'Không có hạn'}
                                    </span>
                                    {isExpiredPending && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-600 text-white whitespace-nowrap shrink-0">
                                        Hết hạn — Đã khóa bán (Chờ xuất hủy)
                                      </span>
                                    )}
                                    {isExpiredDisposed && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-stone-200 text-stone-700 border border-stone-300 whitespace-nowrap shrink-0">
                                        Đã xuất hủy
                                      </span>
                                    )}
                                    {isExpiringSoon && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500 text-white whitespace-nowrap shrink-0">
                                        {daysLeft === 0
                                          ? 'Sắp hết hạn (hôm nay)'
                                          : `Sắp hết hạn (còn ${daysLeft} ngày)`}
                                      </span>
                                    )}
                                    {isSlowMoving && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-300 whitespace-nowrap shrink-0">
                                        Tồn lâu ({daysInStock} ngày • {Math.round(remainingRatio * 100)}%)
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="p-3.5 text-stone-500 min-w-[150px] whitespace-normal break-words">{lot.supplierName || 'N/A'}</td>
                              <td className="p-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                                {lot.unitPrice.toLocaleString('vi-VN')} đ
                              </td>
                              <td className="p-3.5 text-center whitespace-nowrap">
                                {isExpiredPending ? (
                                  canScrapWarehouse ? (
                                    <button
                                      type="button"
                                      onClick={() => openExpiredDisposalModal([lot.id])}
                                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold shadow-sm inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
                                    >
                                      <Trash2 size={12} />
                                      Xuất hủy lô hết hạn
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-red-600 font-bold whitespace-nowrap">
                                      Chờ xuất hủy
                                    </span>
                                  )
                                ) : isExpiredDisposed ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="px-2 py-0.5 rounded bg-stone-200 text-stone-700 text-[10px] font-bold whitespace-nowrap shrink-0">
                                      Đã xuất hủy
                                    </span>
                                    {linkedDisposalVoucher && (
                                      <button
                                        type="button"
                                        onClick={() => setPrintDisposalVoucher(linkedDisposalVoucher)}
                                        className="text-[10px] font-bold text-[#7d6254] hover:underline inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                      >
                                        <Printer size={11} /> In biên bản
                                      </button>
                                    )}
                                  </div>
                                ) : lot.remaining > 0 ? (
                                  canScrapWarehouse ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScrapLotId(lot.id);
                                        setScrapQty(Math.min(100, lot.remaining));
                                        setScrapReason(
                                          isExpiringSoon
                                            ? 'Cận date / Hỏng bảo quản'
                                            : 'Hao hụt kiểm kê'
                                        );
                                        setScrapError(null);
                                      }}
                                      className="px-2.5 py-1 rounded bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold border border-red-200 transition inline-flex items-center justify-center whitespace-nowrap shrink-0"
                                    >
                                      Xuất hủy lô
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-stone-400 font-semibold whitespace-nowrap">
                                      Còn tồn
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[10px] text-stone-400 font-semibold whitespace-nowrap">Đã xuất hết</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal xuất hủy lô */}
              {scrapLotId &&
                (() => {
                  const targetLot = lots.find((l) => l.id === scrapLotId);
                  const targetIng = targetLot
                    ? ingredients.find((i) => i.id === targetLot.ingredientId)
                    : null;
                  return (
                    <div
                      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
                      onClick={() => {
                        setScrapLotId(null);
                        setScrapError(null);
                      }}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-stone-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-stone-200 dark:border-stone-700"
                      >
                        <div className="flex items-center gap-2 text-red-600 font-bold">
                          <Trash2 size={20} />
                          <span>Lập phiếu xuất hủy nguyên liệu</span>
                        </div>
                        <p className="text-xs text-stone-500">
                          Xuất hủy hao hụt hoặc hàng cận date/hỏng từ lô <strong>{scrapLotId}</strong>
                          {targetLot && (
                            <>
                              {' '}
                              — Còn trong lô:{' '}
                              <strong className="text-stone-800 dark:text-stone-200">
                                {targetLot.remaining.toLocaleString('vi-VN')} {targetIng?.unit || ''}
                              </strong>
                            </>
                          )}
                          .
                        </p>

                        <div className="space-y-3 text-xs">
                          <div>
                            <label className="block font-bold mb-1">
                              Số lượng hủy ({targetIng?.unit || 'đơn vị'}):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={targetLot?.remaining || undefined}
                              value={scrapQty}
                              onChange={(e) => {
                                setScrapQty(Number(e.target.value));
                                setScrapError(null);
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-bold mb-1">Lý do xuất hủy:</label>
                            <select
                              value={scrapReason}
                              onChange={(e) => setScrapReason(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent"
                            >
                              <option value="Hết hạn sử dụng">Hết hạn sử dụng</option>
                              <option value="Cận date / Hỏng bảo quản">Cận date / Hỏng bảo quản</option>
                              <option value="Bao bì rách / Nhiễm ẩm">Bao bì rách / Nhiễm ẩm</option>
                              <option value="Hao hụt kiểm kê">Hao hụt kiểm kê</option>
                            </select>
                          </div>
                        </div>

                        {scrapError && (
                          <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold flex items-center gap-2">
                            <AlertTriangle size={14} className="shrink-0" />
                            <span>{scrapError}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setScrapLotId(null);
                              setScrapError(null);
                            }}
                            className="px-4 py-2 rounded-lg bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-semibold"
                          >
                            Hủy bỏ
                          </button>
                          <button
                            type="button"
                            onClick={handleScrapSubmit}
                            className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 shadow"
                          >
                            Xác nhận xuất hủy
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
            </div>
          )}

          {/* TAB 3: NHẬP KHO (DROPDOWN NHÀ CUNG CẤP + THÊM NHANH NCC) */}
          {activeTab === 'receive' && canImportWarehouse && (
            <div className="max-w-2xl mx-auto bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 shadow-sm">
              <h3 className="text-lg font-bold font-heading text-stone-900 dark:text-stone-100 mb-4 flex items-center gap-2">
                <ArrowDownToLine className="text-[#7d6254]" size={20} />
                Lập phiếu nhập kho theo lô &amp; hạn sử dụng
              </h3>

              <form onSubmit={handleReceiveStock} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                    Chọn nguyên liệu:
                  </label>
                  <select
                    value={receiveIngId}
                    onChange={(e) => handleSelectReceiveIngredient(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 text-xs"
                  >
                    {ingredients.map((ing) => {
                      const liveActual = getActualStock(ing.id);
                      const liveAvail = getAvailableStock(ing.id);
                      return (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} ({ing.unit}) — Thực tế: {liveActual.toLocaleString('vi-VN')} | Khả dụng:{' '}
                          {liveAvail.toLocaleString('vi-VN')} {ing.unit}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {(() => {
                  const selIng = ingredients.find((i) => i.id === receiveIngId);
                  if (!selIng) return null;
                  const liveActual = getActualStock(selIng.id);
                  const liveReserved = getReservedStock(selIng.id);
                  const liveAvail = getAvailableStock(selIng.id);
                  const safeAdd = Math.max(0, Number(receiveQty) || 0);
                  const projectedAvail = liveAvail + safeAdd;
                  const affectedProducts = recipes
                    .filter((r) => (r.recipesBySize.M || []).some((it) => it.ingredientId === selIng.id))
                    .map((r) => {
                      const prod = products.find((p) => p.id === r.productId);
                      if (!prod) return null;
                      const currentMax = getProductMaxQty(prod.id, 'M', []).maxQty;
                      const mItems = r.recipesBySize.M || [];
                      let projectedMax = Infinity;
                      for (const it of mItems) {
                        if (it.quantity <= 0) continue;
                        const effAvail =
                          it.ingredientId === selIng.id
                            ? projectedAvail
                            : getAvailableStock(it.ingredientId);
                        projectedMax = Math.min(projectedMax, Math.floor(effAvail / it.quantity));
                      }
                      return {
                        id: prod.id,
                        name: prod.name,
                        currentMax,
                        projectedMax: projectedMax === Infinity ? 0 : projectedMax,
                      };
                    })
                    .filter(Boolean) as {
                    id: string;
                    name: string;
                    currentMax: number;
                    projectedMax: number;
                  }[];

                  return (
                    <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/50 border border-stone-200 dark:border-stone-700 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-stone-700 dark:text-stone-200">
                          Tồn kho hiện tại &amp; Dự kiến sau khi CHT duyệt:
                        </span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          Thực tế: {liveActual.toLocaleString('vi-VN')} →{' '}
                          {(liveActual + safeAdd).toLocaleString('vi-VN')} {selIng.unit}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          Đang giữ cho đơn:{' '}
                          <strong className="text-amber-600">
                            {liveReserved.toLocaleString('vi-VN')} {selIng.unit}
                          </strong>
                        </span>
                        <span>
                          Khả dụng:{' '}
                          <strong>
                            {liveAvail.toLocaleString('vi-VN')} → {projectedAvail.toLocaleString('vi-VN')}{' '}
                            {selIng.unit}
                          </strong>
                        </span>
                      </div>
                      {affectedProducts.length > 0 && (
                        <div className="pt-1.5 border-t border-stone-200/80 dark:border-stone-700/80">
                          <div className="text-[10px] font-bold text-stone-500 mb-1">
                            Khả năng đáp ứng sản phẩm sử dụng nguyên liệu này ({affectedProducts.length} món):
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {affectedProducts.map((ap) => (
                              <span
                                key={ap.id}
                                className="px-2 py-0.5 rounded bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[10px] font-semibold text-stone-700 dark:text-stone-200"
                              >
                                {ap.name}: <span className="font-mono">{ap.currentMax}</span> →{' '}
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {ap.projectedMax}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Số lượng nhập:
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={receiveQty}
                      onChange={(e) => setReceiveQty(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 font-mono text-xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Đơn giá nhập (đ/đơn vị):
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={receivePrice}
                      onChange={(e) => setReceivePrice(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 font-mono text-xs"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">
                      Hạn sử dụng:
                    </label>
                    {ingredients.find((i) => i.id === receiveIngId)?.isDailyConsumable ? (
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1">
                          <Snowflake size={13} /> Tiêu hao theo ca/ngày (không dùng HSD)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDailyIceModal(true)}
                          className="underline font-bold shrink-0"
                        >
                          Nhập nhanh theo kg
                        </button>
                      </div>
                    ) : (
                      <input
                        type="date"
                        value={receiveExpiry}
                        onChange={(e) => setReceiveExpiry(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-stone-700 mb-1">
                      Ca / Đợt nhập kho:
                    </label>
                    <select
                      value={receiveShiftLabel}
                      onChange={(e) => setReceiveShiftLabel(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                    >
                      <option value="Ca Sáng">Ca Sáng</option>
                      <option value="Ca Chiều">Ca Chiều</option>
                      <option value="Ca Tối">Ca Tối</option>
                      <option value="Bổ sung giữa ca">Bổ sung giữa ca</option>
                      <option value="Nhập kho định kỳ">Nhập kho định kỳ</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-stone-700">
                        Nhà cung cấp:
                      </label>
                      <button
                        type="button"
                        onClick={() => openAddSupplierModal(true)}
                        className="text-[11px] font-bold text-[#7d6254] hover:underline flex items-center gap-0.5"
                      >
                        <PlusCircle size={12} /> Thêm nhanh NCC
                      </button>
                    </div>
                    <select
                      value={receiveSupplierId}
                      onChange={(e) => setReceiveSupplierId(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                      required
                    >
                      {suppliers.length === 0 && <option value="">-- Chưa có nhà cung cấp --</option>}
                      {suppliers.map((sup) => {
                        const isMatched = sup.suppliedIngredientIds?.includes(receiveIngId);
                        return (
                          <option key={sup.id} value={sup.id}>
                            {isMatched ? '★ ' : ''}
                            {sup.name} ({sup.phone})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-stone-700 dark:text-stone-200">
                      Tổng chi phí lô nhập:
                    </div>
                    <div className="text-[10px] text-stone-500">
                      Số lượng ({receiveQty.toLocaleString('vi-VN')}) × Giá nhập ({receivePrice.toLocaleString('vi-VN')} đ)
                    </div>
                  </div>
                  <div className="text-base font-black font-mono text-[#7d6254] dark:text-amber-300">
                    {Math.max(0, receiveQty * receivePrice).toLocaleString('vi-VN')} đ
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-200 dark:border-stone-700 flex flex-wrap justify-end gap-2">
                  {!isManagerOrAdmin ? (
                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-xl bg-[#7d6254] text-white font-bold text-xs hover:bg-[#685145] shadow transition flex items-center gap-1.5"
                    >
                      <ClipboardCheck size={15} />
                      Lập phiếu nhập kho &amp; Gửi Cửa hàng trưởng phê duyệt
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleRequestImportApproval}
                        className="px-4 py-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold text-xs hover:bg-amber-200 transition"
                      >
                        Tạo phiếu Chờ duyệt
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-xl bg-[#7d6254] text-white font-bold text-xs hover:bg-[#685145] shadow transition"
                      >
                        Duyệt &amp; Nhập kho trực tiếp (Quyền Quản lý)
                      </button>
                    </>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* TAB 3B: QUẢN LÝ NHÀ CUNG CẤP (UC-12 S-2) */}
          {activeTab === 'suppliers' && canViewSuppliers && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative min-w-[260px]">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Tìm tên, SĐT, email hoặc địa chỉ NCC..."
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs focus:ring-2 focus:ring-[#7d6254]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => openAddSupplierModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition"
                >
                  <PlusCircle size={15} /> Thêm nhà cung cấp mới
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSuppliers.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-stone-400 bg-white dark:bg-stone-800 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 text-xs">
                    Không tìm thấy nhà cung cấp phù hợp.
                  </div>
                ) : (
                  filteredSuppliers.map((sup) => (
                    <div
                      key={sup.id}
                      className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300">
                                {sup.code || sup.id}
                              </span>
                            </div>
                            <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100 mt-1">
                              {sup.name}
                            </h4>
                            {sup.contactPerson && (
                              <p className="text-[11px] text-stone-500">
                                Liên hệ: <strong className="text-stone-700 dark:text-stone-300">{sup.contactPerson}</strong>
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditSupplierModal(sup)}
                              className="p-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 transition"
                              title="Chỉnh sửa nhà cung cấp"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSupplierId(sup.id)}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 transition"
                              title="Xóa nhà cung cấp"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1 text-[11px] text-stone-600 dark:text-stone-300">
                          <div className="flex items-center gap-1.5">
                            <Phone size={12} className="text-[#7d6254] shrink-0" />
                            <span className="font-mono">{sup.phone}</span>
                          </div>
                          {sup.email && (
                            <div className="flex items-center gap-1.5">
                              <Mail size={12} className="text-[#7d6254] shrink-0" />
                              <span className="truncate">{sup.email}</span>
                            </div>
                          )}
                          {sup.address && (
                            <div className="flex items-start gap-1.5">
                              <MapPin size={12} className="text-[#7d6254] shrink-0 mt-0.5" />
                              <span>{sup.address}</span>
                            </div>
                          )}
                        </div>

                        {sup.suppliedIngredientIds && sup.suppliedIngredientIds.length > 0 && (
                          <div className="pt-2 border-t border-stone-100 dark:border-stone-700">
                            <div className="text-[10px] font-bold text-stone-400 mb-1">
                              Nguyên liệu cung cấp ({sup.suppliedIngredientIds.length}):
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {sup.suppliedIngredientIds.slice(0, 6).map((ingId) => {
                                const ing = ingredients.find((i) => i.id === ingId);
                                return (
                                  <span
                                    key={ingId}
                                    className="px-1.5 py-0.5 rounded bg-[#f6eee6] dark:bg-stone-700 text-[#5c4539] dark:text-stone-200 text-[10px] font-semibold"
                                  >
                                    {ing?.name || ingId}
                                  </span>
                                );
                              })}
                              {sup.suppliedIngredientIds.length > 6 && (
                                <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-700 text-stone-500 text-[10px] font-semibold">
                                  +{sup.suppliedIngredientIds.length - 6} khác
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {confirmDeleteSupplierId === sup.id ? (
                        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-red-700 dark:text-red-300">Xác nhận xóa NCC này?</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSupplierId(null)}
                              className="px-2 py-1 rounded bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-semibold"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteSupplier(sup.id)}
                              className="px-2 py-1 rounded bg-red-600 text-white font-bold"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReceiveSupplierId(sup.id);
                            if (sup.suppliedIngredientIds && sup.suppliedIngredientIds.length > 0) {
                              handleSelectReceiveIngredient(sup.suppliedIngredientIds[0]);
                              setReceiveSupplierId(sup.id);
                            }
                            setActiveTab('receive');
                          }}
                          className="w-full py-1.5 rounded-xl bg-stone-100 dark:bg-stone-700/70 hover:bg-[#7d6254] hover:text-white text-stone-700 dark:text-stone-200 text-[11px] font-bold transition flex items-center justify-center gap-1"
                        >
                          <ArrowDownToLine size={12} /> Lập phiếu nhập từ NCC này
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SỔ PHIẾU XUẤT / NHẬP / HỦY / KIỂM KÊ KHO KHOA HỌC */}
          {activeTab === 'vouchers' && canViewWarehouse && (
            <div className="space-y-4">
              {/* 4 KPI Cards tổng quan Sổ phiếu kho */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-stone-500 dark:text-stone-400">
                    <span>Tổng số phiếu kho</span>
                    <FileText size={15} className="text-[#7d6254]" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black font-mono text-stone-900 dark:text-stone-100">
                      {voucherStats.filteredCount.toLocaleString('vi-VN')}
                    </span>
                    {hasActiveVoucherFilters && (
                      <span className="text-xs text-stone-400 font-mono">
                        / {voucherStats.totalCount} tổng
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Bấm vào dòng phiếu để xem chi tiết lô FEFO
                  </div>
                </div>

                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-800/40 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Giá trị nhập kho đã duyệt</span>
                    <ArrowDownToLine size={15} className="text-emerald-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300">
                    {Math.round(voucherStats.approvedImportCost).toLocaleString('vi-VN')} đ
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Gồm <strong className="text-emerald-700">{voucherStats.approvedImportCount}</strong> phiếu nhập đã cộng kho
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setVoucherStatusFilter((prev) => (prev === 'Chờ duyệt' ? 'ALL' : 'Chờ duyệt'))
                  }
                  className={`text-left rounded-2xl p-4 border shadow-sm transition ${
                    voucherStatusFilter === 'Chờ duyệt'
                      ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-400 ring-2 ring-amber-300/60'
                      : voucherStats.pendingCount > 0
                      ? 'bg-amber-50/50 dark:bg-stone-800 border-amber-200 hover:border-amber-400'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <span>Phiếu chờ CHT duyệt</span>
                    <Clock size={15} className="text-amber-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-amber-700 dark:text-amber-300">
                    {voucherStats.pendingCount}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    {voucherStatusFilter === 'Chờ duyệt'
                      ? 'Đang lọc phiếu chờ duyệt • Bấm để hiện tất cả'
                      : 'Bấm nhanh để lọc phiếu chờ duyệt'}
                  </div>
                </button>

                <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-blue-200/80 dark:border-blue-800/40 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-700 dark:text-blue-400">
                    <span>Xuất FEFO • Hủy • Kiểm kê</span>
                    <ClipboardCheck size={15} className="text-blue-600" />
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono text-blue-700 dark:text-blue-300">
                    {(voucherStats.exportCount + voucherStats.scrapCount + voucherStats.auditCount).toLocaleString(
                      'vi-VN'
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-stone-500">
                    Xuất ({voucherStats.exportCount}) • Hủy ({voucherStats.scrapCount}) • Kiểm kê ({voucherStats.auditCount})
                  </div>
                </div>
              </div>

              {/* Bộ lọc đa chiều Sổ phiếu kho */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 border border-stone-200 dark:border-stone-700 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider mr-1 inline-flex items-center gap-1">
                      <Filter size={12} /> Loại phiếu:
                    </span>
                    {(
                      [
                        { key: 'ALL', label: 'Tất cả' },
                        { key: 'Nhập kho', label: 'Nhập kho' },
                        { key: 'Xuất theo công thức', label: 'Xuất công thức' },
                        { key: 'Hủy nguyên liệu', label: 'Hủy nguyên liệu' },
                        { key: 'Kiểm kê điều chỉnh', label: 'Kiểm kê điều chỉnh' },
                      ] as const
                    ).map((t) => {
                      const active = voucherTypeFilter === t.key;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setVoucherTypeFilter(t.key)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 border ${
                            active
                              ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-sm'
                              : 'bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          <span>{t.label}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-stone-200/80 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {voucherTypeCounts[t.key] || 0}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportVouchersCsv}
                    disabled={filteredVouchers.length === 0}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Download size={13} />
                    Xuất CSV
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      type="text"
                      value={voucherSearch}
                      onChange={(e) => setVoucherSearch(e.target.value)}
                      placeholder="Tìm mã phiếu, nhà cung cấp, nguyên liệu, người lập, diễn giải..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 text-xs focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30 focus:border-[#7d6254]"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <select
                      value={voucherStatusFilter}
                      onChange={(e) => setVoucherStatusFilter(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30 focus:border-[#7d6254]"
                    >
                      <option value="ALL">Tất cả trạng thái</option>
                      <option value="Đã nhập">✓ Đã duyệt &amp; Nhập kho</option>
                      <option value="Chờ duyệt">⏳ Chờ CHT duyệt</option>
                      <option value="Đã xuất">Đã xuất kho</option>
                      <option value="Đã xuất hủy">🗑️ Đã xuất hủy</option>
                      <option value="Đã hoàn kho">Đã hoàn kho</option>
                      <option value="Từ chối">✕ CHT từ chối</option>
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <input
                      type="date"
                      value={voucherDateFilter}
                      onChange={(e) => setVoucherDateFilter(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-900/40 text-xs font-mono text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#7d6254]/30 focus:border-[#7d6254]"
                      aria-label="Lọc theo ngày lập phiếu"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    {hasActiveVoucherFilters && (
                      <button
                        type="button"
                        onClick={handleResetVoucherFilters}
                        className="w-full px-2.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1"
                        title="Xóa toàn bộ bộ lọc"
                      >
                        <RotateCcw size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Bảng Sổ phiếu kho có mở rộng chi tiết dòng & lô FEFO */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-900/60 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3 w-8"></th>
                        <th className="p-3 font-bold whitespace-nowrap">Mã Phiếu</th>
                        <th className="p-3 font-bold whitespace-nowrap">Loại phiếu</th>
                        <th className="p-3 font-bold whitespace-nowrap">Ngày &amp; Giờ</th>
                        <th className="p-3 font-bold">Đối tác / Người lập</th>
                        <th className="p-3 font-bold">Tóm tắt nguyên liệu &amp; Diễn giải</th>
                        <th className="p-3 font-bold text-right whitespace-nowrap">Tổng chi phí</th>
                        <th className="p-3 font-bold text-center whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                      {filteredVouchers.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-10 text-center text-stone-400">
                            <div className="flex flex-col items-center gap-2">
                              <FileText size={28} className="text-stone-300" />
                              <p className="font-semibold text-stone-500">
                                Không tìm thấy phiếu kho nào phù hợp bộ lọc.
                              </p>
                              {hasActiveVoucherFilters && (
                                <button
                                  type="button"
                                  onClick={handleResetVoucherFilters}
                                  className="mt-1 px-3 py-1.5 rounded-lg bg-[#7d6254] text-white text-xs font-bold"
                                >
                                  Đặt lại bộ lọc
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredVouchers.map((v) => {
                          const isHighlighted = highlightedVoucherId === v.id;
                          const isExpanded = expandedVoucherId === v.id;
                          const voucherCost = getVoucherCost(v, lots);
                          return (
                            <React.Fragment key={v.id}>
                              <tr
                                id={`warehouse-voucher-${v.id}`}
                                onClick={() => setExpandedVoucherId(isExpanded ? null : v.id)}
                                className={`cursor-pointer transition-colors ${
                                  isHighlighted
                                    ? 'bg-amber-100/90 dark:bg-amber-900/40 ring-2 ring-inset ring-amber-500'
                                    : isExpanded
                                    ? 'bg-[#f7f2ec] dark:bg-stone-700/40'
                                    : 'hover:bg-stone-50/90 dark:hover:bg-stone-700/20'
                                }`}
                              >
                                <td className="p-3 text-stone-400">
                                  {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                </td>
                                <td className="p-3 font-mono font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                                  <div>{v.id}</div>
                                  <div className="text-[10px] font-normal text-stone-400">
                                    {getVoucherBranchId(v)}
                                    {v.referenceOrder ? ` • ${v.referenceOrder}` : ''}
                                  </div>
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                                      v.type === 'Xuất theo công thức'
                                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                                        : v.type === 'Nhập kho'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : v.type === 'Hủy nguyên liệu'
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-purple-50 text-purple-800 border-purple-200'
                                    }`}
                                  >
                                    {v.type}
                                  </span>
                                </td>
                                <td className="p-3 text-stone-600 dark:text-stone-300 font-mono whitespace-nowrap">
                                  <div className="font-semibold">{formatISODateVN(v.date)}</div>
                                  <div className="text-[10px] text-stone-400">{v.timestamp}</div>
                                </td>
                                <td className="p-3">
                                  <div className="font-semibold text-stone-800 dark:text-stone-100">
                                    {v.performer}
                                  </div>
                                  {v.supplierName && (
                                    <div className="text-[11px] text-[#7d6254] dark:text-[#d7b99b] font-medium flex items-center gap-1 mt-0.5">
                                      <Building2 size={11} />
                                      {v.supplierName}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 max-w-sm text-stone-700 dark:text-stone-300">
                                  <div className="font-medium line-clamp-1">{v.reason || '—'}</div>
                                  {v.lines && v.lines.length > 0 && (
                                    <div className="text-[11px] text-stone-400 mt-0.5 line-clamp-1">
                                      <span className="font-semibold text-stone-500">
                                        {v.lines.length} dòng:
                                      </span>{' '}
                                      {v.lines.map((l, i) => {
                                        const ing = ingredients.find((x) => x.id === l.ingredientId);
                                        return (
                                          <span key={i} className="inline-block mr-2">
                                            {ing?.name || l.ingredientId} ({l.quantity.toLocaleString('vi-VN')}{' '}
                                            {ing?.unit})
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                                  {v.type === 'Nhập kho' && voucherCost > 0 ? (
                                    `${Math.round(voucherCost).toLocaleString('vi-VN')} đ`
                                  ) : v.type === 'Hủy nguyên liệu' && voucherCost > 0 ? (
                                    <div>
                                      <div className="text-red-600">
                                        -{Math.round(voucherCost).toLocaleString('vi-VN')} đ
                                      </div>
                                      <div className="text-[10px] font-normal text-red-500">Hao hụt hủy</div>
                                    </div>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="p-3 text-center whitespace-nowrap">
                                  <div className="flex flex-col items-center gap-1">
                                    <span
                                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                                        v.status === 'Chờ duyệt'
                                          ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                                          : v.status === 'Từ chối'
                                          ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-200'
                                          : v.status === 'Đã xuất hủy'
                                          ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-200 border border-rose-300'
                                          : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
                                      }`}
                                    >
                                      {v.status === 'Chờ duyệt'
                                        ? v.type === 'Kiểm kê điều chỉnh'
                                          ? '⏳ Chờ CHT duyệt điều chỉnh'
                                          : '⏳ Chờ CHT duyệt'
                                        : v.status === 'Đã nhập'
                                        ? '✓ Đã duyệt & Nhập kho'
                                        : v.status === 'Từ chối'
                                        ? '✕ CHT từ chối'
                                        : v.status}
                                    </span>
                                    {(v.type === 'Hủy nguyên liệu' || v.id.startsWith('XK-HUY-')) && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setPrintDisposalVoucher(v);
                                        }}
                                        className="px-2 py-0.5 rounded-md bg-[#7d6254] hover:bg-[#685145] text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-xs transition"
                                      >
                                        <Printer size={11} />
                                        In biên bản xuất hủy
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>

                              {/* Chi tiết mở rộng từng dòng nguyên liệu & lô FEFO */}
                              {isExpanded && (
                                <tr className="bg-stone-50/90 dark:bg-stone-900/40">
                                  <td colSpan={8} className="p-4 border-t border-stone-200/70 dark:border-stone-700">
                                    <div className="space-y-3">
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div className="space-y-0.5">
                                          <div className="font-bold text-stone-800 dark:text-stone-100">
                                            Chi tiết chứng từ {v.id} — {v.type}
                                          </div>
                                          <div className="text-stone-500">
                                            Diễn giải đầy đủ: <span className="text-stone-700 dark:text-stone-200">{v.reason || 'Không có ghi chú'}</span>
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {(v.type === 'Hủy nguyên liệu' || v.id.startsWith('XK-HUY-')) && (
                                            <button
                                              type="button"
                                              onClick={() => setPrintDisposalVoucher(v)}
                                              className="px-3 py-1.5 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition"
                                            >
                                              <Printer size={13} />
                                              In biên bản xuất hủy
                                            </button>
                                          )}
                                          {v.referenceOrder && (
                                            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-[11px] font-bold text-[#7d6254]">
                                              Đơn tham chiếu: {v.referenceOrder}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {v.lines && v.lines.length > 0 ? (
                                        <div className="w-full overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800">
                                          <table className="w-full text-left text-[11px]">
                                            <thead className="bg-stone-100/80 dark:bg-stone-900/60 text-stone-600 dark:text-stone-300">
                                              <tr>
                                                <th className="p-2.5 font-bold w-10 whitespace-nowrap">#</th>
                                                <th className="p-2.5 font-bold whitespace-nowrap">Nguyên liệu</th>
                                                <th className="p-2.5 font-bold text-right whitespace-nowrap">Số lượng</th>
                                                <th className="p-2.5 font-bold text-right whitespace-nowrap">Đơn giá</th>
                                                <th className="p-2.5 font-bold text-right whitespace-nowrap">Thành tiền</th>
                                                <th className="p-2.5 font-bold whitespace-nowrap">Truy xuất Lô (FEFO)</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                                              {v.lines.map((line, idx) => {
                                                const ing = ingredients.find((x) => x.id === line.ingredientId);
                                                const lineTotal =
                                                  line.unitPrice !== undefined
                                                    ? Math.round(line.unitPrice * line.quantity)
                                                    : null;
                                                return (
                                                  <tr key={idx}>
                                                    <td className="p-2.5 font-mono text-stone-400 whitespace-nowrap">{idx + 1}</td>
                                                    <td className="p-2.5 font-bold text-stone-800 dark:text-stone-100 min-w-[160px] whitespace-normal break-words">
                                                      {ing?.name || line.ingredientId}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                                                      {line.quantity.toLocaleString('vi-VN')} {ing?.unit || ''}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums text-stone-600 whitespace-nowrap">
                                                      {line.unitPrice !== undefined
                                                        ? `${line.unitPrice.toLocaleString('vi-VN')} đ/${ing?.unit || ''}`
                                                        : '—'}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono tabular-nums font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                                                      {lineTotal !== null
                                                        ? `${lineTotal.toLocaleString('vi-VN')} đ`
                                                        : '—'}
                                                    </td>
                                                    <td className="p-2.5">
                                                      {line.lotsUsed && line.lotsUsed.length > 0 ? (
                                                        <div className="flex flex-wrap gap-1">
                                                          {line.lotsUsed.map((lu, li) => (
                                                            <span
                                                              key={li}
                                                              className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-700 font-mono text-[10px] font-semibold text-stone-700 dark:text-stone-200 whitespace-nowrap"
                                                            >
                                                              {lu.lotId}: {lu.quantity.toLocaleString('vi-VN')}{' '}
                                                              {ing?.unit || ''}
                                                            </span>
                                                          ))}
                                                        </div>
                                                      ) : (
                                                        <span className="text-stone-400 whitespace-nowrap">Chưa gắn lô</span>
                                                      )}
                                                    </td>
                                                  </tr>
                                                );
                                              })}
                                            </tbody>
                                          </table>
                                        </div>
                                      ) : (
                                        <div className="text-xs text-stone-400 italic">
                                          Phiếu không có dòng nguyên liệu chi tiết.
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                    {filteredVouchers.length > 0 && (
                      <tfoot className="bg-stone-50 dark:bg-stone-900/60 border-t border-stone-200 dark:border-stone-700 text-xs font-bold">
                        <tr>
                          <td colSpan={6} className="p-3 text-stone-600 dark:text-stone-300">
                            Hiển thị {filteredVouchers.length} / {visibleVouchers.length} phiếu kho
                          </td>
                          <td className="p-3 text-right font-mono text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            {voucherStats.filteredImportCost > 0
                              ? `${Math.round(voucherStats.filteredImportCost).toLocaleString('vi-VN')} đ`
                              : '—'}
                          </td>
                          <td className="p-3 text-center text-[11px] text-stone-400 font-normal">
                            Tổng nhập theo bộ lọc
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: KIỂM KÊ ĐỊNH KỲ (UC-12 E-3: LUỒNG DUYỆT CHÊNH LỆCH) */}
          {activeTab === 'audit' && canAuditWarehouse && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <h3 className="font-bold text-stone-900 dark:text-stone-100">
                      Bảng Kiểm kê thực tế định kỳ
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Đang có{' '}
                      <strong className={auditDiffSummary.length > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                        {auditDiffSummary.length}
                      </strong>{' '}
                      nguyên liệu chênh lệch so với tồn hệ thống.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleResetAuditToSystem}
                      className="px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold text-xs hover:bg-stone-200 transition inline-flex items-center justify-center whitespace-nowrap shrink-0"
                    >
                      Đồng bộ tồn hệ thống
                    </button>
                    <button
                      type="button"
                      onClick={handleAuditSubmit}
                      className="px-5 py-2.5 rounded-xl bg-[#7d6254] text-white font-bold text-xs hover:bg-[#685145] transition inline-flex items-center justify-center gap-1.5 shadow whitespace-nowrap shrink-0"
                    >
                      <Check size={16} />
                      {!isManagerOrAdmin
                        ? 'Gửi phiếu kiểm kê chờ CHT duyệt'
                        : 'Chốt kiểm kê & Cân bằng kho'}
                    </button>
                  </div>
                </div>

                {/* Lý do chênh lệch kiểm kê (Bắt buộc với Nhân viên kho khi có chênh lệch) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-2 border-t border-stone-100 dark:border-stone-700">
                  <div className="md:col-span-2 min-w-0">
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Lý do chênh lệch kiểm kê {!isManagerOrAdmin && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      value={auditReason}
                      onChange={(e) => setAuditReason(e.target.value)}
                      placeholder={
                        !isManagerOrAdmin
                          ? 'Nhập lý do chênh lệch (VD: Hao hụt pha chế, đổ vỡ, sai sót nhập liệu) để gửi CHT duyệt...'
                          : 'Ghi chú lý do điều chỉnh kiểm kê (không bắt buộc với Quản lý)...'
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-xs"
                    />
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    {!isManagerOrAdmin
                      ? 'Phiếu có chênh lệch sẽ chuyển sang trạng thái Chờ duyệt — tồn kho chỉ điều chỉnh sau khi Cửa hàng trưởng duyệt.'
                      : 'Với quyền Quản lý, kết quả kiểm kê sẽ được áp dụng điều chỉnh trực tiếp vào các lô tồn kho.'}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-sm overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 border-b border-stone-200 dark:border-stone-700">
                      <tr>
                        <th className="p-3.5 font-bold whitespace-nowrap">Nguyên liệu</th>
                        <th className="p-3.5 font-bold text-center whitespace-nowrap">ĐVT</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Tồn hệ thống</th>
                        <th className="p-3.5 font-bold text-right w-40 whitespace-nowrap">Thực tế đếm</th>
                        <th className="p-3.5 font-bold text-right whitespace-nowrap">Chênh lệch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-700/50">
                      {ingredients.map((ing) => {
                        const currentSystem = getActualStock(ing.id);
                        const counted = auditCounts[ing.id] ?? currentSystem;
                        const diff = counted - currentSystem;

                        return (
                          <tr key={ing.id} className="hover:bg-stone-50/80 dark:hover:bg-stone-700/20">
                            <td className="p-3.5 font-bold text-stone-900 dark:text-stone-100 min-w-[180px] whitespace-normal break-words">
                              {ing.name}
                            </td>
                            <td className="p-3.5 text-center text-stone-500 whitespace-nowrap">{ing.unit}</td>
                            <td className="p-3.5 text-right font-mono tabular-nums font-bold text-stone-700 dark:text-stone-300 whitespace-nowrap">
                              {currentSystem.toLocaleString('vi-VN')}
                            </td>
                            <td className="p-3.5 text-right whitespace-nowrap">
                              <input
                                type="number"
                                min={0}
                                value={counted}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value));
                                  setEditedAuditIds((prev) => ({ ...prev, [ing.id]: true }));
                                  setAuditCounts((prev) => ({
                                    ...prev,
                                    [ing.id]: val,
                                  }));
                                }}
                                className="w-32 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 font-mono tabular-nums text-right text-xs"
                              />
                            </td>
                            <td className="p-3.5 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                              {diff === 0 ? (
                                <span className="text-stone-400">0</span>
                              ) : diff > 0 ? (
                                <span className="text-emerald-600">
                                  +{diff.toLocaleString('vi-VN')} (Thừa)
                                </span>
                              ) : (
                                <span className="text-red-600">
                                  {diff.toLocaleString('vi-VN')} (Thiếu)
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
        </motion.div>
      </AnimatePresence>

      {/* Modal Thêm / Sửa Nhà cung cấp (UC-12 S-2) */}
      {showSupplierModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden"
          onClick={() => setShowSupplierModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-700"
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <div className="flex items-center gap-2 text-[#7d6254] dark:text-[#c4a482]">
                <Building2 size={20} />
                <h3 className="font-bold text-base">
                  {editingSupplierId ? 'Cập nhật Nhà cung cấp' : 'Thêm Nhà cung cấp mới'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSupplierModal(false)}
                className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  Tên nhà cung cấp <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="VD: Công ty TNHH Nguyên Liệu Cà Phê Tây Nguyên"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">
                    Số điện thoại <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="090x.xxx.xxx"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Email liên hệ</label>
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) => setSupplierForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="sales@nhacungcap.vn"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Người đại diện / Liên hệ</label>
                  <input
                    type="text"
                    value={supplierForm.contactPerson}
                    onChange={(e) => setSupplierForm((p) => ({ ...p, contactPerson: e.target.value }))}
                    placeholder="Nguyễn Văn A"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Địa chỉ</label>
                  <input
                    type="text"
                    value={supplierForm.address}
                    onChange={(e) => setSupplierForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Quận / Huyện, Tỉnh / Thành phố"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Nguyên liệu cung cấp ({supplierForm.suppliedIngredientIds.length} đã chọn):
                </label>
                <div className="max-h-40 overflow-y-auto p-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900/50 grid grid-cols-2 gap-1.5">
                  {ingredients.map((ing) => {
                    const checked = supplierForm.suppliedIngredientIds.includes(ing.id);
                    return (
                      <label
                        key={ing.id}
                        className="flex items-center gap-1.5 text-[11px] cursor-pointer hover:text-[#7d6254]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSupplierForm((prev) => ({
                              ...prev,
                              suppliedIngredientIds: checked
                                ? prev.suppliedIngredientIds.filter((x) => x !== ing.id)
                                : [...prev.suppliedIngredientIds, ing.id],
                            }));
                          }}
                          className="rounded accent-[#7d6254]"
                        />
                        <span className="truncate">{ing.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => setShowSupplierModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white font-bold shadow"
                >
                  {editingSupplierId ? 'Lưu cập nhật' : 'Thêm nhà cung cấp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xem trước / Xuất Excel / In Báo cáo kho tổng hợp (UC-12) */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:static print:bg-white print:p-0"
          onClick={() => setShowReportModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-stone-200 dark:border-stone-700 print:max-h-none print:shadow-none print:border-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-700 pb-3 print:border-stone-400">
              <div>
                <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                  BÁO CÁO TỔNG HỢP KHO HÀNG — NOPITA COFFEE ({myBranchId})
                </h3>
                <p className="text-xs text-stone-500">
                  Ngày lập: {new Date().toLocaleString('vi-VN')} • Người lập:{' '}
                  {currentUser?.name || 'Nhân viên kho'}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Download size={14} /> Tải Excel (.xls)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Printer size={14} /> In báo cáo
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="p-2 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* 1. Tồn kho 3 cột */}
            <div className="space-y-2">
              <h4 className="font-bold text-sm text-[#7d6254]">
                1. Tồn kho nguyên liệu 3 cột ({reportData.stockRows.length} mặt hàng)
              </h4>
              <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-stone-50 dark:bg-stone-800">
                    <tr>
                      <th className="p-2 font-bold">Nguyên liệu</th>
                      <th className="p-2 font-bold text-center">ĐVT</th>
                      <th className="p-2 font-bold text-right">Tồn thực tế</th>
                      <th className="p-2 font-bold text-right">Đang giữ</th>
                      <th className="p-2 font-bold text-right">Khả dụng</th>
                      <th className="p-2 font-bold text-right">Mức tối thiểu</th>
                      <th className="p-2 font-bold text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {reportData.stockRows.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2 font-semibold">{r.name}</td>
                        <td className="p-2 text-center">{r.unit}</td>
                        <td className="p-2 text-right font-mono">{r.actual.toLocaleString('vi-VN')}</td>
                        <td className="p-2 text-right font-mono text-amber-600">
                          {r.reserved.toLocaleString('vi-VN')}
                        </td>
                        <td className="p-2 text-right font-mono font-bold">
                          {r.avail.toLocaleString('vi-VN')}
                        </td>
                        <td className="p-2 text-right font-mono text-stone-400">
                          {r.minStock.toLocaleString('vi-VN')}
                        </td>
                        <td className="p-2 text-center font-bold">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 2. Lô sắp hết hạn / Đã hết hạn / Tồn lâu */}
            <div className="space-y-2">
              <h4 className="font-bold text-sm text-orange-700 dark:text-orange-400">
                2. Lô hàng cần xử lý: Hết hạn / Sắp hết hạn (≤ {expiryWarnDays} ngày) / Tồn lâu ({reportData.riskyLots.length} lô)
              </h4>
              <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-stone-50 dark:bg-stone-800">
                    <tr>
                      <th className="p-2 font-bold">Mã Lô</th>
                      <th className="p-2 font-bold">Nguyên liệu</th>
                      <th className="p-2 font-bold text-right">Còn lại</th>
                      <th className="p-2 font-bold">Ngày nhập</th>
                      <th className="p-2 font-bold">HSD</th>
                      <th className="p-2 font-bold">Cảnh báo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {reportData.riskyLots.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-stone-400">
                          Không có lô hàng cảnh báo.
                        </td>
                      </tr>
                    ) : (
                      reportData.riskyLots.map((item) => {
                        const ing = ingredients.find((i) => i.id === item.lot.ingredientId);
                        return (
                          <tr key={item.lot.id}>
                            <td className="p-2 font-mono font-bold">{item.lot.id}</td>
                            <td className="p-2 font-semibold">{ing?.name || item.lot.ingredientId}</td>
                            <td className="p-2 text-right font-mono">
                              {item.lot.remaining.toLocaleString('vi-VN')} {ing?.unit}
                            </td>
                            <td className="p-2 font-mono">{item.lot.receivedDate}</td>
                            <td className="p-2 font-mono">{item.lot.expiryDate || 'Không HSD'}</td>
                            <td className="p-2">
                              {item.isExpired && (
                                item.lot.remaining > 0 ? (
                                  <span className="text-red-600 font-bold mr-2">
                                    Hết hạn — Đã khóa bán (Chờ xuất hủy)
                                  </span>
                                ) : (
                                  <span className="text-stone-600 font-bold mr-2">
                                    Đã xuất hủy
                                    {(item.lot.expiredDisposedQty || item.lot.expiredAutoScrappedQty || 0) > 0
                                      ? ` (${(item.lot.expiredDisposedQty || item.lot.expiredAutoScrappedQty || 0).toLocaleString('vi-VN')} ${ing?.unit || ''}${item.lot.disposedVoucherId || item.lot.expiredVoucherId ? ` • ${item.lot.disposedVoucherId || item.lot.expiredVoucherId}` : ''})`
                                      : ''}
                                  </span>
                                )
                              )}
                              {item.isExpiringSoon && (
                                <span className="text-orange-600 font-bold mr-2">
                                  Sắp hết hạn ({item.daysLeft === 0 ? 'hôm nay' : `còn ${item.daysLeft} ngày`})
                                </span>
                              )}
                              {item.isSlowMoving && (
                                <span className="text-purple-700 font-bold">
                                  Tồn lâu ({item.daysInStock} ngày • {Math.round(item.remainingRatio * 100)}%)
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Chênh lệch kiểm kê */}
            <div className="space-y-2">
              <h4 className="font-bold text-sm text-purple-700 dark:text-purple-400">
                3. Chênh lệch kiểm kê kho ({reportData.auditHistory.length} dòng đã duyệt,{' '}
                {reportData.pendingAuditVouchers.length} phiếu chờ duyệt)
              </h4>
              <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-stone-50 dark:bg-stone-800">
                    <tr>
                      <th className="p-2 font-bold">Thời điểm</th>
                      <th className="p-2 font-bold">Mã phiếu</th>
                      <th className="p-2 font-bold">Nguyên liệu</th>
                      <th className="p-2 font-bold text-right">Trước → Sau</th>
                      <th className="p-2 font-bold text-right">Chênh lệch</th>
                      <th className="p-2 font-bold">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {reportData.auditHistory.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-stone-400">
                          Chưa có chênh lệch kiểm kê đã chốt.
                        </td>
                      </tr>
                    ) : (
                      reportData.auditHistory.map((e) => (
                        <tr key={e.id}>
                          <td className="p-2 font-mono">{e.timestamp}</td>
                          <td className="p-2 font-mono font-bold">{e.voucherId || '-'}</td>
                          <td className="p-2 font-semibold">{e.ingredientName}</td>
                          <td className="p-2 text-right font-mono">
                            {e.actualBefore} → {e.actualAfter} {e.unit}
                          </td>
                          <td className="p-2 text-right font-mono font-bold">
                            {e.deltaActual > 0 ? `+${e.deltaActual}` : e.deltaActual} {e.unit}
                          </td>
                          <td className="p-2">{e.note}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Hao hụt xuất hủy & Hủy đơn */}
            <div className="space-y-2">
              <h4 className="font-bold text-sm text-red-700 dark:text-red-400">
                4. Hao hụt xuất hủy ({reportData.scrapVouchers.length} phiếu) &amp; Hủy đơn ({reportData.canceledLossRecords.length} mục hao hụt / {reportData.canceledOrders.length} đơn hủy)
              </h4>
              <div className="overflow-x-auto border border-stone-200 dark:border-stone-700 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-stone-50 dark:bg-stone-800">
                    <tr>
                      <th className="p-2 font-bold">Loại</th>
                      <th className="p-2 font-bold">Mã phiếu / Đơn</th>
                      <th className="p-2 font-bold">Thời gian</th>
                      <th className="p-2 font-bold">Chi tiết nguyên liệu</th>
                      <th className="p-2 font-bold">Lý do</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {reportData.scrapVouchers.length === 0 &&
                    reportData.canceledLossRecords.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-stone-400">
                          Chưa ghi nhận hao hụt xuất hủy hoặc hao hụt hủy đơn.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {reportData.scrapVouchers.map((v) => (
                          <tr key={v.id}>
                            <td className="p-2 font-bold text-red-600">Xuất hủy kho</td>
                            <td className="p-2 font-mono font-bold">{v.id}</td>
                            <td className="p-2 font-mono">
                              {v.date} {v.timestamp}
                            </td>
                            <td className="p-2">
                              {v.lines.map((l, idx) => {
                                const ing = ingredients.find((i) => i.id === l.ingredientId);
                                return (
                                  <span key={idx} className="mr-2">
                                    {ing?.name || l.ingredientId}: -{l.quantity} {ing?.unit}
                                  </span>
                                );
                              })}
                            </td>
                            <td className="p-2">{v.reason}</td>
                          </tr>
                        ))}
                        {reportData.canceledLossRecords.map((g) => {
                          const ing = ingredients.find((i) => i.id === g.ingredientId);
                          return (
                            <tr key={g.id}>
                              <td className="p-2 font-bold text-amber-700">Hao hụt hủy đơn</td>
                              <td className="p-2 font-mono font-bold">{g.orderId}</td>
                              <td className="p-2 font-mono">{g.settledAt || g.createdAt}</td>
                              <td className="p-2">
                                {ing?.name || g.ingredientId}: -{g.quantity} {ing?.unit}
                              </td>
                              <td className="p-2">Hủy đơn khi đang pha chế</td>
                            </tr>
                          );
                        })}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nhập nhanh Đá viên theo ca / ngày */}
      {showDailyIceModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden"
          onClick={() => setShowDailyIceModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-200"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2 text-sky-700">
                <div className="w-9 h-9 rounded-xl bg-sky-100 flex items-center justify-center">
                  <Snowflake size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-stone-900">Nhập đá viên theo ca / ngày</h3>
                  <p className="text-[11px] text-stone-500">
                    Vật tư tiêu hao theo ca — tự động quy đổi ra gam, không gắn hạn sử dụng
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDailyIceModal(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleDailyIceSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">
                  Chọn nhanh khối lượng nhập (kg):
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {[10, 20, 30, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setIceKg(preset)}
                      className={`py-2 rounded-xl font-bold border transition ${
                        iceKg === preset
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                      }`}
                    >
                      {preset} kg
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    value={iceKg}
                    onChange={(e) => setIceKg(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white font-mono font-bold text-stone-900"
                    required
                  />
                  <span className="text-stone-500 font-semibold whitespace-nowrap">
                    kg ={' '}
                    <strong className="font-mono text-sky-700">
                      {Math.max(0, Math.round(iceKg * 1000)).toLocaleString('vi-VN')} g
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Ca / Đợt giao đá:</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Ca Sáng', 'Ca Chiều', 'Bổ sung giữa ca'] as const).map((shiftOpt) => (
                    <button
                      key={shiftOpt}
                      type="button"
                      onClick={() => setIceShiftLabel(shiftOpt)}
                      className={`py-2 px-2 rounded-xl font-bold border text-[11px] transition ${
                        iceShiftLabel === shiftOpt
                          ? 'bg-[#7d6254] text-white border-[#7d6254]'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {shiftOpt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Nhà cung cấp đá:</label>
                  <select
                    value={iceSupplierName}
                    onChange={(e) => setIceSupplierName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                  >
                    <option value="Đá sạch Thiên Hà">Đá sạch Thiên Hà</option>
                    {suppliers
                      .filter((s) => s.name !== 'Đá sạch Thiên Hà')
                      .map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Đơn giá (đ/kg):</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={icePricePerKg}
                    onChange={(e) => setIcePricePerKg(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white font-mono text-stone-900"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-sky-900">Tồn Đá viên hiện tại → Sau nhập</div>
                  <div className="text-[11px] text-sky-700 font-mono">
                    {formatKgEquiv(getActualStock('ing-ice'))} →{' '}
                    <strong>{formatKgEquiv(getActualStock('ing-ice') + Math.max(0, iceKg * 1000))}</strong>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-stone-500">Chi phí đợt này</div>
                  <div className="font-mono font-black text-sm text-[#7d6254]">
                    {Math.max(0, Math.round(iceKg * icePricePerKg)).toLocaleString('vi-VN')} đ
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setShowDailyIceModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 text-stone-700 font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold shadow flex items-center gap-1.5"
                >
                  <Snowflake size={14} /> Xác nhận nhập đá
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Xác nhận xuất hủy lô hết hạn (1 lô hoặc gom tất cả lô hết hạn) */}
      {disposalTargetLotIds &&
        disposalTargetLotIds.length > 0 &&
        (() => {
          const targetLots = lots.filter(
            (l) => disposalTargetLotIds.includes(l.id) && l.remaining > 0 && isLotExpired(l, ingredients)
          );
          const totalDisposalCost = Math.round(
            targetLots.reduce((sum, l) => sum + l.remaining * l.unitPrice, 0)
          );
          const isBatch = targetLots.length > 1;
          return (
            <div
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
              onClick={() => {
                setDisposalTargetLotIds(null);
                setDisposalError(null);
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white dark:bg-stone-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl border border-red-200 dark:border-red-900/50"
              >
                <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-700 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow">
                      <Trash2 size={18} />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-stone-900 dark:text-stone-100">
                        {isBatch
                          ? `Xác nhận xuất hủy tất cả ${targetLots.length} lô hết hạn`
                          : `Xác nhận xuất hủy lô hết hạn ${targetLots[0]?.id || ''}`}
                      </h3>
                      <p className="text-xs text-stone-500">
                        Hệ thống sẽ lập 1 Phiếu xuất hủy (XK-HUY-xxx), ghi sổ kho, nhật ký hoạt động và mở biên bản xuất hủy để in.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDisposalTargetLotIds(null);
                      setDisposalError(null);
                    }}
                    className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Bảng tóm tắt các lô sẽ xuất hủy (điền sẵn 100% tồn còn lại) */}
                <div className="w-full overflow-x-auto rounded-xl border border-red-200 dark:border-red-900/40">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border-b border-red-200 dark:border-red-900/40">
                      <tr>
                        <th className="p-2.5 font-bold whitespace-nowrap">Mã lô</th>
                        <th className="p-2.5 font-bold whitespace-nowrap">Nguyên liệu</th>
                        <th className="p-2.5 font-bold whitespace-nowrap">HSD</th>
                        <th className="p-2.5 font-bold text-right whitespace-nowrap">SL xuất hủy (100%)</th>
                        <th className="p-2.5 font-bold text-right whitespace-nowrap">Đơn giá</th>
                        <th className="p-2.5 font-bold text-right whitespace-nowrap">Thành tiền hao hụt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                      {targetLots.map((lot) => {
                        const ing = ingredients.find((i) => i.id === lot.ingredientId);
                        const lineCost = Math.round(lot.remaining * lot.unitPrice);
                        return (
                          <tr key={lot.id}>
                            <td className="p-2.5 font-mono font-bold text-stone-800 dark:text-stone-200 whitespace-nowrap">
                              {lot.id}
                            </td>
                            <td className="p-2.5 font-semibold text-stone-900 dark:text-stone-100 min-w-[160px] whitespace-normal break-words">
                              {ing?.name || lot.ingredientId}
                            </td>
                            <td className="p-2.5 font-mono font-bold text-red-600 whitespace-nowrap">
                              {lot.expiryDate}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-bold text-red-700 whitespace-nowrap">
                              {lot.remaining.toLocaleString('vi-VN')} {ing?.unit || ''}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums text-stone-600 whitespace-nowrap">
                              {lot.unitPrice.toLocaleString('vi-VN')} đ
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums font-black text-red-700 whitespace-nowrap">
                              {lineCost.toLocaleString('vi-VN')} đ
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-red-50/80 dark:bg-red-950/30 border-t border-red-200 dark:border-red-900/40 font-black">
                      <tr>
                        <td colSpan={5} className="p-2.5 text-right text-red-900 dark:text-red-200 whitespace-nowrap">
                          Tổng giá trị hao hụt ({targetLots.length} lô):
                        </td>
                        <td className="p-2.5 text-right font-mono tabular-nums text-sm text-red-700 whitespace-nowrap">
                          {totalDisposalCost.toLocaleString('vi-VN')} đ
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Lý do điền sẵn & Ghi chú kiểm đếm */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Lý do xuất hủy:
                    </label>
                    <input
                      type="text"
                      value="Hết hạn sử dụng"
                      readOnly
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 dark:text-stone-300 mb-1">
                      Ghi chú biên bản (tùy chọn):
                    </label>
                    <input
                      type="text"
                      value={disposalNote}
                      onChange={(e) => setDisposalNote(e.target.value)}
                      placeholder="VD: Đã tiêu hủy tại khu rác hữu cơ cuối ca..."
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-red-400"
                    />
                  </div>
                </div>

                {disposalError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{disposalError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                  <button
                    type="button"
                    onClick={() => {
                      setDisposalTargetLotIds(null);
                      setDisposalError(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-xs font-bold hover:bg-stone-200 transition inline-flex items-center justify-center whitespace-nowrap shrink-0"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmExpiredDisposal}
                    disabled={targetLots.length === 0}
                    className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-black shadow-md inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
                  >
                    <Trash2 size={14} />
                    Xác nhận xuất hủy &amp; Lập biên bản
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Modal Xem trước & In Biên bản xuất hủy hàng hết hạn */}
      {printDisposalVoucher &&
        (() => {
          const v = printDisposalVoucher;
          const voucherBranchId = getVoucherBranchId(v);
          const branchInfo =
            branches.find((b) => b.id === voucherBranchId) ||
            branches.find((b) => b.id === myBranchId) ||
            branches[0];
          const totalLoss = Math.round(getVoucherCost(v, lots));

          return (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block"
              onClick={() => setPrintDisposalVoucher(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white text-stone-900 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-stone-200 space-y-5 print:shadow-none print:border-0 print:max-h-none print:max-w-none print:rounded-none print:p-2"
              >
                {/* Thanh công cụ in (ẩn khi in) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 print:hidden">
                  <div className="text-xs font-bold text-[#7d6254] flex items-center gap-1.5">
                    <FileText size={15} />
                    <span>Xem trước Biên bản xuất hủy hàng hết hạn — {v.id}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#685145] text-white text-xs font-bold flex items-center gap-1.5 shadow transition"
                    >
                      <Printer size={14} />
                      In biên bản xuất hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintDisposalVoucher(null)}
                      className="p-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Đầu trang biên bản chuẩn hành chính */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-stone-800 pb-4">
                  <div className="flex items-center gap-3">
                    <NopitaLogo size={56} className="ring-amber-400/90 shadow-sm" />
                    <div>
                      <div className="font-mont font-black text-lg tracking-wide text-stone-900">
                        NOPITA COFFEE
                      </div>
                      <div className="text-xs font-bold text-stone-700">
                        {branchInfo?.name || `Chi nhánh ${voucherBranchId}`}
                      </div>
                      {branchInfo?.address && (
                        <div className="text-[11px] text-stone-500">{branchInfo.address}</div>
                      )}
                      {branchInfo?.phone && (
                        <div className="text-[11px] text-stone-500">
                          Hotline: {branchInfo.phone}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-xs space-y-0.5">
                    <div className="font-mono font-black text-sm text-red-700">
                      Số phiếu: {v.id}
                    </div>
                    <div className="text-stone-600">
                      Ngày lập: <strong>{formatISODateVN(v.date)}</strong> • {v.timestamp}
                    </div>
                    <div className="text-stone-600">
                      Trạng thái: <strong className="text-red-700">{v.status}</strong>
                    </div>
                  </div>
                </div>

                {/* Tiêu đề biên bản */}
                <div className="text-center space-y-1">
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide text-stone-900">
                    BIÊN BẢN XUẤT HỦY NGUYÊN LIỆU HẾT HẠN SỬ DỤNG
                  </h2>
                  <p className="text-xs text-stone-600">
                    (Căn cứ kiểm soát hạn sử dụng FEFO — Khóa bán 100% nguyên liệu quá hạn tại chi nhánh)
                  </p>
                </div>

                {/* Thông tin chung */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-stone-50 p-3.5 rounded-xl border border-stone-200 print:bg-transparent">
                  <div>
                    <span className="text-stone-500">Người lập phiếu:</span>{' '}
                    <strong className="text-stone-900">{v.performer}</strong>
                  </div>
                  <div>
                    <span className="text-stone-500">Cửa hàng trưởng phụ trách:</span>{' '}
                    <strong className="text-stone-900">
                      {branchInfo?.managerName || 'Cửa hàng trưởng'}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-stone-500">Lý do &amp; Diễn giải:</span>{' '}
                    <strong className="text-stone-900">
                      {v.reason || 'Xuất hủy nguyên liệu hết hạn sử dụng'}
                    </strong>
                  </div>
                </div>

                {/* Bảng chi tiết các lô xuất hủy */}
                <div className="overflow-x-auto border border-stone-300 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-stone-100 text-stone-800 border-b border-stone-300">
                      <tr>
                        <th className="p-2.5 font-bold text-center border-r border-stone-200 w-10">
                          STT
                        </th>
                        <th className="p-2.5 font-bold border-r border-stone-200">Mã lô</th>
                        <th className="p-2.5 font-bold border-r border-stone-200">
                          Tên nguyên liệu
                        </th>
                        <th className="p-2.5 font-bold text-center border-r border-stone-200">
                          ĐVT
                        </th>
                        <th className="p-2.5 font-bold text-center border-r border-stone-200">
                          Hạn sử dụng
                        </th>
                        <th className="p-2.5 font-bold text-right border-r border-stone-200">
                          SL xuất hủy
                        </th>
                        <th className="p-2.5 font-bold text-right border-r border-stone-200">
                          Đơn giá nhập
                        </th>
                        <th className="p-2.5 font-bold text-right">Thành tiền (VND)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {(v.lines || []).map((line, idx) => {
                        const ing = ingredients.find((i) => i.id === line.ingredientId);
                        const lotId = line.lotsUsed?.[0]?.lotId || '—';
                        const lotObj = lots.find((l) => l.id === lotId);
                        const expDate = line.expiryDate ?? lotObj?.expiryDate ?? '—';
                        const unitPrice = line.unitPrice ?? lotObj?.unitPrice ?? 0;
                        const lineTotal = Math.round(line.quantity * unitPrice);
                        return (
                          <tr key={idx}>
                            <td className="p-2.5 text-center font-mono border-r border-stone-200">
                              {idx + 1}
                            </td>
                            <td className="p-2.5 font-mono font-bold border-r border-stone-200">
                              {lotId}
                            </td>
                            <td className="p-2.5 font-semibold border-r border-stone-200">
                              {ing?.name || line.ingredientId}
                            </td>
                            <td className="p-2.5 text-center border-r border-stone-200">
                              {ing?.unit || ''}
                            </td>
                            <td className="p-2.5 text-center font-mono text-red-700 font-bold border-r border-stone-200">
                              {expDate}
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold border-r border-stone-200">
                              {line.quantity.toLocaleString('vi-VN')}
                            </td>
                            <td className="p-2.5 text-right font-mono border-r border-stone-200">
                              {unitPrice.toLocaleString('vi-VN')} đ
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-red-700">
                              {lineTotal.toLocaleString('vi-VN')} đ
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-stone-50 border-t-2 border-stone-300 font-black">
                      <tr>
                        <td colSpan={7} className="p-3 text-right uppercase text-stone-800">
                          Tổng giá trị hao hụt xuất hủy ({v.lines?.length || 0} lô):
                        </td>
                        <td className="p-3 text-right font-mono text-sm text-red-700">
                          {totalLoss.toLocaleString('vi-VN')} đ
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Khối chữ ký xác nhận */}
                <div className="grid grid-cols-2 gap-8 pt-4 text-center text-xs">
                  <div className="space-y-1">
                    <div className="font-bold uppercase text-stone-800">
                      Người lập phiếu (Nhân viên kho)
                    </div>
                    <div className="italic text-[11px] text-stone-500">(Ký, ghi rõ họ tên)</div>
                    <div className="h-16" />
                    <div className="font-bold text-stone-900">{v.performer}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold uppercase text-stone-800">
                      Xác nhận &amp; Phê duyệt (Cửa hàng trưởng)
                    </div>
                    <div className="italic text-[11px] text-stone-500">(Ký, ghi rõ họ tên)</div>
                    <div className="h-16" />
                    <div className="font-bold text-stone-900">
                      {branchInfo?.managerName || '.................................'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
