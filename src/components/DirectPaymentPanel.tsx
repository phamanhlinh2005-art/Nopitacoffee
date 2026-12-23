import React, { useState, useEffect } from 'react';
import {
  Banknote,
  QrCode,
  CreditCard,
  Wallet,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Smartphone,
} from 'lucide-react';

export interface DirectPaymentState {
  cashGiven: number;
  cardBrand: 'ATM / Napas' | 'Visa / Mastercard' | 'Contactless / Apple Pay';
  cardLast4: string;
  cardPosApproved: boolean;
  cardAuthCode: string;
  eWalletProvider: 'MoMo' | 'ZaloPay' | 'VNPay-QR';
}

interface DirectPaymentPanelProps {
  paymentMethod: string;
  totalAmount: number;
  state: DirectPaymentState;
  onChange: (next: DirectPaymentState) => void;
  onOpenQr: (providerLabel: string) => void;
  disabled?: boolean;
}

const CASH_PRESETS = [50000, 100000, 200000, 500000];
const CARD_BRANDS: DirectPaymentState['cardBrand'][] = [
  'ATM / Napas',
  'Visa / Mastercard',
  'Contactless / Apple Pay',
];
const EWALLET_PROVIDERS: DirectPaymentState['eWalletProvider'][] = [
  'MoMo',
  'ZaloPay',
  'VNPay-QR',
];

export const createInitialDirectPaymentState = (totalAmount = 0): DirectPaymentState => ({
  cashGiven: totalAmount,
  cardBrand: 'ATM / Napas',
  cardLast4: '',
  cardPosApproved: false,
  cardAuthCode: '',
  eWalletProvider: 'MoMo',
});

export const DirectPaymentPanel: React.FC<DirectPaymentPanelProps> = ({
  paymentMethod,
  totalAmount,
  state,
  onChange,
  onOpenQr,
  disabled = false,
}) => {
  const [isSwipingCard, setIsSwipingCard] = useState(false);

  // Reset card approval if total amount changes
  useEffect(() => {
    if (state.cardPosApproved) {
      onChange({ ...state, cardPosApproved: false, cardAuthCode: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalAmount]);

  if (totalAmount <= 0) {
    return (
      <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/50 border border-dashed border-stone-300 dark:border-stone-700 text-[11px] text-stone-500 text-center">
        Chọn món vào đơn để hiện thao tác thanh toán trực tiếp ({paymentMethod}).
      </div>
    );
  }

  // 1. TIỀN MẶT — Direct Cash Input + Quick Denominations + Live Change
  if (paymentMethod === 'Tiền mặt') {
    const change = state.cashGiven - totalAmount;
    const isEnough = state.cashGiven >= totalAmount;

    return (
      <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-300/80 dark:border-emerald-800/70 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 text-[11px]">
            <Banknote size={14} className="text-emerald-600" />
            Thu tiền mặt trực tiếp
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...state, cashGiven: totalAmount })}
            className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition"
          >
            Đưa vừa đủ ({totalAmount.toLocaleString('vi-VN')}đ)
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 shrink-0">
              Khách đưa:
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              disabled={disabled}
              value={state.cashGiven || ''}
              onChange={(e) =>
                onChange({ ...state, cashGiven: Math.max(0, Number(e.target.value) || 0) })
              }
              placeholder="Nhập số tiền khách đưa..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-stone-900 font-mono font-bold text-xs text-stone-900 dark:text-stone-100"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {CASH_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...state, cashGiven: amt })}
                className={`px-2 py-1 rounded-md text-[10px] font-bold border transition ${
                  state.cashGiven === amt
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-300 dark:border-stone-600 hover:border-emerald-500'
                }`}
              >
                {(amt / 1000).toLocaleString('vi-VN')}k
              </button>
            ))}
          </div>
        </div>

        <div
          className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center justify-between ${
            isEnough
              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
          }`}
        >
          <span className="flex items-center gap-1">
            {isEnough ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
            {isEnough ? 'Tiền thừa trả khách:' : 'Khách đưa còn thiếu:'}
          </span>
          <span className="font-mono text-xs">
            {Math.abs(change).toLocaleString('vi-VN')} VND
          </span>
        </div>
      </div>
    );
  }

  // 2. CHUYỂN KHOẢN / VIETQR — Direct QR Launcher
  if (paymentMethod === 'Chuyển khoản / QR') {
    return (
      <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-300/80 dark:border-sky-800/70 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5 text-[11px]">
            <QrCode size={14} className="text-sky-600" />
            Chuyển khoản VietQR (Napas 247)
          </span>
          <span className="font-mono font-black text-sky-800 dark:text-sky-300 text-[11px]">
            {totalAmount.toLocaleString('vi-VN')} đ
          </span>
        </div>
        <div className="text-[11px] text-stone-600 dark:text-stone-300 leading-snug">
          TK nhận: <strong>VCB 9988776655</strong> · <strong>CONG TY CP NOPITA COFFEE</strong>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onOpenQr('VietQR')}
          className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-stone-400 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.99]"
        >
          <QrCode size={14} />
          <span>Mở mã VietQR cho khách quét & xác nhận thanh toán</span>
        </button>
      </div>
    );
  }

  // 3. THẺ NGÂN HÀNG — Interactive POS Terminal Swipe
  if (paymentMethod === 'Thẻ ngân hàng') {
    const handleSwipePos = () => {
      if (disabled || isSwipingCard) return;
      setIsSwipingCard(true);
      setTimeout(() => {
        const auth = `POS${Math.floor(100000 + Math.random() * 900000)}`;
        setIsSwipingCard(false);
        onChange({
          ...state,
          cardPosApproved: true,
          cardAuthCode: auth,
        });
      }, 450);
    };

    return (
      <div className="p-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/25 border border-indigo-300/80 dark:border-indigo-800/70 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5 text-[11px]">
            <CreditCard size={14} className="text-indigo-600" />
            Quẹt thẻ máy POS tại quầy
          </span>
          <span className="font-mono font-black text-indigo-800 dark:text-indigo-300 text-[11px]">
            {totalAmount.toLocaleString('vi-VN')} đ
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {CARD_BRANDS.map((brand) => (
            <button
              key={brand}
              type="button"
              disabled={disabled || state.cardPosApproved}
              onClick={() => onChange({ ...state, cardBrand: brand })}
              className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition truncate ${
                state.cardBrand === brand
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-indigo-200 dark:border-indigo-800'
              }`}
            >
              {brand}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={4}
            disabled={disabled || state.cardPosApproved}
            value={state.cardLast4}
            onChange={(e) =>
              onChange({ ...state, cardLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })
            }
            placeholder="4 số cuối thẻ (tùy chọn)"
            className="flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-stone-900 text-[11px] font-mono"
          />
          {state.cardPosApproved && (
            <button
              type="button"
              onClick={() => onChange({ ...state, cardPosApproved: false, cardAuthCode: '' })}
              className="px-2 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-700 text-[10px] font-bold text-stone-700 dark:text-stone-200"
            >
              Quẹt lại
            </button>
          )}
        </div>

        {state.cardPosApproved ? (
          <div className="px-2.5 py-2 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-bold text-[11px] flex items-center gap-1.5">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>
              Máy POS đã duyệt ({state.cardBrand}
              {state.cardLast4 ? ` •••• ${state.cardLast4}` : ''}) · Mã chuẩn chi:{' '}
              <strong className="font-mono">{state.cardAuthCode}</strong>
            </span>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled || isSwipingCard}
            onClick={handleSwipePos}
            className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-stone-400 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.99]"
          >
            {isSwipingCard ? (
              <>
                <RefreshCw size={13} className="animate-spin" />
                <span>Đang kết nối máy POS quẹt thẻ...</span>
              </>
            ) : (
              <>
                <CreditCard size={14} />
                <span>Kết nối máy POS & Xác nhận quẹt thẻ ({totalAmount.toLocaleString('vi-VN')}đ)</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  // 4. VÍ ĐIỆN TỬ (MoMo / ZaloPay / VNPay-QR) — Direct Wallet Selector + QR Launcher
  return (
    <div className="p-3 rounded-xl bg-fuchsia-50/80 dark:bg-fuchsia-950/25 border border-fuchsia-300/80 dark:border-fuchsia-800/70 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-fuchsia-900 dark:text-fuchsia-200 flex items-center gap-1.5 text-[11px]">
          <Wallet size={14} className="text-fuchsia-600" />
          Thanh toán Ví điện tử
        </span>
        <span className="font-mono font-black text-fuchsia-800 dark:text-fuchsia-300 text-[11px]">
          {totalAmount.toLocaleString('vi-VN')} đ
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {EWALLET_PROVIDERS.map((wallet) => (
          <button
            key={wallet}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...state, eWalletProvider: wallet })}
            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${
              state.eWalletProvider === wallet
                ? 'bg-fuchsia-600 text-white border-fuchsia-600 shadow-xs'
                : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-fuchsia-200 dark:border-fuchsia-800 hover:border-fuchsia-500'
            }`}
          >
            {wallet}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onOpenQr(state.eWalletProvider)}
        className="w-full py-2 px-3 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 disabled:bg-stone-400 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs transition active:scale-[0.99]"
      >
        <Smartphone size={14} />
        <span>Mở mã QR {state.eWalletProvider} cho khách quét & xác nhận</span>
      </button>
    </div>
  );
};
