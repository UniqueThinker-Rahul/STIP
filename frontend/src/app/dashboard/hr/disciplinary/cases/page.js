'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X, Printer, Download, Trash2, Loader2, CheckCircle2, AlertCircle
} from 'lucide-react';
import api from '../../../../../lib/api';
import EvidenceGallery, { EvidenceSourceFilter } from '../../../../../components/EvidenceGallery';

const ACTIONS = {
  A: 'Admonishment (verbal warning)',
  R: 'Written warning',
  S3: '3-day suspension (unpaid)',
  S10: '10-day suspension (unpaid)',
  S20: '20-day suspension (unpaid)',
  D: 'Dismissal'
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

const extractActionText = (rawAction = '') => {
  const trimmed = String(rawAction || '').trim();
  if (!trimmed) return '';
  const codeMatch = trimmed.match(/^(S20|S10|S3|A|R|D)\s*[—-]\s*(.+)$/i);
  if (codeMatch) return codeMatch[2].trim();
  const upperCode = trimmed.toUpperCase();
  if (ACTIONS[upperCode]) return ACTIONS[upperCode];
  return trimmed;
};

const formatDateValue = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const formatAuditEntry = (entry) => {
  if (typeof entry === 'string') return entry;
  const d = entry?.timestamp ? new Date(entry.timestamp) : null;
  const dateStr = d && !Number.isNaN(d.getTime())
    ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
    : '';
  const actor = entry?.actorRole || entry?.actorName || '';
  const action = entry?.action || '';
  const details = entry?.details ? ` (${entry.details})` : '';
  return [dateStr, actor].filter(Boolean).join(' · ') + (action ? ` — ${action}${details}` : details);
};

const resolveEmployeeId = (emp = {}, employment = {}, personal = {}, caseObj = {}) => {
  const rawId =
    emp.employeeId ||
    emp.staffId ||
    emp.empId ||
    employment.employeeId ||
    employment.staffId ||
    employment.empId ||
    personal.employeeId ||
    caseObj.employeeCode ||
    caseObj.staffId ||
    caseObj.empId ||
    '';
  const cleaned = String(rawId || '').trim();
  if (!cleaned) return '—';
  // Avoid raw 24-char Mongo ObjectId when no staff ID is assigned
  if (/^[a-f0-9]{24}$/i.test(cleaned) && !emp.employeeId && !emp.staffId && !emp.empId && !employment.employeeId && !employment.staffId) {
    return '—';
  }
  return cleaned;
};

const resolveDepartment = (emp = {}, employment = {}) =>
  String(
    employment.department ||
    employment.dept ||
    employment.division ||
    employment.section ||
    emp.department ||
    employment.officeLocation ||
    ''
  ).trim() || '—';

const resolveActionTypeAndPayroll = (actionCode, actionText) => {
  if (actionCode === 'S3' || actionCode === 'S10' || actionCode === 'S20') {
    return {
      actionType: `${actionText} (unpaid leave adjustment)`,
      payrollEffect: `Unpaid suspension deduction (${actionCode})`
    };
  }
  if (actionCode === 'D') {
    return {
      actionType: `${actionText} (employment separation)`,
      payrollEffect: 'Final pay & separation processing'
    };
  }
  return {
    actionType: `${actionText} (no pay change)`,
    payrollEffect: 'No change to pay'
  };
};

const normalizeCaseRecord = (c, staffList = []) => {
  const rawEmp = c.employeeId;
  const empIdKey = rawEmp && typeof rawEmp === 'object' ? String(rawEmp._id || '') : String(rawEmp || '');
  const matchedStaff = empIdKey
    ? staffList.find((u) => String(u._id || '') === empIdKey)
    : null;

  const emp = {
    ...(matchedStaff || {}),
    ...(rawEmp && typeof rawEmp === 'object' ? rawEmp : {}),
    employeeId:
      (rawEmp && typeof rawEmp === 'object' ? rawEmp.employeeId : '') ||
      matchedStaff?.employeeId ||
      ''
  };

  const personal = {
    ...(matchedStaff?.personalDetails || {}),
    ...(emp.personalDetails || {})
  };
  const employment = {
    ...(matchedStaff?.employmentDetails || {}),
    ...(emp.employmentDetails || {})
  };

  const fullName = `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || emp.name || '';
  const supervisorName =
    c.raisedByName ||
    c.history?.manager?.name ||
    `${c.raisedBy?.personalDetails?.firstName || ''} ${c.raisedBy?.personalDetails?.lastName || ''}`.trim() ||
    '';

  const primaryOffence = c.offences?.[0] || {};
  const offenceTitle = primaryOffence.offence || primaryOffence.title || '';
  const offenceCategory = primaryOffence.category || '';
  const offenceFullText = primaryOffence.fullText || offenceTitle;

  const rawAction =
    c.finalAction ||
    c.smtRecommendation?.action ||
    c.hrRecommendedAction ||
    primaryOffence.action ||
    '';
  const actionCode = extractActionCode(rawAction);
  const actionText = extractActionText(rawAction);

  const hrRecRaw = c.hrRecommendedAction || primaryOffence.action || '';
  const hrRecommendsCode = extractActionCode(hrRecRaw);
  const hrRecommendsText = extractActionText(hrRecRaw);

  const hasSmt = Boolean(
    String(c.smtRecommendation?.action || '').trim() ||
    String(c.smtRecommendation?.rationale || '').trim() ||
    c.forwardedToSmtAt
  );
  const isClosed = c.status === 'CLOSED' || c.hrWorkflowStatus === 'CLOSED';
  const effectiveStatus = isClosed
    ? 'CLOSED'
    : (c.hrWorkflowStatus || c.status || 'WITH_HR');

  const statusLabelMap = {
    CLOSED: 'Closed',
    WITH_CEO: 'With CEO',
    AWAITING_RESPONSE: 'Awaiting Response',
    WITH_SMT: 'With SMT',
    WITH_HR: 'With HR',
    INVESTIGATION_COMPLETE: 'With HR',
    DECISION_READY: 'With HR',
    DRAFT: 'Draft'
  };

  const routeLabel = isClosed
    ? (hasSmt ? 'HR → SMT → CEO' : 'HR → CEO')
    : effectiveStatus === 'WITH_CEO'
      ? (hasSmt ? 'HR → SMT → CEO' : 'HR → CEO (direct)')
      : effectiveStatus === 'WITH_SMT'
        ? 'HR → SMT → CEO'
        : 'Line Manager → HR';

  const formattedAudit = Array.isArray(c.auditTrail)
    ? c.auditTrail.map(formatAuditEntry).filter(Boolean)
    : [];

  const { actionType, payrollEffect } = resolveActionTypeAndPayroll(actionCode, actionText);
  const decisionDate = formatDateValue(c.ceoDecisionAt || c.updatedAt || c.dateRaised || c.createdAt);

  return {
    _id: c._id,
    caseCode: c.caseId || `DC-${String(c._id || '').slice(-4).toUpperCase()}`,
    employee: {
      name: fullName,
      id: resolveEmployeeId(emp, employment, personal, c),
      designation: employment.jobTitle || emp.jobTitle || '—',
      department: resolveDepartment(emp, employment),
      location: employment.officeLocation || ''
    },
    supervisor: supervisorName,
    offence: {
      id: primaryOffence._id || primaryOffence.id || '',
      title: offenceTitle,
      category: offenceCategory,
      fullText: offenceFullText,
      rangeMin: primaryOffence.rangeMin || '',
      rangeMax: primaryOffence.rangeMax || ''
    },
    occurrence: primaryOffence.occurrence || '',
    actionCode,
    actionText,
    actionType,
    payrollEffect,
    decisionDate,
    status: effectiveStatus,
    statusLabel: statusLabelMap[effectiveStatus] || effectiveStatus,
    statusNote: c.ceoNote || c.statusNote || '',
    hasLetter: isClosed || effectiveStatus === 'AWAITING_RESPONSE',
    hasPaf: isClosed,
    dateRaised: formatDateValue(c.dateRaised || c.createdAt),
    statement: c.statement || '',
    investigationFindings: c.investigationDetails?.findings || '',
    discussionLM: c.investigationDetails?.discussionManager || '',
    discussionEmp: c.investigationDetails?.discussionEmployee || '',
    witnesses: Array.isArray(c.investigationDetails?.witnesses) ? c.investigationDetails.witnesses : [],
    evidence: Array.isArray(c.attachedFiles) ? c.attachedFiles : [],
    evidenceDetails: Array.isArray(c.evidenceDetails) ? c.evidenceDetails : [],
    evidenceArchiveDownloadedAt: c.evidenceArchiveDownloadedAt || null,
    route: routeLabel,
    hrNote: c.hrRationale || '',
    hrRecommendsCode,
    hrRecommendsText,
    employeeResponse: c.employeeResponse || '',
    auditTrail: formattedAudit
  };
};

export default function HrAllCasesPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [showTitleTooltip, setShowTitleTooltip] = useState(false);

  // Tooltip tracking: { id, type }
  const [hoveredTooltip, setHoveredTooltip] = useState(null);

  // Modals state
  const [viewHistoryModal, setViewHistoryModal] = useState(null);
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');
  const [downloadingZipCaseId, setDownloadingZipCaseId] = useState(null);
  const [deletingEvidenceCaseId, setDeletingEvidenceCaseId] = useState(null);
  const [confirmDeleteEvidence, setConfirmDeleteEvidence] = useState(false);
  const [evidenceActionFeedback, setEvidenceActionFeedback] = useState(null);

  useEffect(() => {
    setEvidenceSourceFilter('ALL');
    setConfirmDeleteEvidence(false);
    setEvidenceActionFeedback(null);
  }, [viewHistoryModal?._id]);
  const [viewLetterModal, setViewLetterModal] = useState(null);
  const [viewPafModal, setViewPafModal] = useState(null);

  const printRef = useRef(null);

  const fetchCases = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      const [casesRes, usersRes] = await Promise.all([
        api.get('/disciplinary/hr-queue'),
        api.get('/users').catch(() => ({ data: { data: [] } }))
      ]);
      const rawCases = Array.isArray(casesRes?.data?.data) ? casesRes.data.data : [];
      const allUsers = Array.isArray(usersRes?.data?.data) ? usersRes.data.data : [];
      const normalized = rawCases.map((c) => normalizeCaseRecord(c, allUsers));
      setCases(normalized);
      setViewHistoryModal((prev) => {
        if (!prev?._id) return prev;
        return normalized.find((item) => item._id === prev._id) || prev;
      });
    } catch (err) {
      console.error('Failed to load cases from backend', err);
      if (showLoader) setCases([]);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases(true);
  }, []);

  const sanitizeZipPart = (val, fallback = '') => {
    const cleaned = String(val || '')
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');
    return cleaned || fallback;
  };

  const handleDownloadEvidenceZip = async (caseItem) => {
    if (!caseItem?._id) return;
    if (caseItem.status !== 'CLOSED') {
      setEvidenceActionFeedback({
        type: 'error',
        text: 'Evidence .zip download for deletion is only available once the case is Closed.'
      });
      return;
    }

    try {
      setDownloadingZipCaseId(caseItem._id);
      setEvidenceActionFeedback(null);
      setConfirmDeleteEvidence(false);

      const res = await api.get(`/disciplinary/hr-queue/${caseItem._id}/evidence-zip`, {
        responseType: 'blob'
      });

      const headerName = res.headers?.['x-evidence-zip-filename'];
      const fallbackName = `${sanitizeZipPart(caseItem.employee?.id, 'EMP')}_${sanitizeZipPart(caseItem.employee?.name, 'Employee')}_${sanitizeZipPart(caseItem.caseCode, 'CASE')}.zip`;
      const zipFilename = headerName || fallbackName;

      const blob = new Blob([res.data], { type: 'application/zip' });
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = zipFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      const downloadedAt = new Date().toISOString();
      setCases((prev) =>
        prev.map((c) => (c._id === caseItem._id ? { ...c, evidenceArchiveDownloadedAt: downloadedAt } : c))
      );
      setViewHistoryModal((prev) =>
        prev && prev._id === caseItem._id ? { ...prev, evidenceArchiveDownloadedAt: downloadedAt } : prev
      );
      setEvidenceActionFeedback({
        type: 'success',
        text: `Downloaded ${zipFilename}. You can now delete the case evidence.`
      });
      fetchCases(false);
    } catch (err) {
      let msg = 'Failed to download case evidence archive.';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.message) msg = parsed.message;
        } catch (_) {}
      } else if (err?.response?.data?.message) {
        msg = err.response.data.message;
      }
      setEvidenceActionFeedback({ type: 'error', text: msg });
    } finally {
      setDownloadingZipCaseId(null);
    }
  };

  const handleDeleteCaseEvidence = async (caseItem) => {
    if (!caseItem?._id) return;
    if (caseItem.status !== 'CLOSED') {
      setEvidenceActionFeedback({
        type: 'error',
        text: 'Evidence can only be deleted when the case status is Closed.'
      });
      return;
    }
    if (!caseItem.evidenceArchiveDownloadedAt) {
      setEvidenceActionFeedback({
        type: 'error',
        text: 'Please download all case evidence as a .zip archive before deleting.'
      });
      return;
    }

    try {
      setDeletingEvidenceCaseId(caseItem._id);
      setEvidenceActionFeedback(null);

      const res = await api.delete(`/disciplinary/hr-queue/${caseItem._id}/evidence`);

      setConfirmDeleteEvidence(false);
      setCases((prev) =>
        prev.map((c) =>
          c._id === caseItem._id
            ? { ...c, evidence: [], evidenceDetails: [], evidenceArchiveDownloadedAt: null }
            : c
        )
      );
      setViewHistoryModal((prev) =>
        prev && prev._id === caseItem._id
          ? { ...prev, evidence: [], evidenceDetails: [], evidenceArchiveDownloadedAt: null }
          : prev
      );
      setEvidenceActionFeedback({
        type: 'success',
        text: res.data?.message || 'All case evidence deleted successfully.'
      });
      fetchCases(false);
    } catch (err) {
      setEvidenceActionFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to delete case evidence.'
      });
    } finally {
      setDeletingEvidenceCaseId(null);
    }
  };

  // Filtered cases
  const filteredCases = cases.filter((c) => {
    const matchesSearch =
      c.caseCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.offence.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.offence.category && c.offence.category.toLowerCase().includes(searchTerm.toLowerCase()));

    if (!matchesSearch) return false;

    if (statusFilter === 'All statuses') return true;
    if (statusFilter === 'With CEO') return c.status === 'WITH_CEO';
    if (statusFilter === 'Closed') return c.status === 'CLOSED';
    if (statusFilter === 'Awaiting Response') return c.status === 'AWAITING_RESPONSE';
    if (statusFilter === 'With HR') return c.status === 'WITH_HR';
    if (statusFilter === 'With SMT') return c.status === 'WITH_SMT';
    if (statusFilter === 'Draft') return c.status === 'DRAFT';

    return true;
  });

  const getActionBadgeStyle = (code) => {
    if (code === 'D') return 'bg-[#FEE2E2] text-[#DC2626]';
    if (code?.startsWith('S')) return 'bg-[#FFEDD5] text-[#EA580C]';
    if (code === 'R') return 'bg-[#FEF9C3] text-[#CA8A04]';
    return 'bg-[#E0E7FF] text-[#4F46E5]';
  };

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'CLOSED':
        return 'bg-[#DCFCE7] text-[#15803D]';
      case 'WITH_CEO':
        return 'bg-[#F3E8FF] text-[#7E22CE]';
      case 'AWAITING_RESPONSE':
        return 'bg-[#FEF3C7] text-[#B45309]';
      case 'WITH_SMT':
        return 'bg-[#FFEDD5] text-[#C2410C]';
      case 'WITH_HR':
        return 'bg-[#FFEDD5] text-[#C2410C]';
      case 'DRAFT':
      default:
        return 'bg-slate-100 text-slate-600';
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">

      {/* Page Header */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            All Cases
          </h1>
          {/* Info icon with tooltip */}
          <div
            className="relative inline-flex items-center"
            onMouseEnter={() => setShowTitleTooltip(true)}
            onMouseLeave={() => setShowTitleTooltip(false)}
          >
            <button
              type="button"
              className="w-5 h-5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold italic shadow-xs flex items-center justify-center cursor-pointer hover:opacity-90 transition-opacity"
              aria-label="Info"
            >
              i
            </button>

            {showTitleTooltip && (
              <div className="absolute top-full left-0 mt-2 z-50 w-80 p-3 bg-[#0D2B55] text-white text-xs rounded-xl shadow-xl pointer-events-none animate-in fade-in duration-150">
                <div className="absolute -top-1.5 left-2 w-3 h-3 bg-[#0D2B55] rotate-45"></div>
                Every disciplinary case across the company. Filter by status, search by employee or offence, and view case records, letters, and personnel forms.
              </div>
            )}
          </div>
        </div>
        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Every disciplinary case across the company
        </p>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        {/* Search input */}
        <div className="relative w-64">
          <input
            type="text"
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white border border-[#D5CEBF] rounded-lg px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55] shadow-2xs"
          />
        </div>

        {/* Status dropdown */}
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white border border-[#D5CEBF] rounded-lg px-3.5 py-2 text-xs text-slate-800 shadow-2xs focus:outline-none focus:border-[#0D2B55] cursor-pointer min-w-[160px]"
          >
            <option value="All statuses">All statuses</option>
            <option value="With CEO">With CEO</option>
            <option value="Closed">Closed</option>
            <option value="Awaiting Response">Awaiting Response</option>
            <option value="With HR">With HR</option>
            <option value="With SMT">With SMT</option>
            <option value="Draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">CASE</th>
                <th className="px-6 py-3.5">EMPLOYEE</th>
                <th className="px-6 py-3.5">OFFENCE</th>
                <th className="px-6 py-3.5">OCC.</th>
                <th className="px-6 py-3.5">ACTION</th>
                <th className="px-6 py-3.5">STATUS</th>
                <th className="px-6 py-3.5 text-right w-[240px]">DOCUMENTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filteredCases.map((c) => (
                <tr key={c._id} className="hover:bg-[#FAF8F4]/50 transition-colors">
                  {/* Case */}
                  <td className="px-6 py-4 font-bold text-[#0D2B55]">
                    {c.caseCode}
                  </td>

                  {/* Employee */}
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900 text-xs">
                      {c.employee.name}
                    </div>
                  </td>

                  {/* Offence */}
                  <td className="px-6 py-4 max-w-[340px]">
                    <div className="truncate text-slate-700 font-normal" title={c.offence.fullText}>
                      {c.offence.title}
                      {c.offence.category && (
                        <span className="text-[#8C827A] ml-1">{c.offence.category}</span>
                      )}
                    </div>
                  </td>

                  {/* Occurrence */}
                  <td className="px-6 py-4 text-slate-600 font-medium">
                    {c.occurrence}
                  </td>

                  {/* Action Badge */}
                  <td className="px-6 py-4">
                    {c.actionCode && (
                      <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${getActionBadgeStyle(c.actionCode)}`}>
                        {c.actionCode}
                      </span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadgeStyle(c.status)}`}>
                        {c.statusLabel}
                      </span>
                    </div>
                  </td>

                  {/* Documents Column (Right-Aligned without misalignment) */}
                  <td className="px-6 py-4 text-right">
                    <div className="flex flex-col items-end gap-1.5">

                      {/* Row 1: View (and Letter if present) */}
                      <div className="flex items-center justify-end gap-2">
                        {/* View Button + Tooltip */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewHistoryModal(c)}
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs transition-colors cursor-pointer"
                          >
                            View
                          </button>

                          <div
                            className="relative inline-flex items-center"
                            onMouseEnter={() => setHoveredTooltip({ id: c._id, type: 'view' })}
                            onMouseLeave={() => setHoveredTooltip(null)}
                          >
                            <button
                              type="button"
                              className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center cursor-pointer hover:opacity-90"
                              aria-label="Info View"
                            >
                              i
                            </button>

                            {hoveredTooltip?.id === c._id && hoveredTooltip?.type === 'view' && (
                              <div className="absolute top-full right-0 mt-2 z-50 w-72 p-3 bg-[#0D2B55] text-white text-xs rounded-xl shadow-xl pointer-events-none animate-in fade-in duration-150 text-left">
                                <div className="absolute -top-1.5 right-2 w-3 h-3 bg-[#0D2B55] rotate-45"></div>
                                Open the full case history: counselling, investigation, witnesses, evidence, recommendations and audit trail.
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Letter Button + Tooltip */}
                        {c.hasLetter && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewLetterModal(c)}
                              className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs transition-colors cursor-pointer"
                            >
                              Letter
                            </button>

                            <div
                              className="relative inline-flex items-center"
                              onMouseEnter={() => setHoveredTooltip({ id: c._id, type: 'letter' })}
                              onMouseLeave={() => setHoveredTooltip(null)}
                            >
                              <button
                                type="button"
                                className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center cursor-pointer hover:opacity-90"
                                aria-label="Info Letter"
                              >
                                i
                              </button>

                              {hoveredTooltip?.id === c._id && hoveredTooltip?.type === 'letter' && (
                                <div className="absolute top-full right-0 mt-2 z-50 w-72 p-3 bg-[#0D2B55] text-white text-xs rounded-xl shadow-xl pointer-events-none animate-in fade-in duration-150 text-left">
                                  <div className="absolute -top-1.5 right-2 w-3 h-3 bg-[#0D2B55] rotate-45"></div>
                                  Generate a formatted disciplinary notice, auto-filled from the case, to print or save as PDF.
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Row 2: Personnel Form + Tooltip */}
                      {c.hasPaf && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewPafModal(c)}
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs transition-colors cursor-pointer"
                          >
                            Personnel Form
                          </button>

                          <div
                            className="relative inline-flex items-center"
                            onMouseEnter={() => setHoveredTooltip({ id: c._id, type: 'paf' })}
                            onMouseLeave={() => setHoveredTooltip(null)}
                          >
                            <button
                              type="button"
                              className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center cursor-pointer hover:opacity-90"
                              aria-label="Info Personnel Form"
                            >
                              i
                            </button>

                            {hoveredTooltip?.id === c._id && hoveredTooltip?.type === 'paf' && (
                              <div className="absolute top-full right-0 mt-2 z-50 w-72 p-3 bg-[#0D2B55] text-white text-xs rounded-xl shadow-xl pointer-events-none animate-in fade-in duration-150 text-left">
                                <div className="absolute -top-1.5 right-2 w-3 h-3 bg-[#0D2B55] rotate-45"></div>
                                Generate the Personnel Action Form (PAF) for payroll on a closed case.
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                    </div>
                  </td>
                </tr>
              ))}
              {filteredCases.length === 0 && (
                <tr>
                  <td colSpan="7" className="px-6 py-8 text-center text-xs text-slate-500">
                    {loading ? 'Loading cases...' : 'No cases match the selected filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Action Buttons */}
      <div className="fixed bottom-6 right-6 flex flex-col items-end gap-2 z-40">
        <button
          type="button"
          className="flex items-center gap-2 bg-[#C9A84C] hover:bg-[#B8963D] text-[#0D2B55] text-xs font-bold px-4 py-2 rounded-full shadow-md transition-all cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-white/80"></span>
          Help
        </button>
        <button
          type="button"
          className="flex items-center gap-1.5 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-3.5 py-1.5 rounded-full shadow-md transition-all cursor-pointer"
        >
          ? Guided tour
        </button>
      </div>

      {/* ==============================================================
          MODAL 1: FULL CASE HISTORY (ALL 9 POINTS EXACT MATCH)
          ============================================================== */}
      {viewHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-white shrink-0">
              <h3 className="font-bold text-[#0D2B55] text-[16px]">
                Full case history — {viewHistoryModal.caseCode}
              </h3>
              <button
                type="button"
                onClick={() => setViewHistoryModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            {/* Modal Scrollable Body (9-Step Timeline) */}
            <div className="p-6 overflow-y-auto flex-1 bg-[#FAF8F4] space-y-4">

              {/* Point 1: Employee & charge */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">1</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Employee &amp; charge</span>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-[110px_1fr] items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">EMPLOYEE</span>
                    <span className="text-slate-900 font-medium">{viewHistoryModal.employee.name} — {viewHistoryModal.employee.designation}</span>
                  </div>
                  <div className="grid grid-cols-[110px_1fr] items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">SUPERVISOR</span>
                    <span className="text-slate-900 font-medium">{viewHistoryModal.supervisor}</span>
                  </div>

                  {/* Nested White Box for Offence */}
                  <div className="p-3.5 bg-white border border-[#E2DDD4] rounded-lg mt-2">
                    <div className="font-bold text-xs text-[#0D2B55] mb-1.5">
                      {viewHistoryModal.offence.fullText}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>{viewHistoryModal.offence.category}</span>
                      <span>&bull;</span>
                      <span>{viewHistoryModal.occurrence} occurrence</span>
                      {viewHistoryModal.offence.rangeMin && viewHistoryModal.offence.rangeMax && (
                        <>
                          <span>&bull;</span>
                          <span>range</span>
                          <span className="bg-[#E0E7FF] text-[#3B82F6] font-bold px-1.5 py-0.5 rounded text-[10px]">{viewHistoryModal.offence.rangeMin}</span>
                          <span className="text-slate-400">&rarr;</span>
                          <span className="bg-[#FFEDD5] text-[#EA580C] font-bold px-1.5 py-0.5 rounded text-[10px]">{viewHistoryModal.offence.rangeMax}</span>
                        </>
                      )}
                      {viewHistoryModal.actionCode && (
                        <>
                          <span>&bull;</span>
                          <span>LM recommended</span>
                          <span className="bg-[#FFEDD5] text-[#EA580C] font-bold px-1.5 py-0.5 rounded text-[10px]">{viewHistoryModal.actionCode}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Point 2: Counselling before the case */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">2</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Counselling before the case</span>
                </div>
                <div className="text-xs text-slate-500">
                  No counselling recorded for this employee.
                </div>
              </div>

              {/* Point 3: Case raised by the line manager */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">3</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Case raised by the line manager</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-[140px_1fr] items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">DATE RAISED</span>
                    <span className="text-slate-900 font-medium font-mono">{viewHistoryModal.dateRaised}</span>
                  </div>
                  <div className="grid grid-cols-[140px_1fr] items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">LM RECOMMENDED</span>
                    <div className="flex items-center gap-1.5 font-medium text-slate-900">
                      {viewHistoryModal.actionCode && (
                        <span className="bg-[#FFEDD5] text-[#EA580C] font-bold px-1.5 py-0.5 rounded text-[10px]">{viewHistoryModal.actionCode}</span>
                      )}
                      <span>{viewHistoryModal.actionText}</span>
                    </div>
                  </div>
                  <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                    {viewHistoryModal.statement}
                  </div>
                </div>
              </div>

              {/* Point 4: HR investigation */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">4</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">HR investigation</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">FINDINGS</div>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                      {viewHistoryModal.investigationFindings}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">DISCUSSION WITH LINE MANAGER</div>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                      {viewHistoryModal.discussionLM}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">DISCUSSION WITH EMPLOYEE</div>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                      {viewHistoryModal.discussionEmp}
                    </div>
                  </div>
                </div>
              </div>

              {/* Point 5: Witness statements */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">5</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Witness statements</span>
                </div>
                <div className="text-xs text-slate-500">
                  {viewHistoryModal.witnesses?.length > 0 ? (
                    <div className="space-y-2">
                      {viewHistoryModal.witnesses.map((w, idx) => (
                        <div key={idx} className="p-2 bg-[#FAF8F4] rounded border border-[#E2DDD4]">
                          <span className="font-bold text-slate-900">{w.name}:</span> &ldquo;{w.statement}&rdquo;
                        </div>
                      ))}
                    </div>
                  ) : (
                    'No witnesses recorded.'
                  )}
                </div>
              </div>

              {/* Point 6: Evidence */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2.5 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">6</span>
                    <span className="text-[13px] font-bold text-[#0D2B55]">Evidence</span>
                  </div>
                  <EvidenceSourceFilter
                    files={viewHistoryModal.evidence}
                    evidenceDetails={viewHistoryModal.evidenceDetails}
                    value={evidenceSourceFilter}
                    onChange={setEvidenceSourceFilter}
                  />
                </div>
                <div className="text-xs text-slate-500">
                  <EvidenceGallery
                    files={viewHistoryModal.evidence}
                    evidenceDetails={viewHistoryModal.evidenceDetails}
                    sourceFilter={evidenceSourceFilter}
                    emptyText="No documents or images uploaded."
                  />
                </div>

                {evidenceActionFeedback?.text && (
                  <div
                    className={`mt-3 px-3 py-2 rounded-lg text-[11px] font-medium flex items-center gap-2 border ${
                      evidenceActionFeedback.type === 'success'
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    }`}
                  >
                    {evidenceActionFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{evidenceActionFeedback.text}</span>
                  </div>
                )}

                {viewHistoryModal.evidence?.length > 0 && (() => {
                  const isClosedCase = viewHistoryModal.status === 'CLOSED';
                  const hasDownloadedZip = Boolean(viewHistoryModal.evidenceArchiveDownloadedAt);
                  const isDownloading = downloadingZipCaseId === viewHistoryModal._id;
                  const isDeleting = deletingEvidenceCaseId === viewHistoryModal._id;

                  return (
                    <div className="mt-4 pt-3 border-t border-[#E2DDD4] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <span className="text-[11px] text-[#6b7280]">
                          {!isClosedCase
                            ? 'Download (.zip) and delete evidence are only available once the case is Closed.'
                            : !hasDownloadedZip
                              ? 'Download all case evidence as .zip before deleting.'
                              : '✓ .zip archive downloaded — ready to delete case evidence.'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!isClosedCase || isDownloading || isDeleting}
                            onClick={() => handleDownloadEvidenceZip(viewHistoryModal)}
                            title={
                              isClosedCase
                                ? 'Download all evidence files in a .zip archive'
                                : 'Available only when case status is Closed'
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#0D2B55] hover:bg-[#153B70] text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {isDownloading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            {isDownloading ? 'Creating .zip...' : 'Download All (.zip)'}
                          </button>

                          <button
                            type="button"
                            disabled={!isClosedCase || !hasDownloadedZip || isDownloading || isDeleting}
                            onClick={() => setConfirmDeleteEvidence(true)}
                            title={
                              !isClosedCase
                                ? 'Available only when case status is Closed'
                                : !hasDownloadedZip
                                  ? 'Download all case evidence (.zip) first to unlock delete'
                                  : 'Permanently delete all evidence from this closed case'
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {isDeleting ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            Delete Evidence
                          </button>
                        </div>
                      </div>

                      {confirmDeleteEvidence && (
                        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#991B1B]">
                            Permanently delete all {viewHistoryModal.evidence.length} evidence file(s) from {viewHistoryModal.caseCode}? This cannot be undone.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteEvidence(false)}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-white border border-[#D5CEBF] text-[#2D2A26] hover:bg-[#FAF8F4]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteCaseEvidence(viewHistoryModal)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white disabled:opacity-60"
                            >
                              {isDeleting && <Loader2 className="w-3 h-3 animate-spin" />}
                              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Point 7: Escalation & recommendations */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">7</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Escalation &amp; recommendations</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-[110px_1fr] items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">ROUTE</span>
                    <span className="text-slate-900 font-medium">{viewHistoryModal.route}</span>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">HR NOTE / RECOMMENDATION</div>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                      {viewHistoryModal.hrNote}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">HR RECOMMENDS</span>
                    {viewHistoryModal.hrRecommendsCode && (
                      <span className="bg-[#E0E7FF] text-[#4F46E5] font-bold px-1.5 py-0.5 rounded text-[10px]">{viewHistoryModal.hrRecommendsCode}</span>
                    )}
                    <span className="text-slate-900 font-medium">{viewHistoryModal.hrRecommendsText}</span>
                  </div>
                </div>
              </div>

              {/* Point 8: Employee response & decision */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">8</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Employee response &amp; decision</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">EMPLOYEE RESPONSE</div>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs">
                      {viewHistoryModal.employeeResponse}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">CURRENT STATUS</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadgeStyle(viewHistoryModal.status)}`}>
                      {viewHistoryModal.statusLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Point 9: Audit trail */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2.5 mb-4">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">9</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Audit trail</span>
                </div>
                <div className="divide-y divide-[#F0EDE6] text-xs">
                  {viewHistoryModal.auditTrail.map((entry, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0 text-slate-700">
                      {entry}
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-white flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewHistoryModal(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 2: NOTICE OF DISCIPLINARY DECISION (EXACT PDF MATCH)
          ============================================================== */}
      {viewLetterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">

            {/* Modal Header */}
            <div className="px-6 py-3.5 border-b border-[#E2DDD4] flex items-center justify-between bg-[#FAF8F4] shrink-0">
              <h3 className="font-bold text-[#0D2B55] text-[15px]">
                Notice of Disciplinary Decision — {viewLetterModal.caseCode}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="p-1.5 text-slate-600 hover:text-[#0D2B55] hover:bg-slate-200 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold"
                >
                  <Printer size={15} /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setViewLetterModal(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-full transition-colors cursor-pointer"
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            {/* Document Content */}
            <div className="p-8 sm:p-12 overflow-y-auto flex-1 bg-white">
              <div ref={printRef} className="max-w-2xl mx-auto text-xs text-slate-800 space-y-6">

                {/* Header Row */}
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-sm text-slate-900">FSMPC</div>
                    <div className="text-xs text-slate-600">Human Resources Office</div>
                  </div>
                  <div className="text-right text-xs text-slate-800">
                    <div>Ref: {viewLetterModal.caseCode}</div>
                    <div>Date: {viewLetterModal.decisionDate}</div>
                  </div>
                </div>

                {/* Main Heading */}
                <h1 className="text-lg font-bold text-slate-900 pt-2">
                  Notice of Disciplinary Decision
                </h1>

                {/* Meta Details */}
                <div className="space-y-1.5 text-xs">
                  <div className="grid grid-cols-[130px_1fr]">
                    <span className="font-bold text-slate-900">To:</span>
                    <span className="text-slate-900">{viewLetterModal.employee.name}, {viewLetterModal.employee.designation}</span>
                  </div>
                  <div className="grid grid-cols-[130px_1fr]">
                    <span className="font-bold text-slate-900">Department:</span>
                    <span className="text-slate-900">{viewLetterModal.employee.department}</span>
                  </div>
                  <div className="grid grid-cols-[130px_1fr]">
                    <span className="font-bold text-slate-900">Supervisor:</span>
                    <span className="text-slate-900">{viewLetterModal.supervisor}</span>
                  </div>
                </div>

                {/* Section 1: THE CHARGE */}
                <div>
                  <div className="text-xs font-bold text-[#0D2B55] tracking-wider uppercase pb-1 border-b-2 border-[#C9A84C] mb-3">
                    THE CHARGE
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-[180px_1fr]">
                      <span className="font-bold text-slate-900">Offence:</span>
                      <span className="text-slate-900">{viewLetterModal.offence.title}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr]">
                      <span className="font-bold text-slate-900">Category / occurrence:</span>
                      <span className="text-slate-900">{viewLetterModal.offence.category} &mdash; {viewLetterModal.occurrence}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr]">
                      <span className="font-bold text-slate-900">Details:</span>
                      <span className="text-slate-900">{viewLetterModal.statement}</span>
                    </div>
                  </div>
                </div>

                {/* Section 2: DECISION */}
                <div>
                  <div className="text-xs font-bold text-[#0D2B55] tracking-wider uppercase pb-1 border-b-2 border-[#C9A84C] mb-3">
                    DECISION
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-[180px_1fr]">
                      <span className="font-bold text-slate-900">Action:</span>
                      <span className="text-slate-900">{viewLetterModal.actionText}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr]">
                      <span className="font-bold text-slate-900">Outcome:</span>
                      <span className="text-slate-900">{viewLetterModal.statusNote || `${viewLetterModal.actionText} on file`}</span>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-12 pt-12">
                  <div>
                    <div className="border-t border-slate-900 pt-2 font-bold text-slate-900 text-xs">HR Manager</div>
                    <div className="text-[11px] text-slate-600">Human Resources Office</div>
                  </div>
                  <div>
                    <div className="border-t border-slate-900 pt-2 font-bold text-slate-900 text-xs">Employee acknowledgement</div>
                    <div className="text-[11px] text-slate-600">Signature &amp; date</div>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewLetterModal(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 3: PERSONNEL ACTION FORM (PAF) (EXACT PDF MATCH)
          ============================================================== */}
      {viewPafModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">

            {/* Modal Header */}
            <div className="px-6 py-3.5 border-b border-[#E2DDD4] flex items-center justify-between bg-[#FAF8F4] shrink-0">
              <h3 className="font-bold text-[#0D2B55] text-[15px]">
                Personnel Action Form (PAF) — {viewPafModal.caseCode}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="p-1.5 text-slate-600 hover:text-[#0D2B55] hover:bg-slate-200 rounded-md transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold"
                >
                  <Printer size={15} /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setViewPafModal(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-full transition-colors cursor-pointer"
                >
                  <X size={18} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            {/* Document Content */}
            <div className="p-8 sm:p-12 overflow-y-auto flex-1 bg-white">
              <div className="max-w-2xl mx-auto text-xs text-slate-800 space-y-6">

                {/* Header Row */}
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-sm text-slate-900">FSMPC</div>
                    <div className="text-xs text-slate-600">Personnel Action Form (PAF)</div>
                  </div>
                  <div className="text-right text-xs text-slate-800">
                    <div>Form: PAF-{viewPafModal.caseCode}</div>
                    <div>Date: {viewPafModal.decisionDate}</div>
                  </div>
                </div>

                {/* Main Heading */}
                <h1 className="text-lg font-bold text-[#0D2B55] pt-2">
                  Personnel Action Form
                </h1>

                {/* Section 1: EMPLOYEE */}
                <div>
                  <div className="text-xs font-bold text-[#0D2B55] tracking-wider uppercase pb-1 border-b-2 border-[#C9A84C] mb-2">
                    EMPLOYEE
                  </div>
                  <div className="border border-slate-300">
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Name</span>
                      <span className="text-slate-900">{viewPafModal.employee.name}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Employee ID</span>
                      <span className="text-slate-900">{viewPafModal.employee.id}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Job title</span>
                      <span className="text-slate-900">{viewPafModal.employee.designation}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Department</span>
                      <span className="text-slate-900">{viewPafModal.employee.department}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] px-3 py-2">
                      <span className="font-bold text-slate-900">Supervisor</span>
                      <span className="text-slate-900">{viewPafModal.supervisor}</span>
                    </div>
                  </div>
                </div>

                {/* Section 2: DISCIPLINARY ACTION */}
                <div>
                  <div className="text-xs font-bold text-[#0D2B55] tracking-wider uppercase pb-1 border-b-2 border-[#C9A84C] mb-2">
                    DISCIPLINARY ACTION
                  </div>
                  <div className="border border-slate-300">
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Case reference</span>
                      <span className="text-slate-900">{viewPafModal.caseCode}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Offence</span>
                      <span className="text-slate-900">{viewPafModal.offence.title} &mdash; {viewPafModal.occurrence} &mdash; {viewPafModal.actionText}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Decision</span>
                      <span className="text-slate-900">{viewPafModal.actionText}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Action type</span>
                      <span className="text-slate-900">{viewPafModal.actionType}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Effective date</span>
                      <span className="text-slate-900">{viewPafModal.decisionDate}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Approval route</span>
                      <span className="text-slate-900">{viewPafModal.route}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] px-3 py-2">
                      <span className="font-bold text-slate-900">Outcome note</span>
                      <span className="text-slate-900">{viewPafModal.statusNote || `${viewPafModal.actionText} on file`}</span>
                    </div>
                  </div>
                </div>

                {/* Section 3: PAYROLL INSTRUCTION */}
                <div>
                  <div className="text-xs font-bold text-[#0D2B55] tracking-wider uppercase pb-1 border-b-2 border-[#C9A84C] mb-2">
                    PAYROLL INSTRUCTION
                  </div>
                  <div className="border border-slate-300">
                    <div className="grid grid-cols-[180px_1fr] border-b border-slate-200 px-3 py-2">
                      <span className="font-bold text-slate-900">Payroll effect</span>
                      <span className="text-slate-900">{viewPafModal.payrollEffect}</span>
                    </div>
                    <div className="grid grid-cols-[180px_1fr] px-3 py-2 items-center">
                      <span className="font-bold text-slate-900">Processed by payroll</span>
                      <div className="flex items-center gap-6">
                        <span className="flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 border border-slate-400 inline-block"></span>
                          <span>________________</span>
                        </span>
                        <span>Date: ________________</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-8 pt-10">
                  <div>
                    <div className="border-t border-slate-900 pt-2 font-bold text-slate-900 text-xs">Prepared by (HR)</div>
                  </div>
                  <div>
                    <div className="border-t border-slate-900 pt-2 font-bold text-slate-900 text-xs">Approved by (CEO)</div>
                  </div>
                  <div>
                    <div className="border-t border-slate-900 pt-2 font-bold text-slate-900 text-xs">Payroll</div>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewPafModal(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}