"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Info, X, ChevronDown, Loader2, Plus } from 'lucide-react';
import api from '../../../../../lib/api';

const ACTIONS = {
  A: "A — Admonishment (verbal warning)",
  R: "R — Written warning",
  S3: "S3 — 3-day suspension (unpaid)",
  S10: "S10 — 10-day suspension (unpaid)",
  S20: "S20 — 20-day suspension (unpaid)",
  D: "D — Dismissal"
};

const ESCALATION_OFFENCES = [
  { text: "1. Unexcused tardiness (late without good reason)", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.D], range: "A → D" },
  { text: "2. Unexcused or unauthorised absence (AWOL)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "3. Abandonment of position", actions: [ACTIONS.D], range: "D" },
  { text: "4. Leaving assigned job during working hours without permission", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "5. Loafing, idleness, wasting time", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "6. Careless or negligent workmanship causing waste or delay", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S10, ACTIONS.D], range: "A → D" },
  { text: "7. Traffic violation, reckless driving, improper vehicle operation", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "8. Ignoring safety precautions or not using safety clothing/equipment", actions: [ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "S10 → D" },
  { text: "9. Smoking in \"No Smoking\" areas; matches/lighters in explosive areas", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "10. Carrying explosives, firearms or lethal weapons without authorisation", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "11. Endangering the safety of, or injuring, other personnel", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "12. Failure to report a personal injury or accident at work", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3], range: "A → S3" },
  { text: "13. Deliberate failure/delay in carrying out instructions (e.g. monthly reports)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.D], range: "R → D" },
  { text: "14. Sleeping on duty (public safety NOT endangered)", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.D], range: "A → D" },
  { text: "15. Physical/verbal abuse, disrespect, gossip, insulting language, defamation", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "16. Excessive/improper personal use of Company equipment (phone, PC, email, internet)", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10], range: "A → S10" },
  { text: "17. Outside employment or financial interest without CEO approval", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "18. Outside activities/relationships creating a conflict of interest", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "19. Unauthorised access/disclosure/misuse of confidential info or PII", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "20. Inappropriate fraternisation (abuse of chain-of-command relationships)", actions: [ACTIONS.D], range: "D" },
  { text: "21. Insubordination — refusing a proper order or abusive language to supervisors", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "22. Reporting for / being on duty under the influence of intoxicants", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "23. Giving or selling intoxicants to others on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "24. Gambling or unlawful betting on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "25. Promotion of gambling on Company premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "26. Indebtedness — not paying just financial obligations to the Company in good faith", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.D], range: "A → D" },
  { text: "27. Actual or attempted theft of Company or personal property", actions: [ACTIONS.D], range: "D" },
  { text: "28. Falsifying attendance records (for self or another)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "29. Falsification/concealment of material facts; forging records; false info", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "30. Loss, damage or unauthorised use of Company property", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "31. Wilful unofficial use of Company vehicle", actions: [ACTIONS.S20, ACTIONS.D], range: "S20 → D" },
  { text: "32. Borrowing from a subordinate; borrowing/lending over $20 on premises", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "33. Soliciting contributions / promoting unendorsed campaigns on premises", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.D], range: "A → D" },
  { text: "34. Selling tickets, goods, commodities or services on Company premises", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "A → D" },
  { text: "35. Accepting/soliciting gifts or gratuities from those doing business with Company", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "36. Engaging in black-market activity (e.g. selling Company fuel privately)", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "37. Accepting bribes or improper payments for favourable treatment", actions: [ACTIONS.D], range: "D" },
  { text: "38. Misconduct off duty (where it creates risk to safety, operations or trust)", actions: [ACTIONS.A, ACTIONS.R, ACTIONS.S3, ACTIONS.D], range: "A → D" },
  { text: "39. Refusal to testify or furnish information in Company investigations", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" },
  { text: "40. Failure of security directives; failure to safeguard sensitive information", actions: [ACTIONS.R, ACTIONS.S3, ACTIONS.S10, ACTIONS.S20, ACTIONS.D], range: "R → D" }
];

function TooltipBadge({ text, size = 'sm', maxWidth = 240 }) {
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);

  const handleMouseEnter = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const tooltipWidth = maxWidth;
    const margin = 12;

    const spaceBelow = window.innerHeight - rect.bottom;
    const showAbove = spaceBelow < 100;

    let left = rect.left - 8;
    if (left + tooltipWidth > window.innerWidth - margin) {
      left = rect.right - tooltipWidth + 8;
    }
    if (left < margin) {
      left = margin;
    }

    const arrowLeft = Math.max(10, Math.min(tooltipWidth - 18, rect.left + rect.width / 2 - left - 4));

    setCoords({
      top: showAbove ? rect.top - 8 : rect.bottom + 8,
      left,
      showAbove,
      arrowLeft,
      width: tooltipWidth
    });
  };

  const sizeClass = size === 'lg' ? 'w-5 h-5 text-[11px]' : 'w-4 h-4 text-[10px]';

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
        className={`${sizeClass} rounded-full bg-[#0D2B55] text-[#E7C96A] font-serif font-bold italic inline-flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none`}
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
            transform: coords.showAbove ? 'translateY(-100%)' : 'none',
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.32))'
          }}
        >
          <span
            className={`absolute w-2.5 h-2.5 bg-[#0D2B55] rotate-45 ${
              coords.showAbove ? '-bottom-1' : '-top-1'
            }`}
            style={{ left: `${coords.arrowLeft}px` }}
          />
          <span className="relative z-10 block text-left font-normal">{text}</span>
        </span>
      )}
    </span>
  );
}

export default function Counselling() {
  const [showInfoBox, setShowInfoBox] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic Data State
  const [employees, setEmployees] = useState([]);
  const [counsellings, setCounsellings] = useState([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(true);
  const [isLoadingCounsellings, setIsLoadingCounsellings] = useState(true);
  const [isEmployeeDropdownOpen, setIsEmployeeDropdownOpen] = useState(false);
  const [viewingRecord, setViewingRecord] = useState(null);

  // Edit Counselling Modal State
  const [editingRecord, setEditingRecord] = useState(null);
  const [editIssue, setEditIssue] = useState('');
  const [editDiscussed, setEditDiscussed] = useState('');
  const [editOutcome, setEditOutcome] = useState('Resolved');
  const [editDate, setEditDate] = useState('');
  const [isUpdatingRecord, setIsUpdatingRecord] = useState(false);

  // Escalate Counselling Modal State
  const [escalatingRecord, setEscalatingRecord] = useState(null);
  const [escalateOffences, setEscalateOffences] = useState([{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }]);
  const [escalateDateRaised, setEscalateDateRaised] = useState(new Date().toISOString().split('T')[0]);
  const [isEscalating, setIsEscalating] = useState(false);

  // Form State
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [issue, setIssue] = useState('');
  const [discussed, setDiscussed] = useState('');
  const [outcome, setOutcome] = useState('Resolved');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

  const dropdownRef = useRef(null);

  const fetchTeamMembers = async () => {
    try {
      const res = await api.get('/users/my-team').catch(() => ({ data: { data: [] } }));
      const myTeam = res.data?.data || [];

      const teamWithCases = await Promise.all(myTeam.map(async (emp) => {
        const caseRes = await api.get(`/disciplinary/employee/${emp._id}`).catch(() => ({ data: { data: [] } }));
        const allCases = caseRes.data?.data || [];
        const openCases = allCases.filter(c => c.status !== 'CLOSED' && c.status !== 'RESOLVED' && c.status !== 'WITHDRAWN');

        return {
          _id: emp._id,
          name: `${emp.personalDetails?.firstName || ''} ${emp.personalDetails?.lastName || ''}`.trim(),
          jobTitle: emp.employmentDetails?.jobTitle || 'Employee',
          openCasesCount: openCases.length,
          originalData: emp // Preserve for fallback matching
        };
      }));
      setEmployees(teamWithCases);
    } catch (error) {
      console.error("Failed to load team members", error);
    } finally {
      setIsLoadingEmployees(false);
    }
  };

  const fetchCounsellings = async () => {
    try {
      const res = await api.get('/disciplinary/counselling');
      setCounsellings(res.data?.data || []);
    } catch (error) {
      console.error("Failed to load counselling records", error);
    } finally {
      setIsLoadingCounsellings(false);
    }
  };

  useEffect(() => {
    fetchTeamMembers();
    fetchCounsellings();

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsEmployeeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSave = async () => {
    if (!selectedEmployee) return alert("Please select an employee.");
    if (!issue.trim() || !discussed.trim()) return alert("Please fill out the issue and discussion details.");

    try {
      setIsSubmitting(true);
      const payload = { employeeId: selectedEmployee._id, issue, discussed, outcome, date };
      await api.post('/disciplinary/counselling', payload);

      setIsModalOpen(false);
      setSelectedEmployee(null);
      setIssue('');
      setDiscussed('');
      setOutcome('Resolved');
      setDate(new Date().toISOString().split('T')[0]);

      await fetchCounsellings();
    } catch (error) {
      console.error("Error saving counselling:", error);
      alert("Failed to save counselling to the database.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (record) => {
    setEditingRecord(record);
    setEditIssue(record.issue || '');
    setEditDiscussed(record.discussed || '');
    setEditOutcome(record.outcome || 'Resolved');
    setEditDate(record.date ? new Date(record.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
  };

  const handleSaveEdit = async () => {
    if (!editingRecord) return;
    try {
      setIsUpdatingRecord(true);
      await api.put(`/disciplinary/counselling/${editingRecord._id}`, {
        issue: editIssue,
        discussed: editDiscussed,
        outcome: editOutcome,
        date: editDate
      });
      setEditingRecord(null);
      await fetchCounsellings();
    } catch (error) {
      console.error("Error updating counselling:", error);
      alert("Failed to update counselling record.");
    } finally {
      setIsUpdatingRecord(false);
    }
  };

  const handleDeleteCounselling = async (record) => {
    if (!record?._id) return;
    try {
      await api.delete(`/disciplinary/counselling/${record._id}`);
      await fetchCounsellings();
    } catch (error) {
      console.error("Error deleting counselling:", error);
      alert("Failed to delete counselling record.");
    }
  };

  const openEscalateModal = (record) => {
    setEscalatingRecord(record);
    setEscalateOffences([{ id: 1, offence: '', action: '', occurrence: '1st occurrence' }]);
    setEscalateDateRaised(new Date().toISOString().split('T')[0]);
  };

  const handleAddEscalateOffence = () => {
    setEscalateOffences([
      ...escalateOffences,
      { id: escalateOffences.length + 1, offence: '', action: '', occurrence: '1st occurrence' }
    ]);
  };

  const handleUpdateEscalateOffence = (id, field, value) => {
    setEscalateOffences(escalateOffences.map(off => {
      if (off.id === id) {
        const updated = { ...off, [field]: value };
        if (field === 'offence') {
          const matched = ESCALATION_OFFENCES.find(o => o.text === value);
          updated.occurrence = '1st occurrence';
          updated.action = matched && matched.actions.length === 1 ? matched.actions[0] : '';
        }
        return updated;
      }
      return off;
    }));
  };

  const handleConfirmEscalate = async () => {
    if (!escalatingRecord) return;
    const validOffences = escalateOffences.filter(o => o.offence && o.action);
    if (validOffences.length === 0) {
      alert("Please select an offence and a recommended action.");
      return;
    }

    try {
      setIsEscalating(true);
      await api.post(`/disciplinary/counselling/${escalatingRecord._id}/escalate`, {
        offences: validOffences.map(o => ({
          offence: o.offence,
          action: o.action,
          occurrence: o.occurrence
        })),
        dateRaised: escalateDateRaised,
        statement: escalatingRecord.discussed || escalatingRecord.issue || ''
      });

      setEscalatingRecord(null);
      await fetchCounsellings();
    } catch (error) {
      console.error("Error escalating counselling:", error);
      alert(error.response?.data?.message || "Failed to escalate counselling to a formal case.");
    } finally {
      setIsEscalating(false);
    }
  };

  // Safe renderer to handle both populated and unpopulated employee references
  const getEmployeeDisplay = (empData) => {
    if (!empData) return { name: 'Unknown Employee', title: 'Unknown' };
    if (typeof empData === 'object' && empData.personalDetails) {
      return {
        name: `${empData.personalDetails.firstName || ''} ${empData.personalDetails.lastName || ''}`.trim(),
        title: empData.employmentDetails?.jobTitle || 'Employee'
      };
    }
    // Fallback: If empData is just an ID string, find them in the team array
    const matched = employees.find(e => e._id === empData || e.originalData?._id === empData);
    if (matched) return { name: matched.name, title: matched.jobTitle };

    return { name: 'Unknown Employee', title: 'Employee' };
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">
      <div className="flex justify-between items-start mb-5 flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
              Counselling
            </h1>
            <TooltipBadge
              size="lg"
              maxWidth={260}
              text="The informal first step: record a counselling chat before any formal case. Can be escalated later."
            />
          </div>
          <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
            The informal first step — counsel and record before any formal case
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0D2B55] hover:bg-[#153B70] text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
        >
          + Log counselling
        </button>
      </div>

      {/* How Counselling works card */}
      <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-6 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
              i
            </span>
            <h2 className="font-bold text-[#0D2B55] text-[14px]">How Counselling works</h2>
            <span className="bg-[#DBEAFE] text-[#1E40AF] text-[10px] font-bold px-2.5 py-0.5 rounded-full">
              Line Manager
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfoBox(!showInfoBox)}
            className="text-[12px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
          >
            {showInfoBox ? 'Hide' : 'Show'}
          </button>
        </div>
        {showInfoBox && (
          <ul className="mt-3.5 space-y-2 text-[12.5px] text-[#5A524C] list-disc pl-5 leading-relaxed">
            <li>The first, informal step — before any formal case. When a performance or conduct problem first appears, counsel the employee and log it here.</li>
            <li>Record what the issue was, what was discussed, and the outcome: Resolved (no further action), Verbal admonishment (oral warning kept on file), or Escalate to a formal case.</li>
            <li>Escalating carries the counselling notes into the new case, and can include more than one offence — each with its own range and recommendation. HR, Executives and the CEO can see this log.</li>
            <li>The record is kept on the employee&apos;s file: if the same employee reoffends, the earlier counselling is flagged when you raise a new case, supporting escalation.</li>
          </ul>
        )}
      </div>

      {isLoadingCounsellings || isLoadingEmployees ? (
        <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs flex flex-col items-center justify-center py-14 text-center mb-6">
          <Loader2 className="animate-spin text-[#0D2B55] mb-2" size={24} />
          <p className="text-xs text-[#7C746C]">Loading records...</p>
        </div>
      ) : counsellings.length === 0 ? (
        <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs py-10 px-6 text-center mb-6">
          <p className="text-xs text-[#7C746C]">No counselling recorded yet. Log the informal step here before raising a case.</p>
        </div>
      ) : (
        <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-visible mb-6">
          <div className="overflow-x-auto overflow-y-visible">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5 rounded-tl-[11px]">REF</th>
                  <th className="px-5 py-3.5">EMPLOYEE</th>
                  <th className="px-5 py-3.5">ISSUE</th>
                  <th className="px-5 py-3.5">DATE</th>
                  <th className="px-5 py-3.5">OUTCOME</th>
                  <th className="px-5 py-3.5 text-right rounded-tr-[11px]">MANAGE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {counsellings.map((c, index) => {
                  const empDisplay = getEmployeeDisplay(c.employeeId);
                  const refLabel = c.refCode || `CN-${2001 + index}`;
                  return (
                    <tr key={c._id} className="hover:bg-[#FAF8F4]/50 transition-colors group">
                      <td className="px-5 py-4 font-bold text-xs text-[#0D2B55]">
                        {refLabel}
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-bold text-slate-900 text-xs">{empDisplay.name}</div>
                        <div className="text-[11px] text-[#8C827A] mt-0.5">{empDisplay.title}</div>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-700 max-w-[260px] truncate" title={c.issue}>
                        {c.issue}
                      </td>
                      <td className="px-5 py-4 font-medium text-xs text-slate-700">
                        {new Date(c.date).toISOString().split('T')[0]}
                      </td>
                      <td className="px-5 py-4">
                        {c.isEscalated ? (
                          <div className="inline-flex flex-col gap-1">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] w-fit">
                              Escalated
                            </span>
                            {c.escalatedCaseId && (
                              <span className="text-[11px] text-[#7C746C]">→ {c.escalatedCaseId}</span>
                            )}
                          </div>
                        ) : (
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${c.outcome === 'Resolved' ? 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]' :
                            c.outcome === 'Verbal admonishment' ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' :
                              c.outcome === 'Referred to EAP' ? 'bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]' :
                                'bg-slate-100 text-slate-700 border-slate-200'
                            }`}>
                            {c.outcome}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {c.isEscalated ? (
                          <span className="text-xs italic text-[#8C827A]">Turned into a formal case</span>
                        ) : (
                          <div className="inline-flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => openEscalateModal(c)}
                              className="inline-flex items-center text-xs font-bold text-white bg-[#0D2B55] hover:bg-[#153B70] px-3.5 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
                            >
                              Escalate
                            </button>
                            <TooltipBadge
                              maxWidth={250}
                              text="Turn this counselling record into a formal case."
                            />
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="inline-flex items-center text-xs font-semibold text-slate-700 border border-[#D5CEBF] bg-white hover:bg-slate-50 px-3 py-1.5 rounded-lg shadow-2xs transition-colors cursor-pointer"
                            >
                              Edit
                            </button>
                            <TooltipBadge
                              maxWidth={160}
                              text="Edit this record."
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteCounselling(c)}
                              className="inline-flex items-center text-xs font-semibold text-[#DC2626] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-3 py-1.5 rounded-lg shadow-2xs transition-colors cursor-pointer"
                            >
                              Delete
                            </button>
                            <TooltipBadge
                              maxWidth={240}
                              text="Permanently delete this draft case."
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[600px] flex flex-col font-sans overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-between">
              <h3 className="font-bold text-[#0D2B55] text-base">Log Counselling</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="relative" ref={dropdownRef}>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">Employee <span className="text-red-500">*</span></label>
                <div
                  className="w-full border border-[#D5CEBF] rounded-lg p-2.5 flex items-center justify-between cursor-pointer hover:border-[#0D2B55] bg-white transition-colors shadow-2xs"
                  onClick={() => !isLoadingEmployees && setIsEmployeeDropdownOpen(!isEmployeeDropdownOpen)}
                >
                  <span className={selectedEmployee ? 'text-slate-800 font-medium text-xs' : 'text-slate-400 text-xs'}>
                    {isLoadingEmployees ? 'Loading...' : (selectedEmployee ? selectedEmployee.name : '— Select employee —')}
                  </span>
                  <ChevronDown size={15} className="text-slate-500" />
                </div>

                {isEmployeeDropdownOpen && !isLoadingEmployees && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-[#D5CEBF] rounded-lg shadow-lg max-h-56 overflow-y-auto">
                    <div className="p-2.5 hover:bg-[#FAF8F4] cursor-pointer text-slate-500 border-b border-[#F0EDE6] text-xs" onClick={() => { setSelectedEmployee(null); setIsEmployeeDropdownOpen(false); }}>
                      — Select employee —
                    </div>
                    {employees.map((emp) => (
                      <div
                        key={emp._id}
                        className={`p-2.5 flex items-center cursor-pointer text-xs hover:bg-[#FAF8F4] ${selectedEmployee?._id === emp._id ? 'bg-[#FAF8F4] font-semibold text-[#0D2B55]' : 'text-slate-700'}`}
                        onClick={() => { setSelectedEmployee(emp); setIsEmployeeDropdownOpen(false); }}
                      >
                        {emp.openCasesCount > 0 ? (
                          <div className="w-2 h-2 rounded-full bg-red-500 mr-2.5 flex-shrink-0"></div>
                        ) : (
                          <div className="w-2 h-2 mr-2.5 flex-shrink-0"></div>
                        )}
                        <span>
                          {emp.name} <span className="text-[#8C827A]">— {emp.jobTitle}</span> {emp.openCasesCount > 0 && <span className="font-medium">({emp.openCasesCount} open case{emp.openCasesCount > 1 ? 's' : ''})</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">Issue / concern</label>
                <input
                  type="text"
                  placeholder="What performance or conduct problem occurred..."
                  className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55] shadow-2xs"
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">What was discussed</label>
                <textarea
                  placeholder="The counselling conversation, and any agreement reached..."
                  className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55] min-h-[100px] resize-y shadow-2xs"
                  value={discussed}
                  onChange={(e) => setDiscussed(e.target.value)}
                ></textarea>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">Outcome</label>
                  <select
                    className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55] bg-white shadow-2xs cursor-pointer"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                  >
                    <option value="Resolved">Resolved</option>
                    <option value="Verbal admonishment">Verbal admonishment</option>
                    <option value="Referred to EAP">Referred to EAP</option>
                    <option value="No further action">No further action</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">Date</label>
                  <input
                    type="date"
                    className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55] shadow-2xs cursor-pointer"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#7C746C] pt-1">
                To take this further, save it and use &ldquo;Escalate&rdquo; to raise a formal case — the notes carry forward.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-[#E2DDD4] flex justify-end gap-2.5 bg-[#FAF8F4]">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-[#D5CEBF] hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSubmitting}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#0D2B55] hover:bg-[#153B70] shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : null} Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Counselling Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[560px] flex flex-col font-sans overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-between">
              <h3 className="font-bold text-[#0D2B55] text-base">
                Edit {editingRecord.refCode || 'Counselling Record'}
              </h3>
              <button type="button" onClick={() => setEditingRecord(null)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1">Employee</label>
                <div className="w-full border border-[#E2DDD4] bg-[#FAF8F4] rounded-lg p-2.5 text-xs text-slate-700 font-medium">
                  {getEmployeeDisplay(editingRecord.employeeId).name} — {getEmployeeDisplay(editingRecord.employeeId).title}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1">Issue / concern</label>
                <input
                  type="text"
                  className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55]"
                  value={editIssue}
                  onChange={(e) => setEditIssue(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1">What was discussed</label>
                <textarea
                  className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs min-h-[90px] focus:outline-none focus:border-[#0D2B55]"
                  value={editDiscussed}
                  onChange={(e) => setEditDiscussed(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0D2B55] mb-1">Outcome</label>
                  <select
                    className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs bg-white focus:outline-none focus:border-[#0D2B55]"
                    value={editOutcome}
                    onChange={(e) => setEditOutcome(e.target.value)}
                  >
                    <option value="Resolved">Resolved</option>
                    <option value="Verbal admonishment">Verbal admonishment</option>
                    <option value="Referred to EAP">Referred to EAP</option>
                    <option value="No further action">No further action</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0D2B55] mb-1">Date</label>
                  <input
                    type="date"
                    className="w-full border border-[#D5CEBF] rounded-lg p-2.5 text-xs focus:outline-none focus:border-[#0D2B55]"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E2DDD4] flex justify-end gap-2.5 bg-[#FAF8F4]">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-[#D5CEBF] hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isUpdatingRecord}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#0D2B55] hover:bg-[#153B70] flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isUpdatingRecord ? <Loader2 size={14} className="animate-spin" /> : null}
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escalate Counselling to Formal Case Modal */}
      {escalatingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[600px] flex flex-col font-sans max-h-[90vh] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-between shrink-0">
              <h3 className="font-bold text-[#0D2B55] text-base">
                Escalate {escalatingRecord.refCode || 'CN-2001'} to a formal case
              </h3>
              <button type="button" onClick={() => setEscalatingRecord(null)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg p-3.5">
                <div className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider">
                  CARRYING FORWARD FROM COUNSELLING
                </div>
                <div className="text-xs font-semibold text-[#0D2B55] mt-1">
                  {getEmployeeDisplay(escalatingRecord.employeeId).name} • {escalatingRecord.issue}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#0D2B55]">
                    Offences <span className="font-normal text-[#7C746C]">(a single incident may involve more than one)</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleAddEscalateOffence}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 border border-[#D5CEBF] bg-white px-2.5 py-1 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus size={13} /> Add offence
                  </button>
                </div>

                <div className="space-y-3">
                  {escalateOffences.map((off, idx) => {
                    const matched = ESCALATION_OFFENCES.find(o => o.text === off.offence);
                    return (
                      <div key={off.id} className="border border-[#E2DDD4] rounded-lg p-3.5 bg-white space-y-3">
                        <div className="text-xs font-bold text-[#0D2B55]">Offence {idx + 1}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Offence</label>
                            <select
                              className="w-full border border-[#D5CEBF] rounded-lg p-2 text-xs bg-white focus:outline-none focus:border-[#0D2B55]"
                              value={off.offence}
                              onChange={(e) => handleUpdateEscalateOffence(off.id, 'offence', e.target.value)}
                            >
                              <option value="">— Select offence —</option>
                              {ESCALATION_OFFENCES.map((item, i) => (
                                <option key={i} value={item.text}>{item.text}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">Recommended action</label>
                            <select
                              className="w-full border border-[#D5CEBF] rounded-lg p-2 text-xs bg-white disabled:bg-slate-50 focus:outline-none focus:border-[#0D2B55]"
                              value={off.action}
                              disabled={!off.offence}
                              onChange={(e) => handleUpdateEscalateOffence(off.id, 'action', e.target.value)}
                            >
                              <option value="">— Select action —</option>
                              {(matched?.actions || []).map((act, i) => (
                                <option key={i} value={act}>{act}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        {off.offence && matched && (
                          <div className="text-[11px] text-[#7C746C]">
                            {off.occurrence} • <span className="font-semibold text-[#0D2B55]">{matched.range}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">Date raised</label>
                <input
                  type="date"
                  className="w-48 border border-[#D5CEBF] rounded-lg p-2 text-xs focus:outline-none focus:border-[#0D2B55]"
                  value={escalateDateRaised}
                  onChange={(e) => setEscalateDateRaised(e.target.value)}
                />
              </div>

              <p className="text-[11px] text-[#7C746C]">
                This creates a formal case status <span className="font-semibold text-[#0D2B55]">WITH_HR</span> linked to {escalatingRecord.refCode || 'CN-2001'}, and marks the counselling as Escalated.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-[#E2DDD4] flex justify-end gap-2.5 bg-[#FAF8F4] shrink-0">
              <button
                type="button"
                onClick={() => setEscalatingRecord(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-[#D5CEBF] hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEscalate}
                disabled={isEscalating}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#0D2B55] hover:bg-[#153B70] flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isEscalating ? <Loader2 size={14} className="animate-spin" /> : null}
                Escalate to case
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[500px] flex flex-col font-sans overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-between">
              <h3 className="font-bold text-[#0D2B55] text-base">Counselling Log</h3>
              <button type="button" onClick={() => setViewingRecord(null)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4 border-b border-[#F0EDE6] pb-4">
                <div>
                  <span className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider">Employee</span>
                  <div className="text-xs font-bold text-[#0D2B55] mt-1">{getEmployeeDisplay(viewingRecord.employeeId).name}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider">Date</span>
                  <div className="text-xs font-medium text-slate-800 mt-1">{new Date(viewingRecord.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider">Issue / Concern</span>
                <div className="text-xs font-semibold text-[#0D2B55] mt-1">{viewingRecord.issue}</div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider">What was discussed</span>
                <div className="text-xs text-slate-700 mt-1 bg-[#FAF8F4] p-3 rounded-lg border border-[#E2DDD4] whitespace-pre-wrap">
                  {viewingRecord.discussed}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-[#7C746C] uppercase tracking-wider mb-2 block">Outcome</span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border w-fit ${viewingRecord.outcome === 'Resolved' ? 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]' :
                  viewingRecord.outcome === 'Verbal admonishment' ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' :
                    viewingRecord.outcome === 'Referred to EAP' ? 'bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]' :
                      'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                  {viewingRecord.outcome}
                </span>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E2DDD4] flex justify-end bg-[#FAF8F4]">
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-[#0D2B55] hover:bg-[#153B70] shadow-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
    </div>
  );
}