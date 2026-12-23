import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStore, isPromotionValidForBranch } from '../store';
import { CupSize, OrderLine, CartStockConflict, Product } from '../types';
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
import { getOrderBranchId } from '../utils/revenueAnalytics';
import { calculateToppingsPrice } from '../data/initialData';
import {
  UtensilsCrossed,
  CheckCircle2,
  Plus,
  AlertCircle,
  AlertTriangle,
  Coffee,
  Check,
  Search,
  Sparkles,
  QrCode,
  CreditCard,
  Wallet,
  SlidersHorizontal,
  Zap,
  Award,
  X,
  ArrowRightLeft,
  GitMerge,
  LayoutGrid,
  Lock,
} from 'lucide-react';

const NON_CASH_PAYMENT_OPTIONS = [
  { id: 'Chuyển khoản / QR', label: 'Chuyển khoản / QR', icon: QrCode },
  { id: 'Thẻ ngân hàng', label: 'Thẻ ngân hàng', icon: CreditCard },
  { id: 'Ví điện tử (MoMo / ZaloPay)', label: 'Ví điện tử', icon: Wallet },
] as const;

export const ServerScreen: React.FC = () => {
  const {
    tables,
    orders,
    products,
    ingredients,
    lots,
    giuRecords,
    recipes,
    promotions,
    members,
    branches,
    activeBranchId,
    currentShift,
    serveOrder,
    createOrder,
    payOrder,
    appendItemsToOrder,
    transferTable,
    mergeTables,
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

  const canViewTables = hasPermission('tables.view');
  const canManageTableStatus = hasPermission('tables.status');
  const canCreateOrder = hasPermission('order.create');
  const canServeOrder = hasPermission('order.serve');
  const canSettlePayment = hasPermission('payment.settle');
  const canApplyPromo = hasPermission('promo.apply');

  const allowedTabs = useMemo(() => {
    const list: ('tables' | 'ready' | 'new-order')[] = [];
    if (canViewTables) list.push('tables');
    if (canServeOrder) list.push('ready');
    if (canCreateOrder) list.push('new-order');
    return list;
  }, [canViewTables, canServeOrder, canCreateOrder]);

  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];

  const [activeTab, setActiveTab] = useState<'tables' | 'ready' | 'new-order'>('tables');
  const [selectedArea, setSelectedArea] = useState<string>('Tất cả');
  const [selectedTable, setSelectedTable] = useState<number | null>(null);

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  useEffect(() => {
    if (!pendingNav) return;
    if (allowedTabs.includes(pendingNav.tab as any)) {
      setActiveTab(pendingNav.tab as 'tables' | 'ready' | 'new-order');
    }
    if (pendingNav.tab === 'tables' && canViewTables && pendingNav.highlightId) {
      const targetOrder = orders.find((o) => o.id === pendingNav.highlightId);
      if (targetOrder && targetOrder.tableNumber) {
        setSelectedTable(targetOrder.tableNumber);
      }
    }
    clearPendingNav();
  }, [pendingNav, clearPendingNav, orders, allowedTabs, canViewTables]);

  // New order state for server
  const [orderTable, setOrderTable] = useState<number>(1);
  const [cart, setCart] = useState<OrderLine[]>([]);
  const [serverPromoCode, setServerPromoCode] = useState<string>('');
  const [serverMemberPhone, setServerMemberPhone] = useState<string>('');
  const [serverPointsToUse, setServerPointsToUse] = useState<number>(0);
  const [showMemberLookupModal, setShowMemberLookupModal] = useState<boolean>(false);
  const [lookupPhoneInput, setLookupPhoneInput] = useState<string>('');
  const [lookupNotFound, setLookupNotFound] = useState<boolean>(false);
  const [serverCustomerNote, setServerCustomerNote] = useState<string>('');
  const [serverPaymentMethod, setServerPaymentMethod] = useState<string>('Chuyển khoản / QR');
  const [serverPayNow, setServerPayNow] = useState<boolean>(false);

  // Settle existing unpaid table order modal (non-cash only: QR / Card / E-Wallet)
  const [settlingTableOrderId, setSettlingTableOrderId] = useState<string | null>(null);
  const [settleTableMethod, setSettleTableMethod] = useState<string>('Chuyển khoản / QR');
  const [settleTablePayState, setSettleTablePayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [showTableQrModal, setShowTableQrModal] = useState<boolean>(false);
  const [tableQrProvider, setTableQrProvider] = useState<string>('VietQR');
  const [settleTableError, setSettleTableError] = useState<string | null>(null);

  useEffect(() => {
    if (!canSettlePayment && serverPayNow) {
      setServerPayNow(false);
    }
  }, [canSettlePayment, serverPayNow]);

  useEffect(() => {
    if (!canApplyPromo && serverPromoCode) {
      setServerPromoCode('');
    }
  }, [canApplyPromo, serverPromoCode]);
  const [serverPayState, setServerPayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [qrProvider, setQrProvider] = useState<string>('VietQR');
  const [showQrPaymentModal, setShowQrPaymentModal] = useState<boolean>(false);
  const [qrOrderRef, setQrOrderRef] = useState<string>('');
  const [customizingProduct, setCustomizingProduct] = useState<{
    product: Product;
    initialSize: CupSize;
  } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [serverMessage, setServerMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [stockConflictsModal, setStockConflictsModal] = useState<CartStockConflict[] | null>(null);
  const [transferModalFromTable, setTransferModalFromTable] = useState<number | null>(null);
  const [mergeModalFromTable, setMergeModalFromTable] = useState<number | null>(null);
  const [transferConflictMsg, setTransferConflictMsg] = useState<{
    targetTable: number;
    message: string;
  } | null>(null);
  const [appendTargetOrderId, setAppendTargetOrderId] = useState<string | null>(null);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setServerMessage({ type, text });
    setTimeout(() => setServerMessage(null), 5000);
  };

  // Ready orders to serve (scoped to active branch)
  const readyOrders = orders.filter(
    (o) => getOrderBranchId(o) === activeBranchId && o.status === 'Sẵn sàng'
  );

  // Filter tables strictly by active branch
  const branchTables = useMemo(
    () => tables.filter((t) => t.branchId === activeBranchId),
    [tables, activeBranchId]
  );
  const areas = ['Tất cả', 'Tầng 1', 'Tầng 2', 'Sân vườn'];
  const filteredTables =
    selectedArea === 'Tất cả' ? branchTables : branchTables.filter((t) => t.area === selectedArea);

  // A3: Dải thông báo trên màn Order cho các món có maxQty <= 5
  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false)
      .map((p) => {
        const info = getProductMaxQty(p.id, 'M', []);
        return { product: p, maxQty: info.maxQty, limitingName: info.limitingIngredientName };
      })
      .filter((x) => x.maxQty <= 5);
  }, [products, ingredients, lots, giuRecords, recipes]);

  // Helper: check table status (scoped to active branch)
  const getTableStatus = (tableNum: number) => {
    const tableOrders = orders.filter(
      (o) =>
        getOrderBranchId(o) === activeBranchId &&
        o.tableNumber === tableNum &&
        o.status !== 'Hoàn tất' &&
        o.status !== 'Đã hủy'
    );
    if (tableOrders.length === 0)
      return {
        status: 'Trống',
        color: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        dot: 'bg-emerald-500',
        orders: [],
      };

    const hasReady = tableOrders.some((o) => o.status === 'Sẵn sàng');
    const hasUnpaid = tableOrders.some((o) => o.paymentStatus === 'Chưa thanh toán');

    if (hasReady) {
      return {
        status: 'Có món sẵn sàng',
        color: 'bg-amber-100 text-amber-900 border-amber-300 animate-pulse',
        dot: 'bg-amber-500',
        orders: tableOrders,
      };
    }
    if (hasUnpaid) {
      return {
        status: 'Có khách (Chưa TT)',
        color: 'bg-orange-100 text-orange-900 border-orange-300',
        dot: 'bg-orange-500',
        orders: tableOrders,
      };
    }
    return {
      status: 'Có khách',
      color: 'bg-orange-100 text-orange-900 border-orange-300',
      dot: 'bg-orange-500',
      orders: tableOrders,
    };
  };

  const isDrinkLine = (productId: string, productName?: string) => {
    const prod = products.find((p) => p.id === productId);
    if (prod) return prod.hasOptions && prod.category !== 'Bánh';
    return !/^(bánh|croissant|tiramisu|cheesecake|brownie|mousse)/i.test(productName || '');
  };

  // A2 & A3: Add to server cart with maxQty checking
  const addToCart = (product: any, size: CupSize = 'M') => {
    if (currentShift.isClosed) {
      showMsg('err', 'Thu ngân chưa mở ca làm việc! Không thể gọi món khi ca đang đóng.');
      return;
    }
    if (product.isActive === false) {
      showMsg('err', `Món ${product.name} hiện đang tạm ngừng kinh doanh!`);
      return;
    }
    const maxInfo = getProductMaxQty(product.id, size, cart);
    if (maxInfo.maxQty <= 0) {
      showMsg(
        'err',
        `Món ${product.name} đã hết nguyên liệu (${maxInfo.limitingIngredientName})!`
      );
      return;
    }

    if (maxInfo.remainingAddable <= 0) {
      showMsg(
        'err',
        `Chỉ còn tối đa ${maxInfo.maxQty} ${product.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`
      );
      return;
    }

    const price = product.priceBySize[size] || product.priceBySize.M;
    const existingIndex = cart.findIndex(
      (i) =>
        i.productId === product.id &&
        i.size === size &&
        i.sugar === 100 &&
        i.ice === 100 &&
        (!i.toppings || i.toppings.length === 0) &&
        !(i.note || '').trim()
    );

    if (existingIndex > -1) {
      const updated = [...cart];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + 1,
      };
      setCart(updated);
    } else {
      const newLine: OrderLine = {
        id: `line-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        productId: product.id,
        productName: product.name,
        size,
        sugar: 100,
        ice: 100,
        toppings: [],
        unitPrice: price,
        quantity: 1,
        note: '',
      };
      setCart([...cart, newLine]);
    }
  };

  const handleOpenQuickCustomize = (prod: Product, initialSize: CupSize = 'M') => {
    if (currentShift.isClosed) {
      showMsg('err', 'Thu ngân chưa mở ca làm việc! Không thể gọi món khi ca đang đóng.');
      return;
    }
    if (prod.isActive === false) {
      showMsg('err', `Món ${prod.name} hiện đang tạm ngừng kinh doanh!`);
      return;
    }
    const maxInfo = getProductMaxQty(prod.id, initialSize, cart);
    if (maxInfo.maxQty <= 0) {
      showMsg('err', `Món ${prod.name} đã hết nguyên liệu (${maxInfo.limitingIngredientName})!`);
      return;
    }
    setCustomizingProduct({ product: prod, initialSize: prod.hasOptions ? initialSize : 'M' });
  };

  const handleConfirmQuickAddToCart = (item: {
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
    const maxInfo = getProductMaxQty(product.id, size, cart);
    if (maxInfo.remainingAddable <= 0) {
      showMsg(
        'err',
        `Chỉ còn tối đa ${maxInfo.maxQty} ${product.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`
      );
      return;
    }
    const safeQty = Math.min(quantity, maxInfo.remainingAddable);
    const trimmedNote = note.trim();
    const basePrice = product.priceBySize[size] || product.priceBySize.M;
    const price = basePrice + calculateToppingsPrice(toppings);
    const toppingsKey = [...toppings].sort().join('|');
    const existingIndex = cart.findIndex(
      (i) =>
        i.productId === product.id &&
        i.size === size &&
        i.sugar === sugar &&
        i.ice === ice &&
        [...(i.toppings || [])].sort().join('|') === toppingsKey &&
        (i.note || '').trim() === trimmedNote
    );
    if (existingIndex > -1) {
      const updated = [...cart];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + safeQty,
      };
      setCart(updated);
    } else {
      const newLine: OrderLine = {
        id: `line-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        productId: product.id,
        productName: product.name,
        size,
        sugar,
        ice,
        toppings,
        unitPrice: price,
        quantity: safeQty,
        note: trimmedNote,
      };
      setCart((prev) => [...prev, newLine]);
    }
  };

  // Change size of a line in server cart
  const handleSetCartLineSize = (line: OrderLine, newSize: CupSize) => {
    const prod = products.find((p) => p.id === line.productId);
    if (!prod) return;
    const sizeMaxInfo = getProductMaxQty(line.productId, newSize, cart, line.id);
    if (sizeMaxInfo.maxQty <= 0) {
      showMsg(
        'err',
        `${line.productName} (Size ${newSize}) đã hết nguyên liệu (${sizeMaxInfo.limitingIngredientName})!`
      );
      return;
    }
    const clampedQty = Math.min(line.quantity, sizeMaxInfo.maxQty);
    const newPrice =
      (prod.priceBySize[newSize] || prod.priceBySize.M) +
      calculateToppingsPrice(line.toppings || []);
    setCart((prev) =>
      prev.map((l) =>
        l.id === line.id ? { ...l, size: newSize, unitPrice: newPrice, quantity: clampedQty } : l
      )
    );
  };

  // Update sugar, ice, or note on a server cart line
  const handleUpdateCartLineOption = (
    lineId: string,
    updates: Partial<Pick<OrderLine, 'sugar' | 'ice' | 'note'>>
  ) => {
    setCart((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...updates } : l)));
  };

  // A3: Chặn tăng vượt maxQty và kẹp số trực tiếp khi nhập
  const handleSetCartLineQty = (line: OrderLine, requestedQty: number) => {
    if (requestedQty <= 0) {
      setCart((prev) => prev.filter((l) => l.id !== line.id));
      return;
    }

    const lineMaxInfo = getProductMaxQty(line.productId, line.size, cart, line.id);
    if (requestedQty > lineMaxInfo.maxQty) {
      const clamped = lineMaxInfo.maxQty;
      showMsg(
        'err',
        `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`
      );
      if (clamped <= 0) {
        setCart((prev) => prev.filter((l) => l.id !== line.id));
      } else {
        setCart((prev) =>
          prev.map((l) => (l.id === line.id ? { ...l, quantity: clamped } : l))
        );
      }
      return;
    }

    setCart((prev) =>
      prev.map((l) => (l.id === line.id ? { ...l, quantity: requestedQty } : l))
    );
  };

  const validBranchPromos = useMemo(
    () =>
      promotions.filter(
        (p) => isPromotionValidForBranch(p, activeBranchId, currentShift.openedDate || undefined).valid
      ),
    [promotions, activeBranchId, currentShift.openedDate]
  );

  const serverSubtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const activeServerPromo = validBranchPromos.find(
    (p) => p.code.toUpperCase() === serverPromoCode.trim().toUpperCase()
  );
  const serverDiscount =
    activeServerPromo && serverSubtotal >= activeServerPromo.minOrderValue
      ? activeServerPromo.type === 'pct'
        ? Math.round((serverSubtotal * activeServerPromo.value) / 100)
        : Math.min(activeServerPromo.value, serverSubtotal)
      : 0;
  const serverMember = useMemo(
    () => findMemberByPhone(members, serverMemberPhone) || null,
    [members, serverMemberPhone]
  );
  const serverLoyalty = useMemo(
    () =>
      calculateOrderLoyaltyPricing({
        subtotal: serverSubtotal,
        promoDiscount: serverDiscount,
        member: serverMember,
        requestedPointsToUse: serverPointsToUse,
      }),
    [serverSubtotal, serverDiscount, serverMember, serverPointsToUse]
  );
  const serverFinalTotal = serverLoyalty.total;

  useEffect(() => {
    setServerPayState((prev) => ({
      ...prev,
      cashGiven: serverFinalTotal,
      cardPosApproved: false,
      cardAuthCode: '',
    }));
  }, [serverFinalTotal]);

  const activeOrderForOrderTable = useMemo(() => {
    const tableActive = orders.filter(
      (o) =>
        getOrderBranchId(o) === activeBranchId &&
        o.tableNumber === orderTable &&
        o.status !== 'Hoàn tất' &&
        o.status !== 'Đã hủy'
    );
    return (
      tableActive.find((o) => o.paymentStatus === 'Chưa thanh toán') || tableActive[0] || null
    );
  }, [orders, activeBranchId, orderTable]);

  const appendTargetOrder = useMemo(() => {
    if (!appendTargetOrderId) return null;
    const found = orders.find(
      (o) =>
        o.id === appendTargetOrderId &&
        getOrderBranchId(o) === activeBranchId &&
        o.tableNumber === orderTable &&
        o.status !== 'Hoàn tất' &&
        o.status !== 'Đã hủy'
    );
    return found || null;
  }, [appendTargetOrderId, orders, activeBranchId, orderTable]);

  const executeSendOrder = (isPaidImmediately: boolean, methodOverride?: string) => {
    if (currentShift.isClosed) {
      setShowQrPaymentModal(false);
      showMsg('err', 'Thu ngân chưa mở ca làm việc! Không thể gửi đơn khi ca đang đóng.');
      return;
    }
    if (cart.length === 0) return;

    const check = validateCartBeforeSubmit(cart);
    if (!check.valid) {
      setShowQrPaymentModal(false);
      setStockConflictsModal(check.conflicts);
      return;
    }

    const effectivePayNow = canSettlePayment && isPaidImmediately;
    const finalMethod = canSettlePayment
      ? methodOverride || serverPaymentMethod
      : 'Thanh toán tại quầy';
    const res = createOrder({
      tableNumber: orderTable,
      type: 'Tại bàn',
      lines: cart,
      paymentMethod: finalMethod,
      isPaidOnline: effectivePayNow,
      promoCode: canApplyPromo ? serverPromoCode.trim().toUpperCase() || undefined : undefined,
      memberPhone: serverMember?.phone || undefined,
      pointsToUse: serverLoyalty.pointsUsed,
      customerNote: serverCustomerNote.trim() || undefined,
      createdBy: 'Phục vụ',
    });

    if (res.success) {
      setShowQrPaymentModal(false);
      const memberToast = serverMember
        ? effectivePayNow
          ? ` • Hội viên ${serverMember.name} (+${serverLoyalty.pointsEarned} điểm)`
          : ` • Đã gắn hội viên ${serverMember.name} (${serverMember.tier})`
        : '';
      showMsg(
        'ok',
        `Tạo đơn thành công cho Bàn ${orderTable} (${res.orderId})! Hình thức: ${finalMethod} (${
          effectivePayNow ? 'Đã thanh toán ngay' : 'Thanh toán sau tại quầy'
        })${memberToast}. Đơn đã chuyển sang KDS pha chế.`
      );
      setCart([]);
      setServerPromoCode('');
      setServerMemberPhone('');
      setServerPointsToUse(0);
      setServerCustomerNote('');
      setServerPayNow(false);
      setServerPayState(createInitialDirectPaymentState(0));
      setActiveTab('tables');
    } else {
      setShowQrPaymentModal(false);
      if (res.conflicts && res.conflicts.length > 0) {
        setStockConflictsModal(res.conflicts);
        return;
      }
      showMsg('err', res.error || 'Lỗi khi tạo đơn.');
    }
  };

  // A3: Kiểm tra lại với dữ liệu mới nhất khi bấm "Gửi pha chế"
  const handleSendOrder = () => {
    if (currentShift.isClosed) {
      showMsg('err', 'Thu ngân chưa mở ca làm việc! Vui lòng yêu cầu Thu ngân mở ca trước.');
      return;
    }
    if (cart.length === 0) return;

    const check = validateCartBeforeSubmit(cart);
    if (!check.valid) {
      setStockConflictsModal(check.conflicts);
      return;
    }

    if (appendTargetOrder) {
      const res = appendItemsToOrder(appendTargetOrder.id, cart, {
        note: serverCustomerNote.trim() || undefined,
        performedBy: 'Phục vụ',
      });
      if (res.success) {
        showMsg(
          'ok',
          `Đã bổ sung ${cart.reduce((s, l) => s + l.quantity, 0)} món vào đơn ${
            appendTargetOrder.id
          } (Bàn ${orderTable}) và đẩy ngay sang KDS!`
        );
        setCart([]);
        setServerCustomerNote('');
        setAppendTargetOrderId(null);
        setSelectedTable(orderTable);
        setActiveTab('tables');
      } else {
        if (res.conflicts && res.conflicts.length > 0) {
          setStockConflictsModal(res.conflicts);
          return;
        }
        showMsg('err', res.error || 'Không thể bổ sung món vào đơn.');
      }
      return;
    }

    if (canSettlePayment && serverPayNow) {
      if (serverPaymentMethod === 'Tiền mặt') {
        showMsg(
          'err',
          'Chỉ Thu ngân mới có quyền thu tiền mặt! Phục vụ vui lòng chọn Chuyển khoản / QR, Thẻ ngân hàng hoặc Ví điện tử.'
        );
        return;
      }
      if (serverPaymentMethod === 'Chuyển khoản / QR') {
        setQrProvider('VietQR');
        setQrOrderRef(`PV${Date.now().toString().slice(-5)}`);
        setShowQrPaymentModal(true);
        return;
      }
      if (serverPaymentMethod === 'Ví điện tử (MoMo / ZaloPay)') {
        setQrProvider(serverPayState.eWalletProvider);
        setQrOrderRef(`PV${Date.now().toString().slice(-5)}`);
        setShowQrPaymentModal(true);
        return;
      }
      if (serverPaymentMethod === 'Thẻ ngân hàng' && !serverPayState.cardPosApproved) {
        showMsg(
          'err',
          'Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi hoàn tất đơn!'
        );
        return;
      }
    }

    executeSendOrder(canSettlePayment && serverPayNow);
  };

  const handleAcceptConflictAdjustment = () => {
    if (!stockConflictsModal) return;
    const conflictMap = new Map<string, number>();
    stockConflictsModal.forEach((c) => conflictMap.set(c.lineId, c.availableMaxQty));

    setCart((prev) =>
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
    showMsg(
      'err',
      'Đã điều chỉnh giỏ hàng về số lượng còn lại. Vui lòng kiểm tra và bấm Gửi đơn lại!'
    );
  };

  return (
    <div className="space-y-6">
      {/* Banner / Navigation Tabs */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 shadow-sm border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7d6254]/15 dark:bg-[#7d6254]/30 flex items-center justify-center text-[#7d6254] dark:text-[#c4a482]">
            <UtensilsCrossed size={22} />
          </div>
          <h2 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100">
            Khu vực Phục vụ & Trả món
          </h2>
        </div>

        {/* Tab Buttons + Member Loyalty Lookup */}
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            onClick={() => {
              setLookupPhoneInput(serverMemberPhone);
              setLookupNotFound(false);
              setShowMemberLookupModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-amber-100 dark:bg-amber-900/40 hover:bg-amber-200 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
          >
            <Award size={15} className="shrink-0" />
            <span>Tra cứu điểm khách (SĐT)</span>
          </button>

          <div className="flex items-center gap-1 bg-stone-100 dark:bg-stone-900/60 p-1 rounded-xl shrink-0">
            {canViewTables && (
              <button
                onClick={() => setActiveTab('tables')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === 'tables'
                    ? 'bg-[#7d6254] text-white shadow'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                Sơ đồ bàn
              </button>
            )}
            {canServeOrder && (
              <button
                onClick={() => setActiveTab('ready')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === 'ready'
                    ? 'bg-[#7d6254] text-white shadow'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <span>Trả món</span>
                {readyOrders.length > 0 && (
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-xs inline-flex items-center justify-center font-bold animate-pulse shrink-0">
                    {readyOrders.length}
                  </span>
                )}
              </button>
            )}
            {canCreateOrder && (
              <button
                onClick={() => setActiveTab('new-order')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === 'new-order'
                    ? 'bg-[#7d6254] text-white shadow'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                <Plus size={16} className="shrink-0" />
                <span>Gọi món tại bàn</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alert toast message */}
      {serverMessage && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between gap-3 text-sm font-semibold shadow ${
            serverMessage.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-amber-50 text-amber-900 border border-amber-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {serverMessage.type === 'ok' ? (
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle size={18} className="text-amber-600 shrink-0" />
            )}
            <span>{serverMessage.text}</span>
          </div>
          <button
            onClick={() => setServerMessage(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 px-2"
          >
            ✕
          </button>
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
          {allowedTabs.length === 0 && (
            <div className="bg-white dark:bg-stone-800 rounded-2xl p-12 text-center border border-stone-200 dark:border-stone-700 space-y-2">
              <Lock size={28} className="mx-auto text-stone-400" />
              <h3 className="font-bold text-stone-800 dark:text-stone-100 text-base">
                Tài khoản chưa được cấp quyền truy cập khu vực Phục vụ
              </h3>
              <p className="text-xs text-stone-500">
                Vui lòng liên hệ Quản trị viên để kích hoạt quyền trong Ma trận Phân quyền (RBAC).
              </p>
            </div>
          )}

          {/* TAB 1: SƠ ĐỒ BÀN */}
          {activeTab === 'tables' && canViewTables && (
            <div className="space-y-4">
              {/* Area Filter */}
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex flex-wrap items-center gap-2 max-w-full">
                  {areas.map((area) => (
                    <button
                      key={area}
                      onClick={() => setSelectedArea(area)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center justify-center whitespace-nowrap shrink-0 ${
                        selectedArea === area
                          ? 'bg-[#7d6254] text-white'
                          : 'bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-50'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-4 text-xs text-stone-500 dark:text-stone-400 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0"></span>{' '}
                    Trống
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block shrink-0"></span>{' '}
                    Có khách
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block shrink-0"></span> Có
                    món sẵn sàng
                  </span>
                </div>
              </div>

              {/* Tables Grid — 1 chạm mở ngay thực đơn gọi món cho bàn */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredTables.map((table) => {
                  const statusInfo = getTableStatus(table.id);
                  const primaryOrder =
                    statusInfo.orders.find((o) => o.paymentStatus === 'Chưa thanh toán') ||
                    statusInfo.orders[0] ||
                    null;
                  const totalAmt = statusInfo.orders.reduce((s, o) => s + o.total, 0);
                  return (
                    <div
                      key={table.id}
                      onClick={() => {
                        setSelectedTable(table.id);
                        if (canCreateOrder) {
                          setOrderTable(table.id);
                          setAppendTargetOrderId(primaryOrder ? primaryOrder.id : null);
                          setActiveTab('new-order');
                        }
                      }}
                      className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative hover:shadow-md hover:-translate-y-0.5 min-w-0 flex flex-col justify-between h-full ${
                        selectedTable === table.id ? 'ring-2 ring-[#7d6254] shadow-md' : 'shadow-sm'
                      } ${statusInfo.color}`}
                      title={
                        canCreateOrder
                          ? `Nhấn để ${primaryOrder ? 'gọi thêm món cho' : 'mở và gọi món ngay cho'} Bàn ${table.id}`
                          : `Xem thông tin Bàn ${table.id}`
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-heading font-black text-lg whitespace-nowrap">Bàn {table.id}</div>
                          <div className="text-[11px] opacity-80 truncate">{table.area}</div>
                        </div>
                        <span className={`w-3 h-3 rounded-full shrink-0 ${statusInfo.dot}`}></span>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-black/10 flex items-center justify-between gap-1 text-xs font-medium">
                        <span className="whitespace-nowrap truncate">{statusInfo.status}</span>
                        {totalAmt > 0 ? (
                          <span className="font-bold font-mono tabular-nums text-[11px] whitespace-nowrap shrink-0">
                            {totalAmt.toLocaleString('vi-VN')}đ
                          </span>
                        ) : canCreateOrder ? (
                          <span className="text-[10px] font-bold opacity-75 whitespace-nowrap shrink-0">Chạm gọi món →</span>
                        ) : null}
                      </div>

                      {statusInfo.orders.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-black/10 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTable(selectedTable === table.id ? null : table.id);
                            }}
                            className="flex-1 py-1 px-1.5 rounded-md bg-white/85 hover:bg-white text-stone-800 text-[10px] font-bold transition inline-flex items-center justify-center whitespace-nowrap"
                            title="Xem chi tiết đơn của bàn này"
                          >
                            Xem ({statusInfo.orders.length})
                          </button>
                          {canManageTableStatus && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTransferConflictMsg(null);
                                  setTransferModalFromTable(table.id);
                                }}
                                className="px-2 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold inline-flex items-center justify-center gap-0.5 transition whitespace-nowrap shrink-0"
                                title="Chuyển bàn"
                              >
                                <ArrowRightLeft size={10} />
                                <span>Chuyển</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMergeModalFromTable(table.id);
                                }}
                                className="px-2 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold inline-flex items-center justify-center gap-0.5 transition whitespace-nowrap shrink-0"
                                title="Gộp bàn"
                              >
                                <GitMerge size={10} />
                                <span>Gộp</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Table Details Drawer / Card */}
              {selectedTable !== null && (() => {
                const activeForSelectedTable = orders.filter(
                  (o) =>
                    getOrderBranchId(o) === activeBranchId &&
                    o.tableNumber === selectedTable &&
                    o.status !== 'Hoàn tất' &&
                    o.status !== 'Đã hủy'
                );
                const primaryActiveOrder =
                  activeForSelectedTable.find((o) => o.paymentStatus === 'Chưa thanh toán') ||
                  activeForSelectedTable[0] ||
                  null;

                return (
                <div className="bg-white dark:bg-stone-800 rounded-2xl p-5 border border-stone-200 dark:border-stone-700 shadow-sm mt-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-4 pb-3 border-b border-stone-200 dark:border-stone-700">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#7d6254] text-white flex items-center justify-center font-bold">
                        {selectedTable}
                      </div>
                      <div>
                        <h3 className="font-bold text-stone-900 dark:text-stone-100">
                          Chi tiết Bàn {selectedTable}
                        </h3>
                        {primaryActiveOrder && (
                          <div className="text-[11px] text-stone-500">
                            Đơn đang phục vụ: <strong className="font-mono text-[#7d6254]">{primaryActiveOrder.id}</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {canCreateOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            setOrderTable(selectedTable);
                            setAppendTargetOrderId(primaryActiveOrder ? primaryActiveOrder.id : null);
                            setActiveTab('new-order');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#7d6254] text-white text-xs font-semibold hover:bg-[#685145] transition inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                        >
                          <Plus size={14} />
                          {primaryActiveOrder ? 'Gọi thêm món' : 'Mở bàn & Gọi món'}
                        </button>
                      )}

                      {activeForSelectedTable.length > 0 && canManageTableStatus && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferConflictMsg(null);
                              setTransferModalFromTable(selectedTable);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                          >
                            <ArrowRightLeft size={14} />
                            Chuyển bàn
                          </button>
                          <button
                            type="button"
                            onClick={() => setMergeModalFromTable(selectedTable)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap shrink-0"
                          >
                            <GitMerge size={14} />
                            Gộp bàn
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedTable(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 text-xs font-medium inline-flex items-center justify-center whitespace-nowrap shrink-0"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>

                  {/* Table Orders List */}
                  {(() => {
                    const activeForThisTable = orders.filter(
                      (o) =>
                        getOrderBranchId(o) === activeBranchId &&
                        o.tableNumber === selectedTable &&
                        o.status !== 'Hoàn tất' &&
                        o.status !== 'Đã hủy'
                    );

                    if (activeForThisTable.length === 0) {
                      return (
                        <div className="text-center py-6 text-stone-400 text-sm">
                          Bàn này hiện đang trống. Chưa có đơn gọi món nào.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-4">
                        {activeForThisTable.map((order) => (
                          <div
                            key={order.id}
                            className="p-4 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900/40"
                          >
                            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-stone-800 dark:text-stone-200 font-mono whitespace-nowrap">
                                  #{order.id}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    order.status === 'Sẵn sàng'
                                      ? 'bg-amber-100 text-amber-800'
                                      : order.status === 'Đang pha chế'
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-stone-200 text-stone-800'
                                  }`}
                                >
                                  {order.status}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    order.paymentStatus === 'Đã thanh toán'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  {order.paymentStatus}
                                </span>
                              </div>
                              <span className="text-xs text-stone-500 whitespace-nowrap">{order.createdAt}</span>
                            </div>

                            {/* Order lines */}
                            <div className="space-y-1 mb-3">
                              {order.lines.map((line, idx) => (
                                <div
                                  key={line.id || idx}
                                  className="flex justify-between text-xs text-stone-700 dark:text-stone-300 gap-2"
                                >
                                  <span className="min-w-0 break-words">
                                    {line.quantity}x {line.productName}
                                    {isDrinkLine(line.productId, line.productName) ? ` (${line.size})` : ''}
                                    {line.toppings && line.toppings.length > 0 && (
                                      <span className="ml-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                        [+{line.toppings.join(', ')}]
                                      </span>
                                    )}
                                    {line.note && (
                                      <span className="italic text-stone-400"> - {line.note}</span>
                                    )}
                                  </span>
                                  <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                                    {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} đ
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Action buttons */}
                            <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                              <div className="text-xs font-bold text-stone-800 dark:text-stone-200 font-mono tabular-nums whitespace-nowrap">
                                Tổng: {order.total.toLocaleString('vi-VN')} đ •{' '}
                                <span className="font-sans font-normal text-stone-500">{order.paymentMethod}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                                {order.paymentStatus === 'Chưa thanh toán' && canSettlePayment && (
                                  <button
                                    type="button"
                                    disabled={currentShift.isClosed}
                                    onClick={() => {
                                      setSettlingTableOrderId(order.id);
                                      setSettleTableMethod('Chuyển khoản / QR');
                                      setSettleTablePayState(createInitialDirectPaymentState(order.total));
                                      setSettleTableError(null);
                                      setShowTableQrModal(false);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-[#7d6254] text-white text-xs font-bold hover:bg-[#685145] disabled:opacity-50 transition inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                                  >
                                    <QrCode size={13} />
                                    Thanh toán (QR / Thẻ / Ví)
                                  </button>
                                )}
                                {order.status === 'Sẵn sàng' && canServeOrder && (
                                  <button
                                    onClick={() => {
                                      const res = serveOrder(order.id);
                                      if (!res.success) {
                                        showMsg('err', res.error || 'Không thể trả món.');
                                        return;
                                      }
                                      showMsg(
                                        'ok',
                                        `Đã trả món đơn ${order.id} cho Bàn ${selectedTable}!`
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition inline-flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
                                  >
                                    <Check size={14} />
                                    Trả món ngay
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: TRẢ MÓN (READY ORDERS) */}
          {activeTab === 'ready' && canServeOrder && (
            <div className="space-y-4">
              {readyOrders.length === 0 ? (
                <div className="bg-white dark:bg-stone-800 rounded-2xl p-12 text-center border border-stone-200 dark:border-stone-700">
                  <Coffee className="mx-auto text-stone-300 dark:text-stone-600 mb-3" size={48} />
                  <h3 className="font-bold text-stone-700 dark:text-stone-300">
                    Không có đơn nào chờ trả
                  </h3>
                  <p className="text-xs text-stone-400 mt-1">
                    Khi quầy Barista bấm xong trên KDS, đơn sẽ xuất hiện tại đây.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {readyOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-white dark:bg-stone-800 rounded-2xl border-2 border-amber-300 dark:border-amber-700 p-5 shadow-sm space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="font-black text-lg font-mono text-stone-900 dark:text-stone-100 whitespace-nowrap">
                              #{order.id}
                            </span>
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800 whitespace-nowrap shrink-0">
                              Sẵn sàng trả
                            </span>
                          </div>
                          <div className="text-xs text-stone-500 mt-0.5">
                            {order.type === 'Tại bàn' ? `Bàn số ${order.tableNumber}` : 'Mang đi'} •{' '}
                            {order.createdAt}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 whitespace-nowrap">
                            {order.total.toLocaleString('vi-VN')} đ
                          </div>
                          <div className="flex flex-col items-end gap-0.5 mt-0.5">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-semibold whitespace-nowrap shrink-0 ${
                                order.paymentStatus === 'Đã thanh toán'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {order.paymentStatus}
                            </span>
                            <span className="text-[10px] text-stone-500 font-medium whitespace-nowrap">
                              {order.paymentMethod}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Lines list */}
                      <div className="bg-stone-50 dark:bg-stone-900/50 p-3 rounded-xl space-y-1.5 text-xs">
                        {order.lines.map((line, idx) => (
                          <div
                            key={line.id || idx}
                            className="flex justify-between items-center text-stone-800 dark:text-stone-200"
                          >
                            <span className="font-medium">
                              {line.quantity}x {line.productName}
                              {isDrinkLine(line.productId, line.productName) && (
                                <>
                                  {' '}
                                  <span className="text-[10px] text-stone-500">
                                    (Size {line.size}, {line.sugar}% đường, {line.ice}% đá)
                                  </span>
                                </>
                              )}
                              {line.toppings && line.toppings.length > 0 && (
                                <span className="ml-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  · +{line.toppings.join(', ')}
                                </span>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        onClick={() => {
                          const res = serveOrder(order.id);
                          if (!res.success) {
                            showMsg('err', res.error || 'Không thể trả món.');
                            return;
                          }
                          showMsg(
                            'ok',
                            `Đã giao xong đơn ${order.id} cho ${
                              order.type === 'Tại bàn'
                                ? `Bàn ${order.tableNumber}`
                                : 'khách mang đi'
                            }!`
                          );
                        }}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition flex items-center justify-center gap-2 shadow"
                      >
                        <CheckCircle2 size={18} />
                        Xác nhận đã trả món cho khách
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GỌI MÓN TẠI BÀN */}
          {activeTab === 'new-order' && canCreateOrder && (
            <div className="space-y-4">
              {/* A3: Dải thông báo trên màn Order khi có món còn <= 5 */}
              {lowStockProducts.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">Cảnh báo tồn kho món:</span>
                    {lowStockProducts.map((item) => {
                      const unit = item.product.category === 'Bánh' ? 'cái' : 'ly';
                      return (
                        <span
                          key={item.product.id}
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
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

              {/* Quick Table Context Strip on Ordering Screen */}
              <div className="p-2.5 px-3.5 rounded-xl bg-white border border-stone-200 shadow-xs flex items-center justify-between flex-wrap gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveTab('tables')}
                    className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <LayoutGrid size={13} className="shrink-0" />
                    <span>Sơ đồ bàn</span>
                  </button>
                  <span className="font-bold text-[#7d6254] inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span>Đang phục vụ:</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#7d6254] text-white whitespace-nowrap shrink-0">Bàn {orderTable}</span>
                  </span>
                  {activeOrderForOrderTable && (
                    <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md font-semibold whitespace-nowrap">
                      Đơn đang mở: <strong className="font-mono">{activeOrderForOrderTable.id}</strong> ({activeOrderForOrderTable.total.toLocaleString('vi-VN')}đ)
                    </span>
                  )}
                </div>
                {activeOrderForOrderTable && canManageTableStatus && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferConflictMsg(null);
                        setTransferModalFromTable(orderTable);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
                    >
                      <ArrowRightLeft size={12} className="shrink-0" />
                      <span>Chuyển bàn</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergeModalFromTable(orderTable)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition"
                    >
                      <GitMerge size={12} className="shrink-0" />
                      <span>Gộp bàn</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                {/* Products List (2 cols) */}
                <div className="lg:col-span-2 min-w-0 space-y-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex-1 relative min-w-[200px]">
                      <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                      />
                      <input
                        type="text"
                        placeholder="Tìm món nhanh..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#7d6254]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pb-1">
                      {['Tất cả', 'Cà phê', 'Trà', 'Đá xay', 'Nước ép', 'Bánh'].map((cat) => (
                        <button
                          key={cat}
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                            selectedCategory === cat
                              ? 'bg-[#7d6254] text-white'
                              : 'bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Product Cards (A3: Nhãn "Chỉ còn tối đa N" màu cam khi maxQty <= 5; "Hết nguyên liệu" khi maxQty = 0) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {products
                      .filter(
                        (p) => selectedCategory === 'Tất cả' || p.category === selectedCategory
                      )
                      .filter((p) => p.name.toLowerCase().includes(searchTerm.toLowerCase()))
                      .map((prod) => {
                        const maxInfo = getProductMaxQty(prod.id, 'M', cart);
                        const isPaused = prod.isActive === false;
                        const isOutOfStock = isPaused || maxInfo.maxQty <= 0;

                        return (
                          <div
                            key={prod.id}
                            className={`bg-white dark:bg-stone-800 rounded-xl p-3 border border-stone-200 dark:border-stone-700 flex flex-col justify-between h-full min-w-0 transition relative overflow-hidden ${
                              isOutOfStock
                                ? 'opacity-45 grayscale cursor-not-allowed'
                                : 'hover:border-[#7d6254] shadow-sm'
                            }`}
                          >
                            <div>
                              <div
                                onClick={() => !isOutOfStock && handleOpenQuickCustomize(prod, 'M')}
                                className={`relative mb-2 ${!isOutOfStock ? 'cursor-pointer' : ''}`}
                                title={
                                  prod.hasOptions && prod.category !== 'Bánh'
                                    ? 'Nhấn để chọn nhanh Đường / Đá / Ghi chú'
                                    : 'Nhấn để thêm ghi chú cho món bánh'
                                }
                              >
                                <ProductImage
                                  src={prod.imageUrl}
                                  alt={prod.name}
                                  className="w-full h-24 object-cover rounded-lg"
                                />
                                {!isOutOfStock && (
                                  <span className="absolute bottom-1.5 left-1.5 bg-white/90 dark:bg-stone-900/90 text-[#7d6254] dark:text-amber-300 text-[9px] px-1.5 py-0.5 rounded font-bold shadow inline-flex items-center gap-0.5 whitespace-nowrap">
                                    <SlidersHorizontal size={9} className="shrink-0" />
                                    {prod.hasOptions && prod.category !== 'Bánh' ? 'Đường / Đá / Note' : 'Ghi chú'}
                                  </span>
                                )}
                                {isPaused ? (
                                  <span className="absolute top-1.5 right-1.5 bg-stone-700 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow whitespace-nowrap">
                                    Tạm ngừng bán
                                  </span>
                                ) : isOutOfStock ? (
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
                                onClick={() => !isOutOfStock && handleOpenQuickCustomize(prod, 'M')}
                                className={!isOutOfStock ? 'cursor-pointer' : ''}
                              >
                                <div className="text-xs font-bold text-stone-900 dark:text-stone-100 line-clamp-2 leading-snug" title={prod.name}>
                                  {prod.name}
                                </div>
                                <div className="text-[11px] font-bold text-[#7d6254] dark:text-[#c4a482] mt-0.5 tabular-nums">
                                  {prod.hasOptions
                                    ? `S: ${(prod.priceBySize.S || prod.priceBySize.M).toLocaleString('vi-VN')}đ · M: ${prod.priceBySize.M.toLocaleString('vi-VN')}đ · L: ${(prod.priceBySize.L || prod.priceBySize.M).toLocaleString('vi-VN')}đ`
                                    : `${prod.priceBySize.M.toLocaleString('vi-VN')} đ`}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2.5 flex items-center gap-1">
                              {(prod.hasOptions ? (['S', 'M', 'L'] as CupSize[]) : (['M'] as CupSize[])).map(
                                (s) => {
                                  const sMax = getProductMaxQty(prod.id, s, cart);
                                  const isAtLimit = sMax.remainingAddable <= 0;
                                  return (
                                    <button
                                      key={s}
                                      type="button"
                                      disabled={isOutOfStock || sMax.maxQty <= 0}
                                      onClick={() => handleOpenQuickCustomize(prod, s)}
                                      className={`flex-1 py-1 px-1 rounded text-[10px] font-bold whitespace-nowrap transition inline-flex items-center justify-center ${
                                        isOutOfStock || sMax.maxQty <= 0
                                          ? 'bg-stone-200 text-stone-400 cursor-not-allowed'
                                          : isAtLimit
                                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                          : 'bg-stone-100 dark:bg-stone-700 hover:bg-[#7d6254] hover:text-white text-stone-700 dark:text-stone-200'
                                      }`}
                                      title={
                                        prod.hasOptions && prod.category !== 'Bánh'
                                          ? 'Mở nhanh tùy chỉnh Đường / Đá / Ghi chú'
                                          : 'Mở nhanh ghi chú cho món bánh'
                                      }
                                    >
                                      {prod.hasOptions && prod.category !== 'Bánh' ? `Size ${s}` : 'Ghi chú'}
                                    </button>
                                  );
                                }
                              )}
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => addToCart(prod, 'M')}
                                className="px-1.5 py-1 rounded text-[10px] font-bold bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300/70 disabled:opacity-40 transition shrink-0 inline-flex items-center justify-center"
                                title={
                                  prod.hasOptions && prod.category !== 'Bánh'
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

                {/* Cart Sidebar (1 col — Sticky Viewport Panel with Pinned Total & Checkout) */}
                <div className="min-w-0 bg-white rounded-2xl border border-stone-200 shadow-md flex flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-5.75rem)] overflow-hidden">
                  {/* Pinned Cart Header */}
                  <div className="p-4 pb-3 border-b border-stone-200 shrink-0 bg-white">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-stone-900 flex items-center gap-2 text-sm">
                        <Coffee size={17} className="text-[#7d6254]" />
                        <span>{appendTargetOrder ? `Gọi thêm · ${appendTargetOrder.id}` : 'Đơn gọi tại bàn'}</span>
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-stone-500">Bàn:</span>
                        <select
                          value={orderTable}
                          onChange={(e) => {
                            const nextTable = Number(e.target.value);
                            setOrderTable(nextTable);
                            const existing = orders.find(
                              (o) =>
                                getOrderBranchId(o) === activeBranchId &&
                                o.tableNumber === nextTable &&
                                o.status !== 'Hoàn tất' &&
                                o.status !== 'Đã hủy' &&
                                o.paymentStatus === 'Chưa thanh toán'
                            );
                            setAppendTargetOrderId(existing ? existing.id : null);
                          }}
                          className="text-xs font-bold bg-stone-100 border border-stone-200 rounded-lg px-2 py-1"
                        >
                          {branchTables.map((t) => (
                            <option key={`${t.branchId}-${t.id}`} value={t.id}>
                              Bàn {t.id} ({t.area})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Cart Items & Options Body */}
                  <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-3">
                    {/* Active order append mode banner (UC-04 S-1) */}
                    {appendTargetOrder ? (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-900">
                            Bổ sung món vào đơn <span className="font-mono">{appendTargetOrder.id}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setAppendTargetOrderId(null)}
                            className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-bold text-stone-700 hover:bg-amber-100"
                          >
                            Tạo đơn mới riêng
                          </button>
                        </div>
                        <div className="text-stone-600">
                          Đơn hiện tại: <strong>{appendTargetOrder.lines.reduce((s, l) => s + l.quantity, 0)} món</strong> ·{' '}
                          <strong>{appendTargetOrder.total.toLocaleString('vi-VN')}đ</strong>. Món mới sẽ cộng dồn vào cùng hóa đơn & đẩy sang KDS.
                        </div>
                      </div>
                    ) : activeOrderForOrderTable ? (
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] flex items-center justify-between gap-2">
                        <span className="text-sky-900">
                          Bàn {orderTable} đang có đơn <strong className="font-mono">{activeOrderForOrderTable.id}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAppendTargetOrderId(activeOrderForOrderTable.id)}
                          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold shrink-0"
                        >
                          Bổ sung vào đơn này
                        </button>
                      </div>
                    ) : null}

                    {/* Items in cart with Size S/M/L, Sugar %, Ice % & Customer Note */}
                    <div className="space-y-2.5">
                      {cart.length === 0 ? (
                        <div className="text-center py-8 text-stone-400 text-xs">
                          Chưa có món nào. Bấm chọn món bên trái để thêm vào đơn.
                        </div>
                      ) : (
                        cart.map((line) => {
                          const prod = products.find((p) => p.id === line.productId);
                          const lineMaxInfo = getProductMaxQty(
                            line.productId,
                            line.size,
                            cart,
                            line.id
                          );
                          const isAtMax = line.quantity >= lineMaxInfo.maxQty;

                          return (
                            <div
                              key={line.id}
                              className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/40 space-y-2 text-xs border border-stone-200/70 dark:border-stone-700/70"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5 flex-wrap">
                                    <span>
                                      {line.productName}
                                      {prod?.hasOptions && prod.category !== 'Bánh' ? ` (Size ${line.size})` : ''}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        lineMaxInfo.maxQty <= 5 || isAtMax
                                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                          : 'bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                                      }`}
                                    >
                                      Còn tối đa {lineMaxInfo.maxQty}
                                    </span>
                                  </div>
                                  <div className="text-stone-500 font-mono mt-0.5 text-[11px]">
                                    {line.unitPrice.toLocaleString('vi-VN')} đ x {line.quantity} ={' '}
                                    <strong className="text-[#7d6254]">
                                      {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} đ
                                    </strong>
                                  </div>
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
                                    onClick={() => handleSetCartLineQty(line, line.quantity - 1)}
                                    className="w-6 h-6 rounded bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold flex items-center justify-center"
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
                                      handleSetCartLineQty(line, val);
                                    }}
                                    className="w-10 text-center font-bold font-mono text-xs py-0.5 rounded border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isAtMax) {
                                        showMsg(
                                          'err',
                                          `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`
                                        );
                                        return;
                                      }
                                      handleSetCartLineQty(line, line.quantity + 1);
                                    }}
                                    className={`w-6 h-6 rounded font-bold flex items-center justify-center ${
                                      isAtMax
                                        ? 'bg-stone-200 dark:bg-stone-800 text-stone-400 cursor-not-allowed'
                                        : 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-[#7d6254] hover:text-white'
                                    }`}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>

                              {/* Size + Sugar (Giảm đường) + Ice (Giảm đá) controls */}
                              {prod?.hasOptions && (
                                <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-stone-200 dark:border-stone-700">
                                  <div>
                                    <span className="text-[10px] font-bold text-stone-500 block mb-0.5">
                                      Chọn Size:
                                    </span>
                                    <div className="flex gap-1">
                                      {(['S', 'M', 'L'] as CupSize[]).map((sz) => (
                                        <button
                                          key={sz}
                                          type="button"
                                          onClick={() => handleSetCartLineSize(line, sz)}
                                          className={`flex-1 py-0.5 rounded text-[10px] font-bold border transition ${
                                            line.size === sz
                                              ? 'bg-[#7d6254] text-white border-[#7d6254]'
                                              : 'bg-white dark:bg-stone-800 border-stone-300 dark:border-stone-600'
                                          }`}
                                        >
                                          {sz}
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div>
                                    <span className="text-[10px] font-bold text-stone-500 block mb-0.5">
                                      Giảm đường:
                                    </span>
                                    <select
                                      value={line.sugar}
                                      onChange={(e) =>
                                        handleUpdateCartLineOption(line.id, {
                                          sugar: Number(e.target.value),
                                        })
                                      }
                                      className="w-full py-0.5 px-1 rounded border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 text-[10px] font-bold"
                                    >
                                      {[100, 70, 50, 30, 0].map((v) => (
                                        <option key={v} value={v}>
                                          {v === 100
                                            ? '100% đường'
                                            : v === 0
                                            ? '0% (Không đường)'
                                            : `${v}% đường`}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <span className="text-[10px] font-bold text-stone-500 block mb-0.5">
                                      Giảm đá:
                                    </span>
                                    <select
                                      value={line.ice}
                                      onChange={(e) =>
                                        handleUpdateCartLineOption(line.id, {
                                          ice: Number(e.target.value),
                                        })
                                      }
                                      className="w-full py-0.5 px-1 rounded border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 text-[10px] font-bold"
                                    >
                                      {[100, 70, 50, 30, 0].map((v) => (
                                        <option key={v} value={v}>
                                          {v === 100
                                            ? '100% đá'
                                            : v === 0
                                            ? '0% (Không đá)'
                                            : `${v}% đá`}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                              )}

                              {/* Per-item customer note */}
                              <div>
                                <input
                                  type="text"
                                  placeholder="Ý kiến khách cho món này (VD: ít ngọt, để đá riêng, mang về...)"
                                  value={line.note || ''}
                                  onChange={(e) =>
                                    handleUpdateCartLineOption(line.id, { note: e.target.value })
                                  }
                                  className="w-full px-2 py-1 rounded border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-800 text-[11px]"
                                />
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {!appendTargetOrder && (
                      <>
                    {/* Discount / Promo Selection & Customer Feedback */}
                    <div className="pt-2 border-t border-stone-200 dark:border-stone-700 space-y-2 text-xs">
                      {canApplyPromo && (
                        <div>
                          <label className="block font-bold text-[11px] mb-1 text-stone-700 dark:text-stone-300">
                            Chọn giảm giá / Mã khuyến mãi:
                          </label>
                          <div className="flex flex-wrap gap-1 mb-1">
                            {validBranchPromos.map((p) => {
                                const isSelected =
                                  serverPromoCode.toUpperCase() === p.code.toUpperCase();
                                const isEligible = serverSubtotal >= p.minOrderValue;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                      setServerPromoCode(isSelected ? '' : p.code)
                                    }
                                    className={`px-2 py-1 rounded text-[10px] font-bold border transition ${
                                      isSelected
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : isEligible
                                        ? 'bg-stone-100 dark:bg-stone-700 text-[#7d6254] dark:text-amber-300 border-stone-300 dark:border-stone-600 hover:bg-[#7d6254] hover:text-white'
                                        : 'bg-stone-100 dark:bg-stone-800 text-stone-400 border-stone-200'
                                    }`}
                                  >
                                    {p.code} (-
                                    {p.type === 'pct'
                                      ? `${p.value}%`
                                      : `${p.value.toLocaleString('vi-VN')}đ`}
                                    )
                                  </button>
                                );
                              })}
                          </div>
                          <input
                            type="text"
                            placeholder="Nhập hoặc chọn mã giảm giá phía trên"
                            value={serverPromoCode}
                            onChange={(e) => setServerPromoCode(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent uppercase text-xs"
                          />
                        </div>
                      )}

                      <MemberLoyaltySelector
                        members={members}
                        phone={serverMemberPhone}
                        onPhoneChange={setServerMemberPhone}
                        pointsToUse={serverPointsToUse}
                        onPointsToUseChange={setServerPointsToUse}
                        subtotal={serverSubtotal}
                        promoDiscount={serverDiscount}
                        title="Tra cứu & Áp dụng Hội viên (SĐT):"
                      />

                      <div>
                        <label className="block font-bold text-[11px] mb-1 text-stone-700 dark:text-stone-300">
                          Ý kiến / Yêu cầu của khách hàng khi gọi món:
                        </label>
                        <input
                          type="text"
                          placeholder="VD: Mang ra cùng lúc, khách cần thêm khăn giấy, ít ngọt..."
                          value={serverCustomerNote}
                          onChange={(e) => setServerCustomerNote(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent text-xs"
                        />
                      </div>

                      {/* Payment Method Selection — gated by RBAC payment.settle (Non-cash only for Server) */}
                      {canSettlePayment ? (
                        <div className="pt-1.5 border-t border-stone-200 dark:border-stone-700 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="block font-bold text-[11px] text-stone-700 dark:text-stone-300">
                              Hình thức thanh toán không tiền mặt:
                            </label>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500">
                              <Lock size={10} className="shrink-0" />
                              Tiền mặt chỉ thu tại Thu ngân
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {NON_CASH_PAYMENT_OPTIONS.map((opt) => {
                              const Icon = opt.icon;
                              const isSelected = serverPaymentMethod === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setServerPaymentMethod(opt.id)}
                                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                                    isSelected
                                      ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                                      : 'bg-stone-50 dark:bg-stone-900/50 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-600 hover:border-[#7d6254]'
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
                              onClick={() => setServerPayNow(false)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                                !serverPayNow
                                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border-amber-400'
                                  : 'bg-transparent text-stone-500 border-stone-300 dark:border-stone-600'
                              }`}
                            >
                              Thanh toán sau tại quầy
                            </button>
                            <button
                              type="button"
                              onClick={() => setServerPayNow(true)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                                serverPayNow
                                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                  : 'bg-transparent text-stone-500 border-stone-300 dark:border-stone-600'
                              }`}
                            >
                              Khách thanh toán ngay
                            </button>
                          </div>

                          {/* Direct Interactive Payment Controls for Waiter */}
                          {serverPayNow && (
                            <DirectPaymentPanel
                              paymentMethod={serverPaymentMethod}
                              totalAmount={serverFinalTotal}
                              state={serverPayState}
                              onChange={setServerPayState}
                              disabled={currentShift.isClosed}
                              onOpenQr={(provider) => {
                                if (cart.length === 0) return;
                                const check = validateCartBeforeSubmit(cart);
                                if (!check.valid) {
                                  setStockConflictsModal(check.conflicts);
                                  return;
                                }
                                setQrProvider(provider);
                                setQrOrderRef(`PV${Date.now().toString().slice(-5)}`);
                                setShowQrPaymentModal(true);
                              }}
                            />
                          )}
                        </div>
                      ) : (
                        <div className="pt-1.5 border-t border-stone-200 dark:border-stone-700">
                          <div className="p-2.5 rounded-lg bg-stone-50 dark:bg-stone-900/50 border border-stone-200 dark:border-stone-700 text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                            Đơn gọi tại bàn sẽ chuyển thẳng sang quầy Barista. Khách thanh toán trực tiếp tại quầy Thu ngân.
                          </div>
                        </div>
                      )}
                    </div>
                      </>
                    )}

                    {appendTargetOrder && (
                      <div className="pt-2 border-t border-stone-200 dark:border-stone-700 text-xs">
                        <label className="block font-bold text-[11px] mb-1 text-stone-700 dark:text-stone-300">
                          Ghi chú bổ sung cho quầy Pha chế:
                        </label>
                        <input
                          type="text"
                          placeholder="VD: Mang ra sớm, bàn gọi thêm..."
                          value={serverCustomerNote}
                          onChange={(e) => setServerCustomerNote(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-600 bg-transparent text-xs"
                        />
                      </div>
                    )}
                  </div>

                  {/* Pinned Summary & Submit Footer (Always visible without page scroll) */}
                  <div className="p-4 pt-3 border-t-2 border-stone-200 bg-stone-50/95 shrink-0 space-y-1.5">
                    {appendTargetOrder ? (
                      <>
                        <div className="flex justify-between text-xs text-stone-500">
                          <span>Đơn hiện tại ({appendTargetOrder.id}):</span>
                          <span className="font-mono">{appendTargetOrder.total.toLocaleString('vi-VN')} đ</span>
                        </div>
                        <div className="flex justify-between text-xs font-bold text-amber-700 dark:text-amber-300">
                          <span>Món gọi thêm ({cart.reduce((s, l) => s + l.quantity, 0)} món):</span>
                          <span className="font-mono">+{serverSubtotal.toLocaleString('vi-VN')} đ</span>
                        </div>
                        <div className="flex justify-between text-sm font-bold text-stone-900 dark:text-stone-100">
                          <span>Tổng đơn dự kiến sau bổ sung:</span>
                          <span className="font-mono text-[#7d6254] dark:text-[#c4a482]">
                            {(appendTargetOrder.total + serverSubtotal).toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between text-xs text-stone-500">
                          <span>Tạm tính:</span>
                          <span className="font-mono">{serverSubtotal.toLocaleString('vi-VN')} đ</span>
                        </div>
                        {serverLoyalty.tierDiscount > 0 && serverMember && (
                          <div className="flex justify-between text-xs font-bold text-emerald-600">
                            <span>Ưu đãi Hạng {serverMember.tier} (-{serverLoyalty.tierDiscountPct}%):</span>
                            <span className="font-mono">-{serverLoyalty.tierDiscount.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                        {serverDiscount > 0 && (
                          <div className="flex justify-between text-xs font-bold text-emerald-600">
                            <span>Giảm giá ({activeServerPromo?.code}):</span>
                            <span className="font-mono">-{serverDiscount.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                        {serverLoyalty.pointsDiscount > 0 && (
                          <div className="flex justify-between text-xs font-bold text-emerald-600">
                            <span>Đổi {serverLoyalty.pointsUsed} điểm:</span>
                            <span className="font-mono">-{serverLoyalty.pointsDiscount.toLocaleString('vi-VN')} đ</span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm font-bold text-stone-900 dark:text-stone-100">
                          <span>Tổng thanh toán:</span>
                          <span className="font-mono text-[#7d6254] dark:text-[#c4a482]">
                            {serverFinalTotal.toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                        {serverMember && serverSubtotal > 0 && (
                          <div className="flex justify-between text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <span className="flex items-center gap-1">
                              <Sparkles size={12} />
                              Tích lũy dự kiến ({serverMember.name}):
                            </span>
                            <span className="font-mono">+{serverLoyalty.pointsEarned} điểm</span>
                          </div>
                        )}
                      </>
                    )}

                    <button
                      disabled={cart.length === 0 || currentShift.isClosed}
                      onClick={handleSendOrder}
                      className="w-full py-2.5 rounded-xl bg-[#7d6254] text-white font-bold text-sm hover:bg-[#685145] transition disabled:opacity-40 disabled:cursor-not-allowed shadow"
                    >
                      {currentShift.isClosed
                        ? 'Thu ngân chưa mở ca (Khóa đặt món)'
                        : appendTargetOrder
                        ? `Bổ sung vào ${appendTargetOrder.id} & Đẩy sang KDS`
                        : canSettlePayment && serverPayNow && serverPaymentMethod === 'Chuyển khoản / QR'
                        ? 'Mở mã VietQR & Gửi đơn sang Barista'
                        : canSettlePayment && serverPayNow && serverPaymentMethod === 'Ví điện tử (MoMo / ZaloPay)'
                        ? `Mở mã QR ${serverPayState.eWalletProvider} & Gửi đơn sang Barista`
                        : canSettlePayment && serverPayNow
                        ? `Xác nhận thu tiền (${serverPaymentMethod}) & Gửi Barista`
                        : 'Gửi đơn sang quầy Barista'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* A3: Modal cảnh báo xung đột tồn kho khi có đơn khác vừa đặt */}
      {stockConflictsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-stone-800 rounded-2xl p-5 space-y-4 shadow-2xl border border-red-300">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle size={22} />
              <h3 className="font-mont font-bold text-base">
                Biến động tồn kho khi gửi pha chế
              </h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              Vừa có đơn khác đặt trước làm giảm lượng nguyên liệu khả dụng. Đơn hàng{' '}
              <strong>chưa được gửi</strong>. Các món bị ảnh hưởng:
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {stockConflictsModal.map((c) => (
                <div
                  key={c.lineId}
                  className="p-2.5 rounded-xl bg-amber-50 dark:bg-stone-900 border border-amber-300 text-xs space-y-0.5"
                >
                  <div className="font-bold text-stone-900 dark:text-stone-100">
                    {c.productName}
                    {isDrinkLine(c.productId, c.productName) ? ` (Size ${c.size})` : ''}
                  </div>
                  <div className="text-red-600 font-semibold">
                    Vừa có đơn khác đặt, hiện chỉ còn tối đa {c.availableMaxQty} (Đang chọn:{' '}
                    {c.requestedQty})
                  </div>
                  <div className="text-[11px] text-stone-500">
                    Nguyên liệu giới hạn: {c.limitingIngredientName}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStockConflictsModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-stone-200 dark:bg-stone-700 text-xs font-bold"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleAcceptConflictAdjustment}
                className="flex-1 py-2.5 rounded-xl bg-[#7d6254] hover:bg-[#684f42] text-white text-xs font-bold shadow"
              >
                Đồng ý điều chỉnh giỏ về mức còn lại
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Customize Modal (Size, Sugar %, Ice %, Quick Notes) */}
      <QuickOrderItemModal
        product={customizingProduct?.product || null}
        initialSize={customizingProduct?.initialSize || 'M'}
        cartLines={cart}
        getProductMaxQty={getProductMaxQty}
        onConfirmAdd={handleConfirmQuickAddToCart}
        onClose={() => setCustomizingProduct(null)}
      />

      {/* VietQR / E-Wallet QR Modal for Server immediate QR payment */}
      <VietQRPaymentModal
        isOpen={canSettlePayment && showQrPaymentModal}
        amount={serverFinalTotal}
        orderReference={qrOrderRef}
        tableLabel={`Bàn ${orderTable}`}
        branchName={activeBranch?.name || 'Chi nhánh Cầu Giấy'}
        itemCount={cart.reduce((s, l) => s + l.quantity, 0)}
        paymentTitle={
          qrProvider === 'VietQR'
            ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
            : `MÃ QR VÍ ĐIỆN TỬ ${qrProvider.toUpperCase()}`
        }
        paymentSubtitle={
          qrProvider === 'VietQR'
            ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
            : `Quét mã bằng ứng dụng ${qrProvider} để thanh toán ngay`
        }
        providerBadge={qrProvider.toUpperCase()}
        onConfirmPaid={() =>
          executeSendOrder(
            true,
            qrProvider === 'VietQR' ? 'Chuyển khoản / QR' : `Ví điện tử (${qrProvider})`
          )
        }
        onSwitchToCounterPay={() => executeSendOrder(false, 'Thanh toán tại quầy')}
        onClose={() => setShowQrPaymentModal(false)}
      />

      {/* Non-Cash Settlement Modal for Unpaid Table Order (QR / Card / E-Wallet only) */}
      {settlingTableOrderId && (() => {
        const targetOrder = orders.find((o) => o.id === settlingTableOrderId);
        if (!targetOrder) return null;

        const handleCompleteTableSettle = (methodLabel: string) => {
          const res = payOrder(targetOrder.id, methodLabel, targetOrder.total);
          if (!res.success) {
            setSettleTableError(res.error || 'Không thể hoàn tất thanh toán.');
            setShowTableQrModal(false);
            return;
          }
          setShowTableQrModal(false);
          setSettlingTableOrderId(null);
          showMsg(
            'ok',
            `Đã thanh toán đơn ${targetOrder.id} (${targetOrder.total.toLocaleString('vi-VN')} VND) qua ${methodLabel}!`
          );
        };

        return (
          <>
            <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-white dark:bg-stone-800 rounded-2xl p-5 shadow-2xl border border-stone-200 dark:border-stone-700 space-y-3.5 text-xs">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
                  <div>
                    <h3 className="font-mont font-bold text-sm text-stone-900 dark:text-stone-100">
                      Thanh toán đơn #{targetOrder.id} ({targetOrder.tableNumber ? `Bàn ${targetOrder.tableNumber}` : 'Mang đi'})
                    </h3>
                    <p className="text-[11px] text-stone-500 mt-0.5 flex items-center gap-1">
                      <Lock size={11} className="shrink-0" />
                      Chỉ áp dụng QR / Thẻ / Ví điện tử (Tiền mặt do Thu ngân thu)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSettlingTableOrderId(null)}
                    className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-[#f6eee6] dark:bg-stone-900/60 flex items-center justify-between">
                  <span className="font-semibold text-stone-600 dark:text-stone-300">Số tiền cần thanh toán:</span>
                  <span className="font-mono tabular-nums font-black text-base text-[#4f7d5c] dark:text-emerald-300">
                    {targetOrder.total.toLocaleString('vi-VN')} VND
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {NON_CASH_PAYMENT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const isSelected = settleTableMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSettleTableMethod(opt.id);
                          setSettleTableError(null);
                        }}
                        className={`px-2 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                          isSelected
                            ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                            : 'bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-600'
                        }`}
                      >
                        <Icon size={13} className="shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <DirectPaymentPanel
                  paymentMethod={settleTableMethod}
                  totalAmount={targetOrder.total}
                  state={settleTablePayState}
                  onChange={setSettleTablePayState}
                  disabled={currentShift.isClosed}
                  onOpenQr={(provider) => {
                    setTableQrProvider(provider);
                    setShowTableQrModal(true);
                  }}
                />

                {settleTableError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-300 text-red-700 font-bold flex items-center gap-1.5">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{settleTableError}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                  <button
                    type="button"
                    onClick={() => setSettlingTableOrderId(null)}
                    className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 font-bold"
                  >
                    Đóng
                  </button>
                  {settleTableMethod === 'Thẻ ngân hàng' && (
                    <button
                      type="button"
                      disabled={currentShift.isClosed}
                      onClick={() => {
                        if (!settleTablePayState.cardPosApproved) {
                          setSettleTableError('Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi xác nhận.');
                          return;
                        }
                        handleCompleteTableSettle('Thẻ ngân hàng');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#4f7d5c] hover:bg-[#3f6749] text-white font-bold shadow-xs"
                    >
                      Xác nhận đã quẹt thẻ
                    </button>
                  )}
                </div>
              </div>
            </div>

            <VietQRPaymentModal
              isOpen={showTableQrModal}
              amount={targetOrder.total}
              orderReference={targetOrder.id}
              tableLabel={targetOrder.tableNumber ? `Bàn ${targetOrder.tableNumber}` : 'Mang đi'}
              branchName={activeBranch?.name || 'NOPITA Coffee'}
              itemCount={targetOrder.lines.reduce((s, l) => s + l.quantity, 0)}
              paymentTitle={
                tableQrProvider === 'VietQR'
                  ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
                  : `MÃ QR VÍ ĐIỆN TỬ ${tableQrProvider.toUpperCase()}`
              }
              paymentSubtitle={
                tableQrProvider === 'VietQR'
                  ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
                  : `Quét mã bằng ứng dụng ${tableQrProvider} để thanh toán ngay`
              }
              providerBadge={tableQrProvider.toUpperCase()}
              onConfirmPaid={() =>
                handleCompleteTableSettle(
                  tableQrProvider === 'VietQR' ? 'Chuyển khoản / QR' : `Ví điện tử (${tableQrProvider})`
                )
              }
              onClose={() => setShowTableQrModal(false)}
            />
          </>
        );
      })()}

      {/* Quick Member Loyalty Lookup Modal for Server */}
      {showMemberLookupModal && (() => {
        const lookedUpMember = findMemberByPhone(members, lookupPhoneInput);
        const tierPct = lookedUpMember ? getTierDiscountPercent(lookedUpMember.tier) : 0;
        const nextInfo = lookedUpMember ? getNextTierInfo(lookedUpMember.totalAccumulatedPoints) : null;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white dark:bg-stone-800 rounded-2xl p-5 space-y-4 shadow-2xl border border-[#b9a496]/40 text-xs">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
                <div className="flex items-center gap-2">
                  <Award size={18} className="text-[#7d6254] dark:text-amber-300" />
                  <h3 className="font-mont font-bold text-sm">Tra cứu điểm Hội viên theo SĐT</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMemberLookupModal(false)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="tel"
                  placeholder="Nhập SĐT khách hàng (VD: 0935111222)"
                  value={lookupPhoneInput}
                  onChange={(e) => {
                    setLookupPhoneInput(e.target.value);
                    setLookupNotFound(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setLookupNotFound(
                        Boolean(lookupPhoneInput.trim()) && !findMemberByPhone(members, lookupPhoneInput)
                      );
                    }
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-[#b9a496] bg-transparent text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLookupNotFound(
                      Boolean(lookupPhoneInput.trim()) && !findMemberByPhone(members, lookupPhoneInput)
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#684f42] text-white font-bold"
                >
                  Kiểm tra
                </button>
              </div>

              {lookupNotFound && !lookedUpMember && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>Không tìm thấy hội viên với SĐT "{lookupPhoneInput.trim()}". Khách có thể đăng ký thành viên mới tại quầy Thu ngân.</span>
                </div>
              )}

              {lookedUpMember && (
                <div className="p-3.5 rounded-xl bg-[#f6eee6] dark:bg-stone-900/70 border border-[#b9a496]/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="font-bold text-sm text-stone-900 dark:text-stone-100">
                        {lookedUpMember.name}
                      </div>
                      <div className="text-[11px] font-mono text-stone-500">{lookedUpMember.phone}</div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${getTierBadgeStyle(lookedUpMember.tier)}`}>
                      Hạng {lookedUpMember.tier}
                      {tierPct > 0 ? ` · Giảm ${tierPct}%` : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2 rounded-lg bg-white dark:bg-stone-800 border border-[#b9a496]/30">
                      <div className="text-[10px] text-stone-500">Điểm khả dụng</div>
                      <div className="font-mont font-black text-base text-[#7d6254] dark:text-amber-300">
                        {lookedUpMember.points} điểm
                      </div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        = {(lookedUpMember.points * POINT_VALUE_VND).toLocaleString('vi-VN')}đ
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-stone-800 border border-[#b9a496]/30">
                      <div className="text-[10px] text-stone-500">Tổng điểm tích lũy</div>
                      <div className="font-mont font-black text-base text-stone-800 dark:text-stone-100">
                        {lookedUpMember.totalAccumulatedPoints} điểm
                      </div>
                      <div className="text-[10px] text-stone-500">
                        {nextInfo?.nextTier
                          ? `Còn ${nextInfo.neededPoints} điểm lên ${nextInfo.nextTier}`
                          : 'Đã đạt hạng tối đa'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setServerMemberPhone(lookedUpMember.phone);
                      setServerPointsToUse(0);
                      setShowMemberLookupModal(false);
                      setActiveTab('new-order');
                      showMsg(
                        'ok',
                        `Đã áp dụng hội viên ${lookedUpMember.name} (${lookedUpMember.tier}${
                          tierPct > 0 ? ` - giảm ${tierPct}%` : ''
                        }) vào màn Gọi món tại bàn!`
                      );
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#4f7d5c] hover:bg-[#3f6749] text-white font-bold text-xs shadow transition"
                  >
                    Áp dụng hội viên này vào đơn gọi món
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {/* Modal Chuyển bàn (UC-16) */}
      {transferModalFromTable !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTransferModalFromTable(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-stone-800 rounded-2xl p-5 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-700 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft size={18} className="text-sky-600" />
                <h3 className="font-mont font-bold text-sm">
                  Chuyển Bàn {transferModalFromTable} sang bàn trống
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalFromTable(null)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X size={16} />
              </button>
            </div>

            {transferConflictMsg && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-900 dark:text-amber-200 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>{transferConflictMsg.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const fromT = transferModalFromTable;
                    setTransferModalFromTable(null);
                    setTransferConflictMsg(null);
                    setMergeModalFromTable(fromT);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1.5"
                >
                  <GitMerge size={13} />
                  Chuyển sang chức năng Gộp bàn ngay
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
              {branchTables
                .filter((t) => t.id !== transferModalFromTable)
                .map((t) => {
                  const st = getTableStatus(t.id);
                  const isEmpty = st.orders.length === 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const res = transferTable(transferModalFromTable, t.id);
                        if (!res.success) {
                          setTransferConflictMsg({
                            targetTable: t.id,
                            message:
                              res.error ||
                              `Bàn ${t.id} đang có khách. Không thể chuyển sang bàn đã có khách — vui lòng chọn chức năng Gộp bàn.`,
                          });
                          return;
                        }
                        showMsg(
                          'ok',
                          `Đã chuyển toàn bộ đơn từ Bàn ${transferModalFromTable} sang Bàn ${t.id}!`
                        );
                        setSelectedTable(t.id);
                        setTransferConflictMsg(null);
                        setTransferModalFromTable(null);
                      }}
                      className={`p-3 rounded-xl border text-left transition ${
                        isEmpty
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 hover:border-emerald-600 hover:bg-emerald-100'
                          : 'bg-orange-50/70 dark:bg-orange-950/20 border-orange-300 text-orange-900 dark:text-orange-200 hover:border-orange-500'
                      }`}
                    >
                      <div className="font-bold text-sm">Bàn {t.id}</div>
                      <div className="text-[10px] opacity-75">{t.area}</div>
                      <div
                        className={`text-[10px] font-bold mt-1 ${
                          isEmpty ? 'text-emerald-700 dark:text-emerald-300' : 'text-orange-700 dark:text-orange-300'
                        }`}
                      >
                        {isEmpty ? 'Trống (Chọn)' : 'Đang có khách'}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Gộp bàn (UC-16) */}
      {mergeModalFromTable !== null && (() => {
        const occupiedTargets = branchTables.filter(
          (t) => t.id !== mergeModalFromTable && getTableStatus(t.id).orders.length > 0
        );
        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setMergeModalFromTable(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white dark:bg-stone-800 rounded-2xl p-5 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-700 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700 pb-3">
                <div className="flex items-center gap-2">
                  <GitMerge size={18} className="text-amber-600" />
                  <h3 className="font-mont font-bold text-sm">
                    Gộp Bàn {mergeModalFromTable} vào bàn đang có khách
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMergeModalFromTable(null)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
                  <X size={16} />
                </button>
              </div>

              {occupiedTargets.length === 0 ? (
                <div className="p-6 text-center text-stone-500 space-y-1">
                  <div className="font-bold text-stone-700 dark:text-stone-300">
                    Không có bàn nào khác đang có khách để gộp.
                  </div>
                  <p className="text-[11px]">
                    Nếu muốn đổi sang bàn trống, vui lòng dùng chức năng Chuyển bàn.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {occupiedTargets.map((t) => {
                    const st = getTableStatus(t.id);
                    const totalAmt = st.orders.reduce((sum, o) => sum + o.total, 0);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          const res = mergeTables(mergeModalFromTable, t.id);
                          if (!res.success) {
                            showMsg('err', res.error || 'Không thể gộp bàn.');
                            return;
                          }
                          showMsg(
                            'ok',
                            `Đã gộp toàn bộ món từ Bàn ${mergeModalFromTable} vào Bàn ${t.id}! Bàn ${mergeModalFromTable} đã chuyển về trạng thái Trống.`
                          );
                          setSelectedTable(t.id);
                          setMergeModalFromTable(null);
                        }}
                        className="w-full p-3 rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/20 hover:bg-amber-100 dark:hover:bg-amber-950/40 flex items-center justify-between text-left transition"
                      >
                        <div>
                          <div className="font-bold text-sm text-stone-900 dark:text-stone-100">
                            Bàn {t.id} ({t.area})
                          </div>
                          <div className="text-[11px] text-stone-600 dark:text-stone-300">
                            {st.orders.map((o) => o.id).join(', ')} · {st.status}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-amber-800 dark:text-amber-300">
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
