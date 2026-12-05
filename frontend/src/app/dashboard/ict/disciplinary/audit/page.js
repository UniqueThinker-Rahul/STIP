"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Loader2, RefreshCw, Trash2, History, Eye, X } from 'lucide-react';
import api from '@/lib/api';

const SIX_MONTHS_DAYS = 180;

const getSixMonthCutoffDate = () => {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 6);
    return cutoff;
};

const getCaseCode = (c) =>
    c?.caseId || `DC-${String(c?._id || '').slice(-4).toUpperCase()}`;

const getEmployeeFullName = (c) => {
    const emp = c?.employeeId;
    if (!emp) return '';
    return (
        `${emp?.personalDetails?.firstName || ''} ${emp?.personalDetails?.lastName || ''}`.trim() ||
        emp?.name ||
        ''
    );
};

const formatAuditTimestamp = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const getRoleBadgeStyle = (role = '') => {
    const normalized = String(role || '').trim().toLowerCase();
    if (!normalized) return 'bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]';
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
        hash = normalized.charCodeAt(i) + ((hash << 5) - hash);
    }
    const palette = [
        'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]',
        'bg-[#FEF3C7] text-[#A16207] border border-[#FDE68A]',
        'bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE]',
        'bg-[#EDE9FE] text-[#5B21B6] border border-[#DDD6FE]',
        'bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]',
        'bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1]'
    ];
    return palette[Math.abs(hash) % palette.length];
};

const getCaseAgeDays = (c) => {
    if (typeof c?.ageInDays === 'number') return c.ageInDays;
    const rawDate = c?.createdAt || c?.dateRaised;
    if (!rawDate) return 0;
    const diffMs = Date.now() - new Date(rawDate).getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

const isCaseOlderThanSixMonths = (c, cutoffDate) => {
    if (typeof c?.isOlderThan6Months === 'boolean') return c.isOlderThan6Months;
    const rawDate = c?.createdAt || c?.dateRaised;
    if (!rawDate) return false;
    return new Date(rawDate).getTime() <= cutoffDate.getTime();
};

const formatAuditAction = (entry = {}) => {
    const baseAction = String(entry?.action || '').trim();
    const details = String(entry?.details || '').trim();
    return details && !baseAction.includes(details)
        ? `${baseAction} — ${details}`
        : baseAction;
};

export default function IctAuditLogPanel() {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [cases, setCases] = useState([]);
    const [selectedCaseFilter, setSelectedCaseFilter] = useState('ALL');
    const [caseNumberSearch, setCaseNumberSearch] = useState('');
    const [olderThanSixMonthsOnly, setOlderThanSixMonthsOnly] = useState(false);
    const [selectedOldCaseIds, setSelectedOldCaseIds] = useState([]);
    const [historyModalCase, setHistoryModalCase] = useState(null);
    const [deletingCaseId, setDeletingCaseId] = useState(null);
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [showInfoTooltip, setShowInfoTooltip] = useState(false);

    const fetchAuditAndCases = async (isManual = false) => {
        try {
            if (isManual) setRefreshing(true);
            else setLoading(true);
            setFeedback(null);

            let records = [];
            try {
                const res = await api.get('/disciplinary/all-cases');
                records = Array.isArray(res.data?.data) ? res.data.data : [];
            } catch (_err) {
                const fallback = await api.get('/disciplinary/hr-queue');
                records = Array.isArray(fallback.data?.data) ? fallback.data.data : [];
            }

            setCases(records);
        } catch (err) {
            setCases([]);
            setFeedback({
                type: 'error',
                message: err?.response?.data?.message || err?.message || ''
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchAuditAndCases(false);
    }, []);

    const casesWithAge = useMemo(() => {
        const cutoffDate = getSixMonthCutoffDate();
        return cases.map((c) => {
            const ageDays = getCaseAgeDays(c);
            const olderThanSixMonths = isCaseOlderThanSixMonths(c, cutoffDate);
            return {
                ...c,
                computedCaseCode: getCaseCode(c),
                computedEmployeeName: getEmployeeFullName(c),
                ageDays,
                isOlderThan6Months: olderThanSixMonths
            };
        });
    }, [cases]);

    const filteredCases = useMemo(() => {
        const q = caseNumberSearch.trim().toLowerCase();
        return casesWithAge.filter((c) => {
            if (selectedCaseFilter !== 'ALL' && c._id !== selectedCaseFilter) {
                return false;
            }
            if (olderThanSixMonthsOnly && !c.isOlderThan6Months) {
                return false;
            }
            if (!q) return true;
            return (
                c.computedCaseCode.toLowerCase().includes(q) ||
                String(c._id || '').toLowerCase().includes(q)
            );
        });
    }, [casesWithAge, selectedCaseFilter, olderThanSixMonthsOnly, caseNumberSearch]);

    const visibleOldCases = useMemo(
        () => filteredCases.filter((c) => c.isOlderThan6Months),
        [filteredCases]
    );

    useEffect(() => {
        const validOldIds = new Set(
            casesWithAge.filter((c) => c.isOlderThan6Months).map((c) => c._id)
        );
        setSelectedOldCaseIds((prev) => prev.filter((id) => validOldIds.has(id)));
    }, [casesWithAge]);

    const caseAuditSummaries = useMemo(() => {
        const rows = [];
        for (const c of filteredCases) {
            const trail = Array.isArray(c?.auditTrail) ? c.auditTrail : [];
            const sortedTrail = [...trail].sort(
                (a, b) => new Date(b?.timestamp || 0).getTime() - new Date(a?.timestamp || 0).getTime()
            );
            const latestEntry = sortedTrail[0] || {};
            const timestamp = latestEntry?.timestamp || c?.updatedAt || c?.createdAt;
            const tsMs = timestamp ? new Date(timestamp).getTime() : 0;

            rows.push({
                key: c._id,
                caseId: c._id,
                caseCode: c.computedCaseCode,
                employeeName: c.computedEmployeeName,
                caseObject: c,
                timestamp,
                tsMs,
                actorRole: latestEntry?.actorRole || '',
                actionText: formatAuditAction(latestEntry),
                historyCount: trail.length
            });
        }

        rows.sort((a, b) => b.tsMs - a.tsMs);
        return rows;
    }, [filteredCases]);

    const allVisibleOldSelected =
        visibleOldCases.length > 0 &&
        visibleOldCases.every((c) => selectedOldCaseIds.includes(c._id));

    const toggleSelectAllOldCases = () => {
        if (allVisibleOldSelected) {
            const visibleIds = new Set(visibleOldCases.map((c) => c._id));
            setSelectedOldCaseIds((prev) => prev.filter((id) => !visibleIds.has(id)));
        } else {
            setSelectedOldCaseIds((prev) =>
                Array.from(new Set([...prev, ...visibleOldCases.map((c) => c._id)]))
            );
        }
    };

    const toggleSelectSingleOldCase = (caseId) => {
        setSelectedOldCaseIds((prev) =>
            prev.includes(caseId) ? prev.filter((id) => id !== caseId) : [...prev, caseId]
        );
    };

    const handleDeleteSingleCase = async (caseItem) => {
        if (!caseItem?.isOlderThan6Months) return;
        const code = caseItem.computedCaseCode;
        const confirmed = window.confirm(`${code} (${caseItem.ageDays}d)`);
        if (!confirmed) return;

        try {
            setDeletingCaseId(caseItem._id);
            setFeedback(null);
            const res = await api.delete(`/disciplinary/purge/${caseItem._id}`);
            setCases((prev) => prev.filter((item) => item._id !== caseItem._id));
            setSelectedOldCaseIds((prev) => prev.filter((id) => id !== caseItem._id));
            if (historyModalCase?._id === caseItem._id) {
                setHistoryModalCase(null);
            }
            setFeedback({
                type: 'success',
                message: res?.data?.message || `${code}`
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: err?.response?.data?.message || err?.message || ''
            });
        } finally {
            setDeletingCaseId(null);
        }
    };

    const handleBulkDeleteOldCases = async () => {
        const targets = casesWithAge.filter(
            (c) => c.isOlderThan6Months && selectedOldCaseIds.includes(c._id)
        );
        if (targets.length === 0) return;

        const codes = targets.map((c) => c.computedCaseCode).join(', ');
        const confirmed = window.confirm(`${codes} (${targets.length})`);
        if (!confirmed) return;

        try {
            setBulkDeleting(true);
            setFeedback(null);
            const deletedIds = [];

            for (const item of targets) {
                await api.delete(`/disciplinary/purge/${item._id}`);
                deletedIds.push(item._id);
            }

            setCases((prev) => prev.filter((item) => !deletedIds.includes(item._id)));
            setSelectedOldCaseIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
            if (historyModalCase && deletedIds.includes(historyModalCase._id)) {
                setHistoryModalCase(null);
            }
            setFeedback({
                type: 'success',
                message: `${deletedIds.length}`
            });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: err?.response?.data?.message || err?.message || ''
            });
            fetchAuditAndCases(true);
        } finally {
            setBulkDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#FAF8F4]">
                <Loader2 className="w-8 h-8 animate-spin text-[#0D2B55]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#FAF8F4] p-5 lg:p-6 font-sans text-xs text-[#2D2A26] relative">
            {/* Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-[22px] font-semibold text-[#0D2B55] tracking-tight">
                            Audit Log
                        </h1>
                        <div
                            className="relative inline-flex items-center"
                            onMouseEnter={() => setShowInfoTooltip(true)}
                            onMouseLeave={() => setShowInfoTooltip(false)}
                        >
                            <button
                                type="button"
                                aria-label="Info"
                                onFocus={() => setShowInfoTooltip(true)}
                                onBlur={() => setShowInfoTooltip(false)}
                                className="w-4 h-4 rounded-full bg-[#0D2B55] text-white text-[10px] font-serif font-semibold italic inline-flex items-center justify-center cursor-help select-none"
                            >
                                i
                            </button>
                            {showInfoTooltip && (
                                <div className="absolute left-0 top-full mt-1.5 z-[99999] w-64 px-3 py-2 bg-[#0D2B55] text-white text-[11px] leading-snug rounded-lg shadow-xl border border-[#1e3a5f]/50 pointer-events-none text-left">
                                    A permanent record of every action taken in the system — who did what, when, and on which case.
                                </div>
                            )}
                        </div>
                    </div>
                    <p className="text-[12px] text-[#7C746C] mt-0.5">
                        Every action taken in the disciplinary system, most recent first
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="text"
                        value={caseNumberSearch}
                        onChange={(e) => setCaseNumberSearch(e.target.value)}
                        placeholder="DC-..."
                        aria-label="Case number search"
                        className="bg-white border border-[#E2DDD4] rounded-lg px-3 py-1.5 text-[11px] text-[#2D2A26] w-36 outline-none focus:border-[#0D2B55]"
                    />

                    <button
                        type="button"
                        onClick={() => setOlderThanSixMonthsOnly((prev) => !prev)}
                        className={`border rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors ${olderThanSixMonthsOnly
                            ? 'bg-[#0D2B55] text-white border-[#0D2B55]'
                            : 'bg-white text-[#0D2B55] border-[#E2DDD4] hover:bg-[#F5F2EB]'
                            }`}
                    >
                        &gt; 6m ({casesWithAge.filter((c) => c.isOlderThan6Months).length})
                    </button>

                    <select
                        value={selectedCaseFilter}
                        onChange={(e) => setSelectedCaseFilter(e.target.value)}
                        className="bg-white border border-[#E2DDD4] rounded-lg px-3 py-1.5 text-[11px] font-medium text-[#0D2B55] outline-none focus:border-[#0D2B55]"
                        aria-label="Case filter"
                    >
                        <option value="ALL">{cases.length}</option>
                        {cases.map((c) => (
                            <option key={c._id} value={c._id}>
                                {getCaseCode(c)} {getEmployeeFullName(c)}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => fetchAuditAndCases(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 bg-white border border-[#E2DDD4] hover:bg-[#F5F2EB] text-[#0D2B55] text-[11px] font-medium px-3 py-1.5 rounded-lg shadow-2xs transition-colors disabled:opacity-60"
                    >
                        <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {feedback?.message && (
                <div
                    className={`mb-4 rounded-xl px-4 py-2.5 text-xs border ${feedback.type === 'error'
                        ? 'bg-[#FFF5F5] border-[#FECACA] text-[#B91C1C]'
                        : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        }`}
                >
                    {feedback.message}
                </div>
            )}

            {/* Main Audit Log Table (One row per case + View history button) */}
            <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-2xs overflow-x-auto mb-6">
                <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0D2B55] text-white text-[10px] font-semibold uppercase tracking-wider select-none">
                        <tr>
                            <th className="px-4 py-3 rounded-tl-xl w-[185px]">WHEN</th>
                            <th className="px-4 py-3 w-[140px]">ROLE</th>
                            <th className="px-4 py-3 w-[120px]">CASE</th>
                            <th className="px-4 py-3">ACTION</th>
                            <th className="px-4 py-3 rounded-tr-xl w-[145px]">HISTORY</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                        {caseAuditSummaries.map((row) => (
                            <tr key={row.key} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                <td className="px-4 py-3 text-[#4A453E] whitespace-nowrap tabular-nums">
                                    {formatAuditTimestamp(row.timestamp)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                    <span className={`inline-block text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${getRoleBadgeStyle(row.actorRole)}`}>
                                        {row.actorRole}
                                    </span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap font-semibold text-[#0D2B55]">
                                    {row.caseCode}
                                </td>
                                <td className="px-4 py-3 text-[#2D2A26]">
                                    {row.actionText}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                    <button
                                        type="button"
                                        onClick={() => setHistoryModalCase(row.caseObject)}
                                        className="inline-flex items-center gap-1.5 border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#0D2B55] text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors"
                                    >
                                        <Eye size={12} />
                                        <span>{row.historyCount}</span>
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Case History & 6-Month Retention Management for ICT Admin */}
            <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-2xs overflow-x-auto pb-16">
                <div className="px-4 py-3 border-b border-[#F0EDE6] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <h2 className="text-[13px] font-semibold text-[#0D2B55]">
                            Case History
                        </h2>
                        <span className="text-[11px] font-semibold text-[#0D2B55] bg-[#FAF8F4] border border-[#E2DDD4] px-2 py-0.5 rounded-full">
                            {visibleOldCases.length}
                        </span>
                    </div>

                    {selectedOldCaseIds.length > 0 && (
                        <button
                            type="button"
                            onClick={handleBulkDeleteOldCases}
                            disabled={bulkDeleting}
                            className="inline-flex items-center gap-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                            {bulkDeleting ? (
                                <Loader2 size={12} className="animate-spin" />
                            ) : (
                                <Trash2 size={12} />
                            )}
                            <span>{selectedOldCaseIds.length}</span>
                        </button>
                    )}
                </div>

                <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-semibold uppercase tracking-wider select-none">
                        <tr>
                            <th className="px-4 py-2.5 w-[44px]">
                                <input
                                    type="checkbox"
                                    checked={allVisibleOldSelected}
                                    disabled={visibleOldCases.length === 0}
                                    onChange={toggleSelectAllOldCases}
                                    aria-label="Select all older than 6 months"
                                    className="rounded border-gray-300 cursor-pointer disabled:opacity-40"
                                />
                            </th>
                            <th className="px-4 py-2.5 w-[110px]">CASE</th>
                            <th className="px-4 py-2.5 w-[180px]">EMPLOYEE</th>
                            <th className="px-4 py-2.5">OFFENCE</th>
                            <th className="px-4 py-2.5 w-[110px]">AGE</th>
                            <th className="px-4 py-2.5 w-[130px]">HISTORY</th>
                            <th className="px-4 py-2.5 w-[150px]">ACTION</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                        {filteredCases.map((c) => {
                            const trailCount = Array.isArray(c.auditTrail) ? c.auditTrail.length : 0;
                            return (
                                <tr key={c._id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        {c.isOlderThan6Months && (
                                            <input
                                                type="checkbox"
                                                checked={selectedOldCaseIds.includes(c._id)}
                                                onChange={() => toggleSelectSingleOldCase(c._id)}
                                                aria-label={c.computedCaseCode}
                                                className="rounded border-gray-300 cursor-pointer"
                                            />
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-[#0D2B55] whitespace-nowrap">
                                        {c.computedCaseCode}
                                    </td>
                                    <td className="px-4 py-3 text-[#2D2A26] whitespace-nowrap">
                                        {c.computedEmployeeName}
                                    </td>
                                    <td className="px-4 py-3 text-[#2D2A26]">
                                        {c.offences?.[0]?.offence || ''}
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap text-[#4A453E] tabular-nums">
                                        {c.ageDays}d
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => setHistoryModalCase(c)}
                                            className="inline-flex items-center gap-1 border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#0D2B55] text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors"
                                        >
                                            <History size={12} />
                                            {trailCount}
                                        </button>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        {c.isOlderThan6Months && (
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteSingleCase(c)}
                                                disabled={deletingCaseId === c._id || bulkDeleting}
                                                className="inline-flex items-center gap-1 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50"
                                            >
                                                {deletingCaseId === c._id ? (
                                                    <Loader2 size={12} className="animate-spin" />
                                                ) : (
                                                    <Trash2 size={12} />
                                                )}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* Case Audit History Modal */}
            {historyModalCase && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white border border-[#E2DDD4] rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="px-5 py-4 border-b border-[#E2DDD4] flex items-center justify-between">
                            <div>
                                <h3 className="font-semibold text-sm text-[#0D2B55]">
                                    {getCaseCode(historyModalCase)}
                                </h3>
                                <p className="text-[11px] text-[#7C746C]">
                                    {getEmployeeFullName(historyModalCase)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setHistoryModalCase(null)}
                                className="text-gray-400 hover:text-gray-700 p-1 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-2.5">
                            {Array.isArray(historyModalCase.auditTrail) &&
                                [...historyModalCase.auditTrail]
                                    .sort((a, b) => new Date(b?.timestamp || 0) - new Date(a?.timestamp || 0))
                                    .map((item, idx) => (
                                        <div
                                            key={idx}
                                            className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                                        >
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${getRoleBadgeStyle(item?.actorRole)}`}>
                                                        {item?.actorRole}
                                                    </span>
                                                    <span className="text-xs font-medium text-[#0D2B55]">
                                                        {item?.action}
                                                    </span>
                                                </div>
                                                {item?.details && (
                                                    <div className="text-[11px] text-[#4A453E] mt-1">
                                                        {item.details}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-[#7C746C] whitespace-nowrap tabular-nums">
                                                {formatAuditTimestamp(item?.timestamp)}
                                            </div>
                                        </div>
                                    ))}
                        </div>

                        <div className="px-5 py-3.5 border-t border-[#E2DDD4] bg-[#FAF8F4] flex justify-end">
                            <button
                                type="button"
                                onClick={() => setHistoryModalCase(null)}
                                className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#0D2B55] text-xs font-medium px-4 py-1.5 rounded-xl transition-colors"
                            >
                                <X size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Floating Bottom Action Buttons */}
            <div className="fixed bottom-6 right-8 flex flex-col items-end gap-2.5 z-40">
                <button
                    type="button"
                    onClick={() => fetchAuditAndCases(true)}
                    className="bg-[#EAB308]/90 hover:bg-[#EAB308] text-white font-medium px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 text-[11px] transition-transform hover:scale-105"
                >
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    Help
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setSelectedCaseFilter('ALL');
                        setCaseNumberSearch('');
                        setOlderThanSixMonthsOnly(false);
                    }}
                    className="bg-[#0D2B55] hover:bg-[#153B70] text-white font-medium px-3.5 py-1.5 rounded-full shadow-lg text-[11px] transition-transform hover:scale-105"
                >
                    ? Guided tour
                </button>
            </div>
        </div>
    );
}