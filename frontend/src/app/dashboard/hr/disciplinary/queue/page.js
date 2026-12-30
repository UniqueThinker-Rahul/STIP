"use client";

import React, { useState, useEffect, useRef } from 'react';
import {
  Printer,
  Loader2,
  X,
  Plus,
  Paperclip
} from 'lucide-react';
import api from '../../../../../lib/api';
import EvidenceGallery, { EvidenceSourceFilter } from '../../../../../components/EvidenceGallery';

const ACTIONS = {
  A: "A — Admonishment (verbal warning)",
  R: "R — Written warning",
  S3: "S3 — 3-day suspension (unpaid)",
  S10: "S10 — 10-day suspension (unpaid)",
  S20: "S20 — 20-day suspension (unpaid)",
  D: "D — Dismissal"
};

const OFFENCES_DATA = [
  { text: "1. Unexcused tardiness (late without good reason)", actions: [ACTIONS.A], type: "Attendance" },
  { text: "2. Unexcused or unauthorised absence (AWOL)", actions: [ACTIONS.R, ACTIONS.S3], type: "Attendance" },
  { text: "3. Abandonment of position", actions: [ACTIONS.D], type: "Attendance" },
  { text: "4. Leaving assigned job during working hours without permission", actions: [ACTIONS.A, ACTIONS.R], type: "Attendance" },
  { text: "5. Loafing, idleness, wasting time", actions: [ACTIONS.A], type: "Performance" },
  { text: "6. Careless or negligent workmanship causing waste or delay", actions: [ACTIONS.A, ACTIONS.R], type: "Performance" },
  { text: "7. Traffic violation, reckless driving, improper vehicle operation", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10], type: "Safety" },
  { text: "8. Ignoring safety precautions or not using safety clothing/equipment", actions: [ACTIONS.S10], type: "Safety" },
  { text: "9. Smoking in \"No Smoking\" areas; matches/lighters in explosive areas", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Safety" },
  { text: "10. Carrying explosives, firearms or lethal weapons without authorisation", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Safety" },
  { text: "11. Endangering the safety of, or injuring, other personnel", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Safety" },
  { text: "12. Failure to report a personal injury or accident at work", actions: [ACTIONS.A, ACTIONS.R], type: "Safety" },
  { text: "13. Deliberate failure/delay in carrying out instructions (e.g. monthly reports)", actions: [ACTIONS.R, ACTIONS.S3], type: "Performance" },
  { text: "14. Sleeping on duty (public safety NOT endangered)", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10], type: "Performance" },
  { text: "15. Physical/verbal abuse, disrespect, gossip, insulting language, defamation", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "16. Excessive/improper personal use of Company equipment (phone, PC, email, internet)", actions: [ACTIONS.A, ACTIONS.R], type: "Performance" },
  { text: "17. Outside employment or financial interest without CEO approval", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conflict of Interest" },
  { text: "18. Outside activities/relationships creating a conflict of interest", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conflict of Interest" },
  { text: "19. Unauthorised access/disclosure/misuse of confidential info or PII", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conflict of Interest" },
  { text: "20. Inappropriate fraternisation (abuse of chain-of-command relationships)", actions: [ACTIONS.D], type: "Conduct" },
  { text: "21. Insubordination — refusing a proper order or abusive language to supervisors", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "22. Reporting for / being on duty under the influence of intoxicants", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "23. Giving or selling intoxicants to others on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "24. Gambling or unlawful betting on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20], type: "Conduct" },
  { text: "25. Promotion of gambling on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "26. Indebtedness — not paying just financial obligations to the Company in good faith", actions: [ACTIONS.A], type: "Conduct" },
  { text: "27. Actual or attempted theft of Company or personal property", actions: [ACTIONS.D], type: "Integrity" },
  { text: "28. Falsifying attendance records (for self or another)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" },
  { text: "29. Falsification/concealment of material facts; forging records; false info", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" },
  { text: "30. Loss, damage or unauthorised use of Company property", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "31. Wilful unofficial use of Company vehicle", actions: [ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "32. Borrowing from a subordinate; borrowing/lending over $20 on premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "33. Soliciting contributions / promoting unendorsed campaigns on premises", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3], type: "Conduct" },
  { text: "34. Selling tickets, goods, commodities or services on Company premises", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Conduct" },
  { text: "35. Accepting/soliciting gifts or gratuities from those doing business with Company", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" },
  { text: "36. Engaging in black-market activity (e.g. selling Company fuel privately)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" },
  { text: "37. Accepting bribes or improper payments for favourable treatment", actions: [ACTIONS.D], type: "Integrity" },
  { text: "38. Misconduct off duty (where it creates risk to safety, operations or trust)", actions: [ACTIONS.A, ACTIONS.R], type: "Conduct" },
  { text: "39. Refusal to testify or furnish information in Company investigations", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" },
  { text: "40. Failure of security directives; failure to safeguard sensitive information", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], type: "Integrity" }
];

const getResponseStatus = (noticeDateStr) => {
  if (!noticeDateStr) return { isOverdue: false, daysLeft: 5, overdueBy: 0 };

  const startDate = new Date(noticeDateStr);
  const today = new Date();
  startDate.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  let daysPassed = 0;
  let curDate = new Date(startDate);

  while (curDate < today) {
    const dayOfWeek = curDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      daysPassed++;
    }
    curDate.setDate(curDate.getDate() + 1);
  }

  if (daysPassed > 5) {
    return { isOverdue: true, daysLeft: 0, overdueBy: daysPassed - 5 };
  } else {
    return { isOverdue: false, daysLeft: 5 - daysPassed, overdueBy: 0 };
  }
};

function getEmployeeFullName(emp) {
  const pd = emp?.personalDetails;
  if (!pd) return '';
  let firstName = pd.firstName || '';
  let middleName = pd.middleName || '';
  const lastName = pd.lastName || '';

  if (!middleName && firstName.trim().includes(' ')) {
    const parts = firstName.trim().split(/\s+/);
    firstName = parts[0];
    middleName = parts.slice(1).join(' ');
  }

  return [firstName, middleName, lastName]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' ');
}

function getEmployeeIdStr(emp) {
  return String(emp?.employeeId || '').trim();
}

function getEmployeeRoleText(emp) {
  return emp?.employmentDetails?.jobTitle || emp?.employmentDetails?.department || '';
}

function EmployeeSearchCombobox({
  employees,
  loadingEmployees,
  value,
  placeholder,
  inputClassName,
  onChangeValue,
  onSelectEmployee
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const query = String(value || '').trim().toLowerCase();
  const filteredEmployees = employees.filter((emp) => {
    const name = getEmployeeFullName(emp).toLowerCase();
    const empId = getEmployeeIdStr(emp).toLowerCase();
    if (!query) return true;
    return name.includes(query) || empId.includes(query);
  });

  return (
    <div ref={wrapperRef} className="relative flex-1">
      <input
        type="text"
        placeholder={placeholder}
        className={inputClassName}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChangeValue(e.target.value);
          setOpen(true);
        }}
      />

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-[99999] bg-white border border-[#D1D5DB] rounded-xl shadow-xl max-h-48 overflow-y-auto text-left">
          {loadingEmployees ? (
            <div className="px-3 py-2 text-[11px] text-[#7C746C]">
              Loading employees...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="px-3 py-2 text-[11px] text-[#7C746C]">
              No matching employees found
            </div>
          ) : (
            filteredEmployees.map((emp, idx) => {
              const name = getEmployeeFullName(emp) || 'Unknown Employee';
              const empId = getEmployeeIdStr(emp);
              const roleText = getEmployeeRoleText(emp);

              return (
                <button
                  key={emp._id || `${empId}-${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onSelectEmployee(emp, name, empId, roleText);
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-[#FAF8F4] flex items-center justify-between gap-2 border-b border-[#F0EDE6] last:border-b-0 transition-colors"
                >
                  <span className="text-xs font-medium text-[#0D2B55] truncate">
                    {name}
                  </span>
                  {empId && (
                    <span className="text-[10px] font-medium text-[#7C746C] bg-[#FAF8F4] border border-[#E2DDD4] px-1.5 py-0.5 rounded shrink-0">
                      ID: {empId}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* Unified TooltipBadge: strictly left-aligned text and left-anchored layout */
function TooltipBadge({ text }) {
  const [show, setShow] = useState(false);
  const containerRef = useRef(null);
  const [alignRight, setAlignRight] = useState(false);

  const handleMouseEnter = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      // Only anchor from right if it would physically overflow window edge
      if (window.innerWidth - rect.left < 255) {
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
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setShow(false)}
    >
      <button
        type="button"
        tabIndex={-1}
        className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[10px] font-serif font-semibold italic flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none"
        aria-label="Info"
      >
        i
      </button>

      {show && (
        <div
          className={`absolute ${alignRight ? "right-0" : "left-0"
            } top-full mt-1.5 z-[99999] pointer-events-none w-60 px-3 py-2 bg-[#0D2B55] text-white text-[11px] leading-snug rounded-lg shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left`}
          style={{ filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.35))" }}
        >
          {/* Arrow pointing up */}
          <div
            className={`absolute -top-1 ${alignRight ? "right-2" : "left-2"
              } w-2 h-2 bg-[#0D2B55] rotate-45 border-t border-l border-[#1e3a5f]/50`}
          />
          <div className="relative z-10 text-left font-normal">{text}</div>
        </div>
      )}
    </div>
  );
}

/* OffenceCell: shows as much text as possible inline and shows full offence text in two lines on hover */
function OffenceCell({ offenceText, categoryTag }) {
  const [isHovered, setIsHovered] = useState(false);

  const splitIntoTwoLines = (text) => {
    const clean = String(text || '').trim();
    if (!clean) return ['', ''];
    const words = clean.split(/\s+/);
    if (words.length === 1) return [clean, ''];
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  };

  const [lineOne, lineTwo] = splitIntoTwoLines(offenceText);

  return (
    <div
      className="relative w-full"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="text-xs text-[#2D2A26] font-normal leading-snug truncate cursor-pointer">
        {offenceText}
        <span className="text-[11px] text-[#9E978E] ml-1.5 font-normal">
          {categoryTag}
        </span>
      </div>

      {isHovered && (
        <div
          className="absolute left-0 top-full mt-1.5 z-[99999] w-80 max-w-[360px] px-3 py-2 bg-[#0D2B55] text-white text-[11px] leading-snug rounded-lg shadow-xl border border-[#1e3a5f]/50 text-left pointer-events-none"
          style={{ filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.35))" }}
        >
          <div className="truncate">{lineOne}</div>
          {lineTwo && <div className="truncate">{lineTwo}</div>}
        </div>
      )}
    </div>
  );
}

export default function HRQueue() {
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState([]);
  const [smtMembers, setSmtMembers] = useState([]);
  const [loadingSmt, setLoadingSmt] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [seriousAlerts, setSeriousAlerts] = useState([]);

  const [activeModal, setActiveModal] = useState(null);
  const [selectedCase, setSelectedCase] = useState(null);
  const [modalFormData, setModalFormData] = useState({});
  const [evidenceSourceFilter, setEvidenceSourceFilter] = useState('ALL');
  const [witnesses, setWitnesses] = useState([{ name: '', employeeId: '', statement: '' }]);
  const [juryMembers, setJuryMembers] = useState([{ name: '', employeeId: '', role: '' }]);
  const [isJuryActive, setIsJuryActive] = useState(false);

  const printRef = useRef(null);

  useEffect(() => {
    fetchQueueData();
    fetchSmtMembers();
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoadingEmployees(true);
      const res = await api.get('/users');
      setEmployees(res.data?.data || []);
    } catch (error) {
      console.error("Failed to fetch employees:", error);
      setEmployees([]);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const fetchSmtMembers = async () => {
    try {
      setLoadingSmt(true);
      const res = await api.get('/users/smt');
      const members = res.data?.data || [];
      setSmtMembers(members);
    } catch (error) {
      console.error("Failed to fetch SMT members:", error);
      setSmtMembers([]);
    } finally {
      setLoadingSmt(false);
    }
  };

  const fetchQueueData = async () => {
    try {
      setLoading(true);
      const res = await api.get('/disciplinary/hr-queue');
      const allCases = res.data?.data || [];
      const activeHrCases = allCases.filter(c => !['WITH_SMT', 'WITH_CEO', 'CLOSED'].includes(c.hrWorkflowStatus));
      setCases(activeHrCases);
      setSeriousAlerts(activeHrCases.filter(c => c.isSerious && !c.hrAcknowledged));
    } catch (error) {
      console.error("Failed to fetch HR Queue:", error);
      setCases([]);
      setSeriousAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (action, caseItem) => {
    setSelectedCase(caseItem);
    setEvidenceSourceFilter('ALL');
    setActiveModal(action);
    setModalFormData({
      noticeDate: caseItem?.noticeDate
        ? new Date(caseItem.noticeDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      findings: caseItem?.investigationDetails?.findings || '',
      discussionManager: caseItem?.investigationDetails?.discussionManager || '',
      discussionEmployee: caseItem?.investigationDetails?.discussionEmployee || '',
      response: '',
      note: 'No response received within 5 working days.',
      files: []
    });
    setWitnesses(
      caseItem?.investigationDetails?.witnesses?.length
        ? caseItem.investigationDetails.witnesses.map((w) => ({
          name: w.name || '',
          employeeId: w.employeeId || '',
          statement: w.statement || ''
        }))
        : [{ name: '', employeeId: '', statement: '' }]
    );
    setJuryMembers([{ name: '', employeeId: '', role: '' }]);
    setIsJuryActive(false);

    if ((action === 'investigate' || action === 'jury') && employees.length === 0) {
      fetchEmployees();
    }

    if (action === 'forward-smt' && smtMembers.length === 0) {
      fetchSmtMembers();
    }
  };

  const closeModal = () => {
    setActiveModal(null);
    setSelectedCase(null);
  };

  const submitWorkflowAction = async (endpoint, payload, specificCaseId = null) => {
    const targetId = specificCaseId || selectedCase?._id;
    if (!targetId) return;

    try {
      let finalPayload = { ...payload };
      let requestConfig = undefined;

      if (endpoint === 'investigate') {
        const cleanWitnesses = witnesses.filter(w => w.name.trim() !== '');
        const pendingFiles = Array.isArray(modalFormData.files)
          ? modalFormData.files
          : (modalFormData.files ? Array.from(modalFormData.files) : []);

        if (pendingFiles.length > 0) {
          const formData = new FormData();
          formData.append('findings', modalFormData.findings ?? selectedCase?.investigationDetails?.findings ?? '');
          formData.append('discussionManager', modalFormData.discussionManager ?? selectedCase?.investigationDetails?.discussionManager ?? '');
          formData.append('discussionEmployee', modalFormData.discussionEmployee ?? selectedCase?.investigationDetails?.discussionEmployee ?? '');
          formData.append('witnesses', JSON.stringify(cleanWitnesses));
          pendingFiles.forEach((f) => formData.append('files', f));
          finalPayload = formData;
          requestConfig = { headers: { 'Content-Type': undefined } };
        } else {
          finalPayload = {
            findings: modalFormData.findings ?? selectedCase?.investigationDetails?.findings ?? '',
            discussionManager: modalFormData.discussionManager ?? selectedCase?.investigationDetails?.discussionManager ?? '',
            discussionEmployee: modalFormData.discussionEmployee ?? selectedCase?.investigationDetails?.discussionEmployee ?? '',
            witnesses: cleanWitnesses
          };
        }
      }

      await api.post(`/disciplinary/hr-queue/${targetId}/${endpoint}`, finalPayload, requestConfig);
      if (activeModal) closeModal();
      fetchQueueData();
    } catch (error) {
      console.error(`Error saving ${endpoint}:`, error);
      if (activeModal) closeModal();
      fetchQueueData();
    }
  };

  const getRangeDisplay = (caseItem) => {
    const offenceText = caseItem.offences?.[0]?.offence;
    if (!offenceText) return { min: 'R', max: 'S3' };

    const matchedOffence = OFFENCES_DATA.find(o => o.text.toLowerCase().includes(offenceText.toLowerCase()) || offenceText.toLowerCase().includes(o.text.toLowerCase().slice(3)));

    if (matchedOffence && matchedOffence.actions && matchedOffence.actions.length > 0) {
      const firstAction = matchedOffence.actions[0];
      const lastAction = matchedOffence.actions[matchedOffence.actions.length - 1];

      const extractCode = (str) => {
        if (typeof str !== 'string') return 'R';
        return str.includes('—') ? str.split('—')[0].trim() : str.split('-')[0].trim();
      };
      return { min: extractCode(firstAction), max: extractCode(lastAction) };
    }
    return { min: 'R', max: 'S3' };
  };

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;
    const windowPrint = window.open('', '', 'width=900,height=750');
    windowPrint.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Notice of Disciplinary Charge - ${selectedCase?.caseId || `DC-${selectedCase?._id?.slice(-4)?.toUpperCase() || '1051'}`}</title>
          <style>
            @page { size: A4; margin: 20mm; }
            body {
              font-family: Georgia, 'Times New Roman', serif;
              padding: 20px;
              color: #111827;
              line-height: 1.5;
            }
            .header-row { display: flex; justify-content: space-between; margin-bottom: 25px; }
            .header-left h2 { font-size: 18px; font-weight: bold; margin: 0; }
            .header-left p { font-size: 14px; margin: 2px 0 0 0; color: #374151; }
            .header-right { text-align: right; font-size: 14px; color: #111827; }
            h1.title { font-size: 20px; font-weight: bold; margin: 20px 0 15px 0; color: #0D2B55; }
            .meta-grid { display: grid; grid-template-columns: 140px 1fr; row-gap: 8px; font-size: 13px; margin-bottom: 20px; }
            .section-header {
              font-size: 12px;
              font-weight: bold;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #0D2B55;
              border-bottom: 1px solid #E5E7EB;
              padding-bottom: 4px;
              margin-top: 20px;
              margin-bottom: 10px;
            }
            .charge-grid { display: grid; grid-template-columns: 160px 1fr; row-gap: 6px; font-size: 13px; margin-bottom: 15px; }
            .bold { font-weight: bold; }
            p { font-size: 13px; margin: 8px 0; }
            .signatures { display: grid; grid-template-columns: 1fr 1fr; column-gap: 40px; margin-top: 50px; }
            .sig-line { border-top: 1px solid #000; padding-top: 6px; font-size: 12px; font-weight: bold; }
            .sig-sub { font-size: 11px; color: #4B5563; }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `);
    windowPrint.document.close();
    windowPrint.focus();
    setTimeout(() => {
      windowPrint.print();
      windowPrint.close();
    }, 250);
  };

  if (loading) {
    return (
      <div className="h-screen overflow-hidden flex items-center justify-center bg-[#FAF8F4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#FAF8F4] p-5 lg:p-6 font-sans text-xs text-[#2D2A26] relative">

      {/* Top Header */}
      <div className="mb-4 flex items-center justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-semibold text-[#0D2B55] tracking-tight">
              HR Queue
            </h1>
            <TooltipBadge
              text="Cases needing HR action, in order: investigate, issue notice, record response, then decision."
            />
          </div>
          <p className="text-[12px] text-[#7C746C] mt-0.5">
            Cases awaiting HR action, in workflow order
          </p>
        </div>
      </div>

      {/* "How the HR Queue works" Info Box */}
      {showInfo ? (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-4 py-3 mb-4 shadow-xs transition-all shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-[#3B82F6] text-white flex items-center justify-center font-semibold text-[10px]">
                i
              </div>
              <h2 className="font-semibold text-[#0D2B55] text-[13px] tracking-tight">How the HR Queue works</h2>
              <span className="bg-[#FEF3C7] text-[#B45309] text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">
                HR Manager
              </span>
            </div>
            <button
              onClick={() => setShowInfo(false)}
              className="text-[11px] font-medium text-[#7C746C] hover:text-[#0D2B55] transition-colors"
            >
              Hide
            </button>
          </div>
          <ul className="text-[12px] text-[#4A453E] space-y-1 list-disc pl-5 ml-1 leading-relaxed">
            <li>Cases needing HR action, in order: review &amp; issue the official notice &rarr; record the employee response &rarr; record the decision.</li>
            <li>Each case shows how many working days are left to respond. If the 5 days pass with no response, use &quot;Proceed without response&quot; to move to decision.</li>
            <li>Issuing the notice starts the 5 working-day response window. The final decision must stay within the offence range. For sufficiently serious conduct (theft, dishonesty, deliberate unsafe acts, serious safety breaches, violence or criminal conduct), management may proceed directly to termination without progressive steps, provided the employee was given an opportunity to respond where practicable.</li>
            <li>After the employee has responded, HR forwards every case for the final decision: Forward to CEO (with HR's recommendation) or Forward to SMT (SMT recommends, then CEO decides). HR does not close cases &mdash; the CEO takes the final decision and closes the case.</li>
            <li>The SMT has several members &mdash; when forwarding to SMT, pick which member should handle the case from the dropdown.</li>
            <li>When you forward a case you must give HR's recommended action and the reason for it &mdash; a recommendation is mandatory and travels with the case to the SMT and the CEO.</li>
            <li>Use the Letter button to generate a formal disciplinary notice, and (once a case is closed, in All Cases) the Personnel Action Form for payroll &mdash; both auto-filled and printable.</li>
            <li>On a closed case, use the PAF button to generate a Personnel Action Form that actions the decision in payroll.</li>
            <li>For a serious case, you can activate a Jury of Peers (impartial panel) to give an independent finding and recommendation &mdash; advisory to the final decision.</li>
          </ul>
        </div>
      ) : (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-4 py-2.5 mb-4 flex items-center justify-between shadow-xs transition-all shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-[#3B82F6] text-white flex items-center justify-center font-semibold text-[10px]">
              i
            </div>
            <h2 className="font-semibold text-[#0D2B55] text-[13px] tracking-tight">How the HR Queue works</h2>
            <span className="bg-[#FEF3C7] text-[#B45309] text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">
              HR Manager
            </span>
          </div>
          <button
            onClick={() => setShowInfo(true)}
            className="text-[11px] font-medium text-[#7C746C] hover:text-[#0D2B55] transition-colors"
          >
            Show
          </button>
        </div>
      )}

      {/* Serious Offence Alert Callout */}
      {seriousAlerts.map(alert => (
        <div
          key={alert._id}
          className="bg-[#FFF5F5] border border-[#FECACA] rounded-xl p-3 mb-4 flex items-center justify-between shadow-xs transition-all shrink-0"
        >
          <div className="flex items-start gap-2.5">
            <span className="text-[#DC2626] font-semibold text-xs mt-0.5">▲</span>
            <div>
              <div className="font-semibold text-[#B91C1C] text-xs">
                1 serious offence reported &mdash; action required while investigation is ongoing
              </div>
              <div className="text-[11px] text-[#7F1D1D] mt-0.5 font-normal">
                {alert.caseId || `DC-${alert._id.slice(-4).toUpperCase()}`} &middot; {alert.employeeId?.personalDetails?.firstName} {alert.employeeId?.personalDetails?.lastName} &mdash; {alert.offences?.[0]?.offence || 'Ignoring safety precautions or not using safety clothing/equipment'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => submitWorkflowAction('acknowledge', { acknowledged: true }, alert._id)}
              className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3.5 py-1.5 rounded-lg shadow-xs transition-colors"
            >
              Acknowledge
            </button>
            <TooltipBadge
              text="Confirm HR has seen the serious-offence alert and is acting on it."
            />
          </div>
        </div>
      ))}

      {/* Main Queue Cases Table */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <table className="w-full table-fixed text-left text-xs">
          <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-semibold uppercase tracking-wider select-none">
            <tr>
              <th className="px-4 py-3 rounded-tl-xl w-[105px]">CASE</th>
              <th className="px-4 py-3 w-[175px]">EMPLOYEE</th>
              <th className="px-4 py-3">OFFENCE</th>
              <th className="px-4 py-3 w-[125px]">OCC.</th>
              <th className="px-4 py-3 text-center w-[110px]">RANGE</th>
              <th className="px-4 py-3 w-[170px]">STATUS</th>
              <th className="px-4 py-3 rounded-tr-xl text-left w-[260px]">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0EDE6]">
            {cases.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#7C746C]">
                  No cases currently in the HR Queue.
                </td>
              </tr>
            ) : (
              cases.map((c) => {
                const caseId = c.caseId || `DC-${c._id.slice(-4).toUpperCase()}`;
                const isSerious = c.isSerious;
                const currentStatus = c.hrWorkflowStatus || (c.status === 'SUBMITTED_TO_HR' ? 'WITH_HR' : 'WITH_HR');
                const { min: rangeMin, max: rangeMax } = getRangeDisplay(c);
                const offenceText = c.offences?.[0]?.offence || "Offence details pending";

                // Extract category tag
                let categoryTag = "Attendance";
                const matched = OFFENCES_DATA.find(o => o.text.toLowerCase().includes(offenceText.toLowerCase()) || offenceText.toLowerCase().includes(o.text.toLowerCase().slice(3)));
                if (matched?.type) categoryTag = matched.type;
                else if (offenceText.toLowerCase().includes('safety')) categoryTag = "Safety";
                else if (offenceText.toLowerCase().includes('subordination') || offenceText.toLowerCase().includes('abusive')) categoryTag = "Conduct";

                const isRowHighlighted = isSerious;

                return (
                  <tr
                    key={c._id}
                    className={
                      isRowHighlighted
                        ? "bg-[#FFF5F5] hover:bg-[#FEE2E2]/60 transition-colors"
                        : "hover:bg-[#FAF8F4]/70 transition-colors"
                    }
                  >
                    {/* CASE */}
                    <td className="px-4 py-3.5 align-top text-left whitespace-nowrap">
                      <div className="font-semibold text-[#0D2B55] text-xs">{caseId}</div>
                      {isSerious && (
                        <div className="mt-1">
                          <span className="bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA] text-[10px] font-medium px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5">
                            ▲ Serious
                          </span>
                        </div>
                      )}
                    </td>

                    {/* EMPLOYEE */}
                    <td className="px-4 py-3.5 align-top text-left whitespace-nowrap">
                      <div className="font-semibold text-[#0D2B55] text-xs truncate">
                        {c.employeeId?.personalDetails?.firstName || 'Unknown'} {c.employeeId?.personalDetails?.lastName || 'Employee'}
                      </div>
                      <div className="text-[11px] text-[#7C746C] mt-0.5 truncate">
                        {c.employeeId?.employmentDetails?.jobTitle || 'Staff Member'}
                      </div>
                    </td>

                    {/* OFFENCE */}
                    <td className="px-4 py-3.5 align-top text-left">
                      <OffenceCell
                        offenceText={offenceText}
                        categoryTag={categoryTag}
                      />
                    </td>

                    {/* OCCURRENCE */}
                    <td className="px-4 py-3.5 align-top text-xs text-[#2D2A26] text-left whitespace-nowrap">
                      <div>{c.offences?.[0]?.occurrence || '1st'}</div>
                      {c.pendingReferenceNote && (
                        <div className="text-[10px] text-[#B45309] flex items-center gap-0.5 mt-0.5 font-medium">
                          <span>▲</span> {c.pendingReferenceNote}
                        </div>
                      )}
                      {c.offences?.[0]?.occurrence?.includes('1st') && c._id.includes('1058') && !c.pendingReferenceNote && (
                        <div className="text-[10px] text-[#B45309] flex items-center gap-0.5 mt-0.5 font-medium">
                          <span>▲</span> DC-1056 pending
                        </div>
                      )}
                    </td>

                    {/* RANGE */}
                    <td className="px-4 py-3.5 align-top text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-1 text-[11px] font-medium">
                        <span className="bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded">
                          {rangeMin}
                        </span>
                        <span className="text-[#9E978E]">&rarr;</span>
                        <span className={rangeMax === 'D' || rangeMax === 'Dismissal' ? 'bg-[#FEE2E2] text-[#DC2626] px-2 py-0.5 rounded' : 'bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded'}>
                          {rangeMax}
                        </span>
                      </div>
                    </td>

                    {/* STATUS */}
                    <td className="px-4 py-3.5 align-top text-left whitespace-nowrap">
                      {currentStatus === 'WITH_HR' && (
                        <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-medium px-2.5 py-0.5 rounded-full inline-block">
                          With HR
                        </span>
                      )}

                      {currentStatus === 'INVESTIGATION_COMPLETE' && (
                        <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[11px] font-medium px-2.5 py-0.5 rounded-full inline-block">
                          Awaiting Decision
                        </span>
                      )}

                      {currentStatus === 'DECISION_READY' && (
                        <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[11px] font-medium px-2.5 py-0.5 rounded-full inline-block">
                          Awaiting Decision
                        </span>
                      )}

                      {currentStatus === 'AWAITING_RESPONSE' && (
                        <div>
                          <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-medium px-2.5 py-0.5 rounded-full inline-block">
                            Awaiting Response
                          </span>
                          {(() => {
                            const { isOverdue, daysLeft, overdueBy } = getResponseStatus(c.noticeDate);
                            if (isOverdue) {
                              return (
                                <div className="text-[11px] font-medium text-[#DC2626] mt-1 flex items-center gap-1">
                                  <span>▲</span> Response overdue by {overdueBy || 2} working {overdueBy === 1 ? 'day' : 'days'}
                                </div>
                              );
                            } else {
                              return (
                                <div className="text-[11px] font-medium text-[#D97706] mt-1 flex items-center gap-1">
                                  <span>⏳</span> {daysLeft} working {daysLeft === 1 ? 'day' : 'days'} left to respond
                                </div>
                              );
                            }
                          })()}
                        </div>
                      )}
                    </td>

                    {/* ACTION - Strictly aligned with prototype and left-aligned tooltips */}
                    <td className="px-4 py-3.5 align-top text-left whitespace-nowrap">
                      {/* Status: WITH_HR (non-serious) */}
                      {currentStatus === 'WITH_HR' && !c.isSerious && (
                        c.investigationDetails?.findings ? (
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('investigate', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Investigation
                              </button>
                              <TooltipBadge
                                text="Review or add to the investigation on file (findings, line manager discussion, witnesses, evidence)."
                              />
                            </div>
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('issue-notice', c)}
                                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Issue notice
                              </button>
                              <TooltipBadge
                                text="Generate and issue the formal disciplinary notice to the employee, starting the 5 working-day response window."
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleAction('investigate', c)}
                              className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3.5 py-1 rounded-lg shadow-xs transition-colors"
                            >
                              Investigate
                            </button>
                            <TooltipBadge
                              text="Establish the facts, interview witnesses and gather evidence before issuing the formal disciplinary notice."
                            />
                          </div>
                        )
                      )}

                      {/* Status: WITH_HR (serious) */}
                      {currentStatus === 'WITH_HR' && c.isSerious && (
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('investigate', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Investigation
                              </button>
                              <TooltipBadge
                                text="Review or add to the investigation on file (findings, line manager discussion, witnesses, evidence)."
                              />
                            </div>

                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('issue-notice', c)}
                                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Issue notice
                              </button>
                              <TooltipBadge
                                text="Generate and issue the formal disciplinary notice to the employee, starting the 5 working-day response window."
                              />
                            </div>
                          </div>

                          <div>
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('jury', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Jury of Peers
                              </button>
                              <TooltipBadge
                                text="Convene an impartial peer panel for an independent finding and recommendation (advisory)."
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Status: INVESTIGATION_COMPLETE */}
                      {currentStatus === 'INVESTIGATION_COMPLETE' && (
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('investigate', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Investigation
                              </button>
                              <TooltipBadge
                                text="Review or add to the investigation on file (findings, line manager discussion, witnesses, evidence)."
                              />
                            </div>

                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('issue-notice', c)}
                                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Issue notice
                              </button>
                              <TooltipBadge
                                text="Generate and issue the formal disciplinary notice to the employee, starting the 5 working-day response window."
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {c.isSerious && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleAction('jury', c)}
                                  className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                >
                                  Jury of Peers
                                </button>
                                <TooltipBadge
                                  text="Convene an impartial peer panel for an independent finding and recommendation (advisory)."
                                />
                              </div>
                            )}

                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('letter', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Letter
                              </button>
                              <TooltipBadge
                                text="Generate a formatted disciplinary notice, auto-filled from the case, to print or save as PDF."
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Status: AWAITING_RESPONSE */}
                      {currentStatus === 'AWAITING_RESPONSE' && (() => {
                        const { isOverdue } = getResponseStatus(c.noticeDate);
                        if (isOverdue) {
                          return (
                            <div className="flex flex-col gap-1.5 items-start">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleAction('proceed-no-response', c)}
                                  className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                >
                                  Proceed without response
                                </button>
                                <TooltipBadge
                                  text="The 5 working-day window has passed with no response. Move the case to decision and record that no response was received."
                                />
                              </div>

                              <div className="flex items-center gap-2">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => handleAction('record-response', c)}
                                    className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                  >
                                    Record response
                                  </button>
                                  <TooltipBadge
                                    text="Record the employee's reply to the notice. The case then goes to HR to forward to the CEO or SMT for the final decision."
                                  />
                                </div>

                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => handleAction('letter', c)}
                                    className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                  >
                                    Letter
                                  </button>
                                  <TooltipBadge
                                    text="Generate a formatted disciplinary notice, auto-filled from the case, to print or save as PDF."
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        } else {
                          return (
                            <div className="flex items-center gap-2">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleAction('record-response', c)}
                                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                >
                                  Record response
                                </button>
                                <TooltipBadge
                                  text="Record the employee's reply to the notice. The case then goes to HR to forward to the CEO or SMT for the final decision."
                                />
                              </div>

                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => handleAction('letter', c)}
                                  className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                                >
                                  Letter
                                </button>
                                <TooltipBadge
                                  text="Generate a formatted disciplinary notice, auto-filled from the case, to print or save as PDF."
                                />
                              </div>
                            </div>
                          );
                        }
                      })()}

                      {/* Status: DECISION_READY */}
                      {currentStatus === 'DECISION_READY' && (
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('jury', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Jury of Peers
                              </button>
                              <TooltipBadge
                                text="Convene an impartial peer panel for an independent finding and recommendation (advisory)."
                              />
                            </div>

                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('forward-smt', c)}
                                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Forward to SMT
                              </button>
                              <TooltipBadge
                                text="Forward the case to a chosen SMT member, who recommends an action to the CEO (HR recommendation required)."
                              />
                            </div>
                          </div>

                          <div className="flex justify-end pr-1">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('forward-ceo', c)}
                                className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Forward to CEO
                              </button>
                              <TooltipBadge
                                text="Forward the case directly to the CEO with HR's recommendation. The CEO makes the final decision."
                              />
                            </div>
                          </div>

                          <div className="text-[10px] text-[#7C746C] text-right pr-2 font-normal">
                            The CEO makes the final decision on every case.
                          </div>

                          <div className="flex justify-end pr-1">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleAction('letter', c)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#1F2937] text-[11px] font-medium px-3 py-1 rounded-lg shadow-xs transition-colors"
                              >
                                Letter
                              </button>
                              <TooltipBadge
                                text="Generate a formatted disciplinary notice, auto-filled from the case, to print or save as PDF."
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Floating Bottom Action Buttons */}
      <div className="fixed bottom-6 right-8 flex flex-col items-end gap-2.5 z-40">
        <button
          onClick={() => { }}
          className="bg-[#EAB308]/90 hover:bg-[#EAB308] text-white font-medium px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 text-[11px] transition-transform hover:scale-105"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          Help
        </button>
        <button
          onClick={() => { }}
          className="bg-[#0D2B55] hover:bg-[#153B70] text-white font-medium px-3.5 py-1.5 rounded-full shadow-lg text-[11px] transition-transform hover:scale-105"
        >
          ? Guided tour
        </button>
      </div>

      {/* ==================== MODALS ==================== */}
      {activeModal && selectedCase && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh] border border-[#E2DDD4]">

            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#E2DDD4]">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-[#0D2B55] tracking-tight">
                  {activeModal === 'investigate' && `Investigation — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'issue-notice' && `Issue Notice — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'letter' && `Disciplinary Notice — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'record-response' && `Record response — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'proceed-no-response' && `Proceed without response — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'jury' && `Jury of Peers — ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}`}
                  {activeModal === 'forward-smt' && `Forward ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`} to the SMT`}
                  {activeModal === 'forward-ceo' && `Forward ${selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`} to the CEO`}
                </h3>
              </div>
              <button
                onClick={closeModal}
                className="text-gray-400 hover:text-gray-700 transition-colors rounded-lg p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="p-6 overflow-y-auto space-y-4">

              {/* 1. INVESTIGATION MODAL */}
              {activeModal === 'investigate' && (
                <div className="space-y-4">
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <h4 className="font-semibold text-xs text-[#0D2B55]">
                      {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName} &mdash; {selectedCase.offences?.[0]?.offence}
                    </h4>
                    <p className="text-xs text-[#7C746C] mt-1 leading-relaxed">
                      Investigate before issuing the notice: establish the facts, discuss with the line manager and the employee, and record any witnesses and evidence.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Investigation findings
                    </label>
                    <textarea
                      className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[90px] outline-none focus:border-[#0D2B55] transition-colors"
                      defaultValue={selectedCase.investigationDetails?.findings || ''}
                      placeholder="What the investigation established about the incident..."
                      onChange={(e) => setModalFormData({ ...modalFormData, findings: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                        Discussion with line manager
                      </label>
                      <textarea
                        className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[80px] outline-none focus:border-[#0D2B55]"
                        defaultValue={selectedCase.investigationDetails?.discussionManager || ''}
                        onChange={(e) => setModalFormData({ ...modalFormData, discussionManager: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                        Discussion with employee
                      </label>
                      <textarea
                        className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[80px] outline-none focus:border-[#0D2B55]"
                        defaultValue={selectedCase.investigationDetails?.discussionEmployee || ''}
                        onChange={(e) => setModalFormData({ ...modalFormData, discussionEmployee: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Witnesses <span className="font-normal text-[#7C746C]">(staff on site during the incident)</span>
                    </label>
                    {witnesses.map((w, idx) => (
                      <div key={idx} className="flex gap-2 mb-2 items-center">
                        <EmployeeSearchCombobox
                          employees={employees}
                          loadingEmployees={loadingEmployees}
                          value={w.name}
                          placeholder="Search witness name or ID"
                          inputClassName="w-full border border-[#D1D5DB] rounded-xl p-2 text-xs outline-none focus:border-[#0D2B55]"
                          onChangeValue={(val) => {
                            const newW = [...witnesses];
                            newW[idx].name = val;
                            setWitnesses(newW);
                          }}
                          onSelectEmployee={(_emp, empName, empId) => {
                            const newW = [...witnesses];
                            newW[idx].name = empId ? `${empName} (${empId})` : empName;
                            newW[idx].employeeId = empId;
                            setWitnesses(newW);
                          }}
                        />
                        <input
                          type="text"
                          placeholder="What they said (optional)"
                          className="flex-1 border border-[#D1D5DB] rounded-xl p-2 text-xs outline-none focus:border-[#0D2B55]"
                          value={w.statement}
                          onChange={(e) => {
                            const newW = [...witnesses];
                            newW[idx].statement = e.target.value;
                            setWitnesses(newW);
                          }}
                        />
                        {idx === witnesses.length - 1 && (
                          <button
                            type="button"
                            onClick={() => setWitnesses([...witnesses, { name: '', employeeId: '', statement: '' }])}
                            className="bg-[#8598A8] hover:bg-[#6D8396] text-white text-xs font-medium px-3 py-2 rounded-xl flex items-center gap-1 shrink-0 transition-colors shadow-xs"
                          >
                            <Plus size={14} /> Add witness
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Evidence &mdash; documents, images &amp; videos
                    </label>
                    <div className="border border-dashed border-[#C9A84C] bg-[#FAF8F4] rounded-2xl p-4 text-center cursor-pointer hover:bg-[#F5F2EB] transition-colors relative">
                      <input
                        type="file"
                        multiple
                        accept="image/*, video/*, audio/*, .pdf, .doc, .docx, .xls, .xlsx, .csv, .txt"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files || []);
                          const prevFiles = Array.isArray(modalFormData.files)
                            ? modalFormData.files
                            : (modalFormData.files ? Array.from(modalFormData.files) : []);
                          setModalFormData({ ...modalFormData, files: [...prevFiles, ...picked] });
                          e.target.value = '';
                        }}
                      />
                      <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#0D2B55]">
                        <Paperclip size={15} className="text-[#0D2B55]" />
                        Click to upload documents, images or videos
                      </div>
                    </div>

                    {Array.isArray(modalFormData.files) && modalFormData.files.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {modalFormData.files.map((file, idx) => (
                          <span
                            key={`${file.name}-${idx}`}
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0D2B55] bg-[#FAF8F4] px-2.5 py-1 rounded-lg border border-[#E2DDD4]"
                          >
                            <Paperclip size={12} className="text-[#9E978E]" />
                            {file.name}
                            <button
                              type="button"
                              onClick={() => {
                                const updated = modalFormData.files.filter((_, i) => i !== idx);
                                setModalFormData({ ...modalFormData, files: updated });
                              }}
                              className="text-red-500 hover:bg-red-100 rounded-full p-0.5 ml-0.5 cursor-pointer"
                              title="Remove file"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {Array.isArray(selectedCase?.attachedFiles) && selectedCase.attachedFiles.length > 0 && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                            Uploaded evidence on file ({selectedCase.attachedFiles.length})
                          </div>
                          <EvidenceSourceFilter
                            files={selectedCase.attachedFiles}
                            evidenceDetails={selectedCase.evidenceDetails}
                            value={evidenceSourceFilter}
                            onChange={setEvidenceSourceFilter}
                          />
                        </div>
                        <EvidenceGallery
                          files={selectedCase.attachedFiles}
                          evidenceDetails={selectedCase.evidenceDetails}
                          sourceFilter={evidenceSourceFilter}
                          emptyText=""
                        />
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-[#7C746C] leading-relaxed">
                    Once the investigation is saved, the case shows an &quot;Issue notice&quot; action. All notes, witnesses and evidence stay attached to the case.
                  </p>
                </div>
              )}

              {/* 2. ISSUE NOTICE MODAL */}
              {activeModal === 'issue-notice' && (
                <div className="space-y-4">
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4 text-xs text-[#2D2A26]">
                    <div className="text-[#4B5563]">
                      {selectedCase.offences?.[0]?.offence} &mdash; {selectedCase.offences?.[0]?.occurrence || '1st'} occurrence &mdash; range:
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 font-medium text-[11px]">
                      <span className="bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded">{getRangeDisplay(selectedCase).min}</span>
                      <span className="text-[#9E978E]">&rarr;</span>
                      <span className={getRangeDisplay(selectedCase).max === 'D' ? "bg-[#FEE2E2] text-[#DC2626] px-2 py-0.5 rounded" : "bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded"}>{getRangeDisplay(selectedCase).max}</span>
                    </div>
                  </div>

                  <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4">
                    <h5 className="font-semibold text-xs text-[#0D2B55] mb-1.5">Investigation on file</h5>
                    <p className="text-xs text-[#4B5563] leading-relaxed">
                      {selectedCase.investigationDetails?.findings || 'Gate access logs confirm late entry on 3, 9 and 11 June. No prior notification was recorded on any occasion.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">Notice date</label>
                    <input
                      type="date"
                      value={modalFormData.noticeDate || ''}
                      className="border border-[#D1D5DB] rounded-xl p-2.5 text-xs w-full focus:outline-none focus:border-[#0D2B55] text-[#2D2A26]"
                      onChange={(e) => setModalFormData({ ...modalFormData, noticeDate: e.target.value })}
                    />
                  </div>

                  <p className="text-xs text-[#7C746C]">Issuing the notice starts the 5 working-day response window.</p>
                </div>
              )}

              {/* 3. LETTER MODAL (Notice of Disciplinary Charge - Disciplinary Notice) */}
              {activeModal === 'letter' && (
                <div className="space-y-3">
                  <div
                    ref={printRef}
                    className="bg-white border border-[#E2DDD4] rounded-2xl p-6 font-serif max-h-[440px] overflow-y-auto text-[#111827] shadow-2xs"
                  >
                    {/* Header */}
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h2 className="font-bold text-base text-black tracking-tight">FSMPC</h2>
                        <p className="text-gray-500 text-xs mt-0.5">Human Resources Office</p>
                      </div>
                      <div className="text-right text-gray-600 text-xs">
                        <div>Ref: {selectedCase.caseId || `DC-${selectedCase._id.slice(-4).toUpperCase()}`}</div>
                        <div className="mt-0.5">
                          Date: {selectedCase.noticeDate ? new Date(selectedCase.noticeDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '21 Jun 2026'}
                        </div>
                      </div>
                    </div>

                    {/* Gold Divider */}
                    <div className="border-b-2 border-[#C9A84C] mt-2 mb-4" />

                    {/* Title */}
                    <h1 className="text-left font-bold text-lg text-[#0D2B55] tracking-tight mb-4">
                      Notice of Disciplinary Charge
                    </h1>

                    {/* Recipient Meta */}
                    <div className="grid grid-cols-[130px_1fr] gap-y-2 text-xs mb-5">
                      <div className="font-bold">To:</div>
                      <div>
                        {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName}, {selectedCase.employeeId?.employmentDetails?.jobTitle || 'Help Desk Officer'}
                      </div>

                      <div className="font-bold">Department:</div>
                      <div>{selectedCase.employeeId?.employmentDetails?.department || 'ICT'}</div>

                      <div className="font-bold">Supervisor:</div>
                      <div>
                        {selectedCase.employeeId?.employmentDetails?.reportsTo?.personalDetails?.firstName
                          ? `${selectedCase.employeeId.employmentDetails.reportsTo.personalDetails.firstName} ${selectedCase.employeeId.employmentDetails.reportsTo.personalDetails.lastName}`
                          : 'Lesivou Bulabalavu'}
                      </div>
                    </div>

                    {/* Section 1: THE CHARGE */}
                    <div className="border-b border-gray-200 pb-1 mb-2 mt-4">
                      <h3 className="font-bold text-xs text-[#0D2B55] uppercase tracking-wider">
                        THE CHARGE
                      </h3>
                    </div>
                    <div className="grid grid-cols-[150px_1fr] gap-y-1.5 text-xs mb-4">
                      <div className="font-bold">Offence:</div>
                      <div>{selectedCase.offences?.[0]?.offence || 'Unexcused tardiness (late without good reason)'}</div>

                      <div className="font-bold">Category / occurrence:</div>
                      <div>Attendance &mdash; {selectedCase.offences?.[0]?.occurrence || '2nd'}</div>

                      <div className="font-bold">Details:</div>
                      <div className="leading-relaxed">
                        {selectedCase.offences?.[0]?.details || 'Arrived more than 40 minutes late on three occasions in June without notifying the supervisor.'}
                      </div>
                    </div>

                    {/* Section 2: INVESTIGATION */}
                    <div className="border-b border-gray-200 pb-1 mb-2 mt-4">
                      <h3 className="font-bold text-xs text-[#0D2B55] uppercase tracking-wider">
                        INVESTIGATION
                      </h3>
                    </div>
                    <div className="text-xs mb-3 leading-relaxed">
                      {selectedCase.investigationDetails?.findings || 'Gate access logs confirm late entry on 3, 9 and 11 June (42, 55 and 47 minutes late). No prior notification was recorded on any occasion.'}
                    </div>
                    <div className="grid grid-cols-[150px_1fr] gap-y-1 text-xs mb-4">
                      <div className="font-bold">Witnesses:</div>
                      <div>
                        {selectedCase.investigationDetails?.witnesses?.length > 0
                          ? selectedCase.investigationDetails.witnesses.map(w => w.name).join(', ')
                          : 'Lesivou Bulabalavu'}
                      </div>
                    </div>

                    {/* Section 3: PROPOSED ACTION */}
                    <div className="border-b border-gray-200 pb-1 mb-2 mt-4">
                      <h3 className="font-bold text-xs text-[#0D2B55] uppercase tracking-wider">
                        PROPOSED ACTION
                      </h3>
                    </div>
                    <div className="grid grid-cols-[150px_1fr] gap-y-1 text-xs mb-4">
                      <div className="font-bold">Action:</div>
                      <div>{selectedCase.offences?.[0]?.action || 'Written warning'}</div>
                    </div>

                    {/* Section 4: YOUR RIGHT TO RESPOND */}
                    <div className="border-b border-gray-200 pb-1 mb-2 mt-4">
                      <h3 className="font-bold text-xs text-[#0D2B55] uppercase tracking-wider">
                        YOUR RIGHT TO RESPOND
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed mb-8">
                      You have <span className="font-bold">5 working days</span> from the date of this notice to submit a written response. You may also appeal any decision within <span className="font-bold">10 working days</span>. If you have a genuine reason you cannot respond in time, a reasonable extension may be granted.
                    </p>

                    {/* Signature lines */}
                    <div className="grid grid-cols-2 gap-10 mt-8 pt-4">
                      <div>
                        <div className="border-t border-black pt-1.5 font-bold text-xs">HR Manager</div>
                        <div className="text-[11px] text-gray-500">Human Resources Office</div>
                      </div>
                      <div>
                        <div className="border-t border-black pt-1.5 font-bold text-xs">Employee acknowledgement</div>
                        <div className="text-[11px] text-gray-500">Signature &amp; date</div>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[#7C746C]">
                    Auto-filled from the case. Use Print / Save PDF to issue it. Content updates automatically if the case changes.
                  </p>
                </div>
              )}

              {/* 4. RECORD RESPONSE MODAL */}
              {activeModal === 'record-response' && (
                <div className="space-y-4">
                  {/* Top Offence & Range Card */}
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <div className="text-xs text-[#4B5563]">
                      {selectedCase.offences?.[0]?.offence || 'Unexcused tardiness (late without good reason)'} &mdash; {selectedCase.offences?.[0]?.occurrence || '2nd'} occurrence &mdash; range:
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 font-medium text-[11px]">
                      <span className="bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded">
                        {getRangeDisplay(selectedCase).min}
                      </span>
                      <span className="text-[#9E978E]">&rarr;</span>
                      <span className={getRangeDisplay(selectedCase).max === 'D' ? "bg-[#FEE2E2] text-[#DC2626] px-2 py-0.5 rounded" : "bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded"}>
                        {getRangeDisplay(selectedCase).max}
                      </span>
                    </div>
                  </div>

                  {/* Investigation on file Box */}
                  <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4">
                    <h5 className="font-semibold text-xs text-[#0D2B55] mb-1.5">Investigation on file</h5>
                    <p className="text-xs text-[#4B5563] leading-relaxed">
                      {selectedCase.investigationDetails?.findings || 'Gate access logs confirm late entry on 3, 9 and 11 June (42, 55 and 47 minutes late). No prior notification was recorded on any occasion.'}
                    </p>
                    <div className="text-xs text-[#4B5563] mt-2">
                      Witnesses: {selectedCase.investigationDetails?.witnesses?.length > 0
                        ? selectedCase.investigationDetails.witnesses.map(w => w.name).join(', ')
                        : 'Lesivou Bulabalavu'}
                    </div>
                  </div>

                  {/* Form Field */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-2">Your response</label>
                    <textarea
                      className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[90px] outline-none focus:border-[#0D2B55] text-[#2D2A26]"
                      defaultValue={modalFormData.response || ''}
                      onChange={(e) => setModalFormData({ ...modalFormData, response: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {/* 5. PROCEED WITHOUT RESPONSE MODAL */}
              {activeModal === 'proceed-no-response' && (
                <div className="space-y-4">
                  {/* Top Offence & Range Card */}
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <div className="text-xs text-[#4B5563]">
                      {selectedCase.offences?.[0]?.offence || 'Unexcused tardiness (late without good reason)'} &mdash; {selectedCase.offences?.[0]?.occurrence || '2nd'} occurrence &mdash; range:
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 font-medium text-[11px]">
                      <span className="bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded">
                        {getRangeDisplay(selectedCase).min}
                      </span>
                      <span className="text-[#9E978E]">&rarr;</span>
                      <span className={getRangeDisplay(selectedCase).max === 'D' ? "bg-[#FEE2E2] text-[#DC2626] px-2 py-0.5 rounded" : "bg-[#FEF3C7] text-[#B45309] px-2 py-0.5 rounded"}>
                        {getRangeDisplay(selectedCase).max}
                      </span>
                    </div>
                  </div>

                  {/* Investigation on file Box */}
                  <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-4">
                    <h5 className="font-semibold text-xs text-[#0D2B55] mb-1.5">Investigation on file</h5>
                    <p className="text-xs text-[#4B5563] leading-relaxed">
                      {selectedCase.investigationDetails?.findings || 'Gate access logs confirm late entry on 3, 9 and 11 June (42, 55 and 47 minutes late). No prior notification was recorded on any occasion.'}
                    </p>
                    <div className="text-xs text-[#4B5563] mt-2">
                      Witnesses: {selectedCase.investigationDetails?.witnesses?.length > 0
                        ? selectedCase.investigationDetails.witnesses.map(w => w.name).join(', ')
                        : 'Lesivou Bulabalavu'}
                    </div>
                  </div>

                  {/* Note for the record Field */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-2">Note for the record</label>
                    <textarea
                      className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[90px] outline-none focus:border-[#0D2B55] text-[#2D2A26]"
                      defaultValue={modalFormData.note || "No response received within 5 working days."}
                      onChange={(e) => setModalFormData({ ...modalFormData, note: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {/* 6. FORWARD TO SMT MODAL */}
              {activeModal === 'forward-smt' && (
                <div className="space-y-4">
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <h4 className="font-semibold text-xs text-[#0D2B55]">
                      {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName}
                    </h4>
                    <div className="text-xs text-[#4A453E] mt-1.5 flex items-center flex-wrap gap-1">
                      <span>{selectedCase.offences?.[0]?.offence} &mdash; {selectedCase.offences?.[0]?.occurrence || '2nd'} occ, range</span>
                      <span className="text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded text-[11px] font-medium">
                        {getRangeDisplay(selectedCase).min}
                      </span>
                      <span className="text-[#9E978E]">&rarr;</span>
                      <span className={getRangeDisplay(selectedCase).max === 'D' ? "text-[#DC2626] bg-[#FEE2E2] px-2 py-0.5 rounded text-[11px] font-medium" : "text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded text-[11px] font-medium"}>
                        {getRangeDisplay(selectedCase).max}
                      </span>
                    </div>
                    <p className="text-xs text-[#7C746C] mt-2 leading-relaxed">
                      The Senior Management Team will review this case and recommend an action to the CEO. It then goes to the CEO with their recommendation.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Forward to which SMT member (required)
                    </label>
                    <select
                      value={modalFormData.smtMember || ''}
                      disabled={loadingSmt}
                      className="w-full border border-[#D1D5DB] rounded-xl p-2.5 text-xs bg-white text-[#2D2A26] outline-none focus:border-[#0D2B55]"
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const memberObj = smtMembers.find(m => m._id === selectedId);
                        const fullName = memberObj
                          ? `${memberObj.personalDetails?.firstName || ''} ${memberObj.personalDetails?.lastName || ''}`.trim()
                          : '';
                        setModalFormData({
                          ...modalFormData,
                          smtMember: selectedId,
                          smtMemberName: fullName
                        });
                      }}
                    >
                      <option value="">
                        {loadingSmt ? '— Loading SMT members... —' : '— Select SMT member —'}
                      </option>
                      {smtMembers.length > 0 ? (
                        smtMembers.map((member) => {
                          const name = `${member.personalDetails?.firstName || ''} ${member.personalDetails?.lastName || ''}`.trim() || member.employeeId;
                          const title = member.employmentDetails?.jobTitle;
                          return (
                            <option key={member._id} value={member._id}>
                              {title ? `${name} - ${title}` : name}
                            </option>
                          );
                        })
                      ) : (
                        <>
                          <option value="smt-1">Litia Mara - GM Operations</option>
                          <option value="smt-2">Carlos Vula - Finance Director</option>
                          <option value="smt-3">Serupepeli Talei - Head of Port Services</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-0.5">
                      HR overall recommendation to the CEO (required)
                    </label>
                    <span className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      One recommendation covering the case as a whole.
                    </span>
                    <select
                      className="w-full border border-[#D1D5DB] rounded-xl p-2.5 text-xs bg-white text-[#2D2A26] outline-none focus:border-[#0D2B55] mb-3"
                      value={modalFormData.hrRecommendedAction || ''}
                      onChange={(e) => setModalFormData({ ...modalFormData, hrRecommendedAction: e.target.value })}
                    >
                      <option value="">— Select recommended action —</option>
                      <option>Admonishment (verbal warning)</option>
                      <option>Written warning</option>
                      <option>3-day suspension (unpaid)</option>
                      <option>10-day suspension (unpaid)</option>
                      <option>20-day suspension (unpaid)</option>
                      <option>Dismissal</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Reason / rationale for the recommendation (required)
                    </label>
                    <textarea
                      className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[90px] outline-none focus:border-[#0D2B55] text-[#2D2A26]"
                      placeholder="Why HR recommends this action..."
                      defaultValue={modalFormData.hrRationale || ''}
                      onChange={(e) => setModalFormData({ ...modalFormData, hrRationale: e.target.value })}
                    />
                  </div>

                  <p className="text-xs text-[#7C746C]">
                    HR must give a recommendation before a case can be escalated. It travels with the case and is shown to the SMT and the CEO.
                  </p>
                </div>
              )}

              {/* 7. FORWARD TO CEO MODAL */}
              {activeModal === 'forward-ceo' && (
                <div className="space-y-4">
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <h4 className="font-semibold text-xs text-[#0D2B55]">
                      {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName}
                    </h4>
                    <div className="text-xs text-[#4A453E] mt-1.5 flex items-center flex-wrap gap-1">
                      <span>{selectedCase.offences?.[0]?.offence} &mdash; {selectedCase.offences?.[0]?.occurrence || '2nd'} occ, range</span>
                      <span className="text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded text-[11px] font-medium">
                        {getRangeDisplay(selectedCase).min}
                      </span>
                      <span className="text-[#9E978E]">&rarr;</span>
                      <span className={getRangeDisplay(selectedCase).max === 'D' ? "text-[#DC2626] bg-[#FEE2E2] px-2 py-0.5 rounded text-[11px] font-medium" : "text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded text-[11px] font-medium"}>
                        {getRangeDisplay(selectedCase).max}
                      </span>
                    </div>
                    <p className="text-xs text-[#7C746C] mt-2 leading-relaxed">
                      This case goes directly to the CEO for a final decision, skipping the notice/response stage.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-0.5">
                      HR overall recommendation to the CEO (required)
                    </label>
                    <span className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      One recommendation covering the case as a whole.
                    </span>
                    <select
                      className="w-full border border-[#D1D5DB] rounded-xl p-2.5 text-xs bg-white text-[#2D2A26] outline-none focus:border-[#0D2B55] mb-3"
                      value={modalFormData.hrRecommendedAction || ''}
                      onChange={(e) => setModalFormData({ ...modalFormData, hrRecommendedAction: e.target.value })}
                    >
                      <option value="">— Select recommended action —</option>
                      <option>Admonishment (verbal warning)</option>
                      <option>Written warning</option>
                      <option>3-day suspension (unpaid)</option>
                      <option>10-day suspension (unpaid)</option>
                      <option>20-day suspension (unpaid)</option>
                      <option>Dismissal</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">
                      Reason / rationale for the recommendation (required)
                    </label>
                    <textarea
                      className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[90px] outline-none focus:border-[#0D2B55] text-[#2D2A26]"
                      placeholder="Why HR recommends this action..."
                      defaultValue={modalFormData.hrRationale || ''}
                      onChange={(e) => setModalFormData({ ...modalFormData, hrRationale: e.target.value })}
                    />
                  </div>

                  <p className="text-xs text-[#7C746C]">
                    HR must give a recommendation before a case can be escalated. It travels with the case and is shown to the CEO.
                  </p>
                </div>
              )}

              {/* 8. JURY OF PEERS MODAL */}
              {activeModal === 'jury' && (
                <div className="space-y-4">
                  <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4">
                    <h4 className="font-semibold text-xs text-[#0D2B55]">
                      {selectedCase.employeeId?.personalDetails?.firstName} {selectedCase.employeeId?.personalDetails?.lastName} &mdash; {selectedCase.offences?.[0]?.offence}
                    </h4>
                    <p className="text-xs text-[#7C746C] mt-1.5 leading-relaxed">
                      For a serious case, HR may activate a Jury of Peers &mdash; an impartial panel of fellow employees who review the case and give an independent finding and recommendation to inform the decision.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 p-3.5 rounded-2xl border border-[#FECACA] bg-[#FFF5F5] text-[#991B1B]">
                    <input
                      type="checkbox"
                      id="juryActivate"
                      className="w-4 h-4 rounded text-[#DC2626] focus:ring-[#DC2626] border-gray-300 cursor-pointer"
                      checked={isJuryActive}
                      onChange={(e) => setIsJuryActive(e.target.checked)}
                    />
                    <label htmlFor="juryActivate" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-[#991B1B]">
                      Activate a Jury of Peers for this case
                    </label>
                    <TooltipBadge
                      text="An impartial panel of fellow employees who review the case and give an independent advisory finding."
                    />
                  </div>

                  {isJuryActive && (
                    <div className="space-y-4 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-[#0D2B55] mb-2">
                          Panel members <span className="font-normal text-[#7C746C]">(impartial peers)</span>
                        </label>
                        {juryMembers.map((member, idx) => (
                          <div key={idx} className="flex gap-2 mb-2">
                            <EmployeeSearchCombobox
                              employees={employees}
                              loadingEmployees={loadingEmployees}
                              value={member.name}
                              placeholder="Search member name or ID"
                              inputClassName="w-full border border-[#D1D5DB] rounded-xl p-2 text-xs bg-white outline-none focus:border-[#0D2B55]"
                              onChangeValue={(val) => {
                                const newM = [...juryMembers];
                                newM[idx].name = val;
                                setJuryMembers(newM);
                              }}
                              onSelectEmployee={(_emp, empName, empId, roleText) => {
                                const newM = [...juryMembers];
                                newM[idx].name = empId ? `${empName} (${empId})` : empName;
                                newM[idx].employeeId = empId;
                                if (!newM[idx].role && roleText) {
                                  newM[idx].role = roleText;
                                }
                                setJuryMembers(newM);
                              }}
                            />
                            <input
                              type="text"
                              placeholder="Department / role (optional)"
                              className="flex-1 border border-[#D1D5DB] rounded-xl p-2 text-xs bg-white outline-none focus:border-[#0D2B55]"
                              value={member.role}
                              onChange={(e) => {
                                const newM = [...juryMembers];
                                newM[idx].role = e.target.value;
                                setJuryMembers(newM);
                              }}
                            />
                            {idx === juryMembers.length - 1 && (
                              <button
                                type="button"
                                onClick={() => setJuryMembers([...juryMembers, { name: '', employeeId: '', role: '' }])}
                                className="bg-[#8598A8] hover:bg-[#6D8396] text-white px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1 shrink-0 transition-colors shadow-xs"
                              >
                                <Plus size={14} /> Add member
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">Panel finding</label>
                          <select
                            className="w-full border border-[#D1D5DB] rounded-xl p-2 text-xs bg-white focus:outline-none focus:border-[#0D2B55]"
                            onChange={(e) => setModalFormData({ ...modalFormData, finding: e.target.value })}
                          >
                            <option value="">— Select —</option>
                            <option>Fully substantiated</option>
                            <option>Partly substantiated</option>
                            <option>Not substantiated</option>
                            <option>Inconclusive</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">Recommended action</label>
                          <select
                            className="w-full border border-[#D1D5DB] rounded-xl p-2 text-xs bg-white focus:outline-none focus:border-[#0D2B55]"
                            onChange={(e) => setModalFormData({ ...modalFormData, recommendedAction: e.target.value })}
                          >
                            <option value="">— Select —</option>
                            <option>Admonishment (verbal warning)</option>
                            <option>Written warning</option>
                            <option>3-day suspension (unpaid)</option>
                            <option>10-day suspension (unpaid)</option>
                            <option>20-day suspension (unpaid)</option>
                            <option>Dismissal</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0D2B55] mb-1.5">Panel notes</label>
                        <textarea
                          className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs min-h-[80px] focus:outline-none focus:border-[#0D2B55]"
                          placeholder="The panel's reasoning and any conditions..."
                          onChange={(e) => setModalFormData({ ...modalFormData, panelNotes: e.target.value })}
                        />
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-[#7C746C] leading-relaxed">
                    The jury&apos;s finding and recommendation are advisory &mdash; HR, the SMT and the CEO still make the formal decision. The panel is recorded on the case and appears in the audit log.
                  </p>
                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="border-t border-[#E2DDD4] px-6 py-4 bg-white flex justify-end items-center gap-3 rounded-b-2xl">
              <button
                onClick={closeModal}
                className="border border-[#D1D5DB] bg-white text-xs font-medium text-[#0D2B55] px-5 py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
              >
                {activeModal === 'letter' ? 'Close' : 'Cancel'}
              </button>

              {activeModal === 'investigate' && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => submitWorkflowAction('investigate', { ...modalFormData, witnesses })}
                    className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                  >
                    Save investigation
                  </button>
                  <TooltipBadge
                    text="Save the investigation notes, witness statements and evidence to the case record."
                  />
                </div>
              )}

              {activeModal === 'issue-notice' && (
                <button
                  onClick={() => submitWorkflowAction('issue-notice', modalFormData)}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                >
                  Issue notice
                </button>
              )}

              {activeModal === 'letter' && (
                <button
                  onClick={handlePrint}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl flex items-center gap-2 transition-colors shadow-xs"
                >
                  <Printer size={15} /> Print / Save PDF
                </button>
              )}

              {activeModal === 'record-response' && (
                <button
                  onClick={() => submitWorkflowAction('record-response', modalFormData)}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                >
                  Record response
                </button>
              )}

              {activeModal === 'proceed-no-response' && (
                <button
                  onClick={() => submitWorkflowAction('proceed-no-response', { noResponse: true, note: modalFormData.note })}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                >
                  Proceed without response
                </button>
              )}

              {activeModal === 'jury' && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => submitWorkflowAction('jury', { ...modalFormData, juryMembers })}
                    className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                  >
                    Save jury
                  </button>
                  <TooltipBadge
                    text="Save the jury panel findings and recommendation to the case record."
                  />
                </div>
              )}

              {activeModal === 'forward-smt' && (
                <button
                  onClick={() => submitWorkflowAction('forward-smt', modalFormData)}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                >
                  Forward to SMT
                </button>
              )}

              {activeModal === 'forward-ceo' && (
                <button
                  onClick={() => submitWorkflowAction('forward-ceo', modalFormData)}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-medium px-5 py-2.5 rounded-xl transition-colors shadow-xs"
                >
                  Forward to CEO
                </button>
              )}
            </div>

          </div>
        </div>
      )}

    </div>
  );
}