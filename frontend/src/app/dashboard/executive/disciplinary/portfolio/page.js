'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import api from '../../../../../lib/api';
import { ExecPageHeader, ExecInfoCard } from '../../../../../components/ExecutiveOversightShell';

export default function ExecutivePortfolioPage() {
  const [loading, setLoading] = useState(true);
  const [oversight, setOversight] = useState({
    executive: { name: 'Executive Member', title: 'Executive', area: '' },
    staff: [],
    cases: []
  });

  useEffect(() => {
    const loadOversight = async () => {
      try {
        setLoading(true);
        const res = await api.get('/executive/portfolio-oversight');
        const payload = res.data?.data || {};
        setOversight({
          executive: payload.executive || { name: 'Executive Member', title: 'Executive', area: '' },
          staff: Array.isArray(payload.staff) ? payload.staff : [],
          cases: Array.isArray(payload.cases) ? payload.cases : []
        });
      } catch (error) {
        console.error('Failed to load executive portfolio data:', error);
      } finally {
        setLoading(false);
      }
    };
    loadOversight();
  }, []);

  const { sortedStaff, metrics } = useMemo(() => {
    const depts = new Set(oversight.staff.map((emp) => emp.department || 'General'));
    const orderedStaff = [...oversight.staff].sort((a, b) => a.fullName.localeCompare(b.fullName));
    const openCasesCount = oversight.cases.filter((c) => !c.isClosed).length;

    return {
      sortedStaff: orderedStaff,
      metrics: {
        staffCount: oversight.staff.length,
        deptCount: depts.size,
        totalCases: oversight.cases.length,
        openCases: openCasesCount
      }
    };
  }, [oversight]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  const execSubtitle = [
    oversight.executive?.name || 'Executive Member',
    oversight.executive?.title
      ? `${oversight.executive.title}${oversight.executive?.area ? ` — ${oversight.executive.area}` : ''}`
      : oversight.executive?.area || ''
  ].filter(Boolean).join(' · ');

  return (
    <div className="max-w-[1120px] mx-auto p-[24px_22px_70px] font-sans text-[#2D2A26]">
      <ExecPageHeader
        title="My Portfolio"
        tooltip="The staff in your portfolio, grouped by department, with open-case counts."
        subtitle={execSubtitle}
      />

      <ExecInfoCard
        heading="How My Portfolio works"
        bullets={[
          'Your portfolio is the set of departments under you. It lists the line managers and staff you oversee, from the HR structure.',
          'Structure: Staff → Line Manager → Executive Member (you). You see the disciplinary standing of everyone in your portfolio.',
          'This is a read-only oversight view — you monitor, HR and the CEO act.'
        ]}
      />

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        {[
          { label: 'STAFF IN PORTFOLIO', value: metrics.staffCount, color: '#0F766E' },
          { label: 'DEPARTMENTS', value: metrics.deptCount, color: '#1D4ED8' },
          { label: 'TOTAL CASES', value: metrics.totalCases, color: '#B45309' },
          { label: 'OPEN CASES', value: metrics.openCases, color: '#B91C1C' }
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white border border-[#E4E0D8] rounded-[12px] p-[18px_20px] shadow-2xs"
          >
            <div className="text-[28px] font-bold leading-none mb-2" style={{ color: card.color }}>
              {card.value}
            </div>
            <div className="text-[10px] font-bold text-[#667085] uppercase tracking-[0.06em]">
              {card.label}
            </div>
          </div>
        ))}
      </div>

      {/* Hierarchy Structure Banner */}
      <div className="bg-[#CCFBF1]/60 border border-[#99F6E4] text-[#0F766E] rounded-[10px] px-4 py-2.5 text-[12px] font-medium mb-6">
        Structure: Staff &rarr; Line Manager &rarr; Executive Member (you). You see the disciplinary standing of everyone below.
      </div>

      {/* Unified Portfolio Table */}
      {sortedStaff.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] rounded-[13px] p-10 text-center text-[13px] text-[#667085] shadow-2xs">
          No staff members are currently assigned to your portfolio.
        </div>
      ) : (
        <div className="bg-white border border-[#E4E0D8] rounded-[13px] overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#0D2B55]">
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                    NAME
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                    TITLE
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                    SUPERVISOR
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                    OPEN CASES
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedStaff.map((s) => (
                  <tr key={s.id} className="border-b border-[#F0EEE8] last:border-b-0 hover:bg-[#FBFAF7] transition-colors">
                    <td className="px-5 py-3 text-[12.5px] font-bold text-[#0D2B55]">
                      {s.fullName}
                    </td>
                    <td className="px-5 py-3 text-[12.5px] text-[#4B5563]">
                      {s.title || '—'}
                    </td>
                    <td className="px-5 py-3 text-[12.5px] text-[#4B5563]">
                      {s.supervisorName || '—'}
                    </td>
                    <td className="px-5 py-3 text-[12px]">
                      {s.openCasesCount > 0 ? (
                        <span className="inline-block bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                          {s.openCasesCount} open
                        </span>
                      ) : (
                        <span className="text-[#6B7280] text-[12px]">Clear</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
