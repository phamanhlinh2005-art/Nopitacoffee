import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store';
import { Order, CupSize, Product } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ChefHat,
  Flame,
  BookOpen,
  Lock,
  WifiOff,
  RefreshCw,
  BellRing,
  CheckSquare,
  Square,
  X,
  Calendar,
} from 'lucide-react';
import {
  getOrderBranchId,
  getLocalDateISOToday,
  formatISODateVN,
  getOrderDateISO,
} from '../utils/revenueAnalytics';

/** Tính thời điểm tạo đơn (ms) từ createdAtMs hoặc chuỗi HH:mm trong ngày */
function getOrderCreatedTimestampMs(order: Order, fallbackNowMs: number): number {
  if (typeof order.createdAtMs === 'number' && Number.isFinite(order.createdAtMs)) {
    return order.createdAtMs;
  }
  const match = (order.createdAt || '').match(/(\d{1,2}):(\d{2})/);
  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const d = new Date(fallbackNowMs);
    d.setHours(hours, minutes, 0, 0);
    const parsedMs = d.getTime();
    if (parsedMs <= fallbackNowMs) return parsedMs;
    // Nếu giờ parsed lớn hơn hiện tại (VD: đơn tạo từ hôm qua), lùi lại 1 ngày hoặc dùng 0s
    return Math.max(0, fallbackNowMs - 60_000);
  }
  return fallbackNowMs;
}

/** Sắp xếp hàng đợi FIFO: đơn đến trước (thời gian tạo nhỏ hơn) luôn đứng trước */
function compareOrdersFifo(a: Order, b: Order, fallbackNowMs: number): number {
  const timeA = getOrderCreatedTimestampMs(a, fallbackNowMs);
  const timeB = getOrderCreatedTimestampMs(b, fallbackNowMs);
  if (timeA !== timeB) return timeA - timeB;
  return a.id.localeCompare(b.id, undefined, { numeric: true });
}

function formatElapsedDuration(elapsedSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(elapsedSeconds));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}g ${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

const SHORTAGE_PRESET_NOTES = [
  'Sắp hết tại quầy bar, cần bổ sung gấp',
  'Đã hết sạch tại quầy pha chế',
  'Lô đang dùng có dấu hiệu hỏng / cận date',
  'Nhu cầu tăng đột biến, cần xuất thêm từ kho',
];

export const KDSScreen: React.FC = () => {
  const {
    orders,
    products,
    recipes,
    ingredients,
    lots,
    giuRecords,
    activeBranchId,
    systemConfig,
    getAvailableStock,
    getProductMaxQty,
    startBrewingOrder,
    completeBrewingOrder,
    toggleOrderLineDone,
    reportIngredientShortage,
    acknowledgeKdsCancelAlert,
    syncFromStorage,
    pendingNav,
    clearPendingNav,
    roles,
    hasPermission,
  } = useAppStore();
  void lots;
  void giuRecords;
  void roles;

  const canViewKds = hasPermission('kds.view');
  const canBrewKds = hasPermission('kds.brew');
  const canViewRecipes = hasPermission('recipe.view');

  const allowedModes = useMemo(() => {
    const list: ('columns' | 'batch' | 'recipes')[] = [];
    if (canViewKds) {
      list.push('columns', 'batch');
    }
    if (canViewRecipes) {
      list.push('recipes');
    }
    return list;
  }, [canViewKds, canViewRecipes]);

  const [viewMode, setViewMode] = useState<'columns' | 'batch' | 'recipes'>(() =>
    canViewKds ? 'columns' : 'recipes'
  );
  useEffect(() => {
    if (allowedModes.length > 0 && !allowedModes.includes(viewMode)) {
      setViewMode(allowedModes[0]);
    }
  }, [allowedModes, viewMode]);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, CupSize>>({});
  const [kdsFeedback, setKdsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const todayISO = getLocalDateISOToday();
  const [finishedDateFilter, setFinishedDateFilter] = useState<string>(todayISO);

  // UC-05: Đồng hồ đếm thời gian chờ live (cập nhật mỗi giây)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // UC-05: Cảnh báo mất kết nối mạng & tự động đồng bộ lại khi online
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleOnline = () => {
      setIsOnline(true);
      syncFromStorage();
      const nowStr = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastSyncedAt(nowStr);
      setKdsFeedback({
        type: 'ok',
        text: `Đã khôi phục kết nối mạng lúc ${nowStr} và đồng bộ lại trạng thái pha chế từ hệ thống!`,
      });
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [syncFromStorage]);

  // UC-05: Modal báo thiếu nguyên liệu
  const [showShortageModal, setShowShortageModal] = useState(false);
  const [shortageIngId, setShortageIngId] = useState<string>(ingredients[0]?.id || '');
  const [shortageNote, setShortageNote] = useState<string>(SHORTAGE_PRESET_NOTES[0]);

  const openShortageModal = (preselectIngId?: string, contextProductName?: string) => {
    const targetId = preselectIngId || ingredients[0]?.id || '';
    setShortageIngId(targetId);
    setShortageNote(
      contextProductName
        ? `Thiếu nguyên liệu pha chế món ${contextProductName}, cần bổ sung gấp tại quầy bar`
        : SHORTAGE_PRESET_NOTES[0]
    );
    setShowShortageModal(true);
  };

  const handleSubmitShortage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortageIngId) return;
    const res = reportIngredientShortage(shortageIngId, shortageNote);
    if (!res.success) {
      setKdsFeedback({ type: 'err', text: res.error || 'Không thể gửi báo thiếu nguyên liệu.' });
      return;
    }
    const ing = ingredients.find((i) => i.id === shortageIngId);
    setShowShortageModal(false);
    setKdsFeedback({
      type: 'ok',
      text: `Đã gửi cảnh báo khẩn thiếu "${ing?.name || shortageIngId}" tới Cửa hàng trưởng và Nhân viên kho!`,
    });
  };

  useEffect(() => {
    if (!pendingNav) return;
    const validViews = ['columns', 'batch', 'recipes'] as const;
    if (validViews.includes(pendingNav.tab as any)) {
      setViewMode(pendingNav.tab as (typeof validViews)[number]);
    }
    clearPendingNav();
  }, [pendingNav, clearPendingNav]);

  // Filter orders strictly for active branch in KDS & sort strictly FIFO (đến trước được phục vụ trước)
  const branchOrders = orders.filter((o) => getOrderBranchId(o) === activeBranchId);
  const newOrders = branchOrders
    .filter((o) => o.status === 'Mới')
    .sort((a, b) => compareOrdersFifo(a, b, nowMs));
  const brewingOrders = branchOrders
    .filter((o) => o.status === 'Đang pha chế')
    .sort((a, b) => compareOrdersFifo(a, b, nowMs));
  const allFinishedBranchOrders = useMemo(() => {
    return branchOrders
      .filter((o) => o.status === 'Sẵn sàng' || o.status === 'Hoàn tất')
      .sort((a, b) => {
        const dateA = getOrderDateISO(a);
        const dateB = getOrderDateISO(b);
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        const timeA = a.completedAtMs ?? getOrderCreatedTimestampMs(a, nowMs);
        const timeB = b.completedAtMs ?? getOrderCreatedTimestampMs(b, nowMs);
        if (timeA !== timeB) return timeB - timeA;
        return b.id.localeCompare(a.id, undefined, { numeric: true });
      });
  }, [branchOrders, nowMs]);

  const finishedToday = useMemo(() => {
    if (finishedDateFilter === 'ALL') return allFinishedBranchOrders;
    return allFinishedBranchOrders.filter((o) => getOrderDateISO(o) === finishedDateFilter);
  }, [allFinishedBranchOrders, finishedDateFilter]);

  const finishedGroupedByDate = useMemo(() => {
    const groups: { dateISO: string; label: string; orders: Order[] }[] = [];
    const map = new Map<string, Order[]>();
    finishedToday.forEach((order) => {
      const dateISO = getOrderDateISO(order);
      if (!map.has(dateISO)) map.set(dateISO, []);
      map.get(dateISO)!.push(order);
    });
    Array.from(map.entries())
      .sort(([dA], [dB]) => dB.localeCompare(dA))
      .forEach(([dateISO, list]) => {
        const label =
          dateISO === todayISO
            ? `Hôm nay (${formatISODateVN(dateISO)})`
            : formatISODateVN(dateISO);
        groups.push({ dateISO, label, orders: list });
      });
    return groups;
  }, [finishedToday, todayISO]);

  // Canceled orders alert banner
  const canceledActive = branchOrders.filter((o) => o.status === 'Đã hủy' && o.isAlertOnKDS);

  // Thống kê SLA quá hạn (> slaCriticalMinutes) trên các đơn đang chờ/pha
  const slaWarnMin = systemConfig?.slaWarningMinutes ?? 5;
  const slaCritMin = systemConfig?.slaCriticalMinutes ?? 10;
  const overdueSlaCount = useMemo(() => {
    return [...newOrders, ...brewingOrders].filter((o) => {
      const elapsedMin = (nowMs - getOrderCreatedTimestampMs(o, nowMs)) / 60_000;
      return elapsedMin > slaCritMin;
    }).length;
  }, [newOrders, brewingOrders, nowMs, slaCritMin]);

  const isDrinkItem = (productId: string, productName?: string) => {
    const prod = products.find((p) => p.id === productId);
    if (prod) return prod.hasOptions && prod.category !== 'Bánh';
    return !/^(bánh|croissant|tiramisu|cheesecake|brownie|mousse)/i.test(productName || '');
  };

  // Grouping for Batch Brewing (gom món theo mẻ)
  const batchMap: Record<
    string,
    {
      name: string;
      size: string;
      sugar: number;
      ice: number;
      isDrink: boolean;
      count: number;
      orderIds: string[];
    }
  > = {};
  [...newOrders, ...brewingOrders].forEach((order) => {
    order.lines.forEach((line) => {
      if (line.status === 'Xong') return;
      const isDrink = isDrinkItem(line.productId, line.productName);
      const key = isDrink
        ? `${line.productName}|${line.size}|${line.sugar}|${line.ice}`
        : `${line.productName}|pastry`;
      if (!batchMap[key]) {
        batchMap[key] = {
          name: line.productName,
          size: line.size,
          sugar: line.sugar,
          ice: line.ice,
          isDrink,
          count: 0,
          orderIds: [],
        };
      }
      batchMap[key].count += line.quantity;
      if (!batchMap[key].orderIds.includes(order.id)) {
        batchMap[key].orderIds.push(order.id);
      }
    });
  });

  const batches = Object.values(batchMap);

  return (
    <div className="h-full flex flex-col p-4 space-y-4">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#382f2a] p-3 rounded-xl border border-[#b9a496]/40 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <ChefHat className="text-[#7d6254] shrink-0" size={24} />
          <h2 className="text-lg font-mont font-bold whitespace-nowrap">Màn hình điều phối pha chế (KDS)</h2>
          {overdueSlaCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold animate-pulse inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              <AlertTriangle size={12} className="shrink-0" /> {overdueSlaCount} đơn quá SLA (&gt;{slaCritMin}p)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-0.5">
          <button
            type="button"
            onClick={() => openShortageModal()}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition"
          >
            <BellRing size={14} className="shrink-0" />
            <span>Báo thiếu nguyên liệu</span>
          </button>

          <div className="flex items-center gap-1 bg-[#f6eee6] dark:bg-[#44382f] p-1 rounded-lg text-xs font-bold shrink-0">
            {canViewKds && (
              <>
                <button
                  onClick={() => setViewMode('columns')}
                  className={`px-3 py-1.5 rounded-md transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    viewMode === 'columns'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Layers size={14} className="shrink-0" />
                  <span>Theo cột tiến trình</span>
                </button>
                <button
                  onClick={() => setViewMode('batch')}
                  className={`px-3 py-1.5 rounded-md transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    viewMode === 'batch'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Flame size={14} className="shrink-0" />
                  <span>Gom theo mẻ ({batches.length} loại)</span>
                </button>
              </>
            )}
            {canViewRecipes && (
              <button
                onClick={() => setViewMode('recipes')}
                className={`px-3 py-1.5 rounded-md transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                  viewMode === 'recipes'
                    ? 'bg-[#7d6254] text-white shadow-xs'
                    : 'hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <BookOpen size={14} className="shrink-0" />
                <span>Công thức &amp; Định mức</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* UC-05: Offline Connection Warning Banner */}
      {!isOnline && (
        <div className="p-3 bg-amber-600 text-white rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 border border-amber-700">
          <div className="flex items-center gap-2.5">
            <WifiOff size={20} className="shrink-0 animate-pulse" />
            <div>
              <p className="font-mont font-bold text-sm">
                MẤT KẾT NỐI MẠNG — Màn hình KDS đang chạy chế độ ngoại tuyến!
              </p>
              <p className="text-xs opacity-95">
                Đơn hàng mới từ Thu ngân/Phục vụ có thể chưa đồng bộ về máy này (đồng bộ gần nhất lúc {lastSyncedAt}). Hệ thống sẽ tự động đồng bộ lại ngay khi có mạng.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              syncFromStorage();
              setLastSyncedAt(
                new Date().toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              );
            }}
            className="px-3 py-1.5 rounded-lg bg-white text-amber-800 hover:bg-amber-50 font-bold text-xs shadow-xs flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw size={13} /> Thử đồng bộ lại
          </button>
        </div>
      )}

      {kdsFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${
            kdsFeedback.type === 'ok'
              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
              : 'bg-red-100 text-red-900 border border-red-300'
          }`}
        >
          <span>{kdsFeedback.text}</span>
          <button onClick={() => setKdsFeedback(null)}>✕</button>
        </div>
      )}

      {/* Canceled orders warning banner */}
      {canceledActive.length > 0 && (
        <div className="p-3 bg-red-600 text-white rounded-xl shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={22} className="shrink-0 animate-pulse" />
            <div>
              <p className="font-mont font-bold text-sm">
                CẢNH BÁO DỪNG PHA CHẾ: Đơn {canceledActive.map((o) => o.id).join(', ')} đã bị hủy!
              </p>
              <p className="text-xs opacity-90">
                Vui lòng không tiếp tục pha chế các món trong đơn này. Nguyên liệu đã giữ đã được xử lý hoàn lại.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              acknowledgeKdsCancelAlert();
              setKdsFeedback({
                type: 'ok',
                text: `Đã xác nhận dừng pha chế ${canceledActive.length} đơn hủy.`,
              });
            }}
            className="px-3 py-1.5 rounded-lg bg-white text-red-700 hover:bg-red-50 font-bold text-xs shadow-sm transition shrink-0"
          >
            Đã xác nhận dừng pha
          </button>
        </div>
      )}

      {/* Mode View: No permission fallback */}
      {allowedModes.length === 0 ? (
        <div className="bg-white dark:bg-[#382f2a] rounded-2xl p-12 text-center border border-[#b9a496]/40 space-y-2">
          <Lock size={28} className="mx-auto text-stone-400" />
          <h3 className="font-mont font-bold text-base">
            Tài khoản chưa được cấp quyền truy cập màn hình Pha chế (KDS)
          </h3>
          <p className="text-xs text-stone-500">
            Vui lòng liên hệ Quản trị viên để kích hoạt quyền trong Ma trận Phân quyền (RBAC).
          </p>
        </div>
      ) : viewMode === 'recipes' && canViewRecipes ? (
        <div className="flex-1 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recipes.map((rcp) => {
              const prod = products.find((p) => p.id === rcp.productId);
              if (!prod) return null;

              const currentSize: CupSize = selectedSizes[rcp.productId] || 'M';
              const itemsToShow = rcp.recipesBySize[currentSize] || rcp.recipesBySize.M || [];
              const availableSizes = (['S', 'M', 'L'] as CupSize[]).filter(
                (sz) => rcp.recipesBySize[sz] && rcp.recipesBySize[sz]!.length > 0
              );
              const maxInfo = getProductMaxQty(prod.id, currentSize, []);
              const limitingIngId =
                maxInfo.limitingIngredientId || itemsToShow[0]?.ingredientId || ingredients[0]?.id;

              return (
                <div
                  key={rcp.productId}
                  className="bg-white dark:bg-[#382f2a] p-4 rounded-xl border border-[#b9a496]/50 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2 border-b border-[#b9a496]/20 pb-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-mont font-bold text-sm">{prod.name}</h3>
                          {!prod.isActive ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300">
                              Tạm ngừng
                            </span>
                          ) : maxInfo.maxQty <= 0 ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                              Hết nguyên liệu
                            </span>
                          ) : maxInfo.maxQty <= 5 ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Làm được {maxInfo.maxQty}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Làm được {maxInfo.maxQty}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-gray-500">
                          {prod.hasOptions && prod.category !== 'Bánh'
                            ? `${prod.code} · Định mức Size ${currentSize}`
                            : `${prod.code} · Định mức chuẩn`}
                        </span>
                      </div>
                      {prod.hasOptions && prod.category !== 'Bánh' && (
                        <div className="flex items-center gap-1 shrink-0">
                          {(availableSizes.length > 0 ? availableSizes : (['M'] as CupSize[])).map((sz) => (
                            <button
                              key={sz}
                              onClick={() =>
                                setSelectedSizes((prev) => ({ ...prev, [rcp.productId]: sz }))
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-bold transition ${
                                currentSize === sz
                                  ? 'bg-[#7d6254] text-white'
                                  : 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              Size {sz}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {itemsToShow.map((item, idx) => {
                        const ing = ingredients.find((i) => i.id === item.ingredientId);
                        const avail = getAvailableStock(item.ingredientId);
                        const isNotEnough = avail < item.quantity;
                        const isLowStock = ing ? avail < ing.minStock : false;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 py-1 px-2 rounded bg-[#f6eee6]/50 dark:bg-black/20"
                          >
                            <div className="min-w-0">
                              <div className="font-medium truncate">{ing?.name || item.ingredientId}</div>
                              <div
                                className={`text-[10px] font-mono font-semibold ${
                                  isNotEnough
                                    ? 'text-red-600 dark:text-red-400'
                                    : isLowStock
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                Khả dụng: {avail.toLocaleString('vi-VN')} {ing?.unit}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-[#7d6254] shrink-0">
                              {item.quantity} {ing?.unit}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#b9a496]/20 flex justify-end">
                    <button
                      type="button"
                      onClick={() => openShortageModal(limitingIngId, prod.name)}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-300/70 text-[11px] font-bold flex items-center gap-1 transition"
                    >
                      <BellRing size={12} /> Báo thiếu nguyên liệu
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === 'batch' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 overflow-y-auto">
          {batches.length === 0 ? (
            <div className="col-span-full py-16 text-center text-gray-500 bg-white dark:bg-[#382f2a] rounded-xl border border-dashed border-[#b9a496]">
              Hiện không có món nào đang chờ pha chế.
            </div>
          ) : (
            batches.map((batch, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-[#382f2a] p-4 rounded-xl border-2 border-[#7d6254] shadow-md flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#7d6254] text-white font-bold">
                      {batch.isDrink ? `Size ${batch.size}` : 'Bánh ngọt'}
                    </span>
                    <span className="text-2xl font-mont font-black text-[#7d6254]">
                      x{batch.count}
                    </span>
                  </div>
                  <h3 className="font-mont font-bold text-base">{batch.name}</h3>
                  {batch.isDrink && (
                    <p className="text-xs text-gray-500">
                      {batch.sugar}% đường · {batch.ice}% đá
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-[#b9a496]/20">
                  <p className="text-[11px] text-gray-500">
                    Thuộc các đơn: <span className="font-bold text-[#7d6254]">{batch.orderIds.join(', ')}</span>
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Mode View: 3 Columns with Framer Motion Layout Animation */
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 min-h-0">
          {/* Column 1: MỚI */}
          <div className="min-w-0 bg-[#f6eee6]/60 dark:bg-[#382f2a]/60 rounded-xl p-3 flex flex-col border border-[#b9a496]/40">
            <div className="flex flex-wrap items-center justify-between pb-2 mb-2 border-b border-[#b9a496]/30 gap-2">
              <span className="font-mont font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                Mới tiếp nhận ({newOrders.length})
              </span>
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                FIFO · Đến trước pha trước
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              <AnimatePresence>
                {newOrders.map((order, idx) => (
                  <KdsCard
                    key={order.id}
                    order={order}
                    products={products}
                    queuePosition={idx + 1}
                    isNextInQueue={idx === 0}
                    nowMs={nowMs}
                    slaWarningMinutes={slaWarnMin}
                    slaCriticalMinutes={slaCritMin}
                    actionLabel={
                      canBrewKds
                        ? idx === 0
                          ? 'Bắt đầu pha (Đơn đến trước #1)'
                          : `Bắt đầu pha (#${idx + 1})`
                        : undefined
                    }
                    actionColor="bg-[#7d6254] hover:bg-[#684f42]"
                    onAction={
                      canBrewKds
                        ? () => {
                            const res = startBrewingOrder(order.id);
                            if (!res.success && res.error) {
                              setKdsFeedback({ type: 'err', text: res.error });
                            }
                          }
                        : undefined
                    }
                  />
                ))}
              </AnimatePresence>
              {newOrders.length === 0 && (
                <p className="text-xs text-center text-gray-400 py-8">Chưa có đơn mới</p>
              )}
            </div>
          </div>

          {/* Column 2: ĐANG PHA CHẾ */}
          <div className="min-w-0 bg-[#f6eee6]/60 dark:bg-[#382f2a]/60 rounded-xl p-3 flex flex-col border border-[#b9a496]/40">
            <div className="flex flex-wrap items-center justify-between pb-2 mb-2 border-b border-[#b9a496]/30 gap-2">
              <span className="font-mont font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping shrink-0" />
                Đang pha chế ({brewingOrders.length})
              </span>
              <span className="text-xs text-amber-700 font-bold whitespace-nowrap shrink-0">
                Xếp FIFO · Tick món / Xong đơn
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              <AnimatePresence>
                {brewingOrders.map((order, idx) => (
                  <KdsCard
                    key={order.id}
                    order={order}
                    products={products}
                    queuePosition={idx + 1}
                    nowMs={nowMs}
                    slaWarningMinutes={slaWarnMin}
                    slaCriticalMinutes={slaCritMin}
                    allowLineToggle={canBrewKds}
                    onToggleLine={
                      canBrewKds
                        ? (lineId) => {
                            const res = toggleOrderLineDone(order.id, lineId);
                            if (!res.success && res.error) {
                              setKdsFeedback({ type: 'err', text: res.error });
                            } else if (res.autoCompleted) {
                              setKdsFeedback({
                                type: 'ok',
                                text: `Đã hoàn thành toàn bộ món của đơn ${order.id}! Tự động chuyển Sẵn sàng & trừ kho FEFO.`,
                              });
                            }
                          }
                        : undefined
                    }
                    actionLabel={canBrewKds ? 'Xong toàn bộ đơn (Trừ thực tế & Nhả giữ)' : undefined}
                    actionColor="bg-[#4f7d5c] hover:bg-[#3f6749]"
                    onAction={
                      canBrewKds
                        ? () => {
                            const res = completeBrewingOrder(order.id);
                            if (!res.success && res.error) {
                              setKdsFeedback({ type: 'err', text: res.error });
                            } else {
                              setKdsFeedback({
                                type: 'ok',
                                text: `Đã hoàn tất pha chế đơn ${order.id} và tự động trừ kho FEFO.`,
                              });
                            }
                          }
                        : undefined
                    }
                  />
                ))}
              </AnimatePresence>
              {brewingOrders.length === 0 && (
                <p className="text-xs text-center text-gray-400 py-8">Không có đơn đang pha</p>
              )}
            </div>
          </div>

          {/* Column 3: SẴN SÀNG & HOÀN TẤT (HIỂN THỊ THEO NGÀY) */}
          <div className="min-w-0 bg-[#f6eee6]/60 dark:bg-[#382f2a]/60 rounded-xl p-3 flex flex-col border border-[#b9a496]/40">
            <div className="pb-2 mb-2 border-b border-[#b9a496]/30 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mont font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4f7d5c] shrink-0" />
                  Sẵn sàng / Đã trả ({finishedToday.length})
                </span>
                <span className="text-xs text-gray-500 whitespace-nowrap shrink-0">Đã chốt trừ kho</span>
              </div>

              {/* Bộ lọc hiển thị theo ngày */}
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full no-scrollbar">
                <button
                  type="button"
                  onClick={() => setFinishedDateFilter(todayISO)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                    finishedDateFilter === todayISO
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'bg-white dark:bg-[#2b2420] text-stone-600 dark:text-stone-300 border border-[#b9a496]/40 hover:bg-stone-100'
                  }`}
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setFinishedDateFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition ${
                    finishedDateFilter === 'ALL'
                      ? 'bg-[#7d6254] text-white shadow-xs'
                      : 'bg-white dark:bg-[#2b2420] text-stone-600 dark:text-stone-300 border border-[#b9a496]/40 hover:bg-stone-100'
                  }`}
                >
                  Tất cả ({allFinishedBranchOrders.length})
                </button>
                <label className="inline-flex items-center gap-1 bg-white dark:bg-[#2b2420] border border-[#b9a496]/50 rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold text-stone-700 dark:text-stone-200 whitespace-nowrap shrink-0 ml-auto">
                  <Calendar size={12} className="text-[#7d6254] shrink-0" />
                  <input
                    type="date"
                    value={finishedDateFilter === 'ALL' ? '' : finishedDateFilter}
                    onChange={(e) => setFinishedDateFilter(e.target.value || 'ALL')}
                    className="bg-transparent outline-none text-[11px] font-mono cursor-pointer"
                    title="Chọn ngày muốn xem đơn sẵn sàng / đã trả"
                  />
                </label>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {finishedGroupedByDate.length === 0 ? (
                <div className="text-xs text-center text-gray-400 py-8 space-y-2">
                  <p>
                    {finishedDateFilter === 'ALL'
                      ? 'Chưa có đơn sẵn sàng / đã trả nào'
                      : `Không có đơn sẵn sàng / đã trả trong ngày ${formatISODateVN(finishedDateFilter)}`}
                  </p>
                  {finishedDateFilter !== 'ALL' && allFinishedBranchOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFinishedDateFilter('ALL')}
                      className="px-3 py-1 rounded-lg bg-white border border-[#b9a496]/50 text-[#7d6254] font-bold text-[11px] hover:bg-stone-50 whitespace-nowrap"
                    >
                      Xem tất cả ({allFinishedBranchOrders.length} đơn)
                    </button>
                  )}
                </div>
              ) : (
                finishedGroupedByDate.map((group) => (
                  <div key={group.dateISO} className="space-y-2">
                    <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#efe5dc]/95 dark:bg-[#2b2420]/95 border border-[#b9a496]/40 text-[11px] font-bold text-[#7d6254] dark:text-amber-200 backdrop-blur-xs">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Calendar size={12} className="shrink-0" />
                        <span>{group.label}</span>
                      </span>
                      <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/30 text-[10px] whitespace-nowrap shrink-0">
                        {group.orders.length} đơn
                      </span>
                    </div>
                    <AnimatePresence>
                      {group.orders.map((order) => (
                        <KdsCard key={order.id} order={order} products={products} isCompleted />
                      ))}
                    </AnimatePresence>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Báo thiếu nguyên liệu (UC-05) */}
      {showShortageModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowShortageModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#382f2a] rounded-2xl max-w-md w-full p-5 border border-[#b9a496]/50 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#b9a496]/30 pb-3">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <BellRing size={20} />
                <h3 className="font-mont font-bold text-base">Báo thiếu nguyên liệu khẩn</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShortageModal(false)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitShortage} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold mb-1">Chọn nguyên liệu đang thiếu / sắp hết:</label>
                <select
                  value={shortageIngId}
                  onChange={(e) => setShortageIngId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#b9a496]/60 bg-white dark:bg-[#2b2420] text-xs font-medium"
                  required
                >
                  {ingredients.map((ing) => {
                    const avail = getAvailableStock(ing.id);
                    return (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} — Khả dụng: {avail.toLocaleString('vi-VN')} {ing.unit} (Định mức:{' '}
                        {ing.minStock.toLocaleString('vi-VN')})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">Chọn nhanh tình trạng:</label>
                <div className="flex flex-wrap gap-1.5">
                  {SHORTAGE_PRESET_NOTES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setShortageNote(preset)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                        shortageNote === preset
                          ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-900 dark:text-amber-200'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Ghi chú chi tiết gửi Cửa hàng trưởng &amp; Kho:</label>
                <textarea
                  rows={3}
                  value={shortageNote}
                  onChange={(e) => setShortageNote(e.target.value)}
                  placeholder="Nhập mô tả tình trạng thiếu nguyên liệu..."
                  className="w-full px-3 py-2 rounded-xl border border-[#b9a496]/60 bg-white dark:bg-[#2b2420] text-xs"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowShortageModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow flex items-center gap-1.5"
                >
                  <BellRing size={14} /> Gửi báo thiếu ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface KdsCardProps {
  order: Order;
  queuePosition?: number;
  isNextInQueue?: boolean;
  nowMs?: number;
  slaWarningMinutes?: number;
  slaCriticalMinutes?: number;
  allowLineToggle?: boolean;
  products: Product[];
  onToggleLine?: (lineId: string) => void;
  actionLabel?: string;
  actionColor?: string;
  onAction?: () => void;
  isCompleted?: boolean;
  disabled?: boolean;
}

const KdsCard: React.FC<KdsCardProps> = ({
  order,
  products,
  queuePosition,
  isNextInQueue = false,
  nowMs,
  slaWarningMinutes = 5,
  slaCriticalMinutes = 10,
  allowLineToggle = false,
  onToggleLine,
  actionLabel,
  actionColor,
  onAction,
  isCompleted = false,
  disabled = false,
}) => {
  const isDrinkLine = (productId: string, productName?: string) => {
    const prod = products.find((p) => p.id === productId);
    if (prod) return prod.hasOptions && prod.category !== 'Bánh';
    return !/^(bánh|croissant|tiramisu|cheesecake|brownie|mousse)/i.test(productName || '');
  };
  const showSla = !isCompleted && typeof nowMs === 'number';
  const elapsedSeconds = showSla
    ? Math.max(0, Math.floor((nowMs - getOrderCreatedTimestampMs(order, nowMs)) / 1000))
    : 0;
  const elapsedMinutes = elapsedSeconds / 60;

  const slaLevel: 'ok' | 'warn' | 'critical' =
    elapsedMinutes > slaCriticalMinutes
      ? 'critical'
      : elapsedMinutes >= slaWarningMinutes
      ? 'warn'
      : 'ok';

  const doneCount = order.lines.filter((l) => l.status === 'Xong').length;
  const totalLines = order.lines.length;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.25 }}
      className={`bg-white dark:bg-[#382f2a] rounded-xl p-3.5 border shadow-sm space-y-2.5 ${
        isCompleted
          ? 'border-[#4f7d5c]/40 opacity-80'
          : slaLevel === 'critical'
          ? 'border-red-500 ring-2 ring-red-400/50 shadow-md'
          : isNextInQueue
          ? 'border-blue-500 ring-2 ring-blue-300/60 shadow-md'
          : slaLevel === 'warn'
          ? 'border-amber-400 shadow-sm'
          : 'border-[#b9a496]/60 hover:shadow-md'
      }`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-[#b9a496]/20 pb-2">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-1.5">
            {typeof queuePosition === 'number' && (
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  isNextInQueue
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-stone-200 text-stone-700'
                }`}
              >
                #{queuePosition}
                {isNextInQueue ? ' · Ưu tiên pha trước' : ''}
              </span>
            )}
            <span className="font-mont font-extrabold text-base text-[#7d6254] dark:text-[#a58b7c] whitespace-nowrap">
              {order.id}
            </span>
            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-[#f6eee6] dark:bg-[#44382f] whitespace-nowrap shrink-0">
              {order.type === 'Tại bàn' ? `Bàn ${order.tableNumber}` : 'Mang đi'}
            </span>
          </div>
          <div className="text-[10px] font-semibold text-stone-500 dark:text-stone-400 mt-1">
            Đặt lúc {order.createdAt} · {formatISODateVN(getOrderDateISO(order))} · {order.paymentStatus}
          </div>
        </div>

        <div className="text-right shrink-0">
          {showSla ? (
            <div
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-mono tabular-nums font-extrabold whitespace-nowrap shrink-0 ${
                slaLevel === 'critical'
                  ? 'bg-red-600 text-white border-red-700 animate-pulse'
                  : slaLevel === 'warn'
                  ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border-amber-400'
                  : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border-emerald-300'
              }`}
              title={`Thời gian chờ kể từ khi tạo đơn (Cảnh báo ${slaWarningMinutes}p, Quá hạn ${slaCriticalMinutes}p)`}
            >
              <Clock size={12} className="shrink-0" />
              <span>{formatElapsedDuration(elapsedSeconds)}</span>
              {slaLevel === 'critical' && <span className="font-sans text-[10px] ml-0.5 whitespace-nowrap">QUÁ HẠN</span>}
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1 text-[11px] font-mono tabular-nums text-gray-500 whitespace-nowrap">
              <Clock size={12} className="shrink-0" />
              <span>{order.createdAt} · {formatISODateVN(getOrderDateISO(order))}</span>
            </div>
          )}
          <div className="text-[10px] font-semibold text-stone-500 dark:text-stone-300 mt-0.5">
            {order.paymentMethod}
          </div>
        </div>
      </div>

      {/* Tiến độ hoàn thành từng món lẻ (khi đang pha) */}
      {allowLineToggle && totalLines > 0 && (
        <div className="flex items-center justify-between gap-2 text-[11px] bg-stone-50 dark:bg-black/20 px-2.5 py-1.5 rounded-lg">
          <span className="font-semibold text-stone-600 dark:text-stone-300">
            Tiến độ từng món: <strong className="text-[#4f7d5c]">{doneCount}/{totalLines}</strong> xong
          </span>
          <div className="w-20 h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
            <div
              className="h-full bg-[#4f7d5c] transition-all"
              style={{ width: `${Math.round((doneCount / totalLines) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Item lines */}
      <div className="space-y-1.5 text-xs">
        {order.lines.map((line, idx) => {
          const isLineDone = line.status === 'Xong';
          return (
            <div
              key={line.id || idx}
              onClick={allowLineToggle && onToggleLine ? () => onToggleLine(line.id) : undefined}
              className={`flex items-start justify-between gap-2 p-1.5 rounded-lg transition ${
                allowLineToggle
                  ? isLineDone
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer'
                    : 'hover:bg-stone-50 dark:hover:bg-white/5 border border-transparent hover:border-[#b9a496]/40 cursor-pointer'
                  : ''
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {allowLineToggle && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLine?.(line.id);
                    }}
                    className={`mt-0.5 shrink-0 transition ${
                      isLineDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-400 hover:text-[#7d6254]'
                    }`}
                    title={isLineDone ? 'Bỏ đánh dấu xong món này' : 'Đánh dấu hoàn thành món này'}
                  >
                    {isLineDone ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                )}
                <div className="min-w-0">
                  <p
                    className={`font-bold flex items-center gap-1.5 flex-wrap ${
                      isLineDone && allowLineToggle ? 'line-through text-stone-400 dark:text-stone-500' : ''
                    }`}
                  >
                    <span>
                      <span className="text-[#7d6254] font-black mr-1">{line.quantity}x</span>
                      {line.productName}
                    </span>
                      {(line.status === 'Chờ pha' || line.status === 'Chờ') &&
                      order.status === 'Đang pha chế' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 no-underline whitespace-nowrap shrink-0">
                          Món gọi thêm
                        </span>
                      )}
                    {isLineDone && allowLineToggle && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 no-underline whitespace-nowrap shrink-0">
                        ✓ Xong
                      </span>
                    )}
                  </p>
                  {isDrinkLine(line.productId, line.productName) && (
                    <p className="text-[11px] text-gray-500">
                      Size {line.size} · {line.sugar}% đường · {line.ice}% đá
                    </p>
                  )}
                  {line.toppings && line.toppings.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {line.toppings.map((tp) => (
                        <span
                          key={tp}
                          className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-300/60 text-[10px] font-bold whitespace-nowrap shrink-0"
                        >
                          + {tp}
                        </span>
                      ))}
                    </div>
                  )}
                  {line.note && (
                    <p className="text-[11px] text-[#7d6254] italic font-medium mt-0.5 break-words">
                      Ý kiến món: {line.note}
                    </p>
                  )}
                </div>
              </div>
              <span className="font-semibold font-mono tabular-nums text-gray-600 dark:text-gray-300 whitespace-nowrap shrink-0">
                {(line.unitPrice * line.quantity).toLocaleString('vi-VN')}
              </span>
            </div>
          );
        })}
      </div>

      {order.customerNote && (
        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 break-words">
          <span className="font-bold">Ý kiến khách hàng:</span> "{order.customerNote}"
        </div>
      )}

      {/* Action button */}
      {!isCompleted && onAction && actionLabel && (
        <button
          disabled={disabled}
          onClick={onAction}
          className={`w-full py-2 px-3 ${actionColor} disabled:bg-stone-400 disabled:cursor-not-allowed text-white font-mont font-bold rounded-lg text-xs transition-all shadow-sm inline-flex items-center justify-center gap-1.5 text-center leading-snug whitespace-normal active:scale-98`}
        >
          {disabled ? <Lock size={14} className="shrink-0" /> : <CheckCircle2 size={15} className="shrink-0" />}
          <span>{actionLabel}</span>
        </button>
      )}

      {isCompleted && (
        <div className="text-[11px] font-bold text-[#4f7d5c] flex flex-wrap items-center justify-between gap-1 pt-1">
          <span className="whitespace-nowrap">✓ {order.status === 'Hoàn tất' ? 'Đã giao cho khách' : 'Món đã sẵn sàng tại quầy'}</span>
          <span className="whitespace-nowrap">
            {order.paymentStatus} ({order.paymentMethod})
          </span>
        </div>
      )}
    </motion.div>
  );
};
