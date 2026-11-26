'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  AlertTriangle, Loader2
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

const DEFAULT_PROPERTIES = [
  {
    _id: 'mock-prop-1042',
    caseId: 'DC-1042',
    employeeName: 'Rehnio Alfons',
    jobTitle: 'Terminal Operator',
    department: 'Terminals',
    returnedCount: 0,
    totalCount: 5,
    statusText: 'Not started'
  }
];

export default function MyTeamDisciplinary() {
  const router = useRouter();
  
  const [showInfoBox, setShowInfoBox] = useState(true);
  const [showTooltip, setShowTooltip] = useState(false);
  const [cases, setCases] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCasesData = async () => {
      try {
        setLoading(true);
        const [casesRes, propRes] = await Promise.all([
          api.get('/disciplinary/my-cases').catch(() => ({ data: { data: [] } })),
          api.get('/disciplinary/properties').catch(() => ({ data: { data: [] } }))
        ]);
        
        const fetchedCases = casesRes.data?.data || [];
        const fetchedProps = propRes.data?.data || [];
        
        setCases(fetchedCases.length > 0 ? fetchedCases : DEFAULT_CASES);
        setProperties(fetchedProps.length > 0 ? fetchedProps : DEFAULT_PROPERTIES);
      } catch (e) { 
        console.error(e); 
        setCases(DEFAULT_CASES);
        setProperties(DEFAULT_PROPERTIES);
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

  // Derive Dismissed Employees dynamically into the properties array
  const derivedProperties = cases
    .filter(c => c.status === 'CLOSED' && (c.ceoDecision?.finalAction === 'Dismissal' || c.ceoDecision?.finalAction?.includes('Dismissal')))
    .map(c => ({
      _id: `derived-${c._id}`,
      caseId: c.caseId || (c._id ? `DC-${c._id.slice(-4).toUpperCase()}` : 'DC-XXXX'),
      employeeId: c.employeeId,
      employeeName: safeExtractName(c),
      jobTitle: safeExtractJobTitle(c),
      department: c.employeeId?.employmentDetails?.department || 'Terminals',
      returnedCount: 0,
      totalCount: 5,
      statusText: 'Not started'
    }));

  const existingCaseIds = new Set(properties.map(p => p.caseId));
  const uniqueDerivedProperties = derivedProperties.filter(dp => !existingCaseIds.has(dp.caseId));
  const displayProperties = properties.length > 0 ? [...properties, ...uniqueDerivedProperties] : DEFAULT_PROPERTIES;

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
                    {p.department || p.employeeId?.employmentDetails?.department || 'Terminals'}
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-medium px-2.5 py-0.5 rounded-full">
                      {p.statusText || 'Not started'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      type="button"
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
