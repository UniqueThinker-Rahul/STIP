'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Cookies from 'js-cookie';
import { Loader2 } from 'lucide-react';
import api from '../../../../../lib/api';
import { ExecPageHeader, ExecInfoCard } from '../../../../../components/ExecutiveOversightShell';

const nm = (s) => `${s.fn} ${s.ln}`.trim();

const teamName = (all, eName, s) => {
  if (!s.parent) return `${eName} (direct)`;
  const p = all.find((x) => x.id === s.parent);
  return p ? nm(p) : (s.mgr || '—');
};

const getStatusBadgeClass = (status) => {
  switch (status) {
    case 'CEO Approved':
      return 'bg-[#D1FAE5] text-[#065F46]';
    case 'With HR':
      return 'bg-[#FEF3C7] text-[#92400E]';
    case 'Submitted to CEO':
      return 'bg-[#EDE9FE] text-[#6D28D9]';
    default:
      return 'bg-[#EEF2F7] text-[#64748B]';
  }
};

export default function PortfolioAppraisals() {
  const currentCalendarYear = new Date().getFullYear();
  const currentCalendarQuarter = `Q${Math.floor(new Date().getMonth() / 3) + 1}`;

  const [loading, setLoading] = useState(true);
  const [execData, setExecData] = useState({ name: '', title: '', area: '', staff: [] });

  const [dbQuarters, setDbQuarters] = useState([]);
  const [appraisalYears, setAppraisalYears] = useState([]);
  const [filterYear, setFilterYear] = useState(String(currentCalendarYear));
  const [isManualYear, setIsManualYear] = useState(false);
  const [manualYearInput, setManualYearInput] = useState(String(currentCalendarYear));
  const [filterQ, setFilterQ] = useState(currentCalendarQuarter);
  const [expandedRow, setExpandedRow] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const userCookie = Cookies.get('stip_user');
        const cookieUser = userCookie ? JSON.parse(userCookie) : {};

        const [res, qtrRes, meRes] = await Promise.all([
          api.get('/executive/dashboard'),
          api.get('/quarters').catch(() => ({ data: { data: [] } })),
          api.get('/auth/me').catch(() => ({ data: { data: null } }))
        ]);

        const meUser = meRes.data?.data;
        const execName = meUser
          ? `${meUser.personalDetails?.firstName || ''} ${meUser.personalDetails?.lastName || ''}`.trim()
          : `${cookieUser.firstName || ''} ${cookieUser.lastName || ''}`.trim() || 'Executive Member';
        const execTitle = meUser?.employmentDetails?.jobTitle || cookieUser.jobTitle || 'Executive';
        const execArea = (meUser?.employmentDetails?.officeLocation && meUser.employmentDetails.officeLocation !== 'Unassigned'
          ? meUser.employmentDetails.officeLocation
          : meUser?.companyCode) || cookieUser.companyCode || '';

        const fetchedQuarters = qtrRes.data?.data || [];
        setDbQuarters(fetchedQuarters);

        const { allAppraisals = [], portfolioStaff = [] } = res.data?.data || {};
        const staffMap = new Map();

        const processStaffMember = (emp) => {
          if (!emp || !emp._id) return;
          if (emp.employmentDetails?.isDeleted) return;

          const empIdStr = String(emp._id);
          if (staffMap.has(empIdStr)) return;

          const first = emp.personalDetails?.firstName?.trim() || '';
          const last = emp.personalDetails?.lastName?.trim() || '';
          const middle = emp.personalDetails?.middleName?.trim() || '';
          const fullFirstName = middle ? `${first} ${middle}` : first;

          let mgrName = 'Line Manager';
          let parentId = null;

          if (emp.employmentDetails?.reportingTo) {
            const rt = emp.employmentDetails.reportingTo;
            parentId = String(rt._id || rt);
            if (rt.personalDetails) {
              mgrName = `${rt.personalDetails.firstName || ''} ${rt.personalDetails.lastName || ''}`.trim();
            }
          }

          const dept = (emp.employmentDetails?.officeLocation && emp.employmentDetails.officeLocation !== 'Unassigned'
            ? emp.employmentDetails.officeLocation
            : emp.companyCode) || 'General';

          staffMap.set(empIdStr, {
            id: empIdStr,
            fn: fullFirstName,
            ln: last,
            title: emp.employmentDetails?.jobTitle || 'Staff',
            department: dept,
            parent: parentId,
            mgr: mgrName,
            appr: {}
          });
        };

        portfolioStaff.forEach(processStaffMember);

        allAppraisals.forEach((a) => {
          if (a.employeeId && typeof a.employeeId === 'object') {
            processStaffMember(a.employeeId);
          }
        });

        const foundYears = new Set();
        let latestPeriodKey = '';

        allAppraisals.forEach((a) => {
          const emp = a.employeeId;
          const empIdStr = String(emp?._id || emp);
          if (!empIdStr || !staffMap.has(empIdStr)) return;

          const rawQ = a.period?.quarter || (typeof a.appraisalQuarter === 'object' ? a.appraisalQuarter?.name : a.appraisalQuarter) || a.quarter || 'Q1';
          const matchQ = String(rawQ).match(/Q[1-4]/i);
          const qName = matchQ ? matchQ[0].toUpperCase() : 'Q1';

          const qYear = String(a.appraisalQuarter?.year || a.reviewYear || a.period?.year || currentCalendarYear);
          foundYears.add(qYear);

          const periodKey = `${qYear}-${qName}`;
          if (!latestPeriodKey) latestPeriodKey = periodKey;

          const s = staffMap.get(empIdStr);

          let st = 'Pending';
          const wfStatus = a.workflow?.status;

          if (['APPROVED', 'APPROVED_BY_CEO', 'COMPLETED', 'ACKNOWLEDGED'].includes(wfStatus)) st = 'CEO Approved';
          else if (['SUBMITTED', 'UNDER_HR_REVIEW', 'APPROVED_BY_HR', 'SUBMITTED_TO_HR'].includes(wfStatus)) st = 'With HR';
          else if (['SUBMITTED_TO_CEO', 'WITH_CEO'].includes(wfStatus)) st = 'Submitted to CEO';

          const finalIprf = a.calculatedResults?.finalIprfScore;
          const stipAward = a.stipAward !== undefined ? a.stipAward : a.calculatedResults?.stipAwardPercentage;
          const proRata = a.calculatedResults?.proRataFactor || (emp.employmentDetails?.prorateValue ? emp.employmentDetails.prorateValue / 12 : 1.0);

          const deliveredResults = a.scores?.deliveredResults?.rating ?? a.kpiRatings?.kpi1 ?? 0;
          const behaviors = a.scores?.behaviors?.rating ?? a.kpiRatings?.kpi2 ?? 0;
          const safeWorking = a.scores?.safeWorking?.rating ?? a.kpiRatings?.kpi3 ?? 0;
          const jobCompetence = a.scores?.jobCompetence?.rating ?? a.kpiRatings?.kpi4 ?? 0;
          const dependability = a.scores?.dependability?.rating ?? a.kpiRatings?.kpi5 ?? 0;
          const adaptability = a.scores?.adaptability?.rating ?? 0;

          s.appr[periodKey] = {
            status: st,
            iprf: finalIprf,
            pro: proRata,
            award: stipAward,
            ratings: [deliveredResults, behaviors, safeWorking, jobCompetence, dependability, adaptability]
          };
        });

        setAppraisalYears(Array.from(foundYears));

        if (fetchedQuarters.length > 0) {
          const activeQ = fetchedQuarters.find((q) => !q.isLocked);
          const targetQ = activeQ || fetchedQuarters[0];
          const initY = String(targetQ.year || currentCalendarYear);
          setFilterYear(initY);
          setManualYearInput(initY);
          setFilterQ(targetQ.name || currentCalendarQuarter);
        } else if (latestPeriodKey) {
          const [y, q] = latestPeriodKey.split('-');
          setFilterYear(y);
          setManualYearInput(y);
          setFilterQ(q);
        } else {
          setFilterYear(String(currentCalendarYear));
          setManualYearInput(String(currentCalendarYear));
          setFilterQ(currentCalendarQuarter);
        }

        const finalStaff = Array.from(staffMap.values());
        setExecData({ name: execName, title: execTitle, area: execArea, staff: finalStaff });
      } catch (error) {
        console.error('Error fetching appraisals:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [currentCalendarYear, currentCalendarQuarter]);

  const effectiveYear = useMemo(() => {
    if (isManualYear) {
      const cleaned = String(manualYearInput || '').trim();
      return cleaned || String(currentCalendarYear);
    }
    return filterYear || String(currentCalendarYear);
  }, [isManualYear, manualYearInput, filterYear, currentCalendarYear]);

  const yearOptions = useMemo(() => {
    const years = new Set([
      String(currentCalendarYear - 2),
      String(currentCalendarYear - 1),
      String(currentCalendarYear),
      String(currentCalendarYear + 1),
      ...dbQuarters.map((q) => String(q.year)).filter(Boolean),
      ...appraisalYears
    ]);
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [dbQuarters, appraisalYears, currentCalendarYear]);

  const quarterOptions = useMemo(() => {
    const base = ['Q1', 'Q2', 'Q3', 'Q4'];
    const dbNames = dbQuarters
      .filter((q) => String(q.year) === String(effectiveYear))
      .map((q) => q.name)
      .filter(Boolean);
    return Array.from(new Set([...base, ...dbNames])).sort();
  }, [dbQuarters, effectiveYear]);

  const currentPeriodKey = `${effectiveYear}-${filterQ}`;

  const sortedStaff = useMemo(() => {
    return [...execData.staff].sort((a, b) => nm(a).localeCompare(nm(b)));
  }, [execData.staff]);

  const metrics = useMemo(() => {
    let ceoApproved = 0;
    let inProgress = 0;
    let pending = 0;

    sortedStaff.forEach((s) => {
      const st = s.appr[currentPeriodKey]?.status || 'Pending';
      if (st === 'CEO Approved') ceoApproved++;
      else if (st === 'With HR' || st === 'Submitted to CEO') inProgress++;
      else pending++;
    });

    return {
      total: sortedStaff.length,
      ceoApproved,
      inProgress,
      pending,
      notApproved: sortedStaff.length - ceoApproved
    };
  }, [sortedStaff, currentPeriodKey]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  const scopeLabel = execData.area
    ? `${execData.title || 'Executive'} — ${execData.area}`
    : `${execData.name || 'Executive'}’s portfolio`;

  return (
    <div className="max-w-[1120px] mx-auto p-[24px_22px_70px] font-sans text-[#2D2A26]">
      {/* Header Row with Dynamic Quarter & Year Filter (including Manual Year Entry) */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <ExecPageHeader
          title="Portfolio Appraisals"
          tooltip="Appraisal status of your portfolio staff by quarter. Read-only oversight."
          subtitle={`${filterQ} ${effectiveYear} · appraisal status across ${scopeLabel}`}
        />

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <select
            aria-label="Select Quarter"
            value={filterQ}
            onChange={(e) => {
              setFilterQ(e.target.value);
              setExpandedRow(null);
            }}
            className="font-inherit text-[12.5px] font-semibold text-[#0D2B55] border-[1.5px] border-[#E4E0D8] rounded-[8px] px-3 py-1.5 bg-white outline-none focus:border-[#0D2B55] cursor-pointer shadow-2xs"
          >
            {quarterOptions.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Year"
            value={isManualYear ? 'MANUAL' : filterYear}
            onChange={(e) => {
              const val = e.target.value;
              setExpandedRow(null);
              if (val === 'MANUAL') {
                setIsManualYear(true);
                setManualYearInput(filterYear || String(currentCalendarYear));
              } else {
                setIsManualYear(false);
                setFilterYear(val);
              }
            }}
            className="font-inherit text-[12.5px] font-semibold text-[#0D2B55] border-[1.5px] border-[#E4E0D8] rounded-[8px] px-3 py-1.5 bg-white outline-none focus:border-[#0D2B55] cursor-pointer shadow-2xs"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}{y === String(currentCalendarYear) ? ' (Current)' : ''}
              </option>
            ))}
            <option value="MANUAL">Manual Entry</option>
          </select>

          {isManualYear && (
            <input
              type="number"
              min="2000"
              max="2100"
              aria-label="Enter Year Manually"
              placeholder={String(currentCalendarYear)}
              value={manualYearInput}
              onChange={(e) => {
                setManualYearInput(e.target.value);
                setExpandedRow(null);
              }}
              className="font-inherit text-[12.5px] font-semibold text-[#0D2B55] border-[1.5px] border-[#0D2B55] rounded-[8px] px-2.5 py-1.5 bg-white outline-none w-[92px] shadow-2xs"
            />
          )}
        </div>
      </div>

      {/* How Portfolio Appraisals works */}
      <ExecInfoCard
        heading="How Portfolio Appraisals works"
        bullets={[
          'The appraisal status of every employee in your portfolio, by quarter — Pending, Submitted to CEO, With HR, or CEO Approved.',
          'Lets you see at a glance who still needs a completed appraisal this quarter.',
          'Appraisal data comes from the STIP system; this is a read-only oversight view.'
        ]}
      />

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {[
          { label: 'STAFF IN PORTFOLIO', value: metrics.total, color: '#0F766E' },
          { label: 'CEO APPROVED', value: metrics.ceoApproved, color: '#0F7A52' },
          { label: 'IN PROGRESS', value: metrics.inProgress, color: '#B45309' },
          { label: 'PENDING', value: metrics.pending, color: '#B91C1C' }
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

      {/* Appraisal Status Table Card */}
      <div className="bg-white border border-[#E4E0D8] rounded-[13px] overflow-hidden shadow-2xs">
        <div className="px-5 py-3.5 border-b border-[#E4E0D8] bg-white">
          <h3 className="text-[14px] font-bold text-[#0D2B55] m-0 leading-tight">
            Appraisal status &mdash; {filterQ} {effectiveYear}
          </h3>
          <div className="text-[11px] text-[#667085] mt-0.5">
            Every employee in your portfolio
          </div>
        </div>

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
                  DEPARTMENT
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                  SUPERVISOR
                </th>
                <th className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#C9A84C] text-left px-5 py-2.5">
                  APPRAISAL STATUS
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedStaff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[#667085]">
                    No staff members assigned to your portfolio.
                  </td>
                </tr>
              ) : (
                sortedStaff.map((s) => {
                  const a = s.appr[currentPeriodKey];
                  const statusText = a ? a.status : 'Pending';
                  const isExpanded = expandedRow === s.id;

                  return (
                    <React.Fragment key={s.id}>
                      <tr
                        onClick={() => setExpandedRow(isExpanded ? null : s.id)}
                        className={`cursor-pointer border-b border-[#F0EEE8] last:border-b-0 transition-colors ${
                          isExpanded ? 'bg-[#F9F8F5]' : 'hover:bg-[#FBFAF7]'
                        }`}
                      >
                        <td className="px-5 py-3 text-[12.5px] font-bold text-[#0D2B55]">
                          {nm(s)}
                        </td>
                        <td className="px-5 py-3 text-[12.5px] text-[#4B5563]">
                          {s.title}
                        </td>
                        <td className="px-5 py-3 text-[12.5px] text-[#4B5563]">
                          {s.department}
                        </td>
                        <td className="px-5 py-3 text-[12.5px] text-[#4B5563]">
                          {teamName(execData.staff, execData.name, s)}
                        </td>
                        <td className="px-5 py-3 text-[12px]">
                          <span
                            className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${getStatusBadgeClass(
                              statusText
                            )}`}
                          >
                            {statusText}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={5} className="p-0 border-b border-[#E4E0D8] bg-[#F9F8F5]">
                            <div className="p-[18px_22px] shadow-[inset_0_4px_6px_-6px_rgba(0,0,0,0.05)]">
                              {a && a.status !== 'Pending' ? (
                                <div className="bg-white border border-[#E4E0D8] rounded-[10px] p-4 shadow-2xs">
                                  <div className="flex justify-between items-center mb-3 pb-3 border-b border-[#E4E0D8]/70">
                                    <div className="text-[12.5px] font-bold text-[#0D2B55]">
                                      Individual Performance Rating Factor (IPRF) &mdash; {filterQ} {effectiveYear}
                                    </div>
                                    <div className="text-[18px] font-extrabold text-[#0D2B55]">
                                      {a.iprf !== undefined && a.iprf !== null ? Number(a.iprf).toFixed(2) : '—'}
                                    </div>
                                  </div>

                                  {a.ratings && (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mb-3">
                                      {[
                                        { l: 'Expected Results', v: a.ratings[0] },
                                        { l: 'Initiative/Behaviors', v: a.ratings[1] },
                                        { l: 'Safe Working', v: a.ratings[2] },
                                        { l: 'Job Competence', v: a.ratings[3] },
                                        { l: 'Dependability', v: a.ratings[4] },
                                        { l: 'Adaptability', v: a.ratings[5] }
                                      ].map((item, idx) => (
                                        <div
                                          key={idx}
                                          className="text-center bg-[#FBFAF7] border border-[#E4E0D8] rounded-[6px] p-2"
                                        >
                                          <div className="text-[10px] font-bold text-[#667085] uppercase mb-1 truncate">
                                            {item.l}
                                          </div>
                                          <div
                                            className={`text-[13px] font-extrabold ${
                                              item.v === 0 ? 'text-[#991B1B]' : 'text-[#0D2B55]'
                                            }`}
                                          >
                                            {item.v !== undefined ? Number(item.v).toFixed(1) : '—'}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  <div className="flex items-center justify-between pt-2 border-t border-[#E4E0D8]/70 text-[12px]">
                                    <div>
                                      <span className="font-bold text-[#667085] uppercase mr-2">Pro-Rata:</span>
                                      <span className="font-bold text-[#0D2B55]">
                                        {a.pro !== undefined && a.pro !== null ? Number(a.pro).toFixed(3) : '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="font-bold text-[#667085] uppercase mr-2">STIP Award:</span>
                                      <span className="font-extrabold text-[#0F7A52]">
                                        {a.award !== undefined && a.award !== null ? `${Number(a.award).toFixed(2)}%` : '—'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="p-4 bg-white border border-dashed border-[#E4E0D8] rounded-[10px] text-center text-[12.5px] text-[#667085]">
                                  No appraisal data submitted for {filterQ} {effectiveYear} yet.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Notice Banner */}
      {metrics.total > 0 && (
        metrics.notApproved > 0 ? (
          <div className="mt-4 bg-[#FEF3C7]/70 border border-[#FDE68A] text-[#92400E] rounded-[10px] px-4 py-2.5 text-[12px] font-medium">
            {metrics.notApproved} staff member{metrics.notApproved === 1 ? '' : 's'} in your portfolio {metrics.notApproved === 1 ? 'does' : 'do'} not yet have a CEO-approved appraisal for {filterQ} {effectiveYear}.
          </div>
        ) : (
          <div className="mt-4 bg-[#D1FAE5]/70 border border-[#A7F3D0] text-[#065F46] rounded-[10px] px-4 py-2.5 text-[12px] font-medium">
            All {metrics.total} staff members in your portfolio have a CEO-approved appraisal for {filterQ} {effectiveYear}.
          </div>
        )
      )}
    </div>
  );
}
