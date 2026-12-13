'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../../../../lib/api';

function TooltipBadge({ text }) {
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

    const estimatedHeight = 82;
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

const formatDisplayDate = (dateValue) => {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return String(dateValue);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export default function CeoReinstatementPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showInfo, setShowInfo] = useState(true);
  const [banner, setBanner] = useState(null);

  // Modal state
  const [selectedCase, setSelectedCase] = useState(null);
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [modalError, setModalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchDismissedCases = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const res = await api.get('/disciplinary/ceo-reinstatement');
      setCases(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (error) {
      console.error('Failed to fetch dismissed employees for re-instatement:', error);
      setCases([]);
      setBanner({
        type: 'error',
        text: error?.response?.data?.message || 'Unable to load dismissed employees.'
      });
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDismissedCases(true);
  }, []);

  const openReinstatementModal = (caseItem) => {
    setSelectedCase(caseItem);
    setReason('');
    setEffectiveDate(new Date().toISOString().slice(0, 10));
    setModalError('');
  };

  const closeReinstatementModal = () => {
    if (isSubmitting) return;
    setSelectedCase(null);
    setReason('');
    setEffectiveDate('');
    setModalError('');
  };

  const handleConfirmReinstatement = async (e) => {
    if (e) e.preventDefault();
    if (!selectedCase?._id) return;

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setModalError('Please enter a reason for re-instatement.');
      return;
    }
    if (!effectiveDate) {
      setModalError('Please select an effective date.');
      return;
    }

    try {
      setIsSubmitting(true);
      setModalError('');

      const res = await api.post(`/disciplinary/${selectedCase._id}/reinstate`, {
        reason: trimmedReason,
        effectiveDate
      });

      setSelectedCase(null);
      setReason('');
      setEffectiveDate('');
      setBanner({
        type: 'success',
        text: res.data?.message || 'Employee re-instated to payroll and HR Admin notified.'
      });
      await fetchDismissedCases(false);
    } catch (error) {
      setModalError(error?.response?.data?.message || 'Failed to complete re-instatement. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  const activeDismissedCases = cases.filter((c) => !c.reinstatement?.isReinstated);
  const reinstatedCases = cases.filter((c) => c.reinstatement?.isReinstated);

  return (
    <div className="min-h-screen bg-[#FAF8F4] p-6 sm:p-7 font-sans text-[#2D2A26] pb-24 relative">
      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold text-[#0D2B55] tracking-tight">
            Re-instatement
          </h1>
          <TooltipBadge text="Re-establish a previously dismissed employee back into payroll, with a reason and date." />
        </div>
        <p className="text-[12px] text-[#7C746C] mt-0.5 font-normal">
          Re-establish a previously terminated employee into the payroll system
        </p>
      </div>

      {/* Info Box */}
      <div className="bg-white border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-4 py-3.5 mb-5 shadow-2xs transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
              i
            </span>
            <h2 className="font-bold text-[#0D2B55] text-[13px]">
              How Re-instatement works
            </h2>
            <span className="bg-[#EDE9FE] text-[#6D28D9] text-[10px] px-2.5 py-0.5 rounded-full font-bold">
              CEO
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfo(!showInfo)}
            className="text-[11px] text-[#927029] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
          >
            {showInfo ? 'Hide' : 'Show'}
          </button>
        </div>
        {showInfo && (
          <ul className="mt-2.5 text-[12px] text-[#5A524C] space-y-1.5 list-disc pl-5 leading-relaxed">
            <li>Lists employees who were dismissed through a disciplinary case.</li>
            <li>The CEO may re-establish a previously terminated employee back into the payroll system &mdash; for example after a successful appeal, new evidence, or on compassionate grounds.</li>
            <li>Re-instating records the reason and date, reverses the dismissal on the case, and is written to the audit log. Only the CEO can do this.</li>
          </ul>
        )}
      </div>

      {/* Feedback Banner */}
      {banner?.text && (
        <div
          className={`mb-4 px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current/70 hover:text-current cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Dismissed Employees List */}
      <div className="space-y-4">
        {activeDismissedCases.length === 0 ? (
          <div className="text-center p-10 bg-white border border-[#E2DDD4] rounded-xl text-[#7C746C] text-xs shadow-2xs">
            No dismissed employees found awaiting re-instatement.
          </div>
        ) : (
          activeDismissedCases.map((c) => (
            <div key={c._id} className="bg-white border border-[#E2DDD4] rounded-xl overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 border-b border-[#EFECE6]">
                <h3 className="font-bold text-[#0D2B55] text-[15px] leading-snug">
                  {c.caseCode} · {c.employeeName}
                </h3>
                <p className="text-[12px] text-[#7C746C] mt-0.5">{c.offenceTitle}</p>
              </div>

              <div className="px-5 py-4 space-y-2.5">
                <div className="text-[12px] text-[#4A453E]">
                  Dismissed for: <span className="font-semibold text-[#111827]">{c.offenceTitle}</span> &mdash; {c.occurrence}
                </div>
                <div className="text-[12px] text-[#7C746C]">
                  {c.ceoNote || 'Dismissal upheld by CEO'}
                </div>

                <div className="pt-1 flex items-center gap-2.5 flex-wrap">
                  <span className="bg-[#FEE2E2] text-[#DC2626] px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                    Dismissed
                  </span>
                  {c.isInRecycleBin && (
                    <span className="bg-[#F3F4F6] text-[#4B5563] px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                      Moved to Recycle Bin by HR
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openReinstatementModal(c)}
                    className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer shadow-2xs"
                  >
                    Re-establish to payroll
                  </button>
                  <TooltipBadge text="Reverse a dismissal and restore the employee to payroll, with a reason and effective date." />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Re-instated History Section (Dynamic DB Records) */}
      {reinstatedCases.length > 0 && (
        <div className="mt-7 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
            Re-instated Records ({reinstatedCases.length})
          </div>
          {reinstatedCases.map((c) => (
            <div key={c._id} className="bg-white border border-[#E2DDD4] rounded-xl overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 border-b border-[#EFECE6] flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-[#0D2B55] text-[15px] leading-snug">
                    {c.caseCode} · {c.employeeName}
                  </h3>
                  <p className="text-[12px] text-[#7C746C] mt-0.5">{c.offenceTitle}</p>
                </div>
                <span className="bg-[#DCFCE7] text-[#15803D] px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
                  Re-instated
                </span>
              </div>
              <div className="px-5 py-3.5 space-y-1.5 text-[12px] text-[#4A453E]">
                <div>
                  Effective date: <span className="font-semibold text-[#111827]">{formatDisplayDate(c.reinstatement?.effectiveDate)}</span>
                </div>
                <div>
                  Reason: <span className="text-[#111827]">{c.reinstatement?.reason || '—'}</span>
                </div>
                <div className="text-[11px] text-[#6B7280]">
                  Previous decision ({c.reinstatement?.previousFinalAction || 'Dismissal'}) reversed on {formatDisplayDate(c.reinstatement?.reinstatedAt)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Re-establish to payroll Modal */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2DDD4] shadow-2xl w-full max-w-[540px] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#F0EDE6] flex items-center justify-between">
              <h3 className="font-bold text-[#0D2B55] text-[15px]">
                Re-establish {selectedCase.employeeName} to payroll
              </h3>
              <button
                type="button"
                onClick={closeReinstatementModal}
                disabled={isSubmitting}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleConfirmReinstatement}>
              <div className="p-6 space-y-4">
                <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-xl p-4">
                  <div className="font-bold text-[#0D2B55] text-[13px]">
                    {selectedCase.employeeName} &mdash; {selectedCase.designation}
                  </div>
                  <p className="text-[12px] text-[#5A524C] mt-1 leading-relaxed">
                    This reverses the dismissal from case {selectedCase.caseCode} ({selectedCase.offenceTitle}) and restores the employee into the payroll system. This action is recorded in the audit log.
                  </p>
                </div>

                {modalError && (
                  <div className="px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[11px] font-medium flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-[12px] font-semibold text-[#0D2B55] mb-1.5">
                    Reason for re-instatement
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. successful appeal, new evidence, compassionate grounds..."
                    className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs text-[#2D2A26] outline-none focus:border-[#0D2B55] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#0D2B55] mb-1.5">
                    Effective date
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full border border-[#D1D5DB] rounded-xl px-3 py-2.5 text-xs text-[#2D2A26] bg-white outline-none focus:border-[#0D2B55] transition-colors"
                  />
                </div>

                <p className="text-[11px] text-[#7C746C]">
                  Only the CEO can re-establish a terminated employee. Payroll and HR should be notified to restore records.
                </p>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-[#F0EDE6] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeReinstatementModal}
                  className="px-4 py-2 rounded-xl border border-[#D5CEBF] bg-white hover:bg-[#FAF8F4] text-[#2D2A26] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={isSubmitting || !reason.trim() || !effectiveDate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {isSubmitting ? 'Re-instating...' : 'Confirm re-instatement'}
                  </button>
                  <TooltipBadge text="Reverse the dismissal and restore the employee to payroll on the effective date." />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
