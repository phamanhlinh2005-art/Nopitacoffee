import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { Order, OrderStatus } from '../types';
import { NopitaLogo } from './NopitaLogo';
import { VietQRPaymentModal } from './VietQRPaymentModal';
import {
  DirectPaymentPanel,
  DirectPaymentState,
  createInitialDirectPaymentState,
} from './DirectPaymentPanel';
import {
  Search,
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  ChefHat,
  QrCode,
  MapPin,
  Receipt,
  Sparkles,
  Coffee,
  BellRing,
  UserCheck,
  MessageSquare,
  CreditCard,
  RefreshCw,
  Calendar,
  Wallet,
  Lock,
  X,
} from 'lucide-react';

const getLocalTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateVN = (isoDate?: string) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

interface OrderTrackingScreenProps {
  initialQuery?: string;
  onBack?: () => void;
}

const STEPS: {
  key: OrderStatus;
  label: string;
  desc: string;
}[] = [
  {
    key: 'Mới',
    label: '1. Đã tiếp nhận',
    desc: 'Đơn đã chuyển vào quầy KDS & tạm giữ nguyên liệu',
  },
  {
    key: 'Đang pha chế',
    label: '2. Đang pha chế',
    desc: 'Barista đang trực tiếp pha chế món của bạn',
  },
  {
    key: 'Sẵn sàng',
    label: '3. Món sẵn sàng',
    desc: 'Đã pha xong, sẵn sàng phục vụ tại bàn / quầy',
  },
  {
    key: 'Hoàn tất',
    label: '4. Hoàn tất',
    desc: 'Đã giao món hoàn tất tới quý khách',
  },
];

export const OrderTrackingScreen: React.FC<OrderTrackingScreenProps> = ({
  initialQuery = '',
  onBack,
}) => {
  const { orderId: paramOrderId } = useParams<{ orderId?: string }>();
  const navigate = useNavigate();
  const { orders, shifts, currentUser, currentShift, tables, branches, payOrder } = useAppStore();

  // Resolve the shift opening date (YYYY-MM-DD) for any order
  const getOrderShiftDate = (order: Order): string => {
    if (order.shiftDate && /^\d{4}-\d{2}-\d{2}$/.test(order.shiftDate)) {
      return order.shiftDate;
    }
    if (order.shiftId) {
      const matchedShift = shifts.find((s) => s.id === order.shiftId);
      if (matchedShift?.openedDate) return matchedShift.openedDate;
    }
    if (currentShift.openedDate) return currentShift.openedDate;
    return getLocalTodayStr();
  };

  const COMPLETED_ORDER_EXPIRY_MS = 10 * 60 * 1000; // 10 phút sau khi hoàn tất sẽ xóa mã đơn khỏi tra cứu
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  const isOrderExpiredForLookup = (o: Order): boolean => {
    if (o.status === 'Hoàn tất' && o.completedAtMs) {
      return nowMs - o.completedAtMs >= COMPLETED_ORDER_EXPIRY_MS;
    }
    return false;
  };

  // Chỉ giữ lại các đơn còn hiệu lực tra cứu (chưa quá 10 phút sau khi Hoàn tất)
  const trackableOrders = useMemo(
    () => orders.filter((o) => !isOrderExpiredForLookup(o)),
    [orders, nowMs]
  );

  // List of unique shift opening dates (sorted newest first) from shifts and trackable orders
  const availableShiftDates = useMemo(() => {
    const dateSet = new Set<string>();
    if (!currentShift.isClosed && currentShift.openedDate) {
      dateSet.add(currentShift.openedDate);
    }
    shifts.forEach((s) => {
      if (s.openedDate) dateSet.add(s.openedDate);
    });
    trackableOrders.forEach((o) => {
      dateSet.add(getOrderShiftDate(o));
    });
    return Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  }, [trackableOrders, shifts, currentShift.isClosed, currentShift.openedDate]);

  // Read recent customer order IDs saved in localStorage and prune any expired (>10m completed) order codes
  const recentOrderIds = useMemo<string[]>(() => {
    try {
      const raw = localStorage.getItem('nopita_recent_customer_orders');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const validIds = parsed.filter((id: string) => {
            const matched = orders.find((o) => o.id === id);
            return matched ? !isOrderExpiredForLookup(matched) : false;
          });
          if (validIds.length !== parsed.length) {
            localStorage.setItem('nopita_recent_customer_orders', JSON.stringify(validIds));
          }
          return validIds;
        }
      }
    } catch (_) {}
    return [];
  }, [orders, nowMs]);

  // Default shift date: active shift's opening date, or matched order's shift date, or latest shift date / today
  const [selectedShiftDate, setSelectedShiftDate] = useState<string>(() => {
    const directId = (paramOrderId || initialQuery || '').trim().toUpperCase();
    if (directId) {
      const found = orders.find((o) => o.id.toUpperCase() === directId);
      if (found) return getOrderShiftDate(found);
    }
    if (!currentShift.isClosed && currentShift.openedDate) {
      return currentShift.openedDate;
    }
    if (availableShiftDates.length > 0) {
      return availableShiftDates[0];
    }
    return getLocalTodayStr();
  });
  const [userPickedDateManually, setUserPickedDateManually] = useState<boolean>(false);

  // Keep synced with currentShift.openedDate when Cashier opens a new shift (unless user manually picked another date)
  useEffect(() => {
    if (!userPickedDateManually && !currentShift.isClosed && currentShift.openedDate) {
      setSelectedShiftDate(currentShift.openedDate);
    }
  }, [currentShift.isClosed, currentShift.openedDate, userPickedDateManually]);

  const [query, setQuery] = useState<string>(() => {
    if (paramOrderId) return paramOrderId;
    if (initialQuery) return initialQuery;
    return '';
  });

  // Non-cash payment modal for unpaid tracked orders (QR / Card / E-Wallet only)
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [trackPayMethod, setTrackPayMethod] = useState<string>('Chuyển khoản / QR');
  const [trackPayState, setTrackPayState] = useState<DirectPaymentState>(() =>
    createInitialDirectPaymentState(0)
  );
  const [showTrackQrModal, setShowTrackQrModal] = useState<boolean>(false);
  const [trackQrProvider, setTrackQrProvider] = useState<string>('VietQR');
  const [trackPayError, setTrackPayError] = useState<string | null>(null);
  const [paymentSuccessBanner, setPaymentSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    if (paramOrderId) {
      setQuery(paramOrderId);
      const found = orders.find((o) => o.id.toUpperCase() === paramOrderId.trim().toUpperCase());
      if (found) {
        setSelectedShiftDate(getOrderShiftDate(found));
      }
    }
  }, [paramOrderId]);

  const cleanQuery = query.trim().toUpperCase();

  // Helper: check if an order matches the search query (Mã đơn hàng, Số bàn, Mã bàn, SĐT Hội viên)
  const matchesSearchQuery = (o: Order, q: string) => {
    const idUpper = o.id.toUpperCase();
    if (idUpper === q || idUpper.includes(q)) return true;

    if (o.tableNumber !== null) {
      const tblNumStr = String(o.tableNumber);
      const tblPadded = tblNumStr.padStart(2, '0');
      if (
        q === tblNumStr ||
        q === tblPadded ||
        q === `BÀN ${tblNumStr}` ||
        q === `BÀN ${tblPadded}` ||
        q === `BAN ${tblNumStr}` ||
        q === `BAN ${tblPadded}`
      ) {
        return true;
      }
    }
    if (o.tableCode && o.tableCode.toUpperCase().includes(q)) return true;
    if (o.memberPhone && o.memberPhone.includes(q)) return true;

    return false;
  };

  // Orders scoped strictly to the selected Shift Opening Date (Ngày mở ca) & chưa hết hạn 10 phút sau hoàn tất
  const dateScopedOrders = useMemo(() => {
    if (!selectedShiftDate) return trackableOrders;
    return trackableOrders.filter((o) => getOrderShiftDate(o) === selectedShiftDate);
  }, [trackableOrders, shifts, selectedShiftDate, currentShift.openedDate]);

  // Shifts opened on the selected date
  const shiftsOnSelectedDate = useMemo(() => {
    if (!selectedShiftDate) return shifts;
    return shifts.filter((s) => s.openedDate === selectedShiftDate);
  }, [shifts, selectedShiftDate]);

  // Active KDS queue orders (Mới or Đang pha chế) sorted by creation order (oldest first in queue)
  const kdsQueueOrderIds = useMemo(() => {
    return [...dateScopedOrders]
      .filter((o) => o.status === 'Mới' || o.status === 'Đang pha chế')
      .reverse()
      .map((o) => o.id);
  }, [dateScopedOrders]);

  // Bắt buộc phải nhập Mã đơn hàng hoặc Số bàn mới hiển thị kết quả tra cứu
  const displayedOrders = useMemo(() => {
    if (!cleanQuery) return [];
    return dateScopedOrders.filter((o) => matchesSearchQuery(o, cleanQuery));
  }, [dateScopedOrders, cleanQuery]);

  // Kiểm tra xem mã đơn khách nhập có thuộc đơn đã hoàn tất quá 10 phút (đã tự động xóa mã tra cứu) hay không
  const matchedExpiredOrder = useMemo(() => {
    if (!cleanQuery || displayedOrders.length > 0) return null;
    return (
      orders.find(
        (o) =>
          isOrderExpiredForLookup(o) &&
          (!selectedShiftDate || getOrderShiftDate(o) === selectedShiftDate) &&
          matchesSearchQuery(o, cleanQuery)
      ) || null
    );
  }, [orders, cleanQuery, displayedOrders.length, selectedShiftDate, nowMs]);

  // Check if search query matches trackable orders on OTHER shift dates (to help user switch dates if needed)
  const otherShiftDateSuggestions = useMemo(() => {
    if (!cleanQuery || displayedOrders.length > 0) return [];
    const dateCounts = new Map<string, number>();
    trackableOrders.forEach((o) => {
      const oDate = getOrderShiftDate(o);
      if (oDate !== selectedShiftDate && matchesSearchQuery(o, cleanQuery)) {
        dateCounts.set(oDate, (dateCounts.get(oDate) || 0) + 1);
      }
    });
    return Array.from(dateCounts.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [trackableOrders, cleanQuery, displayedOrders.length, selectedShiftDate]);

  const getStepIndex = (status: OrderStatus) => {
    if (status === 'Đã hủy') return -1;
    return STEPS.findIndex((s) => s.key === status);
  };

  // Find timestamp for each step from order.history
  const getStepTimestamp = (order: Order, stepKey: OrderStatus, stepIndex: number): string | null => {
    if (stepIndex === 0) return order.createdAt;
    const currentIdx = getStepIndex(order.status);
    if (currentIdx < stepIndex) return null;

    for (let i = order.history.length - 1; i >= 0; i--) {
      const h = order.history[i];
      const toUpper = h.toStatus.toUpperCase();
      if (stepKey === 'Đang pha chế' && toUpper.includes('ĐANG PHA')) return h.timestamp;
      if (stepKey === 'Sẵn sàng' && toUpper.includes('SẴN SÀNG')) return h.timestamp;
      if (stepKey === 'Hoàn tất' && toUpper.includes('HOÀN TẤT')) return h.timestamp;
    }
    return null;
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate('/');
    }
  };

  const handleConfirmNonCashPaymentForOrder = (methodLabel: string) => {
    if (!payingOrder) return;
    const res = payOrder(payingOrder.id, methodLabel, payingOrder.total);
    if (!res.success) {
      setTrackPayError(res.error || 'Không thể hoàn tất thanh toán.');
      setShowTrackQrModal(false);
      return;
    }
    setPaymentSuccessBanner(
      `Đã thanh toán thành công đơn hàng ${payingOrder.id} (${payingOrder.total.toLocaleString('vi-VN')} VND) qua ${methodLabel}!`
    );
    setShowTrackQrModal(false);
    setPayingOrder(null);
    setTrackPayError(null);
  };

  return (
    <div className="min-h-screen bg-[#f2ebe4] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] flex flex-col font-sans">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#7d6254] text-white shadow-md border-b border-[#685145]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold text-xs flex items-center gap-1.5 transition"
            >
              <ArrowLeft size={14} />
              <span>Về Trang chủ Mặt hàng</span>
            </button>
            <div className="flex items-center gap-3">
              <NopitaLogo size={56} className="shadow-lg" />
              <div>
                <h1 className="font-mont font-black text-lg sm:text-xl tracking-wide leading-none">
                  NOPITA COFFEE
                </h1>
                <p className="text-xs text-amber-200 font-semibold flex items-center gap-1.5 mt-1">
                  <RefreshCw size={12} className="animate-spin shrink-0" />
                  <span>Theo dõi tiến trình đơn hàng thời gian thực</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentUser && (
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition"
              >
                Về phân hệ {currentUser.role}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-mont font-black text-xs transition shadow-xs"
            >
              + Đặt thêm món mới
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 space-y-5">
        {/* Payment confirmation banner */}
        {paymentSuccessBanner && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-500 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>{paymentSuccessBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setPaymentSuccessBanner(null)}
              className="px-2 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Search Box */}
        <div className="bg-white dark:bg-[#382f2a] p-4 sm:p-5 rounded-2xl border border-[#b9a496]/40 shadow-sm space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-mont font-bold text-sm text-[#4a382d] dark:text-[#efe4da]">
                Tra cứu theo Mã đơn hàng hoặc Số bàn (theo Ngày mở ca)
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Vui lòng nhập <strong>Mã đơn hàng</strong> (VD: <strong>DH1001</strong>) hoặc{' '}
                <strong>Số bàn</strong> (VD: <strong>1</strong>, <strong>Bàn 01</strong>) để theo dõi tiến trình. Đơn hàng sau khi hoàn tất <strong>10 phút</strong> sẽ tự động xóa mã tra cứu.
              </p>
            </div>
          </div>

          {/* Shift Opening Date (Ngày mở ca) Selector Bar */}
          <div className="p-3 rounded-xl bg-[#f6eee6]/80 dark:bg-[#2b2420] border border-[#b9a496]/40 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-xs font-bold text-[#4a382d] dark:text-[#efe4da] flex items-center gap-1.5">
                  <Calendar size={15} className="text-[#7d6254] dark:text-amber-300" />
                  <span>Ngày mở ca:</span>
                </label>
                <input
                  type="date"
                  value={selectedShiftDate}
                  onChange={(e) => {
                    setSelectedShiftDate(e.target.value);
                    setUserPickedDateManually(true);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#b9a496] bg-white dark:bg-[#382f2a] font-mont font-bold text-xs outline-none focus:ring-2 focus:ring-[#7d6254]"
                />
                {!currentShift.isClosed &&
                  currentShift.openedDate &&
                  selectedShiftDate !== currentShift.openedDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedShiftDate(currentShift.openedDate!);
                        setUserPickedDateManually(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#4f7d5c] text-white font-bold text-[11px] hover:bg-[#3f6749] transition"
                    >
                      Về ngày ca đang mở ({formatDateVN(currentShift.openedDate)})
                    </button>
                  )}
              </div>

              <div className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                {shiftsOnSelectedDate.length > 0 ? (
                  <span>
                    Ngày <strong>{formatDateVN(selectedShiftDate)}</strong>:{' '}
                    <strong>{shiftsOnSelectedDate.length} ca</strong> (
                    {shiftsOnSelectedDate
                      .map((s) => `Ca #${s.id}${!s.isClosed ? ' - Đang mở' : ''}`)
                      .join(', ')}
                    )
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-300">
                    Ngày <strong>{formatDateVN(selectedShiftDate)}</strong> chưa có ca mở
                  </span>
                )}
              </div>
            </div>

            {availableShiftDates.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="font-bold text-stone-500 mr-1">Các ngày đã mở ca:</span>
                {availableShiftDates.map((d) => {
                  const isActiveDate = d === selectedShiftDate;
                  const isCurrentOpen = !currentShift.isClosed && currentShift.openedDate === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSelectedShiftDate(d);
                        setUserPickedDateManually(true);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold border transition flex items-center gap-1 ${
                        isActiveDate
                          ? 'bg-[#7d6254] text-white border-[#7d6254]'
                          : 'bg-white dark:bg-[#382f2a] text-[#4a382d] dark:text-[#efe4da] border-[#b9a496]/50 hover:border-[#7d6254]'
                      }`}
                    >
                      <span>{formatDateVN(d)}</span>
                      {isCurrentOpen && (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-500 text-white text-[9px] font-black">
                          Ca đang mở
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search input bar */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder={`Nhập mã đơn (VD: DH1001) hoặc số bàn (VD: 1) trong ngày ${formatDateVN(selectedShiftDate)}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 border rounded-xl bg-[#f6eee6]/50 dark:bg-[#2b2420] border-[#b9a496] font-mont text-xs sm:text-sm outline-none focus:ring-2 focus:ring-[#7d6254]"
              />
              <Search size={16} className="absolute left-3 top-3 text-stone-400" />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setQuery((q) => q.trim())}
              className="px-5 py-2.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition"
            >
              <Search size={15} />
              <span>Tra cứu</span>
            </button>
          </div>

          {/* Chỉ gợi ý mã đơn gần đây do chính thiết bị khách vừa đặt (và chưa quá 10 phút sau hoàn tất) */}
          {recentOrderIds.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1 text-xs">
              <span className="text-[11px] font-bold text-stone-500 mr-1">
                Mã đơn bạn vừa đặt trên thiết bị này:
              </span>
              {recentOrderIds.slice(0, 5).map((orderId) => {
                const isSelected = cleanQuery === orderId.toUpperCase();
                return (
                  <button
                    key={orderId}
                    type="button"
                    onClick={() => setQuery(orderId)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition flex items-center gap-1 ${
                      isSelected
                        ? 'bg-[#7d6254] text-white border-[#7d6254]'
                        : 'bg-[#f6eee6] dark:bg-[#2b2420] text-[#4a382d] dark:text-[#efe4da] border-[#b9a496]/50 hover:border-[#7d6254]'
                    }`}
                  >
                    <span>{orderId}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Tracking Cards */}
        {!cleanQuery ? (
          <div className="p-10 text-center bg-white dark:bg-[#382f2a] rounded-2xl border border-[#b9a496]/30 space-y-3">
            <Search size={34} className="mx-auto text-[#7d6254]/70" />
            <p className="font-mont font-bold text-sm text-[#4a382d] dark:text-[#efe4da]">
              Vui lòng nhập Mã đơn hàng hoặc Số bàn để tra cứu
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
              Nhập mã đơn hàng (VD: <strong>DH1001</strong>) hoặc số bàn (VD: <strong>1</strong>, <strong>Bàn 01</strong>) vào ô tìm kiếm phía trên. Lưu ý: Mã đơn hàng sẽ tự động được xóa khỏi hệ thống tra cứu sau <strong>10 phút</strong> kể từ khi hoàn tất.
            </p>
          </div>
        ) : displayedOrders.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-[#382f2a] rounded-2xl border border-[#b9a496]/30 space-y-3">
            <Coffee size={32} className="mx-auto text-[#7d6254]/60" />
            <p className="font-bold text-sm">
              {matchedExpiredOrder
                ? `Mã đơn "${matchedExpiredOrder.id}" đã hoàn tất hơn 10 phút trước và đã được tự động xóa khỏi hệ thống tra cứu.`
                : `Không tìm thấy đơn hàng nào khớp với "${query}" trong ngày mở ca ${formatDateVN(selectedShiftDate)}`}
            </p>
            {otherShiftDateSuggestions.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-amber-700 dark:text-amber-300 font-semibold">
                  Tìm thấy đơn hàng khớp với "{query}" ở ngày mở ca khác — bấm để chuyển sang ngày đó:
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {otherShiftDateSuggestions.map(([d, count]) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSelectedShiftDate(d);
                        setUserPickedDateManually(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-xs transition shadow-xs"
                    >
                      Chuyển sang ngày {formatDateVN(d)} ({count} đơn khớp)
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-stone-500">
                Vui lòng kiểm tra lại Ngày mở ca, Mã đơn hàng hoặc Số bàn cần tra cứu.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {displayedOrders.map((order) => {
              const stepIdx = getStepIndex(order.status);
              const isCanceled = order.status === 'Đã hủy';
              const branchObj = branches.find((b) => b.id === order.branchId);
              const tableObj = tables.find(
                (t) => t.id === order.tableNumber && (!order.branchId || t.branchId === order.branchId)
              );
              const queuePos = kdsQueueOrderIds.indexOf(order.id);
              const totalItemsCount = order.lines.reduce((acc, l) => acc + l.quantity, 0);

              return (
                <div
                  key={order.id}
                  className="bg-white dark:bg-[#382f2a] rounded-2xl border border-[#b9a496]/50 shadow-md overflow-hidden"
                >
                  {/* Card Top Bar */}
                  <div className="bg-[#f6eee6] dark:bg-[#2b2420] px-5 py-3.5 border-b border-[#b9a496]/30 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-mont font-black text-xl text-[#7d6254] dark:text-amber-300">
                        #{order.id}
                      </span>
                      <span className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1">
                        <MapPin size={13} className="text-[#7d6254]" />
                        {order.type === 'Tại bàn'
                          ? tableObj
                            ? `${tableObj.name} (${tableObj.area})`
                            : `Bàn ${order.tableNumber}`
                          : 'Đóng gói Mang đi'}
                        {branchObj ? ` · ${branchObj.name}` : ''}
                      </span>
                      <span className="text-xs text-stone-500 flex items-center gap-1">
                        <Calendar size={12} className="text-[#7d6254]" />
                        <span>
                          Ngày mở ca: <strong>{formatDateVN(getOrderShiftDate(order))}</strong>
                          {order.shiftId ? ` (Ca #${order.shiftId})` : ''}
                        </span>
                      </span>
                      <span className="text-xs text-stone-500 flex items-center gap-1">
                        <Clock size={12} />
                        <span>Đặt lúc {order.createdAt}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Payment status indicator */}
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                          order.paymentStatus === 'Đã thanh toán'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : order.paymentStatus === 'Đã hoàn tiền'
                            ? 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {order.paymentStatus} ({order.paymentMethod})
                      </span>

                      {/* Order brewing status */}
                      <span
                        className={`px-3 py-1 rounded-lg text-xs font-black ${
                          isCanceled
                            ? 'bg-red-600 text-white'
                            : order.status === 'Sẵn sàng'
                            ? 'bg-emerald-600 text-white animate-pulse'
                            : order.status === 'Đang pha chế'
                            ? 'bg-amber-500 text-stone-950'
                            : order.status === 'Hoàn tất'
                            ? 'bg-[#4f7d5c] text-white'
                            : 'bg-[#7d6254] text-white'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    {/* Real-time status banner & queue estimator */}
                    {isCanceled ? (
                      <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 rounded-2xl text-xs space-y-1">
                        <div className="font-bold text-sm flex items-center gap-2">
                          <AlertCircle size={17} />
                          <span>Đơn hàng này đã bị hủy</span>
                        </div>
                        {order.cancelReason && (
                          <p>
                            Lý do hủy: <strong>{order.cancelReason}</strong>
                          </p>
                        )}
                        <p>
                          Trạng thái thanh toán: <strong>{order.paymentStatus}</strong>
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Live Stage Description Banner */}
                        <div
                          className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                            order.status === 'Sẵn sàng'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                              : order.status === 'Đang pha chế'
                              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-950 dark:text-amber-200'
                              : 'bg-[#f6eee6]/70 dark:bg-[#2b2420] border-[#b9a496]/40'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {order.status === 'Sẵn sàng' ? (
                              <BellRing size={22} className="text-emerald-600 shrink-0 animate-bounce" />
                            ) : order.status === 'Đang pha chế' ? (
                              <ChefHat size={22} className="text-amber-600 shrink-0" />
                            ) : order.status === 'Hoàn tất' ? (
                              <UserCheck size={22} className="text-[#4f7d5c] shrink-0" />
                            ) : (
                              <Clock size={22} className="text-[#7d6254] shrink-0" />
                            )}
                            <div>
                              <div className="font-mont font-bold text-sm">
                                {order.status === 'Mới' &&
                                  `Đơn hàng đã được tiếp nhận vào quầy Pha chế (Vị trí hàng đợi #${
                                    queuePos >= 0 ? queuePos + 1 : 1
                                  })`}
                                {order.status === 'Đang pha chế' &&
                                  'Barista đang trực tiếp pha chế món của quý khách!'}
                                {order.status === 'Sẵn sàng' &&
                                  (order.type === 'Tại bàn'
                                    ? `Món đã pha xong! Nhân viên phục vụ đang mang tới Bàn ${order.tableNumber}.`
                                    : 'Món đã pha xong! Mời quý khách nhận món tại quầy trả đồ.')}
                                {order.status === 'Hoàn tất' &&
                                  'Đơn hàng đã được phục vụ hoàn tất. Chúc quý khách ngon miệng!'}
                              </div>
                              <div className="text-[11px] opacity-80 mt-0.5">
                                {order.status === 'Mới' &&
                                  `Hệ thống đã giữ nguyên liệu tự động cho ${totalItemsCount} món · Thời gian chờ dự kiến: ~${Math.max(
                                    3,
                                    (queuePos + 1) * 3
                                  )} phút`}
                                {order.status === 'Đang pha chế' &&
                                  'Đang thực hiện theo đúng định mức công thức & tùy chỉnh đường/đá của bạn'}
                                {order.status === 'Sẵn sàng' &&
                                  'Hệ thống đã hoàn tất trừ kho FEFO và thông báo cho bộ phận trả món'}
                                {order.status === 'Hoàn tất' && (
                                  <>
                                    Cảm ơn quý khách đã sử dụng dịch vụ tại NOPITA Coffee
                                    {order.completedAtMs && (() => {
                                      const remainingSec = Math.max(
                                        0,
                                        Math.ceil((COMPLETED_ORDER_EXPIRY_MS - (nowMs - order.completedAtMs)) / 1000)
                                      );
                                      const mins = Math.floor(remainingSec / 60);
                                      const secs = remainingSec % 60;
                                      return (
                                        <span className="ml-2 font-mono font-bold text-amber-700 dark:text-amber-300">
                                          · Mã đơn tự động xóa sau {mins}p {String(secs).padStart(2, '0')}s
                                        </span>
                                      );
                                    })()}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* If order is not paid yet, allow paying via non-cash methods (QR / Card / E-Wallet) */}
                          {order.paymentStatus === 'Chưa thanh toán' && (
                            <button
                              type="button"
                              disabled={currentShift.isClosed}
                              onClick={() => {
                                setPayingOrder(order);
                                setTrackPayMethod('Chuyển khoản / QR');
                                setTrackPayState(createInitialDirectPaymentState(order.total));
                                setShowTrackQrModal(false);
                                setTrackPayError(null);
                              }}
                              className="px-4 py-2.5 rounded-xl bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-400 disabled:cursor-not-allowed text-white font-mont font-bold text-xs shadow-sm flex items-center gap-1.5 shrink-0 transition"
                            >
                              <QrCode size={15} />
                              <span>
                                {currentShift.isClosed
                                  ? 'Thu ngân chưa mở ca'
                                  : 'Thanh toán ngay (QR / Thẻ / Ví)'}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* 4-Step Visual Progress Stepper */}
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          {STEPS.map((s, idx) => {
                            const isCurrent = idx === stepIdx;
                            const isPast = idx < stepIdx;
                            const stepTime = getStepTimestamp(order, s.key, idx);

                            return (
                              <div
                                key={s.key}
                                className={`p-3 rounded-xl border transition-all flex flex-col justify-between ${
                                  isCurrent
                                    ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-md ring-2 ring-[#7d6254]/30'
                                    : isPast
                                    ? 'bg-[#4f7d5c]/15 dark:bg-[#4f7d5c]/25 border-[#4f7d5c] text-[#32533b] dark:text-emerald-200'
                                    : 'bg-[#f6eee6]/50 dark:bg-[#2b2420]/50 border-[#b9a496]/30 text-stone-400'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mont font-bold text-xs">{s.label}</span>
                                  {isPast || isCurrent ? (
                                    <CheckCircle2
                                      size={15}
                                      className={isCurrent ? 'text-amber-300' : 'text-[#4f7d5c]'}
                                    />
                                  ) : null}
                                </div>
                                <p
                                  className={`text-[11px] mt-1 leading-snug ${
                                    isCurrent ? 'text-stone-100' : 'opacity-80'
                                  }`}
                                >
                                  {s.desc}
                                </p>
                                {stepTime && (
                                  <div
                                    className={`text-[10px] font-mono font-bold mt-2 pt-1.5 border-t ${
                                      isCurrent
                                        ? 'border-white/20 text-amber-200'
                                        : 'border-[#4f7d5c]/20 text-[#4f7d5c] dark:text-emerald-300'
                                    }`}
                                  >
                                    Lúc: {stepTime}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Detailed Item Customizations & Financial Breakdown */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-[#b9a496]/30">
                      {/* Left 7 cols: Ordered Items with Size, Sugar, Ice, Notes */}
                      <div className="md:col-span-7 space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                          <Receipt size={14} />
                          <span>Chi tiết mặt hàng đã đặt ({totalItemsCount} món):</span>
                        </h3>

                        <div className="space-y-2">
                          {order.lines.map((l, i) => (
                            <div
                              key={l.id || i}
                              className="p-3 rounded-xl bg-[#f6eee6]/60 dark:bg-[#2b2420]/70 border border-[#b9a496]/30 flex items-start justify-between gap-3 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="font-bold text-stone-900 dark:text-stone-100">
                                  {l.quantity}x {l.productName}{' '}
                                  <span className="text-[#7d6254] dark:text-amber-300">
                                    (Size {l.size})
                                  </span>
                                </div>
                                <div className="text-[11px] text-stone-600 dark:text-stone-300">
                                  Tùy chỉnh: <strong>{l.sugar}% đường</strong> ·{' '}
                                  <strong>{l.ice}% đá</strong>
                                  {l.toppings && l.toppings.length > 0
                                    ? ` · Topping: ${l.toppings.join(', ')}`
                                    : ''}
                                </div>
                                {l.note && (
                                  <div className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1 mt-0.5">
                                    <MessageSquare size={11} />
                                    <span>Ghi chú món: "{l.note}"</span>
                                  </div>
                                )}
                              </div>

                              <div className="text-right shrink-0">
                                <div className="font-bold text-stone-900 dark:text-stone-100">
                                  {(l.unitPrice * l.quantity).toLocaleString('vi-VN')} VND
                                </div>
                                <div className="text-[10px] text-stone-500">
                                  {l.unitPrice.toLocaleString('vi-VN')}đ / phần
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {order.customerNote && (
                          <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs">
                            <span className="font-bold text-amber-900 dark:text-amber-300">
                              Ý kiến / Ghi chú chung của quý khách:{' '}
                            </span>
                            <span className="text-stone-800 dark:text-stone-200">
                              "{order.customerNote}"
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right 5 cols: Bill Summary & Real-time History Log */}
                      <div className="md:col-span-5 space-y-3">
                        <div className="p-3.5 rounded-xl bg-[#f6eee6]/70 dark:bg-[#2b2420] border border-[#b9a496]/40 space-y-1.5 text-xs">
                          <div className="font-bold text-stone-700 dark:text-stone-200 pb-1 border-b border-[#b9a496]/30 flex items-center justify-between">
                            <span>Tổng kết thanh toán</span>
                            <CreditCard size={14} className="text-[#7d6254]" />
                          </div>
                          <div className="flex justify-between text-stone-600 dark:text-stone-300">
                            <span>Tạm tính:</span>
                            <span>{order.subtotal.toLocaleString('vi-VN')} VND</span>
                          </div>
                          {order.memberPhone && (
                            <div className="flex justify-between text-[11px] text-[#7d6254] dark:text-amber-200 font-semibold">
                              <span>Hội viên:</span>
                              <span>
                                {order.memberName ? `${order.memberName} ` : ''}
                                {order.memberTier ? `(${order.memberTier})` : ''} · {order.memberPhone}
                              </span>
                            </div>
                          )}
                          {order.memberTierDiscount && order.memberTierDiscount > 0 ? (
                            <div className="flex justify-between text-[#4f7d5c] font-bold">
                              <span>
                                Ưu đãi Hạng {order.memberTier || 'Hội viên'}
                                {order.memberTierDiscountPct ? ` (-${order.memberTierDiscountPct}%)` : ''}:
                              </span>
                              <span>-{order.memberTierDiscount.toLocaleString('vi-VN')} VND</span>
                            </div>
                          ) : null}
                          {order.discount > 0 && (
                            <div className="flex justify-between text-[#4f7d5c] font-bold">
                              <span>
                                Khuyến mãi {order.promoCode ? `(${order.promoCode})` : ''}:
                              </span>
                              <span>-{order.discount.toLocaleString('vi-VN')} VND</span>
                            </div>
                          )}
                          {order.pointsUsed ? (
                            <div className="flex justify-between text-[#4f7d5c] font-bold">
                              <span>Đổi {order.pointsUsed} điểm hội viên:</span>
                              <span>-{(order.pointsUsed * 100).toLocaleString('vi-VN')} VND</span>
                            </div>
                          ) : null}
                          <div className="flex justify-between font-mont font-black text-sm text-[#7d6254] dark:text-amber-300 pt-1.5 border-t border-[#b9a496]/30">
                            <span>Tổng cộng:</span>
                            <span>{order.total.toLocaleString('vi-VN')} VND</span>
                          </div>
                          {order.pointsEarned ? (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1 pt-1">
                              <Sparkles size={12} />
                              <span>
                                {order.paymentStatus === 'Đã thanh toán'
                                  ? `Đã tích lũy +${order.pointsEarned} điểm hội viên`
                                  : `Tích lũy dự kiến +${order.pointsEarned} điểm khi thanh toán`}
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {/* Audit History Timeline */}
                        <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 space-y-2 text-xs">
                          <h4 className="font-bold text-[11px] uppercase tracking-wider text-stone-500">
                            Nhật ký xử lý đơn thời gian thực:
                          </h4>
                          <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            {order.history.map((h) => (
                              <div
                                key={h.id}
                                className="flex items-start gap-2 text-[11px] border-l-2 border-[#7d6254] pl-2"
                              >
                                <span className="font-mono font-bold text-[#7d6254] dark:text-amber-300 shrink-0">
                                  {h.timestamp}
                                </span>
                                <div>
                                  <span className="font-bold text-stone-800 dark:text-stone-100">
                                    {h.toStatus}
                                  </span>
                                  <span className="text-stone-500 ml-1">
                                    ({h.performer}){h.reason ? ` — ${h.reason}` : ''}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Non-Cash Payment Modal for unpaid tracked order (QR / Card / E-Wallet only) */}
      {payingOrder && (
        <>
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white dark:bg-[#382f2a] rounded-2xl p-5 shadow-2xl border border-[#b9a496]/50 space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-[#b9a496]/40 pb-3">
                <div>
                  <h3 className="font-mont font-bold text-sm text-[#4a382d] dark:text-[#efe4da]">
                    Thanh toán đơn hàng #{payingOrder.id}
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5 flex items-center gap-1">
                    <Lock size={11} className="shrink-0" />
                    Thanh toán online không tiền mặt (Tiền mặt vui lòng liên hệ Thu ngân)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayingOrder(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#f6eee6] dark:bg-stone-900/60 flex items-center justify-between">
                <span className="font-semibold text-stone-600 dark:text-stone-300">Tổng cần thanh toán:</span>
                <span className="font-mono tabular-nums font-black text-base text-[#4f7d5c] dark:text-emerald-300">
                  {payingOrder.total.toLocaleString('vi-VN')} VND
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
                  const isSelected = trackPayMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTrackPayMethod(opt.id);
                        setTrackPayError(null);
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
                paymentMethod={trackPayMethod}
                totalAmount={payingOrder.total}
                state={trackPayState}
                onChange={setTrackPayState}
                disabled={currentShift.isClosed}
                onOpenQr={(provider) => {
                  setTrackQrProvider(provider);
                  setShowTrackQrModal(true);
                }}
              />

              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                <AlertCircle size={13} className="shrink-0 mt-0.5 text-amber-600" />
                <span>Nếu quý khách muốn thanh toán bằng <strong>Tiền mặt</strong>, vui lòng liên hệ trực tiếp <strong>Thu ngân</strong> tại quầy.</span>
              </div>

              {trackPayError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-300 text-red-700 font-bold flex items-center gap-1.5">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{trackPayError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#b9a496]/30">
                <button
                  type="button"
                  onClick={() => setPayingOrder(null)}
                  className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 font-bold"
                >
                  Đóng
                </button>
                {trackPayMethod === 'Thẻ ngân hàng' && (
                  <button
                    type="button"
                    disabled={currentShift.isClosed}
                    onClick={() => {
                      if (!trackPayState.cardPosApproved) {
                        setTrackPayError('Vui lòng bấm "Kết nối máy POS & Xác nhận quẹt thẻ" trước khi xác nhận.');
                        return;
                      }
                      handleConfirmNonCashPaymentForOrder('Thẻ ngân hàng');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#4f7d5c] hover:bg-[#3f6749] text-white font-bold shadow-xs"
                  >
                    Xác nhận đã thanh toán thẻ
                  </button>
                )}
              </div>
            </div>
          </div>

          <VietQRPaymentModal
            isOpen={showTrackQrModal}
            amount={payingOrder.total}
            orderReference={payingOrder.id}
            tableLabel={
              payingOrder.type === 'Tại bàn'
                ? `Bàn ${payingOrder.tableNumber}`
                : 'Đóng gói Mang đi'
            }
            branchName={
              branches.find((b) => b.id === payingOrder.branchId)?.name || 'NOPITA Coffee'
            }
            itemCount={payingOrder.lines.reduce((s, l) => s + l.quantity, 0)}
            paymentTitle={
              trackQrProvider === 'VietQR'
                ? 'MÃ VIETQR THANH TOÁN ĐƠN HÀNG'
                : `MÃ QR VÍ ĐIỆN TỬ ${trackQrProvider.toUpperCase()}`
            }
            paymentSubtitle={
              trackQrProvider === 'VietQR'
                ? 'Quét mã VietQR bằng ứng dụng Ngân hàng (Napas 247)'
                : `Quét mã bằng ứng dụng ${trackQrProvider} để thanh toán ngay`
            }
            providerBadge={trackQrProvider.toUpperCase()}
            onConfirmPaid={() =>
              handleConfirmNonCashPaymentForOrder(
                trackQrProvider === 'VietQR' ? 'Chuyển khoản / QR' : `Ví điện tử (${trackQrProvider})`
              )
            }
            onClose={() => setShowTrackQrModal(false)}
          />
        </>
      )}
    </div>
  );
};
