import React, { useState } from 'react';
import { Member } from '../types';
import {
  calculateOrderLoyaltyPricing,
  findMemberByPhone,
  getNextTierInfo,
  getTierDiscountPercent,
  POINT_VALUE_VND,
} from '../utils/loyalty';
import { Award, Search, Sparkles, X, CheckCircle2, AlertCircle } from 'lucide-react';

interface MemberLoyaltySelectorProps {
  members: Member[];
  phone: string;
  onPhoneChange: (phone: string) => void;
  pointsToUse: number;
  onPointsToUseChange: (points: number) => void;
  subtotal: number;
  promoDiscount: number;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onOpenDirectory?: () => void;
  title?: string;
}

export const getTierBadgeStyle = (tier: Member['tier']): string => {
  switch (tier) {
    case 'Kim cương':
      return 'bg-purple-100 text-purple-800 border border-purple-300 dark:bg-purple-900/40 dark:text-purple-200 dark:border-purple-700';
    case 'Vàng':
      return 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700';
    case 'Bạc':
      return 'bg-slate-200 text-slate-800 border border-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-500';
    default:
      return 'bg-[#f6eee6] text-[#7d6254] border border-[#b9a496]/60 dark:bg-[#44382f] dark:text-[#efe4da]';
  }
};

export const MemberLoyaltySelector: React.FC<MemberLoyaltySelectorProps> = ({
  members,
  phone,
  onPhoneChange,
  pointsToUse,
  onPointsToUseChange,
  subtotal,
  promoDiscount,
  inputRef,
  onOpenDirectory,
  title = 'Tích & Đổi điểm Hội viên (SĐT):',
}) => {
  const [checkedNotFound, setCheckedNotFound] = useState(false);

  const matchedMember = findMemberByPhone(members, phone);
  const pricing = calculateOrderLoyaltyPricing({
    subtotal,
    promoDiscount,
    member: matchedMember || null,
    requestedPointsToUse: pointsToUse,
  });

  const nextTier = matchedMember ? getNextTierInfo(matchedMember.totalAccumulatedPoints) : null;
  const tierPct = matchedMember ? getTierDiscountPercent(matchedMember.tier) : 0;

  const handleCheckPhone = () => {
    const clean = phone.replace(/[\s.-]+/g, '').trim();
    if (!clean) {
      setCheckedNotFound(false);
      return;
    }
    const found = findMemberByPhone(members, clean);
    setCheckedNotFound(!found);
    if (!found) {
      onPointsToUseChange(0);
    }
  };

  const handleClear = () => {
    onPhoneChange('');
    onPointsToUseChange(0);
    setCheckedNotFound(false);
  };

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <label className="font-bold text-[11px] text-stone-700 dark:text-stone-300 flex items-center gap-1">
          <Award size={13} className="text-[#7d6254] dark:text-amber-400" />
          <span>{title}</span>
        </label>
        {onOpenDirectory && (
          <button
            type="button"
            onClick={onOpenDirectory}
            className="px-2 py-0.5 bg-[#f6eee6] dark:bg-[#44382f] hover:bg-[#ebdcd1] text-[#7d6254] dark:text-amber-200 font-bold text-[10px] rounded border border-[#b9a496]/50 flex items-center gap-1 transition"
            title="Mở danh sách hội viên (Phím tắt F3)"
          >
            <Search size={10} />
            <span>DS Hội viên</span>
            <kbd className="px-1 bg-white/70 dark:bg-black/30 rounded text-[9px] font-mono">F3</kbd>
          </button>
        )}
      </div>

      <div className="flex gap-1.5">
        <input
          ref={inputRef}
          type="tel"
          placeholder="Nhập SĐT hội viên (VD: 0935111222)"
          value={phone}
          onChange={(e) => {
            onPhoneChange(e.target.value);
            setCheckedNotFound(false);
            if (!findMemberByPhone(members, e.target.value)) {
              if (pointsToUse > 0) onPointsToUseChange(0);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCheckPhone();
            }
          }}
          className="flex-1 px-2.5 py-1.5 border rounded-lg bg-transparent border-[#b9a496] dark:border-stone-600 text-xs outline-none focus:ring-1 focus:ring-[#7d6254]"
        />
        <button
          type="button"
          onClick={handleCheckPhone}
          className="px-3 py-1.5 bg-[#7d6254] hover:bg-[#684f42] text-white font-bold rounded-lg text-[11px] shrink-0 transition"
        >
          Kiểm tra
        </button>
        {phone.trim() && (
          <button
            type="button"
            onClick={handleClear}
            className="px-2 py-1.5 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-700 dark:text-stone-200 rounded-lg transition"
            title="Bỏ chọn hội viên"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {checkedNotFound && !matchedMember && (
        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
          <AlertCircle size={13} className="shrink-0 mt-0.5" />
          <span>Không tìm thấy hội viên với SĐT "{phone.trim()}". Vui lòng kiểm tra lại hoặc nhờ thu ngân đăng ký tại quầy.</span>
        </div>
      )}

      {matchedMember && (
        <div className="p-2.5 rounded-xl bg-[#f6eee6] dark:bg-[#44382f]/80 border border-[#b9a496]/60 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                <span className="font-bold text-stone-900 dark:text-stone-100 text-xs">
                  {matchedMember.name}
                </span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${getTierBadgeStyle(matchedMember.tier)}`}>
                  {matchedMember.tier}
                  {tierPct > 0 ? ` (-${tierPct}%)` : ''}
                </span>
              </div>
              <div className="text-[10px] text-stone-600 dark:text-stone-300 mt-0.5">
                Khả dụng: <strong className="text-[#7d6254] dark:text-amber-300">{matchedMember.points} điểm</strong>{' '}
                (={(matchedMember.points * POINT_VALUE_VND).toLocaleString('vi-VN')}đ) · Tích lũy:{' '}
                <strong>{matchedMember.totalAccumulatedPoints} điểm</strong>
              </div>
              {nextTier && (
                <div className="text-[10px] text-stone-500 dark:text-stone-400">
                  {nextTier.nextTier
                    ? `Còn ${nextTier.neededPoints} điểm lên Hạng ${nextTier.nextTier} (giảm ${nextTier.nextDiscountPct}%)`
                    : 'Đã đạt Hạng Kim cương tối đa (giảm 20% mọi đơn)'}
                </div>
              )}
            </div>
          </div>

          {tierPct > 0 && subtotal > 0 && (
            <div className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
              <span>Ưu đãi Hạng {matchedMember.tier} (-{tierPct}%):</span>
              <span>-{pricing.tierDiscount.toLocaleString('vi-VN')}đ</span>
            </div>
          )}

          {/* Points redemption controls */}
          <div className="space-y-1 pt-1 border-t border-[#b9a496]/30">
            <div className="flex items-center justify-between text-[10px] text-stone-600 dark:text-stone-300">
              <span className="font-bold">Quy đổi điểm (1 điểm = {POINT_VALUE_VND}đ, tối đa 50% đơn):</span>
              <span className="font-mono">Tối đa: {pricing.maxRedeemablePoints} đ</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="number"
                min={0}
                max={pricing.maxRedeemablePoints}
                value={pricing.pointsUsed}
                onChange={(e) => {
                  const raw = Math.max(0, Math.floor(Number(e.target.value) || 0));
                  onPointsToUseChange(Math.min(raw, pricing.maxRedeemablePoints));
                }}
                disabled={pricing.maxRedeemablePoints <= 0}
                className="w-20 px-2 py-1 border rounded-lg bg-white dark:bg-stone-900 border-[#b9a496] font-mono text-xs font-bold disabled:opacity-50"
              />
              <button
                type="button"
                disabled={pricing.maxRedeemablePoints <= 0}
                onClick={() => onPointsToUseChange(pricing.maxRedeemablePoints)}
                className="px-2 py-1 bg-[#7d6254] hover:bg-[#684f42] disabled:bg-stone-300 text-white font-bold rounded-lg text-[10px] transition"
              >
                Dùng tối đa ({pricing.maxRedeemablePoints})
              </button>
              {pricing.pointsUsed > 0 && (
                <button
                  type="button"
                  onClick={() => onPointsToUseChange(0)}
                  className="px-2 py-1 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 text-stone-600 dark:text-stone-300 font-bold rounded-lg text-[10px]"
                >
                  Đặt lại
                </button>
              )}
              {pricing.pointsDiscount > 0 && (
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  (-{pricing.pointsDiscount.toLocaleString('vi-VN')}đ)
                </span>
              )}
            </div>
          </div>

          {subtotal > 0 && (
            <div className="flex items-center justify-between text-[10px] font-semibold text-amber-800 dark:text-amber-300 pt-1 border-t border-[#b9a496]/25">
              <span className="flex items-center gap-1">
                <Sparkles size={11} />
                Tích lũy dự kiến sau thanh toán (10.000đ = 1 điểm):
              </span>
              <span className="font-mono font-bold">+{pricing.pointsEarned} điểm</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
