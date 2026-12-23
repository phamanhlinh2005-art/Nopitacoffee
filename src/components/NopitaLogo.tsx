import React from 'react';
import { NOPITA_LOGO_DATA_URL } from '../assets/nopitaLogoData';

interface NopitaLogoProps {
  size?: number;
  className?: string;
}

export const NopitaLogo: React.FC<NopitaLogoProps> = ({ size = 56, className = '' }) => {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-full bg-[#fffdf8] ring-2 ring-amber-300 shadow-lg overflow-hidden shrink-0 select-none ${className}`}
    >
      <img
        src={NOPITA_LOGO_DATA_URL}
        alt="NOPITA Coffee & Tea Logo"
        width={size}
        height={size}
        className="w-full h-full object-cover scale-[1.32] rounded-full"
        draggable={false}
      />
    </span>
  );
};
