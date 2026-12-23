import { Member } from '../types';

export const POINT_EARN_UNIT_VND = 10000; // 10.000 VND = 1 điểm tích lũy
export const POINT_VALUE_VND = 100; // 1 điểm = 100 VND khi quy đổi
export const MAX_POINTS_DISCOUNT_RATIO = 0.5; // Tối đa quy đổi 50% giá trị sau giảm hạng & khuyến mãi

export interface LoyaltyTierRule {
  tier: Member['tier'];
  minPoints: number;
  discountPct: number;
  label: string;
}

export const LOYALTY_TIER_RULES: LoyaltyTierRule[] = [
  { tier: 'Thành viên', minPoints: 0, discountPct: 0, label: 'Thành viên (0%)' },
  { tier: 'Bạc', minPoints: 100, discountPct: 5, label: 'Hạng Bạc (-5%)' },
  { tier: 'Vàng', minPoints: 300, discountPct: 10, label: 'Hạng Vàng (-10%)' },
  { tier: 'Kim cương', minPoints: 500, discountPct: 20, label: 'Hạng Kim cương (-20%)' },
];

export function normalizePhone(phone?: string): string {
  return (phone || '').replace(/[\s.-]+/g, '').trim();
}

export function getMemberTier(accumulatedPoints: number): Member['tier'] {
  const pts = Math.max(0, Number(accumulatedPoints) || 0);
  if (pts >= 500) return 'Kim cương';
  if (pts >= 300) return 'Vàng';
  if (pts >= 100) return 'Bạc';
  return 'Thành viên';
}

export function getTierDiscountPercent(tier?: Member['tier']): number {
  switch (tier) {
    case 'Kim cương':
      return 20;
    case 'Vàng':
      return 10;
    case 'Bạc':
      return 5;
    default:
      return 0;
  }
}

export function getNextTierInfo(accumulatedPoints: number): {
  currentTier: Member['tier'];
  nextTier: Member['tier'] | null;
  targetPoints: number;
  neededPoints: number;
  nextDiscountPct: number;
} {
  const pts = Math.max(0, Number(accumulatedPoints) || 0);
  const currentTier = getMemberTier(pts);
  if (pts < 100) {
    return {
      currentTier,
      nextTier: 'Bạc',
      targetPoints: 100,
      neededPoints: 100 - pts,
      nextDiscountPct: 5,
    };
  }
  if (pts < 300) {
    return {
      currentTier,
      nextTier: 'Vàng',
      targetPoints: 300,
      neededPoints: 300 - pts,
      nextDiscountPct: 10,
    };
  }
  if (pts < 500) {
    return {
      currentTier,
      nextTier: 'Kim cương',
      targetPoints: 500,
      neededPoints: 500 - pts,
      nextDiscountPct: 20,
    };
  }
  return {
    currentTier,
    nextTier: null,
    targetPoints: 500,
    neededPoints: 0,
    nextDiscountPct: 20,
  };
}

export function normalizeMember(member: Member): Member {
  const points = Math.max(0, Math.floor(Number(member.points) || 0));
  const totalAccumulatedPoints = Math.max(
    points,
    Math.floor(Number(member.totalAccumulatedPoints) || 0)
  );
  const tier = getMemberTier(totalAccumulatedPoints);
  return {
    ...member,
    phone: normalizePhone(member.phone),
    points,
    totalAccumulatedPoints,
    tier,
  };
}

export function findMemberByPhone(members: Member[], phone?: string): Member | undefined {
  const clean = normalizePhone(phone);
  if (!clean) return undefined;
  return members.find((m) => normalizePhone(m.phone) === clean);
}

export interface OrderLoyaltyPricing {
  tier: Member['tier'] | undefined;
  tierDiscountPct: number;
  tierDiscount: number;
  maxRedeemablePoints: number;
  pointsUsed: number;
  pointsDiscount: number;
  total: number;
  pointsEarned: number;
}

export function calculateOrderLoyaltyPricing(params: {
  subtotal: number;
  promoDiscount: number;
  member?: Member | null;
  requestedPointsToUse?: number;
}): OrderLoyaltyPricing {
  const subtotal = Math.max(0, Math.round(params.subtotal || 0));
  const promoDiscount = Math.max(0, Math.min(subtotal, Math.round(params.promoDiscount || 0)));
  const member = params.member ? normalizeMember(params.member) : null;

  const tier = member?.tier;
  const tierDiscountPct = member ? getTierDiscountPercent(member.tier) : 0;
  const tierDiscount = member ? Math.round((subtotal * tierDiscountPct) / 100) : 0;

  const afterDiscounts = Math.max(0, subtotal - promoDiscount - tierDiscount);
  const maxByOrderCap = Math.floor((afterDiscounts * MAX_POINTS_DISCOUNT_RATIO) / POINT_VALUE_VND);
  const maxRedeemablePoints = member ? Math.max(0, Math.min(member.points, maxByOrderCap)) : 0;

  const requested = Math.max(0, Math.floor(Number(params.requestedPointsToUse) || 0));
  const pointsUsed = member ? Math.min(requested, maxRedeemablePoints) : 0;
  const pointsDiscount = pointsUsed * POINT_VALUE_VND;

  const total = Math.max(0, afterDiscounts - pointsDiscount);
  const pointsEarned =
    member && total >= POINT_EARN_UNIT_VND ? Math.floor(total / POINT_EARN_UNIT_VND) : 0;

  return {
    tier,
    tierDiscountPct,
    tierDiscount,
    maxRedeemablePoints,
    pointsUsed,
    pointsDiscount,
    total,
    pointsEarned,
  };
}
