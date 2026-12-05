'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  AlertTriangle, Loader2, X, CheckSquare, Check
} from 'lucide-react';
import api from '../../../../../lib/api';

const DEFAULT_CASES = [
  {
    _id: 'mock-1048',
    caseId: 'DC-1048',
    employeeName: 'Roddy Weital',
    jobTitle: 'Desktop Support Officer',
    offence: 'Ignoring safety precautions or not using safety clothing/equipment',
    category: 'Safety',
    action: 'S10 — 10-day suspension (unpaid)',
    status: 'SUBMITTED_TO_HR',
    hrWorkflowStatus: 'WITH_HR',
    isSerious: true
  },
  {
    _id: 'mock-1058',
    caseId: 'DC-1058',
    employeeName: 'Morrison Depaune',
    jobTitle: 'Terminal Operator',
    offence: 'Insubordination — refusing a proper order or abusive language to supervisors',
    category: 'Conduct',
    action: 'R — Written warning',
    status: 'SUBMITTED_TO_HR',
    hrWorkflowStatus: 'WITH_HR',
    isSerious: false
  },
  {
    _id: 'mock-1060',
    caseId: 'DC-1060',
    employeeName: 'Rhonald Manrique',
    jobTitle: 'Project Engineer',
    offence: 'Deliberate failure/delay in carrying out instructions (e.g. monthly reports)',
    category: 'Performance',
    action: 'R — Written warning',
    status: 'DRAFT',
    hrWorkflowStatus: 'DRAFT',
    isSerious: false
  }
];

export default function MyTeamDisciplinary() {
  const router = useRouter();
  
  const [showInfoBox, setShowInfoBox] = useState(true);
  const [showTooltip, setShowTooltip] = useState(false);
  const [cases, setCases] = useState([]);
  const [properties, setProperties] = useState([]);
  const [masterPropertyItems, setMasterPropertyItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Property retrieval modal state
  const [activePropertyCase, setActivePropertyCase] = useState(null);
  const [checklistDraft, setChecklistDraft] = useState([]);
  const [savingProperty, setSavingProperty] = useState(false);
  const [propertyError, setPropertyError] = useState('');

  useEffect(() => {
    const fetchCasesData = async () => {
      try {
        setLoading(true);
        const [casesRes, propRes, masterItemsRes] = await Promise.all([
          api.get('/disciplinary/my-cases').catch(() => ({ data: { data: [] } })),
          api.get('/disciplinary/properties').catch(() => ({ data: { data: [] } })),
          api.get('/property-items').catch(() => ({ data: { data: [] } }))
        ]);
        
        const fetchedCases = casesRes.data?.data || [];
        const fetchedProps = propRes.data?.data || [];
        const fetchedMasterItems = masterItemsRes.data?.data || [];
        
        setCases(fetchedCases.length > 0 ? fetchedCases : DEFAULT_CASES);
        setProperties(Array.isArray(fetchedProps) ? fetchedProps : []);
        setMasterPropertyItems(Array.isArray(fetchedMasterItems) ? fetchedMasterItems : []);
      } catch (e) { 
        console.error(e); 
        setCases(DEFAULT_CASES);
        setProperties([]);
        setMasterPropertyItems([]);
      } finally { 
        setLoading(false); 
      }
    };
    fetchCasesData();
  }, []);
  
  const submitToHR = async (caseId) => {
    try {
      if (!caseId.startsWith('mock-')) {
        await api.patch(`/disciplinary/${caseId}/submit`);
      }
      setCases(cases.map(c => c._id === caseId ? { ...c, status: 'SUBMITTED_TO_HR', hrWorkflowStatus: 'WITH_HR' } : c));
    } catch (e) {
      console.error("Error submitting case", e);
    }
  };

  const deleteCase = async (caseId) => {
    if (!confirm('Are you sure you want to delete this draft?')) return;
    try {
      if (!caseId.startsWith('mock-')) {
        await api.delete(`/disciplinary/${caseId}`);
      }
      setCases(cases.filter(c => c._id !== caseId));
    } catch (e) {
      console.error("Error deleting case", e);
    }
  };

  const toggleFlag = async (caseId, currentSerious) => {
    try {
      if (!caseId.startsWith('mock-')) {
        await api.patch(`/disciplinary/${caseId}/toggle-serious`, { isSerious: !currentSerious });
      }
      setCases(cases.map(c => c._id === caseId ? { ...c, isSerious: !currentSerious } : c));
    } catch (e) {
      console.error("Error toggling flag", e);
    }
  };

  // Safe data extractors 
  const safeExtractName = (c) => {
    if (c.employeeId?.personalDetails) return `${c.employeeId.personalDetails.firstName} ${c.employeeId.personalDetails.lastName}`;
    return c.employee?.name || c.employeeName || 'Unknown';
  };
  
  const safeExtractJobTitle = (c) => {
    return c.employeeId?.employmentDetails?.jobTitle || c.jobTitle || 'Terminal Operator';
  };

  // Status Badge Renderer 
  const renderStatusBadge = (c) => {
    if (c.status === 'DRAFT' || c.hrWorkflowStatus === 'DRAFT') {
      return <span className="text-[#8C827A] text-xs font-normal">Draft</span>;
    }
    if (c.status === 'CLOSED' || c.hrWorkflowStatus === 'CLOSED') {
      return <span className="bg-[#DCFCE7] text-[#15803D] font-bold px-2.5 py-0.5 rounded-full text-[10px]">Closed</span>;
    }
    if (c.status === 'WITH_CEO' || c.hrWorkflowStatus === 'WITH_CEO') {
      return <span className="bg-[#F3E8FF] text-[#7E22CE] font-bold px-2.5 py-0.5 rounded-full text-[10px]">With CEO</span>;
    }
    if (c.status === 'WITH_SMT' || c.hrWorkflowStatus === 'WITH_SMT') {
      return <span className="bg-[#FFEDD5] text-[#C2410C] font-bold px-2.5 py-0.5 rounded-full text-[10px]">With SMT</span>;
    }
    return <span className="bg-[#FFEDD5] text-[#C2410C] font-bold px-2.5 py-0.5 rounded-full text-[10px]">With HR</span>;
  };

  const renderActionBadge = (actionStr) => {
    if (!actionStr) return <span className="text-slate-400">—</span>;
    let code = '';
    let text = String(actionStr).trim();
    const parts = text.split(' — ');
    if (parts.length > 1) {
      code = parts[0];
      text = parts[1];
    } else {
      const match = text.match(/^(S20|S10|S3|A|R|D)\b/i);
      if (match) {
        code = match[1].toUpperCase();
        text = text.replace(/^(S20|S10|S3|A|R|D)\s*[—-]?\s*/i, '');
      }
    }

    let bg = 'bg-[#FEF9C3]', textCol = 'text-[#CA8A04]';
    if (code.startsWith('A')) { 
      bg = 'bg-[#E0E7FF]'; 
      textCol = 'text-[#4F46E5]'; 
    } else if (code.startsWith('R')) { 
      bg = 'bg-[#FEF9C3]'; 
      textCol = 'text-[#CA8A04]'; 
    } else if (code.startsWith('S')) { 
      bg = 'bg-[#FFEDD5]'; 
      textCol = 'text-[#EA580C]'; 
    } else if (code.startsWith('D') || code.toLowerCase().includes('dismissal')) { 
      bg = 'bg-[#FEE2E2]'; 
      textCol = 'text-[#DC2626]'; 
    }

    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {code && (
          <span className={`${bg} ${textCol} font-bold px-1.5 py-0.5 rounded text-[10px]`}>
            {code}
          </span>
        )}
        <span className="text-xs text-slate-800 font-normal">{text}</span>
      </div>
    );
  };

  // Derive Dismissed Employees dynamically from real closed dismissal cases (if any not returned by /properties)
  const derivedProperties = cases
    .filter((c) => {
      if (!c?._id || String(c._id).startsWith('mock-')) return false;
      const isClosed = c.status === 'CLOSED' || c.hrWorkflowStatus === 'CLOSED';
      const actionStr = String(c.finalAction || c.ceoDecision?.finalAction || '').trim();
      return isClosed && /(^D\b|dismissal)/i.test(actionStr);
    })
    .map(c => ({
      _id: c._id,
      caseId: c.caseId || (c._id ? `DC-${c._id.slice(-4).toUpperCase()}` : 'DC-XXXX'),
      employeeId: c.employeeId,
      employeeName: safeExtractName(c),
      jobTitle: safeExtractJobTitle(c),
      department:
        c.employeeId?.employmentDetails?.department ||
        c.employeeId?.employmentDetails?.officeLocation ||
        c.employeeId?.companyCode ||
        '—',
      returnedCount: 0,
      totalCount: masterPropertyItems.length,
      statusText: 'Not started',
      retrievalStatus: 'NOT_STARTED',
      hasSavedChecklist: false,
      items: masterPropertyItems.map((m) => ({
        itemId: m._id,
        name: m.name,
        returned: false,
        returnedAt: null,
        notes: ''
      }))
    }));

  const existingCaseIds = new Set(properties.map(p => p.caseId));
  const uniqueDerivedProperties = derivedProperties.filter(dp => !existingCaseIds.has(dp.caseId));
  const displayProperties = [...properties, ...uniqueDerivedProperties];

  const openPropertyModal = async (propCase) => {
    setPropertyError('');
    setActivePropertyCase(propCase);

    // Fetch latest master checklist items in real time so any ICT Admin updates appear immediately on unstarted cases
    let liveMaster = masterPropertyItems;
    try {
      const masterRes = await api.get('/property-items');
      if (Array.isArray(masterRes.data?.data)) {
        liveMaster = masterRes.data.data;
        setMasterPropertyItems(liveMaster);
      }
    } catch (_err) {
      // keep existing masterPropertyItems
    }

    const useSaved = propCase.hasSavedChecklist && Array.isArray(propCase.items) && propCase.items.length > 0;
    const initialItems = useSaved
      ? propCase.items.map((it) => ({
          itemId: it.itemId || null,
          name: it.name,
          returned: Boolean(it.returned),
          returnedAt: it.returnedAt || null,
          notes: it.notes || ''
        }))
      : liveMaster.map((m) => ({
          itemId: m._id,
          name: m.name,
          returned: false,
          returnedAt: null,
          notes: ''
        }));

    setChecklistDraft(initialItems);
  };

  const toggleChecklistItem = (index) => {
    setChecklistDraft((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              returned: !item.returned,
              returnedAt: !item.returned ? new Date().toISOString() : null
            }
          : item
      )
    );
  };

  const updateChecklistNote = (index, value) => {
    setChecklistDraft((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, notes: value } : item))
    );
  };

  const handleSavePropertyChecklist = async () => {
    if (!activePropertyCase || savingProperty) return;
    try {
      setSavingProperty(true);
      setPropertyError('');
      const res = await api.put(`/disciplinary/properties/${activePropertyCase._id}`, {
        items: checklistDraft
      });
      if (res.data?.success && res.data?.data) {
        const updatedRow = res.data.data;
        setProperties((prev) => {
          const exists = prev.some((p) => p._id === updatedRow._id);
          return exists
            ? prev.map((p) => (p._id === updatedRow._id ? updatedRow : p))
            : [updatedRow, ...prev];
        });
        setActivePropertyCase(null);
      }
    } catch (err) {
      console.error('Failed to save property checklist:', err);
      setPropertyError(err?.response?.data?.message || 'Failed to save property retrieval checklist.');
    } finally {
      setSavingProperty(false);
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
      {/* Page Header */}
      <div className="flex items-start justify-between mb-5 flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
              My Team — Disciplinary
            </h1>
            {/* Info badge with Tooltip */}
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
                  Cases you have drafted or submitted. Counsel the employee first — a formal case is a last resort.
                </div>
              )}
            </div>
          </div>
          <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
            Cases you have raised or are drafting
          </p>
        </div>

        {/* Raise a Case Button */}
        <button 
          type="button"
          onClick={() => router.push('/dashboard/manager/disciplinary/raise')}
          className="bg-[#0D2B55] hover:bg-[#153B70] text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
        >
          + Raise a case
        </button>
      </div>

      {/* "How My Team works" Info Box */}
      {showInfoBox && (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-4 h-4 rounded-[4px] bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center">
                i
              </span>
              <span className="font-bold text-[#0D2B55] text-[14px]">
                How My Team works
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
            <li>Shows the cases you have drafted or submitted. Counsel the employee first — a formal case is a last resort.</li>
            <li>Drafts can be edited, submitted to HR or deleted. Once submitted, the case moves to HR and you can track its status.</li>
          </ul>
        </div>
      )}

      {/* Card 1: Your cases */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden mb-6">
        <div className="px-6 pt-5 pb-3">
          <h2 className="text-[16px] font-bold text-[#0D2B55]">Your cases</h2>
          <p className="text-[12px] text-[#8C827A] mt-0.5 font-normal">
            Drafts and cases now with HR
          </p>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">CASE</th>
                <th className="px-6 py-3.5">EMPLOYEE</th>
                <th className="px-6 py-3.5">OFFENCE</th>
                <th className="px-6 py-3.5">RECOMMENDED</th>
                <th className="px-6 py-3.5">STATUS</th>
                <th className="px-6 py-3.5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {cases.map((c) => (
                <tr key={c._id} className="hover:bg-[#FAF8F4]/50 transition-colors">
                  {/* Case Code */}
                  <td className="px-6 py-4 font-bold text-[#0D2B55]">
                    {c.caseId || (c._id ? `DC-${c._id.slice(-4).toUpperCase()}` : 'DC-XXXX')}
                  </td>

                  {/* Employee */}
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900 text-xs">{safeExtractName(c)}</div>
                    <div className="text-[11px] text-[#8C827A] mt-0.5">{safeExtractJobTitle(c)}</div>
                  </td>

                  {/* Offence */}
                  <td className="px-6 py-4 max-w-[280px]">
                    <div className="truncate text-slate-700" title={c.offences?.[0]?.offence || c.offence}>
                      {c.offences?.[0]?.offence || c.offence || '—'}
                      <span className="text-[#8C827A] ml-1">{c.category || ''}</span>
                    </div>
                  </td>

                  {/* Recommended Action */}
                  <td className="px-6 py-4">
                    {renderActionBadge(c.ceoDecision?.finalAction || c.offences?.[0]?.action || c.action || c.recommendedAction)}
                  </td>

                  {/* Status */}
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start gap-1">
                      {renderStatusBadge(c)}
                      {c.isSerious && c.status !== 'DRAFT' && (
                        <span className="bg-[#FEE2E2] text-[#DC2626] font-bold px-2 py-0.5 rounded text-[10px] flex items-center gap-1 w-fit mt-0.5">
                          ▲ Serious
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Action Buttons */}
                  <td className="px-6 py-4 text-right">
                    {c.status === 'DRAFT' || c.hrWorkflowStatus === 'DRAFT' ? (
                      <div className="flex flex-col items-end gap-2">
                        {/* Row 1: Edit, Submit to HR, Delete */}
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            type="button"
                            onClick={() => router.push(`/dashboard/manager/disciplinary/raise?editId=${c._id}`)} 
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            Edit
                            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                          </button>
                          
                          <button 
                            type="button"
                            onClick={() => submitToHR(c._id)} 
                            className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-3 py-1 rounded-md shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            Submit to HR
                            <span className="w-3.5 h-3.5 rounded-full bg-[#1A3D6D] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                          </button>
                          
                          <button 
                            type="button"
                            onClick={() => deleteCase(c._id)} 
                            className="bg-white border border-[#FECACA] hover:bg-red-50 text-[#DC2626] text-xs font-semibold px-2.5 py-1 rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            Delete
                            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                          </button>
                        </div>
                        {/* Row 2: Flag serious */}
                        <div className="flex items-center justify-end">
                          <button 
                            type="button"
                            onClick={() => toggleFlag(c._id, c.isSerious)} 
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {c.isSerious ? 'Unflag' : 'Flag serious'}
                            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-2">
                        {c.status !== 'CLOSED' && (
                          <button 
                            type="button"
                            onClick={() => toggleFlag(c._id, c.isSerious)} 
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {c.isSerious ? 'Unflag' : 'Flag serious'}
                            <span className="w-3.5 h-3.5 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {cases.length === 0 && (
                <tr>
                  <td colSpan="6" className="px-6 py-8 text-center text-xs text-slate-500">No disciplinary cases found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Card 2: Company property to retrieve */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden mb-8">
        <div className="px-6 pt-5 pb-3">
          <h2 className="text-[16px] font-bold text-[#0D2B55]">Company property to retrieve</h2>
          <p className="text-[12px] text-[#8C827A] mt-0.5 font-normal">
            On dismissal, retrieve all company property from the employee
          </p>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">CASE</th>
                <th className="px-6 py-3.5">EMPLOYEE</th>
                <th className="px-6 py-3.5">DEPARTMENT</th>
                <th className="px-6 py-3.5">PROPERTY RETURNED</th>
                <th className="px-6 py-3.5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {displayProperties.map((p) => (
                <tr key={p._id} className="hover:bg-[#FAF8F4]/50 transition-colors">
                  <td className="px-6 py-4 font-bold text-[#0D2B55]">{p.caseId}</td>
                  <td className="px-6 py-4">
                    <div className="font-bold text-slate-900 text-xs">{p.employeeName || safeExtractName(p)}</div>
                    <div className="text-[11px] text-[#8C827A] mt-0.5">{p.jobTitle || safeExtractJobTitle(p)}</div>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-800 font-medium">
                    {p.department || p.employeeId?.employmentDetails?.department || '—'}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      p.retrievalStatus === 'COMPLETED'
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : p.retrievalStatus === 'IN_PROGRESS'
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-slate-100 text-slate-600 font-medium'
                    }`}>
                      {p.statusText || 'Not started'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      type="button"
                      onClick={() => openPropertyModal(p)}
                      title="Tick off company property returned by this dismissed employee"
                      className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-4 py-1.5 rounded-lg shadow-xs flex items-center gap-1.5 ml-auto transition-colors cursor-pointer"
                    >
                      Retrieve property
                      <span className="w-3.5 h-3.5 rounded-full bg-[#1A3D6D] text-[#E7C96A] text-[9px] font-bold italic flex items-center justify-center">i</span>
                    </button>
                  </td>
                </tr>
              ))}
              {displayProperties.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-6 py-8 text-center text-xs text-slate-500">No dismissed employees pending property retrieval.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Retrieve Property Checklist Modal */}
      {activePropertyCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-[#FAF8F4] shrink-0">
              <div>
                <h3 className="font-bold text-[#0D2B55] text-[16px]">
                  Retrieve company property — {activePropertyCase.caseId}
                </h3>
                <p className="text-[11px] text-[#7C746C] mt-0.5">
                  {activePropertyCase.employeeName} · {activePropertyCase.jobTitle} ({activePropertyCase.department})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePropertyCase(null)}
                disabled={savingProperty}
                className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {propertyError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
                  {propertyError}
                </div>
              )}

              {/* Summary Progress Bar */}
              <div className="flex items-center justify-between bg-[#FAF8F4] border border-[#E2DDD4] rounded-lg px-4 py-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#0D2B55]">
                  <CheckSquare size={15} />
                  <span>
                    {checklistDraft.filter((it) => it.returned).length} of {checklistDraft.length} items returned
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const allReturned = checklistDraft.length > 0 && checklistDraft.every((it) => it.returned);
                    const now = new Date().toISOString();
                    setChecklistDraft((prev) =>
                      prev.map((it) => ({
                        ...it,
                        returned: !allReturned,
                        returnedAt: !allReturned ? (it.returnedAt || now) : null
                      }))
                    );
                  }}
                  className="text-xs font-bold text-[#0D2B55] hover:underline cursor-pointer"
                >
                  {checklistDraft.length > 0 && checklistDraft.every((it) => it.returned)
                    ? 'Uncheck all'
                    : 'Mark all returned'}
                </button>
              </div>

              {/* Dynamic Property Items List */}
              {checklistDraft.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-[#D5CEBF] rounded-lg">
                  No company property items configured in ICT Settings.
                </div>
              ) : (
                <div className="border border-[#E2DDD4] rounded-lg divide-y divide-[#F0EDE6] overflow-hidden">
                  {checklistDraft.map((item, idx) => (
                    <div
                      key={`${item.itemId || idx}-${item.name}`}
                      className={`p-3.5 transition-colors ${item.returned ? 'bg-emerald-50/40' : 'bg-white'}`}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none flex-1 min-w-[200px]">
                          <input
                            type="checkbox"
                            checked={Boolean(item.returned)}
                            onChange={() => toggleChecklistItem(idx)}
                            className="w-4 h-4 accent-[#0D2B55] rounded cursor-pointer"
                          />
                          <span className="text-xs font-bold text-[#0D2B55] w-5">{idx + 1}.</span>
                          <span className={`text-xs font-medium ${item.returned ? 'text-emerald-900' : 'text-slate-800'}`}>
                            {item.name}
                          </span>
                        </label>

                        {item.returned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                            <Check size={11} />
                            Returned
                          </span>
                        )}
                      </div>

                      <div className="mt-2 pl-7">
                        <input
                          type="text"
                          value={item.notes || ''}
                          onChange={(e) => updateChecklistNote(idx, e.target.value)}
                          placeholder="Optional note (e.g. serial no., condition, or not issued)..."
                          className="w-full bg-[#FAF8F4] border border-[#E2DDD4] rounded-md px-2.5 py-1.5 text-[11px] text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#0D2B55]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-[#8C827A]">
                Checklist items are maintained by ICT Admin in Settings. Once saved, recorded items are preserved on this case.
              </p>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActivePropertyCase(null)}
                disabled={savingProperty}
                className="px-4 py-2 bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePropertyChecklist}
                disabled={savingProperty}
                className="px-5 py-2 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {savingProperty && <Loader2 size={13} className="animate-spin" />}
                <span>Save property checklist</span>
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
