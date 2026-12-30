'use client';

import React, { useState, useEffect } from 'react';
import {
  X, AlertCircle, Gavel, Loader2
} from 'lucide-react';
import api from '../../../../lib/api';
import EvidenceGallery, { EvidenceSourceFilter } from '../../../../components/EvidenceGallery';

const normalizeOffenceText = (str = '') =>
  String(str || '').replace(/^\d+\.\s*/, '').trim().toLowerCase();

const resolveDynamicRange = (rawCase, offenceFullText, occurrenceStr, dbOffences = []) => {
  const directRange = rawCase?.offense?.range || rawCase?.offences?.[0]?.range;
  if (directRange) return directRange;

  const minAction = rawCase?.offense?.minRange || rawCase?.offences?.[0]?.rangeMin || rawCase?.offences?.[0]?.minAction;
  const maxAction = rawCase?.offense?.maxRange || rawCase?.offences?.[0]?.rangeMax || rawCase?.offences?.[0]?.maxAction;
  if (minAction && maxAction) {
    return minAction === maxAction ? minAction : `${minAction} → ${maxAction}`;
  }

  const targetNorm = normalizeOffenceText(offenceFullText);
  if (targetNorm && Array.isArray(dbOffences) && dbOffences.length > 0) {
    const matched = dbOffences.find((item) => {
      const itemNorm = normalizeOffenceText(item?.offence || '');
      return itemNorm && (itemNorm === targetNorm || targetNorm.includes(itemNorm) || itemNorm.includes(targetNorm));
    });
    if (matched) {
      const occ = String(occurrenceStr || '').toLowerCase();
      let rangeStr = matched.first || '';
      if (occ.includes('2nd') || occ.includes('second')) rangeStr = matched.second || rangeStr;
      else if (occ.includes('3rd') || occ.includes('third')) rangeStr = matched.third || rangeStr;
      if (rangeStr) return rangeStr.replace(/->/g, '→');
    }
  }

  return '';
};

const normalizeCase = (rawCase, dbOffences = []) => {
  const firstName = rawCase?.employee?.name
    ? rawCase.employee.name.split(' ')[0]
    : rawCase?.employeeId?.personalDetails?.firstName || 'Unknown';
  const lastName = rawCase?.employee?.name
    ? rawCase.employee.name.split(' ').slice(1).join(' ')
    : rawCase?.employeeId?.personalDetails?.lastName || 'Employee';

  const primaryOffence = rawCase?.offences?.[0] || {};
  const offenceFullText =
    rawCase?.offense?.title ||
    primaryOffence?.offence ||
    'Offence details unavailable';

  const offenceCodeMatch = offenceFullText.match(/^(\d+)\.\s*(.*)$/);
  const offenceId = rawCase?.offense?.id || (offenceCodeMatch ? offenceCodeMatch[1] : '—');
  const offenceTitle = offenceCodeMatch ? offenceCodeMatch[2] : offenceFullText;
  const occurrenceStr = rawCase?.offense?.occurrence || primaryOffence?.occurrence || '1st';
  const rangeDisplay = resolveDynamicRange(rawCase, offenceFullText, occurrenceStr, dbOffences);

  return {
    _id: rawCase._id,
    caseCode: rawCase.caseId || rawCase.caseCode || `DC-${String(rawCase._id || '').slice(-4).toUpperCase()}`,
    hrWorkflowStatus: rawCase.hrWorkflowStatus || 'WITH_SMT',
    employee: {
      name: rawCase?.employee?.name || `${firstName} ${lastName}`.trim(),
      department:
        rawCase?.employee?.department ||
        rawCase?.employeeId?.employmentDetails?.jobTitle ||
        rawCase?.employeeId?.employmentDetails?.department ||
        'N/A',
      location:
        rawCase?.employee?.location ||
        rawCase?.employeeId?.employmentDetails?.officeLocation ||
        'N/A'
    },
    offense: {
      id: offenceId,
      title: offenceTitle,
      fullText: offenceFullText,
      occurrence: occurrenceStr,
      range: rangeDisplay
    },
    assignedSmt:
      rawCase?.assignedSmt ||
      rawCase?.smtMemberName ||
      rawCase?.forwardedToSmtName ||
      rawCase?.smtMember ||
      'Unassigned',
    hrRecommendation: {
      action:
        rawCase?.hrRecommendation?.action ||
        rawCase?.hrRecommendedAction ||
        'Pending HR recommendation',
      rationale:
        rawCase?.hrRecommendation?.rationale ||
        rawCase?.hrRationale ||
        'No HR rationale provided.'
    },
    investigationSummary:
      rawCase?.investigationSummary ||
      rawCase?.investigationDetails?.findings ||
      'No investigation findings recorded.',
    juryOfPeers: {
      status:
        rawCase?.juryOfPeers?.status ||
        rawCase?.juryDetails?.finding ||
        'Not activated',
      recommends:
        rawCase?.juryOfPeers?.recommends ||
        rawCase?.juryDetails?.recommendedAction ||
        'None',
      panelNotes:
        rawCase?.juryOfPeers?.panelNotes ||
        rawCase?.juryDetails?.panelNotes ||
        '',
      members:
        rawCase?.juryOfPeers?.members ||
        rawCase?.juryDetails?.juryMembers ||
        []
    },
    history: {
      chargeDate:
        rawCase?.history?.chargeDate ||
        (rawCase?.createdAt ? new Date(rawCase.createdAt).toISOString().slice(0, 10) : 'N/A'),
      manager: {
        name: rawCase?.history?.manager?.name || rawCase?.raisedByName || 'Line Manager',
        date:
          rawCase?.history?.manager?.date ||
          (rawCase?.createdAt ? new Date(rawCase.createdAt).toISOString().slice(0, 10) : 'N/A')
      },
      managerAction:
        rawCase?.history?.managerAction ||
        primaryOffence?.action ||
        'Not specified',
      isSerious: Boolean(rawCase?.history?.isSerious ?? rawCase?.isSerious),
      hrReviewDate:
        rawCase?.history?.hrReviewDate ||
        (rawCase?.noticeDate ? new Date(rawCase.noticeDate).toISOString().slice(0, 10) : 'N/A'),
      hrNotes:
        rawCase?.history?.hrNotes ||
        rawCase?.incidentDetails ||
        rawCase?.description ||
        offenceFullText,
      discussionManager:
        rawCase?.history?.discussionManager ||
        rawCase?.investigationDetails?.discussionManager ||
        'No discussion notes with line manager recorded.',
      discussionEmployee:
        rawCase?.history?.discussionEmployee ||
        rawCase?.investigationDetails?.discussionEmployee ||
        'No discussion notes with employee recorded.',
      witnesses: Array.isArray(rawCase?.history?.witnesses)
        ? rawCase.history.witnesses
        : Array.isArray(rawCase?.investigationDetails?.witnesses)
          ? rawCase.investigationDetails.witnesses
          : [],
      attachedFiles: Array.isArray(rawCase?.attachedFiles)
        ? rawCase.attachedFiles
        : Array.isArray(rawCase?.evidenceFiles)
          ? rawCase.evidenceFiles
          : [],
      evidenceDetails: Array.isArray(rawCase?.evidenceDetails) ? rawCase.evidenceDetails : [],
      evidence:
        rawCase?.history?.evidence ||
        (Array.isArray(rawCase?.evidenceFiles) && rawCase.evidenceFiles.length > 0
          ? `${rawCase.evidenceFiles.length} file(s) attached`
          : 'No documents or images uploaded.'),
      escalation: rawCase?.history?.escalation || 'HR → SMT → CEO',
      employeeResponse:
        rawCase?.history?.employeeResponse ||
        rawCase?.employeeResponse ||
        'No response recorded.'
    }
  };
};

// Render range badges: e.g. R → D
const renderRangeBadges = (rangeStr) => {
  if (!rangeStr) return null;
  const parts = rangeStr.split(/→|->|to|-/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 2) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="bg-[#FEF9C3] text-[#CA8A04] px-1.5 py-0.5 text-[10px] font-bold rounded">
          {parts[0]}
        </span>
        <span className="text-slate-400 text-xs">&rarr;</span>
        <span className="bg-[#FEE2E2] text-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold rounded">
          {parts[1]}
        </span>
      </span>
    );
  }
  return <span className="font-medium text-slate-800">{rangeStr}</span>;
};

// Render action badge: e.g. [S3] 3-day suspension (unpaid)
const renderActionBadge = (actionStr) => {
  if (!actionStr) return null;
  let code = '';
  let label = String(actionStr).trim();
  const match = label.match(/^\[(.*?)\]\s*(.*)$/);
  if (match) {
    code = match[1];
    label = match[2];
  } else if (/dismissal/i.test(label)) {
    code = 'D';
  } else if (/3-day/i.test(label)) {
    code = 'S3';
  } else if (/10-day/i.test(label)) {
    code = 'S10';
  } else if (/20-day/i.test(label)) {
    code = 'S20';
  } else if (/written warning|reprimand/i.test(label)) {
    code = 'R';
  } else if (/admonishment|verbal/i.test(label)) {
    code = 'A';
  }

  const getBadgeStyle = (c) => {
    if (c === 'D') return 'bg-[#FEE2E2] text-[#DC2626]';
    if (c?.startsWith('S')) return 'bg-[#FFEDD5] text-[#EA580C]';
    if (c === 'R') return 'bg-[#FEF9C3] text-[#CA8A04]';
    return 'bg-[#E0E7FF] text-[#4F46E5]';
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      {code && (
        <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${getBadgeStyle(code)}`}>
          {code}
        </span>
      )}
      <span className="text-slate-800 font-normal">{label}</span>
    </span>
  );
};

// Extract witness names
const getWitnessNames = (c) => {
  const witnesses = c?.history?.witnesses;
  if (Array.isArray(witnesses) && witnesses.length > 0) {
    return witnesses
      .map((w) => (typeof w === 'string' ? w : w.name))
      .filter(Boolean)
      .join(', ');
  }
  return 'None recorded';
};

export default function SMTReferralsPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // UI State
  const [showGuide, setShowGuide] = useState(true);
  const [showTooltip, setShowTooltip] = useState(false);

  // Modals State
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState(null);
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');

  useEffect(() => {
    setEvidenceSourceFilter('ALL');
  }, [selectedCase?._id, historyModalOpen]);

  const [recommendModalOpen, setRecommendModalOpen] = useState(false);
  const [recommendationData, setRecommendationData] = useState({ action: '', rationale: '' });
  const [submitting, setSubmitting] = useState(false);

  const fetchSmtReferrals = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const [queueRes, offencesRes] = await Promise.all([
        api.get('/disciplinary/hr-queue'),
        api.get('/offences').catch(() => ({ data: { data: [] } }))
      ]);
      const allCases = queueRes.data?.data || [];
      const dbOffences = Array.isArray(offencesRes.data?.data) ? offencesRes.data.data : [];
      const smtForwardedCases = allCases
        .filter((c) => c.hrWorkflowStatus === 'WITH_SMT')
        .map((c) => normalizeCase(c, dbOffences));

      setCases(smtForwardedCases);
    } catch (error) {
      console.error('Failed to fetch SMT referrals:', error);
      setErrorMsg(error?.response?.data?.message || 'Failed to load SMT referrals.');
      setCases([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSmtReferrals();
  }, []);

  const openHistory = (caseData) => {
    setSelectedCase(caseData);
    setHistoryModalOpen(true);
  };

  const openRecommend = (caseData) => {
    setSelectedCase(caseData);
    setRecommendationData({ action: '', rationale: '' });
    setRecommendModalOpen(true);
  };

  const handleSubmitRecommendation = async () => {
    if (!selectedCase?._id || !recommendationData.action || !recommendationData.rationale.trim()) return;

    setSubmitting(true);
    try {
      await api.post(`/disciplinary/${selectedCase._id}/smt-recommend`, {
        action: recommendationData.action,
        rationale: recommendationData.rationale.trim(),
        forwardTo: 'CEO',
        hrWorkflowStatus: 'WITH_CEO'
      });
      setRecommendModalOpen(false);
      setSelectedCase(null);
      await fetchSmtReferrals();
    } catch (error) {
      console.error('Failed to forward recommendation to CEO:', error);
      alert('Failed to send recommendation to CEO. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F3EE]">
        <Loader2 className="w-9 h-9 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">
      {/* Header Section */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            SMT Referrals
          </h1>
          {/* Info icon with tooltip */}
          <div
            className="relative inline-flex items-center"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            <button
              type="button"
              className="w-5 h-5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold italic shadow-xs flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity"
              aria-label="Info"
            >
              i
            </button>

            {showTooltip && (
              <div className="absolute top-full left-0 mt-2 z-50 w-80 p-3 bg-[#0D2B55] text-white text-xs rounded-xl shadow-xl pointer-events-none animate-in fade-in duration-150">
                <div className="absolute -top-1.5 left-2 w-3 h-3 bg-[#0D2B55] rotate-45"></div>
                Cases forwarded by HR for a recommendation to the CEO. Review the case, investigation findings, and recommend an action within the penalty range.
              </div>
            )}
          </div>
        </div>
        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Cases forwarded by HR for a recommendation to the CEO
        </p>
      </div>

      {/* "How SMT Referrals works" Info Banner */}
      <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-6 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
              i
            </span>
            <span className="font-bold text-[#0D2B55] text-[14px]">
              How SMT Referrals works
            </span>
            <span className="bg-[#FFEDD5] text-[#C2410C] text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
              SMT
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(!showGuide)}
            className="text-[12px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
          >
            {showGuide ? 'Hide' : 'Show'}
          </button>
        </div>

        {showGuide && (
          <ul className="mt-3.5 space-y-2 text-[13px] text-[#5A524C] list-disc pl-5">
            <li>
              Cases HR has forwarded to the Senior Management Team for a recommendation before the CEO decides — each shows which SMT member HR assigned it to.
            </li>
            <li>
              Click &ldquo;View full case history&rdquo; to see everything: prior counselling, the LM&apos;s statement, the HR investigation, witness statements and uploaded evidence.
            </li>
            <li>
              A recommendation to the CEO is mandatory — you must select an action within the offence range and give your rationale before the case can move on.
            </li>
            <li>
              Review the case, the investigation and any evidence, then recommend an action to the CEO — within the offence&apos;s penalty range — with your rationale.
            </li>
            <li>
              Once recommended, the case moves to the CEO with your recommendation attached. The CEO makes the final decision.
            </li>
          </ul>
        )}
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Cases List */}
      <div className="space-y-5">
        {cases.length === 0 ? (
          <div className="bg-white border border-[#E2DDD4] rounded-xl p-10 text-center text-xs text-[#7C746C] shadow-xs">
            No cases currently referred to SMT.
          </div>
        ) : (
        cases.map((c) => (
          <div
            key={c._id || c.caseCode}
            className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden"
          >
            {/* Card Top Banner / Header */}
            <div className="px-6 pt-5 pb-3 border-b border-[#F0EDE6]">
              <h2 className="text-[15px] font-bold text-[#0D2B55]">
                {c.caseCode} &middot; {c.employee.name}
              </h2>
              <p className="text-[12px] text-[#8C827A] mt-0.5 font-normal">
                {c.offense.fullText}
              </p>
            </div>

            {/* Card Body */}
            <div className="px-6 py-4 space-y-2.5">
                {/* Line 1: Occurrence and Range */}
                <div className="text-[13px] text-[#7C746C] flex items-center gap-1.5 flex-wrap">
                  <span>Occurrence:</span>
                  <span className="text-slate-800 font-medium">
                    {c.offense.occurrence ? c.offense.occurrence.replace(/occurrence/i, '').trim() : '1st'}
                  </span>
                  {c.offense.range && (
                    <>
                      <span>—</span>
                      <span>range</span>
                      {renderRangeBadges(c.offense.range)}
                    </>
                  )}
                </div>

              {/* Line 2: Assigned to */}
              <div className="text-[13px] text-[#7C746C]">
                Assigned to: <span className="text-slate-800 font-medium">{c.assignedSmt}</span>
              </div>

              {/* Line 3: HR Recommends */}
              <div className="text-[13px] text-[#7C746C] flex items-center gap-1.5 flex-wrap">
                <span>HR recommends:</span>
                {renderActionBadge(c.hrRecommendation.action)}
              </div>

              {/* Line 4: HR Rationale Quote Box */}
              <div className="bg-[#FAF8F4] border border-[#E8E3DA] rounded-lg px-4 py-2.5 text-[13px] text-slate-700">
                <span className="font-normal text-slate-900">HR rationale:</span> &ldquo;{c.hrRecommendation.rationale?.replace(/^["“”]|["“”]$/g, '')}&rdquo;
              </div>

              {/* Line 5: Investigation */}
              <div className="text-[13px] text-slate-700 leading-relaxed">
                <span className="font-medium text-slate-900">Investigation:</span> {c.investigationSummary}
              </div>

              {/* Line 6: Witnesses */}
              <div className="text-[12px] text-[#8C827A]">
                Witnesses: <span>{getWitnessNames(c)}</span>
              </div>

              {/* Line 7: Jury of Peers */}
              <div className="text-[13px] text-slate-700">
                <span className="font-medium text-slate-900">Jury of Peers:</span> {c.juryOfPeers.status} — recommends {c.juryOfPeers.recommends}
              </div>
            </div>

            {/* Card Footer Actions */}
            <div className="px-6 pb-5 pt-2 flex items-center gap-3 flex-wrap">
              {/* With SMT badge */}
              <span className="bg-[#FFEDD5] text-[#C2410C] text-[11px] font-bold px-3 py-1 rounded-full shadow-2xs">
                With SMT
              </span>

              {/* View full case history button */}
              <button
                type="button"
                onClick={() => openHistory(c)}
                className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-[12px] font-semibold px-4 py-2 rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                View full case history
                <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">
                  i
                </span>
              </button>

              {/* Recommend to CEO button */}
              <button
                type="button"
                onClick={() => openRecommend(c)}
                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[12px] font-bold px-4 py-2 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                Recommend to CEO
                <span className="w-3.5 h-3.5 rounded-full bg-[#1A3D6D] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">
                  i
                </span>
              </button>
            </div>
          </div>
        ))
        )}
      </div>

      {/* Floating Help Button */}
      <div className="fixed bottom-6 right-6 flex flex-col items-end gap-2 z-40">
        <button
          type="button"
          className="flex items-center gap-2 bg-[#C9A84C] hover:bg-[#B8963D] text-[#0D2B55] text-xs font-bold px-4 py-2 rounded-full shadow-md transition-all cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-white/80"></span>
          Help
        </button>
      </div>

      {/* =========================================
          MODAL 1: FULL CASE HISTORY 
          ========================================= */}
      {historyModalOpen && selectedCase && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl flex flex-col h-[85vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] shrink-0 rounded-t-xl">
              <h2 className="text-[16px] font-bold text-[#0D2B55]">
                Full case history — {selectedCase.caseCode}
              </h2>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body (Scrollable Timeline) */}
            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar bg-white">
              {/* 1. Employee & charge */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-[#0D2B55] text-white rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  1
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">
                  Employee &amp; charge
                </h3>

                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#E2DDD4]">
                  <div className="grid grid-cols-3 gap-4 mb-4">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">Employee</div>
                      <div className="text-sm font-medium text-slate-900">{selectedCase.employee.name}</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[10px] text-slate-500 uppercase font-bold">Department / Location</div>
                      <div className="text-sm font-medium text-slate-900">
                        {selectedCase.employee.department} &bull; {selectedCase.employee.location}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-[#E2DDD4] rounded-lg">
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-[#0D2B55] text-[#E7C96A] flex items-center justify-center text-xs font-bold shrink-0">
                        {selectedCase.offense.id}
                      </div>
                      <div>
                        <div className="font-bold text-sm text-slate-900">{selectedCase.offense.title}</div>
                        <div className="text-xs text-slate-500 mt-1">
                          Range: {selectedCase.offense.range} &bull; Occurrence: {selectedCase.offense.occurrence}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Counselling */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  2
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-2 uppercase text-xs tracking-wider">
                  Counselling before the case
                </h3>
                <div className="text-sm text-slate-500 italic">No counselling recorded for this employee.</div>
              </div>

              {/* 3. Case raised */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  3
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">
                  Case raised by the line manager
                </h3>

                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#E2DDD4] space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">Date Raised</div>
                      <div className="text-sm font-mono text-slate-900">{selectedCase.history.manager.date}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">LM Recommended</div>
                      <div className="text-sm font-medium text-slate-900">{selectedCase.history.managerAction}</div>
                    </div>
                  </div>
                  {selectedCase.history.isSerious && (
                    <div className="p-2 bg-red-50 text-red-700 text-xs font-bold border border-red-100 rounded flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" /> Flagged as a serious offence — reported to HR immediately.
                    </div>
                  )}
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Details given</div>
                    <div className="text-sm text-slate-700 bg-white p-3 border border-[#E2DDD4] rounded-lg">
                      {selectedCase.history.hrNotes}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. HR Investigation */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  4
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">
                  HR Investigation
                </h3>
                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#E2DDD4] space-y-4">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Summary</div>
                    <div className="text-sm text-slate-700">{selectedCase.investigationSummary}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Discussion with Line Manager</div>
                    <div className="text-sm text-slate-700 bg-white p-2.5 border border-[#E2DDD4] rounded-lg">
                      {selectedCase.history.discussionManager}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Discussion with Employee</div>
                    <div className="text-sm text-slate-700 bg-white p-2.5 border border-[#E2DDD4] rounded-lg">
                      {selectedCase.history.discussionEmployee}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. Witness Statements */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  5
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider flex items-center justify-between">
                  Witness statements <span className="bg-[#FFEDD5] text-[#C2410C] px-2 py-0.5 rounded text-[10px] font-bold">{selectedCase.history.witnesses.length}</span>
                </h3>
                {selectedCase.history.witnesses.length === 0 ? (
                  <div className="text-sm text-slate-500 italic bg-[#FAF8F4] p-3 rounded-lg border border-[#E2DDD4]">No witness statements recorded.</div>
                ) : (
                  <div className="space-y-3">
                    {selectedCase.history.witnesses.map((w, idx) => (
                      <div key={idx} className="bg-white p-3 border border-[#E2DDD4] rounded-lg">
                        <div className="font-bold text-sm text-slate-900 mb-1">{w.name}</div>
                        <div className="text-sm text-slate-600 italic">&ldquo;{w.statement || 'No statement recorded.'}&rdquo;</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. Evidence */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  6
                </div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="font-bold text-[#0D2B55] uppercase text-xs tracking-wider">Evidence</h3>
                  <EvidenceSourceFilter
                    files={
                      Array.isArray(selectedCase.attachedFiles) && selectedCase.attachedFiles.length > 0
                        ? selectedCase.attachedFiles
                        : Array.isArray(selectedCase.history?.attachedFiles)
                          ? selectedCase.history.attachedFiles
                          : []
                    }
                    evidenceDetails={selectedCase.evidenceDetails || selectedCase.history?.evidenceDetails}
                    value={evidenceSourceFilter}
                    onChange={setEvidenceSourceFilter}
                  />
                </div>
                <EvidenceGallery
                  files={
                    Array.isArray(selectedCase.attachedFiles) && selectedCase.attachedFiles.length > 0
                      ? selectedCase.attachedFiles
                      : Array.isArray(selectedCase.history?.attachedFiles)
                        ? selectedCase.history.attachedFiles
                        : []
                  }
                  evidenceDetails={selectedCase.evidenceDetails || selectedCase.history?.evidenceDetails}
                  sourceFilter={evidenceSourceFilter}
                  emptyText={selectedCase.history.evidence || 'No documents or images uploaded.'}
                />
              </div>

              {/* 7. Jury of Peers */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  7
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">Jury of Peers</h3>
                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#E2DDD4]">
                  <div className="flex items-center gap-4 mb-3">
                    <div className="text-[10px] text-slate-500 uppercase font-bold w-24">Finding</div>
                    <div className="text-sm font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                      {selectedCase.juryOfPeers.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mb-3">
                    <div className="text-[10px] text-slate-500 uppercase font-bold w-24">Recommends</div>
                    <div className="text-sm font-medium text-slate-900">{selectedCase.juryOfPeers.recommends}</div>
                  </div>
                  {selectedCase.juryOfPeers.members?.length > 0 && (
                    <div className="flex items-start gap-4">
                      <div className="text-[10px] text-slate-500 uppercase font-bold w-24 mt-1">Panel Members</div>
                      <div className="text-sm text-slate-700">
                        {selectedCase.juryOfPeers.members.map((m) => (m.role ? `${m.name} (${m.role})` : m.name)).join(', ')}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 8. Escalation & recommendations */}
              <div className="mb-8 relative pl-6 border-l-2 border-[#E2DDD4]">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  8
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">Escalation &amp; recommendations</h3>
                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#E2DDD4] space-y-4">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">Route</div>
                    <div className="text-sm font-medium text-slate-900">{selectedCase.history.escalation}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase font-bold mb-1">HR / CEO Recommendation</div>
                    <div className="text-sm text-slate-700 mb-2">{selectedCase.hrRecommendation.rationale}</div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500 uppercase font-bold">HR Recommends:</span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-xs">
                        <Gavel className="w-3 h-3" /> {selectedCase.hrRecommendation.action}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 9. Employee response & decision */}
              <div className="mb-4 relative pl-6">
                <div className="absolute -left-[13px] top-0 w-6 h-6 bg-slate-200 text-slate-600 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white">
                  9
                </div>
                <h3 className="font-bold text-[#0D2B55] mb-4 uppercase text-xs tracking-wider">Employee response &amp; decision</h3>
                <div className="text-sm text-slate-500 italic mb-3">{selectedCase.history.employeeResponse}</div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Current Status</span>
                  <span className="text-xs font-bold text-[#C2410C] bg-[#FFEDD5] px-2.5 py-1 rounded">
                    {selectedCase.hrWorkflowStatus.replace('_', ' ')}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-end rounded-b-xl shrink-0">
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#1a3d6e] text-white text-sm font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================
          MODAL 2: SMT RECOMMENDATION FORM 
          ========================================= */}
      {recommendModalOpen && selectedCase && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] shrink-0 rounded-t-xl">
              <h2 className="text-[16px] font-bold text-[#0D2B55]">
                SMT recommendation — {selectedCase.caseCode}
              </h2>
              <button
                type="button"
                onClick={() => setRecommendModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 bg-white space-y-6">
              {/* Context Info */}
              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedCase.employee.name}</h3>
                <p className="text-sm text-slate-600 mt-1 pb-4 border-b border-[#F0EDE6]">
                  {selectedCase.offense.fullText} — {selectedCase.offense.occurrence} — Range {selectedCase.offense.range}
                </p>
              </div>

              {/* HR Recommendation Block */}
              <div className="bg-[#FAF8F4] border border-[#E8E3DA] rounded-lg p-4 relative">
                <div className="text-[10px] font-bold text-[#C2410C] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Gavel className="w-3.5 h-3.5" /> HR recommended
                </div>
                <div className="font-bold text-slate-900 bg-white inline-block px-3 py-1.5 rounded border border-[#E2DDD4] text-sm shadow-2xs mb-2">
                  {selectedCase.hrRecommendation.action}
                </div>
                <p className="text-sm text-slate-600 italic border-l-2 border-[#C9A84C] pl-3 mt-1">
                  &ldquo;{selectedCase.hrRecommendation.rationale}&rdquo;
                </p>
              </div>

              {/* Form Inputs */}
              <div className="space-y-5 bg-[#FAF8F4] p-5 rounded-lg border border-[#E2DDD4]">
                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-1">
                    Recommended action for each offence (required)
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    {selectedCase.offense.title} ({selectedCase.offense.occurrence})
                  </p>
                  <select
                    value={recommendationData.action}
                    onChange={(e) => setRecommendationData({ ...recommendationData, action: e.target.value })}
                    className="w-full p-2.5 bg-white border border-[#D5CEBF] rounded-md text-sm outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55] shadow-xs"
                  >
                    <option value="">-- Select action --</option>
                    <option value="Admonishment (verbal warning)">Admonishment (verbal warning)</option>
                    <option value="Written Warning">Written Warning</option>
                    <option value="3-day suspension (unpaid)">3-day suspension (unpaid)</option>
                    <option value="10-day suspension (unpaid)">10-day suspension (unpaid)</option>
                    <option value="20-day suspension (unpaid)">20-day suspension (unpaid)</option>
                    <option value="Dismissal">Dismissal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-2">
                    Rationale (required)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Why the SMT recommends this action..."
                    value={recommendationData.rationale}
                    onChange={(e) => setRecommendationData({ ...recommendationData, rationale: e.target.value })}
                    className="w-full p-3 bg-white border border-[#D5CEBF] rounded-md text-sm outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55] shadow-xs resize-none"
                  ></textarea>
                </div>

                <div className="text-xs text-slate-500 flex items-start gap-2 pt-2 border-t border-[#E2DDD4]">
                  <span className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center shrink-0 mt-0.5">
                    i
                  </span>
                  <p>A recommendation and rationale are required. This is advisory only — the CEO makes the final decision.</p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-end gap-3 rounded-b-xl shrink-0">
              <button
                type="button"
                onClick={() => setRecommendModalOpen(false)}
                disabled={submitting}
                className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitRecommendation}
                disabled={submitting || !recommendationData.action || !recommendationData.rationale}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#1a3d6e] disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-sm font-bold rounded-lg shadow-sm transition-colors flex items-center gap-2 cursor-pointer"
              >
                {submitting ? 'Sending...' : 'Send recommendation to CEO'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
