'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Clock,
  BarChart2,
  AlertTriangle,
  Shield,
  Scale,
  Lock,
  Tag,
  Loader2
} from 'lucide-react';
import api from '../../../../../lib/api';

/* Unified TooltipBadge: strictly left-aligned text and left-anchored layout */
function TooltipBadge({ text }) {
  const [show, setShow] = useState(false);
  const containerRef = useRef(null);
  const [alignRight, setAlignRight] = useState(false);

  const handleMouseEnter = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (window.innerWidth - rect.left < 255) {
        setAlignRight(true);
      } else {
        setAlignRight(false);
      }
    }
    setShow(true);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center text-left"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setShow(false)}
    >
      <button
        type="button"
        tabIndex={-1}
        className="w-4 h-4 rounded-full bg-[#0D2B55] text-[#E7C96A] text-[10px] font-serif font-bold italic flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none"
        aria-label="Info"
      >
        i
      </button>

      {show && (
        <div
          className={`absolute ${
            alignRight ? "right-0" : "left-0"
          } top-full mt-1.5 z-[99999] pointer-events-none w-60 px-3 py-2 bg-[#0D2B55] text-white text-[11.5px] leading-snug rounded-lg shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left`}
          style={{ filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.35))" }}
        >
          <div
            className={`absolute -top-1 ${
              alignRight ? "right-2" : "left-2"
            } w-2 h-2 bg-[#0D2B55] rotate-45 border-t border-l border-[#1e3a5f]/50`}
          />
          <div className="relative z-10 text-left font-normal">{text}</div>
        </div>
      )}
    </div>
  );
}

/* Category Icon Helper */
function getCategoryIcon(category) {
  switch (category) {
    case 'Attendance':
      return <Clock size={13} className="text-[#0D2B55]" />;
    case 'Performance':
      return <BarChart2 size={13} className="text-[#0D2B55]" />;
    case 'Safety':
      return <AlertTriangle size={13} className="text-[#B45309]" />;
    case 'Conduct':
      return <Shield size={13} className="text-[#0D2B55]" />;
    case 'Conflict of Interest':
      return <Scale size={13} className="text-[#0D2B55]" />;
    case 'Integrity':
      return <Lock size={13} className="text-[#0D2B55]" />;
    default:
      return <Tag size={13} className="text-[#0D2B55]" />;
  }
}

/* Range Pill Renderer matching Image & Video */
function RangePill({ rangeStr }) {
  if (!rangeStr) return null;
  const parts = rangeStr.split('->').map(s => s.trim());

  const getBadgeStyle = (code) => {
    switch (code) {
      case 'A':
        return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]';
      case 'R':
        return 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]';
      case 'S3':
      case 'S10':
      case 'S20':
        return 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]';
      case 'D':
        return 'bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA]';
      default:
        return 'bg-gray-100 text-gray-700 border border-gray-200';
    }
  };

  if (parts.length === 2) {
    return (
      <div className="inline-flex items-center justify-center gap-1.5 font-bold text-[11px]">
        <span className={`px-2 py-0.5 rounded ${getBadgeStyle(parts[0])}`}>
          {parts[0]}
        </span>
        <span className="text-[#9E978E]">&rarr;</span>
        <span className={`px-2 py-0.5 rounded ${getBadgeStyle(parts[1])}`}>
          {parts[1]}
        </span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center justify-center">
      <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${getBadgeStyle(parts[0])}`}>
        {parts[0]}
      </span>
    </div>
  );
}

export default function TableOfChargesManager() {
  const [offences, setOffences] = useState([]);
  const [categories, setCategories] = useState([
    'Attendance',
    'Performance',
    'Safety',
    'Conduct',
    'Conflict of Interest',
    'Integrity'
  ]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All categories');
  const [currentPage, setCurrentPage] = useState(1);
  const [showInfo, setShowInfo] = useState(true);
  const itemsPerPage = 10;

  // Load offences and categories from backend
  const fetchData = async () => {
    try {
      setLoading(true);
      const [offRes, catRes] = await Promise.all([
        api.get('/offences'),
        api.get('/offences/categories')
      ]);

      if (offRes.data?.success && Array.isArray(offRes.data.data)) {
        setOffences(offRes.data.data);
      }
      if (catRes.data?.success && Array.isArray(catRes.data.data)) {
        setCategories(catRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching table of charges:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter Data
  const filteredData = useMemo(() => {
    return offences.filter(item => {
      const matchCategory = selectedCategory === 'All categories' || item.category === selectedCategory;
      const matchSearch =
        (item.offence && item.offence.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (item.id && item.id.toString().includes(searchTerm)) ||
        (item.category && item.category.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchCategory && matchSearch;
    });
  }, [offences, selectedCategory, searchTerm]);

  // Pagination Calculation
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, currentPage]);

  return (
    <div className="min-h-screen bg-[#FAF8F4] p-6 lg:p-8 font-sans text-[#2D2A26] relative">

      {/* Top Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
              Table of Charges
            </h1>
            <TooltipBadge
              text="Recognised offences and the disciplinary penalty range for each occurrence, based on the company disciplinary policy."
            />
          </div>
          <p className="text-[13px] text-[#7C746C] mt-1">
            Recognised offences and penalty ranges by occurrence
          </p>
        </div>
      </div>

      {/* "How the Table of Charges works" Box */}
      {showInfo ? (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-5 shadow-xs transition-all">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded bg-[#3B82F6] text-white flex items-center justify-center font-bold text-xs">
                i
              </div>
              <h3 className="font-bold text-sm text-[#0D2B55]">
                How the Table of Charges works
              </h3>
              <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[10px] font-bold px-2 py-0.5 rounded-full">
                Line Manager
              </span>
            </div>
            <button
              onClick={() => setShowInfo(false)}
              className="text-xs font-semibold text-[#7C746C] hover:text-[#0D2B55] transition-colors"
            >
              Hide
            </button>
          </div>
          <ul className="text-xs text-[#4A453E] space-y-1.5 list-disc pl-5 leading-relaxed">
            <li>
              The {offences.length || 40} recognised offences and the penalty range for each occurrence (1st / 2nd / 3rd), exactly as in the FSMPC disciplinary policy.
            </li>
            <li>
              Codes: A = Admonishment (verbal warning), R = Written warning, S# = # working-day suspension without pay (e.g. S10), D = Dismissal.
            </li>
            <li>
              A range like &quot;R &rarr; S3&quot; means the penalty may fall anywhere from a written warning up to a 3-day suspension. Offences can be added, edited or removed here by an administrator.
            </li>
          </ul>
        </div>
      ) : (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-3 mb-5 flex items-center justify-between shadow-xs transition-all">
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 rounded bg-[#3B82F6] text-white flex items-center justify-center font-bold text-xs">
              i
            </div>
            <h3 className="font-bold text-sm text-[#0D2B55]">
              How the Table of Charges works
            </h3>
            <span className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[10px] font-bold px-2 py-0.5 rounded-full">
              Line Manager
            </span>
          </div>
          <button
            onClick={() => setShowInfo(true)}
            className="text-xs font-semibold text-[#7C746C] hover:text-[#0D2B55] transition-colors"
          >
            Show
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5 items-center justify-between">
        <div className="flex flex-1 items-center gap-3 w-full max-w-lg">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Search offence or number..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-white border border-[#D1D5DB] rounded-xl px-3.5 py-2 text-xs text-[#2D2A26] outline-none focus:border-[#0D2B55] shadow-xs"
            />
          </div>
          <div className="w-48">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-white border border-[#D1D5DB] rounded-xl px-3 py-2 text-xs text-[#2D2A26] outline-none focus:border-[#0D2B55] shadow-xs cursor-pointer"
            >
              <option value="All categories">All categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Table of Charges (Read-Only) */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-visible mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider select-none">
              <tr>
                <th className="px-5 py-3.5 rounded-tl-xl w-[60px]">#</th>
                <th className="px-5 py-3.5 w-[170px]">CATEGORY</th>
                <th className="px-5 py-3.5">OFFENCE</th>
                <th className="px-5 py-3.5 text-center w-[120px]">1ST</th>
                <th className="px-5 py-3.5 text-center w-[130px]">2ND</th>
                <th className="px-5 py-3.5 rounded-tr-xl text-center w-[130px]">3RD+</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-xs text-[#7C746C]">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin text-[#0D2B55]" />
                      <span>Loading table of charges...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-[#7C746C]">
                    No offences found matching your criteria.
                  </td>
                </tr>
              ) : (
                paginatedData.map((item) => (
                  <tr key={item._id || item.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                    {/* # Number */}
                    <td className="px-5 py-4 align-top font-bold text-[#0D2B55] text-xs">
                      {item.id}
                    </td>

                    {/* Category */}
                    <td className="px-5 py-4 align-top text-xs text-[#2D2A26]">
                      <div className="inline-flex items-center gap-1.5 font-medium">
                        {getCategoryIcon(item.category)}
                        <span>{item.category}</span>
                      </div>
                    </td>

                    {/* Offence Title */}
                    <td className="px-5 py-4 align-top max-w-[450px] whitespace-normal text-xs text-[#2D2A26] font-medium leading-relaxed">
                      <div>{item.offence}</div>
                      {item.subtext && (
                        <div className="text-[11px] text-[#7C746C] italic mt-1">
                          {item.subtext}
                        </div>
                      )}
                    </td>

                    {/* 1st Occurrence */}
                    <td className="px-5 py-4 align-top text-center">
                      <RangePill rangeStr={item.first} />
                    </td>

                    {/* 2nd Occurrence */}
                    <td className="px-5 py-4 align-top text-center">
                      <RangePill rangeStr={item.second} />
                    </td>

                    {/* 3rd+ Occurrence */}
                    <td className="px-5 py-4 align-top text-center">
                      <RangePill rangeStr={item.third} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-center gap-3 mt-5 mb-8 select-none">
        <button
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={currentPage === 1 || totalPages === 0}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-[#0D2B55] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors shadow-2xs"
        >
          &larr; Prev
        </button>
        <span className="text-xs text-[#7C746C] font-medium">
          Page {currentPage} of {totalPages || 1} &bull; {filteredData.length} offences
        </span>
        <button
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage === totalPages || totalPages === 0}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-[#0D2B55] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors shadow-2xs"
        >
          Next &rarr;
        </button>
      </div>

      {/* Floating Bottom Action Buttons */}
      <div className="fixed bottom-6 right-8 flex flex-col items-end gap-2.5 z-40 select-none">
        <button
          onClick={() => {}}
          className="bg-[#EAB308]/90 hover:bg-[#EAB308] text-white font-bold px-4 py-2 rounded-full shadow-lg flex items-center gap-1.5 text-xs transition-transform hover:scale-105"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          Help
        </button>
        <button
          onClick={() => {}}
          className="bg-[#0D2B55] hover:bg-[#153B70] text-white font-bold px-4 py-2 rounded-full shadow-lg text-xs transition-transform hover:scale-105"
        >
          ? Guided tour
        </button>
      </div>

    </div>
  );
}
