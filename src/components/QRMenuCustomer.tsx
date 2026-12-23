import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppStore, isPromotionValidForBranch } from '../store';
import { ProductImage } from './ProductImage';
import { NopitaLogo } from './NopitaLogo';
import { VietQRPaymentModal } from './VietQRPaymentModal';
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
import { CupSize, OrderLine, CartStockConflict, Role } from '../types';
import { STANDARD_TOPPINGS, calculateToppingsPrice } from '../data/initialData';
import {
  ShoppingBag,
  Check,
  AlertCircle,
  AlertTriangle,
  CreditCard,
  Store,
  MapPin,
  Search,
  LogIn,
  User,
  Lock,
  KeyRound,
  QrCode,
  Tag,
  Award,
  LogOut,
  Coffee,
  Utensils,
  Calculator,
  ChefHat,
  Package,
  BarChart3,
  ShieldAlert,
  SlidersHorizontal,
  Plus,
  X,
  ArrowRight,
  Sparkles,
  Wallet,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface QRMenuCustomerProps {
  tableNumber?: number;
  onBackToHome?: () => void;
  onTrackOrder?: (orderId: string) => void;
}

interface RoleQuickLoginOption {
  role: Role;
  label: string;
  shortDesc: string;
  username: string;
  password: string;
  icon: React.ReactNode;
}

const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

const ROLE_LOGIN_OPTIONS: RoleQuickLoginOption[] = IS_DEMO_MODE
  ? [
      {
        role: 'Phục vụ',
        label: 'Phục vụ',
        shortDesc: 'Sơ đồ bàn, Gọi món & Trả món',
        username: 'phucvu',
        password: '',
        icon: <Utensils size={15} />,
      },
      {
        role: 'Thu ngân',
        label: 'Thu ngân',
        shortDesc: 'Bán hàng POS, Mở/Đóng ca & Hóa đơn',
        username: 'thungan',
        password: '',
        icon: <Calculator size={15} />,
      },
      {
        role: 'Pha chế',
        label: 'Pha chế (KDS)',
        shortDesc: 'Nhận đơn KDS, Pha chế & Công thức',
        username: 'phache',
        password: '',
        icon: <ChefHat size={15} />,
      },
      {
        role: 'Nhân viên kho',
        label: 'Nhân viên kho',
        shortDesc: 'Tồn kho FEFO, Nhập lô & Kiểm kê',
        username: 'nhanvienkho',
        password: '',
        icon: <Package size={15} />,
      },
      {
        role: 'Cửa hàng trưởng',
        label: 'Cửa hàng trưởng',
        shortDesc: 'Báo cáo, Lịch ca, Định mức & Duyệt đơn',
        username: 'cuahangtruong',
        password: '',
        icon: <BarChart3 size={15} />,
      },
      {
        role: 'Quản trị viên',
        label: 'Quản trị viên',
        shortDesc: 'Quản trị toàn chuỗi, Chi nhánh & RBAC',
        username: 'quantri',
        password: '',
        icon: <ShieldAlert size={15} />,
      },
    ]
  : [];

export const QRMenuCustomer: React.FC<QRMenuCustomerProps> = ({
  tableNumber,
  onTrackOrder,
}) => {
  const { branchId: paramBranchId, tableCode: paramTableCode } = useParams<{
    branchId?: string;
    tableCode?: string;
  }>();
  const navigate = useNavigate();

  // Subscribe to store state so UI updates immediately on stock or auth changes
  const {
    products,
    ingredients,
    lots,
    giuRecords,
    recipes,
    getProductMaxQty,
    getToppingMaxQty,
    validateCartBeforeSubmit,
    createOrder,
    members,
    promotions,
    tables,
    branches,
    currentShift,
    currentUser,
    login,
    logout,
    activeBranchId,
    setActiveBranchId,
  } = useAppStore();

  // Keep reactive reference to stock state
  void ingredients;
  void lots;
  void giuRecords;
  void recipes;

  // Find table from route params or fallback to prop
  const matchedTable = useMemo(() => {
    if (paramTableCode) {
      const cleanCode = paramTableCode.trim().toUpperCase();
      return (
        tables.find((t) => {
          const matchesCode = t.code.toUpperCase() === cleanCode || String(t.id) === cleanCode;
          const matchesBranch =
            !paramBranchId || t.branchId.toUpperCase() === paramBranchId.trim().toUpperCase();
          return matchesCode && matchesBranch;
        }) || null
      );
    }
    if (tableNumber) {
      return tables.find((t) => t.id === tableNumber) || null;
    }
    return null;
  }, [tables, paramTableCode, paramBranchId, tableNumber]);

  const currentBranchId = matchedTable?.branchId || activeBranchId || 'CN-CG';
  const branchTables = useMemo(
    () => tables.filter((t) => t.branchId === currentBranchId),
    [tables, currentBranchId]
  );

  const matchedBranch = useMemo(() => {
    return branches.find((b) => b.id === currentBranchId) || branches[0] || null;
  }, [branches, currentBranchId]);

  // Product Filter & Search state
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);

  // Cart & Order Options state
  const [cart, setCart] = useState<OrderLine[]>([]);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState<boolean>(false);
  const [table, setTable] = useState<number>(matchedTable ? matchedTable.id : branchTables[0]?.id || 1);
  const [orderType, setOrderType] = useState<'Tại bàn' | 'Mang đi'>('Tại bàn');
  const [paymentMethod, setPaymentMethod] = useState<
    'Chuyển khoản / QR' | 'Thẻ ngân hàng' | 'Ví điện tử (MoMo / ZaloPay)' | 'Thanh toán tại quầy'
  >('Chuyển khoản / QR');
  const [custPayState, setCustPayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [custQrProvider, setCustQrProvider] = useState<string>('VietQR');

  // Customer promo & membership options
  const [memberPhone, setMemberPhone] = useState('');
  const [lookupNotFound, setLookupNotFound] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [pointsToUse, setPointsToUse] = useState<number>(0);
  const [customerOrderNote, setCustomerOrderNote] = useState('');

  // Live member derivation so points & tier always reflect the latest store state
  const memberFound = useMemo(
    () => findMemberByPhone(members, memberPhone) || null,
    [members, memberPhone]
  );

  // Top-bar quick modals (Login Modal, Promo Modal)
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [selectedRoleForLogin, setSelectedRoleForLogin] = useState<Role | null>(null);
  const [loginUsername, setLoginUsername] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [showPromoLookupModal, setShowPromoLookupModal] = useState<boolean>(false);

  // Modal for customizing selected product
  const [customizingProduct, setCustomizingProduct] = useState<any>(null);
  const [selectedSize, setSelectedSize] = useState<CupSize>('M');
  const [sugar, setSugar] = useState<number>(100);
  const [ice, setIce] = useState<number>(100);
  const [toppings, setToppings] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [modalQty, setModalQty] = useState(1);
  const [modalLimitWarning, setModalLimitWarning] = useState<string | null>(null);

  // Success & Warning states
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [orderSummaryText, setOrderSummaryText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [stockLimitBanner, setStockLimitBanner] = useState<string | null>(null);
  const [stockConflictsModal, setStockConflictsModal] = useState<CartStockConflict[] | null>(null);
  const [showQrPaymentModal, setShowQrPaymentModal] = useState<boolean>(false);
  const [qrTransactionRef, setQrTransactionRef] = useState<string>('QR1001');

  const showLimitMessage = (msg: string) => {
    setStockLimitBanner(msg);
    setErrorMessage(msg);
  };

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = selectedCategory === 'Tất cả' || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      if (!matchCat || !matchSearch) return false;
      if (onlyAvailable) {
        if (p.isActive === false) return false;
        const maxInfo = getProductMaxQty(p.id, 'M', cart);
        return maxInfo.maxQty > 0;
      }
      return true;
    });
  }, [products, ingredients, recipes, selectedCategory, searchQuery, onlyAvailable, cart, lots, giuRecords]);

  // Open Login Modal (never pre-fills password outside explicit demo mode)
  const openLoginModalWithRole = (roleOption?: RoleQuickLoginOption) => {
    setLoginError('');
    if (IS_DEMO_MODE && roleOption) {
      setSelectedRoleForLogin(roleOption.role);
      setLoginUsername(roleOption.username);
      setLoginPassword('');
    } else {
      setSelectedRoleForLogin(null);
      setLoginUsername('');
      setLoginPassword('');
    }
    setIsLoginModalOpen(true);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUsername.trim() || !loginPassword) {
      setLoginError('Vui lòng nhập tên đăng nhập và mật khẩu.');
      return;
    }
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await login(loginUsername.trim(), loginPassword);
      setIsLoggingIn(false);
      if (!res.success) {
        setLoginError(res.error || 'Đăng nhập không thành công.');
      } else {
        setIsLoginModalOpen(false);
        if (res.requiresPasswordChange) {
          navigate('/change-password');
        } else {
          navigate('/app');
        }
      }
    } catch (_) {
      setIsLoggingIn(false);
      setLoginError('Đã xảy ra lỗi khi xác thực.');
    }
  };

  const openCustomizer = (product: any) => {
    if (product.isActive === false) return;
    const maxInfo = getProductMaxQty(product.id, 'M', cart);
    if (maxInfo.maxQty <= 0) return;

    if (maxInfo.remainingAddable <= 0) {
      showLimitMessage(
        `Chỉ còn tối đa ${maxInfo.maxQty} ${product.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`
      );
      return;
    }

    setCustomizingProduct(product);
    setSelectedSize('M');
    setSugar(100);
    setIce(100);
    setToppings([]);
    setNote('');
    setModalQty(1);
    setModalLimitWarning(null);
  };

  const handleQuickAddM = (e: React.MouseEvent, product: any) => {
    e.stopPropagation();
    if (product.isActive === false) return;
    const maxInfo = getProductMaxQty(product.id, 'M', cart);
    if (maxInfo.maxQty <= 0) return;
    if (maxInfo.remainingAddable <= 0) {
      showLimitMessage(
        `Chỉ còn tối đa ${maxInfo.maxQty} ${product.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`
      );
      return;
    }

    const unitPrice = product.priceBySize.M;
    const existingIdx = cart.findIndex(
      (l) =>
        l.productId === product.id &&
        l.size === 'M' &&
        l.sugar === 100 &&
        l.ice === 100 &&
        (!l.toppings || l.toppings.length === 0) &&
        (l.note || '') === ''
    );

    if (existingIdx >= 0) {
      setCart((prev) =>
        prev.map((l, idx) => (idx === existingIdx ? { ...l, quantity: l.quantity + 1 } : l))
      );
    } else {
      const newLine: OrderLine = {
        id: `cart-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        productId: product.id,
        productName: product.name,
        size: 'M',
        sugar: 100,
        ice: 100,
        toppings: [],
        unitPrice,
        quantity: 1,
        note: '',
      };
      setCart([...cart, newLine]);
    }
  };

  // Current max addable in customizer modal for selectedSize (kèm giới hạn nguyên liệu còn hạn của Topping)
  const modalMaxInfo = useMemo(() => {
    if (!customizingProduct) {
      return { maxQty: 0, remainingAddable: 0, limitingIngredientId: '', limitingIngredientName: '' };
    }
    const base = getProductMaxQty(customizingProduct.id, selectedSize, cart);
    if (!customizingProduct.hasOptions || toppings.length === 0) return base;
    let maxCap = base.remainingAddable;
    let limitName = base.limitingIngredientName;
    for (const tpName of toppings) {
      const tpStock = getToppingMaxQty(tpName, cart);
      if (tpStock.maxQty < maxCap) {
        maxCap = tpStock.maxQty;
        limitName = tpStock.ingredientName || tpName;
      }
    }
    return {
      ...base,
      remainingAddable: Math.max(0, maxCap),
      limitingIngredientName: limitName,
    };
  }, [customizingProduct, selectedSize, toppings, cart, lots, giuRecords, recipes, ingredients]);

  const handleModalQtyChange = (nextVal: number) => {
    if (!customizingProduct) return;
    const maxAddable = modalMaxInfo.remainingAddable;
    if (maxAddable <= 0) {
      setModalQty(0);
      setModalLimitWarning(
        `Chỉ còn tối đa ${modalMaxInfo.maxQty} ${customizingProduct.name}. Nguyên liệu giới hạn: ${modalMaxInfo.limitingIngredientName}.`
      );
      return;
    }
    if (nextVal > maxAddable) {
      setModalQty(maxAddable);
      const warn = `Chỉ còn tối đa ${modalMaxInfo.maxQty} ${customizingProduct.name}. Nguyên liệu giới hạn: ${modalMaxInfo.limitingIngredientName}.`;
      setModalLimitWarning(warn);
      showLimitMessage(warn);
      return;
    }
    setModalLimitWarning(null);
    setModalQty(Math.max(1, nextVal));
  };

  const handleAddToCart = () => {
    if (!customizingProduct) return;
    const maxInfo = modalMaxInfo;
    if (maxInfo.remainingAddable <= 0) {
      const warn = `Chỉ còn tối đa ${maxInfo.maxQty} ${customizingProduct.name}. Nguyên liệu giới hạn: ${maxInfo.limitingIngredientName}.`;
      setModalLimitWarning(warn);
      showLimitMessage(warn);
      return;
    }

    const clampedQty = Math.min(modalQty, maxInfo.remainingAddable);
    const activeToppings = customizingProduct.hasOptions
      ? toppings.filter((t) => !getToppingMaxQty(t, cart).isOutOfStock)
      : [];
    const basePrice =
      customizingProduct.priceBySize[selectedSize] || customizingProduct.priceBySize.M;
    const toppingsPrice = calculateToppingsPrice(activeToppings);
    const unitPrice = basePrice + toppingsPrice;
    const toppingsKey = [...activeToppings].sort().join('|');

    const existingIdx = cart.findIndex(
      (l) =>
        l.productId === customizingProduct.id &&
        l.size === selectedSize &&
        l.sugar === sugar &&
        l.ice === ice &&
        [...(l.toppings || [])].sort().join('|') === toppingsKey &&
        (l.note || '') === note.trim()
    );

    if (existingIdx >= 0) {
      setCart((prev) =>
        prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: l.quantity + clampedQty } : l
        )
      );
    } else {
      const newLine: OrderLine = {
        id: `cart-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        productId: customizingProduct.id,
        productName: customizingProduct.name,
        size: selectedSize,
        sugar,
        ice,
        toppings: activeToppings,
        unitPrice,
        quantity: clampedQty,
        note: note.trim(),
      };
      setCart([...cart, newLine]);
    }
    setCustomizingProduct(null);
    setModalLimitWarning(null);
  };

  const handleSetCartLineQty = (line: OrderLine, requestedQty: number) => {
    if (requestedQty <= 0) {
      setCart((prev) => prev.filter((l) => l.id !== line.id));
      return;
    }

    const lineMaxInfo = getProductMaxQty(line.productId, line.size, cart, line.id);
    if (requestedQty > lineMaxInfo.maxQty) {
      const clamped = lineMaxInfo.maxQty;
      const msg = `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`;
      showLimitMessage(msg);
      if (clamped <= 0) {
        setCart((prev) => prev.filter((l) => l.id !== line.id));
      } else {
        setCart((prev) =>
          prev.map((l) => (l.id === line.id ? { ...l, quantity: clamped } : l))
        );
      }
      return;
    }

    setStockLimitBanner(null);
    setErrorMessage('');
    setCart((prev) =>
      prev.map((l) => (l.id === line.id ? { ...l, quantity: requestedQty } : l))
    );
  };

  const handleSetCartLineSize = (line: OrderLine, newSize: CupSize) => {
    const prod = products.find((p) => p.id === line.productId);
    if (!prod) return;
    const sizeMaxInfo = getProductMaxQty(line.productId, newSize, cart, line.id);
    if (sizeMaxInfo.maxQty <= 0) {
      showLimitMessage(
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

  const handleUpdateCartLineOption = (
    lineId: string,
    updates: Partial<Pick<OrderLine, 'sugar' | 'ice' | 'note'>>
  ) => {
    setCart((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...updates } : l)));
  };

  // Subtotal & Calculations
  const subtotal = cart.reduce((acc, l) => acc + l.unitPrice * l.quantity, 0);
  const totalCartItems = cart.reduce((acc, l) => acc + l.quantity, 0);

  const handleLookupMember = () => {
    const clean = memberPhone.trim();
    if (!clean) {
      setLookupNotFound(false);
      return;
    }
    const found = findMemberByPhone(members, clean);
    if (found) {
      setLookupNotFound(false);
      setErrorMessage('');
    } else {
      setLookupNotFound(true);
      setPointsToUse(0);
      setErrorMessage(
        'Không tìm thấy số điện thoại hội viên. Vui lòng nhờ nhân viên đăng ký tại quầy.'
      );
    }
  };

  const validBranchPromotions = useMemo(
    () =>
      promotions.filter(
        (p) => isPromotionValidForBranch(p, currentBranchId, currentShift.openedDate || undefined).valid
      ),
    [promotions, currentBranchId, currentShift.openedDate]
  );

  const handleApplyPromo = () => {
    const promo = promotions.find(
      (p) => p.code.toUpperCase() === promoCodeInput.trim().toUpperCase()
    );
    if (!promo) {
      setErrorMessage('Mã khuyến mãi không tồn tại.');
      return;
    }
    const validCheck = isPromotionValidForBranch(
      promo,
      currentBranchId,
      currentShift.openedDate || undefined
    );
    if (!validCheck.valid) {
      setErrorMessage(validCheck.reason || 'Mã khuyến mãi không áp dụng cho chi nhánh này hoặc đã hết hạn.');
      return;
    }
    if (subtotal < promo.minOrderValue) {
      setErrorMessage(
        `Đơn hàng phải từ ${promo.minOrderValue.toLocaleString('vi-VN')} VND để dùng mã này.`
      );
      return;
    }
    setAppliedPromo(promo);
    setErrorMessage('');
  };

  let discount = 0;
  if (appliedPromo && subtotal >= appliedPromo.minOrderValue) {
    discount =
      appliedPromo.type === 'pct'
        ? Math.round((subtotal * appliedPromo.value) / 100)
        : Math.min(appliedPromo.value, subtotal);
  }

  const loyaltyPricing = useMemo(
    () =>
      calculateOrderLoyaltyPricing({
        subtotal,
        promoDiscount: discount,
        member: memberFound,
        requestedPointsToUse: pointsToUse,
      }),
    [subtotal, discount, memberFound, pointsToUse]
  );

  const tierDiscount = loyaltyPricing.tierDiscount;
  const pointsDiscount = loyaltyPricing.pointsDiscount;
  const finalTotal = loyaltyPricing.total;

  const executeSubmitOrder = (isPaidViaQrOnline: boolean, overrideMethod?: string) => {
    const check = validateCartBeforeSubmit(cart);
    if (!check.valid) {
      setShowQrPaymentModal(false);
      setStockConflictsModal(check.conflicts);
      return;
    }

    setErrorMessage('');
    const selectedTableObj =
      matchedTable || branchTables.find((t) => t.id === table) || branchTables[0];
    const resolvedTableNumber =
      orderType === 'Tại bàn' ? (selectedTableObj ? selectedTableObj.id : table) : null;

    const finalMethod = overrideMethod || paymentMethod;

    const res = createOrder({
      tableNumber: resolvedTableNumber,
      tableCode: orderType === 'Tại bàn' ? selectedTableObj?.code : undefined,
      branchId: currentBranchId,
      type: orderType,
      lines: cart,
      paymentMethod: finalMethod,
      isPaidOnline: isPaidViaQrOnline,
      promoCode: appliedPromo?.code,
      memberPhone: memberFound?.phone,
      pointsToUse: loyaltyPricing.pointsUsed,
      customerNote: customerOrderNote.trim() || undefined,
      createdBy: currentUser ? `${currentUser.name} (${currentUser.role})` : 'Khách (QR)',
    });

    if (!res.success) {
      setShowQrPaymentModal(false);
      if (res.conflicts && res.conflicts.length > 0) {
        setStockConflictsModal(res.conflicts);
        return;
      }
      setErrorMessage(res.error || 'Đặt món không thành công.');
      return;
    }

    const newOrderId = res.orderId || 'DH1000';
    try {
      const prevRaw = localStorage.getItem('nopita_recent_customer_orders');
      const prevList: string[] = prevRaw ? JSON.parse(prevRaw) : [];
      const nextList = [newOrderId, ...prevList.filter((id) => id !== newOrderId)].slice(0, 15);
      localStorage.setItem('nopita_recent_customer_orders', JSON.stringify(nextList));
    } catch (_) {}

    const earnedNote = memberFound
      ? isPaidViaQrOnline
        ? ` · Đã tích +${loyaltyPricing.pointsEarned} điểm cho ${memberFound.name}`
        : ` · Tích dự kiến +${loyaltyPricing.pointsEarned} điểm khi thanh toán tại quầy`
      : '';

    setShowQrPaymentModal(false);
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    setCreatedOrderId(newOrderId);
    setOrderSummaryText(
      `${
        orderType === 'Tại bàn'
          ? selectedTableObj
            ? `${selectedTableObj.name} (${selectedTableObj.area})`
            : `Bàn ${table}`
          : 'Mang đi'
      } · ${finalTotal.toLocaleString('vi-VN')} VND · ${finalMethod} ${
        isPaidViaQrOnline
          ? '(Đã quét mã QR thanh toán thành công)'
          : '(Thanh toán tại quầy)'
      }${earnedNote}`
    );
    setCart([]);
    setPointsToUse(0);
    setAppliedPromo(null);
    setPromoCodeInput('');
    setCustomerOrderNote('');
    setCustPayState(createInitialDirectPaymentState(0));
    setIsMobileCartOpen(false);
  };

  const handlePlaceOrder = () => {
    if (currentShift.isClosed) {
      setErrorMessage(
        'Cửa hàng chưa mở ca làm việc! Vui lòng chờ Thu ngân mở ca trước khi đặt món và thanh toán.'
      );
      return;
    }
    if (cart.length === 0) {
      setErrorMessage('Giỏ hàng đang trống! Vui lòng chọn món từ danh sách sản phẩm.');
      return;
    }

    const check = validateCartBeforeSubmit(cart);
    if (!check.valid) {
      setStockConflictsModal(check.conflicts);
      return;
    }

    setErrorMessage('');

    // Non-cash self-payment options for Customer (QR / E-Wallet / Card — never Cash)
    if (paymentMethod === 'Chuyển khoản / QR') {
      const refCode = `TT${Date.now().toString().slice(-5)}`;
      setCustQrProvider('VietQR');
      setQrTransactionRef(refCode);
      setShowQrPaymentModal(true);
      return;
    }
    if (paymentMethod === 'Ví điện tử (MoMo / ZaloPay)') {
      const refCode = `TT${Date.now().toString().slice(-5)}`;
      setCustQrProvider(custPayState.eWalletProvider);
      setQrTransactionRef(refCode);
      setShowQrPaymentModal(true);
      return;
    }
    if (paymentMethod === 'Thẻ ngân hàng') {
      if (!custPayState.cardPosApproved) {
        setErrorMessage(
          'Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi hoàn tất đặt món bằng Thẻ ngân hàng!'
        );
        return;
      }
      executeSubmitOrder(true, 'Thẻ ngân hàng');
      return;
    }

    executeSubmitOrder(false, 'Thanh toán tại quầy');
  };

  const handleAcceptConflictAdjustment = () => {
    if (!stockConflictsModal) return;
    const conflictMap = new Map<string, number>();
    stockConflictsModal.forEach((c) => conflictMap.set(c.lineId, c.availableMaxQty));

    setCart((prev) =>
      prev
        .map((line) => {
          if (conflictMap.has(line.id)) {
            const newMax = conflictMap.get(line.id)!;
            return { ...line, quantity: newMax };
          }
          return line;
        })
        .filter((line) => line.quantity > 0)
    );
    setStockConflictsModal(null);
    setErrorMessage(
      'Đã điều chỉnh giỏ hàng theo số lượng tồn khả dụng mới nhất. Quý khách vui lòng kiểm tra và bấm Xác nhận đặt món lại!'
    );
  };

  // Invalid Table Guard when scanning an unrecognized tableCode param
  if (paramTableCode && !matchedTable) {
    return (
      <div className="min-h-screen bg-[#f2ebe4] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] p-4 flex items-center justify-center font-sans">
        <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-3xl p-6 sm:p-8 shadow-2xl border border-red-200 dark:border-red-900/40 text-center">
          <div className="w-16 h-16 bg-red-100 dark:bg-red-950/60 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={36} />
          </div>
          <h2 className="text-xl font-mont font-black text-red-600 mb-2">
            Mã QR Bàn Không Hợp Lệ
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300 mb-4 leading-relaxed">
            Mã bàn{' '}
            <strong className="font-mono bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded text-red-600">
              {paramTableCode}
            </strong>{' '}
            không tồn tại trong hệ thống NOPITA Coffee hoặc đã bị thay thế.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => navigate('/')}
              className="flex-1 py-3 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs transition shadow-sm"
            >
              Về Trang chủ Sản phẩm
            </button>
            <button
              onClick={() => navigate('/theo-doi')}
              className="flex-1 py-3 bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-100 font-bold rounded-xl text-xs transition"
            >
              Tra cứu đơn hàng
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render Cart & Checkout Panel (reused in Desktop Right Column & Mobile Drawer)
  const renderCartAndCheckoutPanel = () => (
    <div className="bg-white dark:bg-[#382f2a] rounded-2xl border border-[#b9a496]/40 shadow-lg overflow-hidden flex flex-col min-w-0">
      {/* Cart Header */}
      <div className="bg-[#7d6254] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShoppingBag size={18} className="shrink-0" />
          <h2 className="font-mont font-bold text-sm truncate">
            Giỏ Hàng & Đặt Món ({totalCartItems} món)
          </h2>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => setCart([])}
            className="text-[11px] bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded font-semibold whitespace-nowrap shrink-0 transition"
          >
            Xóa giỏ
          </button>
        )}
      </div>

      <div className="p-4 space-y-4 max-h-[calc(100vh-190px)] overflow-y-auto">
        {/* Service Type & Table Selector */}
        <div className="space-y-2.5 bg-[#f6eee6]/70 dark:bg-[#2b2420]/60 p-3 rounded-xl border border-[#b9a496]/30 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setOrderType('Tại bàn')}
              className={`py-2 px-2 font-bold rounded-lg border text-center whitespace-nowrap transition-all ${
                orderType === 'Tại bàn'
                  ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                  : 'border-[#b9a496]/60 bg-white dark:bg-[#382f2a]'
              }`}
            >
              Phục vụ Tại bàn
            </button>
            <button
              type="button"
              onClick={() => setOrderType('Mang đi')}
              className={`py-2 px-2 font-bold rounded-lg border text-center whitespace-nowrap transition-all ${
                orderType === 'Mang đi'
                  ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                  : 'border-[#b9a496]/60 bg-white dark:bg-[#382f2a]'
              }`}
            >
              Đóng gói Mang đi
            </button>
          </div>

          {orderType === 'Tại bàn' && (
            <div>
              <label className="block font-bold text-[11px] text-stone-600 dark:text-stone-300 mb-1">
                Chọn Bàn / Mã QR tại {matchedBranch?.name}:
              </label>
              <select
                value={matchedTable ? matchedTable.id : table}
                onChange={(e) => {
                  const chosenId = Number(e.target.value);
                  setTable(chosenId);
                  const chosenObj = branchTables.find((t) => t.id === chosenId);
                  if (paramTableCode && chosenObj) {
                    navigate(`/qr/${chosenObj.branchId}/${chosenObj.code}`);
                  }
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-[#b9a496] bg-white dark:bg-[#382f2a] font-bold text-xs outline-none"
              >
                {branchTables.map((t) => (
                  <option key={t.code} value={t.id}>
                    {t.name} ({t.area}) — Mã QR: {t.code} [{t.status}]
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Cart Items List */}
        {cart.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[#b9a496]/50 text-xs text-stone-500 dark:text-stone-400 space-y-1.5">
            <Coffee size={28} className="mx-auto text-[#7d6254]/60" />
            <p className="font-bold text-stone-700 dark:text-stone-200">
              Chưa có mặt hàng nào trong giỏ
            </p>
            <p className="text-[11px]">
              Hãy bấm vào các mặt hàng bên trái để chọn Size S/M/L, mức đường, đá và thêm vào giỏ.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {cart.map((line) => {
              const prod = products.find((p) => p.id === line.productId);
              const lineMaxInfo = getProductMaxQty(line.productId, line.size, cart, line.id);
              const isAtMax = line.quantity >= lineMaxInfo.maxQty;

              return (
                <div
                  key={line.id}
                  className="bg-[#f6eee6]/50 dark:bg-[#2b2420]/70 p-3 rounded-xl border border-[#b9a496]/40 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-[#4a382d] dark:text-[#efe4da]">
                          {line.productName}
                        </span>
                        <span className="text-[10px] text-stone-500 dark:text-stone-400">
                          · Tối đa {lineMaxInfo.maxQty}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Size {line.size} · {line.sugar}% đường · {line.ice}% đá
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
                      <p className="text-xs font-bold text-[#7d6254] dark:text-[#c4a482] mt-0.5">
                        {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} VND
                      </p>
                    </div>

                    {/* Quantity controls */}
                    <div className="flex items-center gap-1 bg-white dark:bg-[#382f2a] px-1.5 py-1 rounded-lg border border-[#b9a496]/40">
                      <button
                        type="button"
                        onClick={() => handleSetCartLineQty(line, line.quantity - 1)}
                        className="w-6 h-6 rounded bg-[#f6eee6] dark:bg-[#44382f] font-bold text-xs"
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
                        className="w-9 text-center font-bold text-xs bg-transparent outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (isAtMax) {
                            showLimitMessage(
                              `Chỉ còn tối đa ${lineMaxInfo.maxQty} ${line.productName}. Nguyên liệu giới hạn: ${lineMaxInfo.limitingIngredientName}.`
                            );
                            return;
                          }
                          handleSetCartLineQty(line, line.quantity + 1);
                        }}
                        className={`w-6 h-6 rounded font-bold text-xs ${
                          isAtMax
                            ? 'bg-stone-200 dark:bg-stone-700 text-stone-400 cursor-not-allowed'
                            : 'bg-[#7d6254] text-white'
                        }`}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Inline Size, Sugar, Ice controls */}
                  {prod?.hasOptions && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-[#b9a496]/25 text-[10px]">
                      <div>
                        <span className="font-bold text-stone-500 block mb-0.5">Size:</span>
                        <div className="flex gap-1">
                          {(['S', 'M', 'L'] as CupSize[]).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => handleSetCartLineSize(line, sz)}
                              className={`flex-1 py-0.5 rounded font-bold border transition ${
                                line.size === sz
                                  ? 'bg-[#7d6254] text-white border-[#7d6254]'
                                  : 'bg-white dark:bg-[#382f2a] border-[#b9a496]/50'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="font-bold text-stone-500 block mb-0.5">Đường:</span>
                        <select
                          value={line.sugar}
                          onChange={(e) =>
                            handleUpdateCartLineOption(line.id, {
                              sugar: Number(e.target.value),
                            })
                          }
                          className="w-full py-0.5 px-1 rounded border border-[#b9a496]/50 bg-white dark:bg-[#382f2a] font-bold"
                        >
                          {[100, 70, 50, 30, 0].map((v) => (
                            <option key={v} value={v}>
                              {v}%
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <span className="font-bold text-stone-500 block mb-0.5">Đá:</span>
                        <select
                          value={line.ice}
                          onChange={(e) =>
                            handleUpdateCartLineOption(line.id, {
                              ice: Number(e.target.value),
                            })
                          }
                          className="w-full py-0.5 px-1 rounded border border-[#b9a496]/50 bg-white dark:bg-[#382f2a] font-bold"
                        >
                          {[100, 70, 50, 30, 0].map((v) => (
                            <option key={v} value={v}>
                              {v}%
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Per-item note */}
                  <input
                    type="text"
                    placeholder="Ý kiến riêng cho món này (VD: ít sữa, đá riêng...)"
                    value={line.note || ''}
                    onChange={(e) =>
                      handleUpdateCartLineOption(line.id, { note: e.target.value })
                    }
                    className="w-full px-2.5 py-1 rounded-lg border border-[#b9a496]/40 bg-white dark:bg-[#382f2a] text-[11px]"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Promotions, Member Points, Note & Payment */}
        <div className="space-y-3 pt-2 border-t border-[#b9a496]/30 text-xs">
          {/* Quick Promotion Selector */}
          <div>
            <label className="block font-bold mb-1 text-[11px]">
              Chọn giảm giá / Mã khuyến mãi:
            </label>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {validBranchPromotions.map((p) => {
                  const isSelected = appliedPromo?.code === p.code;
                  const isEligible = subtotal >= p.minOrderValue;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setAppliedPromo(null);
                          setPromoCodeInput('');
                          setErrorMessage('');
                          return;
                        }
                        setPromoCodeInput(p.code);
                        if (subtotal < p.minOrderValue) {
                          setErrorMessage(
                            `Đơn hàng cần từ ${p.minOrderValue.toLocaleString('vi-VN')}đ để áp dụng mã ${p.code}.`
                          );
                          return;
                        }
                        setAppliedPromo(p);
                        setErrorMessage('');
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 transition ${
                        isSelected
                          ? 'bg-[#4f7d5c] text-white border-[#4f7d5c]'
                          : isEligible
                          ? 'bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254] dark:text-[#efe4da] border-[#b9a496]'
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
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Nhập mã voucher..."
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 border rounded-lg bg-transparent border-[#b9a496] uppercase text-xs"
              />
              <button
                type="button"
                onClick={handleApplyPromo}
                className="px-3 py-1.5 bg-[#7d6254] text-white font-bold rounded-lg hover:bg-[#684f42] whitespace-nowrap shrink-0"
              >
                Áp mã
              </button>
            </div>
          </div>

          {/* Member Points Lookup */}
          <MemberLoyaltySelector
            members={members}
            phone={memberPhone}
            onPhoneChange={(val) => {
              setMemberPhone(val);
              setLookupNotFound(false);
            }}
            pointsToUse={pointsToUse}
            onPointsToUseChange={setPointsToUse}
            subtotal={subtotal}
            promoDiscount={discount}
            title="Tích & Đổi điểm Hội viên (SĐT):"
          />

          {/* Customer Order Note */}
          <div>
            <label className="block font-bold mb-1 text-[11px]">
              Ý kiến / Ghi chú của khách hàng:
            </label>
            <textarea
              rows={2}
              placeholder="VD: Mang ra cùng lúc, thêm giấy ăn, ít ngọt toàn đơn..."
              value={customerOrderNote}
              onChange={(e) => setCustomerOrderNote(e.target.value)}
              className="w-full px-2.5 py-1.5 border rounded-lg bg-transparent border-[#b9a496] text-xs"
            />
          </div>

          {/* Payment Method — Customers can pay directly via QR / Card / E-Wallet; Cash only at Cashier counter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block font-bold text-[11px]">Phương thức thanh toán:</label>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500">
                <Lock size={10} className="shrink-0" />
                Tiền mặt chỉ thu tại Thu ngân
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'Chuyển khoản / QR', label: 'Chuyển khoản / QR', icon: QrCode },
                  { id: 'Thẻ ngân hàng', label: 'Thẻ ngân hàng', icon: CreditCard },
                  { id: 'Ví điện tử (MoMo / ZaloPay)', label: 'Ví điện tử', icon: Wallet },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const isSelected = paymentMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(opt.id);
                      setErrorMessage('');
                    }}
                    className={`px-2 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                      isSelected
                        ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                        : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-[#b9a496]/60 hover:border-[#7d6254]'
                    }`}
                  >
                    <Icon size={13} className="shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setPaymentMethod('Thanh toán tại quầy');
                setErrorMessage('');
              }}
              className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg border text-[11px] font-semibold transition ${
                paymentMethod === 'Thanh toán tại quầy'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-[#b9a496]/50 bg-transparent text-stone-600 dark:text-stone-300 hover:border-[#7d6254]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Store size={14} className="text-[#7d6254] shrink-0" />
                <span>Trả tiền mặt tại quầy Thu ngân (Thanh toán sau)</span>
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-stone-700 text-stone-700 dark:text-stone-200 whitespace-nowrap">
                Liên hệ Thu ngân
              </span>
            </button>

            {paymentMethod === 'Thanh toán tại quầy' ? (
              <div className="p-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-1.5">
                <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Chỉ <strong>Thu ngân</strong> mới có quyền thu tiền mặt. Đơn hàng sẽ được gửi ngay sang quầy pha chế — quý khách vui lòng liên hệ Thu ngân tại quầy để thanh toán tiền mặt.
                </span>
              </div>
            ) : (
              cart.length > 0 && (
                <DirectPaymentPanel
                  paymentMethod={paymentMethod}
                  totalAmount={finalTotal}
                  state={custPayState}
                  onChange={setCustPayState}
                  disabled={currentShift.isClosed}
                  onOpenQr={(provider) => {
                    if (cart.length === 0) return;
                    const check = validateCartBeforeSubmit(cart);
                    if (!check.valid) {
                      setStockConflictsModal(check.conflicts);
                      return;
                    }
                    setCustQrProvider(provider);
                    setQrTransactionRef(`TT${Date.now().toString().slice(-5)}`);
                    setShowQrPaymentModal(true);
                  }}
                />
              )
            )}
          </div>

          {/* Summary & Submit */}
          <div className="border-t border-[#b9a496]/30 pt-2.5 space-y-1">
            <div className="flex justify-between gap-2 text-stone-600 dark:text-stone-300">
              <span>Tạm tính:</span>
              <span className="font-mono tabular-nums whitespace-nowrap">{subtotal.toLocaleString('vi-VN')} VND</span>
            </div>
            {tierDiscount > 0 && memberFound && (
              <div className="flex justify-between gap-2 text-[#4f7d5c] font-bold">
                <span>Ưu đãi Hạng {memberFound.tier} (-{loyaltyPricing.tierDiscountPct}%):</span>
                <span className="font-mono tabular-nums whitespace-nowrap">-{tierDiscount.toLocaleString('vi-VN')} VND</span>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between gap-2 text-[#4f7d5c] font-bold">
                <span>Khuyến mãi ({appliedPromo?.code}):</span>
                <span className="font-mono tabular-nums whitespace-nowrap">-{discount.toLocaleString('vi-VN')} VND</span>
              </div>
            )}
            {pointsDiscount > 0 && (
              <div className="flex justify-between gap-2 text-[#4f7d5c] font-bold">
                <span>Đổi {loyaltyPricing.pointsUsed} điểm:</span>
                <span className="font-mono tabular-nums whitespace-nowrap">-{pointsDiscount.toLocaleString('vi-VN')} VND</span>
              </div>
            )}
            <div className="flex justify-between gap-2 text-sm font-mont font-black text-[#7d6254] dark:text-amber-300 pt-1 border-t border-[#b9a496]/20">
              <span>Tổng thanh toán:</span>
              <span className="font-mono tabular-nums whitespace-nowrap">{finalTotal.toLocaleString('vi-VN')} VND</span>
            </div>
            {memberFound && subtotal > 0 && (
              <div className="flex justify-between gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <span className="flex items-center gap-1">
                  <Sparkles size={11} className="shrink-0" />
                  Tích lũy dự kiến sau thanh toán:
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap">+{loyaltyPricing.pointsEarned} điểm</span>
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="p-2.5 bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handlePlaceOrder}
            disabled={cart.length === 0 || currentShift.isClosed}
            className="w-full py-3 bg-[#4f7d5c] hover:bg-[#3f6749] disabled:bg-stone-400 dark:disabled:bg-stone-700 disabled:cursor-not-allowed text-white font-mont font-bold text-xs rounded-xl transition-all shadow-md active:scale-[0.99]"
          >
            {currentShift.isClosed
              ? 'THU NGÂN CHƯA MỞ CA — TẠM KHÓA ĐẶT MÓN'
              : `XÁC NHẬN ĐẶT MÓN (${totalCartItems} MÓN)`}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f2ebe4] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] flex flex-col font-sans">
      {/* =====================================================================
          TOP NAVIGATION BAR: BRAND, BASIC FUNCTIONS & ROLE-BASED LOGIN BUTTONS
         ===================================================================== */}
      <header className="sticky top-0 z-30 bg-[#7d6254] text-white shadow-md border-b border-[#685145]">
        {/* Row 1: Brand, Branch/Table Selector, Basic Customer Functions & Login Button */}
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3 flex-nowrap overflow-x-auto no-scrollbar">
          {/* Brand Logo */}
          <div
            onClick={() => navigate('/')}
            className="flex items-center gap-3 cursor-pointer shrink-0"
          >
            <NopitaLogo size={62} className="shadow-lg shrink-0" />
            <div className="min-w-0">
              <div className="font-mont font-black text-xl sm:text-2xl tracking-wide leading-none whitespace-nowrap">
                NOPITA COFFEE
              </div>
              <div className="text-xs sm:text-[13px] text-amber-200 font-semibold flex items-center gap-1 mt-1 whitespace-nowrap">
                <MapPin size={12} className="shrink-0" />
                <span>{matchedBranch ? matchedBranch.name : 'Hệ thống Chuỗi Cà Phê & Trà Sữa'}</span>
              </div>
            </div>
          </div>

          {/* Basic Top Functions: Branch Switcher, Promos, Order Tracking, Cart, Theme & Login */}
          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            {/* Branch Selector */}
            <div className="inline-flex items-center gap-1.5 bg-white/15 px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0">
              <Store size={14} className="text-amber-300 shrink-0" />
              <select
                value={currentBranchId}
                onChange={(e) => {
                  const nextBranch = e.target.value;
                  setActiveBranchId(nextBranch);
                  const firstTable = tables.find((t) => t.branchId === nextBranch);
                  if (firstTable) setTable(firstTable.id);
                }}
                className="bg-transparent text-white font-bold outline-none cursor-pointer text-xs"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id} className="text-stone-900">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Function 1: Promotions & Membership Modal Trigger */}
            <button
              type="button"
              onClick={() => setShowPromoLookupModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs whitespace-nowrap shrink-0 transition"
            >
              <Tag size={14} className="text-amber-300 shrink-0" />
              <span>Khuyến mãi & Hội viên</span>
            </button>

            {/* Function 2: Order Tracking */}
            <button
              type="button"
              onClick={() => navigate('/theo-doi')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs whitespace-nowrap shrink-0 transition"
            >
              <Search size={14} className="text-amber-300 shrink-0" />
              <span>Tra cứu đơn hàng</span>
            </button>

            {/* Function 3: Cart Button (especially helpful on mobile/tablet) */}
            <button
              type="button"
              onClick={() => setIsMobileCartOpen(true)}
              className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 text-stone-950 font-bold text-xs whitespace-nowrap shrink-0 shadow-xs"
            >
              <ShoppingBag size={14} className="shrink-0" />
              <span>Giỏ ({totalCartItems})</span>
            </button>

            {/* LOGIN / ACTIVE ROLE PORTAL CONTROLS */}
            {currentUser ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-mont font-black text-xs whitespace-nowrap shrink-0 shadow-sm transition"
                >
                  <ArrowRight size={15} className="shrink-0" />
                  <span>Vào phân hệ: {currentUser.role}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openLoginModalWithRole()}
                  className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs whitespace-nowrap shrink-0 transition"
                  title="Đổi tài khoản / Chức năng khác"
                >
                  Đổi vai trò
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-red-500/80 text-white shrink-0 transition"
                  title="Đăng xuất"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openLoginModalWithRole()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-mont font-black text-xs whitespace-nowrap shrink-0 shadow-sm transition active:scale-95"
              >
                <LogIn size={15} className="shrink-0" />
                <span>Đăng nhập hệ thống</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* SHIFT-CLOSED BANNER ON STOREFRONT */}
      {currentShift.isClosed && (
        <div className="bg-red-600 text-white border-b border-red-700 shadow-xs">
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs font-bold">
            <div className="flex items-center gap-2">
              <Lock size={15} className="shrink-0" />
              <span>
                Cửa hàng hiện chưa mở ca làm việc — Quý khách có thể xem thực đơn, nhưng thao tác đặt món &amp; thanh toán tạm khóa cho đến khi Thu ngân mở ca.
              </span>
            </div>
            {!currentUser && (
              <button
                type="button"
                onClick={() => openLoginModalWithRole()}
                className="px-3 py-1 rounded-lg bg-white text-red-700 font-bold hover:bg-white/90 text-[11px] shrink-0"
              >
                Thu ngân đăng nhập mở ca
              </button>
            )}
          </div>
        </div>
      )}

      {/* Order Placed Confirmation Banner (if an order was just submitted) */}
      {createdOrderId && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-4">
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Check size={26} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mont font-black text-base text-emerald-800 dark:text-emerald-300">
                    Đặt món thành công! Mã đơn: {createdOrderId}
                  </span>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                  {orderSummaryText} — Đơn đã được chuyển thẳng sang màn hình Pha chế (KDS) và giữ nguyên liệu tự động.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (onTrackOrder) {
                    onTrackOrder(createdOrderId);
                  } else {
                    navigate(`/theo-doi/${createdOrderId}`);
                  }
                }}
                className="px-4 py-2 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs whitespace-nowrap shrink-0 transition shadow-xs"
              >
                Theo dõi tiến trình đơn
              </button>
              <button
                type="button"
                onClick={() => setCreatedOrderId(null)}
                className="px-3 py-2 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-xs font-bold whitespace-nowrap shrink-0"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Limit Alert Banner */}
      {stockLimitBanner && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-3">
          <div className="p-3 rounded-xl bg-amber-100 border border-amber-400 text-amber-900 text-xs font-bold flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-700 shrink-0" />
              <span>{stockLimitBanner}</span>
            </div>
            <button
              onClick={() => setStockLimitBanner(null)}
              className="text-amber-800 font-bold px-2"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          MAIN STOREFRONT CONTENT: PRODUCT CATALOG + STICKY CART SIDEBAR
         ===================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 8 COLUMNS: PRODUCT SHOWCASE & FILTERS */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Category Filter Tabs & Search Bar */}
          <div className="bg-white dark:bg-[#382f2a] p-3.5 rounded-2xl border border-[#b9a496]/40 shadow-xs space-y-3">
            <div className="flex flex-col gap-2.5">
              {/* Category Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {[
                  { id: 'Tất cả', label: 'Tất cả mặt hàng', count: products.length },
                  {
                    id: 'Cà phê',
                    label: 'Cà phê',
                    count: products.filter((p) => p.category === 'Cà phê').length,
                  },
                  {
                    id: 'Trà',
                    label: 'Trà & Trà sữa',
                    count: products.filter((p) => p.category === 'Trà').length,
                  },
                  {
                    id: 'Đá xay',
                    label: 'Đá xay & Socola',
                    count: products.filter((p) => p.category === 'Đá xay').length,
                  },
                  {
                    id: 'Nước ép',
                    label: 'Nước ép & Soda',
                    count: products.filter((p) => p.category === 'Nước ép').length,
                  },
                  {
                    id: 'Bánh',
                    label: 'Bánh ngọt',
                    count: products.filter((p) => p.category === 'Bánh').length,
                  },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center transition-all ${
                      selectedCategory === cat.id
                        ? 'bg-[#7d6254] text-white shadow-xs'
                        : 'bg-[#f6eee6] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] hover:bg-[#ebdcd1]'
                    }`}
                  >
                    {cat.label} ({cat.count})
                  </button>
                ))}
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:max-w-xs">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm món đồ uống, bánh..."
                  className="w-full pl-8 pr-7 py-2 rounded-xl border border-[#b9a496]/60 bg-[#f6eee6]/50 dark:bg-[#2b2420] text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                />
                <Search size={14} className="absolute left-2.5 top-2.5 text-stone-400" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-stone-400 hover:text-stone-600 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Active Promo Strip & Stock Filter */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#b9a496]/25 text-xs flex-wrap">
              <div className="flex items-center gap-2 text-stone-600 dark:text-stone-300 min-w-0">
                <Sparkles size={14} className="text-amber-600 shrink-0" />
                <span className="break-words">
                  Ưu đãi hôm nay:{' '}
                  {validBranchPromotions.length > 0
                    ? validBranchPromotions
                        .map((p) => `${p.code} (Giảm ${p.type === 'pct' ? `${p.value}%` : `${p.value.toLocaleString('vi-VN')}đ`})`)
                        .join(' · ')
                    : 'Hiện chưa có mã ưu đãi cho chi nhánh này'}
                </span>
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-stone-600 dark:text-stone-300 whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="accent-[#7d6254] rounded"
                />
                <span>Chỉ hiện món còn hàng</span>
              </label>
            </div>
          </div>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white dark:bg-[#382f2a] rounded-2xl p-10 text-center border border-[#b9a496]/30">
              <p className="font-bold text-sm">Không tìm thấy mặt hàng phù hợp</p>
              <p className="text-xs text-stone-500 mt-1">
                Vui lòng thử từ khóa khác hoặc chọn lại danh mục Tất cả mặt hàng.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map((p) => {
                const maxInfo = getProductMaxQty(p.id, 'M', cart);
                const isPaused = p.isActive === false;
                const isSoldOut = isPaused || maxInfo.maxQty <= 0;

                return (
                  <div
                    key={p.id}
                    onClick={() => !isSoldOut && openCustomizer(p)}
                    className={`bg-white dark:bg-[#382f2a] rounded-2xl border border-[#b9a496]/40 overflow-hidden flex flex-col h-full min-w-0 transition-all ${
                      isSoldOut
                        ? 'opacity-55 grayscale cursor-not-allowed'
                        : 'hover:shadow-lg hover:border-[#7d6254] cursor-pointer'
                    }`}
                  >
                    {/* Product Image */}
                    <div className="relative h-40 w-full bg-[#f6eee6] dark:bg-[#2b2420] overflow-hidden shrink-0">
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1 text-[11px] font-bold">
                        <span className="bg-black/65 text-white px-2.5 py-0.5 rounded-md backdrop-blur-xs whitespace-nowrap shrink-0">
                          {p.category}
                        </span>
                        {isPaused ? (
                          <span className="bg-stone-700 text-white px-2.5 py-0.5 rounded-md shadow whitespace-nowrap shrink-0">
                            Tạm ngừng bán
                          </span>
                        ) : isSoldOut ? (
                          <span className="bg-red-600 text-white px-2.5 py-0.5 rounded-md shadow whitespace-nowrap shrink-0">
                            Hết nguyên liệu
                          </span>
                        ) : maxInfo.maxQty <= 5 ? (
                          <span className="bg-amber-500 text-stone-950 px-2.5 py-0.5 rounded-md shadow whitespace-nowrap shrink-0">
                            Chỉ còn tối đa {maxInfo.maxQty}
                          </span>
                        ) : (
                          <span className="bg-black/65 text-emerald-300 px-2.5 py-0.5 rounded-md backdrop-blur-xs whitespace-nowrap shrink-0">
                            Khả dụng: {maxInfo.maxQty}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Product Info & Bottom Actions */}
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-mont font-bold text-sm text-[#4a382d] dark:text-[#efe4da] leading-snug line-clamp-2">
                          {p.name}
                        </h3>
                        <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2 leading-snug">
                          {p.description}
                        </p>
                      </div>

                      <div className="space-y-2 pt-0.5">
                        {/* Price breakdown by Size */}
                        <div className="flex items-center gap-1.5 text-xs flex-wrap font-mono tabular-nums">
                          {p.hasOptions ? (
                            <>
                              {p.priceBySize.S && (
                                <span className="text-stone-500 dark:text-stone-400 whitespace-nowrap">
                                  S: <strong>{p.priceBySize.S.toLocaleString('vi-VN')}đ</strong>
                                </span>
                              )}
                              <span className="text-[#7d6254] dark:text-amber-300 font-bold whitespace-nowrap">
                                · M: {p.priceBySize.M.toLocaleString('vi-VN')}đ
                              </span>
                              {p.priceBySize.L && (
                                <span className="text-stone-500 dark:text-stone-400 whitespace-nowrap">
                                  · L: <strong>{p.priceBySize.L.toLocaleString('vi-VN')}đ</strong>
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[#7d6254] dark:text-amber-300 font-bold text-sm whitespace-nowrap">
                              {p.priceBySize.M.toLocaleString('vi-VN')} VND
                            </span>
                          )}
                        </div>

                        {/* Action Buttons on Card */}
                        <div className="flex items-center gap-2">
                          {isSoldOut ? (
                            <div className="w-full py-2 text-center rounded-xl bg-stone-100 dark:bg-stone-800 text-red-600 dark:text-red-400 text-xs font-bold border border-red-200 dark:border-red-900/40 whitespace-nowrap">
                              {isPaused ? 'Tạm ngừng kinh doanh' : 'Tạm hết nguyên liệu'}
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openCustomizer(p);
                                }}
                                className="flex-1 py-2 px-2.5 rounded-xl bg-[#f6eee6] dark:bg-[#44382f] hover:bg-[#ebdcd1] text-[#4a382d] dark:text-[#efe4da] font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition"
                              >
                                <SlidersHorizontal size={13} className="shrink-0" />
                                <span>Tùy chỉnh</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleQuickAddM(e, p)}
                                disabled={maxInfo.remainingAddable <= 0}
                                className="py-2 px-3 rounded-xl bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-300 text-white font-bold text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition shadow-xs"
                                title="Thêm nhanh 1 phần Size M tiêu chuẩn vào giỏ"
                              >
                                <Plus size={14} className="shrink-0" />
                                <span>Thêm</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT 4 COLUMNS (Desktop Sticky Sidebar): CART & ORDERING */}
        <div className="hidden lg:block lg:col-span-4 sticky top-28 min-w-0">
          {renderCartAndCheckoutPanel()}
        </div>
      </main>

      {/* Mobile Bottom Floating Cart Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-[#382f2a] border-t border-[#b9a496]/40 p-3 shadow-2xl z-20 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] text-stone-500 font-semibold whitespace-nowrap">
            Giỏ hàng ({totalCartItems} món)
          </p>
          <p className="font-mont font-mono tabular-nums font-extrabold text-base text-[#7d6254] dark:text-amber-300 whitespace-nowrap">
            {finalTotal.toLocaleString('vi-VN')} VND
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileCartOpen(true)}
          className="px-5 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-mont font-bold text-xs rounded-xl shadow-md inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <ShoppingBag size={16} className="shrink-0" />
          <span>Xem giỏ & Đặt món</span>
        </button>
      </div>

      {/* Mobile Cart Drawer Modal */}
      {isMobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
          <div className="w-full max-w-lg bg-[#f2ebe4] dark:bg-[#2b2420] rounded-t-3xl p-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="font-mont font-bold text-sm">Chi tiết Giỏ hàng & Thanh toán</span>
              <button
                type="button"
                onClick={() => setIsMobileCartOpen(false)}
                className="p-1.5 rounded-full bg-white dark:bg-stone-800"
              >
                <X size={16} />
              </button>
            </div>
            {renderCartAndCheckoutPanel()}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: LOGIN MODAL (CHỈ CÓ TÊN ĐĂNG NHẬP VÀ MẬT KHẨU)
         ===================================================================== */}
      {isLoginModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-3xl shadow-2xl border border-[#b9a496]/40 overflow-hidden">
            {/* Header */}
            <div className="bg-[#7d6254] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <NopitaLogo size={58} className="shadow-lg" />
                <div>
                  <h3 className="font-mont font-black text-lg sm:text-xl tracking-wide leading-tight">
                    NOPITA COFFEE
                  </h3>
                  <p className="text-xs text-amber-200 font-semibold mt-0.5">
                    Đăng nhập hệ thống nhân viên
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLoginModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6">
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-200">
                    Tên đăng nhập
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={loginUsername}
                      onChange={(e) => {
                        setLoginUsername(e.target.value);
                        setLoginError('');
                      }}
                      placeholder="Nhập tên đăng nhập"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                    />
                    <User size={16} className="absolute left-3 top-2.5 text-stone-400" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-200">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        setLoginError('');
                      }}
                      placeholder="Nhập mật khẩu"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                    />
                    <Lock size={16} className="absolute left-3 top-2.5 text-stone-400" />
                  </div>
                </div>

                {loginError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 text-red-700 dark:text-red-300 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{loginError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full py-3 bg-[#7d6254] hover:bg-[#684f42] text-white font-mont font-bold rounded-xl text-xs transition shadow-md flex items-center justify-center gap-2"
                >
                  <KeyRound size={16} />
                  <span>{isLoggingIn ? 'Đang xác thực...' : 'ĐĂNG NHẬP'}</span>
                </button>

                {IS_DEMO_MODE && ROLE_LOGIN_OPTIONS.length > 0 && (
                  <div className="pt-3 border-t border-stone-200 dark:border-stone-700 space-y-2">
                    <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                      Chọn nhanh tài khoản (Chế độ Demo):
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ROLE_LOGIN_OPTIONS.map((opt) => (
                        <button
                          key={opt.role}
                          type="button"
                          onClick={() => {
                            setSelectedRoleForLogin(opt.role);
                            setLoginUsername(opt.username);
                            setLoginError('');
                          }}
                          className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-bold flex items-center gap-1.5 transition ${
                            selectedRoleForLogin === opt.role
                              ? 'border-[#7d6254] bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254] dark:text-amber-300'
                              : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800'
                          }`}
                        >
                          {opt.icon}
                          <span className="truncate">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: PROMOTIONS & MEMBERSHIP QUICK LOOKUP
         ===================================================================== */}
      {showPromoLookupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#382f2a] rounded-3xl p-6 space-y-4 shadow-2xl border border-[#b9a496]/40">
            <div className="flex items-center justify-between border-b border-[#b9a496]/30 pb-3">
              <div className="flex items-center gap-2">
                <Award size={20} className="text-[#7d6254]" />
                <h3 className="font-mont font-bold text-base">
                  Chương trình Khuyến mãi & Hội viên NOPITA
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPromoLookupModal(false)}
                className="p-1 text-stone-400 hover:text-stone-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-bold text-stone-700 dark:text-stone-200">
                Mã giảm giá đang áp dụng:
              </div>
              {validBranchPromotions.length === 0 ? (
                <div className="p-3 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs text-stone-500 text-center">
                  Hiện chưa có phiếu khuyến mãi nào đang có hiệu lực cho chi nhánh này.
                </div>
              ) : (
                validBranchPromotions.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[#f6eee6] dark:bg-[#2b2420] border border-[#b9a496]/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-mont font-black text-[#7d6254] dark:text-amber-300">
                        {p.code} — Giảm{' '}
                        {p.type === 'pct'
                          ? `${p.value}%`
                          : `${p.value.toLocaleString('vi-VN')} VND`}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        Đơn tối thiểu: {p.minOrderValue.toLocaleString('vi-VN')} VND · Hiệu lực:{' '}
                        {p.startDate.split('-').reverse().join('/')} – {p.endDate.split('-').reverse().join('/')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPromoCodeInput(p.code);
                        if (subtotal >= p.minOrderValue) {
                          setAppliedPromo(p);
                        }
                        setShowPromoLookupModal(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#7d6254] text-white font-bold text-xs shrink-0"
                    >
                      Dùng mã
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-[#b9a496]/30 space-y-2.5 text-xs">
              <div className="font-bold">Tra cứu thông tin tích điểm Hội viên theo SĐT:</div>
              <div className="flex gap-2">
                <input
                  type="tel"
                  placeholder="Nhập SĐT (VD: 0912345678, 0935111222, 0988776655, 0909888999)"
                  value={memberPhone}
                  onChange={(e) => {
                    setMemberPhone(e.target.value);
                    setLookupNotFound(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookupMember();
                    }
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-[#b9a496] bg-transparent"
                />
                <button
                  type="button"
                  onClick={handleLookupMember}
                  className="px-4 py-2 rounded-xl bg-[#7d6254] hover:bg-[#684f42] text-white font-bold"
                >
                  Kiểm tra
                </button>
              </div>
              {lookupNotFound && !memberFound && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-200 font-semibold">
                  Không tìm thấy hội viên với SĐT "{memberPhone.trim()}". Vui lòng kiểm tra lại hoặc đăng ký miễn phí tại quầy Thu ngân.
                </div>
              )}
              {memberFound && (() => {
                const tierPct = getTierDiscountPercent(memberFound.tier);
                const nextInfo = getNextTierInfo(memberFound.totalAccumulatedPoints);
                return (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <div className="font-bold text-sm">{memberFound.name}</div>
                        <div className="text-[11px] font-mono opacity-80">{memberFound.phone}</div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getTierBadgeStyle(memberFound.tier)}`}>
                        Hạng {memberFound.tier}
                        {tierPct > 0 ? ` · Giảm ${tierPct}%` : ''}
                      </span>
                    </div>
                    <div className="text-xs">
                      Điểm khả dụng: <strong>{memberFound.points} điểm</strong> (= {(memberFound.points * POINT_VALUE_VND).toLocaleString('vi-VN')} VND) · Tổng tích lũy: <strong>{memberFound.totalAccumulatedPoints} điểm</strong>
                    </div>
                    <div className="text-[11px] opacity-85">
                      {nextInfo.nextTier
                        ? `Còn ${nextInfo.neededPoints} điểm nữa để lên Hạng ${nextInfo.nextTier} (giảm ${nextInfo.nextDiscountPct}% mọi đơn).`
                        : 'Bạn đang ở Hạng Kim cương tối đa (tự động giảm 20% mọi đơn hàng)!'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPromoLookupModal(false)}
                      className="w-full py-2 rounded-xl bg-[#4f7d5c] hover:bg-[#3f6749] text-white font-bold text-xs shadow-xs transition"
                    >
                      Áp dụng ưu đãi hội viên vào đơn hàng
                    </button>
                  </div>
                );
              })()}
              <div className="p-2.5 rounded-xl bg-[#f6eee6] dark:bg-[#2b2420] text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
                <strong>Quyền lợi hạng thẻ NOPITA:</strong> Tích <strong>1 điểm / 10.000đ</strong> · Đổi <strong>1 điểm = 100đ</strong> (tối đa 50% đơn). Định mức tự động giảm giá: <strong>100 điểm</strong> Hạng Bạc (<strong>-5%</strong>) · <strong>300 điểm</strong> Hạng Vàng (<strong>-10%</strong>) · <strong>500 điểm</strong> Hạng Kim cương (<strong>-20%</strong>).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: PRODUCT CUSTOMIZER (SIZE S/M/L, SUGAR, ICE, NOTE, QTY)
         ===================================================================== */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center gap-3 border-b border-[#b9a496]/20 pb-3">
              <ProductImage
                src={customizingProduct.imageUrl}
                alt={customizingProduct.name}
                className="w-14 h-14 rounded-lg"
              />
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-mont font-bold text-base">{customizingProduct.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      modalMaxInfo.maxQty <= 5
                        ? 'bg-amber-500 text-white'
                        : 'bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200'
                    }`}
                  >
                    Tối đa {modalMaxInfo.maxQty} (Thêm được: {modalMaxInfo.remainingAddable})
                  </span>
                </div>
                <p className="text-xs text-[#7d6254] dark:text-amber-300 font-bold mt-0.5">
                  {(
                    (customizingProduct.priceBySize[selectedSize] ||
                      customizingProduct.priceBySize.M) +
                    (customizingProduct.hasOptions ? calculateToppingsPrice(toppings) : 0)
                  ).toLocaleString('vi-VN')}{' '}
                  VND
                  {customizingProduct.hasOptions && toppings.length > 0 && (
                    <span className="ml-1.5 text-[10px] text-amber-700 dark:text-amber-300">
                      (gồm +{calculateToppingsPrice(toppings).toLocaleString('vi-VN')}đ topping)
                    </span>
                  )}
                </p>
              </div>
              <button
                onClick={() => setCustomizingProduct(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            {customizingProduct.hasOptions && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider mb-1.5">
                  Chọn kích cỡ (Size):
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['S', 'M', 'L'] as CupSize[]).map((s) => {
                    const price = customizingProduct.priceBySize[s];
                    const sMax = getProductMaxQty(customizingProduct.id, s, cart);
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={sMax.remainingAddable <= 0}
                        onClick={() => {
                          setSelectedSize(s);
                          setModalQty((q) => Math.min(q, Math.max(1, sMax.remainingAddable)));
                          setModalLimitWarning(null);
                        }}
                        className={`p-2 rounded-lg border text-xs font-bold text-center transition-all ${
                          sMax.remainingAddable <= 0
                            ? 'opacity-40 cursor-not-allowed border-stone-300'
                            : selectedSize === s
                            ? 'border-[#7d6254] bg-[#7d6254] text-white shadow-xs'
                            : 'border-[#b9a496]/50 bg-transparent'
                        }`}
                      >
                        <div>Size {s}</div>
                        <div className="text-[10px] opacity-85">
                          {price ? `${price.toLocaleString('vi-VN')}đ` : ''} · Tối đa {sMax.maxQty}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {customizingProduct.hasOptions && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold uppercase tracking-wider mb-1.5">
                    Chọn mức đường (Giảm đường):
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[100, 70, 50, 30, 0].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSugar(val)}
                        className={`py-2 px-1 rounded-lg border text-[11px] font-bold transition-all ${
                          sugar === val
                            ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                            : 'border-[#b9a496]/60 bg-transparent hover:bg-[#f6eee6] dark:hover:bg-[#44382f]'
                        }`}
                      >
                        {val === 0 ? 'Không đường' : `${val}%`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider mb-1.5">
                    Chọn mức đá (Giảm đá):
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[100, 70, 50, 30, 0].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setIce(val)}
                        className={`py-2 px-1 rounded-lg border text-[11px] font-bold transition-all ${
                          ice === val
                            ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                            : 'border-[#b9a496]/60 bg-transparent hover:bg-[#f6eee6] dark:hover:bg-[#44382f]'
                        }`}
                      >
                        {val === 0 ? 'Không đá' : `${val}%`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-bold uppercase tracking-wider">
                      Chọn thêm Topping (Có phụ phí):
                    </label>
                    {toppings.length > 0 && (
                      <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                        +{calculateToppingsPrice(toppings).toLocaleString('vi-VN')}đ
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STANDARD_TOPPINGS.map((tp) => {
                      const tpStock = getToppingMaxQty(tp.name, cart);
                      const isOut = tpStock.isOutOfStock;
                      const active = !isOut && toppings.includes(tp.name);
                      return (
                        <button
                          key={tp.id}
                          type="button"
                          disabled={isOut}
                          onClick={() => {
                            if (isOut) return;
                            setToppings((prev) =>
                              prev.includes(tp.name)
                                ? prev.filter((item) => item !== tp.name)
                                : [...prev, tp.name]
                            );
                          }}
                          className={`px-2.5 py-2 rounded-lg border text-left text-[11px] font-bold transition-all flex items-center justify-between gap-1 ${
                            isOut
                              ? 'opacity-50 grayscale cursor-not-allowed border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800/50 text-stone-400'
                              : active
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'border-[#b9a496]/60 bg-transparent hover:bg-[#f6eee6] dark:hover:bg-[#44382f]'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1">
                            {active && <Check size={12} className="shrink-0" />}
                            <span className="truncate">{tp.name}</span>
                          </span>
                          {isOut ? (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-600 text-white font-bold shrink-0">
                              Hết nguyên liệu
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] shrink-0 ${
                                active ? 'text-amber-100' : 'text-[#7d6254] dark:text-amber-300'
                              }`}
                            >
                              +{tp.price.toLocaleString('vi-VN')}đ
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">
                Ý kiến / Ghi chú riêng của quý khách:
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {['Ít ngọt', 'Ít đá', 'Đá để riêng', 'Ít sữa', 'Không lấy ống hút', 'Dùng nóng'].map(
                  (suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() =>
                        setNote((prev) =>
                          prev.includes(suggestion)
                            ? prev
                            : prev.trim()
                            ? `${prev.trim()}, ${suggestion}`
                            : suggestion
                        )
                      }
                      className="px-2 py-1 rounded-md bg-[#f6eee6] dark:bg-[#44382f] text-[#7d6254] dark:text-[#efe4da] text-[10px] font-bold border border-[#b9a496]/50 hover:bg-[#7d6254] hover:text-white transition"
                    >
                      + {suggestion}
                    </button>
                  )
                )}
              </div>
              <input
                type="text"
                placeholder="VD: ít sữa, đá để riêng, không lấy ống hút..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3 py-2 text-xs border rounded-lg bg-transparent border-[#b9a496]"
              />
            </div>

            {/* Quantity with direct input & maxQty blocking */}
            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-xs font-bold block">Số lượng:</span>
                <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                  Còn tối đa {modalMaxInfo.maxQty} (Thêm tối đa {modalMaxInfo.remainingAddable})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalLimitWarning(null);
                    setModalQty(Math.max(1, modalQty - 1));
                  }}
                  className="w-8 h-8 rounded-full border border-[#b9a496] font-bold flex items-center justify-center"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, modalMaxInfo.remainingAddable)}
                  value={modalQty}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (isNaN(val)) return;
                    handleModalQtyChange(val);
                  }}
                  className="w-14 text-center font-bold text-sm py-1 rounded-lg border border-[#b9a496] bg-transparent"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (modalQty >= modalMaxInfo.remainingAddable) {
                      const warn = `Chỉ còn tối đa ${modalMaxInfo.maxQty} ${customizingProduct.name}. Nguyên liệu giới hạn: ${modalMaxInfo.limitingIngredientName}.`;
                      setModalLimitWarning(warn);
                      showLimitMessage(warn);
                      return;
                    }
                    handleModalQtyChange(modalQty + 1);
                  }}
                  className={`w-8 h-8 rounded-full border font-bold flex items-center justify-center ${
                    modalQty >= modalMaxInfo.remainingAddable
                      ? 'border-stone-300 bg-stone-200 text-stone-400 cursor-not-allowed'
                      : 'border-[#b9a496] hover:bg-[#f6eee6]'
                  }`}
                >
                  +
                </button>
              </div>
            </div>

            {modalLimitWarning && (
              <div className="p-2.5 rounded-xl bg-amber-100 border border-amber-400 text-amber-900 text-xs font-bold flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0 text-amber-700" />
                <span>{modalLimitWarning}</span>
              </div>
            )}

            <button
              onClick={handleAddToCart}
              disabled={modalMaxInfo.remainingAddable <= 0}
              className="w-full py-3 bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-400 text-white font-mont font-bold rounded-xl text-sm transition-all shadow-md mt-2"
            >
              THÊM VÀO GIỎ HÀNG •{' '}
              {(
                ((customizingProduct.priceBySize[selectedSize] ||
                  customizingProduct.priceBySize.M) +
                  (customizingProduct.hasOptions ? calculateToppingsPrice(toppings) : 0)) *
                Math.max(1, modalQty)
              ).toLocaleString('vi-VN')}{' '}
              VND
            </button>
          </div>
        </div>
      )}

      {/* A3: Stock conflict modal when another order took available ingredients */}
      {stockConflictsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-2xl p-5 space-y-4 shadow-2xl border border-red-300">
            <div className="flex items-center gap-2.5 text-red-600">
              <AlertTriangle size={22} />
              <h3 className="font-mont font-bold text-base">
                Biến động tồn kho khi đặt món
              </h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              Vừa có đơn hàng khác đặt trước làm giảm lượng nguyên liệu khả dụng. Đơn hàng của bạn{' '}
              <strong>chưa được gửi</strong>. Các món bị ảnh hưởng:
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {stockConflictsModal.map((c) => (
                <div
                  key={c.lineId}
                  className="p-2.5 rounded-xl bg-amber-50 dark:bg-stone-900 border border-amber-300 text-xs space-y-0.5"
                >
                  <div className="font-bold text-stone-900 dark:text-stone-100">
                    {c.productName} (Size {c.size})
                  </div>
                  <div className="text-red-600 font-semibold">
                    Vừa có đơn khác đặt, hiện chỉ còn tối đa {c.availableMaxQty} (Bạn đang chọn:{' '}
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
                Để tôi tự sửa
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

      {/* VietQR Payment Modal when customer chooses QR payment */}
      <VietQRPaymentModal
        isOpen={showQrPaymentModal}
        amount={finalTotal}
        orderReference={qrTransactionRef}
        tableLabel={
          orderType === 'Tại bàn'
            ? (matchedTable || branchTables.find((t) => t.id === table))?.name || `Bàn ${table}`
            : 'Đóng gói Mang đi'
        }
        branchName={matchedBranch?.name || 'NOPITA Coffee'}
        itemCount={totalCartItems}
        paymentTitle={
          custQrProvider === 'VietQR'
            ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
            : `MÃ QR VÍ ĐIỆN TỬ ${custQrProvider.toUpperCase()}`
        }
        paymentSubtitle={
          custQrProvider === 'VietQR'
            ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
            : `Quét mã bằng ứng dụng ${custQrProvider} để thanh toán ngay`
        }
        providerBadge={custQrProvider.toUpperCase()}
        onConfirmPaid={() =>
          executeSubmitOrder(
            true,
            custQrProvider === 'VietQR' ? 'Chuyển khoản / QR' : `Ví điện tử (${custQrProvider})`
          )
        }
        onSwitchToCounterPay={() => {
          setPaymentMethod('Thanh toán tại quầy');
          executeSubmitOrder(false, 'Thanh toán tại quầy');
        }}
        onClose={() => setShowQrPaymentModal(false)}
      />
    </div>
  );
};
