import React from 'react';
import { Order } from '../types';
import { useAppStore } from '../store';
import { NopitaLogo } from './NopitaLogo';
import { Printer, X } from 'lucide-react';

interface ReceiptPrintModalProps {
  order: Order;
  onClose: () => void;
}

export const ReceiptPrintModal: React.FC<ReceiptPrintModalProps> = ({ order, onClose }) => {
  const { branches } = useAppStore();
  const branch = branches.find((b) => b.id === order.branchId) || branches[0];
  const branchName = branch?.name || 'Chi nhánh Cầu Giấy';
  const branchAddress = branch?.address || '36 Dịch Vọng Hậu, Cầu Giấy, Hà Nội';
  const branchPhone = branch?.phone || '024.3755.8899';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white text-stone-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative space-y-4 my-auto max-h-[92vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0 print:shadow-none print:w-full">
        {/* Close button (hidden during print) */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 print:hidden"
        >
          <X size={18} />
        </button>

        {/* Printable Receipt Paper */}
        <div id="receipt-paper" className="font-mono text-xs space-y-3">
          <div className="text-center pb-2.5 border-b border-dashed border-stone-300">
            <div className="flex justify-center mb-1.5">
              <NopitaLogo size={76} className="ring-amber-400/90 shadow-md" />
            </div>
            <h2 className="text-xl font-black tracking-wider uppercase font-sans mt-1">NOPITA COFFEE</h2>
            <p className="text-[10px] font-bold text-stone-700">{branchName}</p>
            <p className="text-[10px] text-stone-500">{branchAddress}</p>
            <p className="text-[10px] text-stone-500">Hotline: {branchPhone}</p>
            <div className="mt-2 text-xs font-bold uppercase tracking-wider">
              HÓA ĐƠN THANH TOÁN
            </div>
          </div>

          <div className="text-[11px] space-y-1 pb-2 border-b border-dashed border-stone-300">
            <div className="flex justify-between">
              <span>Số phiếu:</span>
              <span className="font-bold">#{order.id}</span>
            </div>
            <div className="flex justify-between">
              <span>Thời gian:</span>
              <span>{order.createdAt}</span>
            </div>
            <div className="flex justify-between">
              <span>Vị trí:</span>
              <span className="font-bold">
                {order.type === 'Tại bàn' ? `Bàn số ${order.tableNumber}` : 'Mang đi'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Thu ngân / NV:</span>
              <span>{order.createdBy}</span>
            </div>
            {order.memberPhone && (
              <div className="flex justify-between">
                <span>Hội viên:</span>
                <span className="text-right font-bold">
                  {order.memberName ? `${order.memberName} ` : ''}
                  {order.memberTier ? `(${order.memberTier})` : ''} · {order.memberPhone}
                </span>
              </div>
            )}
          </div>

          {/* Line items */}
          <div className="space-y-1.5 pb-2 border-b border-dashed border-stone-300">
            <div className="grid grid-cols-12 text-[10px] font-bold text-stone-500">
              <span className="col-span-6">TÊN MÓN</span>
              <span className="col-span-2 text-center">SL</span>
              <span className="col-span-4 text-right">THÀNH TIỀN</span>
            </div>
            {order.lines.map((line, idx) => (
              <div key={line.id || idx} className="grid grid-cols-12 text-[11px] py-0.5">
                <div className="col-span-6 pr-1">
                  <div className="font-bold">
                    {line.productName} ({line.size})
                  </div>
                  {(line.sugar !== 100 || line.ice !== 100) && (
                    <div className="text-[9px] text-stone-500">
                      {line.sugar}% Đường, {line.ice}% Đá
                    </div>
                  )}
                  {line.toppings && line.toppings.length > 0 && (
                    <div className="text-[9px] text-amber-800 font-semibold">
                      + Topping: {line.toppings.join(', ')}
                    </div>
                  )}
                  {line.note && (
                    <div className="text-[9px] italic text-stone-500">Note: {line.note}</div>
                  )}
                </div>
                <div className="col-span-2 text-center">{line.quantity}</div>
                <div className="col-span-4 text-right font-bold">
                  {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} đ
                </div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="space-y-1 text-[11px] pb-2 border-b border-dashed border-stone-300">
            <div className="flex justify-between">
              <span>Tạm tính:</span>
              <span>{order.subtotal.toLocaleString('vi-VN')} đ</span>
            </div>
            {order.memberTierDiscount && order.memberTierDiscount > 0 ? (
              <div className="flex justify-between text-emerald-700">
                <span>
                  Ưu đãi hạng {order.memberTier || 'Hội viên'}
                  {order.memberTierDiscountPct ? ` (-${order.memberTierDiscountPct}%)` : ''}:
                </span>
                <span>-{order.memberTierDiscount.toLocaleString('vi-VN')} đ</span>
              </div>
            ) : null}
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Giảm giá ({order.promoCode || 'KM'}):</span>
                <span>-{order.discount.toLocaleString('vi-VN')} đ</span>
              </div>
            )}
            {order.pointsUsed > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Đổi {order.pointsUsed} điểm:</span>
                <span>-{(order.pointsUsed * 100).toLocaleString('vi-VN')} đ</span>
              </div>
            )}

            <div className="flex justify-between text-sm font-black pt-1">
              <span>TỔNG CỘNG:</span>
              <span>{order.total.toLocaleString('vi-VN')} đ</span>
            </div>
            <div className="flex justify-between pt-0.5 text-stone-600">
              <span>Phương thức:</span>
              <span>{order.paymentMethod}</span>
            </div>
            {typeof order.cashGiven === 'number' && order.cashGiven > 0 && (
              <>
                <div className="flex justify-between text-stone-600">
                  <span>Tiền khách đưa:</span>
                  <span>{order.cashGiven.toLocaleString('vi-VN')} đ</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Tiền thối lại:</span>
                  <span>
                    {(order.cashChange ?? Math.max(0, order.cashGiven - order.total)).toLocaleString(
                      'vi-VN'
                    )}{' '}
                    đ
                  </span>
                </div>
              </>
            )}
            {order.pointsEarned ? (
              <div className="flex justify-between text-[10px] text-amber-700 font-bold">
                <span>Điểm tích lũy đơn này:</span>
                <span>+{order.pointsEarned} điểm</span>
              </div>
            ) : null}
          </div>

          <div className="text-center pt-2 space-y-1">
            <p className="text-[10px] italic text-stone-500">Cảm ơn quý khách &amp; Hẹn gặp lại!</p>
            <p className="text-[9px] text-stone-400">Wifi: NOPITA Coffee / Pass: 12345678</p>
          </div>
        </div>

        {/* Action button (hidden during print) */}
        <div className="pt-2 flex gap-2 print:hidden">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-semibold hover:bg-stone-200"
          >
            Đóng lại
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 py-2 rounded-xl bg-[#7d6254] text-white text-xs font-bold hover:bg-[#685145] transition flex items-center justify-center gap-1.5 shadow"
          >
            <Printer size={15} />
            In hóa đơn
          </button>
        </div>
      </div>
    </div>
  );
};
