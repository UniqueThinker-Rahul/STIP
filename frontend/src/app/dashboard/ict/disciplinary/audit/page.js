"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Loader2, Search, ChevronLeft, ChevronRight, X } from 'lucide-react';
import api from '../../../../../lib/api';

const PAGE_SIZE = 10;

const formatAuditTimestamp = (ts) => {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '—';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const getRoleBadgeStyle = (role = '') => {
    const normalized = String(role || '').trim().toLowerCase();
    if (normalized.includes('line manager') || normalized.includes('manager')) {
        return 'bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE]';
    }
    if (normalized.includes('hr')) {
        return 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]';
    }
    if (normalized.includes('smt')) {
        return 'bg-[#EDE9FE] text-[#5B21B6] border border-[#DDD6FE]';
    }
    if (normalized.includes('ceo')) {
        return 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]';
    }
    if (normalized.includes('ict')) {
        return 'bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]';
    }
    return 'bg-[#F1F5F9] text-[#334155] border border-[#E2E8F0]';
};

const formatAuditAction = (entry = {}) => {
    const baseAction = String(entry?.action || '').trim();
    const details = String(entry?.details || '').trim();
    if (!baseAction && !details) return 'System action recorded';
    return details && !baseAction.includes(details)
        ? `${baseAction} — ${details}`
        : baseAction;
};

function AuditInfoBadge({ text }) {
    const [coords, setCoords] = useState(null);
    const btnRef = useRef(null);

    const handleMouseEnter = () => {
        if (!btnRef.current) return;
        const rect = btnRef.current.getBoundingClientRect();
        const tooltipWidth = 265;
        const margin = 12;

        let left = rect.left - 10;
        if (left + tooltipWidth > window.innerWidth - margin) {
            left = rect.right - tooltipWidth + 10;
        }
        if (left < margin) left = margin;

        const arrowLeft = Math.max(
            10,
            Math.min(tooltipWidth - 18, rect.left + rect.width / 2 - left - 4)
        );

        setCoords({
            top: rect.bottom + 8,
            left,
            arrowLeft,
            width: tooltipWidth
        });
    };

    return (
        <span
            className="relative inline-flex items-center"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={() => setCoords(null)}
        >
            <button
                ref={btnRef}
                type="button"
                aria-label="Audit Log Info"
                onFocus={handleMouseEnter}
                onBlur={() => setCoords(null)}
                className="w-4 h-4 rounded-full bg-[#0D2B55] text-white text-[10px] font-serif font-semibold italic inline-flex items-center justify-center cursor-help select-none hover:brightness-125 transition-all"
            >
                i
            </button>
            {coords && (
                <span
                    className="fixed z-[99999] pointer-events-none px-3.5 py-2.5 bg-[#0D2B55] text-white text-[11.5px] leading-snug font-normal rounded-lg shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left"
                    style={{
                        top: coords.top,
                        left: coords.left,
                        width: `${coords.width}px`,
                        filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.28))'
                    }}
                >
                    <span
                        className="absolute -top-1 w-2.5 h-2.5 bg-[#0D2B55] rotate-45"
                        style={{ left: `${coords.arrowLeft}px` }}
                    />
                    <span className="relative z-10 block text-left font-normal">{text}</span>
                </span>
            )}
        </span>
    );
}

export default function CeoDisciplinaryAuditPage() {
    const [loading, setLoading] = useState(true);
    const [cases, setCases] = useState([]);
    const [counsellings, setCounsellings] = useState([]);

    // Filter & Pagination States
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL');
    const [timeFilter, setTimeFilter] = useState('ALL');
    const [customFromDate, setCustomFromDate] = useState('');
    const [customToDate, setCustomToDate] = useState('');
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        const fetchAuditLogs = async () => {
            try {
                setLoading(true);
                const [casesRes, counsellingRes] = await Promise.all([
                    api.get('/disciplinary/all-cases').catch(() => api.get('/disciplinary/hr-queue')).catch(() => ({ data: { data: [] } })),
                    api.get('/disciplinary/hr/counselling').catch(() => ({ data: { data: [] } }))
                ]);

                setCases(Array.isArray(casesRes?.data?.data) ? casesRes.data.data : []);
                setCounsellings(Array.isArray(counsellingRes?.data?.data) ? counsellingRes.data.data : []);
            } catch (err) {
                console.error('Failed to load disciplinary audit log:', err);
                setCases([]);
                setCounsellings([]);
            } finally {
                setLoading(false);
            }
        };

        fetchAuditLogs();
    }, []);

    const auditRows = useMemo(() => {
        const rows = [];

        // 1. All formal disciplinary case auditTrail actions
        cases.forEach((c) => {
            const caseCode = c?.caseId || `DC-${String(c?._id || '').slice(-4).toUpperCase()}`;
            const empName = `${c?.employeeId?.personalDetails?.firstName || ''} ${c?.employeeId?.personalDetails?.lastName || ''}`.trim();
            const trail = Array.isArray(c?.auditTrail) ? c.auditTrail : [];

            if (trail.length > 0) {
                trail.forEach((entry, idx) => {
                    const ts = entry?.timestamp || entry?.createdAt || c?.updatedAt || c?.createdAt;
                    const tsMs = ts ? new Date(ts).getTime() : 0;
                    rows.push({
                        key: `case-${c._id}-${entry?._id || idx}`,
                        timestamp: ts,
                        tsMs: Number.isNaN(tsMs) ? 0 : tsMs,
                        role: entry?.actorRole || 'Line Manager',
                        caseRef: caseCode,
                        recordType: 'CASE',
                        action: empName
                            ? `${formatAuditAction(entry)} (${empName})`
                            : formatAuditAction(entry)
                    });
                });
            } else if (c?.createdAt || c?.dateRaised) {
                const ts = c.createdAt || c.dateRaised;
                const tsMs = new Date(ts).getTime();
                rows.push({
                    key: `case-init-${c._id}`,
                    timestamp: ts,
                    tsMs: Number.isNaN(tsMs) ? 0 : tsMs,
                    role: 'Line Manager',
                    caseRef: caseCode,
                    recordType: 'CASE',
                    action: empName ? `Raised disciplinary case for ${empName}` : 'Raised disciplinary case'
                });
            }
        });

        // 2. All informal counselling log events (matching CN-2001 format)
        counsellings.forEach((cn, idx) => {
            const cnRef = cn?.refCode || `CN-200${idx + 1}`;
            const empName = `${cn?.employeeId?.personalDetails?.firstName || ''} ${cn?.employeeId?.personalDetails?.lastName || ''}`.trim();
            const ts = cn?.createdAt || cn?.date;
            const tsMs = ts ? new Date(ts).getTime() : 0;
            const outcomeLabel = cn?.outcome || 'Recorded';

            rows.push({
                key: `cn-${cn._id || idx}`,
                timestamp: ts,
                tsMs: Number.isNaN(tsMs) ? 0 : tsMs,
                role: 'Line Manager',
                caseRef: cnRef,
                recordType: 'COUNSELLING',
                action: `Logged counselling (${outcomeLabel}) for ${empName || 'employee'}`
            });
        });

        rows.sort((a, b) => b.tsMs - a.tsMs);
        return rows;
    }, [cases, counsellings]);

    const roleOptions = useMemo(() => {
        const roles = new Set();
        auditRows.forEach((r) => {
            if (r.role) roles.add(r.role);
        });
        return Array.from(roles).sort((a, b) => a.localeCompare(b));
    }, [auditRows]);

    const filteredRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const now = new Date();
        let minTime = null;
        let maxTime = null;

        if (timeFilter === 'TODAY') {
            const start = new Date(now);
            start.setHours(0, 0, 0, 0);
            minTime = start.getTime();
        } else if (timeFilter === '7D') {
            minTime = now.getTime() - 7 * 24 * 60 * 60 * 1000;
        } else if (timeFilter === '30D') {
            minTime = now.getTime() - 30 * 24 * 60 * 60 * 1000;
        } else if (timeFilter === '3M') {
            const d = new Date(now);
            d.setMonth(d.getMonth() - 3);
            minTime = d.getTime();
        } else if (timeFilter === '6M') {
            const d = new Date(now);
            d.setMonth(d.getMonth() - 6);
            minTime = d.getTime();
        } else if (timeFilter === 'CUSTOM') {
            if (customFromDate) {
                const fromD = new Date(`${customFromDate}T00:00:00`);
                if (!Number.isNaN(fromD.getTime())) minTime = fromD.getTime();
            }
            if (customToDate) {
                const toD = new Date(`${customToDate}T23:59:59.999`);
                if (!Number.isNaN(toD.getTime())) maxTime = toD.getTime();
            }
        }

        return auditRows.filter((row) => {
            if (roleFilter !== 'ALL' && row.role !== roleFilter) return false;
            if (typeFilter !== 'ALL' && row.recordType !== typeFilter) return false;
            if (minTime !== null && row.tsMs < minTime) return false;
            if (maxTime !== null && row.tsMs > maxTime) return false;
            if (q) {
                const matchCase = String(row.caseRef || '').toLowerCase().includes(q);
                const matchAction = String(row.action || '').toLowerCase().includes(q);
                const matchRole = String(row.role || '').toLowerCase().includes(q);
                if (!matchCase && !matchAction && !matchRole) return false;
            }
            return true;
        });
    }, [auditRows, roleFilter, typeFilter, timeFilter, customFromDate, customToDate, searchQuery]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, roleFilter, typeFilter, timeFilter, customFromDate, customToDate]);

    const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * PAGE_SIZE;
    const paginatedRows = filteredRows.slice(startIndex, startIndex + PAGE_SIZE);
    const hasActiveFilters = Boolean(
        searchQuery.trim() || roleFilter !== 'ALL' || typeFilter !== 'ALL' || timeFilter !== 'ALL'
    );

    const clearFilters = () => {
        setSearchQuery('');
        setRoleFilter('ALL');
        setTypeFilter('ALL');
        setTimeFilter('ALL');
        setCustomFromDate('');
        setCustomToDate('');
        setCurrentPage(1);
    };

    return (
        <div className="min-h-screen bg-[#FAF8F4] p-6 sm:p-7 font-sans text-[#2D2A26] pb-24 relative">
            {/* Header */}
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-[22px] font-bold text-[#0D2B55] tracking-tight">
                            Audit Log
                        </h1>
                        <AuditInfoBadge text="A permanent record of every action taken in the system — who did what, when, and on which case." />
                    </div>
                    <p className="text-[12px] text-[#7C746C] mt-0.5 font-normal">
                        Every action taken in the disciplinary system, most recent first
                    </p>
                </div>

                {/* Filter Controls */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7C746C]" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search case or action..."
                            className="bg-white border border-[#E2DDD4] rounded-lg pl-8 pr-7 py-1.5 text-[11.5px] text-[#2D2A26] w-52 outline-none focus:border-[#0D2B55]"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7C746C] hover:text-[#0D2B55] cursor-pointer"
                                aria-label="Clear search"
                            >
                                <X size={12} />
                            </button>
                        )}
                    </div>

                    <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        aria-label="Filter by role"
                        className="bg-white border border-[#E2DDD4] rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#0D2B55] outline-none focus:border-[#0D2B55] cursor-pointer"
                    >
                        <option value="ALL">All Roles</option>
                        {roleOptions.map((r) => (
                            <option key={r} value={r}>
                                {r}
                            </option>
                        ))}
                    </select>

                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        aria-label="Filter by type"
                        className="bg-white border border-[#E2DDD4] rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#0D2B55] outline-none focus:border-[#0D2B55] cursor-pointer"
                    >
                        <option value="ALL">All Types</option>
                        <option value="CASE">Disciplinary Cases (DC)</option>
                        <option value="COUNSELLING">Counselling Logs (CN)</option>
                    </select>

                    <select
                        value={timeFilter}
                        onChange={(e) => setTimeFilter(e.target.value)}
                        aria-label="Filter by timing"
                        className="bg-white border border-[#E2DDD4] rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[#0D2B55] outline-none focus:border-[#0D2B55] cursor-pointer"
                    >
                        <option value="ALL">All Time</option>
                        <option value="TODAY">Today</option>
                        <option value="7D">Last 7 Days</option>
                        <option value="30D">Last 30 Days</option>
                        <option value="3M">Last 3 Months</option>
                        <option value="6M">Last 6 Months</option>
                        <option value="CUSTOM">Custom Range</option>
                    </select>

                    {timeFilter === 'CUSTOM' && (
                        <div className="flex items-center gap-1.5">
                            <input
                                type="date"
                                value={customFromDate}
                                onChange={(e) => setCustomFromDate(e.target.value)}
                                aria-label="From date"
                                className="bg-white border border-[#E2DDD4] rounded-lg px-2 py-1 text-[11px] text-[#0D2B55] outline-none focus:border-[#0D2B55]"
                            />
                            <span className="text-[11px] text-[#7C746C]">to</span>
                            <input
                                type="date"
                                value={customToDate}
                                onChange={(e) => setCustomToDate(e.target.value)}
                                aria-label="To date"
                                className="bg-white border border-[#E2DDD4] rounded-lg px-2 py-1 text-[11px] text-[#0D2B55] outline-none focus:border-[#0D2B55]"
                            />
                        </div>
                    )}

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="px-2.5 py-1.5 text-[11px] font-semibold text-[#0D2B55] bg-[#FAF8F4] border border-[#E2DDD4] hover:bg-[#F0ECE1] rounded-lg transition-colors cursor-pointer"
                        >
                            Reset
                        </button>
                    )}
                </div>
            </div>

            {/* Main White Card */}
            <div className="bg-white border border-[#E2DDD4] rounded-2xl p-4 shadow-2xs overflow-x-auto">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-14 text-center">
                        <Loader2 className="animate-spin text-[#0D2B55] mb-2" size={22} />
                        <p className="text-xs text-[#7C746C]">Loading audit log...</p>
                    </div>
                ) : filteredRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#7C746C]">
                        {hasActiveFilters
                            ? 'No audit logs match the selected filters.'
                            : 'No disciplinary audit actions recorded yet.'}
                    </div>
                ) : (
                    <>
                        <table className="w-full text-left text-[12px] border-collapse">
                            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[10px] font-bold uppercase tracking-wider select-none">
                                <tr>
                                    <th className="px-4 py-2.5 w-[210px]">WHEN</th>
                                    <th className="px-4 py-2.5 w-[180px]">ROLE</th>
                                    <th className="px-4 py-2.5 w-[140px]">CASE</th>
                                    <th className="px-4 py-2.5">ACTION</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0EDE6]">
                                {paginatedRows.map((row) => (
                                    <tr key={row.key} className="hover:bg-[#FAF8F4]/60 transition-colors">
                                        <td className="px-4 py-3 text-[#64748B] whitespace-nowrap tabular-nums">
                                            {formatAuditTimestamp(row.timestamp)}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span
                                                className={`inline-block text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${getRoleBadgeStyle(row.role)}`}
                                            >
                                                {row.role}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap font-bold text-[#0D2B55]">
                                            {row.caseRef}
                                        </td>
                                        <td className="px-4 py-3 text-[#2D2A26]">
                                            {row.action}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {/* Pagination Footer */}
                        <div className="mt-4 pt-3 border-t border-[#F0EDE6] flex flex-wrap items-center justify-between gap-3 text-[11.5px] text-[#64748B]">
                            <div>
                                Showing <span className="font-semibold text-[#0D2B55]">{startIndex + 1}</span>–
                                <span className="font-semibold text-[#0D2B55]">
                                    {Math.min(startIndex + PAGE_SIZE, filteredRows.length)}
                                </span>{' '}
                                of <span className="font-semibold text-[#0D2B55]">{filteredRows.length}</span> audit logs
                            </div>

                            {totalPages > 1 && (
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={safePage <= 1}
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2DDD4] bg-white hover:bg-[#FAF8F4] text-[#0D2B55] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                    >
                                        <ChevronLeft size={13} /> Previous
                                    </button>

                                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                                        .filter((pageNum) =>
                                            pageNum === 1 ||
                                            pageNum === totalPages ||
                                            Math.abs(pageNum - safePage) <= 1
                                        )
                                        .map((pageNum, idx, visibleArr) => {
                                            const prevNum = visibleArr[idx - 1];
                                            const showEllipsis = prevNum && pageNum - prevNum > 1;
                                            return (
                                                <React.Fragment key={pageNum}>
                                                    {showEllipsis && <span className="px-1 text-[#9E978E]">…</span>}
                                                    <button
                                                        type="button"
                                                        onClick={() => setCurrentPage(pageNum)}
                                                        className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${pageNum === safePage
                                                            ? 'bg-[#0D2B55] text-white'
                                                            : 'bg-white border border-[#E2DDD4] text-[#0D2B55] hover:bg-[#FAF8F4]'
                                                            }`}
                                                    >
                                                        {pageNum}
                                                    </button>
                                                </React.Fragment>
                                            );
                                        })}

                                    <button
                                        type="button"
                                        disabled={safePage >= totalPages}
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2DDD4] bg-white hover:bg-[#FAF8F4] text-[#0D2B55] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                    >
                                        Next <ChevronRight size={13} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* Floating Buttons: Help & Guided Tour */}
            <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2 z-40">
                <button
                    type="button"
                    className="flex items-center gap-1.5 bg-[#C9A84C] hover:bg-[#B8963D] text-[#0D2B55] text-[11px] font-bold px-3.5 py-1.5 rounded-full shadow-md transition-all cursor-pointer"
                >
                    <span className="w-2 h-2 rounded-full bg-white/80"></span>
                    Help
                </button>
                <button
                    type="button"
                    className="flex items-center gap-1.5 bg-[#0D2B55] hover:bg-[#153B70] text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-md transition-all cursor-pointer"
                >
                    ? Guided tour
                </button>
            </div>
        </div>
    );
}
