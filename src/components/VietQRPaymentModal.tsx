import React, { useState, useEffect, useMemo } from 'react';
import {
  QrCode,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  Building2,
  CreditCard,
  X,
  RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { copyTextToClipboard } from '../utils/revenueAnalytics';

interface VietQRPaymentModalProps {
  isOpen: boolean;
  amount: number;
  orderReference: string;
  tableLabel: string;
  branchName: string;
  itemCount: number;
  paymentTitle?: string;
  paymentSubtitle?: string;
  providerBadge?: string;
  onConfirmPaid: () => void;
  onSwitchToCounterPay?: () => void;
  onClose: () => void;
}

/**
 * Computes standard EMVCo CRC-16/CCITT-FALSE checksum (poly 0x1021, init 0xFFFF)
 * so the offline QRCodeSVG fallback encodes a real VietQR EMVCo payload.
 */
function crc16CcittFalse(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function buildEmvCoVietQrPayload(params: {
  bankBin: string;
  accountNumber: string;
  amount: number;
  purpose: string;
}): string {
  const beneficiary = tlv('00', params.bankBin) + tlv('01', params.accountNumber);
  const merchantAccount =
    tlv('00', 'A000000727') + tlv('01', beneficiary) + tlv('02', 'QRIBFTTA');
  const amountStr = String(Math.max(0, Math.round(params.amount)));
  const cleanPurpose = params.purpose.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 50);
  const additionalData = tlv('08', cleanPurpose);

  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchantAccount) +
    tlv('53', '704') +
    (amountStr !== '0' ? tlv('54', amountStr) : '') +
    tlv('58', 'VN') +
    tlv('62', additionalData) +
    '6304';

  return body + crc16CcittFalse(body);
}

export const VietQRPaymentModal: React.FC<VietQRPaymentModalProps> = ({
  isOpen,
  amount,
  orderReference,
  tableLabel,
  branchName,
  itemCount,
  paymentTitle,
  paymentSubtitle,
  providerBadge,
  onConfirmPaid,
  onSwitchToCounterPay,
  onClose,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(300); // 5 minutes countdown
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [qrImgLoaded, setQrImgLoaded] = useState(false);

  const bankInfo = {
    bankCode: 'VCB',
    bankBin: '970436',
    bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
    shortName: 'VCB - Vietcombank (Napas 247)',
    accountNumber: '9988776655',
    accountHolder: 'CONG TY CP NOPITA COFFEE',
    transferContent: `NOPITA ${orderReference}`.toUpperCase(),
  };

  useEffect(() => {
    if (!isOpen) return;
    setSecondsLeft(300);
    setIsVerifying(false);
    setQrImgFailed(false);
    setQrImgLoaded(false);
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, orderReference, amount]);

  const vietQrImageUrl = useMemo(() => {
    const rounded = Math.max(0, Math.round(amount));
    return `https://img.vietqr.io/image/${bankInfo.bankCode}-${bankInfo.accountNumber}-compact2.png?amount=${rounded}&addInfo=${encodeURIComponent(
      bankInfo.transferContent
    )}&accountName=${encodeURIComponent(bankInfo.accountHolder)}`;
  }, [amount, bankInfo.bankCode, bankInfo.accountNumber, bankInfo.transferContent, bankInfo.accountHolder]);

  const emvQrPayload = useMemo(
    () =>
      buildEmvCoVietQrPayload({
        bankBin: bankInfo.bankBin,
        accountNumber: bankInfo.accountNumber,
        amount,
        purpose: bankInfo.transferContent,
      }),
    [amount, bankInfo.bankBin, bankInfo.accountNumber, bankInfo.transferContent]
  );

  if (!isOpen) return null;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleCopy = (label: string, text: string) => {
    void copyTextToClipboard(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleConfirm = () => {
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);
      onConfirmPaid();
    }, 450);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-[#382f2a] text-[#4a382d] dark:text-[#efe4da] rounded-3xl shadow-2xl border border-[#b9a496]/40 overflow-hidden my-auto">
        {/* Top Header */}
        <div className="bg-[#7d6254] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode size={22} className="text-amber-300" />
            <div>
              <h3 className="font-mont font-black text-base leading-tight">
                {paymentTitle || 'MÃ QR THANH TOÁN ĐƠN HÀNG'}
              </h3>
              <p className="text-[11px] text-amber-200">
                {paymentSubtitle || 'Quét mã VietQR bằng ứng dụng Ngân hàng hoặc Ví điện tử'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Order summary strip */}
          <div className="p-3 rounded-2xl bg-[#f6eee6] dark:bg-[#2b2420] border border-[#b9a496]/40 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-[#4a382d] dark:text-stone-100">
                {tableLabel} · {branchName}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                Số lượng: {itemCount} món · Mã giao dịch: <strong>{orderReference}</strong>
              </div>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-mono font-bold text-xs">
              <Clock size={13} />
              <span>{formatTime(secondsLeft)}</span>
            </div>
          </div>

          {/* QR Code & Bank Transfer Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* Left: Real Scannable VietQR Image with EMVCo QRCodeSVG Offline Fallback */}
            <div className="sm:col-span-6 flex flex-col items-center">
              <div className="p-3.5 bg-white rounded-2xl border-2 border-[#7d6254] shadow-md flex flex-col items-center w-full max-w-[236px]">
                <div className="w-full flex items-center justify-between pb-2 mb-2 border-b border-stone-200 text-[10px] font-black text-stone-800">
                  <span className="text-emerald-700">{providerBadge || 'VIETQR'}</span>
                  <span className="text-blue-700">NAPAS 247</span>
                </div>

                <div className="relative bg-white flex items-center justify-center min-h-[188px] w-full">
                  {!qrImgFailed ? (
                    <>
                      {!qrImgLoaded && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <QRCodeSVG
                            value={emvQrPayload}
                            size={180}
                            level="M"
                            bgColor="#ffffff"
                            fgColor="#1c1917"
                            includeMargin={false}
                          />
                        </div>
                      )}
                      <img
                        src={vietQrImageUrl}
                        alt={`Mã VietQR thanh toán ${amount.toLocaleString('vi-VN')} VND`}
                        onLoad={() => setQrImgLoaded(true)}
                        onError={() => setQrImgFailed(true)}
                        className={`w-48 h-auto object-contain rounded-lg transition-opacity duration-200 ${
                          qrImgLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </>
                  ) : (
                    <div className="p-1.5 bg-white rounded-lg">
                      <QRCodeSVG
                        value={emvQrPayload}
                        size={180}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#1c1917"
                        includeMargin={false}
                      />
                    </div>
                  )}
                </div>

                <div className="mt-2 text-center">
                  <div className="text-[10px] font-bold text-stone-500">SỐ TIỀN THANH TOÁN</div>
                  <div className="text-base font-mont font-black text-[#7d6254]">
                    {amount.toLocaleString('vi-VN')} VND
                  </div>
                  <div className="text-[9px] text-emerald-700 font-semibold mt-0.5">
                    {qrImgFailed ? 'Chuẩn EMVCo VietQR (Offline)' : 'Chuẩn VietQR · Quét trực tiếp'}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Bank Transfer Information */}
            <div className="sm:col-span-6 space-y-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700">
                <div className="text-[10px] text-stone-400 font-semibold uppercase">Ngân hàng thụ hưởng</div>
                <div className="font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5 mt-0.5">
                  <Building2 size={14} className="text-emerald-600 shrink-0" />
                  <span>{bankInfo.shortName}</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700">
                <div className="text-[10px] text-stone-400 font-semibold uppercase">Chủ tài khoản</div>
                <div className="font-bold text-stone-800 dark:text-stone-100 mt-0.5">
                  {bankInfo.accountHolder}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-700 flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-stone-400 font-semibold uppercase">Số tài khoản</div>
                  <div className="font-mono font-black text-sm text-[#7d6254] dark:text-amber-300">
                    {bankInfo.accountNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('stk', bankInfo.accountNumber)}
                  className="px-2 py-1 rounded-lg bg-[#f6eee6] dark:bg-stone-800 text-[#7d6254] dark:text-amber-200 text-[10px] font-bold flex items-center gap-1"
                >
                  {copiedField === 'stk' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedField === 'stk' ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-amber-800 dark:text-amber-300 font-semibold uppercase">
                    Nội dung chuyển khoản
                  </div>
                  <div className="font-mono font-black text-xs text-amber-900 dark:text-amber-200">
                    {bankInfo.transferContent}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('nd', bankInfo.transferContent)}
                  className="px-2 py-1 rounded-lg bg-amber-200/70 dark:bg-amber-900 text-amber-950 dark:text-amber-200 text-[10px] font-bold flex items-center gap-1"
                >
                  {copiedField === 'nd' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedField === 'nd' ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 bg-stone-100 dark:bg-stone-900/50 p-2.5 rounded-xl">
            <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
            <span>
              Mã QR đã bao gồm sẵn số tiền <strong>{amount.toLocaleString('vi-VN')} VND</strong> và nội dung chuyển khoản. Sau khi quét mã trên điện thoại, bấm nút xác nhận bên dưới để hoàn tất đơn.
            </span>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isVerifying}
              onClick={handleConfirm}
              className="w-full py-3.5 bg-[#4f7d5c] hover:bg-[#3f6749] disabled:bg-stone-400 text-white font-mont font-black text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-2 active:scale-[0.99]"
            >
              {isVerifying ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Đang kiểm tra giao dịch QR...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} />
                  <span>XÁC NHẬN ĐÃ QUÉT MÃ QR & THANH TOÁN ({amount.toLocaleString('vi-VN')} VND)</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              {onSwitchToCounterPay && (
                <button
                  type="button"
                  onClick={onSwitchToCounterPay}
                  className="flex-1 py-2.5 rounded-xl bg-[#f6eee6] dark:bg-[#44382f] hover:bg-[#ebdcd1] text-[#7d6254] dark:text-[#efe4da] font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <CreditCard size={14} />
                  <span>Đổi sang Thanh toán tại quầy</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 font-bold text-xs transition"
              >
                Quay lại
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
