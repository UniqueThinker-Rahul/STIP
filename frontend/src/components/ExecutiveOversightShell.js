'use client';

import React, { useState, useRef } from 'react';

export function ExecTooltipBadge({ text }) {
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);

  const handleMouseEnter = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const tooltipWidth = 260;
    const margin = 12;

    let left = rect.left - 10;
    if (left + tooltipWidth > window.innerWidth - margin) {
      left = rect.right - tooltipWidth + 10;
    }
    if (left < margin) left = margin;

    const arrowLeft = Math.max(
      10,
      Math.min(tooltipWidth - 18, rect.left + rect.width / 2 - left - 4)
    );

    const estimatedHeight = 76;
    const placeAbove = rect.bottom + 8 + estimatedHeight > window.innerHeight - margin;

    setCoords({
      top: placeAbove ? undefined : rect.bottom + 8,
      bottom: placeAbove ? window.innerHeight - rect.top + 8 : undefined,
      placeAbove,
      left,
      arrowLeft,
      width: tooltipWidth
    });
  };

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setCoords(null)}
    >
      <button
        ref={btnRef}
        type="button"
        tabIndex={-1}
        aria-label="Info"
        onFocus={handleMouseEnter}
        onBlur={() => setCoords(null)}
        className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[10px] font-serif font-bold italic inline-flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none"
      >
        i
      </button>
      {coords && (
        <span
          className="fixed z-[99999] pointer-events-none px-3.5 py-2.5 bg-[#0D2B55] text-white text-[12px] leading-snug font-normal rounded-xl shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left"
          style={{
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            width: `${coords.width}px`,
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.28))'
          }}
        >
          <span
            className={`absolute w-2.5 h-2.5 bg-[#0D2B55] rotate-45 ${coords.placeAbove ? '-bottom-1' : '-top-1'}`}
            style={{ left: `${coords.arrowLeft}px` }}
          />
          <span className="relative z-10 block text-left font-normal">{text}</span>
        </span>
      )}
    </span>
  );
}

export function ExecPageHeader({ title, tooltip, subtitle }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <h1 className="text-[22px] font-bold text-[#0D2B55] tracking-[-0.01em] leading-snug">
          {title}
        </h1>
        {tooltip && <ExecTooltipBadge text={tooltip} />}
      </div>
      {subtitle && (
        <p className="text-[12.5px] text-[#667085] mt-0.5 font-normal">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export function ExecInfoCard({ heading, bullets = [] }) {
  const [showInfo, setShowInfo] = useState(true);

  return (
    <div className="bg-[#FAF8F4] border border-[#E4E0D8] border-l-4 border-l-[#C9A84C] rounded-[12px] px-4 py-3 mb-5 shadow-2xs transition-all">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
            i
          </span>
          <h2 className="font-bold text-[#0D2B55] text-[13px]">
            {heading}
          </h2>
          <span className="bg-[#CCFBF1] text-[#0F766E] text-[10px] px-2.5 py-0.5 rounded-full font-bold">
            Executive Member
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowInfo(!showInfo)}
          className="text-[11px] text-[#927029] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer shrink-0"
        >
          {showInfo ? 'Hide' : 'Show'}
        </button>
      </div>
      {showInfo && bullets.length > 0 && (
        <ul className="mt-2.5 text-[12px] text-[#5A524C] space-y-1 list-disc pl-5 leading-relaxed">
          {bullets.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const getActionChipClass = (code = '') => {
  const upper = String(code || '').toUpperCase();
  if (upper === 'D' || upper === 'S20') return 'bg-[#FEE2E2] text-[#DC2626]';
  if (upper === 'S10' || upper === 'S3') return 'bg-[#FFEDD5] text-[#C2410C]';
  if (upper === 'R') return 'bg-[#FEF3C7] text-[#B45309]';
  if (upper === 'A') return 'bg-[#DBEAFE] text-[#1D4ED8]';
  if (upper === 'REIN') return 'bg-[#DCFCE7] text-[#15803D]';
  return 'bg-slate-100 text-slate-700';
};

export const getStatusChipClass = (status = '') => {
  switch (status) {
    case 'CLOSED':
      return 'bg-[#D1FAE5] text-[#065F46]';
    case 'WITH_CEO':
      return 'bg-[#EDE9FE] text-[#6D28D9]';
    case 'WITH_SMT':
      return 'bg-[#FEF3C7] text-[#B45309]';
    case 'AWAITING_RESPONSE':
      return 'bg-[#DBEAFE] text-[#1E40AF]';
    default:
      return 'bg-[#FEF3C7] text-[#92400E]';
  }
};

export const formatExecDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
