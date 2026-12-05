"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import {
  Paperclip, Plus, ChevronDown, Loader2, X, AlertTriangle
} from 'lucide-react';
import { useSearchParams, useRouter } from 'next/navigation';
import api from '../../../../../lib/api';

const MAX_CASES_PER_EMPLOYEE = 3;
const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

const ACTIONS = {
  A: "A — Admonishment (verbal warning)",
  R: "R — Written warning",
  S3: "S3 — 3-day suspension (unpaid)",
  S10: "S10 — 10-day suspension (unpaid)",
  S20: "S20 — 20-day suspension (unpaid)",
  D: "D — Dismissal"
};

const OFFENCES_DATA = [
  { text: "1. Unexcused tardiness (late without good reason)", actionsByOccurrence: { 1: [ACTIONS.A], 2: [ACTIONS.R, ACTIONS.S3], 3: [ACTIONS.S10, ACTIONS.D] }, type: "Attendance" },
  { text: "2. Unexcused or unauthorised absence (AWOL)", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3], 2: [ACTIONS.S10, ACTIONS.S20], 3: [ACTIONS.D] }, type: "Attendance" },
  { text: "3. Abandonment of position", actionsByOccurrence: { 1: [ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Attendance" },
  { text: "4. Leaving assigned job during working hours without permission", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R], 2: [ACTIONS.S3, ACTIONS.S10], 3: [ACTIONS.S20, ACTIONS.D] }, type: "Attendance" },
  { text: "5. Loafing, idleness, wasting time", actionsByOccurrence: { 1: [ACTIONS.A], 2: [ACTIONS.R, ACTIONS.S3], 3: [ACTIONS.S20, ACTIONS.D] }, type: "Performance" },
  { text: "6. Careless or negligent workmanship causing waste or delay", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R], 2: [ACTIONS.R, ACTIONS.D], 3: [ACTIONS.D] }, type: "Performance" },
  { text: "7. Traffic violation, reckless driving, improper vehicle operation", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10], 2: [ACTIONS.S10, ACTIONS.S20], 3: [ACTIONS.D] }, type: "Safety" },
  { text: "8. Ignoring safety precautions or not using safety clothing/equipment", actionsByOccurrence: { 1: [ACTIONS.S10], 2: [ACTIONS.S10, ACTIONS.S20], 3: [ACTIONS.D] }, type: "Safety" },
  { text: "9. Smoking in \"No Smoking\" areas; matches/lighters in explosive areas", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Safety" },
  { text: "10. Carrying explosives, firearms or lethal weapons without authorisation", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Safety" },
  { text: "11. Endangering the safety of, or injuring, other personnel", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Safety" },
  { text: "12. Failure to report a personal injury or accident at work", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R], 2: [ACTIONS.A, ACTIONS.R], 3: [ACTIONS.R, ACTIONS.S3] }, type: "Safety" },
  { text: "13. Deliberate failure/delay in carrying out instructions (e.g. monthly reports)", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3], 2: [ACTIONS.S10, ACTIONS.D], 3: [ACTIONS.D] }, type: "Performance" },
  { text: "14. Sleeping on duty (public safety NOT endangered)", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10], 2: [ACTIONS.R, ACTIONS.S10], 3: [ACTIONS.D] }, type: "Performance" },
  { text: "15. Physical/verbal abuse, disrespect, gossip, insulting language, defamation", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "16. Excessive/improper personal use of Company equipment (phone, PC, email, internet)", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R], 2: [ACTIONS.R, ACTIONS.S3], 3: [ACTIONS.S3, ACTIONS.S10] }, type: "Performance" },
  { text: "17. Outside employment or financial interest without CEO approval", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S10, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conflict of Interest" },
  { text: "18. Outside activities/relationships creating a conflict of interest", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S3, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conflict of Interest" },
  { text: "19. Unauthorised access/disclosure/misuse of confidential info or PII", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S3, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conflict of Interest" },
  { text: "20. Inappropriate fraternisation (abuse of chain-of-command relationships)", actionsByOccurrence: { 1: [ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "21. Insubordination — refusing a proper order or abusive language to supervisors", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "22. Reporting for / being on duty under the influence of intoxicants", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S10, ACTIONS.D], 3: [ACTIONS.S20, ACTIONS.D] }, type: "Conduct" },
  { text: "23. Giving or selling intoxicants to others on Company premises", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "24. Gambling or unlawful betting on Company premises", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "25. Promotion of gambling on Company premises", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "26. Indebtedness — not paying just financial obligations to the Company in good faith", actionsByOccurrence: { 1: [ACTIONS.A], 2: [ACTIONS.A, ACTIONS.R], 3: [ACTIONS.R, ACTIONS.D] }, type: "Conduct" },
  { text: "27. Actual or attempted theft of Company or personal property", actionsByOccurrence: { 1: [ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "28. Falsifying attendance records (for self or another)", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "29. Falsification/concealment of material facts; forging records; false info", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "30. Loss, damage or unauthorised use of Company property", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "31. Wilful unofficial use of Company vehicle", actionsByOccurrence: { 1: [ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "32. Borrowing from a subordinate; borrowing/lending over $20 on premises", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "33. Soliciting contributions / promoting unendorsed campaigns on premises", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3], 2: [ACTIONS.S10, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "34. Selling tickets, goods, commodities or services on Company premises", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.S10, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "35. Accepting/soliciting gifts or gratuities from those doing business with Company", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "36. Engaging in black-market activity (e.g. selling Company fuel privately)", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "37. Accepting bribes or improper payments for favourable treatment", actionsByOccurrence: { 1: [ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "38. Misconduct off duty (where it creates risk to safety, operations or trust)", actionsByOccurrence: { 1: [ACTIONS.A, ACTIONS.R], 2: [ACTIONS.S3, ACTIONS.D], 3: [ACTIONS.D] }, type: "Conduct" },
  { text: "39. Refusal to testify or furnish information in Company investigations", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.D], 3: [ACTIONS.D] }, type: "Integrity" },
  { text: "40. Failure of security directives; failure to safeguard sensitive information", actionsByOccurrence: { 1: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 2: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], 3: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D] }, type: "Integrity" }
];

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

const getOccurrenceNumber = (offenceText, qualifyingCasesList, refDateStr) => {
  if (!offenceText) return 1;
  const targetNorm = normalizeOffenceText(offenceText);
  const priorCount = (qualifyingCasesList || []).filter(c =>
    isWithinSixMonths(c, refDateStr) &&
    Array.isArray(c.offences) &&
    c.offences.some(o => normalizeOffenceText(o?.offence) === targetNorm)
  ).length;
  return Math.min(priorCount + 1, 3);
};

const getOccurrenceLabel = (num) => {
  if (num <= 1) return '1st occurrence';
  if (num === 2) return '2nd occurrence';
  return '3rd occurrence';
};

const getActionsForOffenceAndOccurrence = (offenceText, occurrenceNum) => {
  const matchedOffence = OFFENCES_DATA.find(o => o.text === offenceText);
  if (!matchedOffence || !matchedOffence.actionsByOccurrence) return [];
  const tier = Math.min(Math.max(Number(occurrenceNum) || 1, 1), 3);
  return matchedOffence.actionsByOccurrence[tier] || [];
};

function RaiseCaseForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const editId = searchParams ? searchParams.get('editId') : null;

  const [showInfoBox, setShowInfoBox] = useState(true);
  const [showTitleTooltip, setShowTitleTooltip] = useState(false);
  const [employees, setEmployees] = useState([]);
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

  const dropdownRef = useRef(null);

  const isFourthCaseBlocked =
    Boolean(selectedEmployee) &&
    !editId &&
    qualifyingCases.length >= MAX_CASES_PER_EMPLOYEE;

  const recalculateOffencesForCases = (currentOffences, activeQualifyingCases, refDateStr) => {
    return currentOffences.map(off => {
      if (!off.offence) {
        return { ...off, occurrence: '1st occurrence', action: '' };
      }
      const occNum = getOccurrenceNumber(off.offence, activeQualifyingCases, refDateStr);
      const allowedActions = getActionsForOffenceAndOccurrence(off.offence, occNum);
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
          setOffences(data.offences && data.offences.length > 0 ? data.offences : [{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }]);
          setDateRaised(data.dateRaised ? new Date(data.dateRaised).toISOString().split('T')[0] : '2026-06-21');
          setStatement(data.statement || '');
          setIsSerious(data.isSerious || false);
          setExistingFiles(data.attachedFiles || []);
        }
      }).catch(err => console.error("Error fetching draft case for editing", err));
    }
  }, [editId, employees]);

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
          setOffences(prev => recalculateOffencesForCases(prev, withinSixMonths, dateRaised));
        })
        .catch(() => {
          setEmployeeCases({ open: [], closed: [] });
          setQualifyingCases([]);
        });
    } else {
      setEmployeeCases({ open: [], closed: [] });
      setQualifyingCases([]);
    }
  }, [selectedEmployee, dateRaised]);

  const handleAddOffence = () => {
    setOffences([...offences, { id: offences.length + 1, offence: '', action: '', occurrence: '1st occurrence' }]);
  };

  const handleUpdateOffence = (id, field, value) => {
    setOffences(offences.map(off => {
      if (off.id === id || off._id === id) {
        const updatedOff = { ...off, [field]: value };

        if (field === 'offence') {
          if (value) {
            const occNum = getOccurrenceNumber(value, qualifyingCases, dateRaised);
            updatedOff.occurrence = getOccurrenceLabel(occNum);
            const allowedActions = getActionsForOffenceAndOccurrence(value, occNum);
            if (allowedActions.length === 1) {
              updatedOff.action = allowedActions[0];
            } else if (!allowedActions.includes(updatedOff.action)) {
              updatedOff.action = '';
            }
          } else {
            updatedOff.occurrence = '1st occurrence';
            updatedOff.action = '';
          }
        }
        return updatedOff;
      }
      return off;
    }));
  };

  const handleFileUpload = (e) => {
    const uploadedFiles = Array.from(e.target.files);
    setFiles([...files, ...uploadedFiles]);
  };

  const removeExistingFile = (fileName) => {
    setExistingFiles(existingFiles.filter(f => f !== fileName));
  };

  const removeNewFile = (fileObj) => {
    setFiles(files.filter(f => f.name !== fileObj.name));
  };

  const handleSubmit = async (isDraft) => {
    if (!selectedEmployee) {
      alert("Please select an employee first.");
      return;
    }
    if (!isDraft && isFourthCaseBlocked) {
      alert("A 4th disciplinary case cannot be created for this employee within the 6-month window.");
      return;
    }
    if (!statement.trim()) {
      alert("Please provide a statement of facts.");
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

      if (editId) {
        await api.put(`/disciplinary/${editId}`, formData);
        alert(isDraft ? "Draft successfully updated!" : "Case updated and submitted to HR!");
        router.push('/dashboard/manager/disciplinary/team');
      } else {
        await api.post('/disciplinary', formData);
        alert(isDraft ? "Draft successfully saved to Database!" : "Case officially submitted to HR Database!");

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
      alert(error.response?.data?.message || "Failed to save to Database.");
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

  const getEvidenceUrl = (fileName) => {
    if (!fileName) return '#';
    if (fileName.startsWith('http')) return fileName;
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    const cleanBaseUrl = backendUrl.replace(/\/$/, '');
    return `${cleanBaseUrl}/uploads/${fileName}`;
  };

  const ModalSection = ({ number, title, children }) => (
    <div className="border border-[#E2DDD4] rounded-lg overflow-hidden mb-4 shadow-2xs">
      <div className="bg-[#FAF8F4] border-b border-[#E2DDD4] px-4 py-2.5 flex items-center gap-2.5">
        <span className="w-5 h-5 rounded-full bg-[#0D2B55] text-white text-[10px] flex items-center justify-center font-bold">{number}</span>
        <span className="text-[13px] font-bold text-[#0D2B55]">{title}</span>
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
            {isFourthCaseBlocked && (
              <div className="bg-[#FFF5F5] border border-[#FECACA] rounded-lg p-4 text-xs font-bold text-red-800 flex items-center gap-2">
                <AlertTriangle size={15} className="text-red-600 shrink-0" />
                Maximum of {MAX_CASES_PER_EMPLOYEE} cases reached within the last 6 months for this employee — a 4th case cannot be created.
              </div>
            )}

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
              const occNum = off.offence ? getOccurrenceNumber(off.offence, qualifyingCases, dateRaised) : 1;
              const availableActions = off.offence ? getActionsForOffenceAndOccurrence(off.offence, occNum) : [];

              return (
                <div key={off.id || off._id || index} className="border border-[#E2DDD4] rounded-lg p-4 bg-white shadow-2xs">
                  <h3 className="text-xs font-bold text-[#0D2B55] mb-3">Offence {index + 1}</h3>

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
                        onChange={(e) => handleUpdateOffence(off.id || off._id, 'offence', e.target.value)}
                      >
                        <option value="">— Select offence —</option>
                        {OFFENCES_DATA.map((offenceItem, i) => (
                          <option key={i} value={offenceItem.text}>{offenceItem.text}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Recommended action</label>
                      <select
                        className="w-full border border-[#D5CEBF] rounded-md p-2 text-xs focus:ring-[#0D2B55] focus:border-[#0D2B55] bg-white shadow-2xs text-slate-800 disabled:bg-slate-50"
                        value={off.action}
                        onChange={(e) => handleUpdateOffence(off.id || off._id, 'action', e.target.value)}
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
                  {file}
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
            disabled={isSubmitting || isFourthCaseBlocked}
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
                    {OFFENCES_DATA.find(o => o.text === viewingCase.offences?.[0]?.offence)?.type || 'Performance'} &bull; {viewingCase.offences?.[0]?.occurrence || '1st occurrence'} &bull; range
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
              <ModalSection number="6" title="Evidence">
                {viewingCase.attachedFiles && viewingCase.attachedFiles.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {viewingCase.attachedFiles.map((file, idx) => {
                      const fileName = typeof file === 'string' ? file : file.name;
                      return (
                        <a
                          key={idx}
                          href={getEvidenceUrl(fileName)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 bg-[#FAF8F4] text-slate-700 hover:bg-[#F5F2EB] transition-colors px-2.5 py-1.5 rounded-md border border-[#E2DDD4] text-xs font-medium cursor-pointer"
                          title="Click to preview or download"
                        >
                          <Paperclip size={14} className="text-slate-500" />
                          {fileName}
                        </a>
                      )
                    })}
                  </div>
                ) : (
                  <span className="text-slate-500 italic text-xs">No documents or images uploaded.</span>
                )}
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
                  {viewingCase.auditTrail || `${formatDateString(viewingCase.createdAt || viewingCase.dateRaised)} &bull; Line Manager — Raised case`}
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