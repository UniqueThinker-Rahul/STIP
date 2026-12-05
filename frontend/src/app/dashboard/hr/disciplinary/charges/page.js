'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Info,
  Plus,
  Edit2,
  Trash2,
  X,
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

const PENALTY_OPTIONS = [
  { value: 'A', label: 'A — Verbal warning', badge: 'A', bg: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  { value: 'R', label: 'R — Written warning', badge: 'R', bg: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' },
  { value: 'S3', label: 'S3 — 3-day suspension', badge: 'S3', bg: 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]' },
  { value: 'S10', label: 'S10 — 10-day suspension', badge: 'S10', bg: 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]' },
  { value: 'S20', label: 'S20 — 20-day suspension', badge: 'S20', bg: 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]' },
  { value: 'D', label: 'D — Dismissal', badge: 'D', bg: 'bg-[#FEE2E2] text-[#DC2626] border-[#FECACA]' }
];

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

const parseRange = (str) => {
  if (!str) return { from: 'A', to: 'A' };
  const parts = str.split('->').map(s => s.trim());
  if (parts.length === 2) {
    return { from: parts[0], to: parts[1] };
  }
  return { from: parts[0], to: parts[0] };
};

const formatRange = (from, to) => {
  if (!from && !to) return 'A';
  if (!to || from === to) return from || to;
  return `${from} -> ${to}`;
};

export default function TableOfChargesHR() {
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

  // Modals state
  const [showOffenceModal, setShowOffenceModal] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add' or 'edit'
  const [editingOffence, setEditingOffence] = useState(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingOffence, setDeletingOffence] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form states for Add/Edit Offence
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState('Attendance');
  const [formFirstFrom, setFormFirstFrom] = useState('A');
  const [formFirstTo, setFormFirstTo] = useState('A');
  const [formSecondFrom, setFormSecondFrom] = useState('R');
  const [formSecondTo, setFormSecondTo] = useState('S3');
  const [formThirdFrom, setFormThirdFrom] = useState('S10');
  const [formThirdTo, setFormThirdTo] = useState('D');
  const [formSpecialNote, setFormSpecialNote] = useState('');

  // Form state for Add Category
  const [newCategoryName, setNewCategoryName] = useState('');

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

  // Open Add Offence Modal
  const handleOpenAddModal = () => {
    setModalMode('add');
    setEditingOffence(null);
    setFormDescription('');
    setFormCategory(categories[0] || 'Attendance');
    setFormFirstFrom('A');
    setFormFirstTo('A');
    setFormSecondFrom('R');
    setFormSecondTo('S3');
    setFormThirdFrom('S10');
    setFormThirdTo('D');
    setFormSpecialNote('');
    setShowOffenceModal(true);
  };

  // Open Edit Offence Modal
  const handleOpenEditModal = (item) => {
    setModalMode('edit');
    setEditingOffence(item);
    setFormDescription(item.offence || '');
    setFormCategory(item.category || categories[0] || 'Attendance');
    
    const r1 = parseRange(item.first);
    setFormFirstFrom(r1.from);
    setFormFirstTo(r1.to);

    const r2 = parseRange(item.second);
    setFormSecondFrom(r2.from);
    setFormSecondTo(r2.to);

    const r3 = parseRange(item.third);
    setFormThirdFrom(r3.from);
    setFormThirdTo(r3.to);

    setFormSpecialNote(item.subtext || '');
    setShowOffenceModal(true);
  };

  // Submit Add or Edit Offence
  const handleSaveOffence = async (e) => {
    e.preventDefault();
    if (!formDescription.trim()) return;

    const payload = {
      category: formCategory,
      offence: formDescription.trim(),
      first: formatRange(formFirstFrom, formFirstTo),
      second: formatRange(formSecondFrom, formSecondTo),
      third: formatRange(formThirdFrom, formThirdTo),
      subtext: formSpecialNote.trim()
    };

    try {
      setSubmitting(true);
      if (modalMode === 'add') {
        const res = await api.post('/offences', payload);
        if (res.data?.success) {
          await fetchData();
          setShowOffenceModal(false);
        }
      } else {
        const id = editingOffence._id || editingOffence.id;
        const res = await api.put(`/offences/${id}`, payload);
        if (res.data?.success) {
          await fetchData();
          setShowOffenceModal(false);
        }
      }
    } catch (err) {
      console.error('Error saving offence:', err);
      alert(err.response?.data?.message || 'Failed to save offence');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Delete Modal
  const handleOpenDeleteModal = (item) => {
    setDeletingOffence(item);
    setShowDeleteModal(true);
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingOffence) return;
    try {
      setSubmitting(true);
      const id = deletingOffence._id || deletingOffence.id;
      const res = await api.delete(`/offences/${id}`);
      if (res.data?.success) {
        await fetchData();
        setShowDeleteModal(false);
        setDeletingOffence(null);
      }
    } catch (err) {
      console.error('Error deleting offence:', err);
      alert(err.response?.data?.message || 'Failed to delete offence');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Add Category
  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      setSubmitting(true);
      const res = await api.post('/offences/categories', { name: newCategoryName.trim() });
      if (res.data?.success) {
        if (!categories.includes(newCategoryName.trim())) {
          setCategories(prev => [...prev, newCategoryName.trim()]);
        }
        setNewCategoryName('');
        setShowCategoryModal(false);
      }
    } catch (err) {
      console.error('Error adding category:', err);
      alert(err.response?.data?.message || 'Failed to add category');
    } finally {
      setSubmitting(false);
    }
  };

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

        {/* Action Buttons for HR Manager & ICT Admin */}
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1">
            <button
              onClick={() => { setNewCategoryName(''); setShowCategoryModal(true); }}
              className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#0D2B55] text-xs font-bold px-3.5 py-2 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Plus size={14} /> Add category
            </button>
            <TooltipBadge
              text="Add a new category to group offences (e.g. Environmental, Financial)."
            />
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              onClick={handleOpenAddModal}
              className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
            >
              <Plus size={14} /> Add offence
            </button>
            <TooltipBadge
              text="Add a new recognised offence and set its penalty range across 1st, 2nd and 3rd+ occurrences."
            />
          </div>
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
                HR Manager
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
              HR Manager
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

      {/* Table of Charges */}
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
                <th className="px-5 py-3.5 text-center w-[130px]">3RD+</th>
                <th className="px-5 py-3.5 rounded-tr-xl text-left w-[190px]">MANAGE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-xs text-[#7C746C]">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin text-[#0D2B55]" />
                      <span>Loading table of charges...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#7C746C]">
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
                    <td className="px-5 py-4 align-top max-w-[420px] whitespace-normal text-xs text-[#2D2A26] font-medium leading-relaxed">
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

                    {/* Manage Actions */}
                    <td className="px-5 py-4 align-top text-left">
                      <div className="flex items-center gap-2">
                        {/* Edit Button */}
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            className="border border-[#D1D5DB] bg-white hover:bg-gray-50 text-[#0D2B55] text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs transition-colors flex items-center gap-1"
                          >
                            Edit
                          </button>
                          <TooltipBadge
                            text="Edit the offence title, category, penalty ranges or notes."
                          />
                        </div>

                        {/* Delete Button */}
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleOpenDeleteModal(item)}
                            className="border border-[#FECACA] bg-[#FFF5F5] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs transition-colors flex items-center gap-1"
                          >
                            Delete
                          </button>
                          <TooltipBadge
                            text="Permanently remove this offence from the Table of Charges."
                          />
                        </div>
                      </div>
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

      {/* ================= MODAL: ADD / EDIT OFFENCE ================= */}
      {showOffenceModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col border border-[#E2DDD4]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#E2DDD4]">
              <h3 className="font-bold text-base text-[#0D2B55] tracking-tight">
                {modalMode === 'add' ? 'Add offence' : `Edit offence — #${editingOffence?.id || ''}`}
              </h3>
              <button
                onClick={() => setShowOffenceModal(false)}
                className="text-gray-400 hover:text-gray-700 transition-colors rounded-lg p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveOffence} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">
                  Offence description
                </label>
                <textarea
                  required
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="e.g. Unexcused tardiness (late without good reason)"
                  className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs outline-none focus:border-[#0D2B55] transition-colors text-[#2D2A26]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">
                  Category
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full border border-[#D1D5DB] rounded-xl p-2.5 text-xs bg-white text-[#2D2A26] outline-none focus:border-[#0D2B55] cursor-pointer"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Penalty ranges */}
              <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-2xl p-4 space-y-3">
                <div className="font-bold text-xs text-[#0D2B55]">
                  Penalty ranges
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {/* 1st occurrence */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#4B5563] mb-1">
                      1st occurrence
                    </label>
                    <div className="flex items-center gap-1">
                      <select
                        value={formFirstFrom}
                        onChange={(e) => setFormFirstFrom(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                      <span className="text-xs text-gray-400">to</span>
                      <select
                        value={formFirstTo}
                        onChange={(e) => setFormFirstTo(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 2nd occurrence */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#4B5563] mb-1">
                      2nd occurrence
                    </label>
                    <div className="flex items-center gap-1">
                      <select
                        value={formSecondFrom}
                        onChange={(e) => setFormSecondFrom(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                      <span className="text-xs text-gray-400">to</span>
                      <select
                        value={formSecondTo}
                        onChange={(e) => setFormSecondTo(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 3rd+ occurrence */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#4B5563] mb-1">
                      3rd + occurrence
                    </label>
                    <div className="flex items-center gap-1">
                      <select
                        value={formThirdFrom}
                        onChange={(e) => setFormThirdFrom(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                      <span className="text-xs text-gray-400">to</span>
                      <select
                        value={formThirdTo}
                        onChange={(e) => setFormThirdTo(e.target.value)}
                        className="w-full border border-[#D1D5DB] bg-white rounded-lg p-1.5 text-xs font-semibold text-[#0D2B55] outline-none"
                      >
                        {PENALTY_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.value}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#7C746C] leading-snug">
                  A = verbal warning &bull; R = written warning &bull; S3/S10/S20 = suspension days &bull; D = dismissal.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">
                  Special note (optional)
                </label>
                <textarea
                  rows={2}
                  value={formSpecialNote}
                  onChange={(e) => setFormSpecialNote(e.target.value)}
                  placeholder="e.g. If public safety IS endangered, penalty is Dismissal on first offence."
                  className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs outline-none focus:border-[#0D2B55] transition-colors text-[#2D2A26]"
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-2 flex justify-end items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowOffenceModal(false)}
                  className="border border-[#D1D5DB] bg-white text-xs font-bold text-[#0D2B55] px-5 py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <Loader2 size={13} className="animate-spin" />}
                  {modalMode === 'add' ? 'Add offence' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD CATEGORY ================= */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-[#E2DDD4]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#E2DDD4]">
              <h3 className="font-bold text-base text-[#0D2B55] tracking-tight">
                Add offence category
              </h3>
              <button
                onClick={() => setShowCategoryModal(false)}
                className="text-gray-400 hover:text-gray-700 transition-colors rounded-lg p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleAddCategory} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0D2B55] mb-1.5">
                  Category name
                </label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Environmental"
                  className="w-full border border-[#D1D5DB] rounded-xl p-3 text-xs outline-none focus:border-[#0D2B55] transition-colors text-[#2D2A26]"
                />
                <p className="text-[11px] text-[#7C746C] mt-2 leading-relaxed">
                  The new category becomes available when adding or editing an offence, and in the category filter.
                </p>
              </div>

              {/* Modal Footer */}
              <div className="pt-2 flex justify-end items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="border border-[#D1D5DB] bg-white text-xs font-bold text-[#0D2B55] px-5 py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <Loader2 size={13} className="animate-spin" />}
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: DELETE CONFIRMATION ================= */}
      {showDeleteModal && deletingOffence && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-[#E2DDD4]">
            
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#E2DDD4]">
              <h3 className="font-bold text-base text-[#DC2626] tracking-tight flex items-center gap-2">
                <AlertTriangle size={18} /> Delete Offence
              </h3>
              <button
                onClick={() => setShowDeleteModal(false)}
                className="text-gray-400 hover:text-gray-700 transition-colors rounded-lg p-1"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <p className="text-xs text-[#2D2A26] leading-relaxed">
                Are you sure you want to permanently remove this offence from the Table of Charges?
              </p>
              <div className="bg-[#FAF8F4] border border-[#E2DDD4] rounded-xl p-3 text-xs">
                <div className="font-bold text-[#0D2B55]">
                  #{deletingOffence.id} &bull; {deletingOffence.category}
                </div>
                <div className="text-[#4B5563] mt-1">
                  {deletingOffence.offence}
                </div>
              </div>

              <div className="pt-2 flex justify-end items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="border border-[#D1D5DB] bg-white text-xs font-bold text-[#0D2B55] px-5 py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={submitting}
                  className="bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <Loader2 size={13} className="animate-spin" />}
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
