import React, { useState, useEffect } from 'react';
import { X, Plus, Minus, Sparkles, Check, Coffee } from 'lucide-react';
import { Product, CupSize, OrderLine } from '../types';
import { ProductMaxQtyResult, useAppStore } from '../store';
import { STANDARD_TOPPINGS, calculateToppingsPrice } from '../data/initialData';
import { ProductImage } from './ProductImage';

interface QuickOrderItemModalProps {
  product: Product | null;
  initialSize?: CupSize;
  cartLines: OrderLine[];
  getProductMaxQty: (
    productId: string,
    size?: CupSize,
    cartLines?: OrderLine[],
    excludeLineId?: string
  ) => ProductMaxQtyResult;
  onConfirmAdd: (item: {
    product: Product;
    size: CupSize;
    sugar: number;
    ice: number;
    toppings: string[];
    note: string;
    quantity: number;
  }) => void;
  onClose: () => void;
}

const SUGAR_OPTIONS = [
  { val: 100, label: '100%' },
  { val: 70, label: '70%' },
  { val: 50, label: '50%' },
  { val: 30, label: '30%' },
  { val: 0, label: 'Không đường' },
];

const ICE_OPTIONS = [
  { val: 100, label: '100%' },
  { val: 70, label: '70%' },
  { val: 50, label: '50%' },
  { val: 30, label: '30%' },
  { val: 0, label: 'Không đá' },
];

const QUICK_NOTE_CHIPS = [
  'Ít ngọt',
  'Ít đá',
  'Đá để riêng',
  'Ít sữa',
  'Không ống hút',
  'Dùng nóng',
  'Thêm bọt sữa',
];

export const QuickOrderItemModal: React.FC<QuickOrderItemModalProps> = ({
  product,
  initialSize = 'M',
  cartLines,
  getProductMaxQty,
  onConfirmAdd,
  onClose,
}) => {
  const getToppingMaxQty = useAppStore((s) => s.getToppingMaxQty);
  const [size, setSize] = useState<CupSize>(initialSize);
  const [sugar, setSugar] = useState<number>(100);
  const [ice, setIce] = useState<number>(100);
  const [selectedToppings, setSelectedToppings] = useState<string[]>([]);
  const [note, setNote] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    if (!product) return;
    setSize(product.hasOptions ? initialSize : 'M');
    setSugar(100);
    setIce(100);
    setSelectedToppings([]);
    setNote('');
    setQuantity(1);
  }, [product, initialSize]);

  if (!product) return null;

  const sizes: CupSize[] = product.hasOptions ? ['S', 'M', 'L'] : ['M'];
  const currentMax = getProductMaxQty(product.id, size, cartLines);
  const toppingCap = product.hasOptions && selectedToppings.length > 0
    ? selectedToppings.reduce(
        (minCap, tpName) => Math.min(minCap, getToppingMaxQty(tpName, cartLines).maxQty),
        Infinity
      )
    : Infinity;
  const maxAddable = Math.max(0, Math.min(currentMax.remainingAddable, toppingCap));
  const basePrice = product.priceBySize[size] || product.priceBySize.M;
  const toppingsPrice = product.hasOptions ? calculateToppingsPrice(selectedToppings) : 0;
  const unitPrice = basePrice + toppingsPrice;
  const clampedQty = maxAddable > 0 ? Math.min(Math.max(1, quantity), maxAddable) : 0;

  const toggleTopping = (name: string) => {
    if (getToppingMaxQty(name, cartLines).isOutOfStock) return;
    setSelectedToppings((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  };

  const toggleQuickNote = (chip: string) => {
    const parts = note
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
    if (exists) {
      setNote(parts.filter((p) => p.toLowerCase() !== chip.toLowerCase()).join(', '));
    } else {
      setNote([...parts, chip].join(', '));
    }
  };

  const isChipActive = (chip: string) =>
    note
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .includes(chip.toLowerCase());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (maxAddable <= 0 || clampedQty <= 0) return;
    onConfirmAdd({
      product,
      size,
      sugar: product.hasOptions ? sugar : 100,
      ice: product.hasOptions ? ice : 100,
      toppings: product.hasOptions ? selectedToppings : [],
      note: note.trim(),
      quantity: clampedQty,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#382f2a] text-[#4a382d] dark:text-[#efe4da] rounded-2xl shadow-2xl border border-[#b9a496]/50 overflow-hidden my-auto"
      >
        {/* Header with Product Preview */}
        <div className="p-4 bg-[#f6eee6] dark:bg-[#2b2420] border-b border-[#b9a496]/30 flex items-center gap-3">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            className="w-16 h-16 rounded-xl object-cover shrink-0 border border-[#b9a496]/40"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#7d6254]/15 text-[#7d6254] dark:text-amber-300">
                {product.category}
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  maxAddable <= 0
                    ? 'bg-red-100 text-red-700'
                    : maxAddable <= 5
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {maxAddable <= 0 ? 'Đã đạt giới hạn tồn kho' : `Có thể thêm: ${maxAddable}`}
              </span>
            </div>
            <h3 className="font-mont font-black text-base leading-tight truncate mt-0.5">
              {product.name}
            </h3>
            <p className="text-xs font-extrabold text-[#7d6254] dark:text-amber-300 mt-0.5">
              {unitPrice.toLocaleString('vi-VN')} VND / {product.hasOptions ? `Size ${size}` : 'phần'}
              {toppingsPrice > 0 && (
                <span className="ml-1.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  (gồm +{toppingsPrice.toLocaleString('vi-VN')}đ topping)
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/80 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition shrink-0"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {/* Size Picker */}
          {product.hasOptions && (
            <div>
              <label className="block font-bold text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1.5">
                1. Chọn kích cỡ (Size)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {sizes.map((sz) => {
                  const szMax = getProductMaxQty(product.id, sz, cartLines);
                  const szPrice = product.priceBySize[sz] || product.priceBySize.M;
                  const disabled = szMax.remainingAddable <= 0;
                  const active = size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSize(sz);
                        setQuantity((q) => Math.min(q, Math.max(1, szMax.remainingAddable)));
                      }}
                      className={`p-2 rounded-xl border text-center transition ${
                        disabled
                          ? 'opacity-45 cursor-not-allowed bg-stone-100 dark:bg-stone-900 border-stone-200'
                          : active
                          ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-sm'
                          : 'bg-[#fdfbf9] dark:bg-stone-800 border-[#b9a496]/50 hover:border-[#7d6254]'
                      }`}
                    >
                      <div className="font-mont font-black text-sm">Size {sz}</div>
                      <div className={`text-[10px] font-bold mt-0.5 ${active ? 'text-amber-200' : 'text-[#7d6254] dark:text-amber-300'}`}>
                        {szPrice.toLocaleString('vi-VN')}đ
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sugar Level */}
          {product.hasOptions && (
            <div>
              <label className="block font-bold text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1.5">
                2. Mức đường (Giảm đường nhanh)
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {SUGAR_OPTIONS.map((opt) => {
                  const active = sugar === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setSugar(opt.val)}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition text-center leading-tight ${
                        active
                          ? 'bg-[#7d6254] text-white border-[#7d6254] shadow-xs'
                          : 'bg-[#fdfbf9] dark:bg-stone-800 border-[#b9a496]/50 hover:border-[#7d6254]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ice Level */}
          {product.hasOptions && (
            <div>
              <label className="block font-bold text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1.5">
                3. Mức đá (Giảm đá nhanh)
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {ICE_OPTIONS.map((opt) => {
                  const active = ice === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setIce(opt.val)}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition text-center leading-tight ${
                        active
                          ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
                          : 'bg-[#fdfbf9] dark:bg-stone-800 border-[#b9a496]/50 hover:border-sky-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toppings Multi-select */}
          {product.hasOptions && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  4. Chọn thêm Topping (Có phụ phí)
                </label>
                {toppingsPrice > 0 && (
                  <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                    +{toppingsPrice.toLocaleString('vi-VN')}đ
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STANDARD_TOPPINGS.map((tp) => {
                  const tpStock = getToppingMaxQty(tp.name, cartLines);
                  const isOut = tpStock.isOutOfStock;
                  const active = !isOut && selectedToppings.includes(tp.name);
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => toggleTopping(tp.name)}
                      className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-bold transition flex items-center justify-between gap-1 ${
                        isOut
                          ? 'opacity-50 grayscale cursor-not-allowed bg-stone-100 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 text-stone-400'
                          : active
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-[#fdfbf9] dark:bg-stone-800 border-[#b9a496]/50 hover:border-amber-600'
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
          )}

          {/* Quick Note Chips + Custom Note */}
          <div>
            <label className="font-bold text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1.5 flex items-center gap-1">
              <Sparkles size={12} className="text-amber-500" />
              <span>{product.hasOptions ? '5.' : '1.'} Ghi chú nhanh & yêu cầu riêng của khách</span>
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {QUICK_NOTE_CHIPS.map((chip) => {
                const active = isChipActive(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleQuickNote(chip)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition flex items-center gap-1 ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                        : 'bg-[#f6eee6] dark:bg-stone-800 text-[#7d6254] dark:text-stone-200 border-[#b9a496]/50 hover:border-[#7d6254]'
                    }`}
                  >
                    {active && <Check size={11} />}
                    <span>{chip}</span>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập ghi chú thêm cho pha chế (VD: ít ngọt, đá để riêng, hâm nóng...)"
              className="w-full px-3 py-2 rounded-xl border border-[#b9a496]/70 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#7d6254]"
            />
          </div>

          {/* Quantity Stepper */}
          <div className="flex items-center justify-between pt-2 border-t border-[#b9a496]/30">
            <div>
              <div className="font-bold text-xs">Số lượng thêm vào đơn</div>
              {currentMax.limitingIngredientName && maxAddable <= 5 && (
                <div className="text-[10px] text-amber-600 font-semibold">
                  Giới hạn bởi: {currentMax.limitingIngredientName} (tối đa {maxAddable})
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-lg bg-[#f6eee6] dark:bg-stone-700 hover:bg-[#ebdcd1] flex items-center justify-center font-bold"
              >
                <Minus size={14} />
              </button>
              <input
                type="number"
                min={1}
                max={Math.max(1, maxAddable)}
                value={clampedQty}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v)) setQuantity(Math.min(Math.max(1, v), Math.max(1, maxAddable)));
                }}
                className="w-12 text-center font-mono font-black text-sm py-1 rounded-lg border border-[#b9a496]/60 bg-white dark:bg-stone-900"
              />
              <button
                type="button"
                disabled={clampedQty >= maxAddable}
                onClick={() => setQuantity((q) => Math.min(maxAddable, q + 1))}
                className="w-8 h-8 rounded-lg bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-300 text-white flex items-center justify-center font-bold"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[#f6eee6] dark:bg-[#2b2420] border-t border-[#b9a496]/30 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-700 dark:text-stone-200 font-bold text-xs transition"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={maxAddable <= 0}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-400 text-white font-mont font-black text-xs shadow-md transition flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            <Coffee size={15} />
            <span>
              {maxAddable <= 0
                ? 'HẾT NGUYÊN LIỆU'
                : `THÊM VÀO ĐƠN • ${(unitPrice * clampedQty).toLocaleString('vi-VN')} VND`}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
