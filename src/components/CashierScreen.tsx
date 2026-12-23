import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore, isPromotionValidForBranch } from '../store';
import { OrderLine, CupSize, CartStockConflict, Product } from '../types';
import { calculateToppingsPrice } from '../data/initialData';
import { ProductImage } from './ProductImage';
import { VietQRPaymentModal } from './VietQRPaymentModal';
import { QuickOrderItemModal } from './QuickOrderItemModal';
import {
  DirectPaymentPanel,
  DirectPaymentState,
  createInitialDirectPaymentState,
} from './DirectPaymentPanel';
import { MemberLoyaltySelector, getTierBadgeStyle } from './MemberLoyaltySelector';
import {
  calculateOrderLoyaltyPricing,
  findMemberByPhone,
  getNextTierInfo,
  getTierDiscountPercent,
  POINT_VALUE_VND,
} from '../utils/loyalty';
import { getOrderBranchId, isPaidRevenueOrder } from '../utils/revenueAnalytics';
import {
  Plus,
  Printer,
  AlertCircle,
  AlertTriangle,
  Search,
  Keyboard,
  CheckCircle2,
  Banknote,
  QrCode,
  CreditCard,
  Wallet,
  Calendar,
  SlidersHorizontal,
  Zap,
  Sparkles,
  LayoutGrid,
  ArrowRightLeft,
  GitMerge,
  X,
  Lock,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  UserPlus,
} from 'lucide-react';

const getTodayLocalISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateVN = (iso?: string) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

const POS_PAYMENT_METHODS = [
  { id: 'Tiền mặt', label: 'Tiền mặt', icon: Banknote },
  { id: 'Chuyển khoản / QR', label: 'Chuyển khoản / QR', icon: QrCode },
  { id: 'Thẻ ngân hàng', label: 'Thẻ ngân hàng', icon: CreditCard },
  { id: 'Ví điện tử (MoMo / ZaloPay)', label: 'Ví điện tử', icon: Wallet },
] as const;

interface CashierScreenProps {
  onPrintReceipt: (orderId: string) => void;
}

export const CashierScreen: React.FC<CashierScreenProps> = ({ onPrintReceipt }) => {
  const {
    orders,
    products,
    ingredients,
    lots,
    giuRecords,
    recipes,
    branches,
    tables,
    activeBranchId,
    shifts,
    currentShift,
    openShift,
    addShiftTransaction,
    deleteShiftTransaction,
    closeShift,
    createOrder,
    appendItemsToOrder,
    transferTable,
    mergeTables,
    payOrder,
    cancelOrder,
    requestRefund,
    members,
    promotions,
    registerMember,
    attachMemberToOrder,
    getProductMaxQty,
    validateCartBeforeSubmit,
    pendingNav,
    clearPendingNav,
    roles,
    hasPermission,
  } = useAppStore();

  // Keep reactive reference to stock & RBAC state
  void ingredients;
  void lots;
  void giuRecords;
  void recipes;
  void roles;

  const canPosOrder = hasPermission('order.pos');
  const canSettlePayment = hasPermission('payment.settle');
  const canApplyPromo = hasPermission('promo.apply');
  const canManageMembers = hasPermission('member.manage');
  const canViewOrders = hasPermission('orders.view');
  const canManageShift = hasPermission('shift.manage');
  const canManageExpense = hasPermission('expense.manage');

  const allowedTabs = useMemo(() => {
    const list: ('order' | 'sodoban' | 'khachhang' | 'thanhtoan' | 'donhang' | 'dongca')[] = [];
    if (canPosOrder) {
      list.push('order', 'sodoban');
    }
    if (canManageMembers) list.push('khachhang');
    if (canSettlePayment) list.push('thanhtoan');
    if (canViewOrders) list.push('donhang');
    if (canManageShift || canManageExpense) list.push('dongca');
    return list;
  }, [canPosOrder, canManageMembers, canSettlePayment, canViewOrders, canManageShift, canManageExpense]);

  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];
  const branchTables = useMemo(
    () => tables.filter((t) => t.branchId === activeBranchId),
    [tables, activeBranchId]
  );

  const [activeTab, setActiveTab] = useState<
    'order' | 'sodoban' | 'khachhang' | 'thanhtoan' | 'donhang' | 'dongca'
  >(() => (currentShift.isClosed && canManageShift ? 'dongca' : allowedTabs[0] || 'order'));
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  // Cashier visual Table Map state (UC-16)
  const [mapAreaFilter, setMapAreaFilter] = useState<string>('Tất cả');
  const [selectedMapTable, setSelectedMapTable] = useState<number | null>(null);
  const [transferFromTable, setTransferFromTable] = useState<number | null>(null);
  const [mergeFromTable, setMergeFromTable] = useState<number | null>(null);
  const [transferConflict, setTransferConflict] = useState<string | null>(null);
  const [posAppendTargetOrderId, setPosAppendTargetOrderId] = useState<string | null>(null);
  const [lastCreatedOrderId, setLastCreatedOrderId] = useState<string | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState<string>('');

  // Order creation state (POS)
  const [posMode, setPosMode] = useState<'Tại bàn' | 'Mang đi'>('Tại bàn');
  const [posTable, setPosTable] = useState<number>(() => branchTables[0]?.id ?? 1);

  useEffect(() => {
    if (branchTables.length > 0 && !branchTables.some((t) => t.id === posTable)) {
      setPosTable(branchTables[0].id);
    }
  }, [branchTables, posTable]);
  const [posLines, setPosLines] = useState<OrderLine[]>([]);
  const [posMemberPhone, setPosMemberPhone] = useState('');
  const [posPointsToUse, setPosPointsToUse] = useState<number>(0);
  const [posPromoCode, setPosPromoCode] = useState('');
  const [posCustomerNote, setPosCustomerNote] = useState('');
  const [posPaymentMethod, setPosPaymentMethod] = useState<string>('Tiền mặt');
  const [posPayNow, setPosPayNow] = useState<boolean>(true);
  const [posPayState, setPosPayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [posQrProvider, setPosQrProvider] = useState<string>('VietQR');
  const [showPosQrModal, setShowPosQrModal] = useState<boolean>(false);
  const [posQrRef, setPosQrRef] = useState<string>('');
  const [customizingProduct, setCustomizingProduct] = useState<{
    product: Product;
    initialSize: CupSize;
  } | null>(null);
  const [posMessage, setPosMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [stockConflictsModal, setStockConflictsModal] = useState<CartStockConflict[] | null>(null);
  const [posCategory, setPosCategory] = useState<string>('Tất cả');
  const [posSearch, setPosSearch] = useState<string>('');

  // Shift state
  const [shiftOpenDate, setShiftOpenDate] = useState<string>(() => getTodayLocalISO());
  const [orderListDateFilter, setOrderListDateFilter] = useState<string>(
    () => (!currentShift.isClosed && currentShift.openedDate ? currentShift.openedDate : '')
  );

  useEffect(() => {
    if (!canSettlePayment && posPayNow) {
      setPosPayNow(false);
    }
  }, [canSettlePayment, posPayNow]);

  useEffect(() => {
    if (!canApplyPromo && posPromoCode) {
      setPosPromoCode('');
    }
  }, [canApplyPromo, posPromoCode]);

  useEffect(() => {
    if (!pendingNav) return;
    if (allowedTabs.includes(pendingNav.tab as any)) {
      setActiveTab(pendingNav.tab as 'order' | 'sodoban' | 'khachhang' | 'thanhtoan' | 'donhang' | 'dongca');
    }
    if (pendingNav.tab === 'donhang' && canViewOrders && pendingNav.highlightId) {
      const targetOrderId = pendingNav.highlightId;
      // Ensure date filter doesn't hide the target order
      setOrderListDateFilter('');
      setHighlightedOrderId(targetOrderId);
      setTimeout(() => {
        document.getElementById(`cashier-order-${targetOrderId}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
      setTimeout(() => setHighlightedOrderId(null), 5000);
    }
    clearPendingNav();
  }, [pendingNav, clearPendingNav, allowedTabs, canViewOrders]);
  const [initialCashInput, setInitialCashInput] = useState<number>(500000);
  const [actualCashCounted, setActualCashCounted] = useState<number>(0);
  const [shiftExplanation, setShiftExplanation] = useState<string>('');
  const [leftForNext, setLeftForNext] = useState<number>(500000);
  const [shiftError, setShiftError] = useState<string>('');
  const [txType, setTxType] = useState<'chi' | 'thu'>('chi');
  const [txAmount, setTxAmount] = useState<number>(0);
  const [txReason, setTxReason] = useState<string>('');
  const [txError, setTxError] = useState<string>('');
  const [txNotice, setTxNotice] = useState<string>('');

  // Payment popup state
  const [selectedPayOrder, setSelectedPayOrder] = useState<any>(null);
  const [settleMemberPhone, setSettleMemberPhone] = useState<string>('');
  const [settlePointsToUse, setSettlePointsToUse] = useState<number>(0);
  const [settleMemberFeedback, setSettleMemberFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [showSettleQuickReg, setShowSettleQuickReg] = useState<boolean>(false);
  const [settleQuickRegName, setSettleQuickRegName] = useState<string>('');
  const [settleQuickRegPhone, setSettleQuickRegPhone] = useState<string>('');
  const [settleQuickRegEmail, setSettleQuickRegEmail] = useState<string>('');
  const [settleQuickRegError, setSettleQuickRegError] = useState<string | null>(null);
  const [showTabQuickReg, setShowTabQuickReg] = useState<boolean>(false);
  const [tabQuickRegName, setTabQuickRegName] = useState<string>('');
  const [tabQuickRegPhone, setTabQuickRegPhone] = useState<string>('');
  const [tabQuickRegEmail, setTabQuickRegEmail] = useState<string>('');
  const [tabQuickRegFeedback, setTabQuickRegFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [amountGiven, setAmountGiven] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<string>('Tiền mặt');
  const [settlePayState, setSettlePayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [settleQrProvider, setSettleQrProvider] = useState<string>('VietQR');
  const [paySuccessChange, setPaySuccessChange] = useState<number | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [showSettleQrModal, setShowSettleQrModal] = useState<boolean>(false);
  const [shiftSuccess, setShiftSuccess] = useState<string>('');
  const [modalFeedback, setModalFeedback] = useState<string | null>(null);

  const livePayOrder = useMemo(
    () => (selectedPayOrder ? orders.find((o) => o.id === selectedPayOrder.id) || selectedPayOrder : null),
    [selectedPayOrder, orders]
  );

  useEffect(() => {
    if (livePayOrder && paySuccessChange === null) {
      setAmountGiven(livePayOrder.total);
      setSettlePayState((prev) => ({
        ...prev,
        cashGiven: livePayOrder.total,
      }));
    }
  }, [livePayOrder?.id, livePayOrder?.total, paySuccessChange]);

  useEffect(() => {
    setShowSettleQuickReg(false);
    setSettleQuickRegName('');
    setSettleQuickRegPhone('');
    setSettleQuickRegEmail('');
    setSettleQuickRegError(null);
  }, [selectedPayOrder?.id]);

  // Member Registration & Search State
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regMessage, setRegMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const memberSearchInputRef = useRef<HTMLInputElement>(null);
  const posMemberPhoneRef = useRef<HTMLInputElement>(null);

  // Cancel/Refund Modal
  const [actionModal, setActionModal] = useState<{ type: 'cancel' | 'refund'; orderId: string } | null>(null);
  const [actionReason, setActionReason] = useState('');

  // Unsettled orders (scoped to active branch)
  const pendingOrders = orders.filter(
    (o) =>
      getOrderBranchId(o) === activeBranchId &&
      o.paymentStatus === 'Chưa thanh toán' &&
      o.status !== 'Đã hủy'
  );

  // A3: Dải thông báo trên màn Order khi có món còn <= 5
  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false)
      .map((p) => {
        const info = getProductMaxQty(p.id, 'M', []);
        return { product: p, maxQty: info.maxQty, limitingName: info.limitingIngredientName };
      })
      .filter((x) => x.maxQty <= 5);
  }, [products, ingredients, lots, giuRecords, recipes]);

  const handleAddProductToPOS = (prod: any, size: CupSize = 'M') => {
    if (currentShift.isClosed) {
      setPosMessage({
        text: 'Thu ngân chưa mở ca làm việc! Vui lòng mở ca trước khi thêm món hoặc tạo đơn.',
        isError: true,
      });
      return;
    }
    if (prod.isActive === false) {
      setPosMessage({
        text: `Món ${prod.name} hiện đang tạm ngừng kinh doanh!`,
        isError: true,
      });
      return;
    }
    const maxInfo = getProductMaxQty(prod.id, size, posLines);
    if (maxInfo.maxQty <= 0) {
      setPosMessage({
        text: `Món ${prod.name} đã hết nguyên liệu (${maxInfo.limitingIngredientName})!`,
        isError: true,
      });
      return;
    }

    if (maxInfo.remainingAddable <= 0) {
      setPosMessage({
        text: `Chỉ còn tối đa ${maxInfo.maxQty} ${prod.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`,
        isError: true,
      });
      return;
    }

    const existingIdx = posLines.findIndex(
      (l) =>
        l.productId === prod.id &&
        l.size === size &&
        l.sugar === 100 &&
        l.ice === 100 &&
        (!l.toppings || l.toppings.length === 0) &&
        !(l.note || '').trim()
    );
    if (existingIdx >= 0) {
      setPosLines((prev) =>
        prev.map((l, idx) => (idx === existingIdx ? { ...l, quantity: l.quantity + 1 } : l))
      );
    } else {
      const newLine: OrderLine = {
        id: `pos-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        productId: prod.id,
        productName: prod.name,
        size,
        sugar: 100,
        ice: 100,
        toppings: [],
        unitPrice: prod.priceBySize[size] || prod.priceBySize.M,
        quantity: 1,
        note: '',
      };
      setPosLines([...posLines, newLine]);
    }
    setPosMessage(null);
  };

  const handleOpenQuickCustomize = (prod: Product, initialSize: CupSize = 'M') => {
    if (currentShift.isClosed) {
      setPosMessage({
        text: 'Thu ngân chưa mở ca làm việc! Vui lòng mở ca trước khi thêm món hoặc tạo đơn.',
        isError: true,
      });
      return;
    }
    if (prod.isActive === false) {
      setPosMessage({
        text: `Món ${prod.name} hiện đang tạm ngừng kinh doanh!`,
        isError: true,
      });
      return;
    }
    const maxInfo = getProductMaxQty(prod.id, initialSize, posLines);
    if (maxInfo.maxQty <= 0) {
      setPosMessage({
        text: `Món ${prod.name} đã hết nguyên liệu (${maxInfo.limitingIngredientName})!`,
        isError: true,
      });
      return;
    }
    setCustomizingProduct({ product: prod, initialSize: prod.hasOptions ? initialSize : 'M' });
  };

  const handleConfirmQuickAddToPOS = (item: {
    product: Product;
    size: CupSize;
    sugar: number;
    ice: number;
    toppings: string[];
    note: string;
    quantity: number;
  }) => {
    if (currentShift.isClosed) return;
    const { product, size, sugar, ice, toppings, note, quantity } = item;
    const maxInfo = getProductMaxQty(product.id, size, posLines);
    if (maxInfo.remainingAddable <= 0) {
      setPosMessage({
        text: `Chỉ còn tối đa ${maxInfo.maxQty} ${product.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`,
        isError: true,
      });
      return;
    }
    const safeQty = Math.min(quantity, maxInfo.remainingAddable);
    const trimmedNote = note.trim();
    const basePrice = product.priceBySize[size] || product.priceBySize.M;
    const finalUnitPrice = basePrice + calculateToppingsPrice(toppings);
    const toppingsKey = [...toppings].sort().join('|');
    const existingIdx = posLines.findIndex(
      (l) =>
        l.productId === product.id &&
        l.size === size &&
        l.sugar === sugar &&
        l.ice === ice &&
        [...(l.toppings || [])].sort().join('|') === toppingsKey &&
        (l.note || '').trim() === trimmedNote
    );
    if (existingIdx >= 0) {
      setPosLines((prev) =>
        prev.map((l, idx) => (idx === existingIdx ? { ...l, quantity: l.quantity + safeQty } : l))
      );
    } else {
      const newLine: OrderLine = {
        id: `pos-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        productId: product.id,
        productName: product.name,
        size,
        sugar,
        ice,
        toppings,
        unitPrice: finalUnitPrice,
        quantity: safeQty,
        note: trimmedNote,
      };
      setPosLines((prev) => [...prev, newLine]);
    }
    setPosMessage(null);
  };

  // Change size of a line in POS cart
  const handleSetPosLineSize = (line: OrderLine, newSize: CupSize) => {
    const prod = products.find((p) => p.id === line.productId);
    if (!prod) return;
    const sizeMaxInfo = getProductMaxQty(line.productId, newSize, posLines, line.id);
    if (sizeMaxInfo.maxQty <= 0) {
      setPosMessage({
        text: `${line.productName} (Size ${newSize}) đã hết nguyên liệu (${sizeMaxInfo.limitingIngredientName})!`,
        isError: true,
      });
      return;
    }
    const clampedQty = Math.min(line.quantity, sizeMaxInfo.maxQty);
    const newPrice =
      (prod.priceBySize[newSize] || prod.priceBySize.M) +
      calculateToppingsPrice(line.toppings || []);
    setPosLines((prev) =>
      prev.map((l) =>
        l.id === line.id ? { ...l, size: newSize, unitPrice: newPrice, quantity: clampedQty } : l
      )
    );
  };

  // Update sugar, ice, or note on a POS cart line
  const handleUpdatePosLineOption = (
    lineId: string,
    updates: Partial<Pick<OrderLine, 'sugar' | 'ice' | 'note'>>
  ) => {
    setPosLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...updates } : l)));
  };

  // A3: Chặn tăng vượt maxQty và kẹp số trực tiếp
  const handleSetPosLineQty = (line: OrderLine, requestedQty: number) => {
    if (requestedQty <= 0) {
      setPosLines((prev) => prev.filter((l) => l.id !== line.id));
      return;
    }

    const lineMaxInfo = getProductMaxQty(line.productId, line.size, posLines, line.id);
    if (requestedQty > lineMaxInfo.maxQty) {
      const clamped = lineMaxInfo.maxQty;
      setPosMessage({
        text: `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`,
        isError: true,
      });
      if (clamped <= 0) {
        setPosLines((prev) => prev.filter((l) => l.id !== line.id));
      } else {
        setPosLines((prev) =>
          prev.map((l) => (l.id === line.id ? { ...l, quantity: clamped } : l))
        );
      }
      return;
    }

    setPosMessage(null);
    setPosLines((prev) =>
      prev.map((l) => (l.id === line.id ? { ...l, quantity: requestedQty } : l))
    );
  };

  const handleNewOrder = () => {
    setActiveTab('order');
    setPosLines([]);
    setPosMemberPhone('');
    setPosPointsToUse(0);
    setPosPromoCode('');
    setPosCustomerNote('');
    setPosAppendTargetOrderId(null);
    setLastCreatedOrderId(null);
    setPosMessage({ text: 'Đã sẵn sàng tạo phiên đơn hàng mới! Hãy chọn món từ thực đơn.', isError: false });
  };

  const getCashierTableStatus = (tableNum: number) => {
    const tableOrders = orders.filter(
      (o) =>
        getOrderBranchId(o) === activeBranchId &&
        o.tableNumber === tableNum &&
        o.status !== 'Hoàn tất' &&
        o.status !== 'Đã hủy'
    );
    if (tableOrders.length === 0) {
      return {
        status: 'Trống',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        dot: 'bg-emerald-500',
        orders: [],
      };
    }
    const hasReady = tableOrders.some((o) => o.status === 'Sẵn sàng');
    const hasUnpaid = tableOrders.some((o) => o.paymentStatus === 'Chưa thanh toán');
    if (hasReady) {
      return {
        status: 'Có món sẵn sàng',
        badge: 'bg-amber-100 text-amber-900 border-amber-300',
        dot: 'bg-amber-500',
        orders: tableOrders,
      };
    }
    if (hasUnpaid) {
      return {
        status: 'Có khách (Chờ TT)',
        badge: 'bg-orange-100 text-orange-900 border-orange-300',
        dot: 'bg-orange-500',
        orders: tableOrders,
      };
    }
    return {
      status: 'Có khách',
      badge: 'bg-orange-100 text-orange-900 border-orange-300',
      dot: 'bg-orange-500',
      orders: tableOrders,
    };
  };

  const occupiedBranchTablesCount = useMemo(
    () => branchTables.filter((t) => getCashierTableStatus(t.id).orders.length > 0).length,
    [branchTables, orders, activeBranchId]
  );

  const posActiveOrderOnSelectedTable = useMemo(() => {
    if (posMode !== 'Tại bàn') return null;
    const list = orders.filter(
      (o) =>
        getOrderBranchId(o) === activeBranchId &&
        o.tableNumber === posTable &&
        o.status !== 'Hoàn tất' &&
        o.status !== 'Đã hủy'
    );
    return list.find((o) => o.paymentStatus === 'Chưa thanh toán') || list[0] || null;
  }, [posMode, posTable, orders, activeBranchId]);

  const posAppendTargetOrder = useMemo(() => {
    if (!posAppendTargetOrderId || posMode !== 'Tại bàn') return null;
    return (
      orders.find(
        (o) =>
          o.id === posAppendTargetOrderId &&
          getOrderBranchId(o) === activeBranchId &&
          o.tableNumber === posTable &&
          o.status !== 'Hoàn tất' &&
          o.status !== 'Đã hủy'
      ) || null
    );
  }, [posAppendTargetOrderId, posMode, posTable, orders, activeBranchId]);

  const validBranchPromos = useMemo(
    () =>
      promotions.filter(
        (p) => isPromotionValidForBranch(p, activeBranchId, currentShift.openedDate || undefined).valid
      ),
    [promotions, activeBranchId, currentShift.openedDate]
  );

  const posSubtotal = posLines.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0);
  const activePosPromo = validBranchPromos.find(
    (p) => p.code.toUpperCase() === posPromoCode.trim().toUpperCase()
  );
  const posPromoDiscount =
    activePosPromo && posSubtotal >= activePosPromo.minOrderValue
      ? activePosPromo.type === 'pct'
        ? Math.round((posSubtotal * activePosPromo.value) / 100)
        : Math.min(activePosPromo.value, posSubtotal)
      : 0;
  const posMember = useMemo(
    () => findMemberByPhone(members, posMemberPhone) || null,
    [members, posMemberPhone]
  );
  const posLoyalty = useMemo(
    () =>
      calculateOrderLoyaltyPricing({
        subtotal: posSubtotal,
        promoDiscount: posPromoDiscount,
        member: posMember,
        requestedPointsToUse: posPointsToUse,
      }),
    [posSubtotal, posPromoDiscount, posMember, posPointsToUse]
  );
  const posFinalTotal = posLoyalty.total;

  // Sync cash given automatically when cart total changes from 0 or matches previous exact total
  useEffect(() => {
    setPosPayState((prev) => ({
      ...prev,
      cashGiven: posFinalTotal,
      cardPosApproved: false,
      cardAuthCode: '',
    }));
  }, [posFinalTotal]);

  const executeCreatePOSOrder = (isPaidImmediately: boolean, methodOverride?: string) => {
    if (currentShift.isClosed) {
      setShowPosQrModal(false);
      setPosMessage({
        text: 'Thu ngân chưa mở ca làm việc! Vui lòng mở ca trước khi tạo đơn hàng.',
        isError: true,
      });
      return;
    }
    if (posLines.length === 0) {
      setPosMessage({ text: 'Vui lòng chọn ít nhất một món.', isError: true });
      return;
    }

    const check = validateCartBeforeSubmit(posLines);
    if (!check.valid) {
      setShowPosQrModal(false);
      setStockConflictsModal(check.conflicts);
      return;
    }

    const finalMethod = methodOverride || posPaymentMethod;
    const selectedBranchTable = branchTables.find((t) => t.id === posTable);
    const res = createOrder({
      tableNumber: posMode === 'Tại bàn' ? posTable : null,
      tableCode: posMode === 'Tại bàn' ? selectedBranchTable?.code : undefined,
      branchId: activeBranchId,
      type: posMode,
      lines: posLines,
      paymentMethod: canSettlePayment ? finalMethod : 'Thanh toán tại quầy',
      isPaidOnline: canSettlePayment && isPaidImmediately,
      cashGiven:
        canSettlePayment && isPaidImmediately && finalMethod === 'Tiền mặt'
          ? posPayState.cashGiven
          : undefined,
      promoCode: canApplyPromo ? posPromoCode.trim().toUpperCase() || undefined : undefined,
      memberPhone: posMember?.phone || undefined,
      pointsToUse: posLoyalty.pointsUsed,
      customerNote: posCustomerNote.trim() || undefined,
      createdBy: 'Thu ngân',
    });

    if (!res.success) {
      setShowPosQrModal(false);
      if (res.conflicts && res.conflicts.length > 0) {
        setStockConflictsModal(res.conflicts);
        return;
      }
      setPosMessage({ text: res.error || 'Lỗi khi tạo đơn', isError: true });
      return;
    }

    setShowPosQrModal(false);
    setLastCreatedOrderId(res.orderId || null);
    const currentShiftDate = currentShift.openedDate || getTodayLocalISO();
    if (orderListDateFilter && orderListDateFilter !== currentShiftDate) {
      setOrderListDateFilter(currentShiftDate);
    }
    const cashChangeNote =
      isPaidImmediately && finalMethod === 'Tiền mặt' && posPayState.cashGiven > posFinalTotal
        ? ` • Tiền thối lại: ${(posPayState.cashGiven - posFinalTotal).toLocaleString('vi-VN')}đ`
        : '';
    const cardAuthNote =
      isPaidImmediately && finalMethod === 'Thẻ ngân hàng' && posPayState.cardAuthCode
        ? ` • Mã POS: ${posPayState.cardAuthCode}`
        : '';
    const loyaltyNote =
      posMember && isPaidImmediately
        ? ` • Tích +${posLoyalty.pointsEarned} điểm cho ${posMember.name}`
        : '';
    setPosMessage({
      text: `Tạo đơn ${res.orderId} thành công (${finalMethod} • ${
        isPaidImmediately ? 'Đã thanh toán ngay' : 'Chưa thanh toán'
      }${cashChangeNote}${cardAuthNote}${loyaltyNote})! Đã gửi lệnh xuống KDS và trừ ngay lượng khả dụng.`,
      isError: false,
    });
    setPosLines([]);
    setPosMemberPhone('');
    setPosPointsToUse(0);
    setPosPromoCode('');
    setPosCustomerNote('');
    setPosPayState(createInitialDirectPaymentState(0));
  };

  // A3: Kiểm tra lại với dữ liệu mới nhất trước khi gửi pha chế
  const handleCreatePOSOrder = () => {
    if (currentShift.isClosed) {
      setPosMessage({
        text: 'Thu ngân chưa mở ca làm việc! Vui lòng chuyển sang tab Mở ca mới.',
        isError: true,
      });
      return;
    }
    if (posLines.length === 0) {
      setPosMessage({ text: 'Vui lòng chọn ít nhất một món.', isError: true });
      return;
    }

    const check = validateCartBeforeSubmit(posLines);
    if (!check.valid) {
      setStockConflictsModal(check.conflicts);
      return;
    }

    if (posAppendTargetOrder) {
      const res = appendItemsToOrder(posAppendTargetOrder.id, posLines, {
        note: posCustomerNote.trim() || undefined,
        performedBy: 'Thu ngân',
      });
      if (!res.success) {
        if (res.conflicts && res.conflicts.length > 0) {
          setStockConflictsModal(res.conflicts);
          return;
        }
        setPosMessage({ text: res.error || 'Không thể bổ sung món vào đơn.', isError: true });
        return;
      }
      setLastCreatedOrderId(posAppendTargetOrder.id);
      setPosMessage({
        text: `Đã bổ sung ${posLines.reduce((s, l) => s + l.quantity, 0)} món vào đơn ${
          posAppendTargetOrder.id
        } (Bàn ${posTable}) và đẩy ngay sang KDS!`,
        isError: false,
      });
      setPosLines([]);
      setPosCustomerNote('');
      setPosAppendTargetOrderId(null);
      return;
    }

    if (canSettlePayment && posPayNow) {
      if (posPaymentMethod === 'Tiền mặt' && posPayState.cashGiven < posFinalTotal) {
        setPosMessage({
          text: `Tiền khách đưa chưa đủ! Còn thiếu ${(posFinalTotal - posPayState.cashGiven).toLocaleString('vi-VN')} VND.`,
          isError: true,
        });
        return;
      }
      if (posPaymentMethod === 'Chuyển khoản / QR') {
        setPosQrProvider('VietQR');
        setPosQrRef(`TN${Date.now().toString().slice(-5)}`);
        setShowPosQrModal(true);
        return;
      }
      if (posPaymentMethod === 'Ví điện tử (MoMo / ZaloPay)') {
        setPosQrProvider(posPayState.eWalletProvider);
        setPosQrRef(`TN${Date.now().toString().slice(-5)}`);
        setShowPosQrModal(true);
        return;
      }
      if (posPaymentMethod === 'Thẻ ngân hàng' && !posPayState.cardPosApproved) {
        setPosMessage({
          text: 'Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi hoàn tất đơn!',
          isError: true,
        });
        return;
      }
    }

    executeCreatePOSOrder(canSettlePayment && posPayNow);
  };

  const handleAcceptConflictAdjustment = () => {
    if (!stockConflictsModal) return;
    const conflictMap = new Map<string, number>();
    stockConflictsModal.forEach((c) => conflictMap.set(c.lineId, c.availableMaxQty));

    setPosLines((prev) =>
      prev
        .map((line) => {
          if (conflictMap.has(line.id)) {
            return { ...line, quantity: conflictMap.get(line.id)! };
          }
          return line;
        })
        .filter((line) => line.quantity > 0)
    );
    setStockConflictsModal(null);
    setPosMessage({
      text: 'Đã điều chỉnh giỏ POS về mức còn lại. Vui lòng kiểm tra và bấm Gửi lệnh sang KDS lại!',
      isError: true,
    });
  };

  const handleExecutePayment = (methodOverride?: string, amountOverride?: number) => {
    if (!livePayOrder) return;
    if (currentShift.isClosed) {
      setPayError('Thu ngân chưa mở ca làm việc! Không thể thu tiền khi ca đang đóng.');
      return;
    }
    setPayError(null);
    const usedMethod = methodOverride || payMethod;

    if (!methodOverride) {
      if (usedMethod === 'Chuyển khoản / QR') {
        setSettleQrProvider('VietQR');
        setShowSettleQrModal(true);
        return;
      }
      if (usedMethod === 'Ví điện tử (MoMo / ZaloPay)') {
        setSettleQrProvider(settlePayState.eWalletProvider);
        setShowSettleQrModal(true);
        return;
      }
      if (usedMethod === 'Thẻ ngân hàng' && !settlePayState.cardPosApproved) {
        setPayError('Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi thu tiền!');
        return;
      }
      if (usedMethod === 'Tiền mặt' && settlePayState.cashGiven < livePayOrder.total) {
        setPayError(
          `Tiền khách đưa chưa đủ! Còn thiếu ${(livePayOrder.total - settlePayState.cashGiven).toLocaleString('vi-VN')} VND.`
        );
        return;
      }
    }

    const usedAmount =
      amountOverride ??
      (usedMethod === 'Tiền mặt' ? settlePayState.cashGiven : livePayOrder.total);
    const res = payOrder(livePayOrder.id, usedMethod, usedAmount);
    if (!res.success) {
      setPayError(res.error || 'Thanh toán không thành công');
      return;
    }
    setShowSettleQrModal(false);
    setPaySuccessChange(res.change ?? 0);
  };

  // Keyboard shortcuts (F2: Tạo đơn mới, F3: Tìm khách hàng, F9: Tính tiền, Esc: Đóng popup, Enter: Xác nhận)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        if (!canPosOrder) return;
        e.preventDefault();
        handleNewOrder();
        if (selectedPayOrder) setSelectedPayOrder(null);
        if (actionModal) setActionModal(null);
      } else if (e.key === 'F3') {
        if (!canManageMembers) return;
        e.preventDefault();
        setActiveTab('khachhang');
        if (selectedPayOrder) setSelectedPayOrder(null);
        if (actionModal) setActionModal(null);
        setTimeout(() => {
          memberSearchInputRef.current?.focus();
          memberSearchInputRef.current?.select();
        }, 60);
      } else if (e.key === 'F9') {
        if (!canSettlePayment) return;
        e.preventDefault();
        if (livePayOrder) {
          if (paySuccessChange === null) {
            handleExecutePayment();
          } else {
            onPrintReceipt(livePayOrder.id);
            setSelectedPayOrder(null);
          }
        } else {
          if (currentShift.isClosed) return;
          setActiveTab('thanhtoan');
          if (pendingOrders.length > 0) {
            const firstPending = pendingOrders[0];
            setSelectedPayOrder(firstPending);
            setSettleMemberPhone(firstPending.memberPhone || '');
            setSettlePointsToUse(firstPending.pointsUsed || 0);
            setSettleMemberFeedback(null);
            setAmountGiven(firstPending.total);
            setSettlePayState(createInitialDirectPaymentState(firstPending.total));
            const matchedMethod = POS_PAYMENT_METHODS.find((m) => m.id === firstPending.paymentMethod)?.id;
            setPayMethod(matchedMethod || 'Tiền mặt');
            setPayError(null);
            setPaySuccessChange(null);
          }
        }
      } else if (e.key === 'Enter') {
        if (livePayOrder) {
          const activeEl = document.activeElement;
          const isInputOrTextarea =
            activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT');
          if (!isInputOrTextarea) {
            e.preventDefault();
            if (paySuccessChange === null) {
              handleExecutePayment();
            } else {
              onPrintReceipt(livePayOrder.id);
              setSelectedPayOrder(null);
            }
          }
        }
      } else if (e.key === 'Escape') {
        if (transferFromTable !== null) {
          e.preventDefault();
          setTransferFromTable(null);
        } else if (mergeFromTable !== null) {
          e.preventDefault();
          setMergeFromTable(null);
        } else if (showSettleQrModal) {
          e.preventDefault();
          setShowSettleQrModal(false);
        } else if (showPosQrModal) {
          e.preventDefault();
          setShowPosQrModal(false);
        } else if (stockConflictsModal) {
          e.preventDefault();
          setStockConflictsModal(null);
        } else if (customizingProduct) {
          e.preventDefault();
          setCustomizingProduct(null);
        } else if (actionModal) {
          e.preventDefault();
          setActionModal(null);
          setModalFeedback(null);
        } else if (selectedPayOrder) {
          e.preventDefault();
          setSelectedPayOrder(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    livePayOrder,
    selectedPayOrder,
    paySuccessChange,
    pendingOrders,
    payMethod,
    amountGiven,
    settlePayState,
    currentShift.isClosed,
    actionModal,
    showSettleQrModal,
    showPosQrModal,
    stockConflictsModal,
    customizingProduct,
    transferFromTable,
    mergeFromTable,
    canPosOrder,
    canManageMembers,
    canSettlePayment,
  ]);

  const handleRegisterMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentShift.isClosed) {
      setRegMessage({ text: 'Thu ngân chưa mở ca làm việc! Vui lòng mở ca trước khi đăng ký hội viên.', isError: true });
      return;
    }
    if (!regName.trim() || !regPhone.trim()) {
      setRegMessage({ text: 'Vui lòng nhập họ tên và số điện thoại.', isError: true });
      return;
    }
    const res = registerMember(regName, regPhone, regEmail);
    if (!res.success) {
      setRegMessage({ text: res.error || 'Đăng ký thất bại.', isError: true });
    } else {
      setRegMessage({ text: `Đã tạo hồ sơ thành công cho hội viên ${regName}! Điểm: 0.` });
      setRegName('');
      setRegPhone('');
      setRegEmail('');
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 p-4">
      {/* Sub tabs for Cashier with keyboard indicators and top toolbar */}
      <div className="flex flex-wrap items-center justify-between border-b border-[#b9a496]/40 pb-2 gap-2">
        <div className="flex flex-wrap items-center gap-2 pb-1 max-w-full">
          {canPosOrder && (
            <>
              <button
                onClick={() => setActiveTab('order')}
                className={`px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === 'order'
                    ? 'bg-[#7d6254] text-white shadow-xs'
                    : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
                }`}
                title="Tạo đơn hàng mới (Phím tắt F2)"
              >
                <span>Order (POS)</span>
                <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                  activeTab === 'order' ? 'bg-black/25 text-white' : 'bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254]'
                }`}>F2</kbd>
              </button>
              <button
                onClick={() => setActiveTab('sodoban')}
                className={`px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === 'sodoban'
                    ? 'bg-[#7d6254] text-white shadow-xs'
                    : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
                }`}
                title="Sơ đồ bàn trực quan (Mở bàn, Gọi thêm món, Chuyển bàn, Gộp bàn)"
              >
                <LayoutGrid size={13} className="shrink-0" />
                <span>Sơ đồ bàn</span>
                {occupiedBranchTablesCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                      activeTab === 'sodoban'
                        ? 'bg-amber-400 text-stone-900'
                        : 'bg-orange-100 text-orange-800'
                    }`}
                  >
                    {occupiedBranchTablesCount}/{branchTables.length}
                  </span>
                )}
              </button>
            </>
          )}
          {canManageMembers && (
            <button
              onClick={() => setActiveTab('khachhang')}
              className={`px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'khachhang'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
              }`}
              title="Tìm kiếm & quản lý khách hàng (Phím tắt F3)"
            >
              <span>Khách hàng ({members.length})</span>
              <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                activeTab === 'khachhang' ? 'bg-black/25 text-white' : 'bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254]'
              }`}>F3</kbd>
            </button>
          )}
          {canSettlePayment && (
            <button
              onClick={() => setActiveTab('thanhtoan')}
              className={`relative px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'thanhtoan'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
              }`}
              title="Tính tiền & thu ngân (Phím tắt F9)"
            >
              <span>Thanh toán</span>
              {pendingOrders.length > 0 && (
                <span className="px-1.5 py-0.5 bg-red-600 text-white rounded-full text-[10px] whitespace-nowrap shrink-0">
                  {pendingOrders.length}
                </span>
              )}
              <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                activeTab === 'thanhtoan' ? 'bg-black/25 text-white' : 'bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254]'
              }`}>F9</kbd>
            </button>
          )}
          {canViewOrders && (
            <button
              onClick={() => setActiveTab('donhang')}
              className={`px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'donhang'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
              }`}
            >
              Danh sách đơn ({orders.filter((o) => getOrderBranchId(o) === activeBranchId).length})
            </button>
          )}
          {canManageShift && (
            <button
              onClick={() => setActiveTab('dongca')}
              className={`px-3.5 py-2 font-mont font-bold text-xs rounded-lg transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === 'dongca'
                  ? 'bg-[#7d6254] text-white shadow-xs'
                  : 'bg-white dark:bg-[#382f2a] hover:bg-[#f6eee6]'
              }`}
            >
              {currentShift.isClosed ? 'Mở ca mới' : 'Đóng ca (Z-Report)'}
            </button>
          )}
        </div>

        {/* Keyboard shortcut bar */}
        <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-[#7d6254] dark:text-[#c4aba1] bg-white/80 dark:bg-[#382f2a]/80 px-3 py-1.5 rounded-lg border border-[#b9a496]/40 shadow-2xs">
          <Keyboard size={13} className="text-[#7d6254]" />
          <span className="font-semibold text-[10px] uppercase tracking-wider">Phím tắt:</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496]/50 rounded text-[10px] font-mono font-bold">F2</kbd>
            <span>Tạo đơn mới</span>
          </span>
          <span className="text-[#b9a496]">•</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496]/50 rounded text-[10px] font-mono font-bold">F3</kbd>
            <span>Tìm khách hàng</span>
          </span>
          <span className="text-[#b9a496]">•</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496]/50 rounded text-[10px] font-mono font-bold">F9</kbd>
            <span>Tính tiền</span>
          </span>
          <span className="text-[#b9a496]">•</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496]/50 rounded text-[10px] font-mono font-bold">Esc</kbd>
            <span>Đóng</span>
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: 'easeInOut' }}
          className="w-full flex-1 min-h-0 flex flex-col"
        >
          {allowedTabs.length === 0 && (
            <div className="bg-white dark:bg-[#382f2a] rounded-2xl p-12 text-center border border-[#b9a496]/40 space-y-2">
              <Lock size={28} className="mx-auto text-stone-400" />
              <h3 className="font-mont font-bold text-base">
                Tài khoản chưa được cấp quyền truy cập màn hình Thu ngân
              </h3>
              <p className="text-xs text-stone-500">
                Vui lòng liên hệ Quản trị viên để kích hoạt quyền trong Ma trận Phân quyền (RBAC).
              </p>
            </div>
          )}

          {/* TAB 1: ORDER (POS) */}
          {activeTab === 'order' && canPosOrder && (
            <div className="space-y-3 flex-1 min-h-0 flex flex-col">
              {/* A3: Dải thông báo trên màn Order khi có món còn <= 5 */}
              {lowStockProducts.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold">Dải cảnh báo tồn kho món:</span>
                    {lowStockProducts.map((item) => {
                      const unit = item.product.category === 'Bánh' ? 'cái' : 'ly';
                      return (
                        <span
                          key={item.product.id}
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            item.maxQty === 0
                              ? 'bg-red-100 text-red-700 border border-red-300'
                              : 'bg-amber-200/80 text-amber-900'
                          }`}
                        >
                          {item.maxQty === 0
                            ? `${item.product.name}: Hết nguyên liệu`
                            : `${item.product.name} chỉ còn tối đa ${item.maxQty} ${unit}`}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Products List (7 cols) */}
                <div className="lg:col-span-7 min-w-0 flex flex-col bg-white p-4 rounded-xl border border-[#b9a496]/40 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                    <h3 className="font-mont font-bold text-sm">
                      Thực đơn tại quầy ({products.length} món)
                    </h3>
                    <div className="relative sm:w-52">
                      <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        value={posSearch}
                        onChange={(e) => setPosSearch(e.target.value)}
                        placeholder="Tìm tên món / mã..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#b9a496]/50 bg-[#fdfbf9] dark:bg-[#2b2420] text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pb-2 mb-2">
                    {[
                      { id: 'Tất cả', label: 'Tất cả' },
                      { id: 'Cà phê', label: 'Cà phê' },
                      { id: 'Trà', label: 'Trà & Trà sữa' },
                      { id: 'Đá xay', label: 'Đá xay & Socola' },
                      { id: 'Nước ép', label: 'Nước ép & Soda' },
                      { id: 'Bánh', label: 'Bánh ngọt' },
                    ].map((cat) => {
                      const count =
                        cat.id === 'Tất cả'
                          ? products.length
                          : products.filter((p) => p.category === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setPosCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition ${
                            posCategory === cat.id
                              ? 'bg-[#7d6254] text-white shadow-xs'
                              : 'bg-[#f6eee6] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] hover:bg-[#ebdcd1]'
                          }`}
                        >
                          {cat.label} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pr-1">
                    {products
                      .filter((p) => posCategory === 'Tất cả' || p.category === posCategory)
                      .filter((p) => {
                        const q = posSearch.trim().toLowerCase();
                        if (!q) return true;
                        return p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);
                      })
                      .map((p) => {
                      const maxInfo = getProductMaxQty(p.id, 'M', posLines);
                      const isPaused = p.isActive === false;
                      const isSoldOut = isPaused || maxInfo.maxQty <= 0;
                      const sizesToRender: CupSize[] = p.hasOptions ? ['S', 'M', 'L'] : ['M'];

                      return (
                        <div
                          key={p.id}
                          className={`p-3 rounded-xl border flex flex-col justify-between h-full min-w-0 transition-all relative ${
                            isSoldOut
                              ? 'opacity-45 grayscale cursor-not-allowed border-gray-300 select-none'
                              : 'border-[#b9a496]/40 hover:shadow-md hover:border-[#7d6254] bg-[#fdfbf9] dark:bg-[#44382f]/30'
                          }`}
                        >
                          <div>
                            <div
                              onClick={() => !isSoldOut && handleOpenQuickCustomize(p, 'M')}
                              className="relative mb-2 cursor-pointer group"
                              title={
                                p.hasOptions && p.category !== 'Bánh'
                                  ? 'Nhấn để chọn nhanh đường, đá, size & ghi chú'
                                  : 'Nhấn để thêm ghi chú cho món bánh'
                              }
                            >
                              <ProductImage src={p.imageUrl} alt={p.name} className="w-full h-24 rounded-lg" />
                              {!isSoldOut && (
                                <span className="absolute bottom-1.5 left-1.5 bg-white/90 dark:bg-stone-900/90 text-[#7d6254] dark:text-amber-300 text-[9px] px-1.5 py-0.5 rounded font-bold shadow inline-flex items-center gap-0.5 whitespace-nowrap">
                                  <SlidersHorizontal size={9} className="shrink-0" />
                                  {p.hasOptions && p.category !== 'Bánh' ? 'Đường / Đá / Note' : 'Ghi chú'}
                                </span>
                              )}
                              {isPaused ? (
                                <span className="absolute top-1.5 right-1.5 bg-stone-700 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow whitespace-nowrap">
                                  Tạm ngừng bán
                                </span>
                              ) : isSoldOut ? (
                                <span className="absolute top-1.5 right-1.5 bg-red-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow whitespace-nowrap">
                                  Hết nguyên liệu
                                </span>
                              ) : maxInfo.maxQty <= 5 ? (
                                <span className="absolute top-1.5 right-1.5 bg-amber-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow whitespace-nowrap">
                                  Chỉ còn tối đa {maxInfo.maxQty}
                                </span>
                              ) : (
                                <span className="absolute top-1.5 right-1.5 bg-black/60 text-white text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap">
                                  Còn tối đa {maxInfo.maxQty}
                                </span>
                              )}
                            </div>
                            <div
                              onClick={() => !isSoldOut && handleOpenQuickCustomize(p, 'M')}
                              className={!isSoldOut ? 'cursor-pointer' : ''}
                            >
                              <p className="font-bold text-xs line-clamp-2 leading-snug" title={p.name}>{p.name}</p>
                              <p className="text-[11px] font-extrabold text-[#7d6254] mt-0.5 tabular-nums">
                                {p.hasOptions
                                  ? `S: ${(p.priceBySize.S || p.priceBySize.M).toLocaleString('vi-VN')}đ · M: ${p.priceBySize.M.toLocaleString('vi-VN')}đ · L: ${(p.priceBySize.L || p.priceBySize.M).toLocaleString('vi-VN')}đ`
                                  : `${p.priceBySize.M.toLocaleString('vi-VN')} VND`}
                              </p>
                            </div>
                          </div>

                          {/* Size Selection Buttons (open Quick Customize pre-selected at Size) + 1-tap Fast Add */}
                          <div className="mt-2.5 flex items-center gap-1">
                            {sizesToRender.map((sz) => {
                              const szMax = getProductMaxQty(p.id, sz, posLines);
                              const isAtLimit = szMax.remainingAddable <= 0;
                              return (
                                <button
                                  key={sz}
                                  type="button"
                                  disabled={isSoldOut || szMax.maxQty <= 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenQuickCustomize(p, sz);
                                  }}
                                  className={`flex-1 py-1 px-1 rounded text-[10px] font-bold whitespace-nowrap transition inline-flex items-center justify-center ${
                                    isSoldOut || szMax.maxQty <= 0
                                      ? 'bg-stone-200 text-stone-400 cursor-not-allowed'
                                      : isAtLimit
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                      : 'bg-[#f6eee6] dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white text-[#7d6254] dark:text-stone-100 border border-[#b9a496]/50'
                                  }`}
                                  title={
                                    p.hasOptions && p.category !== 'Bánh'
                                      ? 'Mở nhanh tùy chỉnh Đường / Đá / Ghi chú'
                                      : 'Mở nhanh ghi chú cho món bánh'
                                  }
                                >
                                  {p.hasOptions && p.category !== 'Bánh' ? `Size ${sz}` : 'Ghi chú'}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              disabled={isSoldOut}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddProductToPOS(p, 'M');
                              }}
                              className="px-1.5 py-1 rounded text-[10px] font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300/70 disabled:opacity-40 transition shrink-0 inline-flex items-center justify-center"
                              title={
                                p.hasOptions && p.category !== 'Bánh'
                                  ? 'Thêm nhanh +1 Size M (100% đường, 100% đá)'
                                  : 'Thêm nhanh +1 phần vào đơn'
                              }
                            >
                              <Zap size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Current Order Summary (5 cols — Sticky Viewport Panel with Pinned Total & Checkout) */}
                <div className="lg:col-span-5 min-w-0 flex flex-col bg-white rounded-xl border border-[#b9a496]/50 shadow-md lg:sticky lg:top-20 lg:max-h-[calc(100vh-5.75rem)] overflow-hidden">
                  {/* Pinned Header: Mode, Table & Quick Actions */}
                  <div className="p-3.5 pb-2.5 border-b border-[#b9a496]/25 shrink-0 bg-white">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setPosMode('Tại bàn')}
                          className={`px-3 py-1 rounded-md text-xs font-bold border transition-all ${
                            posMode === 'Tại bàn' ? 'bg-[#7d6254] text-white border-[#7d6254]' : 'border-[#b9a496]'
                          }`}
                        >
                          Tại bàn
                        </button>
                        <button
                          onClick={() => setPosMode('Mang đi')}
                          className={`px-3 py-1 rounded-md text-xs font-bold border transition-all ${
                            posMode === 'Mang đi' ? 'bg-[#7d6254] text-white border-[#7d6254]' : 'border-[#b9a496]'
                          }`}
                        >
                          Mang đi
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {posMode === 'Tại bàn' && (
                          <div className="flex items-center gap-1 text-xs font-bold">
                            <span>Bàn:</span>
                            <select
                              aria-label="Chọn bàn"
                              value={posTable}
                              onChange={(e) => {
                                const nextTbl = Number(e.target.value);
                                setPosTable(nextTbl);
                                const existing = orders.find(
                                  (o) =>
                                    getOrderBranchId(o) === activeBranchId &&
                                    o.tableNumber === nextTbl &&
                                    o.status !== 'Hoàn tất' &&
                                    o.status !== 'Đã hủy' &&
                                    o.paymentStatus === 'Chưa thanh toán'
                                );
                                setPosAppendTargetOrderId(existing ? existing.id : null);
                              }}
                              className="border border-[#b9a496] rounded-md px-2 py-1 bg-white text-[#4a382d] font-bold cursor-pointer"
                            >
                              {branchTables.length > 0
                                ? branchTables.map((t) => (
                                    <option key={t.id} value={t.id} className="text-black">
                                      {t.name} ({t.area}){t.status === 'Có khách' ? ' • Có khách' : ''}
                                    </option>
                                  ))
                                : Array.from({ length: 10 }, (_, i) => (
                                    <option key={i + 1} value={i + 1} className="text-black">
                                      Bàn {i + 1}
                                    </option>
                                  ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMapTable(posTable);
                                setActiveTab('sodoban');
                              }}
                              className="px-2 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 text-[10px] font-bold flex items-center gap-1"
                              title="Chọn bàn trực quan trên Sơ đồ bàn"
                            >
                              <LayoutGrid size={11} />
                              <span>Sơ đồ</span>
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleNewOrder}
                          className="px-2 py-1 bg-[#f6eee6] border border-[#b9a496] hover:bg-[#ebdcd1] text-[#7d6254] font-bold text-[11px] rounded-md transition-all flex items-center gap-1 shadow-2xs"
                          title="Xóa giỏ & tạo đơn mới (Phím tắt F2)"
                        >
                          <Plus size={12} />
                          <span>Đơn mới</span>
                          <kbd className="px-1 py-0.2 bg-white/70 border border-[#b9a496]/40 rounded text-[9px] font-mono font-bold">F2</kbd>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Middle: Cart Items + Promo/Member/Payment Options */}
                  <div className="flex-1 overflow-y-auto min-h-0 p-3.5 space-y-3">
                    {/* Append-to-order banner when selected table has an open order */}
                    {posMode === 'Tại bàn' && posAppendTargetOrder ? (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-900">
                            Đang gọi thêm vào đơn <span className="font-mono">{posAppendTargetOrder.id}</span> (Bàn {posTable})
                          </span>
                          <button
                            type="button"
                            onClick={() => setPosAppendTargetOrderId(null)}
                            className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-bold text-stone-700"
                          >
                            Tạo đơn mới
                          </button>
                        </div>
                        <div className="text-stone-600">
                          Đơn cũ: <strong>{posAppendTargetOrder.total.toLocaleString('vi-VN')}đ</strong> · Món mới sẽ cộng dồn vào đơn này & đẩy sang KDS.
                        </div>
                      </div>
                    ) : posMode === 'Tại bàn' && posActiveOrderOnSelectedTable ? (
                      <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 text-[11px] flex items-center justify-between gap-2">
                        <span className="text-sky-900">
                          Bàn {posTable} đang có đơn <strong className="font-mono">{posActiveOrderOnSelectedTable.id}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPosAppendTargetOrderId(posActiveOrderOnSelectedTable.id)}
                          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold shrink-0"
                        >
                          Bổ sung vào đơn này
                        </button>
                      </div>
                    ) : null}

                    {/* Order items with Size S/M/L, Sugar %, Ice %, Note & maxQty blocking */}
                    <div className="space-y-2.5">
                      {posLines.map((line) => {
                        const prod = products.find((p) => p.id === line.productId);
                        const lineMaxInfo = getProductMaxQty(line.productId, line.size, posLines, line.id);
                        const isAtMax = line.quantity >= lineMaxInfo.maxQty;

                        return (
                          <div
                            key={line.id}
                            className="p-2.5 bg-[#f6eee6] dark:bg-[#44382f] rounded-xl text-xs space-y-2 border border-[#b9a496]/40"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-bold">{line.productName}</p>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      lineMaxInfo.maxQty <= 5 || isAtMax
                                        ? 'bg-amber-200 text-amber-900 border border-amber-400'
                                        : 'bg-white/70 dark:bg-black/30 text-stone-600 dark:text-stone-300'
                                    }`}
                                  >
                                    Còn tối đa {lineMaxInfo.maxQty}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#7d6254] font-bold">
                                  {prod?.hasOptions && prod.category !== 'Bánh' ? `Size ${line.size} · ` : ''}
                                  {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} VND ({line.unitPrice.toLocaleString('vi-VN')}đ/món)
                                </p>
                                {line.toppings && line.toppings.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {line.toppings.map((tp) => (
                                      <span
                                        key={tp}
                                        className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[10px] font-bold"
                                      >
                                        + {tp}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSetPosLineQty(line, line.quantity - 1)}
                                  className="w-6 h-6 bg-white dark:bg-black/30 rounded flex items-center justify-center font-bold"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={Math.max(1, lineMaxInfo.maxQty)}
                                  value={line.quantity}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    if (isNaN(val)) return;
                                    handleSetPosLineQty(line, val);
                                  }}
                                  className="w-10 text-center font-bold bg-white dark:bg-black/30 rounded py-0.5 border border-[#b9a496]/50"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isAtMax) {
                                      setPosMessage({
                                        text: `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`,
                                        isError: true,
                                      });
                                      return;
                                    }
                                    handleSetPosLineQty(line, line.quantity + 1);
                                  }}
                                  className={`w-6 h-6 rounded flex items-center justify-center font-bold ${
                                    isAtMax
                                      ? 'bg-stone-200 dark:bg-stone-700 text-stone-400 cursor-not-allowed'
                                      : 'bg-white dark:bg-black/30 hover:bg-stone-100'
                                  }`}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            {/* Size + Sugar (Giảm đường) + Ice (Giảm đá) Customization */}
                            {prod?.hasOptions && (
                              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#b9a496]/25">
                                <div>
                                  <span className="text-[10px] font-bold text-gray-500 block mb-0.5">Chọn Size:</span>
                                  <div className="flex gap-1">
                                    {(['S', 'M', 'L'] as CupSize[]).map((sz) => (
                                      <button
                                        key={sz}
                                        type="button"
                                        onClick={() => handleSetPosLineSize(line, sz)}
                                        className={`flex-1 py-0.5 rounded text-[10px] font-bold border transition ${
                                          line.size === sz
                                            ? 'bg-[#7d6254] text-white border-[#7d6254]'
                                            : 'bg-white dark:bg-black/20 border-[#b9a496]/50'
                                        }`}
                                      >
                                        {sz}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <span className="text-[10px] font-bold text-gray-500 block mb-0.5">Giảm đường:</span>
                                  <select
                                    value={line.sugar}
                                    onChange={(e) =>
                                      handleUpdatePosLineOption(line.id, { sugar: Number(e.target.value) })
                                    }
                                    className="w-full py-0.5 px-1 rounded border border-[#b9a496]/60 bg-white dark:bg-stone-800 text-[10px] font-bold"
                                  >
                                    {[100, 70, 50, 30, 0].map((v) => (
                                      <option key={v} value={v}>
                                        {v === 100 ? '100% đường' : v === 0 ? '0% (Không đường)' : `${v}% đường`}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <span className="text-[10px] font-bold text-gray-500 block mb-0.5">Giảm đá:</span>
                                  <select
                                    value={line.ice}
                                    onChange={(e) =>
                                      handleUpdatePosLineOption(line.id, { ice: Number(e.target.value) })
                                    }
                                    className="w-full py-0.5 px-1 rounded border border-[#b9a496]/60 bg-white dark:bg-stone-800 text-[10px] font-bold"
                                  >
                                    {[100, 70, 50, 30, 0].map((v) => (
                                      <option key={v} value={v}>
                                        {v === 100 ? '100% đá' : v === 0 ? '0% (Không đá)' : `${v}% đá`}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            )}

                            {/* Per-item customer note */}
                            <div className="pt-1">
                              <input
                                type="text"
                                placeholder="Ý kiến khách cho món này (VD: ít ngọt, đá để riêng, không lấy ống hút...)"
                                value={line.note || ''}
                                onChange={(e) =>
                                  handleUpdatePosLineOption(line.id, { note: e.target.value })
                                }
                                className="w-full px-2 py-1 rounded border border-[#b9a496]/50 bg-white dark:bg-stone-800 text-[11px]"
                              />
                            </div>
                          </div>
                        );
                      })}
                      {posLines.length === 0 && (
                        <p className="text-xs text-gray-400 text-center py-6">
                          Chưa có món nào được chọn. Bấm +Size S / M / L trên món để thêm vào đơn.
                        </p>
                      )}
                    </div>

                    {/* Member, Promo Discount & Customer Note options */}
                    <div className="pt-2 border-t border-[#b9a496]/20 space-y-2 text-xs">
                      {/* Quick Discount / Promotion Selector — gated by promo.apply */}
                      {canApplyPromo && (
                        <div>
                          <label className="block font-bold text-[11px] mb-1">
                            Chọn giảm giá / Mã khuyến mãi:
                          </label>
                          <div className="flex flex-wrap gap-1 mb-1.5">
                            {validBranchPromos.map((p) => {
                                const isSelected = posPromoCode.toUpperCase() === p.code.toUpperCase();
                                const isEligible = posSubtotal >= p.minOrderValue;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                      setPosPromoCode(isSelected ? '' : p.code)
                                    }
                                    className={`px-2 py-1 rounded-md text-[10px] font-bold border transition ${
                                      isSelected
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : isEligible
                                        ? 'bg-[#f6eee6] dark:bg-stone-700 text-[#7d6254] dark:text-amber-300 border-[#b9a496]/60 hover:bg-[#7d6254] hover:text-white'
                                        : 'bg-stone-100 dark:bg-stone-800 text-gray-400 border-stone-200'
                                    }`}
                                    title={`Đơn tối thiểu ${p.minOrderValue.toLocaleString('vi-VN')}đ`}
                                  >
                                    {p.code} (-{p.type === 'pct' ? `${p.value}%` : `${p.value.toLocaleString('vi-VN')}đ`})
                                  </button>
                                );
                              })}
                          </div>
                          <input
                            type="text"
                            placeholder="Nhập hoặc chọn mã khuyến mãi phía trên"
                            value={posPromoCode}
                            onChange={(e) => setPosPromoCode(e.target.value)}
                            className="w-full px-2.5 py-1.5 border rounded-lg bg-transparent border-[#b9a496] uppercase text-xs"
                          />
                          {activePosPromo && posSubtotal < activePosPromo.minOrderValue && (
                            <p className="text-[10px] text-amber-600 font-semibold mt-0.5">
                              Đơn tối thiểu {activePosPromo.minOrderValue.toLocaleString('vi-VN')}đ để áp dụng mã {activePosPromo.code}.
                            </p>
                          )}
                        </div>
                      )}

                      <MemberLoyaltySelector
                        members={members}
                        phone={posMemberPhone}
                        onPhoneChange={setPosMemberPhone}
                        pointsToUse={posPointsToUse}
                        onPointsToUseChange={setPosPointsToUse}
                        subtotal={posSubtotal}
                        promoDiscount={posPromoDiscount}
                        inputRef={posMemberPhoneRef}
                        onOpenDirectory={() => {
                          setActiveTab('khachhang');
                          setTimeout(() => memberSearchInputRef.current?.focus(), 60);
                        }}
                      />

                      {/* Order-level Customer Feedback / Note */}
                      <div>
                        <label className="block font-bold text-[11px] mb-1">
                          Ý kiến / Yêu cầu của khách hàng khi gọi món:
                        </label>
                        <input
                          type="text"
                          placeholder="VD: Mang ra cùng lúc, khách cần thêm giấy ăn, ít ngọt toàn đơn..."
                          value={posCustomerNote}
                          onChange={(e) => setPosCustomerNote(e.target.value)}
                          className="w-full px-2.5 py-1.5 border rounded-lg bg-transparent border-[#b9a496]"
                        />
                      </div>

                      {/* POS Payment Method Selector — gated by payment.settle */}
                      {canSettlePayment && (
                        <div className="pt-2 border-t border-[#b9a496]/25 space-y-2">
                          <label className="block font-bold text-[11px]">
                            Hình thức thanh toán:
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            {POS_PAYMENT_METHODS.map((opt) => {
                              const Icon = opt.icon;
                              const isSelected = posPaymentMethod === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setPosPaymentMethod(opt.id)}
                                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition ${
                                    isSelected
                                      ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                                      : 'bg-white dark:bg-stone-800 border-[#b9a496]/60 hover:border-[#7d6254]'
                                  }`}
                                >
                                  <Icon size={13} className="shrink-0" />
                                  <span className="truncate">{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPosPayNow(true)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                                posPayNow
                                  ? 'bg-[#4f7d5c] text-white border-[#4f7d5c] shadow-xs'
                                  : 'bg-transparent text-stone-500 border-[#b9a496]/60'
                              }`}
                            >
                              Thanh toán ngay tại quầy
                            </button>
                            <button
                              type="button"
                              onClick={() => setPosPayNow(false)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                                !posPayNow
                                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border-amber-400'
                                  : 'bg-transparent text-stone-500 border-[#b9a496]/60'
                              }`}
                            >
                              Thanh toán sau
                            </button>
                          </div>

                          {/* Direct Interactive Payment Controls for Selected Method */}
                          {posPayNow && !posAppendTargetOrder && (
                            <DirectPaymentPanel
                              paymentMethod={posPaymentMethod}
                              totalAmount={posFinalTotal}
                              state={posPayState}
                              onChange={setPosPayState}
                              disabled={currentShift.isClosed}
                              onOpenQr={(provider) => {
                                if (posLines.length === 0) return;
                                const check = validateCartBeforeSubmit(posLines);
                                if (!check.valid) {
                                  setStockConflictsModal(check.conflicts);
                                  return;
                                }
                                setPosQrProvider(provider);
                                setPosQrRef(`TN${Date.now().toString().slice(-5)}`);
                                setShowPosQrModal(true);
                              }}
                            />
                          )}
                        </div>
                      )}
                    </div>

                    {posMessage && (
                      <div
                        className={`p-2.5 rounded-lg text-xs font-bold flex items-center justify-between gap-2 ${
                          posMessage.isError
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-green-100 text-green-800 border border-green-300'
                        }`}
                      >
                        <span>{posMessage.text}</span>
                        {!posMessage.isError && lastCreatedOrderId && (
                          <button
                            type="button"
                            onClick={() => onPrintReceipt(lastCreatedOrderId)}
                            className="px-2.5 py-1 rounded-md bg-[#7d6254] hover:bg-[#684f42] text-white text-[10px] font-bold shrink-0 flex items-center gap-1"
                          >
                            <Printer size={11} />
                            <span>In HĐ</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Pinned Checkout Footer (Always visible inside viewport) */}
                  <div className="p-3.5 pt-2.5 border-t-2 border-[#b9a496]/35 bg-[#fdfbf9] shrink-0 space-y-1.5">
                    <div className="flex justify-between items-center text-xs text-gray-500">
                      <span>Tạm tính:</span>
                      <span>{posSubtotal.toLocaleString('vi-VN')} VND</span>
                    </div>
                    {posLoyalty.tierDiscount > 0 && posMember && (
                      <div className="flex justify-between items-center text-xs font-bold text-emerald-600">
                        <span>Ưu đãi Hạng {posMember.tier} (-{posLoyalty.tierDiscountPct}%):</span>
                        <span>-{posLoyalty.tierDiscount.toLocaleString('vi-VN')} VND</span>
                      </div>
                    )}
                    {posPromoDiscount > 0 && (
                      <div className="flex justify-between items-center text-xs font-bold text-emerald-600">
                        <span>Giảm giá ({activePosPromo?.code}):</span>
                        <span>-{posPromoDiscount.toLocaleString('vi-VN')} VND</span>
                      </div>
                    )}
                    {posLoyalty.pointsDiscount > 0 && (
                      <div className="flex justify-between items-center text-xs font-bold text-emerald-600">
                        <span>Đổi {posLoyalty.pointsUsed} điểm:</span>
                        <span>-{posLoyalty.pointsDiscount.toLocaleString('vi-VN')} VND</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-sm font-mont font-bold">
                      <span>Tổng thanh toán:</span>
                      <span className="text-lg text-[#7d6254]">
                        {posFinalTotal.toLocaleString('vi-VN')} VND
                      </span>
                    </div>
                    {posMember && posSubtotal > 0 && (
                      <div className="flex justify-between items-center text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <span className="flex items-center gap-1">
                          <Sparkles size={12} />
                          Tích lũy dự kiến ({posMember.name}):
                        </span>
                        <span>+{posLoyalty.pointsEarned} điểm</span>
                      </div>
                    )}
                    <button
                      onClick={handleCreatePOSOrder}
                      disabled={currentShift.isClosed || posLines.length === 0}
                      className="w-full py-2.5 bg-[#7d6254] hover:bg-[#684f42] disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-mont font-bold rounded-xl text-xs transition-all shadow-md active:scale-98"
                    >
                      {currentShift.isClosed
                        ? 'CHƯA MỞ CA — TẠM KHÓA TẠO ĐƠN'
                        : posAppendTargetOrder
                        ? `BỔ SUNG VÀO ĐƠN ${posAppendTargetOrder.id} & ĐẨY SANG KDS`
                        : canSettlePayment && posPayNow && posPaymentMethod === 'Chuyển khoản / QR'
                        ? 'MỞ MÃ VIETQR & GỬI SANG KDS'
                        : canSettlePayment && posPayNow && posPaymentMethod === 'Ví điện tử (MoMo / ZaloPay)'
                        ? `MỞ MÃ QR ${posPayState.eWalletProvider.toUpperCase()} & GỬI SANG KDS`
                        : canSettlePayment && posPayNow
                        ? `XÁC NHẬN THU TIỀN (${posPaymentMethod.toUpperCase()}) & GỬI KDS`
                        : 'GỬI LỆNH SANG KDS PHA CHẾ (TT SAU)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

      {/* TAB 1B: SƠ ĐỒ BÀN TRỰC QUAN CHO THU NGÂN (UC-04 & UC-16) */}
      {activeTab === 'sodoban' && canPosOrder && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#382f2a] p-4 rounded-xl border border-[#b9a496]/40 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {['Tất cả', 'Tầng 1', 'Tầng 2', 'Sân vườn'].map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setMapAreaFilter(area)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    mapAreaFilter === area
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'bg-[#f6eee6] dark:bg-[#2b2420] text-[#7d6254] dark:text-[#efe4da]'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4 text-xs text-stone-500 dark:text-stone-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Trống
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> Có khách
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Có món sẵn sàng
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {branchTables
              .filter((t) => mapAreaFilter === 'Tất cả' || t.area === mapAreaFilter)
              .map((table) => {
                const st = getCashierTableStatus(table.id);
                const unpaidOrder = st.orders.find((o) => o.paymentStatus === 'Chưa thanh toán') || null;
                const primaryOrder = unpaidOrder || st.orders[0] || null;
                const totalAmt = st.orders.reduce((s, o) => s + o.total, 0);
                return (
                  <div
                    key={table.id}
                    onClick={() => {
                      setPosMode('Tại bàn');
                      setPosTable(table.id);
                      setPosAppendTargetOrderId(primaryOrder ? primaryOrder.id : null);
                      setSelectedMapTable(table.id);
                      setActiveTab('order');
                    }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 ${st.badge} ${
                      selectedMapTable === table.id ? 'ring-2 ring-[#7d6254] shadow-md' : 'shadow-xs'
                    }`}
                    title={`Nhấn để ${primaryOrder ? 'gọi thêm món cho' : 'mở bàn và tạo đơn POS cho'} ${table.name}`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-mont font-black text-base">{table.name}</div>
                        <div className="text-[11px] opacity-80">{table.area} · {table.seats} chỗ</div>
                      </div>
                      <span className={`w-3 h-3 rounded-full ${st.dot}`} />
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-black/10 flex items-center justify-between text-[11px] font-bold">
                      <span>{st.status}</span>
                      {totalAmt > 0 ? (
                        <span className="font-mono">{totalAmt.toLocaleString('vi-VN')}đ</span>
                      ) : (
                        <span className="text-[10px] opacity-75">Chạm gọi món →</span>
                      )}
                    </div>
                    {st.orders.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-black/10 flex items-center gap-1 flex-wrap">
                        {unpaidOrder && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPayOrder(unpaidOrder);
                              setSettleMemberPhone(unpaidOrder.memberPhone || '');
                              setSettlePointsToUse(unpaidOrder.pointsUsed || 0);
                              setSettleMemberFeedback(null);
                              setAmountGiven(unpaidOrder.total);
                              setSettlePayState(createInitialDirectPaymentState(unpaidOrder.total));
                              const matchedMethod = POS_PAYMENT_METHODS.find(
                                (m) => m.id === unpaidOrder.paymentMethod
                              )?.id;
                              setPayMethod(matchedMethod || 'Tiền mặt');
                              setPayError(null);
                              setPaySuccessChange(null);
                            }}
                            className="flex-1 py-1 px-1.5 rounded-md bg-[#4f7d5c] hover:bg-[#3f6749] text-white text-[10px] font-bold flex items-center justify-center gap-0.5 transition"
                            title="Thu tiền ngay"
                          >
                            <Banknote size={10} />
                            <span>Thu tiền</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMapTable(selectedMapTable === table.id ? null : table.id);
                          }}
                          className="px-1.5 py-1 rounded-md bg-white/85 hover:bg-white text-stone-800 text-[10px] font-bold transition"
                          title="Xem chi tiết đơn"
                        >
                          Xem
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTransferConflict(null);
                            setTransferFromTable(table.id);
                          }}
                          className="px-1.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold transition"
                          title="Chuyển bàn"
                        >
                          <ArrowRightLeft size={10} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMergeFromTable(table.id);
                          }}
                          className="px-1.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition"
                          title="Gộp bàn"
                        >
                          <GitMerge size={10} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {selectedMapTable !== null && (() => {
            const st = getCashierTableStatus(selectedMapTable);
            const unpaidOrder = st.orders.find((o) => o.paymentStatus === 'Chưa thanh toán') || null;
            const primaryOrder = unpaidOrder || st.orders[0] || null;
            return (
              <div className="bg-white p-5 rounded-2xl border border-[#b9a496]/50 shadow-md space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#b9a496]/30">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#7d6254] text-white font-mont font-black flex items-center justify-center">
                      {selectedMapTable}
                    </div>
                    <div>
                      <h4 className="font-mont font-bold text-sm">
                        Bàn {selectedMapTable} · {st.status}
                      </h4>
                      <p className="text-[11px] text-stone-500">
                        {st.orders.length > 0
                          ? `${st.orders.length} đơn đang phục vụ (${st.orders.map((o) => o.id).join(', ')})`
                          : 'Bàn đang trống — sẵn sàng mở bàn tạo đơn'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPosMode('Tại bàn');
                        setPosTable(selectedMapTable);
                        setPosAppendTargetOrderId(primaryOrder ? primaryOrder.id : null);
                        setActiveTab('order');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#7d6254] hover:bg-[#684f42] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <Plus size={13} className="shrink-0" />
                      <span>{primaryOrder ? `Gọi thêm vào ${primaryOrder.id}` : 'Mở bàn & Tạo đơn POS'}</span>
                    </button>

                    {unpaidOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPayOrder(unpaidOrder);
                          setSettleMemberPhone(unpaidOrder.memberPhone || '');
                          setSettlePointsToUse(unpaidOrder.pointsUsed || 0);
                          setSettleMemberFeedback(null);
                          setAmountGiven(unpaidOrder.total);
                          setSettlePayState(createInitialDirectPaymentState(unpaidOrder.total));
                          const matchedMethod = POS_PAYMENT_METHODS.find(
                            (m) => m.id === unpaidOrder.paymentMethod
                          )?.id;
                          setPayMethod(matchedMethod || 'Tiền mặt');
                          setPayError(null);
                          setPaySuccessChange(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#4f7d5c] hover:bg-[#3f6749] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                      >
                        <Banknote size={13} className="shrink-0" />
                        <span>Thu tiền ({unpaidOrder.total.toLocaleString('vi-VN')}đ)</span>
                      </button>
                    )}

                    {st.orders.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setTransferConflict(null);
                            setTransferFromTable(selectedMapTable);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <ArrowRightLeft size={13} className="shrink-0" />
                          <span>Chuyển bàn</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMergeFromTable(selectedMapTable)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <GitMerge size={13} className="shrink-0" />
                          <span>Gộp bàn</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {st.orders.length > 0 && (
                  <div className="space-y-2 text-xs">
                    {st.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3 rounded-xl bg-[#f6eee6]/60 dark:bg-[#2b2420] border border-[#b9a496]/30 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold font-mono text-[#7d6254] dark:text-amber-300">
                            {ord.id} · {ord.status} · {ord.paymentStatus}
                          </div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
                            {ord.lines
                              .map(
                                (l) =>
                                  `${l.quantity}x ${l.productName} (${l.size})${
                                    l.toppings && l.toppings.length > 0
                                      ? ` [+${l.toppings.join(', ')}]`
                                      : ''
                                  }`
                              )
                              .join(' · ')}
                          </div>
                        </div>
                        <div className="font-mono font-black text-sm">
                          {ord.total.toLocaleString('vi-VN')} đ
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: KHÁCH HÀNG & TÍCH ĐIỂM */}
      {activeTab === 'khachhang' && canManageMembers && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Registration Form */}
            <div className="bg-white dark:bg-[#382f2a] p-4 rounded-xl border border-[#b9a496]/40 shadow-xs">
              <h3 className="font-mont font-bold text-sm mb-3">Đăng ký thành viên tại quầy</h3>
              <form onSubmit={handleRegisterMemberSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Họ tên (*):</label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full px-2.5 py-2 border rounded-lg bg-transparent border-[#b9a496]"
                    placeholder="Nguyễn Văn A"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Số điện thoại (*):</label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full px-2.5 py-2 border rounded-lg bg-transparent border-[#b9a496]"
                    placeholder="0912345678"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Email (tùy chọn):</label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-2.5 py-2 border rounded-lg bg-transparent border-[#b9a496]"
                    placeholder="email@example.com"
                  />
                </div>
                {regMessage && (
                  <p
                    className={`font-bold ${
                      regMessage.isError ? 'text-red-500' : 'text-green-600'
                    }`}
                  >
                    {regMessage.text}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2 bg-[#7d6254] text-white font-bold rounded-lg hover:bg-[#684f42]"
                >
                  + LƯU HỒ SƠ THÀNH VIÊN
                </button>
              </form>
            </div>

            {/* Members Table */}
            <div className="md:col-span-2 bg-white dark:bg-[#382f2a] p-4 rounded-xl border border-[#b9a496]/40 shadow-xs overflow-x-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <h3 className="font-mont font-bold text-sm">Danh sách hội viên tích điểm</h3>
                
                {/* Search Customer Input (F3 shortcut target) */}
                <div className="relative w-full sm:w-72">
                  <input
                    ref={memberSearchInputRef}
                    type="text"
                    placeholder="Tìm tên hoặc SĐT hội viên (F3)..."
                    value={memberSearchQuery}
                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-12 py-1.5 border rounded-lg bg-transparent border-[#b9a496] text-xs focus:ring-2 focus:ring-[#7d6254] outline-none"
                  />
                  <Search size={14} className="absolute left-2.5 top-2.5 text-gray-400" />
                  <kbd className="absolute right-2 top-1.5 px-1.5 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496]/50 rounded text-[10px] font-mono font-bold text-[#7d6254]">
                    F3
                  </kbd>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[#b9a496]/40 text-[#7d6254]">
                      <th className="py-2 pr-3 whitespace-nowrap">Họ tên</th>
                      <th className="py-2 px-3 whitespace-nowrap">Số điện thoại</th>
                      <th className="py-2 px-3 whitespace-nowrap">Hạng thẻ &amp; Ưu đãi</th>
                      <th className="py-2 px-3 whitespace-nowrap">Điểm khả dụng / Tích lũy</th>
                      <th className="py-2 px-3 whitespace-nowrap">Lên hạng kế</th>
                      <th className="py-2 pl-3 text-right whitespace-nowrap">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#b9a496]/20">
                    {members
                      .filter(
                        (m) =>
                          m.name.toLowerCase().includes(memberSearchQuery.toLowerCase()) ||
                          m.phone.includes(memberSearchQuery)
                      )
                      .map((m) => {
                        const tierPct = getTierDiscountPercent(m.tier);
                        const nextInfo = getNextTierInfo(m.totalAccumulatedPoints);

                        return (
                          <tr key={m.id} className="hover:bg-[#f6eee6]/40">
                            <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{m.name}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{m.phone}</td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${getTierBadgeStyle(m.tier)}`}
                              >
                                {m.tier}
                                {tierPct > 0 ? ` (-${tierPct}%)` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                              <div className="font-bold text-[#7d6254] dark:text-amber-300">
                                {m.points} điểm{' '}
                                <span className="text-[10px] font-normal text-stone-500">
                                  ({(m.points * POINT_VALUE_VND).toLocaleString('vi-VN')}đ)
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-500">
                                Tổng tích lũy: {m.totalAccumulatedPoints} điểm
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-gray-500 min-w-[180px] whitespace-normal break-words">
                              {nextInfo.nextTier
                                ? `Còn ${nextInfo.neededPoints} điểm lên ${nextInfo.nextTier} (-${nextInfo.nextDiscountPct}%)`
                                : 'Hạng Kim cương tối đa (-20%)'}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setPosMemberPhone(m.phone);
                                  setPosPointsToUse(0);
                                  setActiveTab('order');
                                  setPosMessage({
                                    text: `Đã gán hội viên ${m.name} (${m.tier}${tierPct > 0 ? ` - giảm ${tierPct}%` : ''} · ${m.points} điểm) vào đơn POS!`,
                                    isError: false,
                                  });
                                }}
                                className="px-2.5 py-1 bg-[#7d6254] hover:bg-[#684f42] text-white rounded-md text-[10px] font-bold transition-all shadow-2xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                                title="Gán hội viên này vào đơn hàng hiện tại"
                              >
                                Gán vào đơn
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    {members.filter(
                      (m) =>
                        m.name.toLowerCase().includes(memberSearchQuery.toLowerCase()) ||
                        m.phone.includes(memberSearchQuery)
                    ).length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-gray-400">
                          Không tìm thấy hội viên nào khớp với "{memberSearchQuery}".
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: THANH TOÁN (PAYMENT LIST & SETTLE) */}
      {activeTab === 'thanhtoan' && canSettlePayment && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#382f2a] p-4 rounded-xl border border-[#b9a496]/40 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mont font-bold text-sm">
                Đơn hàng cần xử lý thanh toán ({pendingOrders.length})
              </h3>
              {canManageMembers && (
                <button
                  type="button"
                  disabled={currentShift.isClosed}
                  onClick={() => {
                    setShowTabQuickReg((prev) => !prev);
                    setTabQuickRegFeedback(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#f6eee6] dark:bg-[#44382f] hover:bg-[#7d6254] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed text-[#7d6254] dark:text-amber-200 border border-[#b9a496]/60 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                >
                  <UserPlus size={13} className="shrink-0" />
                  <span>{showTabQuickReg ? 'Đóng form ĐK hội viên' : 'Đăng ký hội viên mới'}</span>
                </button>
              )}
            </div>

            {canManageMembers && showTabQuickReg && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setTabQuickRegFeedback(null);
                  if (currentShift.isClosed) {
                    setTabQuickRegFeedback({
                      text: 'Thu ngân chưa mở ca làm việc! Vui lòng mở ca trước khi đăng ký hội viên.',
                      isError: true,
                    });
                    return;
                  }
                  if (!tabQuickRegName.trim() || !tabQuickRegPhone.trim()) {
                    setTabQuickRegFeedback({
                      text: 'Vui lòng nhập đầy đủ Họ tên và Số điện thoại.',
                      isError: true,
                    });
                    return;
                  }
                  const res = registerMember(tabQuickRegName, tabQuickRegPhone, tabQuickRegEmail);
                  if (!res.success || !res.member) {
                    setTabQuickRegFeedback({
                      text: res.error || 'Không thể đăng ký hội viên.',
                      isError: true,
                    });
                    return;
                  }
                  setTabQuickRegFeedback({
                    text: `Đã đăng ký hội viên ${res.member.name} (${res.member.phone}) thành công! Bạn có thể bấm "Thu tiền" để gắn vào đơn và tích điểm ngay.`,
                    isError: false,
                  });
                  setTabQuickRegName('');
                  setTabQuickRegPhone('');
                  setTabQuickRegEmail('');
                }}
                className="p-3 rounded-xl border border-[#b9a496]/60 bg-[#f6eee6]/55 dark:bg-stone-900/40 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#7d6254] dark:text-amber-300 inline-flex items-center gap-1.5">
                    <UserPlus size={13} /> Đăng ký hội viên nhanh tại quầy thu ngân
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTabQuickReg(false)}
                    className="p-1 rounded text-stone-400 hover:text-stone-700"
                  >
                    <X size={13} />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Họ và tên (*)"
                    value={tabQuickRegName}
                    onChange={(e) => setTabQuickRegName(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-white dark:bg-stone-900 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Số điện thoại (*)"
                    value={tabQuickRegPhone}
                    onChange={(e) => setTabQuickRegPhone(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-white dark:bg-stone-900 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                  />
                  <input
                    type="email"
                    placeholder="Email (tùy chọn)"
                    value={tabQuickRegEmail}
                    onChange={(e) => setTabQuickRegEmail(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-white dark:bg-stone-900 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]/30"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {tabQuickRegFeedback && (
                      <span
                        className={`text-[11px] font-bold ${
                          tabQuickRegFeedback.isError
                            ? 'text-red-600'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {tabQuickRegFeedback.text}
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#7d6254] hover:bg-[#684f42] text-white font-bold text-xs inline-flex items-center gap-1.5 transition shrink-0"
                  >
                    <UserPlus size={13} /> Lưu hội viên
                  </button>
                </div>
              </form>
            )}

            <div className="w-full overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#b9a496]/40 text-[#7d6254]">
                    <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                    <th className="py-2 px-3 whitespace-nowrap">Bàn</th>
                    <th className="py-2 px-3 whitespace-nowrap">Món</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Tổng tiền</th>
                    <th className="py-2 px-3 whitespace-nowrap">Hình thức</th>
                    <th className="py-2 pl-3 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#b9a496]/20">
                  {pendingOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#f6eee6]/40">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-bold font-mont text-[#7d6254]">{order.id}</div>
                        {order.memberPhone && (
                          <div className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            HV: {order.memberName || order.memberPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'}</td>
                      <td className="py-2.5 px-3 min-w-[180px] whitespace-normal break-words">
                        {order.lines.map((l) => `${l.quantity}x ${l.productName}`).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold font-mono tabular-nums text-sm text-[#7d6254] whitespace-nowrap">
                        {order.total.toLocaleString('vi-VN')} VND
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{order.paymentMethod}</td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            disabled={currentShift.isClosed}
                            onClick={() => {
                              setSelectedPayOrder(order);
                              setSettleMemberPhone(order.memberPhone || '');
                              setSettlePointsToUse(order.pointsUsed || 0);
                              setSettleMemberFeedback(null);
                              setAmountGiven(order.total);
                              setSettlePayState(createInitialDirectPaymentState(order.total));
                              const matchedMethod = POS_PAYMENT_METHODS.find((m) => m.id === order.paymentMethod)?.id;
                              setPayMethod(matchedMethod || 'Tiền mặt');
                              setPayError(null);
                              setPaySuccessChange(null);
                            }}
                            className="px-3 py-1 bg-[#4f7d5c] hover:bg-[#3f6749] disabled:bg-stone-400 disabled:cursor-not-allowed text-white font-bold rounded-md shadow-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                            title="Tính tiền đơn này (Phím tắt F9)"
                          >
                            <span>Thu tiền</span>
                            {order.id === pendingOrders[0]?.id && (
                              <kbd className="px-1 py-0.2 bg-black/25 text-white rounded text-[10px] font-mono font-bold">F9</kbd>
                            )}
                          </button>
                          <button
                            onClick={() => onPrintReceipt(order.id)}
                            className="px-2.5 py-1 bg-[#f6eee6] dark:bg-[#44382f] border border-[#b9a496] rounded-md hover:bg-gray-100 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                            title="In phiếu tạm tính"
                          >
                            <Printer size={13} className="shrink-0" />
                            <span>In bill</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pendingOrders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-400">
                        Không có đơn hàng nào đang chờ thanh toán.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DANH SÁCH ĐƠN HÀNG */}
      {activeTab === 'donhang' && canViewOrders && (
        <div className="bg-white p-4 rounded-xl border border-[#b9a496]/40 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mont font-bold text-sm">Danh sách đơn hàng</h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Tìm mã đơn, bàn, SĐT hội viên..."
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  className="pl-7 pr-2.5 py-1 border rounded-lg bg-[#f6eee6]/50 border-[#b9a496] text-xs w-56"
                />
              </div>
              <label className="font-bold text-gray-600 inline-flex items-center gap-1 whitespace-nowrap">
                <Calendar size={14} className="text-[#7d6254] shrink-0" />
                <span>Ngày ca:</span>
              </label>
              <input
                type="date"
                value={orderListDateFilter}
                onChange={(e) => setOrderListDateFilter(e.target.value)}
                className="px-2.5 py-1 border rounded-lg bg-[#f6eee6]/50 border-[#b9a496] font-mont text-xs"
              />
              {orderListDateFilter && (
                <button
                  type="button"
                  onClick={() => setOrderListDateFilter('')}
                  className="px-2 py-1 rounded-lg bg-stone-200 font-bold text-[11px] whitespace-nowrap shrink-0"
                >
                  Tất cả ngày
                </button>
              )}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#b9a496]/40 text-[#7d6254]">
                  <th className="py-2 pr-3 whitespace-nowrap">Mã đơn</th>
                  <th className="py-2 px-3 whitespace-nowrap">Ngày mở ca</th>
                  <th className="py-2 px-3 whitespace-nowrap">Thời gian</th>
                  <th className="py-2 px-3 whitespace-nowrap">Bàn</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Tổng tiền</th>
                  <th className="py-2 px-3 whitespace-nowrap">Trạng thái món</th>
                  <th className="py-2 px-3 whitespace-nowrap">Thanh toán</th>
                  <th className="py-2 pl-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#b9a496]/20">
                {orders
                  .filter((o) => getOrderBranchId(o) === activeBranchId)
                  .filter((o) => {
                    if (!orderListDateFilter) return true;
                    const oDate =
                      o.shiftDate ||
                      shifts.find((s) => s.id === o.shiftId)?.openedDate ||
                      currentShift.openedDate ||
                      getTodayLocalISO();
                    return oDate === orderListDateFilter;
                  })
                  .filter((o) => {
                    const q = orderSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    const tblLabel =
                      o.type === 'Tại bàn' ? `bàn ${o.tableNumber}` : 'mang đi';
                    return (
                      o.id.toLowerCase().includes(q) ||
                      tblLabel.includes(q) ||
                      (o.memberName || '').toLowerCase().includes(q) ||
                      (o.memberPhone || '').toLowerCase().includes(q)
                    );
                  })
                  .map((o) => {
                    const oDate =
                      o.shiftDate ||
                      shifts.find((s) => s.id === o.shiftId)?.openedDate ||
                      currentShift.openedDate ||
                      '';
                    return (
                  <tr
                    key={o.id}
                    id={`cashier-order-${o.id}`}
                    className={`transition-colors ${
                      highlightedOrderId === o.id
                        ? 'bg-amber-100/90 ring-2 ring-inset ring-amber-500'
                        : 'hover:bg-[#f6eee6]/40'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-bold font-mont text-[#7d6254] whitespace-nowrap">{o.id}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-stone-600 whitespace-nowrap">
                      {oDate ? formatDateVN(oDate) : '—'}
                      {o.shiftId ? ` (Ca #${o.shiftId})` : ''}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{o.createdAt}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {o.type === 'Tại bàn'
                        ? tables.find((t) => t.id === o.tableNumber)?.name || `Bàn ${o.tableNumber}`
                        : 'Mang đi'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold font-mono tabular-nums whitespace-nowrap">
                      {o.total.toLocaleString('vi-VN')} VND
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f6eee6] whitespace-nowrap shrink-0">
                        {o.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                            o.paymentStatus === 'Đã thanh toán'
                              ? 'bg-green-100 text-green-700'
                              : o.paymentStatus === 'Đã hoàn tiền'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {o.paymentStatus}
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-semibold text-stone-600 whitespace-nowrap shrink-0">
                          {o.paymentMethod}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          onClick={() => onPrintReceipt(o.id)}
                          className="px-2 py-1 bg-gray-100 rounded border hover:bg-gray-200 inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                          title="In hóa đơn"
                        >
                          <Printer size={12} className="shrink-0" />
                          <span>In</span>
                        </button>
                        {o.status !== 'Hoàn tất' && o.status !== 'Đã hủy' && (
                          <button
                            disabled={currentShift.isClosed}
                            onClick={() => {
                              setActionModal({ type: 'cancel', orderId: o.id });
                              setActionReason('');
                              setModalFeedback(null);
                            }}
                            className="px-2 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0"
                          >
                            Hủy
                          </button>
                        )}
                        {o.paymentStatus === 'Đã thanh toán' &&
                          o.status !== 'Sẵn sàng' &&
                          o.status !== 'Hoàn tất' &&
                          o.status !== 'Đã hủy' && (
                            <button
                              disabled={currentShift.isClosed}
                              onClick={() => {
                                setActionModal({ type: 'refund', orderId: o.id });
                                setActionReason('');
                                setModalFeedback(null);
                              }}
                              className="px-2 py-1 bg-amber-100 text-amber-700 rounded hover:bg-amber-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold inline-flex items-center justify-center whitespace-nowrap shrink-0"
                            >
                              Hoàn tiền
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ĐÓNG CA (Z-REPORT) / MỞ CA */}
      {activeTab === 'dongca' && canManageShift && (
        <div className="max-w-2xl mx-auto w-full bg-white dark:bg-[#382f2a] p-6 rounded-2xl border border-[#b9a496]/40 shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-[#b9a496]/30 pb-3">
            <div>
              <h3 className="font-mont font-bold text-lg">
                {currentShift.isClosed ? 'Mở ca làm việc mới' : `Chốt ca ${currentShift.id} (Z-Report)`}
              </h3>
              <p className="text-xs text-gray-500">
                {currentShift.isClosed
                  ? 'Chọn ngày mở ca và nhập số tiền đầu ca để bắt đầu phiên bán hàng'
                  : `Ngày mở ca: ${
                      currentShift.openedDate ? formatDateVN(currentShift.openedDate) : formatDateVN(getTodayLocalISO())
                    } · Mở lúc ${currentShift.openedAt} · Tiền đầu ca: ${currentShift.initialCash.toLocaleString('vi-VN')} VND`}
              </p>
            </div>
          </div>

          {currentShift.isClosed ? (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1 flex items-center gap-1.5">
                  <Calendar size={14} className="text-[#7d6254]" />
                  <span>Ngày mở ca:</span>
                </label>
                <input
                  type="date"
                  value={shiftOpenDate}
                  onChange={(e) => setShiftOpenDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border rounded-lg bg-transparent border-[#b9a496] font-mont"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Số tiền đầu ca (VND):</label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={initialCashInput}
                  onChange={(e) => setInitialCashInput(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border rounded-lg bg-transparent border-[#b9a496] font-mont"
                />
              </div>
              {shiftError && (
                <div className="p-2.5 bg-red-100 text-red-700 rounded-lg font-bold flex items-center gap-1.5">
                  <AlertCircle size={15} />
                  <span>{shiftError}</span>
                </div>
              )}
              <button
                onClick={() => {
                  setShiftError('');
                  setShiftSuccess('');
                  const res = openShift(initialCashInput, shiftOpenDate);
                  if (!res.success) {
                    setShiftError(res.error || 'Không thể mở ca làm việc.');
                    return;
                  }
                  setOrderListDateFilter(shiftOpenDate);
                  setActiveTab('order');
                }}
                className="w-full py-3 bg-[#4f7d5c] text-white font-mont font-bold rounded-xl text-sm hover:bg-[#3f6749]"
              >
                XÁC NHẬN MỞ CA ({formatDateVN(shiftOpenDate)})
              </button>
            </div>
          ) : (
            (() => {
              const paidShiftOrders = orders.filter(
                (o) =>
                  getOrderBranchId(o) === activeBranchId &&
                  (!o.shiftId || o.shiftId === currentShift.id) &&
                  isPaidRevenueOrder(o)
              );
              const cashSalesTotal = paidShiftOrders
                .filter((o) => o.paymentMethod.includes('Tiền mặt'))
                .reduce((s, o) => s + o.total, 0);
              const transferCardTotal = paidShiftOrders
                .filter((o) => !o.paymentMethod.includes('Tiền mặt'))
                .reduce((s, o) => s + o.total, 0);
              const totalShiftRevenue = cashSalesTotal + transferCardTotal;
              const shiftTransactions = currentShift.transactions || [];
              const otherInTotal = shiftTransactions
                .filter((tx) => tx.type === 'thu')
                .reduce((s, tx) => s + tx.amount, 0);
              const otherOutTotal = shiftTransactions
                .filter((tx) => tx.type === 'chi')
                .reduce((s, tx) => s + tx.amount, 0);
              const expectedCash = currentShift.initialCash + cashSalesTotal + otherInTotal - otherOutTotal;
              const liveDiff = actualCashCounted - expectedCash;

              return (
            <div className="space-y-4 text-xs">
              {/* Phiếu Thu / Chi phát sinh trong ca (Gắn quyền RBAC: expense.manage) */}
              {canManageExpense && (
                <div className="p-3.5 rounded-xl border border-[#b9a496]/50 bg-stone-50/80 dark:bg-[#3f352e] space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h4 className="font-mont font-bold text-sm text-[#7d6254] dark:text-amber-300">
                        Phiếu Thu / Chi phát sinh trong ca
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Ghi nhận chi lặt vặt (mua đá, tiền lẻ, giao hàng) hoặc thu bổ sung; tự động tính vào két tiền chốt ca.
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg border border-[#b9a496]/50 overflow-hidden bg-white dark:bg-stone-800">
                      <button
                        type="button"
                        onClick={() => {
                          setTxType('chi');
                          setTxError('');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 transition ${
                          txType === 'chi'
                            ? 'bg-[#b5524a] text-white'
                            : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                        }`}
                      >
                        <ArrowUpRight size={13} /> Chi phát sinh
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTxType('thu');
                          setTxError('');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-bold flex items-center gap-1 transition ${
                          txType === 'thu'
                            ? 'bg-[#4f7d5c] text-white'
                            : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                        }`}
                      >
                        <ArrowDownLeft size={13} /> Thu phát sinh
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4">
                      <label className="block font-bold text-[11px] mb-1 text-stone-600 dark:text-stone-300">
                        Số tiền (VND)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={txAmount || ''}
                        onChange={(e) => {
                          setTxAmount(Math.max(0, Number(e.target.value)));
                          setTxError('');
                        }}
                        placeholder="VD: 50000"
                        className="w-full px-2.5 py-2 text-xs border rounded-lg bg-white dark:bg-stone-900 border-[#b9a496] font-mono tabular-nums text-right font-bold"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block font-bold text-[11px] mb-1 text-stone-600 dark:text-stone-300">
                        Lý do {txType === 'chi' ? 'chi' : 'thu'} (*)
                      </label>
                      <input
                        type="text"
                        value={txReason}
                        onChange={(e) => {
                          setTxReason(e.target.value);
                          setTxError('');
                        }}
                        placeholder={
                          txType === 'chi'
                            ? 'VD: Mua thêm đá viên / trả phí ship...'
                            : 'VD: Bổ sung tiền lẻ vào két...'
                        }
                        className="w-full px-2.5 py-2 text-xs border rounded-lg bg-white dark:bg-stone-900 border-[#b9a496]"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-end">
                      <button
                        type="button"
                        onClick={() => {
                          setTxError('');
                          setTxNotice('');
                          const res = addShiftTransaction(txType, txAmount, txReason);
                          if (!res.success) {
                            setTxError(res.error || 'Không thể lập phiếu thu/chi.');
                            return;
                          }
                          setTxAmount(0);
                          setTxReason('');
                          setTxNotice(
                            `Đã ghi nhận ${txType === 'thu' ? 'phiếu thu' : 'phiếu chi'} ${res.transaction?.id || ''}.`
                          );
                          setTimeout(() => setTxNotice(''), 3500);
                        }}
                        className={`w-full py-2 px-3 rounded-lg text-xs font-bold text-white transition flex items-center justify-center gap-1 ${
                          txType === 'chi'
                            ? 'bg-[#b5524a] hover:bg-[#96423c]'
                            : 'bg-[#4f7d5c] hover:bg-[#3f6749]'
                        }`}
                      >
                        <Plus size={14} /> Ghi nhận
                      </button>
                    </div>
                  </div>

                  {txError && (
                    <div className="p-2 bg-red-100 text-red-700 rounded-lg font-bold text-[11px] flex items-center gap-1.5">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{txError}</span>
                    </div>
                  )}
                  {txNotice && (
                    <div className="p-2 bg-emerald-100 text-emerald-800 rounded-lg font-bold text-[11px] flex items-center gap-1.5">
                      <CheckCircle2 size={14} className="shrink-0" />
                      <span>{txNotice}</span>
                    </div>
                  )}

                  {shiftTransactions.length > 0 && (
                    <div className="border-t border-[#b9a496]/30 pt-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-stone-500">
                        <span>Danh sách phiếu trong ca ({shiftTransactions.length})</span>
                        <span className="font-mono tabular-nums">
                          Thu: <b className="text-emerald-700">+{otherInTotal.toLocaleString('vi-VN')} đ</b> · Chi:{' '}
                          <b className="text-red-700">-{otherOutTotal.toLocaleString('vi-VN')} đ</b>
                        </span>
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                        {shiftTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`font-bold ${
                                    tx.type === 'thu' ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  {tx.type === 'thu' ? 'THU' : 'CHI'}
                                </span>
                                <span className="font-mono text-stone-400">{tx.id}</span>
                                <span className="text-stone-400">· {tx.createdAt}</span>
                                <span className="text-stone-700 dark:text-stone-200 font-medium truncate">
                                  {tx.reason}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`font-mono tabular-nums font-bold ${
                                  tx.type === 'thu' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {tx.type === 'thu' ? '+' : '-'}
                                {tx.amount.toLocaleString('vi-VN')} đ
                              </span>
                              <button
                                type="button"
                                title="Xóa phiếu này"
                                onClick={() => {
                                  const res = deleteShiftTransaction(tx.id);
                                  if (!res.success) {
                                    setTxError(res.error || 'Không thể xóa phiếu.');
                                  }
                                }}
                                className="p-1 text-stone-400 hover:text-red-600 transition"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3.5 bg-[#f6eee6] dark:bg-[#44382f] rounded-xl space-y-2">
                <div className="flex justify-between">
                  <span>Tiền mặt đầu ca:</span>
                  <b className="font-mono tabular-nums">{currentShift.initialCash.toLocaleString('vi-VN')} VND</b>
                </div>
                <div className="flex justify-between">
                  <span>Doanh thu Tiền mặt trong ca:</span>
                  <b className="font-mono tabular-nums">{cashSalesTotal.toLocaleString('vi-VN')} VND</b>
                </div>
                {(otherInTotal > 0 || otherOutTotal > 0 || canManageExpense) && (
                  <>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                      <span>Thu phát sinh trong ca:</span>
                      <b className="font-mono tabular-nums">+{otherInTotal.toLocaleString('vi-VN')} VND</b>
                    </div>
                    <div className="flex justify-between text-red-700 dark:text-red-300">
                      <span>Chi phát sinh trong ca:</span>
                      <b className="font-mono tabular-nums">-{otherOutTotal.toLocaleString('vi-VN')} VND</b>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-blue-700 dark:text-blue-300">
                  <span>Doanh thu Chuyển khoản / QR &amp; Thẻ (gộp):</span>
                  <b className="font-mono tabular-nums">{transferCardTotal.toLocaleString('vi-VN')} VND</b>
                </div>
                <div className="flex justify-between border-t border-[#b9a496]/30 pt-1.5 font-bold">
                  <span>Tổng doanh thu ca ({paidShiftOrders.length} đơn đã thanh toán):</span>
                  <span className="font-mono tabular-nums">{totalShiftRevenue.toLocaleString('vi-VN')} VND</span>
                </div>
                <div className="flex justify-between text-[#7d6254] dark:text-amber-300 font-mont font-bold text-sm border-t border-[#b9a496]/30 pt-1.5">
                  <span>Tiền mặt kỳ vọng trong két (Đầu ca + Tiền mặt + Thu − Chi):</span>
                  <span className="font-mono tabular-nums">{expectedCash.toLocaleString('vi-VN')} VND</span>
                </div>
              </div>

              {canManageShift && (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                      <label className="font-bold">Số tiền mặt đếm thực tế trong két (*) — bước nhảy 1.000đ:</label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActualCashCounted(expectedCash)}
                          className="px-2 py-0.5 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-[11px] transition"
                        >
                          Điền khớp két
                        </button>
                        <span
                          className={`font-mono tabular-nums font-bold text-[11px] ${
                            liveDiff === 0
                              ? 'text-emerald-600'
                              : liveDiff > 0
                              ? 'text-blue-600'
                              : 'text-red-600'
                          }`}
                        >
                          {liveDiff === 0
                            ? 'Khớp két (0 đ)'
                            : liveDiff > 0
                            ? `Thừa +${liveDiff.toLocaleString('vi-VN')} đ`
                            : `Thiếu ${liveDiff.toLocaleString('vi-VN')} đ`}
                        </span>
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={actualCashCounted}
                      onChange={(e) => setActualCashCounted(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border rounded-lg bg-transparent border-[#b9a496] font-mont tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1">Tiền để lại cho ca sau:</label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={leftForNext}
                      onChange={(e) => setLeftForNext(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border rounded-lg bg-transparent border-[#b9a496] font-mont tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1">
                      Lý do giải trình chênh lệch (bắt buộc nếu số thực tế ≠ hệ thống):
                    </label>
                    <input
                      type="text"
                      placeholder="Giải trình nếu thừa/thiếu tiền..."
                      value={shiftExplanation}
                      onChange={(e) => setShiftExplanation(e.target.value)}
                      className="w-full px-3 py-2 text-xs border rounded-lg bg-transparent border-[#b9a496]"
                    />
                  </div>

                  {shiftError && (
                    <div className="p-2.5 bg-red-100 text-red-700 rounded-lg font-bold flex items-center gap-1.5">
                      <AlertCircle size={15} />
                      <span>{shiftError}</span>
                    </div>
                  )}

                  {shiftSuccess && (
                    <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-lg font-bold flex items-center gap-1.5">
                      <CheckCircle2 size={15} />
                      <span>{shiftSuccess}</span>
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setShiftError('');
                      setShiftSuccess('');
                      const res = closeShift(actualCashCounted, shiftExplanation, leftForNext);
                      if (!res.success) {
                        setShiftError(res.error || 'Đóng ca thất bại');
                      } else {
                        setShiftSuccess('Đã đóng ca thành công! Báo cáo Z-Report đã được xuất và khóa.');
                      }
                    }}
                    className="w-full py-3 bg-[#b5524a] hover:bg-[#96423c] text-white font-mont font-bold rounded-xl text-sm"
                  >
                    XÁC NHẬN ĐÓNG CA &amp; XUẤT Z-REPORT
                  </button>
                </>
              )}
            </div>
              );
            })()
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Payment settle modal */}
      {livePayOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-3.5 shadow-2xl border border-[#b9a496]/40 text-xs">
            <h3 className="font-mont font-bold text-base text-[#7d6254] dark:text-amber-300">
              Thu tiền đơn {livePayOrder.id}
            </h3>

            {/* Order financial breakdown */}
            <div className="p-3 bg-[#f6eee6] dark:bg-[#44382f] rounded-xl space-y-1">
              <div className="flex justify-between text-stone-600 dark:text-stone-300">
                <span>Tạm tính:</span>
                <span>{livePayOrder.subtotal.toLocaleString('vi-VN')} VND</span>
              </div>
              {livePayOrder.memberTierDiscount && livePayOrder.memberTierDiscount > 0 ? (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-bold">
                  <span>
                    Ưu đãi Hạng {livePayOrder.memberTier || 'Hội viên'}
                    {livePayOrder.memberTierDiscountPct ? ` (-${livePayOrder.memberTierDiscountPct}%)` : ''}:
                  </span>
                  <span>-{livePayOrder.memberTierDiscount.toLocaleString('vi-VN')} VND</span>
                </div>
              ) : null}
              {livePayOrder.discount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-bold">
                  <span>Khuyến mãi ({livePayOrder.promoCode || 'KM'}):</span>
                  <span>-{livePayOrder.discount.toLocaleString('vi-VN')} VND</span>
                </div>
              )}
              {livePayOrder.pointsUsed > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-300 font-bold">
                  <span>Đổi {livePayOrder.pointsUsed} điểm:</span>
                  <span>-{(livePayOrder.pointsUsed * 100).toLocaleString('vi-VN')} VND</span>
                </div>
              )}
              <div className="flex justify-between items-center text-sm font-mont font-bold pt-1 border-t border-[#b9a496]/40">
                <span>Cần thanh toán:</span>
                <span className="text-lg text-[#4f7d5c] dark:text-emerald-300">
                  {livePayOrder.total.toLocaleString('vi-VN')} VND
                </span>
              </div>
              {livePayOrder.memberPhone && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold flex justify-between pt-0.5">
                  <span>
                    Hội viên: {livePayOrder.memberName || livePayOrder.memberPhone}
                    {livePayOrder.memberTier ? ` (${livePayOrder.memberTier})` : ''}
                  </span>
                  <span>+{livePayOrder.pointsEarned || 0} điểm</span>
                </div>
              )}
            </div>

            {/* Attach/update member & redeem points before settling */}
            {paySuccessChange === null && livePayOrder.paymentStatus === 'Chưa thanh toán' && (() => {
              const matchedSettleMember = findMemberByPhone(members, settleMemberPhone);
              const existingReservedOnOrder =
                livePayOrder.pointsUsedDeducted &&
                matchedSettleMember &&
                livePayOrder.memberPhone === matchedSettleMember.phone
                  ? livePayOrder.pointsUsed || 0
                  : 0;
              const effectiveMemberForCalc = matchedSettleMember
                ? {
                    ...matchedSettleMember,
                    points: matchedSettleMember.points + existingReservedOnOrder,
                  }
                : null;
              const previewPricing = calculateOrderLoyaltyPricing({
                subtotal: livePayOrder.subtotal,
                promoDiscount: livePayOrder.discount,
                member: effectiveMemberForCalc,
                requestedPointsToUse: settlePointsToUse,
              });

              return (
                <div className="p-3 rounded-xl border border-[#b9a496]/50 bg-stone-50/70 dark:bg-stone-900/40 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-bold text-[11px] text-[#7d6254] dark:text-amber-300">
                      Áp dụng Hội viên &amp; Quy đổi điểm (SĐT):
                    </div>
                    {canManageMembers && (
                      <button
                        type="button"
                        disabled={currentShift.isClosed}
                        onClick={() => {
                          setShowSettleQuickReg((prev) => {
                            const next = !prev;
                            if (next && !settleQuickRegPhone && settleMemberPhone.trim()) {
                              setSettleQuickRegPhone(settleMemberPhone.trim());
                            }
                            return next;
                          });
                          setSettleQuickRegError(null);
                        }}
                        className="px-2 py-0.5 rounded-md bg-[#f6eee6] dark:bg-[#44382f] hover:bg-[#7d6254] hover:text-white disabled:opacity-50 text-[#7d6254] dark:text-amber-200 border border-[#b9a496]/60 font-bold text-[10px] inline-flex items-center gap-1 transition whitespace-nowrap"
                      >
                        <UserPlus size={11} />
                        <span>{showSettleQuickReg ? 'Đóng đăng ký' : 'Đăng ký hội viên'}</span>
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="tel"
                      placeholder="Nhập SĐT hội viên..."
                      value={settleMemberPhone}
                      onChange={(e) => {
                        setSettleMemberPhone(e.target.value);
                        setSettleMemberFeedback(null);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-white dark:bg-stone-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = attachMemberToOrder(
                          livePayOrder.id,
                          settleMemberPhone,
                          settlePointsToUse
                        );
                        if (!res.success) {
                          setSettleMemberFeedback({
                            text: res.error || 'Không áp dụng được hội viên.',
                            isError: true,
                          });
                        } else {
                          setShowSettleQuickReg(false);
                          setSettleMemberFeedback({
                            text: settleMemberPhone.trim()
                              ? 'Đã áp dụng ưu đãi hạng thẻ & điểm hội viên vào đơn!'
                              : 'Đã gỡ hội viên khỏi đơn hàng.',
                            isError: false,
                          });
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#7d6254] hover:bg-[#684f42] text-white font-bold text-[11px]"
                    >
                      Áp dụng
                    </button>
                  </div>

                  {/* Quick prompt to register when typed phone is not yet a member */}
                  {canManageMembers &&
                    !showSettleQuickReg &&
                    settleMemberPhone.trim().length >= 8 &&
                    !matchedSettleMember && (
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 flex-wrap">
                        <span>Chưa có hồ sơ hội viên cho SĐT này.</span>
                        <button
                          type="button"
                          disabled={currentShift.isClosed}
                          onClick={() => {
                            setSettleQuickRegPhone(settleMemberPhone.trim());
                            setSettleQuickRegError(null);
                            setShowSettleQuickReg(true);
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#7d6254] hover:bg-[#684f42] text-white font-bold text-[10px] inline-flex items-center gap-1 transition shrink-0"
                        >
                          <UserPlus size={11} /> Đăng ký &amp; gắn vào đơn
                        </button>
                      </div>
                    )}

                  {/* Inline Quick Member Registration Form inside Payment Modal */}
                  {canManageMembers && showSettleQuickReg && (
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#382f2a] border border-[#7d6254]/40 space-y-2 text-xs">
                      <div className="font-bold text-[11px] text-[#7d6254] dark:text-amber-300 flex items-center gap-1">
                        <UserPlus size={12} />
                        <span>Đăng ký hội viên mới &amp; tự động gắn vào đơn #{livePayOrder.id}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          placeholder="Họ và tên khách hàng (*)"
                          value={settleQuickRegName}
                          onChange={(e) => {
                            setSettleQuickRegName(e.target.value);
                            setSettleQuickRegError(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-stone-50 dark:bg-stone-900 text-xs outline-none focus:ring-1 focus:ring-[#7d6254]"
                        />
                        <input
                          type="tel"
                          placeholder="Số điện thoại (*)"
                          value={settleQuickRegPhone}
                          onChange={(e) => {
                            setSettleQuickRegPhone(e.target.value);
                            setSettleQuickRegError(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-stone-50 dark:bg-stone-900 text-xs outline-none focus:ring-1 focus:ring-[#7d6254]"
                        />
                      </div>
                      <input
                        type="email"
                        placeholder="Email (không bắt buộc)"
                        value={settleQuickRegEmail}
                        onChange={(e) => setSettleQuickRegEmail(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#b9a496] bg-stone-50 dark:bg-stone-900 text-xs outline-none focus:ring-1 focus:ring-[#7d6254]"
                      />
                      {settleQuickRegError && (
                        <div className="text-[11px] font-bold text-red-600 flex items-center gap-1">
                          <AlertCircle size={12} className="shrink-0" />
                          <span>{settleQuickRegError}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowSettleQuickReg(false);
                            setSettleQuickRegError(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 text-stone-700 dark:text-stone-200 font-bold text-[11px]"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={currentShift.isClosed}
                          onClick={() => {
                            setSettleQuickRegError(null);
                            if (currentShift.isClosed) {
                              setSettleQuickRegError('Vui lòng mở ca trước khi đăng ký hội viên.');
                              return;
                            }
                            if (!settleQuickRegName.trim() || !settleQuickRegPhone.trim()) {
                              setSettleQuickRegError('Vui lòng nhập đầy đủ Họ tên và Số điện thoại.');
                              return;
                            }
                            const regRes = registerMember(
                              settleQuickRegName,
                              settleQuickRegPhone,
                              settleQuickRegEmail
                            );
                            if (!regRes.success || !regRes.member) {
                              setSettleQuickRegError(regRes.error || 'Đăng ký hội viên thất bại.');
                              return;
                            }
                            const attachRes = attachMemberToOrder(
                              livePayOrder.id,
                              regRes.member.phone,
                              0
                            );
                            setSettleMemberPhone(regRes.member.phone);
                            setSettlePointsToUse(0);
                            setShowSettleQuickReg(false);
                            setSettleQuickRegName('');
                            setSettleQuickRegPhone('');
                            setSettleQuickRegEmail('');
                            if (attachRes.success) {
                              setSettleMemberFeedback({
                                text: `Đã đăng ký hội viên "${regRes.member.name}" (${regRes.member.phone}) và gắn vào đơn hàng để tích điểm!`,
                                isError: false,
                              });
                            } else {
                              setSettleMemberFeedback({
                                text: `Đã đăng ký hội viên "${regRes.member.name}", nhưng chưa gắn được vào đơn: ${attachRes.error || ''}`,
                                isError: true,
                              });
                            }
                          }}
                          className="px-3 py-1 rounded-lg bg-[#4f7d5c] hover:bg-[#3f6749] disabled:bg-stone-400 text-white font-bold text-[11px] inline-flex items-center gap-1 transition"
                        >
                          <UserPlus size={11} /> Đăng ký &amp; Gắn vào đơn
                        </button>
                      </div>
                    </div>
                  )}

                  {effectiveMemberForCalc && (
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold">
                          {effectiveMemberForCalc.name} ·{' '}
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${getTierBadgeStyle(effectiveMemberForCalc.tier)}`}>
                            {effectiveMemberForCalc.tier}
                            {previewPricing.tierDiscountPct > 0 ? ` (-${previewPricing.tierDiscountPct}%)` : ''}
                          </span>
                        </span>
                        <span className="text-stone-600 dark:text-stone-300">
                          Có {effectiveMemberForCalc.points} điểm
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>Đổi điểm:</span>
                        <input
                          type="number"
                          min={0}
                          max={previewPricing.maxRedeemablePoints}
                          value={settlePointsToUse}
                          onChange={(e) =>
                            setSettlePointsToUse(
                              Math.min(
                                Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                previewPricing.maxRedeemablePoints
                              )
                            )
                          }
                          className="w-20 px-2 py-1 rounded border border-[#b9a496] bg-white dark:bg-stone-900 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setSettlePointsToUse(previewPricing.maxRedeemablePoints)}
                          className="px-2 py-1 rounded bg-stone-200 dark:bg-stone-700 font-bold text-[10px]"
                        >
                          Tối đa ({previewPricing.maxRedeemablePoints})
                        </button>
                      </div>
                    </div>
                  )}
                  {settleMemberFeedback && (
                    <div
                      className={`text-[11px] font-bold ${
                        settleMemberFeedback.isError ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {settleMemberFeedback.text}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Methods */}
            <div>
              <label className="block font-bold mb-1.5">Phương thức thanh toán:</label>
              <div className="grid grid-cols-2 gap-2">
                {POS_PAYMENT_METHODS.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPayMethod(opt.id)}
                      className={`p-2 rounded-lg border text-center font-bold transition-all flex items-center justify-center gap-1.5 ${
                        payMethod === opt.id
                          ? 'border-[#7d6254] bg-[#7d6254] text-white shadow-xs'
                          : 'border-[#b9a496] bg-transparent'
                      }`}
                    >
                      <Icon size={13} className="shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paySuccessChange === null && (
              <DirectPaymentPanel
                paymentMethod={payMethod}
                totalAmount={livePayOrder.total}
                state={settlePayState}
                onChange={(next) => {
                  setSettlePayState(next);
                  setAmountGiven(next.cashGiven);
                }}
                disabled={currentShift.isClosed}
                onOpenQr={(provider) => {
                  setSettleQrProvider(provider);
                  setShowSettleQrModal(true);
                }}
              />
            )}

            {payError && (
              <div className="p-2.5 bg-red-100 text-red-700 rounded-lg font-bold flex items-center gap-1.5">
                <AlertCircle size={14} className="shrink-0" />
                <span>{payError}</span>
              </div>
            )}

            {paySuccessChange !== null ? (
              <div className="p-3 bg-green-100 text-green-800 rounded-xl font-bold text-center space-y-2">
                <p>✓ Thanh toán thành công ({payMethod})!</p>
                {livePayOrder.memberPhone && livePayOrder.pointsEarned ? (
                  <p className="text-xs text-emerald-900">
                    Đã cộng +{livePayOrder.pointsEarned} điểm cho hội viên {livePayOrder.memberName || livePayOrder.memberPhone}!
                  </p>
                ) : null}
                {payMethod === 'Tiền mặt' && (
                  <p className="text-sm">Tiền thối lại: {paySuccessChange.toLocaleString('vi-VN')} VND</p>
                )}
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => {
                      onPrintReceipt(livePayOrder.id);
                      setSelectedPayOrder(null);
                    }}
                    className="flex-1 py-1.5 bg-[#7d6254] hover:bg-[#684f42] text-white rounded-lg font-bold flex items-center justify-center gap-1.5 shadow-xs"
                    title="In hóa đơn (Phím tắt F9 hoặc Enter)"
                  >
                    <span>In hóa đơn</span>
                    <kbd className="px-1 py-0.2 bg-black/20 rounded text-[10px] font-mono">F9 / Enter</kbd>
                  </button>
                  <button
                    onClick={() => setSelectedPayOrder(null)}
                    className="flex-1 py-1.5 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-lg font-bold flex items-center justify-center gap-1"
                    title="Đóng cửa sổ (Phím tắt Esc)"
                  >
                    <span>Đóng</span>
                    <kbd className="px-1 py-0.2 bg-black/10 dark:bg-white/10 rounded text-[10px] font-mono">Esc</kbd>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPayOrder(null)}
                  className="flex-1 py-2.5 bg-gray-200 dark:bg-gray-700 font-bold rounded-xl flex items-center justify-center gap-1.5"
                  title="Hủy thao tác (Phím tắt Esc)"
                >
                  <span>Hủy</span>
                  <kbd className="px-1.5 py-0.5 bg-black/10 dark:bg-white/10 rounded text-[10px] font-mono">Esc</kbd>
                </button>
                <button
                  type="button"
                  disabled={currentShift.isClosed}
                  onClick={() => handleExecutePayment()}
                  className="flex-1 py-2.5 bg-[#4f7d5c] hover:bg-[#3f6749] disabled:bg-stone-400 text-white font-mont font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                  title="Xác nhận thu tiền (Phím tắt F9 hoặc Enter)"
                >
                  <span>XÁC NHẬN THU TIỀN</span>
                  <kbd className="px-1.5 py-0.5 bg-black/25 rounded text-[10px] font-mono">F9 / Enter</kbd>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cancel or Refund modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-4 shadow-2xl border border-[#b9a496]/40 text-xs">
            <h3 className="font-mont font-bold text-base text-red-600">
              {actionModal.type === 'cancel'
                ? `Hủy đơn hàng ${actionModal.orderId}`
                : `Yêu cầu hoàn tiền đơn ${actionModal.orderId}`}
            </h3>

            <div>
              <label className="block font-bold mb-1">Lý do bắt buộc (*):</label>
              <textarea
                required
                rows={3}
                placeholder="Nhập lý do chi tiết..."
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="w-full p-2.5 border rounded-lg bg-transparent border-[#b9a496] text-xs"
              />
            </div>

            {modalFeedback && (
              <div className="p-2.5 bg-amber-100 text-amber-900 rounded-lg text-xs font-semibold">
                {modalFeedback}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setActionModal(null);
                  setModalFeedback(null);
                }}
                className="flex-1 py-2 bg-gray-200 dark:bg-gray-700 font-bold rounded-lg"
              >
                Quay lại
              </button>
              <button
                onClick={() => {
                  if (!actionReason.trim()) {
                    setModalFeedback('Vui lòng nhập lý do thực hiện!');
                    return;
                  }
                  if (actionModal.type === 'cancel') {
                    const res = cancelOrder(actionModal.orderId, actionReason);
                    if (!res.success) {
                      setModalFeedback(res.error || 'Không thể hủy đơn.');
                      return;
                    }
                    if (res.requiresApproval) {
                      setPosMessage({
                        text: 'Đơn đã thanh toán. Yêu cầu hủy đã được chuyển tới Cửa hàng trưởng phê duyệt!',
                        isError: false,
                      });
                    } else {
                      setPosMessage({
                        text: `Đã hủy đơn ${actionModal.orderId} thành công!`,
                        isError: false,
                      });
                    }
                  } else {
                    const res = requestRefund(actionModal.orderId, actionReason);
                    if (!res.success) {
                      setModalFeedback(res.error || 'Không thể yêu cầu hoàn tiền.');
                      return;
                    }
                    setPosMessage({
                      text: 'Yêu cầu hoàn tiền đã được gửi tới Cửa hàng trưởng phê duyệt!',
                      isError: false,
                    });
                  }
                  setActionModal(null);
                  setModalFeedback(null);
                }}
                className="flex-1 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xung đột tồn kho khi bấm Gửi pha chế */}
      {stockConflictsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-4 shadow-2xl border-2 border-amber-500 text-xs">
            <div className="flex items-start gap-2.5 text-amber-800 dark:text-amber-300">
              <AlertTriangle size={22} className="shrink-0 text-amber-600 mt-0.5" />
              <div>
                <h3 className="font-mont font-bold text-base">
                  Tồn kho vừa thay đổi do có đơn khác đặt trước!
                </h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
                  Đơn hàng CHƯA được gửi đi. Vui lòng kiểm tra các món bị ảnh hưởng và đồng ý điều chỉnh số lượng trong giỏ:
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {stockConflictsModal.map((c, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-stone-900 dark:text-stone-100">
                      {c.productName} (Size {c.size})
                    </div>
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                      Vừa có đơn khác đặt, hiện chỉ còn tối đa {c.availableMaxQty} (Nguyên liệu giới hạn: {c.limitingIngredientName})
                    </div>
                  </div>
                  <div className="text-right font-mono font-bold whitespace-nowrap">
                    <span className="line-through text-stone-400 mr-1">{c.requestedQty}</span>
                    <span className="text-amber-700 dark:text-amber-300">→ {c.availableMaxQty}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStockConflictsModal(null)}
                className="flex-1 py-2.5 bg-stone-200 dark:bg-stone-700 font-bold rounded-xl"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleAcceptConflictAdjustment}
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-mont font-bold rounded-xl shadow"
              >
                Đồng ý điều chỉnh giỏ & Xác nhận lại
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Customize Modal (Size, Sugar %, Ice %, Quick Notes) */}
      <QuickOrderItemModal
        product={customizingProduct?.product || null}
        initialSize={customizingProduct?.initialSize || 'M'}
        cartLines={posLines}
        getProductMaxQty={getProductMaxQty}
        onConfirmAdd={handleConfirmQuickAddToPOS}
        onClose={() => setCustomizingProduct(null)}
      />

      {/* VietQR / E-Wallet QR Modal for Cashier POS Immediate QR Order */}
      <VietQRPaymentModal
        isOpen={showPosQrModal}
        amount={posFinalTotal}
        orderReference={posQrRef}
        tableLabel={posMode === 'Tại bàn' ? `Bàn ${posTable}` : 'Mang đi'}
        branchName={activeBranch?.name || 'Chi nhánh Cầu Giấy'}
        itemCount={posLines.reduce((s, l) => s + l.quantity, 0)}
        paymentTitle={
          posQrProvider === 'VietQR'
            ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
            : `MÃ QR VÍ ĐIỆN TỬ ${posQrProvider.toUpperCase()}`
        }
        paymentSubtitle={
          posQrProvider === 'VietQR'
            ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
            : `Quét mã bằng ứng dụng ${posQrProvider} để thanh toán ngay`
        }
        providerBadge={posQrProvider.toUpperCase()}
        onConfirmPaid={() =>
          executeCreatePOSOrder(
            true,
            posQrProvider === 'VietQR' ? 'Chuyển khoản / QR' : `Ví điện tử (${posQrProvider})`
          )
        }
        onSwitchToCounterPay={() => executeCreatePOSOrder(false, posPaymentMethod)}
        onClose={() => setShowPosQrModal(false)}
      />

      {/* VietQR / E-Wallet QR Modal for Settling an Existing Unpaid Order */}
      {livePayOrder && (
        <VietQRPaymentModal
          isOpen={showSettleQrModal}
          amount={livePayOrder.total}
          orderReference={livePayOrder.id}
          tableLabel={
            livePayOrder.type === 'Tại bàn'
              ? `Bàn ${livePayOrder.tableNumber}`
              : 'Mang đi'
          }
          branchName={activeBranch?.name || 'Chi nhánh Cầu Giấy'}
          itemCount={(livePayOrder.lines || []).reduce(
            (s: number, l: any) => s + (l.quantity || 1),
            0
          )}
          paymentTitle={
            settleQrProvider === 'VietQR'
              ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
              : `MÃ QR VÍ ĐIỆN TỬ ${settleQrProvider.toUpperCase()}`
          }
          paymentSubtitle={
            settleQrProvider === 'VietQR'
              ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
              : `Quét mã bằng ứng dụng ${settleQrProvider} để thanh toán ngay`
          }
          providerBadge={settleQrProvider.toUpperCase()}
          onConfirmPaid={() =>
            handleExecutePayment(
              settleQrProvider === 'VietQR'
                ? 'Chuyển khoản / QR'
                : `Ví điện tử (${settleQrProvider})`,
              livePayOrder.total
            )
          }
          onClose={() => setShowSettleQrModal(false)}
        />
      )}
      {/* Cashier Modal: Chuyển bàn */}
      {transferFromTable !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTransferFromTable(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-4 shadow-2xl border border-[#b9a496]/40 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#b9a496]/30 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft size={17} className="text-sky-600" />
                <h3 className="font-mont font-bold text-sm">
                  Chuyển Bàn {transferFromTable} sang bàn trống
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTransferFromTable(null)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X size={16} />
              </button>
            </div>
            {transferConflict && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-900 dark:text-amber-200 space-y-2">
                <div className="font-semibold">{transferConflict}</div>
                <button
                  type="button"
                  onClick={() => {
                    const src = transferFromTable;
                    setTransferFromTable(null);
                    setTransferConflict(null);
                    setMergeFromTable(src);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1"
                >
                  <GitMerge size={13} />
                  <span>Chuyển sang Gộp bàn ngay</span>
                </button>
              </div>
            )}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
              {branchTables
                .filter((t) => t.id !== transferFromTable)
                .map((t) => {
                  const st = getCashierTableStatus(t.id);
                  const isEmpty = st.orders.length === 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const res = transferTable(transferFromTable, t.id);
                        if (!res.success) {
                          setTransferConflict(
                            res.error ||
                              `Bàn ${t.id} đang có khách. Vui lòng chọn bàn trống hoặc sử dụng Gộp bàn.`
                          );
                          return;
                        }
                        setSelectedMapTable(t.id);
                        setTransferFromTable(null);
                        setTransferConflict(null);
                      }}
                      className={`p-3 rounded-xl border text-left transition ${
                        isEmpty
                          ? 'bg-emerald-50 border-emerald-300 hover:border-emerald-600 text-emerald-900'
                          : 'bg-orange-50 border-orange-300 text-orange-900'
                      }`}
                    >
                      <div className="font-bold text-sm">{t.name}</div>
                      <div className="text-[10px] opacity-80">{t.area}</div>
                      <div className="text-[10px] font-bold mt-1">
                        {isEmpty ? 'Trống (Chọn)' : 'Đang có khách'}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Cashier Modal: Gộp bàn */}
      {mergeFromTable !== null && (() => {
        const targets = branchTables.filter(
          (t) => t.id !== mergeFromTable && getCashierTableStatus(t.id).orders.length > 0
        );
        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setMergeFromTable(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-4 shadow-2xl border border-[#b9a496]/40 text-xs"
            >
              <div className="flex items-center justify-between border-b border-[#b9a496]/30 pb-3">
                <div className="flex items-center gap-2">
                  <GitMerge size={17} className="text-amber-600" />
                  <h3 className="font-mont font-bold text-sm">
                    Gộp Bàn {mergeFromTable} vào bàn đang có khách
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMergeFromTable(null)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
                  <X size={16} />
                </button>
              </div>
              {targets.length === 0 ? (
                <div className="py-6 text-center text-stone-500">
                  Không có bàn nào khác đang có khách để gộp.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {targets.map((t) => {
                    const st = getCashierTableStatus(t.id);
                    const totalAmt = st.orders.reduce((s, o) => s + o.total, 0);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const res = mergeTables(mergeFromTable, t.id);
                          if (res.success) {
                            setSelectedMapTable(t.id);
                            setMergeFromTable(null);
                          }
                        }}
                        className="w-full p-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 flex items-center justify-between text-left"
                      >
                        <div>
                          <div className="font-bold text-sm text-stone-900">
                            {t.name} ({t.area})
                          </div>
                          <div className="text-[11px] text-stone-600">
                            {st.orders.map((o) => o.id).join(', ')}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-amber-800">
                            {totalAmt.toLocaleString('vi-VN')} đ
                          </div>
                          <span className="text-[10px] font-bold text-amber-700 underline">
                            Gộp vào bàn này
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
