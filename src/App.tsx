import React, { useState, useEffect, useMemo } from 'react';
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  useAppStore,
  isNotificationVisibleForUser,
  isNotificationReadByUser,
  resolveNotificationDestination,
} from './store';
import { ChangePasswordScreen } from './components/ChangePasswordScreen';
import { QRMenuCustomer } from './components/QRMenuCustomer';
import { OrderTrackingScreen } from './components/OrderTrackingScreen';
import { ServerScreen } from './components/ServerScreen';
import { CashierScreen } from './components/CashierScreen';
import { KDSScreen } from './components/KDSScreen';
import { WarehouseScreen } from './components/WarehouseScreen';
import { ManagerDashboard } from './components/ManagerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { ReceiptPrintModal } from './components/ReceiptPrintModal';
import { NopitaLogo } from './components/NopitaLogo';
import {
  LogOut,
  Bell,
  X,
  Building2,
  Check,
  CheckCheck,
  ArrowRight,
  KeyRound,
} from 'lucide-react';

// Protected Employee Portal Shell
function EmployeePortal() {
  const navigate = useNavigate();
  const {
    currentUser,
    sessionExpiresAt,
    logout,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    pruneOldNotifications,
    dismissNotification,
    navigateFromNotification,
    orders,
    currentShift,
    branches,
    activeBranchId,
    setActiveBranchId,
  } = useAppStore();

  const [showNotifications, setShowNotifications] = useState(false);
  const [printReceiptOrderId, setPrintReceiptOrderId] = useState<string | null>(null);

  // Tự động dọn thông báo quá 7 ngày (1 tuần)
  useEffect(() => {
    pruneOldNotifications();
  }, [pruneOldNotifications]);

  // Kiểm tra phiên làm việc (hết hạn sau 8 giờ) ngay khi tải và định kỳ mỗi 60 giây
  useEffect(() => {
    if (!currentUser || !sessionExpiresAt) return;
    const checkExpiry = () => {
      if (Date.now() >= sessionExpiresAt) {
        logout();
        navigate('/', { replace: true });
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 60_000);
    return () => window.clearInterval(timer);
  }, [currentUser, sessionExpiresAt, logout, navigate]);

  const visibleNotifications = useMemo(
    () => notifications.filter((n) => isNotificationVisibleForUser(n, currentUser)),
    [notifications, currentUser]
  );
  const unreadCount = useMemo(
    () => visibleNotifications.filter((n) => !isNotificationReadByUser(n, currentUser)).length,
    [visibleNotifications, currentUser]
  );

  // Route Guard 1: Must be authenticated, otherwise redirect to main storefront
  if (!currentUser) {
    return <Navigate to="/" replace />;
  }

  // Route Guard 2: If mustChangePassword flag is true, force password change screen
  if (currentUser.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  const receiptOrder = orders.find((o) => o.id === printReceiptOrderId);
  const userBranch = branches.find((b) => b.id === currentUser.branchId);
  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];
  const displayBranch = currentUser.role === 'Quản trị viên' ? activeBranch : userBranch || activeBranch;
  const branchShortCode = (displayBranch?.id || 'CG').replace(/^CN-/i, '').toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#f2ebe4] text-[#4a382d] flex flex-col font-sans">
      {/* MINIMAL SINGLE-ROW STAFF HEADER */}
      <header className="sticky top-0 z-40 bg-[#7d6254] text-white shadow-md border-b border-[#685145] print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-3 flex-nowrap">
          {/* Left: Prominent Logo + Brand & Branch Code + Compact Context */}
          <div className="flex items-center gap-3 min-w-0 flex-nowrap">
            <div className="flex items-center gap-3 shrink-0 flex-nowrap">
              <NopitaLogo size={58} className="shadow-lg shrink-0" />
              <div className="leading-tight min-w-0">
                <div className="font-heading font-black text-lg sm:text-xl md:text-2xl tracking-wide leading-none whitespace-nowrap shrink-0 flex items-center gap-1.5">
                  <span>NOPITA COFFEE ({branchShortCode})</span>
                </div>
                <div className="text-xs text-amber-200/95 font-semibold hidden sm:flex items-center gap-2 mt-1 whitespace-nowrap shrink-0">
                  <span className="truncate max-w-[180px]">{displayBranch?.name || 'Chi nhánh Cầu Giấy'}</span>
                  <span className="opacity-50 shrink-0">•</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        currentShift.isClosed ? 'bg-red-300 animate-ping' : 'bg-emerald-300'
                      }`}
                    />
                    {currentShift.isClosed ? 'Chưa mở ca' : `Ca #${currentShift.id} đang mở`}
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Branch Switcher only for Admin */}
            {currentUser.role === 'Quản trị viên' && (
              <div className="hidden lg:flex items-center gap-1.5 bg-white/12 px-2.5 py-1 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap">
                <Building2 size={13} className="text-amber-300 shrink-0" />
                <select
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="bg-transparent text-white font-bold outline-none cursor-pointer text-xs whitespace-nowrap"
                  aria-label="Chọn chi nhánh"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="text-stone-900">
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right: Notification Bell, Staff Name/Role, Change Password & Logout (Same Row) */}
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            {/* Notification Bell (Per-account independent read state) */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 rounded-xl bg-white/12 hover:bg-white/22 transition relative text-white"
                title="Thông báo hệ thống"
              >
                <Bell size={17} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Drawer */}
              {showNotifications && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowNotifications(false)}
                  />
                  <div className="absolute right-0 mt-2 w-88 max-w-[92vw] bg-white text-stone-900 rounded-2xl shadow-2xl border border-stone-200 p-4 space-y-3 z-50">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200">
                      <span className="font-bold text-xs uppercase tracking-wider text-stone-500">
                        Thông báo ({unreadCount > 0 ? `${unreadCount} chưa đọc / ` : ''}{visibleNotifications.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllNotificationsRead()}
                            className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold flex items-center gap-1 transition"
                            title="Đánh dấu tất cả là đã đọc cho tài khoản hiện tại"
                          >
                            <CheckCheck size={12} />
                            <span>Đã đọc tất cả</span>
                          </button>
                        )}
                        <button
                          onClick={() => setShowNotifications(false)}
                          className="text-stone-400 hover:text-stone-700 p-1"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
                      {visibleNotifications.length === 0 ? (
                        <div className="text-center py-6 text-stone-400 text-xs">Không có thông báo mới</div>
                      ) : (
                        visibleNotifications.map((n) => {
                          const isRead = isNotificationReadByUser(n, currentUser);
                          const dest = resolveNotificationDestination(n, currentUser.role);
                          return (
                            <div
                              key={n.id}
                              onClick={() => {
                                if (!isRead) markNotificationRead(n.id);
                                navigateFromNotification(dest);
                                setShowNotifications(false);
                              }}
                              className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 transition cursor-pointer hover:shadow-sm ${
                                isRead
                                  ? 'bg-stone-50 border-stone-200 text-stone-500 opacity-85 hover:opacity-100'
                                  : n.type === 'alert'
                                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100/80'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100/80'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-bold flex items-center gap-1.5">
                                  {!isRead && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                                  <span className="truncate">{n.title}</span>
                                </div>
                                <div className="text-[11px] opacity-85 mt-0.5 leading-snug">{n.message}</div>
                                <div className="text-[9px] opacity-75 mt-1.5 flex items-center justify-between gap-2 flex-wrap">
                                  <span className="flex items-center gap-1.5">
                                    <span>{n.timestamp}</span>
                                    <span>•</span>
                                    <span>{isRead ? 'Đã đọc' : 'Chưa đọc'}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 font-bold text-[#7d6254]">
                                    <span>Mở: {dest.label}</span>
                                    <ArrowRight size={10} />
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-col items-center gap-1 shrink-0">
                                {!isRead && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markNotificationRead(n.id);
                                    }}
                                    className="text-emerald-600 hover:text-emerald-800 p-1 rounded hover:bg-emerald-100/70"
                                    title="Đánh dấu đã đọc"
                                  >
                                    <Check size={13} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    dismissNotification(n.id);
                                  }}
                                  className="text-stone-400 hover:text-stone-700 p-1"
                                  title="Ẩn thông báo này"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                    <div className="pt-1.5 border-t border-stone-200 text-[10px] text-stone-400 text-center">
                      Trạng thái đã đọc lưu riêng theo tài khoản • Tự dọn sau 7 ngày
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Staff Info, Proactive Change Password & Logout */}
            <div className="flex items-center gap-2 border-l border-white/20 pl-2.5 shrink-0 flex-nowrap">
              <div className="text-right hidden sm:block leading-tight min-w-0">
                <div
                  className="text-xs font-bold truncate max-w-[160px]"
                  title={currentUser.name}
                >
                  {currentUser.name}
                </div>
                <div className="text-[10px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                  {currentUser.role}
                </div>
              </div>
              <button
                onClick={() => navigate('/change-password')}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/24 transition text-white text-xs font-semibold whitespace-nowrap shrink-0"
                title="Đổi mật khẩu tài khoản"
              >
                <KeyRound size={14} className="shrink-0" />
                <span className="hidden md:inline">Đổi mật khẩu</span>
              </button>
              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-red-500/85 transition text-white text-xs font-semibold whitespace-nowrap shrink-0"
                title="Đăng xuất"
              >
                <LogOut size={14} className="shrink-0" />
                <span className="hidden lg:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE: Strictly renders the component for the user's role */}
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto p-4 sm:p-6 print:p-0 print:max-w-none">
        <AnimatePresence mode="wait">
          <motion.div
            key={`role-${currentUser.role}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="w-full min-w-0"
          >
            {currentUser.role === 'Phục vụ' && <ServerScreen />}
            {currentUser.role === 'Thu ngân' && (
              <CashierScreen onPrintReceipt={(id) => setPrintReceiptOrderId(id)} />
            )}
            {currentUser.role === 'Pha chế' && <KDSScreen />}
            {currentUser.role === 'Nhân viên kho' && <WarehouseScreen />}
            {currentUser.role === 'Cửa hàng trưởng' && <ManagerDashboard />}
            {currentUser.role === 'Quản trị viên' && <AdminDashboard />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* FOOTER */}
      <footer className="bg-white/70 border-t border-stone-200 py-3 text-center text-xs text-stone-500 print:hidden">
        <div className="max-w-7xl mx-auto px-4 flex justify-between items-center flex-wrap gap-2">
          <span>NOPITA Coffee © 2026 – Quản lý chuỗi cà phê/trà sữa chuẩn Enterprise</span>
          <div className="flex items-center gap-3">
            <span>Zustand Store + BroadcastChannel</span>
            <span>•</span>
            <span>FEFO Auto Deduction</span>
            <span>•</span>
            <span className="font-semibold text-[#7d6254]">
              {currentUser.role} ({currentUser.username})
            </span>
          </div>
        </div>
      </footer>

      {/* RECEIPT PRINT MODAL */}
      {receiptOrder && (
        <ReceiptPrintModal order={receiptOrder} onClose={() => setPrintReceiptOrderId(null)} />
      )}
    </div>
  );
}

// Top-Level App with HashRouter
export default function App() {
  return (
    <HashRouter>
      <Routes>
        {/* FIRST / DEFAULT LANDING SCREEN: Product Catalog Storefront + Top Bar Functions & Login */}
        <Route path="/" element={<QRMenuCustomer />} />

        {/* Redirect /login directly to main storefront (login modal is built into the top bar) */}
        <Route path="/login" element={<Navigate to="/" replace />} />

        {/* PASSWORD CHANGE ROUTE (FORCED OR VOLUNTARY) */}
        <Route path="/change-password" element={<ChangePasswordRouteWrapper />} />

        {/* CUSTOMER QR MENU: Bound to genuine table QR code or standalone /qr */}
        <Route path="/qr" element={<QRMenuCustomer />} />
        <Route path="/qr/:branchId/:tableCode" element={<QRMenuCustomer />} />
        <Route path="/qr/:tableCode" element={<QRMenuCustomer />} />

        {/* CUSTOMER ORDER TRACKING */}
        <Route path="/theo-doi" element={<OrderTrackingScreen />} />
        <Route path="/theo-doi/:orderId" element={<OrderTrackingScreen />} />

        {/* PROTECTED EMPLOYEE PORTAL */}
        <Route path="/app/*" element={<EmployeePortal />} />

        {/* FALLBACK ROUTE: Default to the main product storefront '/' */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

// Wrapper for ChangePasswordScreen
function ChangePasswordRouteWrapper() {
  const navigate = useNavigate();
  const { currentUser, sessionExpiresAt, logout } = useAppStore();

  useEffect(() => {
    if (!currentUser || !sessionExpiresAt) return;
    const checkExpiry = () => {
      if (Date.now() >= sessionExpiresAt) {
        logout();
        navigate('/', { replace: true });
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 60_000);
    return () => window.clearInterval(timer);
  }, [currentUser, sessionExpiresAt, logout, navigate]);

  if (!currentUser) {
    return <Navigate to="/" replace />;
  }

  return (
    <ChangePasswordScreen
      onSuccess={() => navigate('/app')}
      onCancel={!currentUser.mustChangePassword ? () => navigate('/app') : undefined}
    />
  );
}
