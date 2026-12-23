import React, { useState } from 'react';
import { useAppStore } from '../store';
import { KeyRound, ShieldAlert, CheckCircle2, Lock, ArrowLeft } from 'lucide-react';
import { NopitaLogo } from './NopitaLogo';

interface ChangePasswordScreenProps {
  onSuccess: () => void;
  onCancel?: () => void;
}

export const ChangePasswordScreen: React.FC<ChangePasswordScreenProps> = ({
  onSuccess,
  onCancel,
}) => {
  const { currentUser, changePassword } = useAppStore();
  const isForced = Boolean(currentUser?.mustChangePassword);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || !newPassword || !confirmPassword) {
      setErrorMessage('Vui lòng điền đầy đủ các thông tin mật khẩu.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMessage('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (oldPassword === newPassword) {
      setErrorMessage('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      const res = await changePassword(oldPassword, newPassword);
      setIsLoading(false);

      if (!res.success) {
        setErrorMessage(res.error || 'Đổi mật khẩu thất bại.');
      } else {
        setSuccessMessage('Đổi mật khẩu thành công! Đang quay lại hệ thống...');
        setTimeout(() => {
          onSuccess();
        }, 800);
      }
    } catch (err) {
      setIsLoading(false);
      setErrorMessage('Đã xảy ra lỗi khi đổi mật khẩu.');
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-cover bg-center z-0 filter brightness-[0.65] blur-[1px]"
        style={{
          backgroundImage: `url('https://loremflickr.com/1920/1080/coffee,shop,interior?lock=999')`,
        }}
      />
      <div className="fixed inset-0 bg-[#2b2420]/75 backdrop-blur-xs z-0" />

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#382f2a] rounded-3xl shadow-2xl border border-[#b9a496]/40 p-6 sm:p-8 text-[#4a382d] dark:text-[#efe4da]">
        {!isForced && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#7d6254] dark:text-amber-300 hover:underline"
          >
            <ArrowLeft size={14} />
            <span>Quay lại không gian làm việc</span>
          </button>
        )}

        <div className="text-center mb-6">
          <div className="relative inline-flex items-center justify-center mb-3">
            <NopitaLogo size={96} className="shadow-xl ring-amber-400" />
            <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md ring-2 ring-white">
              <KeyRound size={14} />
            </span>
          </div>
          <div className="text-xl font-mont font-black tracking-wider text-[#7d6254] mb-1">
            NOPITA COFFEE
          </div>
          <h2 className="text-xl sm:text-2xl font-mont font-bold text-stone-900">
            {isForced ? 'Đổi mật khẩu bắt buộc' : 'Đổi mật khẩu tài khoản'}
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            {isForced ? (
              <>
                Tài khoản <strong className="text-[#7d6254] dark:text-amber-300">{currentUser?.name} ({currentUser?.username})</strong> cần cập nhật mật khẩu mới trước khi tiếp tục.
              </>
            ) : (
              <>
                Cập nhật mật khẩu mới cho tài khoản <strong className="text-[#7d6254] dark:text-amber-300">{currentUser?.name} ({currentUser?.username})</strong>.
              </>
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-300">
              Mật khẩu hiện tại (*)
            </label>
            <div className="relative">
              <input
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Nhập mật khẩu cũ / tạm thời"
                className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:ring-2 focus:ring-[#7d6254] outline-none"
              />
              <Lock size={16} className="absolute left-3 top-3 text-stone-400" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-300">
              Mật khẩu mới (*) (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới"
                className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:ring-2 focus:ring-[#7d6254] outline-none"
              />
              <Lock size={16} className="absolute left-3 top-3 text-stone-400" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-300">
              Xác nhận mật khẩu mới (*)
            </label>
            <div className="relative">
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-xl text-xs focus:ring-2 focus:ring-[#7d6254] outline-none"
              />
              <Lock size={16} className="absolute left-3 top-3 text-stone-400" />
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
              <ShieldAlert size={16} className="shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="flex gap-2">
            {!isForced && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-3 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 font-mont font-bold rounded-xl text-xs transition-all"
              >
                Hủy
              </button>
            )}
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 py-3 bg-[#7d6254] hover:bg-[#684f42] active:scale-[0.99] disabled:bg-stone-400 text-white font-mont font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2"
            >
              {isLoading
                ? 'Đang cập nhật...'
                : isForced
                ? 'CẬP NHẬT MẬT KHẨU & VÀO HỆ THỐNG'
                : 'LƯU MẬT KHẨU MỚI'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
