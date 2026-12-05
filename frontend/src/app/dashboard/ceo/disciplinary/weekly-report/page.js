"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import api from '../../../../../lib/api';

const OFFENCE_CATEGORY_MAP = [
    { keywords: ['tardiness', 'absence', 'awol', 'abandonment', 'leaving assigned job'], category: 'Attendance' },
    { keywords: ['loafing', 'workmanship', 'instructions', 'sleeping', 'equipment'], category: 'Performance' },
    { keywords: ['traffic', 'safety', 'smoking', 'explosives', 'injuring', 'injury'], category: 'Safety' },
    { keywords: ['abuse', 'fraternisation', 'insubordination', 'intoxicants', 'gambling', 'indebtedness', 'property', 'vehicle', 'borrowing', 'soliciting', 'selling', 'off duty'], category: 'Conduct' },
    { keywords: ['conflict of interest', 'confidential', 'pii'], category: 'Conflict of Interest' },
    { keywords: ['theft', 'falsifying', 'falsification', 'forging', 'gifts', 'black-market', 'bribes', 'testify', 'security directives'], category: 'Integrity' }
];

const getOffenceCategory = (offenceText = '') => {
    const lower = String(offenceText || '').toLowerCase();
    for (const item of OFFENCE_CATEGORY_MAP) {
        if (item.keywords.some((kw) => lower.includes(kw))) {
            return item.category;
        }
    }
    return 'Conduct';
};

const extractActionCode = (rawAction = '') => {
    const trimmed = String(rawAction || '').trim();
    if (!trimmed) return 'R';
    const match = trimmed.match(/^(S20|S10|S3|A|R|D)\b/i);
    if (match) return match[1].toUpperCase();
    const lower = trimmed.toLowerCase();
    if (lower.includes('admonishment') || lower.includes('verbal')) return 'A';
    if (lower.includes('written')) return 'R';
    if (lower.includes('3-day')) return 'S3';
    if (lower.includes('10-day')) return 'S10';
    if (lower.includes('20-day')) return 'S20';
    if (lower.includes('dismissal')) return 'D';
    return trimmed;
};

const isDismissalAction = (caseItem) => {
    const candidates = [
        caseItem?.finalAction,
        caseItem?.smtRecommendation?.action,
        caseItem?.hrRecommendedAction,
        ...(Array.isArray(caseItem?.offences) ? caseItem.offences.map((o) => o?.action) : [])
    ];
    return candidates.some((val) => {
        const code = extractActionCode(val);
        return code === 'D' || String(val || '').toLowerCase().includes('dismissal');
    });
};

const getEmployeeName = (caseItem) => {
    const emp = caseItem?.employeeId;
    if (!emp) return 'Unknown Employee';
    const fullName = `${emp?.personalDetails?.firstName || ''} ${emp?.personalDetails?.lastName || ''}`.trim();
    return fullName || emp?.name || 'Unknown Employee';
};

const getActionBadgeStyle = (code) => {
    if (code === 'D') {
        return 'bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA]';
    }
    if (code === 'S10' || code === 'S20') {
        return 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]';
    }
    return 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
};

const getOpenStatusMeta = (caseItem) => {
    const status = String(caseItem?.status || '').toUpperCase();
    const wf = String(caseItem?.hrWorkflowStatus || '').toUpperCase();

    if (status === 'DRAFT') {
        return { label: 'Draft', className: 'bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB]' };
    }
    if (wf === 'AWAITING_RESPONSE') {
        return { label: 'Awaiting Response', className: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]' };
    }
    if (wf === 'WITH_SMT') {
        return { label: 'With SMT', className: 'bg-[#EDE9FE] text-[#5B21B6] border border-[#DDD6FE]' };
    }
    if (wf === 'WITH_CEO') {
        return { label: 'With CEO', className: 'bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE]' };
    }
    if (wf === 'DECISION_READY' || wf === 'INVESTIGATION_COMPLETE') {
        return { label: 'Awaiting Decision', className: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' };
    }
    return { label: 'With HR', className: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]' };
};

const getClosedSubNote = (caseItem) => {
    const note = String(caseItem?.ceoNote || '').trim();
    if (note) return note;

    const finalAction = String(caseItem?.finalAction || '').trim();
    if (finalAction) {
        const code = extractActionCode(finalAction);
        if (code === 'D') return 'Dismissal recorded';
        return `${finalAction} recorded`;
    }

    const lastAudit = Array.isArray(caseItem?.auditTrail) && caseItem.auditTrail.length > 0
        ? caseItem.auditTrail[caseItem.auditTrail.length - 1]
        : null;
    if (lastAudit?.action) return lastAudit.action;

    return 'Case closed';
};

export default function WeeklyReport() {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [cases, setCases] = useState([]);
    const [showInfo, setShowInfo] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    const loadWeeklyReportData = async (isManualRefresh = false) => {
        try {
            if (isManualRefresh) setRefreshing(true);
            else setLoading(true);
            setErrorMsg('');

            let records = [];
            try {
                const res = await api.get('/disciplinary/all-cases');
                records = Array.isArray(res.data?.data) ? res.data.data : [];
            } catch (primaryErr) {
                const fallbackRes = await api.get('/disciplinary/hr-queue');
                records = Array.isArray(fallbackRes.data?.data) ? fallbackRes.data.data : [];
            }

            setCases(records);
        } catch (err) {
            console.error('Failed to load CEO Weekly Report:', err);
            setCases([]);
            setErrorMsg('Unable to load live disciplinary activity.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadWeeklyReportData(false);
    }, []);

    const { openCases, closedCases, openCount, closedCount, dismissalsCount } = useMemo(() => {
        const all = Array.isArray(cases) ? cases : [];
        const closed = all.filter(
            (c) => String(c?.status || '').toUpperCase() === 'CLOSED' || String(c?.hrWorkflowStatus || '').toUpperCase() === 'CLOSED'
        );
        const open = all.filter(
            (c) => String(c?.status || '').toUpperCase() !== 'CLOSED' && String(c?.hrWorkflowStatus || '').toUpperCase() !== 'CLOSED'
        );
        const dismissals = all.filter((c) => isDismissalAction(c)).length;

        const sortedClosed = [...closed].sort((a, b) => {
            const dateA = new Date(a?.ceoDecisionAt || a?.updatedAt || a?.createdAt || 0).getTime();
            const dateB = new Date(b?.ceoDecisionAt || b?.updatedAt || b?.createdAt || 0).getTime();
            return dateB - dateA;
        });

        return {
            openCases: open,
            closedCases: sortedClosed,
            openCount: open.length,
            closedCount: closed.length,
            dismissalsCount: dismissals
        };
    }, [cases]);

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
                <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#FAF8F4] p-5 lg:p-6 font-sans text-xs text-[#2D2A26]">
            {/* Header */}
            <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-[22px] font-semibold text-[#0D2B55] tracking-tight">
                        Weekly Report
                    </h1>
                    <p className="text-[12px] text-[#7C746C] mt-0.5">
                        Summary of disciplinary activity for executive review
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => loadWeeklyReportData(true)}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 bg-white border border-[#E2DDD4] hover:bg-[#F5F2EB] text-[#0D2B55] text-[11px] font-medium px-3 py-1.5 rounded-lg shadow-2xs transition-colors disabled:opacity-60"
                >
                    <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                    Refresh
                </button>
            </div>

            {/* How the CEO Report works Info Banner */}
            {showInfo ? (
                <div className="bg-white border border-[#E2DDD4] border-l-4 border-l-[#0D2B55] rounded-xl px-4 py-3.5 mb-5 shadow-2xs">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <span className="w-4 h-4 rounded-full bg-[#3B82F6] text-white text-[10px] font-semibold flex items-center justify-center">
                                i
                            </span>
                            <h2 className="font-semibold text-[#0D2B55] text-[13px] tracking-tight">
                                How the CEO Report works
                            </h2>
                            <span className="bg-[#E0E7FF] text-[#1E3A8A] text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">
                                CEO
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowInfo(false)}
                            className="text-[11px] font-medium text-[#7C746C] hover:text-[#0D2B55] transition-colors"
                        >
                            Hide
                        </button>
                    </div>
                    <ul className="text-[12px] text-[#4A453E] space-y-1 list-disc pl-5 ml-1 leading-relaxed">
                        <li>A weekly summary of all disciplinary activity for the CEO&apos;s Toolbox meeting &mdash; confirming conduct is managed fairly and consistently across every department.</li>
                        <li>Shows open and recently closed cases, cases under appeal, and any dismissals.</li>
                        <li>The CEO (or an independent tribunal of peers) is the final arbiter on any appeal &mdash; that decision is final.</li>
                    </ul>
                </div>
            ) : (
                <div className="bg-white border border-[#E2DDD4] border-l-4 border-l-[#0D2B55] rounded-xl px-4 py-2.5 mb-5 flex items-center justify-between shadow-2xs">
                    <div className="flex items-center gap-2">
                        <span className="w-4 h-4 rounded-full bg-[#3B82F6] text-white text-[10px] font-semibold flex items-center justify-center">
                            i
                        </span>
                        <h2 className="font-semibold text-[#0D2B55] text-[13px] tracking-tight">
                            How the CEO Report works
                        </h2>
                        <span className="bg-[#E0E7FF] text-[#1E3A8A] text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider">
                            CEO
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowInfo(true)}
                        className="text-[11px] font-medium text-[#7C746C] hover:text-[#0D2B55] transition-colors"
                    >
                        Show
                    </button>
                </div>
            )}

            {errorMsg && (
                <div className="bg-[#FFF5F5] border border-[#FECACA] text-[#B91C1C] rounded-xl px-4 py-2.5 mb-4 text-xs">
                    {errorMsg}
                </div>
            )}

            {/* KPI Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C746C]">
                        OPEN
                    </div>
                    <div className="text-[22px] font-semibold text-[#0D2B55] mt-1">
                        {openCount}
                    </div>
                </div>

                <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C746C]">
                        CLOSED
                    </div>
                    <div className="text-[22px] font-semibold text-[#0D2B55] mt-1">
                        {closedCount}
                    </div>
                </div>

                <div className="bg-white border border-[#E2DDD4] rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C746C]">
                        DISMISSALS
                    </div>
                    <div className="text-[22px] font-semibold text-[#DC2626] mt-1">
                        {dismissalsCount}
                    </div>
                </div>
            </div>

            {/* Open Cases Section */}
            <div className="mb-6">
                <h2 className="text-[14px] font-semibold text-[#0D2B55] mb-2.5">
                    Open cases
                </h2>
                <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-2xs overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-semibold uppercase tracking-wider select-none">
                            <tr>
                                <th className="px-4 py-3 rounded-tl-xl w-[110px]">CASE</th>
                                <th className="px-4 py-3 w-[180px]">EMPLOYEE</th>
                                <th className="px-4 py-3">OFFENCE</th>
                                <th className="px-4 py-3 w-[100px]">ACTION</th>
                                <th className="px-4 py-3 rounded-tr-xl w-[160px]">STATUS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0EDE6]">
                            {openCases.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-6 text-center text-[#7C746C]">
                                        No open disciplinary cases.
                                    </td>
                                </tr>
                            ) : (
                                openCases.map((c) => {
                                    const caseCode = c?.caseId || `DC-${String(c?._id || '').slice(-4).toUpperCase()}`;
                                    const empName = getEmployeeName(c);
                                    const offenceText = c?.offences?.[0]?.offence || 'Offence details pending';
                                    const category = getOffenceCategory(offenceText);
                                    const actionCode = extractActionCode(c?.finalAction || c?.offences?.[0]?.action);
                                    const statusMeta = getOpenStatusMeta(c);

                                    return (
                                        <tr key={c._id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                            <td className="px-4 py-3 font-semibold text-[#0D2B55] whitespace-nowrap align-top">
                                                {caseCode}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-[#2D2A26] whitespace-nowrap align-top">
                                                {empName}
                                            </td>
                                            <td className="px-4 py-3 text-[#2D2A26] align-top">
                                                <span>{offenceText}</span>
                                                <span className="text-[11px] text-[#9E978E] ml-2">
                                                    {category}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap align-top">
                                                <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${getActionBadgeStyle(actionCode)}`}>
                                                    {actionCode}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap align-top">
                                                <span className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full ${statusMeta.className}`}>
                                                    {statusMeta.label}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Recently Closed Section */}
            <div>
                <h2 className="text-[14px] font-semibold text-[#0D2B55] mb-2.5">
                    Recently closed
                </h2>
                <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-2xs overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-semibold uppercase tracking-wider select-none">
                            <tr>
                                <th className="px-4 py-3 rounded-tl-xl w-[110px]">CASE</th>
                                <th className="px-4 py-3 w-[180px]">EMPLOYEE</th>
                                <th className="px-4 py-3">OFFENCE</th>
                                <th className="px-4 py-3 w-[100px]">ACTION</th>
                                <th className="px-4 py-3 rounded-tr-xl w-[220px]">STATUS</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0EDE6]">
                            {closedCases.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-6 text-center text-[#7C746C]">
                                        No recently closed disciplinary cases.
                                    </td>
                                </tr>
                            ) : (
                                closedCases.map((c) => {
                                    const caseCode = c?.caseId || `DC-${String(c?._id || '').slice(-4).toUpperCase()}`;
                                    const empName = getEmployeeName(c);
                                    const offenceText = c?.offences?.[0]?.offence || 'Offence details pending';
                                    const category = getOffenceCategory(offenceText);
                                    const actionCode = extractActionCode(c?.finalAction || c?.offences?.[0]?.action);
                                    const subNote = getClosedSubNote(c);

                                    return (
                                        <tr key={c._id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                            <td className="px-4 py-3 font-semibold text-[#0D2B55] whitespace-nowrap align-top">
                                                {caseCode}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-[#2D2A26] whitespace-nowrap align-top">
                                                {empName}
                                            </td>
                                            <td className="px-4 py-3 text-[#2D2A26] align-top">
                                                <span>{offenceText}</span>
                                                <span className="text-[11px] text-[#9E978E] ml-2">
                                                    {category}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap align-top">
                                                <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${getActionBadgeStyle(actionCode)}`}>
                                                    {actionCode}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 align-top">
                                                <span className="inline-block bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                                                    Closed
                                                </span>
                                                <div className="text-[11px] text-[#7C746C] mt-1 leading-snug">
                                                    {subNote}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}