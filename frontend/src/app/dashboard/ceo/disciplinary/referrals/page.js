"use client";

import React, { useState, useEffect, useRef } from 'react';
import { X, Loader2 } from 'lucide-react';
import api from '../../../../../lib/api'; // Adjust path based on your folder structure
import EvidenceGallery, { EvidenceSourceFilter } from '../../../../../components/EvidenceGallery';

const ACTIONS = {
  A: "Admonishment (verbal warning)",
  R: "Written warning",
  S3: "3-day suspension (unpaid)",
  S10: "10-day suspension (unpaid)",
  S20: "20-day suspension (unpaid)",
  D: "Dismissal"
};

const extractActionCode = (rawAction = '') => {
  const trimmed = String(rawAction || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(S20|S10|S3|A|R|D)\b/i);
  if (match) return match[1].toUpperCase();
  const lower = trimmed.toLowerCase();
  if (lower.includes('admonishment') || lower.includes('verbal')) return 'A';
  if (lower.includes('written')) return 'R';
  if (lower.includes('3-day')) return 'S3';
  if (lower.includes('10-day')) return 'S10';
  if (lower.includes('20-day')) return 'S20';
  if (lower.includes('dismissal')) return 'D';
  return trimmed;
};

const extractActionLabel = (rawAction = '') => {
  const trimmed = String(rawAction || '').trim();
  if (!trimmed) return '';
  const code = extractActionCode(trimmed);
  const splitMatch = trimmed.match(/^(?:S20|S10|S3|A|R|D)\s*[—-]\s*(.+)$/i);
  if (splitMatch) return splitMatch[1].trim();
  if (ACTIONS[trimmed.toUpperCase()]) return ACTIONS[trimmed.toUpperCase()];
  if (ACTIONS[code] && trimmed.toUpperCase() === code) return ACTIONS[code];
  return trimmed.replace(/^\[.*?\]\s*/, '');
};

const getActionPillClass = (code = '') => {
  const upper = String(code || '').toUpperCase();
  if (upper === 'A') return 'bg-[#E0E7FF] text-[#4338CA]';
  if (upper === 'R') return 'bg-[#FEF3C7] text-[#B45309]';
  if (upper === 'S3' || upper === 'S10') return 'bg-[#FFEDD5] text-[#C2410C]';
  if (upper === 'S20' || upper === 'D') return 'bg-[#FEE2E2] text-[#B91C1C]';
  return 'bg-slate-100 text-slate-700';
};

const normalizeOffenceText = (str = '') =>
  String(str || '').replace(/^\d+\.\s*/, '').trim().toLowerCase();

const getRangeCodesForCase = (caseItem, dbOffences = []) => {
  const off = caseItem?.offences?.[0] || {};
  if (off.rangeMin && off.rangeMax) {
    return off.rangeMin === off.rangeMax ? [off.rangeMin] : [off.rangeMin, off.rangeMax];
  }
  const targetNorm = normalizeOffenceText(off.offence || '');
  if (!targetNorm || !Array.isArray(dbOffences) || dbOffences.length === 0) return [];

  const matched = dbOffences.find((item) => {
    const itemNorm = normalizeOffenceText(item?.offence || '');
    return itemNorm && (itemNorm === targetNorm || targetNorm.includes(itemNorm) || itemNorm.includes(targetNorm));
  });
  if (!matched) return [];

  const occ = String(off.occurrence || '').toLowerCase();
  let rangeStr = matched.first || '';
  if (occ.includes('2nd') || occ.includes('second')) rangeStr = matched.second || rangeStr;
  else if (occ.includes('3rd') || occ.includes('third')) rangeStr = matched.third || rangeStr;

  const parts = String(rangeStr || '')
    .split(/->|→|-/)
    .map((s) => extractActionCode(s))
    .filter(Boolean);
  if (parts.length === 2 && parts[0] === parts[1]) return [parts[0]];
  return parts;
};

const formatOccurrenceShort = (occurrence = '') => {
  const trimmed = String(occurrence || '').trim();
  if (!trimmed) return '1st';
  return trimmed.replace(/\s*occurrence/i, '').trim() || trimmed;
};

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
            left: coords.left,
            width: `${coords.width}px`,
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.28))'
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

const getSmtAction = (caseItem) =>
  caseItem?.smtRecommendation?.action ||
  caseItem?.smtRecommendation?.recommendedAction ||
  '';

const getSmtRationale = (caseItem) =>
  caseItem?.smtRecommendation?.rationale || '';

const isSmtForwardedCase = (caseItem) =>
  Boolean(
    String(getSmtAction(caseItem)).trim() ||
    String(getSmtRationale(caseItem)).trim() ||
    caseItem?.forwardedToSmtAt
  );

const getHrAction = (caseItem) =>
  caseItem?.hrRecommendedAction ||
  caseItem?.hrRecommendation?.hrRecommendedAction ||
  caseItem?.hrRecommendation?.action ||
  '';

const getHrRationale = (caseItem) =>
  caseItem?.hrRationale ||
  caseItem?.hrRecommendation?.hrRationale ||
  caseItem?.hrRecommendation?.rationale ||
  '';

const getLineManagerName = (caseItem) => {
  if (caseItem?.raisedByName) return caseItem.raisedByName;
  if (caseItem?.history?.manager?.name) return caseItem.history.manager.name;
  const first = caseItem?.raisedBy?.personalDetails?.firstName || '';
  const last = caseItem?.raisedBy?.personalDetails?.lastName || '';
  return `${first} ${last}`.trim();
};

const getLineManagerDetails = (caseItem) =>
  caseItem?.statement ||
  caseItem?.history?.hrNotes ||
  caseItem?.description ||
  '';

const formatAuditDateTime = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const getRealTimeAuditTrail = (caseItem) => {
  if (!Array.isArray(caseItem?.auditTrail)) return [];
  return caseItem.auditTrail.map((entry, idx) => ({
    id: entry._id || `${entry.timestamp || 'entry'}-${idx}`,
    timestampText: formatAuditDateTime(entry.timestamp || entry.createdAt),
    actor: entry.actorRole || entry.actorName || '',
    message: entry.action || '',
    details: entry.details || ''
  }));
};

export default function CEOReferrals() {
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState([]);
  const [dbOffences, setDbOffences] = useState([]);
  const [showInfo, setShowInfo] = useState(true);

  // Modal states
  const [activeModal, setActiveModal] = useState(null); // 'history' or 'decision'
  const [selectedCase, setSelectedCase] = useState(null);
  const [decisionData, setDecisionData] = useState({ action: '', note: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');

  useEffect(() => {
    fetchReferrals();
  }, []);

  const fetchReferrals = async () => {
    try {
      setLoading(true);
      // Fetch cases and offences catalog dynamically from DB
      const [queueRes, offencesRes] = await Promise.all([
        api.get('/disciplinary/hr-queue'),
        api.get('/offences').catch(() => ({ data: { data: [] } }))
      ]);
      const allCases = queueRes.data?.data || [];
      const ceoCases = allCases.filter(c => c.hrWorkflowStatus === 'WITH_CEO');
      setCases(ceoCases);
      setDbOffences(Array.isArray(offencesRes.data?.data) ? offencesRes.data.data : []);
    } catch (error) {
      console.error("Failed to fetch CEO referrals:", error);
    } finally {
      setLoading(false);
    }
  };

  const openHistoryModal = (caseItem) => {
    setSelectedCase(caseItem);
    setEvidenceSourceFilter('ALL');
    setActiveModal('history');
  };

  const openDecisionModal = (caseItem) => {
    setSelectedCase(caseItem);
    setDecisionData({ action: '', note: '' });
    setActiveModal('decision');
  };

  const closeModal = () => {
    setActiveModal(null);
    setSelectedCase(null);
  };

  const submitDecision = async () => {
    if (!decisionData.action || !selectedCase?._id) return;
    setIsSubmitting(true);
    try {
      await api.post(`/disciplinary/${selectedCase._id}/record-decision`, {
        finalAction: decisionData.action,
        ceoNote: decisionData.note,
        status: 'CLOSED',
        hrWorkflowStatus: 'CLOSED'
      });
      closeModal();
      fetchReferrals();
    } catch (error) {
      console.error("Error submitting decision:", error);
      alert(error?.response?.data?.message || "Failed to submit decision. Please try again.");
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

  return (
    <div className="min-h-screen bg-[#FAF8F4] p-6 sm:p-7 font-sans text-[#2D2A26] pb-24 relative">

      {/* Header */}
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold text-[#0D2B55] tracking-tight">
            Referrals — CEO Decision
          </h1>
          <TooltipBadge text="Cases forwarded by HR or the SMT. You make the final decision, within the offence range." />
        </div>
        <p className="text-[12px] text-[#7C746C] mt-0.5 font-normal">
          Cases forwarded by HR, or recommended by the SMT
        </p>
      </div>

      {/* Info Box (collapsed keeps header bar visible with Show button) */}
      <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-4 py-3 mb-5 shadow-2xs transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
              i
            </span>
            <h2 className="font-bold text-[#0D2B55] text-[13px]">
              How Referrals works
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
            <li>Cases HR forwarded directly to you, or that came up through the SMT with a recommendation.</li>
            <li>Where the SMT has recommended an action, it is shown here — you may follow it or decide differently, within the offence range.</li>
            <li>Click &ldquo;View full case history&rdquo; to see everything on the case prior: the counselling, the line manager&apos;s statement, the HR investigation, witness statements, uploaded evidence, any Jury of Peers finding, recommendations and the audit trail.</li>
            <li>The Table of Charges is in your menu — it lists every offence and its penalties (verbal warning, written warning, suspension or dismissal) by occurrence.</li>
            <li>Your decision is final and closes the case.</li>
          </ul>
        )}
      </div>

      {/* Case List */}
      <div className="space-y-4">
        {cases.length === 0 ? (
          <div className="text-center p-10 bg-white border border-[#E2DDD4] rounded-xl text-[#7C746C] text-xs shadow-2xs">
            No cases currently requiring CEO decision.
          </div>
        ) : (
          cases.map((c) => {
            const caseId = c.caseId || `DC-${c._id.slice(-4).toUpperCase()}`;
            const empName = `${c.employeeId?.personalDetails?.firstName || ''} ${c.employeeId?.personalDetails?.lastName || ''}`.trim() || 'Staff Member';
            const offence = c.offences?.[0] || {};
            const offenceText = offence.offence || '';
            const shortOcc = formatOccurrenceShort(offence.occurrence || '');
            const rangeCodes = getRangeCodesForCase(c, dbOffences);
            const isSmtCase = isSmtForwardedCase(c);
            const smtAction = getSmtAction(c);
            const smtActionCode = extractActionCode(smtAction);
            const smtActionLabel = extractActionLabel(smtAction);
            const smtRationale = getSmtRationale(c);
            const hrAction = getHrAction(c);
            const hrActionCode = extractActionCode(hrAction);
            const hrActionLabel = extractActionLabel(hrAction);
            const hrRationale = getHrRationale(c);
            const findings = c.investigationDetails?.findings || c.investigationSummary || '';

            return (
              <div key={c._id} className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">

                {/* Case Header */}
                <div className="mb-3">
                  <h3 className="font-bold text-[#0D2B55] text-[15px] leading-snug">
                    {caseId} · {empName}
                  </h3>
                  {offenceText && (
                    <p className="text-[12px] text-[#7C746C] mt-0.5">{offenceText}</p>
                  )}
                </div>

                {/* Vertical Metadata Lines */}
                <div className="space-y-1.5 text-[12px] text-[#4A453E]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>Occurrence:</span>
                    <span className="font-bold text-[#0D2B55]">{shortOcc}</span>
                    {rangeCodes.length > 0 && (
                      <>
                        <span>— range</span>
                        <span className="inline-flex items-center gap-1">
                          {rangeCodes.map((code, idx) => (
                            <React.Fragment key={`${code}-${idx}`}>
                              {idx > 0 && <span className="text-[#9E978E]">&rarr;</span>}
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${getActionPillClass(code)}`}>
                                {code}
                              </span>
                            </React.Fragment>
                          ))}
                        </span>
                      </>
                    )}
                  </div>

                  <div>
                    <span>Route: </span>
                    <span className="font-semibold text-[#0D2B55]">
                      {isSmtCase ? 'HR → SMT → CEO' : 'HR → CEO (direct)'}
                    </span>
                  </div>

                  {hrAction && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>HR recommends:</span>
                      {hrActionCode && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${getActionPillClass(hrActionCode)}`}>
                          {hrActionCode}
                        </span>
                      )}
                      <span className="font-medium text-[#2D2A26]">{hrActionLabel}</span>
                    </div>
                  )}
                </div>

                {/* HR Rationale Box */}
                {hrRationale && (
                  <div className="mt-2.5 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg px-3.5 py-2 text-[12px] italic text-[#4A453E] break-words">
                    HR rationale: &ldquo;{hrRationale}&rdquo;
                  </div>
                )}

                {/* Investigation Line */}
                {findings && (
                  <div className="mt-2.5 text-[12px] text-[#4A453E]">
                    <span className="font-semibold text-[#2D2A26]">Investigation:</span> {findings}
                  </div>
                )}

                {/* SMT Recommendation Box */}
                {isSmtCase && (
                  <div className="mt-3 bg-[#FFF9F2] border border-[#F5E0C8] rounded-xl px-4 py-3">
                    <div className="text-[11px] font-bold text-[#9A3412] mb-1">
                      SMT recommendation
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[#2D2A26]">
                      {smtActionCode && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${getActionPillClass(smtActionCode)}`}>
                          {smtActionCode}
                        </span>
                      )}
                      <span>{smtActionLabel || smtAction}</span>
                    </div>
                    {smtRationale && (
                      <p className="text-[11.5px] text-[#5A524C] mt-1">{smtRationale}</p>
                    )}
                  </div>
                )}

                {/* Footer Actions */}
                <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-1">
                  <span className="bg-[#EDE9FE] text-[#6D28D9] px-3 py-1 rounded-full text-[11px] font-bold">
                    With CEO
                  </span>

                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openHistoryModal(c)}
                      className="bg-white border border-[#D1D5DB] hover:bg-[#FAF8F4] text-[#0D2B55] px-3.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer"
                    >
                      View full case history
                    </button>
                    <TooltipBadge text="Open the full 9-step case record: prior counselling, line manager statement, HR investigation, witness statements, uploaded evidence, Jury of Peers, recommendations, and audit trail." />
                  </div>

                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openDecisionModal(c)}
                      className="bg-[#0D2B55] hover:bg-[#153B70] text-white px-4 py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer shadow-2xs"
                    >
                      Make final decision
                    </button>
                    <TooltipBadge text="Choose the final disciplinary action within the offence range and close the case." />
                  </div>
                </div>

              </div>
            );
          })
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

      {/* FULL CASE HISTORY MODAL */}
      {activeModal === 'history' && selectedCase && (() => {
        const isSmtCase = isSmtForwardedCase(selectedCase);
        const smtAction = getSmtAction(selectedCase);
        const smtRationale = getSmtRationale(selectedCase);
        const hrAction = getHrAction(selectedCase);
        const hrRationale = getHrRationale(selectedCase);
        const lineManagerName = getLineManagerName(selectedCase);
        const witnesses = Array.isArray(selectedCase.investigationDetails?.witnesses)
          ? selectedCase.investigationDetails.witnesses
          : Array.isArray(selectedCase.history?.witnesses)
            ? selectedCase.history.witnesses
            : [];
        const evidenceList = Array.isArray(selectedCase.attachedFiles) && selectedCase.attachedFiles.length > 0
          ? selectedCase.attachedFiles
          : Array.isArray(selectedCase.evidenceFiles) && selectedCase.evidenceFiles.length > 0
            ? selectedCase.evidenceFiles
            : [];
        const auditEntries = getRealTimeAuditTrail(selectedCase);

        return (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden flex flex-col h-[90vh]">

              <div className="bg-[#0f172a] px-6 py-4 flex items-center justify-between text-white shrink-0">
                <h3 className="font-bold text-lg">
                  Full case history — {selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}
                </h3>
                <button onClick={closeModal} className="text-gray-300 hover:text-white"><X size={20} /></button>
              </div>

              <div className="p-6 overflow-y-auto bg-gray-50 space-y-4">

                {/* 1. Employee & Charge */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">1</span>
                    Employee & Charge
                  </h4>
                  <div className="grid grid-cols-[150px_1fr] gap-y-2 text-[13px]">
                    <div className="font-bold text-gray-600">Employee</div>
                    <div>{selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName} — {selectedCase.employeeId?.employmentDetails?.jobTitle}</div>

                    <div className="font-bold text-gray-600">Department</div>
                    <div>{selectedCase.employeeId?.employmentDetails?.department || selectedCase.employeeId?.employmentDetails?.officeLocation}</div>

                    <div className="font-bold text-gray-600">Supervisor (Line Manager)</div>
                    <div className="font-medium text-[#0f172a]">{lineManagerName}</div>

                    <div className="font-bold text-gray-600 mt-2">Offence</div>
                    <div className="mt-2 font-medium text-[#0f172a]">{selectedCase.offences?.[0]?.offence}</div>

                    <div className="font-bold text-gray-600">Occurrence</div>
                    <div>{selectedCase.offences?.[0]?.occurrence}</div>
                  </div>
                </div>

                {/* 2. Counselling before the case */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-3 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">2</span>
                    Counselling before the case
                  </h4>
                  <p className="text-[13px] text-gray-500 italic">No counselling recorded for this employee.</p>
                </div>

                {/* 3. Case raised by line manager */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">3</span>
                    Case raised by the line manager
                  </h4>
                  <div className="grid grid-cols-[150px_1fr] gap-y-2 text-[13px] mb-4">
                    <div className="font-bold text-gray-600 uppercase text-xs">Line Manager</div>
                    <div>{lineManagerName}</div>
                    <div className="font-bold text-gray-600 uppercase text-xs">Date Raised</div>
                    <div>{selectedCase.dateRaised ? new Date(selectedCase.dateRaised).toLocaleDateString() : new Date(selectedCase.createdAt).toLocaleDateString()}</div>
                    <div className="font-bold text-gray-600 uppercase text-xs">LM Recommended</div>
                    <div className="font-bold text-orange-600">{selectedCase.offences?.[0]?.action}</div>
                  </div>
                  {selectedCase.isSerious && (
                    <div className="text-[13px] bg-red-50 text-red-800 p-2 rounded inline-block font-bold mb-3 text-xs">
                      ⚠ Flagged as a serious offence — reported to HR immediately
                    </div>
                  )}
                  <div className="text-[11px] font-bold text-gray-600 uppercase mb-1">Details reported by line manager</div>
                  <p className="text-[13px] text-gray-700 bg-gray-50 p-3 border border-gray-200 rounded whitespace-pre-wrap">
                    {getLineManagerDetails(selectedCase)}
                  </p>
                </div>

                {/* 4. HR Investigation */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">4</span>
                    HR Investigation
                  </h4>
                  <div className="space-y-4 text-[13px]">
                    <div>
                      <div className="font-bold text-gray-600 uppercase text-[11px] mb-1">Findings</div>
                      <div className="text-gray-800">{selectedCase.investigationDetails?.findings || selectedCase.investigationSummary}</div>
                    </div>
                    <div>
                      <div className="font-bold text-gray-600 uppercase text-[11px] mb-1">Discussion with Line Manager</div>
                      <div className="text-gray-800">{selectedCase.investigationDetails?.discussionManager || selectedCase.history?.discussionManager}</div>
                    </div>
                    <div>
                      <div className="font-bold text-gray-600 uppercase text-[11px] mb-1">Discussion with Employee</div>
                      <div className="text-gray-800">{selectedCase.investigationDetails?.discussionEmployee || selectedCase.history?.discussionEmployee}</div>
                    </div>
                  </div>
                </div>

                {/* 5. Witness statements */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center justify-between mb-4 border-b pb-2">
                    <span className="flex items-center gap-2">
                      <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">5</span>
                      Witness statements
                    </span>
                    <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs">{witnesses.length}</span>
                  </h4>
                  {witnesses.length === 0 ? (
                    <p className="text-[13px] text-gray-500 italic">No witness statements recorded.</p>
                  ) : (
                    <div className="space-y-3 text-[13px]">
                      {witnesses.map((w, idx) => (
                        <div key={idx} className="bg-gray-50 border border-gray-200 rounded p-3">
                          <div className="font-bold text-[#0f172a] mb-1">{w.name}</div>
                          <div className="text-gray-700 italic">"{w.statement}"</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 6. Evidence */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-3 border-b pb-2">
                    <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2">
                      <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">6</span>
                      Evidence
                    </h4>
                    <EvidenceSourceFilter
                      files={evidenceList}
                      evidenceDetails={selectedCase.evidenceDetails}
                      value={evidenceSourceFilter}
                      onChange={setEvidenceSourceFilter}
                    />
                  </div>
                  <EvidenceGallery
                    files={evidenceList}
                    evidenceDetails={selectedCase.evidenceDetails}
                    sourceFilter={evidenceSourceFilter}
                    emptyText="No documents or images uploaded."
                  />
                </div>

                {/* 7. Escalation & Recommendations */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">7</span>
                    Escalation & recommendations
                  </h4>
                  <div className="grid grid-cols-[150px_1fr] gap-y-3 text-[13px]">
                    <div className="font-bold text-gray-600 uppercase text-[11px]">Route</div>
                    <div className="font-medium text-[#0f172a]">{isSmtCase ? 'HR → SMT → CEO' : 'HR → CEO (direct)'}</div>

                    {isSmtCase ? (
                      <>
                        <div className="font-bold text-gray-600 uppercase text-[11px]">SMT Recommended</div>
                        <div className="font-bold text-red-700">{smtAction}</div>
                        {smtRationale && (
                          <>
                            <div className="font-bold text-gray-600 uppercase text-[11px]">SMT Rationale</div>
                            <div className="text-gray-700 italic">"{smtRationale}"</div>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        {hrAction && (
                          <>
                            <div className="font-bold text-gray-600 uppercase text-[11px]">HR Recommended</div>
                            <div className="font-bold text-[#0f172a]">{hrAction}</div>
                          </>
                        )}
                        {hrRationale && (
                          <>
                            <div className="font-bold text-gray-600 uppercase text-[11px]">HR Rationale</div>
                            <div className="text-gray-700 italic">"{hrRationale}"</div>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* 8. Employee response & decision */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-gray-200 text-gray-800 rounded-full w-5 h-5 flex items-center justify-center text-xs">8</span>
                    Employee response & decision
                  </h4>
                  <div className="grid grid-cols-[150px_1fr] gap-y-3 text-[13px]">
                    <div className="font-bold text-gray-600 uppercase text-[11px]">Employee Response</div>
                    <div className="text-gray-700 bg-gray-50 border border-gray-200 p-3 rounded">{selectedCase.employeeResponse}</div>

                    <div className="font-bold text-gray-600 uppercase text-[11px] mt-2">Current Status</div>
                    <div className="mt-2">
                      <span className="bg-[#f3e8ff] text-[#6b21a8] px-3 py-1 rounded text-[11px] font-bold border border-[#e9d5ff]">
                        {selectedCase.hrWorkflowStatus}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 9. Audit trail */}
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                  <h4 className="font-bold text-[#0f172a] text-sm flex items-center gap-2 mb-4 border-b pb-2">
                    <span className="bg-[#0f172a] text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">9</span>
                    Audit trail
                  </h4>
                  {auditEntries.length === 0 ? (
                    <p className="text-[13px] text-gray-500 italic">No audit trail entries recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-gray-200 text-[13px]">
                      {auditEntries.map((item) => (
                        <div key={item.id} className="py-3 first:pt-0 last:pb-0 text-gray-600">
                          {item.timestampText && <span>{item.timestampText}</span>}
                          {item.timestampText && item.actor && <span className="mx-1.5">·</span>}
                          {item.actor && <span className="font-bold text-gray-800">{item.actor}</span>}
                          {item.message ? <span> — {item.message}</span> : null}
                          {item.details ? <span className="text-gray-500"> ({item.details})</span> : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            </div>
          </div>
        );
      })()}

      {/* MAKE FINAL DECISION MODAL */}
      {activeModal === 'decision' && selectedCase && (() => {
        const isSmtCase = isSmtForwardedCase(selectedCase);
        const smtAction = getSmtAction(selectedCase);
        const smtRationale = getSmtRationale(selectedCase);
        const hrAction = getHrAction(selectedCase);
        const hrRationale = getHrRationale(selectedCase);

        return (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl overflow-hidden flex flex-col">

              <div className="flex justify-between items-center px-6 py-5 border-b border-gray-200">
                <h3 className="font-bold text-[18px] text-[#0f172a]">
                  CEO decision — {selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}
                </h3>
                <button onClick={closeModal} className="text-gray-400 hover:text-gray-800 transition-colors"><X size={20} /></button>
              </div>

              <div className="p-6 space-y-6">

                {/* Employee Intro */}
                <div>
                  <h4 className="font-bold text-[#0f172a] text-[16px] mb-1">
                    {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName}
                  </h4>
                  <p className="text-[13px] text-gray-600">
                    {selectedCase.offences?.[0]?.offence} — {selectedCase.offences?.[0]?.occurrence}
                  </p>
                </div>

                {/* Recommendation Block */}
                <div className="space-y-3">
                  {isSmtCase ? (
                    <div className="bg-red-50 border border-red-100 rounded-lg p-4">
                      <div className="text-[12px] font-bold text-red-800 uppercase mb-1">SMT recommended</div>
                      <div className="font-bold text-red-900 text-sm">
                        {smtAction}
                      </div>
                      {smtRationale && (
                        <div className="text-[13px] text-red-800 mt-2 italic">
                          "{smtRationale}"
                        </div>
                      )}
                    </div>
                  ) : (
                    hrAction && (
                      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
                        <div className="text-[12px] font-bold text-blue-800 uppercase mb-1">HR recommended</div>
                        <div className="font-bold text-[#0f172a] text-sm">
                          {hrAction}
                        </div>
                        {hrRationale && (
                          <div className="text-[13px] text-gray-600 mt-2">
                            {hrRationale}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                {/* Form Input */}
                <div className="border-t border-gray-200 pt-5 space-y-4">
                  <div>
                    <label className="block text-[13px] font-bold text-[#0f172a] mb-2">Final action for each offence</label>
                    <p className="text-[12px] text-gray-500 mb-2 truncate">{selectedCase.offences?.[0]?.offence}</p>
                    <select
                      className="w-full border border-gray-300 rounded-lg p-2.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      value={decisionData.action}
                      onChange={(e) => setDecisionData({ ...decisionData, action: e.target.value })}
                    >
                      <option value="">— Select final decision —</option>
                      {Object.entries(ACTIONS).map(([key, label]) => (
                        <option key={key} value={label}>{key} — {label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[13px] font-bold text-[#0f172a] mb-2">Note (optional)</label>
                    <textarea
                      className="w-full border border-gray-300 rounded-lg p-3 text-sm min-h-[80px] focus:outline-none focus:ring-1 focus:ring-blue-500"
                      placeholder="Any final notes from the CEO..."
                      value={decisionData.note}
                      onChange={(e) => setDecisionData({ ...decisionData, note: e.target.value })}
                    />
                  </div>
                </div>

              </div>

              {/* Footer */}
              <div className="border-t border-gray-200 px-6 py-4 bg-gray-50 flex justify-end gap-3 rounded-b-lg">
                <button onClick={closeModal} className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:text-gray-900 transition-colors">
                  Cancel
                </button>
                <button
                  onClick={submitDecision}
                  disabled={!decisionData.action || isSubmitting}
                  className="bg-[#0f172a] text-white text-sm font-bold px-6 py-2.5 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isSubmitting ? 'Recording...' : 'Record final decision'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}