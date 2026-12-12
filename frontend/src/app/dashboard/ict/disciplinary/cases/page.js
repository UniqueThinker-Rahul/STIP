'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Printer,
  Trash2,
  History,
  Eye,
  AlertTriangle,
  Clock,
  Shield,
  Filter,
  CheckCircle2,
  Calendar,
  AlertCircle,
  FileText,
  Search,
  ArrowUpDown,
  Lock,
  ChevronDown,
  RotateCcw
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
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

const formatDateTime = (dateInput) => {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}, ${hours}:${minutes}:${seconds}`;
};

/* Unified TooltipBadge: strictly left-aligned text and left/right boundary safety */
function TooltipBadge({ text }) {
  const [show, setShow] = useState(false);
  const containerRef = useRef(null);
  const [alignRight, setAlignRight] = useState(false);

  const handleMouseEnter = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (window.innerWidth - rect.left < 280) {
        setAlignRight(true);
      } else {
        setAlignRight(false);
      }
    }
    setShow(true);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center text-left"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setShow(false)}
    >
      <button
        type="button"
        tabIndex={-1}
        className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-serif font-bold italic flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none"
        aria-label="Info"
      >
        i
      </button>

      {show && (
        <div
          className={`absolute ${
            alignRight ? 'right-0' : 'left-0'
          } top-full mt-1.5 z-[99999] pointer-events-none w-64 px-3 py-2 bg-[#0D2B55] text-white text-[11px] leading-snug rounded-lg shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left`}
          style={{ filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.35))' }}
        >
          <div
            className={`absolute -top-1 ${
              alignRight ? 'right-2' : 'left-2'
            } w-2 h-2 bg-[#0D2B55] rotate-45 border-t border-l border-[#1e3a5f]/50`}
          />
          <div className="relative z-10 text-left font-normal">{text}</div>
        </div>
      )}
    </div>
  );
}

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
    '';
  const cleaned = String(rawId || '').trim();
  if (!cleaned) return '—';
  if (/^[a-f0-9]{24}$/i.test(cleaned) && !emp.employeeId && !emp.staffId && !emp.empId && !employment.employeeId) {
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

const normalizeCaseRecord = (c) => {
  const emp = c.employeeId && typeof c.employeeId === 'object' ? c.employeeId : {};
  const personal = emp.personalDetails || {};
  const employment = emp.employmentDetails || {};

  const fullName = `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || emp.name || 'Unknown Employee';
  const supervisorName =
    c.raisedByName ||
    `${c.raisedBy?.personalDetails?.firstName || ''} ${c.raisedBy?.personalDetails?.lastName || ''}`.trim() ||
    c.raisedBy?.name ||
    'Line Manager';

  const primaryOffence = Array.isArray(c.offences) && c.offences.length > 0 ? c.offences[0] : {};
  const offenceTitle = primaryOffence.offence || primaryOffence.title || 'Unspecified offence';
  const offenceCategory = primaryOffence.category || 'Disciplinary';
  const rawAction =
    c.finalAction ||
    c.smtRecommendation?.action ||
    c.hrRecommendedAction ||
    primaryOffence.action ||
    '';
  const actionCode = extractActionCode(rawAction);
  const actionText = extractActionText(rawAction);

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
    DRAFT: 'Draft',
    SUBMITTED_TO_HR: 'With HR',
    UNDER_INVESTIGATION: 'Under Investigation'
  };

  const caseDate = new Date(c.createdAt || c.dateRaised || Date.now());
  const ageInMs = Date.now() - caseDate.getTime();
  const ageInDays = Math.max(0, Math.floor(ageInMs / (1000 * 60 * 60 * 24)));
  const isOlderThan3Months = ageInDays >= 90;
  const isOlderThan6Months = ageInDays >= 180;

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
      title: offenceTitle,
      category: offenceCategory,
      occurrence: primaryOffence.occurrence || '1st',
      actionCode,
      actionText,
      allOffences: Array.isArray(c.offences) ? c.offences : []
    },
    isSerious: Boolean(c.isSerious),
    occurrence: primaryOffence.occurrence || '1st',
    actionCode,
    actionText,
    dateRaised: formatDateValue(c.dateRaised || c.createdAt),
    createdDate: formatDateValue(c.createdAt),
    rawCreatedAt: c.createdAt || c.dateRaised,
    ageInDays,
    isOlderThan3Months,
    isOlderThan6Months,
    status: effectiveStatus,
    statusLabel: statusLabelMap[effectiveStatus] || effectiveStatus,
    statement: c.statement || '',
    investigationDetails: c.investigationDetails || {},
    juryDetails: c.juryDetails || {},
    employeeResponse: c.employeeResponse || '',
    finalAction: c.finalAction || '',
    ceoNote: c.ceoNote || '',
    auditTrail: Array.isArray(c.auditTrail) ? c.auditTrail : [],
    attachedFiles: Array.isArray(c.attachedFiles) ? c.attachedFiles : [],
    evidenceDetails: Array.isArray(c.evidenceDetails) ? c.evidenceDetails : [],
    rawCase: c
  };
};

export default function IctDisciplinaryCasesPage() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [ageFilter, setAgeFilter] = useState('ALL'); // 'ALL' | '3_MONTHS' | '6_MONTHS' | 'UNDER_3_MONTHS'
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [showInfoBanner, setShowInfoBanner] = useState(true);

  // Modals state
  const [auditModalCase, setAuditModalCase] = useState(null);
  const [viewDetailsModal, setViewDetailsModal] = useState(null);
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');
  const [deleteModalCase, setDeleteModalCase] = useState(null);

  useEffect(() => {
    setEvidenceSourceFilter('ALL');
  }, [viewDetailsModal?._id]);
  const [isDeleting, setIsDeleting] = useState(false);

  // Notification banners
  const [toastNotification, setToastNotification] = useState(null);

  const fetchCases = async () => {
    try {
      setLoading(true);
      const res = await api.get('/disciplinary/all-cases');
      if (res?.data?.success && Array.isArray(res.data.data)) {
        setCases(res.data.data.map(normalizeCaseRecord));
      } else {
        setCases([]);
      }
    } catch (err) {
      console.error('Failed to load cases for ICT Admin', err);
      setToastNotification({
        type: 'error',
        message: err.response?.data?.message || 'Could not fetch disciplinary cases. Please try again.'
      });
      setCases([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  // Filtered cases calculation
  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      // Search matching
      const matchesSearch =
        c.caseCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.employee.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.offence.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.offence.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.supervisor.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;

      // Status filtering
      if (statusFilter !== 'All statuses') {
        if (statusFilter === 'With CEO' && c.status !== 'WITH_CEO') return false;
        if (statusFilter === 'Closed' && c.status !== 'CLOSED') return false;
        if (statusFilter === 'Awaiting Response' && c.status !== 'AWAITING_RESPONSE') return false;
        if (statusFilter === 'With HR' && !['WITH_HR', 'INVESTIGATION_COMPLETE', 'DECISION_READY', 'SUBMITTED_TO_HR'].includes(c.status)) return false;
        if (statusFilter === 'With SMT' && c.status !== 'WITH_SMT') return false;
        if (statusFilter === 'Draft' && c.status !== 'DRAFT') return false;
      }

      // Age filtering
      if (ageFilter === '3_MONTHS' && !c.isOlderThan3Months) return false;
      if (ageFilter === '6_MONTHS' && !c.isOlderThan6Months) return false;
      if (ageFilter === 'UNDER_3_MONTHS' && c.isOlderThan3Months) return false;

      return true;
    });
  }, [cases, searchTerm, statusFilter, ageFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = cases.length;
    const olderThan6M = cases.filter((c) => c.isOlderThan6Months).length;
    const olderThan3M = cases.filter((c) => c.isOlderThan3Months).length;
    const under3M = cases.filter((c) => !c.isOlderThan3Months).length;
    return { total, olderThan6M, olderThan3M, under3M };
  }, [cases]);

  // Execute Purge / Delete
  const handlePurgeCase = async () => {
    if (!deleteModalCase) return;

    try {
      setIsDeleting(true);
      const res = await api.delete(`/disciplinary/purge/${deleteModalCase._id}`);
      if (res?.data?.success) {
        setToastNotification({
          type: 'success',
          message: res.data.message || `Case ${deleteModalCase.caseCode} has been permanently deleted.`
        });
        setDeleteModalCase(null);
        await fetchCases();
      } else {
        setToastNotification({
          type: 'error',
          message: res?.data?.message || 'Purge failed.'
        });
      }
    } catch (err) {
      console.error('Error deleting disciplinary case', err);
      setToastNotification({
        type: 'error',
        message: err.response?.data?.message || 'Server error occurred while purging case.'
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const getActionBadgeStyle = (code) => {
    if (code === 'D') return 'bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA]';
    if (code?.startsWith('S')) return 'bg-[#FFEDD5] text-[#EA580C] border border-[#FED7AA]';
    if (code === 'R') return 'bg-[#FEF9C3] text-[#CA8A04] border border-[#FEF08A]';
    return 'bg-[#E0E7FF] text-[#4F46E5] border border-[#C7D2FE]';
  };

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'CLOSED':
        return 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]';
      case 'WITH_CEO':
        return 'bg-[#F3E8FF] text-[#7E22CE] border border-[#E9D5FF]';
      case 'AWAITING_RESPONSE':
        return 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
      case 'WITH_SMT':
        return 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]';
      case 'WITH_HR':
      case 'SUBMITTED_TO_HR':
      case 'INVESTIGATION_COMPLETE':
      case 'DECISION_READY':
        return 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]';
      case 'DRAFT':
      default:
        return 'bg-slate-100 text-slate-600 border border-slate-200';
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">

      {/* Toast Notification Banner */}
      {toastNotification && (
        <div
          className={`mb-5 p-4 rounded-xl flex items-center justify-between text-xs font-semibold shadow-md border animate-in fade-in slide-in-from-top-2 duration-200 ${
            toastNotification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : 'bg-rose-50 text-rose-800 border-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toastNotification.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
            )}
            <span>{toastNotification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastNotification(null)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            All Cases
          </h1>
          <TooltipBadge text="ICT Administrator disciplinary repository and lifecycle archive. View complete case audit trails across every stage, filter records by age threshold, and purge archived cases older than 3 or 6 months in accordance with company data retention policy." />
        </div>
        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Complete system-wide disciplinary repository, audit trail oversight, and case retention management
        </p>
      </div>

      {/* How Case Retention & Audit Works (Collapsible Info Box) */}
      <div className="mb-6 bg-[#FCFBF8] border border-[#E7C96A]/60 rounded-xl p-5 shadow-xs transition-all duration-200">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0D2B55]">
            <span className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[10px] font-bold italic flex items-center justify-center">
              i
            </span>
            <span>How Disciplinary Case Retention &amp; Audit Works</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
              ICT Admin
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfoBanner(!showInfoBanner)}
            className="text-xs font-semibold text-[#8C827A] hover:text-[#0D2B55] transition-colors cursor-pointer"
          >
            {showInfoBanner ? 'Hide' : 'Show'}
          </button>
        </div>

        {showInfoBanner && (
          <div className="text-xs text-slate-600 space-y-2 font-normal leading-relaxed">
            <div className="flex items-start gap-2">
              <span className="text-[#0D2B55] font-bold">•</span>
              <span><strong>System-Wide Case Oversight:</strong> ICT Administrators have full visibility into all disciplinary cases across all workflow stages (Draft, Submitted to HR, Awaiting Response, With SMT, With CEO, and Closed).</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-[#0D2B55] font-bold">•</span>
              <span><strong>Audit History of Each Action:</strong> Every key action taken on a case—charges, investigations, official notices, employee responses, panel recommendations, and CEO decisions—is recorded with timestamp, actor role, and action details in the case audit trail.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-[#0D2B55] font-bold">•</span>
              <span><strong>Retention &amp; Purge Authority:</strong> Under company retention rules, cases older than <strong>3 months (90 days)</strong> or <strong>6 months (180 days)</strong> may be permanently deleted by ICT Admin to maintain database hygiene and compliance.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-[#0D2B55] font-bold">•</span>
              <span><strong>Recent Case Protection:</strong> Disciplinary cases under 3 months old are protected and cannot be deleted to safeguard active proceedings and dispute resolution records.</span>
            </div>
          </div>
        )}
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Total Cases</span>
            <FileText size={14} className="text-[#0D2B55]" />
          </div>
          <div className="text-2xl font-bold text-[#0D2B55]">{stats.total}</div>
          <div className="text-[11px] text-slate-500 mt-1">All stages across company</div>
        </div>

        <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Older than 6 Months</span>
            <AlertTriangle size={14} className="text-[#DC2626]" />
          </div>
          <div className="text-2xl font-bold text-[#DC2626]">{stats.olderThan6M}</div>
          <div className="text-[11px] text-slate-500 mt-1">&gt; 180 days (High retention priority)</div>
        </div>

        <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Older than 3 Months</span>
            <Clock size={14} className="text-[#EA580C]" />
          </div>
          <div className="text-2xl font-bold text-[#EA580C]">{stats.olderThan3M}</div>
          <div className="text-[11px] text-slate-500 mt-1">&gt; 90 days (Eligible for purge)</div>
        </div>

        <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Under 3 Months</span>
            <Shield size={14} className="text-[#15803D]" />
          </div>
          <div className="text-2xl font-bold text-[#15803D]">{stats.under3M}</div>
          <div className="text-[11px] text-slate-500 mt-1">&lt; 90 days (Protected cases)</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 mb-6 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Search Input */}
            <div className="relative w-72">
              <input
                type="text"
                placeholder="Search case, employee, offence..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#FAF8F4] border border-[#D5CEBF] rounded-lg pl-8 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55]"
              />
              <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Age Filter Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider hidden sm:inline">
                Age:
              </span>
              <select
                value={ageFilter}
                onChange={(e) => setAgeFilter(e.target.value)}
                className="bg-[#FAF8F4] border border-[#D5CEBF] rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0D2B55] cursor-pointer min-w-[200px]"
              >
                <option value="ALL">All Records (Any Age)</option>
                <option value="3_MONTHS">Older than 3 Months (&gt; 90 days)</option>
                <option value="6_MONTHS">Older than 6 Months (&gt; 180 days)</option>
                <option value="UNDER_3_MONTHS">Under 3 Months (&lt; 90 days)</option>
              </select>
            </div>

            {/* Status Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider hidden sm:inline">
                Status:
              </span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#FAF8F4] border border-[#D5CEBF] rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0D2B55] cursor-pointer min-w-[150px]"
              >
                <option value="All statuses">All statuses</option>
                <option value="Closed">Closed</option>
                <option value="With CEO">With CEO</option>
                <option value="With SMT">With SMT</option>
                <option value="With HR">With HR</option>
                <option value="Awaiting Response">Awaiting Response</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          {/* Quick Filter Reset and Count */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">
              Showing <strong>{filteredCases.length}</strong> of {cases.length} cases
            </span>
            {(searchTerm || ageFilter !== 'ALL' || statusFilter !== 'All statuses') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setAgeFilter('ALL');
                  setStatusFilter('All statuses');
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw size={12} />
                Reset
              </button>
            )}
          </div>

        </div>
      </div>

      {/* Cases Table */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden mb-8">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">CASE</th>
                <th className="px-5 py-3.5">EMPLOYEE</th>
                <th className="px-5 py-3.5">OFFENCE</th>
                <th className="px-5 py-3.5">OCC.</th>
                <th className="px-5 py-3.5">ACTION</th>
                <th className="px-5 py-3.5">AGE / RAISED</th>
                <th className="px-5 py-3.5">STATUS</th>
                <th className="px-5 py-3.5 text-right w-[270px]">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {filteredCases.map((c) => (
                <tr key={c._id} className="hover:bg-[#FAF8F4]/60 transition-colors">
                  
                  {/* Case Code */}
                  <td className="px-5 py-4">
                    <div className="font-bold text-[#0D2B55] text-xs">
                      {c.caseCode}
                    </div>
                    {c.isSerious && (
                      <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA]">
                        ▲ Serious
                      </span>
                    )}
                  </td>

                  {/* Employee */}
                  <td className="px-5 py-4">
                    <div className="font-bold text-slate-900 text-xs">
                      {c.employee.name}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span>ID: {c.employee.id}</span>
                      <span>•</span>
                      <span>{c.employee.designation}</span>
                    </div>
                  </td>

                  {/* Offence */}
                  <td className="px-5 py-4 max-w-[280px]">
                    <div className="truncate text-slate-800 font-medium" title={c.offence.title}>
                      {c.offence.title}
                    </div>
                    <div className="text-[10px] text-[#8C827A] mt-0.5">
                      {c.offence.category}
                    </div>
                  </td>

                  {/* Occurrence */}
                  <td className="px-5 py-4 text-slate-600 font-medium">
                    {c.occurrence}
                  </td>

                  {/* Action Badge */}
                  <td className="px-5 py-4">
                    {c.actionCode ? (
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${getActionBadgeStyle(c.actionCode)}`}>
                        {c.actionCode}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>

                  {/* Age / Date Raised */}
                  <td className="px-5 py-4">
                    <div className="text-slate-900 font-semibold text-xs">
                      {c.ageInDays} days old
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {c.isOlderThan6Months ? (
                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                          &gt; 6 months
                        </span>
                      ) : c.isOlderThan3Months ? (
                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-amber-100 text-amber-700 border border-amber-200">
                          &gt; 3 months
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          &lt; 3 months
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400">({c.dateRaised})</span>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="px-5 py-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadgeStyle(c.status)}`}>
                      {c.statusLabel}
                    </span>
                  </td>

                  {/* Action Buttons */}
                  <td className="px-5 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      
                      {/* Audit History Button + Tooltip */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAuditModalCase(c)}
                          className="bg-white border border-[#D5CEBF] hover:bg-[#FAF8F4] text-[#0D2B55] text-xs font-semibold px-2.5 py-1 rounded-md shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <History size={12} className="text-[#0D2B55]" />
                          <span>Audit</span>
                        </button>
                        <TooltipBadge text="View full chronological audit history of all actions, roles, and timestamps on this case." />
                      </div>

                      {/* View Details Button + Tooltip */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewDetailsModal(c)}
                          className="bg-white border border-[#D5CEBF] hover:bg-[#FAF8F4] text-slate-700 text-xs font-semibold px-2.5 py-1 rounded-md shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} className="text-slate-600" />
                          <span>View</span>
                        </button>
                        <TooltipBadge text="Open complete case details: statement, investigation, witnesses, evidence, and recommendations." />
                      </div>

                      {/* Delete / Purge Button + Tooltip */}
                      <div className="flex items-center gap-1">
                        {c.isOlderThan3Months ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setDeleteModalCase(c)}
                              className="bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-semibold px-2.5 py-1 rounded-md shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 size={12} className="text-rose-600" />
                              <span>Delete</span>
                            </button>
                            <TooltipBadge text={`Eligible for purge: Case is ${c.ageInDays} days old (> 3 months). Click to permanently delete.`} />
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled
                              className="bg-slate-50 border border-slate-200 text-slate-400 text-xs font-medium px-2 py-1 rounded-md flex items-center gap-1 cursor-not-allowed select-none"
                            >
                              <Lock size={11} className="text-slate-400" />
                              <span>Protected</span>
                            </button>
                            <TooltipBadge text={`Protected: Case is ${c.ageInDays} days old (< 3 months). Per retention policy, only cases older than 3 months can be deleted.`} />
                          </>
                        )}
                      </div>

                    </div>
                  </td>

                </tr>
              ))}

              {filteredCases.length === 0 && (
                <tr>
                  <td colSpan="8" className="px-6 py-12 text-center text-xs text-slate-500">
                    {loading ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="w-6 h-6 border-2 border-[#0D2B55] border-t-transparent rounded-full animate-spin"></div>
                        <span>Loading disciplinary cases from system...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1">
                        <AlertCircle size={20} className="text-slate-400" />
                        <span className="font-semibold text-slate-700">No disciplinary cases match the selected criteria.</span>
                        <span className="text-[11px] text-slate-400">Try adjusting your search terms or age/status filters.</span>
                      </div>
                    )}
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
          MODAL 1: FULL CASE AUDIT HISTORY (CHRONOLOGICAL TIMELINE)
          ============================================================== */}
      {auditModalCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#0D2B55]/10 flex items-center justify-center text-[#0D2B55]">
                  <History size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-[#0D2B55] text-[16px] leading-tight">
                    Case Audit History — {auditModalCase.caseCode}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {auditModalCase.employee.name} • Age: {auditModalCase.ageInDays} days • Status: {auditModalCase.statusLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalCase(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            {/* Scrollable Audit Entries */}
            <div className="p-6 overflow-y-auto flex-1 bg-[#FAF8F4] space-y-4">
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#F0EDE6]">
                  <span className="text-[12px] font-bold text-[#0D2B55] uppercase tracking-wider">
                    Chronological Action Log ({auditModalCase.auditTrail.length} recorded events)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Oldest to newest
                  </span>
                </div>

                {auditModalCase.auditTrail.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No audit records logged for this case.
                  </div>
                ) : (
                  <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E2DDD4]">
                    {auditModalCase.auditTrail.map((entry, idx) => {
                      const roleLabel = entry?.actorRole || 'System';
                      return (
                        <div key={idx} className="relative group">
                          {/* Dot */}
                          <div className="absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full bg-[#0D2B55] border-2 border-white shadow-xs"></div>

                          {/* Content card */}
                          <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0D2B55] text-[#E7C96A]">
                                  {roleLabel}
                                </span>
                                {entry?.actorName && (
                                  <span className="font-semibold text-slate-800">
                                    {entry.actorName}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 font-medium">
                                {formatDateTime(entry?.timestamp)}
                              </span>
                            </div>

                            <div className="font-medium text-slate-900 text-xs">
                              {entry?.action}
                            </div>

                            {entry?.details && (
                              <div className="mt-1 text-slate-600 text-[11px] leading-relaxed bg-white border border-[#E2DDD4] p-2 rounded">
                                {entry.details}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-white flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setAuditModalCase(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 2: FULL CASE DETAILS (9-STEP VIEW)
          ============================================================== */}
      {viewDetailsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-white shrink-0">
              <div>
                <h3 className="font-bold text-[#0D2B55] text-[16px]">
                  Full Case Details — {viewDetailsModal.caseCode}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Raised on {viewDetailsModal.dateRaised} • Age: {viewDetailsModal.ageInDays} days • Status: {viewDetailsModal.statusLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewDetailsModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 bg-[#FAF8F4] space-y-4">
              
              {/* Section 1: Employee & Offence */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">1</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Employee &amp; Charge Information</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">EMPLOYEE</span>
                    <span className="font-medium text-slate-900">{viewDetailsModal.employee.name} (ID: {viewDetailsModal.employee.id})</span>
                    <span className="text-slate-500 block text-[11px]">{viewDetailsModal.employee.designation} — {viewDetailsModal.employee.department}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">SUPERVISOR / RAISED BY</span>
                    <span className="font-medium text-slate-900">{viewDetailsModal.supervisor}</span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg mt-3">
                  <div className="font-bold text-xs text-[#0D2B55] mb-1">
                    {viewDetailsModal.offence.title}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <span>Category: <strong>{viewDetailsModal.offence.category}</strong></span>
                    <span>•</span>
                    <span>Occurrence: <strong>{viewDetailsModal.occurrence}</strong></span>
                    {viewDetailsModal.actionCode && (
                      <>
                        <span>•</span>
                        <span>Action: <strong className="text-[#0D2B55]">{viewDetailsModal.actionCode} ({viewDetailsModal.actionText})</strong></span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2: Statement */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">2</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Line Manager Statement</span>
                </div>
                <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800 text-xs whitespace-pre-wrap leading-relaxed">
                  {viewDetailsModal.statement || 'No statement details provided.'}
                </div>
              </div>

              {/* Section 3: Investigation */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">3</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Investigation &amp; Witnesses</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">FINDINGS</span>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800">
                      {viewDetailsModal.investigationDetails?.findings || 'No formal investigation findings recorded.'}
                    </div>
                  </div>
                  {Array.isArray(viewDetailsModal.investigationDetails?.witnesses) && viewDetailsModal.investigationDetails.witnesses.length > 0 && (
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">WITNESSES</span>
                      <div className="space-y-1.5">
                        {viewDetailsModal.investigationDetails.witnesses.map((w, i) => (
                          <div key={i} className="p-2 bg-[#FAF8F4] border border-[#E2DDD4] rounded text-[11px]">
                            <strong>{w.name}:</strong> {w.statement || 'No statement'}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Employee Response & Final Decision */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">4</span>
                  <span className="text-[13px] font-bold text-[#0D2B55]">Employee Response &amp; CEO Decision</span>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">EMPLOYEE RESPONSE</span>
                    <div className="p-3 bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg text-slate-800">
                      {viewDetailsModal.employeeResponse || 'No employee response recorded or proceeding without response.'}
                    </div>
                  </div>
                  {viewDetailsModal.finalAction && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block mb-0.5">FINAL CEO ACTION</span>
                      <div className="font-bold text-emerald-900 text-xs">{viewDetailsModal.finalAction}</div>
                      {viewDetailsModal.ceoNote && (
                        <div className="text-[11px] text-emerald-800 mt-1">{viewDetailsModal.ceoNote}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 5: Evidence */}
              <div className="bg-white border border-[#E2DDD4] rounded-xl p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">5</span>
                    <span className="text-[13px] font-bold text-[#0D2B55]">Evidence</span>
                  </div>
                  <EvidenceSourceFilter
                    files={viewDetailsModal.attachedFiles}
                    evidenceDetails={viewDetailsModal.evidenceDetails}
                    value={evidenceSourceFilter}
                    onChange={setEvidenceSourceFilter}
                  />
                </div>
                <EvidenceGallery
                  files={viewDetailsModal.attachedFiles}
                  evidenceDetails={viewDetailsModal.evidenceDetails}
                  sourceFilter={evidenceSourceFilter}
                  emptyText="No documents or images uploaded."
                />
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-white flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViewDetailsModal(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 3: DELETE / PURGE CONFIRMATION MODAL
          ============================================================== */}
      {deleteModalCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col font-sans animate-in zoom-in-95 duration-200 overflow-hidden">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-rose-100 flex items-center justify-between bg-rose-50/50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center text-rose-600">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-rose-900 text-[15px]">
                    Confirm Permanent Case Purge
                  </h3>
                  <p className="text-[11px] text-rose-700">
                    Disciplinary Record: {deleteModalCase.caseCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalCase(null)}
                disabled={isDeleting}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 text-xs text-slate-700 space-y-4">
              <p className="leading-relaxed">
                You are about to permanently delete this disciplinary case from the system database. This action complies with data retention policies for records older than 3 months.
              </p>

              {/* Case Summary Card */}
              <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Case Code:</span>
                  <span className="font-bold text-[#0D2B55]">{deleteModalCase.caseCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Employee:</span>
                  <span className="font-semibold text-slate-800">{deleteModalCase.employee.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Offence:</span>
                  <span className="font-medium text-slate-800 truncate max-w-[220px]" title={deleteModalCase.offence.title}>
                    {deleteModalCase.offence.title}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Record Age:</span>
                  <span className="font-bold text-rose-700">
                    {deleteModalCase.ageInDays} days old ({deleteModalCase.isOlderThan6Months ? '> 6 months' : '> 3 months'})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Status:</span>
                  <span className="font-semibold text-slate-800">{deleteModalCase.statusLabel}</span>
                </div>
              </div>

              {/* Warning Notice */}
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-[11px] leading-relaxed">
                <strong>Warning:</strong> This operation will permanently remove the case, all associated statement history, attached evidence references, and its entire audit trail from the database. This action cannot be reversed.
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setDeleteModalCase(null)}
                disabled={isDeleting}
                className="px-4 py-2 bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePurgeCase}
                disabled={isDeleting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Purging...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Permanently Purge Case</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
