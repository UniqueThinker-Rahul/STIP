"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import api from '../../../../../lib/api'; // Adjust path depending on your folder depth

function TooltipBadge({ text }) {
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);

  const handleMouseEnter = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const tooltipWidth = 260;
    const margin = 12;

    let left = rect.left - 8;
    if (left + tooltipWidth > window.innerWidth - margin) {
      left = rect.right - tooltipWidth + 8;
    }
    if (left < margin) left = margin;

    const arrowLeft = Math.max(10, Math.min(tooltipWidth - 18, rect.left + rect.width / 2 - left - 4));

    setCoords({
      top: rect.bottom + 8,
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
        className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[10px] font-serif font-bold italic flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none"
        aria-label="Info"
      >
        i
      </button>
      {coords && (
        <span
          className="fixed z-[99999] pointer-events-none px-3.5 py-2.5 bg-[#0D2B55] text-white text-[12px] leading-snug font-normal rounded-xl shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left"
          style={{
            top: coords.top,
            left: coords.left,
            width: `${coords.width}px`,
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.32))'
          }}
        >
          <span
            className="absolute -top-1 w-2.5 h-2.5 bg-[#0D2B55] rotate-45"
            style={{ left: `${coords.arrowLeft}px` }}
          />
          <span className="relative z-10 block text-left font-normal">{text}</span>
        </span>
      )}
    </span>
  );
}

export default function HrCounsellingLog() {
  const [showInfoBox, setShowInfoBox] = useState(true);
  const [counsellings, setCounsellings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch all counselling logs from the HR endpoint
  const fetchAllCounsellings = async () => {
    try {
      const res = await api.get('/disciplinary/hr/counselling');
      setCounsellings(res.data?.data || []);
    } catch (error) {
      console.error("Failed to load HR counselling records", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllCounsellings();
  }, []);

  // Calculate Statistics
  const totalLogged = counsellings.length;
  const resolvedCount = counsellings.filter(c => c.outcome === 'Resolved' || c.outcome === 'No further action').length;
  const verbalCount = counsellings.filter(c => c.outcome === 'Verbal admonishment').length;
  const escalatedCount = counsellings.filter(c => c.outcome === 'Escalated to case' || c.outcome === 'Referred to EAP').length; // Adjust based on your exact escalate strings

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-4 sm:p-5 font-sans text-slate-800 pb-20">
      
      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-[20px] font-bold text-[#0D2B55] tracking-tight">
            Counselling Log
          </h1>
          <TooltipBadge text="A read-only record of all informal counselling logged by line managers." />
        </div>
        <p className="text-[11.5px] text-[#7C746C] mt-0.5 font-normal">
          Informal counselling recorded before formal cases — oversight
        </p>
      </div>

      {/* Info Box (keeps header bar visible when collapsed so user can click Show) */}
      <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-4 py-3 mb-4 shadow-xs transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
              i
            </span>
            <h2 className="font-bold text-[#0D2B55] text-[12.5px]">
              How the Counselling Log works
            </h2>
            <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[10px] px-2 py-0.5 rounded-full font-bold">
              HR Manager
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfoBox(!showInfoBox)}
            className="text-[11px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
          >
            {showInfoBox ? 'Hide' : 'Show'}
          </button>
        </div>
        {showInfoBox && (
          <ul className="mt-2.5 text-[11.5px] text-[#5A524C] space-y-1 list-disc pl-5 leading-relaxed">
            <li>Every informal counselling recorded by line managers, before it becomes (or instead of becoming) a formal case.</li>
            <li>Shows the issue, what was discussed, the outcome, and whether it was escalated to a case.</li>
            <li>Read-only oversight — it confirms that problems are being counselled and managed early across the company.</li>
          </ul>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
        <div className="bg-white border border-[#E2DDD4] rounded-xl px-4 py-3.5 shadow-2xs">
          <div className="text-[24px] font-bold text-[#0D7A6F] leading-tight">{totalLogged}</div>
          <div className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider mt-0.5">TOTAL LOGGED</div>
        </div>
        <div className="bg-white border border-[#E2DDD4] rounded-xl px-4 py-3.5 shadow-2xs">
          <div className="text-[24px] font-bold text-[#15803D] leading-tight">{resolvedCount}</div>
          <div className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider mt-0.5">RESOLVED</div>
        </div>
        <div className="bg-white border border-[#E2DDD4] rounded-xl px-4 py-3.5 shadow-2xs">
          <div className="text-[24px] font-bold text-[#D97706] leading-tight">{verbalCount}</div>
          <div className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider mt-0.5">VERBAL ADMONISHMENT</div>
        </div>
        <div className="bg-white border border-[#E2DDD4] rounded-xl px-4 py-3.5 shadow-2xs">
          <div className="text-[24px] font-bold text-[#7E22CE] leading-tight">{escalatedCount}</div>
          <div className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider mt-0.5">ESCALATED TO CASE</div>
        </div>
      </div>

      {/* Data Table Container */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Loader2 className="animate-spin text-[#0D2B55] mb-2" size={22} />
            <p className="text-xs text-[#7C746C]">Loading company logs...</p>
          </div>
        ) : counsellings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-6">
            <p className="text-xs text-[#7C746C]">No counselling records logged company-wide yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto p-3.5">
            <table className="w-full text-left text-[11.5px] whitespace-nowrap border-collapse">
              {/* Dark Navy Header with Gold Text */}
              <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">REF</th>
                  <th className="px-4 py-2.5">EMPLOYEE</th>
                  <th className="px-4 py-2.5">DEPT</th>
                  <th className="px-4 py-2.5">ISSUE</th>
                  <th className="px-4 py-2.5">DISCUSSED</th>
                  <th className="px-4 py-2.5">DATE</th>
                  <th className="px-4 py-2.5">OUTCOME</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {counsellings.map((c, idx) => {
                  const refId = c.refCode || `CN-200${idx + 1}`;
                  
                  return (
                    <tr key={c._id} className="hover:bg-[#FAF8F4]/50 transition-colors group">
                      <td className="px-4 py-3 font-bold text-[#0D2B55]">
                        {refId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0D2B55]">{c.employeeId?.personalDetails?.firstName} {c.employeeId?.personalDetails?.lastName}</div>
                        <div className="text-[10.5px] text-[#8C827A] mt-0.5">{c.employeeId?.employmentDetails?.jobTitle}</div>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-slate-700">
                        {c.employeeId?.employmentDetails?.department || c.employeeId?.employmentDetails?.officeLocation || 'Unknown'}
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-slate-700 max-w-[160px] truncate" title={c.issue}>
                        {c.issue}
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-slate-700 max-w-[220px] truncate" title={c.discussed}>
                        {c.discussed}
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-[#0D2B55] font-medium">
                        {new Date(c.date).toISOString().split('T')[0]}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.outcome === 'Resolved' ? 'bg-[#DCFCE7] text-[#15803D]' :
                          c.outcome === 'Verbal admonishment' ? 'bg-[#FEF3C7] text-[#92400E]' :
                          c.outcome === 'Referred to EAP' ? 'bg-[#DBEAFE] text-[#1E40AF]' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {c.outcome}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Buttons: Help & Guided Tour */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2 z-40">
        <button
          type="button"
          className="flex items-center gap-1.5 bg-[#C9A84C] hover:bg-[#B8963D] text-[#0D2B55] text-[11px] font-bold px-3.5 py-1.5 rounded-full shadow-md transition-all cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-white/80"></span>
          Help
        </button>
        <button
          type="button"
          className="flex items-center gap-1.5 bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-md transition-all cursor-pointer"
        >
          ? Guided tour
        </button>
      </div>

    </div>
  );
}