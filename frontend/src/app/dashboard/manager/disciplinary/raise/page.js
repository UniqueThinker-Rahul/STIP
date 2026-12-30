"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import {
  Paperclip, Plus, ChevronDown, Loader2, X, AlertTriangle, Trash2, CheckCircle2
} from 'lucide-react';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '../../../../../lib/api';
import EvidenceGallery, { EvidenceSourceFilter, getEvidenceUrl, getDisplayFileName } from '../../../../../components/EvidenceGallery';

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

const ACTIONS = {
  A: "A — Admonishment (verbal warning)",
  R: "R — Written warning",
  S3: "S3 — 3-day suspension (unpaid)",
  S10: "S10 — 10-day suspension (unpaid)",
  S20: "S20 — 20-day suspension (unpaid)",
  D: "D — Dismissal"
};

const ACTION_ORDER = ['A', 'R', 'S3', 'S10', 'S20', 'D'];

const parseActionsFromRule = (ruleStr) => {
  if (!ruleStr || typeof ruleStr !== 'string') return [];
  const cleaned = ruleStr.trim();
  if (ACTIONS[cleaned]) return [ACTIONS[cleaned]];

  const rangeMatch = cleaned.match(/^([A-Z0-9]+)\s*(?:->|→|-|to)\s*([A-Z0-9]+)$/i);
  if (rangeMatch) {
    const startCode = rangeMatch[1].toUpperCase();
    const endCode = rangeMatch[2].toUpperCase();
    const startIdx = ACTION_ORDER.indexOf(startCode);
    const endIdx = ACTION_ORDER.indexOf(endCode);
    if (startIdx !== -1 && endIdx !== -1 && startIdx <= endIdx) {
      return ACTION_ORDER.slice(startIdx, endIdx + 1).map(code => ACTIONS[code]).filter(Boolean);
    }
  }

  const tokens = cleaned.split(/[,/|]+/).map(t => t.trim().toUpperCase()).filter(Boolean);
  const mapped = tokens.map(code => ACTIONS[code]).filter(Boolean);
  return mapped.length > 0 ? mapped : [];
};

const formatDynamicOffenceOption = (item) => {
  if (!item) return '';
  if (typeof item === 'string') return item;
  const title = item.offence || item.text || '';
  if (!title) return '';
  return item.id != null ? `${item.id}. ${title}` : title;
};

const buildOffenceEntry = (item) => {
  const text = formatDynamicOffenceOption(item);
  return {
    text,
    type: item.category || item.type || 'Conduct',
    actionsByOccurrence: {
      1: parseActionsFromRule(item.first),
      2: parseActionsFromRule(item.second),
      3: parseActionsFromRule(item.third)
    }
  };
};

const isWithinSixMonths = (caseRecord, referenceDateStr) => {
  const rawDate = caseRecord?.dateRaised || caseRecord?.createdAt;
  if (!rawDate) return false;
  const recordTime = new Date(rawDate).getTime();
  if (Number.isNaN(recordTime)) return false;

  const refDate = referenceDateStr ? new Date(referenceDateStr) : new Date();
  const sixMonthsAgo = new Date(refDate.getTime());
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const msCutoff = new Date(refDate.getTime() - SIX_MONTHS_MS);
  const cutoff = sixMonthsAgo < msCutoff ? sixMonthsAgo : msCutoff;

  return recordTime >= cutoff.getTime();
};

const normalizeOffenceText = (str = '') =>
  String(str || '').replace(/^\d+\.\s*/, '').trim().toLowerCase();

const getOccurrenceNumber = (offenceText, qualifyingCasesList, refDateStr, sameCasePriorCount = 0) => {
  if (!offenceText) return 1;
  const targetNorm = normalizeOffenceText(offenceText);
  const priorCount = (qualifyingCasesList || []).filter(c =>
    isWithinSixMonths(c, refDateStr) &&
    Array.isArray(c.offences) &&
    c.offences.some(o => normalizeOffenceText(o?.offence) === targetNorm)
  ).length;
  return priorCount + sameCasePriorCount + 1;
};

const getOccurrenceLabel = (num) => {
  const n = Math.max(Number(num) || 1, 1);
  if (n === 1) return '1st occurrence';
  if (n === 2) return '2nd occurrence';
  if (n === 3) return '3rd occurrence';
  return `${n}th occurrence`;
};

const getActionsForOffenceAndOccurrence = (offenceText, occurrenceNum, offencesCatalog = []) => {
  const matchedOffence = offencesCatalog.find(o => o.text === offenceText);
  if (!matchedOffence || !matchedOffence.actionsByOccurrence) return [];
  const occ = Math.max(Number(occurrenceNum) || 1, 1);
  if (matchedOffence.actionsByOccurrence[occ]) {
    return matchedOffence.actionsByOccurrence[occ];
  }
  const tier = Math.min(occ, 3);
  return matchedOffence.actionsByOccurrence[tier] || [];
};

const formatAuditTrail = (auditTrail, fallbackText) => {
  if (!auditTrail) return fallbackText;
  const formatEntry = (entry) => {
    if (typeof entry === 'string') return entry;
    if (!entry || typeof entry !== 'object') return '';
    const timePart = entry.timestamp ? new Date(entry.timestamp).toISOString().replace('T', ' ').slice(0, 16) : '';
    const actorPart = [entry.actorName, entry.actorRole].filter(Boolean).join(' — ');
    const actionPart = entry.action || '';
    const detailsPart = typeof entry.details === 'string'
      ? entry.details
      : (entry.details ? JSON.stringify(entry.details) : '');
    return [timePart, actorPart, actionPart, detailsPart].filter(Boolean).join(' • ');
  };

  if (Array.isArray(auditTrail)) {
    const formatted = auditTrail.map(formatEntry).filter(Boolean);
    return formatted.length > 0 ? formatted.join(' | ') : fallbackText;
  }
  return formatEntry(auditTrail) || fallbackText;
};

function RaiseCaseForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const editId = searchParams ? searchParams.get('editId') : null;

  const [showInfoBox, setShowInfoBox] = useState(true);
  const [showTitleTooltip, setShowTitleTooltip] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [offencesData, setOffencesData] = useState([]);
  const [isEmployeeDropdownOpen, setIsEmployeeDropdownOpen] = useState(false);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [employeeCases, setEmployeeCases] = useState({ open: [], closed: [] });
  const [qualifyingCases, setQualifyingCases] = useState([]);
  const [offences, setOffences] = useState([{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }]);
  const [dateRaised, setDateRaised] = useState('2026-06-21');
  const [statement, setStatement] = useState('');
  const [isSerious, setIsSerious] = useState(false);
  const [files, setFiles] = useState([]);
  const [existingFiles, setExistingFiles] = useState([]);

  // Modal State for "View History"
  const [viewingCase, setViewingCase] = useState(null);
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');
  const [blockingAlert, setBlockingAlert] = useState({ open: false, title: '', message: '', variant: 'warning' });
  const alertDialogRef = useRef(null);
  const alertOkBtnRef = useRef(null);
  const alertResolverRef = useRef(null);

  useEffect(() => {
    const dialog = alertDialogRef.current;
    if (!dialog) return;
    if (blockingAlert.open) {
      if (!dialog.open) dialog.showModal();
      alertOkBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [blockingAlert.open]);

  const showBlockingAlert = ({ title, message, variant = 'warning' }) =>
    new Promise((resolve) => {
      alertResolverRef.current = resolve;
      setBlockingAlert({ open: true, title, message, variant });
    });

  const handleConfirmBlockingAlert = () => {
    const resolve = alertResolverRef.current;
    alertResolverRef.current = null;
    setBlockingAlert((prev) => ({ ...prev, open: false }));
    if (typeof resolve === 'function') resolve();
  };

  useEffect(() => {
    setEvidenceSourceFilter('ALL');
  }, [viewingCase?._id]);

  const dropdownRef = useRef(null);

  const recalculateOffencesForCases = (currentOffences, activeQualifyingCases, refDateStr, catalog = offencesData) => {
    const seenCounts = {};
    return currentOffences.map(off => {
      if (!off.offence) {
        return { ...off, occurrence: '1st occurrence', action: '' };
      }
      const normKey = normalizeOffenceText(off.offence);
      const sameCasePriorCount = seenCounts[normKey] || 0;
      seenCounts[normKey] = sameCasePriorCount + 1;

      const occNum = getOccurrenceNumber(off.offence, activeQualifyingCases, refDateStr, sameCasePriorCount);
      const allowedActions = getActionsForOffenceAndOccurrence(off.offence, occNum, catalog);
      const nextAction = allowedActions.includes(off.action)
        ? off.action
        : (allowedActions.length === 1 ? allowedActions[0] : '');

      return {
        ...off,
        occurrence: getOccurrenceLabel(occNum),
        action: nextAction
      };
    });
  };

  const fetchOffences = async () => {
    try {
      const res = await api.get('/offences').catch(() => ({ data: { data: [] } }));
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      const mapped = list.map(buildOffenceEntry).filter(o => o.text);
      setOffencesData(mapped);
      setOffences(prev => recalculateOffencesForCases(prev, qualifyingCases, dateRaised, mapped));
    } catch (error) {
      console.error("Failed to load offences", error);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const res = await api.get('/users/my-team').catch(() => ({ data: { data: [] } }));
      const myTeam = res.data?.data || [];

      const teamWithCases = await Promise.all(myTeam.map(async (emp) => {
        const caseRes = await api.get(`/disciplinary/employee/${emp._id}`).catch(() => ({ data: { data: [] } }));
        const allCases = caseRes.data?.data || [];
        const sixMonthCases = allCases.filter(c => isWithinSixMonths(c, dateRaised));

        const openCases = sixMonthCases.filter(c => c.status !== 'CLOSED' && c.status !== 'RESOLVED' && c.status !== 'WITHDRAWN');

        return {
          _id: emp._id,
          name: `${emp.personalDetails?.firstName || ''} ${emp.personalDetails?.lastName || ''}`.trim(),
          jobTitle: emp.employmentDetails?.jobTitle || 'Employee',
          department: emp.employmentDetails?.department || 'Operations',
          openCasesCount: openCases.length,
          qualifyingCasesCount: sixMonthCases.length,
          allCases: allCases
        };
      }));

      setEmployees(teamWithCases);
    } catch (error) {
      console.error("Failed to load team members", error);
    } finally {
      setIsLoadingEmployees(false);
    }
  };

  useEffect(() => {
    setIsLoadingEmployees(true);
    fetchOffences();
    fetchTeamMembers();

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsEmployeeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // AUTO-FILL LOGIC: Fetch Draft Data if `editId` is in the URL
  useEffect(() => {
    if (editId && employees.length > 0) {
      api.get(`/disciplinary/${editId}`).then(res => {
        const data = res.data?.data;
        if (data) {
          const emp = employees.find(e => e._id === (data.employeeId?._id || data.employeeId));
          if (emp) setSelectedEmployee(emp);
          const loadedOffences = data.offences && data.offences.length > 0
            ? data.offences
            : [{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }];
          setOffences(recalculateOffencesForCases(loadedOffences, qualifyingCases, dateRaised, offencesData));
          setDateRaised(data.dateRaised ? new Date(data.dateRaised).toISOString().split('T')[0] : '2026-06-21');
          setStatement(data.statement || '');
          setIsSerious(data.isSerious || false);
          setExistingFiles(data.attachedFiles || []);
        }
      }).catch(err => console.error("Error fetching draft case for editing", err));
    }
  }, [editId, employees, offencesData]);

  useEffect(() => {
    if (selectedEmployee) {
      api.get(`/disciplinary/employee/${selectedEmployee._id}`)
        .then(res => {
          const cases = res.data?.data || [];
          const withinSixMonths = cases.filter(c => isWithinSixMonths(c, dateRaised));
          const open = withinSixMonths.filter(c => c.status !== 'CLOSED' && c.status !== 'RESOLVED' && c.status !== 'WITHDRAWN');
          const closed = withinSixMonths.filter(c => c.status === 'CLOSED' || c.status === 'RESOLVED');
          setEmployeeCases({ open, closed });
          setQualifyingCases(withinSixMonths);
          setOffences(prev => recalculateOffencesForCases(prev, withinSixMonths, dateRaised, offencesData));
        })
        .catch(() => {
          setEmployeeCases({ open: [], closed: [] });
          setQualifyingCases([]);
        });
    } else {
      setEmployeeCases({ open: [], closed: [] });
      setQualifyingCases([]);
      setOffences(prev => recalculateOffencesForCases(prev, [], dateRaised, offencesData));
    }
  }, [selectedEmployee, dateRaised]);

  const handleAddOffence = () => {
    const nextId = offences.reduce((max, o) => Math.max(max, Number(o.id) || 0), 0) + 1;
    const nextList = [...offences, { id: nextId, offence: '', action: '', occurrence: '1st occurrence' }];
    setOffences(recalculateOffencesForCases(nextList, qualifyingCases, dateRaised, offencesData));
  };

  const handleRemoveOffence = (id) => {
    if (offences.length <= 1) return;
    const filtered = offences.filter(off => (off.id || off._id) !== id);
    setOffences(recalculateOffencesForCases(filtered, qualifyingCases, dateRaised, offencesData));
  };

  const handleUpdateOffence = (id, field, value) => {
    const updated = offences.map(off => {
      if ((off.id || off._id) === id) {
        return { ...off, [field]: value };
      }
      return off;
    });
    setOffences(recalculateOffencesForCases(updated, qualifyingCases, dateRaised, offencesData));
  };

  const handleFileUpload = (e) => {
    const uploadedFiles = Array.from(e.target.files || []);
    if (uploadedFiles.length > 0) {
      setFiles((prev) => [...prev, ...uploadedFiles]);
    }
    e.target.value = '';
  };

  const removeExistingFile = (fileName) => {
    setExistingFiles(existingFiles.filter(f => f !== fileName));
  };

  const removeNewFile = (fileObj) => {
    setFiles(files.filter(f => f.name !== fileObj.name));
  };

  const handleSubmit = async (isDraft) => {
    if (!selectedEmployee) {
      await showBlockingAlert({
        title: 'Employee Required',
        message: 'Please select an employee first.',
        variant: 'warning'
      });
      return;
    }
    if (!statement.trim()) {
      await showBlockingAlert({
        title: 'Statement Required',
        message: 'Please provide a statement of facts.',
        variant: 'warning'
      });
      return;
    }

    try {
      setIsSubmitting(true);

      const formData = new FormData();
      formData.append('employeeId', selectedEmployee._id);

      const cleanOffences = offences.map(o => ({ offence: o.offence, action: o.action, occurrence: o.occurrence }));
      formData.append('offences', JSON.stringify(cleanOffences));

      formData.append('dateRaised', dateRaised);
      formData.append('statement', statement);
      formData.append('isSerious', isSerious);
      formData.append('status', isDraft ? 'DRAFT' : 'SUBMITTED_TO_HR');

      formData.append('retainedFiles', JSON.stringify(existingFiles));

      files.forEach((file) => {
        formData.append('files', file);
      });

      const multipartConfig = { headers: { 'Content-Type': undefined } };

      if (editId) {
        await api.put(`/disciplinary/${editId}`, formData, multipartConfig);
        await showBlockingAlert({
          title: isDraft ? 'Draft Updated' : 'Case Submitted',
          message: isDraft ? 'Draft successfully updated!' : 'Case updated and submitted to HR!',
          variant: 'success'
        });
        router.push('/dashboard/manager/disciplinary/team');
      } else {
        const createRes = await api.post('/disciplinary', formData, multipartConfig);
        const generatedCaseId = createRes?.data?.data?.caseId;
        const idSuffix = generatedCaseId ? ` (Case ID: ${generatedCaseId})` : '';
        await showBlockingAlert({
          title: isDraft ? 'Draft Saved' : 'Case Submitted',
          message: isDraft ? `Draft successfully saved to Database!${idSuffix}` : `Case officially submitted to HR Database!${idSuffix}`,
          variant: 'success'
        });

        setSelectedEmployee(null);
        setOffences([{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }]);
        setStatement('');
        setIsSerious(false);
        setFiles([]);
        setExistingFiles([]);
        setDateRaised('2026-06-21');
        await fetchTeamMembers();
      }

    } catch (error) {
      console.error("Database Save Error:", error);
      await showBlockingAlert({
        title: 'Submission Warning',
        message: error.response?.data?.message || 'Failed to save to Database.',
        variant: 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getBadgeFromAction = (actionStr) => {
    if (!actionStr) return null;
    const match = actionStr.split(' — ')[0];
    return match || actionStr;
  };

  const formatDateString = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toISOString().split('T')[0];
    } catch (e) {
      return dateString;
    }
  };

  const getEvidenceFileUrl = (fileName) => getEvidenceUrl(fileName);

  const ModalSection = ({ number, title, headerAction, children }) => (
    <div className="border border-[#E2DDD4] rounded-lg overflow-hidden mb-4 shadow-2xs">
      <div className="bg-[#FAF8F4] border-b border-[#E2DDD4] px-4 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">{number}</span>
          <span className="text-[13px] font-bold text-[#0D2B55]">{title}</span>
        </div>
        {headerAction}
      </div>
      <div className="p-4 bg-white text-[13px] text-slate-700">
        {children}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">
      {/* Header */}
      <div className="mb-5 relative">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            {editId ? 'Edit Disciplinary Case' : 'Raise a Disciplinary Case'}
          </h1>
          {/* Circular (i) icon with Popover Tooltip */}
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
                Start a formal case. Add one or more offences — each is checked for its own occurrence and penalty range.
              </div>
            )}
          </div>
        </div>
        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Counsel first — raise a formal case only if the problem continues
        </p>
      </div>

      {/* "How Raise a Case works" Info Box */}
      {showInfoBox && (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
                i
              </span>
              <span className="font-bold text-[#0D2B55] text-[14px]">
                How Raise a Case works
              </span>
              <span className="bg-[#DBEAFE] text-[#1E40AF] text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                Line Manager
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowInfoBox(false)}
              className="text-[12px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
            >
              Hide
            </button>
          </div>
          <ul className="mt-3.5 space-y-2 text-[13px] text-[#5A524C] list-disc pl-5">
            <li>Pick the employee and offence — the system checks history and shows the 1st/2nd/3rd occurrence and matching penalty range.</li>
            <li>Your recommended action must sit inside that range. Record the statement of facts, then submit to HR (or save as a draft).</li>
            <li>A single incident can involve several offences — use &ldquo;+ Add offence&rdquo; to add each one; every offence has its own range and recommended action. You can also attach supporting documents or evidence.</li>
            <li>Employees with an open case show a red flag in the dropdown. When selected, you see their open and past cases (with &ldquo;View history&rdquo;) so you can avoid duplicates.</li>
            <li>If the employee has no counselling on file and the case isn&apos;t serious, a reminder suggests counselling first. For a serious offence, tick &ldquo;Serious offence&rdquo; and raise it directly.</li>
            <li>Warnings have an active window — a written warning counts for 3 months, a suspension/final warning for 6 months. After that with no new case, it expires and the slate is wiped clean (it no longer counts toward occurrence).</li>
          </ul>
        </div>
      )}

      {/* Main Form Card Container */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs p-6 mb-8">

        {/* Employee Dropdown */}
        <div className="mb-6 relative" ref={dropdownRef}>
          <label className="text-[13px] font-bold text-slate-800 mb-2 flex items-center gap-1.5">
            Employee
            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
          </label>
          <div
            className={`w-full border rounded-lg p-2.5 flex items-center justify-between shadow-2xs transition-colors ${editId ? 'bg-slate-100 cursor-not-allowed border-[#E2DDD4]' : 'bg-white cursor-pointer hover:border-slate-400 border-[#D5CEBF]'}`}
            onClick={() => !editId && !isLoadingEmployees && setIsEmployeeDropdownOpen(!isEmployeeDropdownOpen)}
          >
            <span className={selectedEmployee ? 'text-slate-900 font-medium text-xs' : 'text-slate-500 text-xs'}>
              {isLoadingEmployees ? 'Loading your team members...' : (selectedEmployee ? `${selectedEmployee.name} — ${selectedEmployee.jobTitle}` : '— Select employee —')}
            </span>
            <ChevronDown size={16} className="text-slate-500" />
          </div>

          {/* Custom Dropdown Options */}
          {isEmployeeDropdownOpen && !isLoadingEmployees && !editId && (
            <div className="absolute z-20 w-full mt-1 bg-white border border-[#D5CEBF] rounded-lg shadow-lg max-h-64 overflow-y-auto">
              <div
                className="p-3 hover:bg-slate-50 cursor-pointer text-slate-500 border-b border-[#F0EDE6] text-xs"
                onClick={() => { setSelectedEmployee(null); setIsEmployeeDropdownOpen(false); }}
              >
                — Select employee —
              </div>
              {employees.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">No direct reports found.</div>
              ) : (
                employees.map((emp) => (
                  <div
                    key={emp._id}
                    className={`p-3 flex items-center cursor-pointer text-xs hover:bg-slate-100 ${selectedEmployee?._id === emp._id ? 'bg-[#0D2B55] text-white hover:bg-[#153B70]' : 'text-slate-800'}`}
                    onClick={() => { setSelectedEmployee(emp); setIsEmployeeDropdownOpen(false); }}
                  >
                    {emp.openCasesCount > 0 ? (
                      <div className="w-2 h-2 rounded-full bg-red-500 mr-2.5 shrink-0 animate-pulse"></div>
                    ) : (
                      <div className="w-2 h-2 mr-2.5 shrink-0"></div>
                    )}
                    <span>
                      {emp.name} <span className="opacity-75">— {emp.jobTitle}</span> {emp.openCasesCount > 0 && <span className="opacity-90 font-medium">({emp.openCasesCount} open case{emp.openCasesCount > 1 ? 's' : ''})</span>}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Selected Employee Running/Past Cases Status Card */}
        {selectedEmployee && (
          <div className="mb-6 space-y-3">
            {employeeCases.open.length > 0 && (
              <div className="bg-[#FFF5F5] border border-[#FECACA] rounded-lg p-4">
                <div className="text-xs font-bold text-red-800 mb-1 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-600"></span>
                  This employee already has {employeeCases.open.length} open case{employeeCases.open.length > 1 ? 's' : ''} — check for duplicates.
                </div>
                {employeeCases.open.map(c => (
                  <div key={c._id} className="flex items-center justify-between mt-2 pt-2 border-t border-red-100 text-xs">
                    <span className="font-semibold text-slate-800">
                      {c.caseId || 'DC-1048'} — {c.offences?.[0]?.offence || 'Offence'} with <span className="bg-[#FEF9C3] text-[#CA8A04] px-1.5 py-0.5 rounded font-bold">{c.offences?.[0]?.action || 'Warning'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewingCase(c)}
                      className="text-[#0D2B55] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      View history
                    </button>
                  </div>
                ))}
              </div>
            )}

            {employeeCases.closed.length > 0 && (
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-4">
                <div className="text-xs font-semibold text-emerald-800 mb-1">
                  This employee has {employeeCases.closed.length} past (closed) case on record (within 6 months)
                </div>
                {employeeCases.closed.map(c => (
                  <div key={c._id} className="flex items-center justify-between mt-2 pt-2 border-t border-emerald-100 text-xs">
                    <span className="text-slate-700">{c.caseId || 'DC-1044'} — {c.offences?.[0]?.offence || 'Offence'}</span>
                    <button
                      type="button"
                      onClick={() => setViewingCase(c)}
                      className="text-[#0D2B55] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      View history
                    </button>
                  </div>
                ))}
              </div>
            )}

            {employeeCases.open.length === 0 && employeeCases.closed.length === 0 && (
              <div className="bg-[#FAF8F4] border border-[#E8E3DA] rounded-lg p-3 text-xs text-slate-700 flex items-center gap-2">
                <span className="font-semibold">💬 No counselling on file — consider counselling first.</span>
                <span className="text-slate-500">Counselling is recommended first for a minor or first-time issue. For a serious offence, tick &ldquo;Serious offence&rdquo; below and raise the case directly.</span>
              </div>
            )}
          </div>
        )}

        {/* Offences Section */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-3">
            <span className="text-[13px] font-bold text-slate-800">
              Offences <span className="font-normal text-[#8C827A]">(a single incident may involve more than one)</span>
            </span>
            <button
              type="button"
              onClick={handleAddOffence}
              className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-[12px] font-semibold px-3 py-1.5 rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={14} /> Add offence
              <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
            </button>
          </div>

          <div className="space-y-4">
            {offences.map((off, index) => {
              const rowId = off.id || off._id;
              const normKey = normalizeOffenceText(off.offence);
              const sameCasePriorCount = off.offence
                ? offences.slice(0, index).filter(prevOff => normalizeOffenceText(prevOff.offence) === normKey).length
                : 0;
              const occNum = off.offence ? getOccurrenceNumber(off.offence, qualifyingCases, dateRaised, sameCasePriorCount) : 1;
              const availableActions = off.offence ? getActionsForOffenceAndOccurrence(off.offence, occNum, offencesData) : [];

              return (
                <div key={rowId || index} className="border border-[#E2DDD4] rounded-lg p-4 bg-white shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold text-[#0D2B55]">Offence {index + 1}</h3>
                    {offences.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOffence(rowId)}
                        className="text-xs text-red-600 hover:text-red-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    )}
                  </div>

                  {off.offence && (
                    <div className="mb-3 text-xs inline-flex items-center bg-[#FAF8F4] text-slate-700 px-2.5 py-1 rounded border border-[#E2DDD4]">
                      {off.occurrence} <span className="text-[#DC2626] font-bold ml-1 tracking-wide">AW</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Offence</label>
                      <select
                        className="w-full border border-[#D5CEBF] rounded-md p-2 text-xs focus:ring-[#0D2B55] focus:border-[#0D2B55] truncate bg-white shadow-2xs text-slate-800"
                        value={off.offence}
                        onChange={(e) => handleUpdateOffence(rowId, 'offence', e.target.value)}
                      >
                        <option value="">— Select offence —</option>
                        {offencesData.map((offenceItem, i) => (
                          <option key={i} value={offenceItem.text}>{offenceItem.text}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Recommended action</label>
                      <select
                        className="w-full border border-[#D5CEBF] rounded-md p-2 text-xs focus:ring-[#0D2B55] focus:border-[#0D2B55] bg-white shadow-2xs text-slate-800 disabled:bg-slate-50"
                        value={off.action}
                        onChange={(e) => handleUpdateOffence(rowId, 'action', e.target.value)}
                        disabled={!off.offence}
                      >
                        <option value="">— Select action —</option>
                        {availableActions.map((action, i) => (
                          <option key={i} value={action}>{action}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Date Raised */}
        <div className="mb-6 w-full max-w-sm">
          <label className="block text-[13px] font-bold text-slate-800 mb-2">Date raised</label>
          <input
            type="date"
            className="w-full border border-[#D5CEBF] rounded-md p-2 text-xs focus:ring-[#0D2B55] focus:border-[#0D2B55] shadow-2xs text-slate-800 bg-white"
            value={dateRaised}
            onChange={(e) => setDateRaised(e.target.value)}
          />
        </div>

        {/* Statement of Facts */}
        <div className="mb-6">
          <label className="block text-[13px] font-bold text-slate-800 mb-2">Statement of facts</label>
          <textarea
            className="w-full border border-[#D5CEBF] rounded-md p-3 text-xs focus:ring-[#0D2B55] focus:border-[#0D2B55] min-h-[100px] resize-y shadow-2xs text-slate-800 placeholder:text-slate-400"
            placeholder="What happened, investigations, employee response so far..."
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
          ></textarea>
        </div>

        {/* Supporting Documents */}
        <div className="mb-6">
          <label className="text-[13px] font-bold text-slate-800 mb-2 flex items-center gap-1.5">
            Supporting documents &amp; evidence
            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
          </label>
          <div className="w-full border border-dashed border-[#D5CEBF] rounded-lg p-5 bg-[#FAF8F4] flex items-center justify-center hover:bg-[#F5F2EB] transition-colors relative cursor-pointer">
            <input
              type="file"
              multiple
              accept="image/*, video/*, audio/*, .pdf, .doc, .docx, .txt"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={handleFileUpload}
            />
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <Paperclip size={16} /> Click to upload documents or images
            </div>
          </div>

          {(files.length > 0 || existingFiles.length > 0) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {existingFiles.map((file, i) => (
                <span key={`ex-${i}`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 px-3 py-1.5 rounded-md border border-slate-200">
                  <Paperclip size={12} className="text-slate-500" />
                  <a
                    href={getEvidenceFileUrl(file)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline text-[#0D2B55]"
                    title="Open file"
                  >
                    {getDisplayFileName(file)}
                  </a>
                  <X size={12} className="cursor-pointer text-red-500 ml-1 hover:bg-red-100 rounded-full" onClick={() => removeExistingFile(file)} title="Remove file" />
                </span>
              ))}
              {files.map((file, i) => (
                <span key={`new-${i}`} className="flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-[#FAF8F4] px-3 py-1.5 rounded-md border border-[#E2DDD4]">
                  <Paperclip size={12} className="text-slate-500" />
                  {file.name}
                  <X size={12} className="cursor-pointer text-red-500 ml-1 hover:bg-red-100 rounded-full" onClick={() => removeNewFile(file)} title="Remove file" />
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Serious Offence HR Alert Bar */}
        <div className="border border-[#FECACA] bg-[#FFF5F5] rounded-lg p-3.5 mb-6 flex items-center gap-3">
          <input
            type="checkbox"
            id="seriousOffence"
            className="w-4 h-4 text-red-600 border-red-300 rounded focus:ring-red-500 cursor-pointer"
            checked={isSerious}
            onChange={(e) => setIsSerious(e.target.checked)}
          />
          <label htmlFor="seriousOffence" className="text-xs cursor-pointer text-[#B91C1C] font-normal">
            <span className="font-bold">Serious offence</span> — report to HR immediately. HR is alerted now, while the investigation continues.
          </label>
        </div>

        {/* Form Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#F0EDE6]">
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={isSubmitting}
            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-4 py-2 rounded-lg shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 size={14} className="animate-spin text-slate-500" /> : null}
            {editId ? 'Update draft' : 'Save as draft'}
            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={isSubmitting}
            className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-5 py-2.5 rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : null}
            Submit to HR
            <span className="w-3.5 h-3.5 rounded-full bg-[#1A3D6D] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
          </button>
        </div>

      </div>

      {/* Floating Buttons: Help & Guided Tour */}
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

      {/* 9-Step Full Case History Modal */}
      {viewingCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col font-sans animate-in zoom-in-95 duration-200">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-[#FAF8F4] rounded-t-xl shrink-0">
              <h3 className="font-bold text-[#0D2B55] text-[16px]">
                Full case history — {viewingCase.caseId || 'DC-1067'}
              </h3>
              <button
                type="button"
                onClick={() => setViewingCase(null)}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto flex-1 bg-white space-y-4">

              {/* 1. Employee & charge */}
              <ModalSection number="1" title="Employee & charge">
                <div className="grid grid-cols-[100px_1fr] gap-x-2 gap-y-2 mb-3 items-center">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">EMPLOYEE</span>
                  <span className="text-xs font-medium text-slate-900">{selectedEmployee?.name || 'Lesivou Bulabalavu'} — {selectedEmployee?.jobTitle || 'ICT Manager, ICT'}</span>

                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">SUPERVISOR</span>
                  <span className="text-xs font-medium text-slate-900">{viewingCase.supervisorName || 'Harbert Tom'}</span>
                </div>

                <div className="border border-[#E2DDD4] rounded-lg p-3 bg-white mt-3">
                  <h4 className="font-bold text-[#0D2B55] text-xs mb-1.5 leading-tight">
                    {viewingCase.offences?.[0]?.offence || '16. Excessive/improper personal use of Company equipment (phone, PC, email, internet)'}
                  </h4>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                    {offencesData.find(o => o.text === viewingCase.offences?.[0]?.offence)?.type || 'Performance'} &bull; {viewingCase.offences?.[0]?.occurrence || '1st occurrence'} &bull; range
                    <span className="bg-[#E0E7FF] text-[#4F46E5] font-bold px-1.5 py-0.5 rounded text-[10px]">A</span>
                    <span className="text-slate-400">&rarr;</span>
                    <span className="bg-[#FEF9C3] text-[#CA8A04] font-bold px-1.5 py-0.5 rounded text-[10px]">R</span>
                    &bull; LM recommended
                    <span className="bg-[#E0E7FF] text-[#4F46E5] font-bold px-1.5 py-0.5 rounded text-[10px]">
                      {getBadgeFromAction(viewingCase.offences?.[0]?.action) || 'A'}
                    </span>
                  </div>
                </div>
              </ModalSection>

              {/* 2. Counselling before the case */}
              <ModalSection number="2" title="Counselling before the case">
                <span className="text-slate-500 italic text-xs">{viewingCase.counselling || 'No counselling recorded for this employee.'}</span>
              </ModalSection>

              {/* 3. Case raised by the line manager */}
              <ModalSection number="3" title="Case raised by the line manager">
                <div className="grid grid-cols-[130px_1fr] gap-x-2 gap-y-2 mb-3 items-center">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">DATE RAISED</span>
                  <span className="text-xs font-mono text-slate-900">{formatDateString(viewingCase.dateRaised)}</span>

                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">LM RECOMMENDED</span>
                  <span className="text-xs flex items-center gap-2 font-medium text-slate-900">
                    <span className="bg-[#E0E7FF] text-[#4F46E5] font-bold px-1.5 py-0.5 rounded text-[10px]">
                      {getBadgeFromAction(viewingCase.offences?.[0]?.action) || 'A'}
                    </span>
                    {viewingCase.offences?.[0]?.action || 'Admonishment (verbal warning)'}
                  </span>
                </div>

                {viewingCase.isSerious === true && (
                  <div className="bg-[#FFF5F5] text-[#B91C1C] text-xs font-semibold p-2.5 rounded border border-[#FECACA] mb-3 flex items-center gap-2">
                    <AlertTriangle size={14} strokeWidth={2.5} /> Flagged as a serious offence — reported to HR immediately.
                  </div>
                )}

                <div className="border border-[#E2DDD4] rounded-lg p-3 text-xs bg-[#FAF8F4] text-slate-700 min-h-[50px]">
                  {viewingCase.statement || 'No statement provided.'}
                </div>
              </ModalSection>

              {/* 4. HR investigation */}
              <ModalSection number="4" title="HR investigation">
                <span className="text-slate-500 italic text-xs">{viewingCase.hrInvestigation || 'No investigation recorded yet.'}</span>
              </ModalSection>

              {/* 5. Witness statements */}
              <ModalSection number="5" title="Witness statements">
                <span className="text-slate-500 italic text-xs">{viewingCase.witnesses || 'No witnesses recorded.'}</span>
              </ModalSection>

              {/* 6. Evidence */}
              <ModalSection
                number="6"
                title="Evidence"
                headerAction={
                  <EvidenceSourceFilter
                    files={viewingCase.attachedFiles}
                    evidenceDetails={viewingCase.evidenceDetails}
                    value={evidenceSourceFilter}
                    onChange={setEvidenceSourceFilter}
                  />
                }
              >
                <EvidenceGallery
                  files={viewingCase.attachedFiles}
                  evidenceDetails={viewingCase.evidenceDetails}
                  sourceFilter={evidenceSourceFilter}
                  emptyText="No documents or images uploaded."
                />
              </ModalSection>

              {/* 7. Escalation & recommendations */}
              <ModalSection number="7" title="Escalation & recommendations">
                <div className="grid grid-cols-[100px_1fr] gap-x-2 gap-y-2 mb-2 items-center">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">ROUTE</span>
                  <span className="text-xs font-medium text-slate-900">{viewingCase.route || 'Handled at HR level'}</span>
                </div>
                <div className="text-slate-600 text-xs mt-1">
                  {viewingCase.escalation || 'No escalation recorded.'}
                </div>
              </ModalSection>

              {/* 8. Employee response & decision */}
              <ModalSection number="8" title="Employee response & decision">
                <div className="text-slate-500 italic text-xs mb-3">{viewingCase.employeeResponse || 'No response recorded.'}</div>
                <div className="grid grid-cols-[130px_1fr] gap-x-2 items-center">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">CURRENT STATUS</span>
                  <span className="bg-[#FFEDD5] text-[#C2410C] font-bold px-2 py-0.5 rounded text-[10px] w-fit">
                    {viewingCase.status || 'With HR'}
                  </span>
                </div>
              </ModalSection>

              {/* 9. Audit trail */}
              <ModalSection number="9" title="Audit trail">
                <div className="text-slate-600 text-xs">
                  {formatAuditTrail(
                    viewingCase.auditTrail,
                    `${formatDateString(viewingCase.createdAt || viewingCase.dateRaised)} • Line Manager — Raised case`
                  )}
                </div>
              </ModalSection>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex justify-end rounded-b-xl shrink-0">
              <button
                type="button"
                onClick={() => setViewingCase(null)}
                className="px-6 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered Blocking Popup/Warning Modal (requires explicit OK click) */}
      <style>{`
        dialog.raise-blocking-dialog:modal {
          overscroll-behavior: contain;
        }
        dialog.raise-blocking-dialog::backdrop {
          background: rgba(15, 23, 42, 0.6);
          backdrop-filter: blur(4px);
          overflow: hidden;
          overscroll-behavior: contain;
        }
      `}</style>
      <dialog
        ref={alertDialogRef}
        {...{ closedby: 'none' }}
        aria-labelledby="raise-alert-title"
        aria-describedby="raise-alert-message"
        onCancel={(e) => e.preventDefault()}
        onClose={(e) => {
          const dlg = e.currentTarget;
          if (alertResolverRef.current && !dlg.open) {
            requestAnimationFrame(() => {
              if (alertResolverRef.current && !dlg.open) {
                dlg.showModal();
              }
            });
          }
        }}
        className="raise-blocking-dialog m-auto p-0 bg-transparent border-0 max-w-md w-[calc(100%-2rem)] shadow-none"
      >
        <div className="bg-white rounded-2xl border border-[#E2DDD4] shadow-2xl overflow-hidden font-sans">
          <div className="px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                blockingAlert.variant === 'success'
                  ? 'bg-emerald-100 text-emerald-700'
                  : blockingAlert.variant === 'error'
                    ? 'bg-red-100 text-red-600'
                    : 'bg-amber-100 text-amber-700'
              }`}
            >
              {blockingAlert.variant === 'success' ? (
                <CheckCircle2 size={20} />
              ) : (
                <AlertTriangle size={20} />
              )}
            </div>
            <h1 id="raise-alert-title" className="text-[16px] font-bold text-[#0D2B55]">
              {blockingAlert.title || 'Notice'}
            </h1>
          </div>

          <div className="p-6">
            <p id="raise-alert-message" className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {blockingAlert.message}
            </p>
            <div className="mt-6 flex justify-end">
              <button
                ref={alertOkBtnRef}
                type="button"
                autoFocus
                onClick={handleConfirmBlockingAlert}
                className={`px-6 py-2 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer ${
                  blockingAlert.variant === 'error'
                    ? 'bg-red-600 hover:bg-red-700'
                    : blockingAlert.variant === 'success'
                      ? 'bg-[#059669] hover:bg-[#047857]'
                      : 'bg-[#0D2B55] hover:bg-[#153B70]'
                }`}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </dialog>

    </div>
  );
}

// Wrap in Suspense to prevent Next.js static de-opt build warnings when using useSearchParams
export default function RaiseCase() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#F5F3EE]"><Loader2 className="animate-spin text-[#0D2B55] w-8 h-8" /></div>}>
      <RaiseCaseForm />
    </Suspense>
  );
}