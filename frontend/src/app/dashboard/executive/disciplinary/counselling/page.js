'use client';

import React, { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import api from '../../../../../lib/api';
import { ExecPageHeader, ExecInfoCard, formatExecDate } from '../../../../../components/ExecutiveOversightShell';

export default function ExecutivePortfolioCounsellingPage() {
  const [loading, setLoading] = useState(true);
  const [oversight, setOversight] = useState({
    executive: { name: 'Executive Member', title: 'Executive', area: '' },
    counsellings: []
  });

  useEffect(() => {
    const loadCounsellings = async () => {
      try {
        setLoading(true);
        const res = await api.get('/executive/portfolio-oversight');
        const payload = res.data?.data || {};
        setOversight({
          executive: payload.executive || { name: 'Executive Member', title: 'Executive', area: '' },
          counsellings: Array.isArray(payload.counsellings) ? payload.counsellings : []
        });
      } catch (error) {
        console.error('Failed to load portfolio counselling records:', error);
      } finally {
        setLoading(false);
      }
    };
    loadCounsellings();
  }, []);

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
        title="Portfolio Counselling"
        tooltip="Informal counselling records for your portfolio staff. Read-only oversight."
        subtitle={`Informal counselling across ${scopeLabel} — oversight`}
      />

      <ExecInfoCard
        heading="How Portfolio Counselling works"
        bullets={[
          'The informal counselling records for employees in your portfolio, before formal cases.',
          'Lets you see that line managers are addressing issues early, and which ones escalated.',
          'Read-only oversight view.'
        ]}
      />

      {oversight.counsellings.length === 0 ? (
        <div className="bg-white border border-[#E4E0D8] rounded-[13px] py-10 px-6 text-center text-[12.5px] text-[#667085] shadow-2xs">
          No counselling records.
        </div>
      ) : (
        <div className="bg-white border border-[#E4E0D8] rounded-[13px] overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-[#0D2B55]">
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    REF
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    EMPLOYEE
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    DEPT
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    ISSUE &amp; OUTCOME
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    LOGGED BY / DATE
                  </th>
                  <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-4 py-2.5">
                    STATUS
                  </th>
                </tr>
              </thead>
              <tbody>
                {oversight.counsellings.map((rec) => (
                  <tr key={rec._id} className="border-b border-[#F0EEE8] last:border-b-0 hover:bg-[#FBFAF7] transition-colors align-top">
                    <td className="px-4 py-3 text-[12.5px] font-bold text-[#0D2B55] whitespace-nowrap">
                      {rec.refCode}
                    </td>
                    <td className="px-4 py-3 text-[12.5px]">
                      <div className="font-bold text-[#0D2B55]">{rec.employeeName}</div>
                      <div className="text-[11px] text-[#6B7280]">{rec.designation}</div>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#374151]">
                      {rec.department}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#374151] max-w-[360px]">
                      <div className="font-medium text-[#0D2B55]">{rec.issue}</div>
                      {rec.discussed && (
                        <div className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-2">{rec.discussed}</div>
                      )}
                      {rec.outcome && (
                        <div className="text-[11px] text-[#4B5563] mt-0.5">Outcome: {rec.outcome}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#374151] whitespace-nowrap">
                      <div className="font-medium text-[#0D2B55]">{rec.raisedByName}</div>
                      <div className="text-[11px] text-[#6B7280]">{formatExecDate(rec.date)}</div>
                    </td>
                    <td className="px-4 py-3 text-[12px] whitespace-nowrap">
                      {rec.isEscalated ? (
                        <span className="inline-block bg-[#FEE2E2] text-[#DC2626] px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                          Escalated {rec.escalatedCaseId ? `· ${rec.escalatedCaseId}` : ''}
                        </span>
                      ) : (
                        <span className="inline-block bg-[#D1FAE5] text-[#065F46] px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                          Informal counselling
                        </span>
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
