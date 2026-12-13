'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import api from '../../../../../lib/api';
import {
  ExecPageHeader,
  ExecInfoCard,
  getActionChipClass,
  getStatusChipClass
} from '../../../../../components/ExecutiveOversightShell';

export default function ExecutivePortfolioDisciplinePage() {
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All statuses');
  const [oversight, setOversight] = useState({
    executive: { name: 'Executive Member', title: 'Executive', area: '' },
    cases: []
  });

  useEffect(() => {
    const loadDisciplineCases = async () => {
      try {
        setLoading(true);
        const res = await api.get('/executive/portfolio-oversight');
        const payload = res.data?.data || {};
        setOversight({
          executive: payload.executive || { name: 'Executive Member', title: 'Executive', area: '' },
          cases: Array.isArray(payload.cases) ? payload.cases : []
        });
      } catch (error) {
        console.error('Failed to load portfolio discipline cases:', error);
      } finally {
        setLoading(false);
      }
    };
    loadDisciplineCases();
  }, []);

  const metrics = useMemo(() => {
    const open = oversight.cases.filter((c) => !c.isClosed).length;
    const closed = oversight.cases.filter((c) => c.isClosed).length;
    const dismissals = oversight.cases.filter((c) => c.isDismissal).length;
    return { open, closed, dismissals };
  }, [oversight.cases]);

  const filteredCases = useMemo(() => {
    if (statusFilter === 'All statuses') return oversight.cases;
    if (statusFilter === 'Open') return oversight.cases.filter((c) => !c.isClosed);
    if (statusFilter === 'Closed') return oversight.cases.filter((c) => c.isClosed);
    if (statusFilter === 'Dismissals') return oversight.cases.filter((c) => c.isDismissal);
    return oversight.cases.filter((c) => c.statusLabel === statusFilter);
  }, [oversight.cases, statusFilter]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  const scopeLabel = oversight.executive?.area
    ? `${oversight.executive.title || 'Executive'} — ${oversight.executive.area}`
    : `${oversight.executive?.name || 'Executive'}’s portfolio`;

  return (
    <div className="max-w-[1120px] mx-auto p-[24px_22px_70px] font-sans text-[#2D2A26]">
      <ExecPageHeader
        title="Portfolio Discipline"
        tooltip="Every disciplinary case for your portfolio staff. Read-only oversight."
        subtitle={`Disciplinary standing across ${scopeLabel} — oversight only`}
      />

      <ExecInfoCard
        heading="How Portfolio Discipline works"
        bullets={[
          'Every disciplinary case for employees in your portfolio departments — live from the shared case data.',
          'Filter by status to see open, awaiting-response, under-appeal or closed cases across your teams.',
          'You cannot edit cases here; this view is for oversight and reporting up the chain.'
        ]}
      />

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[760px] mb-4">
        {[
          { label: 'OPEN', value: metrics.open, color: '#1D4ED8' },
          { label: 'CLOSED', value: metrics.closed, color: '#0F7A52' },
          { label: 'DISMISSALS', value: metrics.dismissals, color: '#B91C1C' }
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white border border-[#E4E0D8] rounded-[12px] p-[18px_20px] shadow-2xs"
          >
            <div className="text-[28px] font-bold leading-none mb-2" style={{ color: stat.color }}>
              {stat.value}
            </div>
            <div className="text-[10px] font-bold text-[#667085] uppercase tracking-[0.06em]">
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Status Filter */}
      <div className="mb-4">
        <select
          aria-label="Filter cases by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="font-inherit text-[12.5px] font-semibold text-[#0D2B55] border-[1.5px] border-[#E4E0D8] rounded-[8px] px-3 py-2 bg-white outline-none focus:border-[#0D2B55] cursor-pointer min-w-[210px]"
        >
          <option value="All statuses">All statuses</option>
          <option value="Open">Open</option>
          <option value="With HR">With HR</option>
          <option value="Awaiting Response">Awaiting Response</option>
          <option value="With SMT">With SMT</option>
          <option value="With CEO">With CEO</option>
          <option value="Closed">Closed</option>
          <option value="Dismissals">Dismissals</option>
        </select>
      </div>

      {/* Cases Table */}
      <div className="bg-white border border-[#E4E0D8] rounded-[13px] overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-[#0D2B55]">
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  CASE
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  EMPLOYEE
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  DEPT
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  OFFENCE
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  OCC.
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-center px-4 py-2.5">
                  ACTION
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                  STATUS
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[13px] text-[#667085]">
                    No disciplinary cases found matching the selected filter.
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => (
                  <tr
                    key={c._id}
                    className="border-b border-[#F0EEE8] last:border-b-0 hover:bg-[#FBFAF7] transition-colors align-top"
                  >
                    <td className="px-4 py-3 text-[12.5px] font-bold text-[#0D2B55] whitespace-nowrap">
                      {c.caseCode}
                    </td>
                    <td className="px-4 py-3 text-[12.5px]">
                      <div className="font-bold text-[#0D2B55]">{c.employeeName}</div>
                      <div className="text-[11px] text-[#6B7280]">{c.designation}</div>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#374151] whitespace-nowrap">
                      {c.department}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#111827] max-w-[340px]">
                      <span>{c.offenceTitle}</span>
                      {c.offenceCategory && (
                        <span className="text-[11px] text-[#9CA3AF] ml-1.5">{c.offenceCategory}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#374151] whitespace-nowrap">
                      {c.occurrence || '1st'}
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      {c.actionCode ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold ${getActionChipClass(c.actionCode)}`}
                        >
                          {c.actionCode}
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#9CA3AF]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12px]">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${getStatusChipClass(c.effectiveStatus)}`}
                      >
                        {c.statusLabel}
                      </span>
                      {c.statusNote && (
                        <div className="text-[11px] text-[#6B7280] mt-1 leading-snug max-w-[200px]">
                          {c.statusNote}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
