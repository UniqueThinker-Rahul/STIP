'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, X, Check, AlertCircle, CheckCircle2 } from 'lucide-react';
import api from '../../../../../lib/api';

/* Unified TooltipBadge: strictly left-aligned text, fixed viewport-safe positioning so text is never cut off */
function TooltipBadge({ text, size = 'sm', maxWidth = 260 }) {
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);

  const handleMouseEnter = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const tooltipWidth = maxWidth;
    const margin = 12;

    // Decide vertical placement: prefer below if space permits, else above
    const spaceBelow = window.innerHeight - rect.bottom;
    const showAbove = spaceBelow < 110;

    // Horizontal placement: anchor left edge near icon unless it would overflow right edge
    let left = rect.left - 8;
    if (left + tooltipWidth > window.innerWidth - margin) {
      left = rect.right - tooltipWidth + 8;
    }
    if (left < margin) {
      left = margin;
    }

    const arrowLeft = Math.max(10, Math.min(tooltipWidth - 18, rect.left + rect.width / 2 - left - 4));

    setCoords({
      top: showAbove ? rect.top - 8 : rect.bottom + 8,
      left,
      showAbove,
      arrowLeft,
      width: tooltipWidth
    });
  };

  const sizeClass =
    size === 'lg'
      ? 'w-5 h-5 text-[11px]'
      : 'w-4 h-4 text-[10px]';

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setCoords(null)}
    >
      <button
        ref={btnRef}
        type="button"
        tabIndex={-1}
        className={`${sizeClass} rounded-full bg-[#0D2B55] text-[#E7C96A] font-serif font-bold italic flex items-center justify-center cursor-help shrink-0 shadow-xs hover:brightness-125 transition-all select-none`}
        aria-label="Info"
      >
        i
      </button>

      {coords && (
        <div
          className="fixed z-[99999] pointer-events-none px-3.5 py-2.5 bg-[#0D2B55] text-white text-[12px] leading-snug rounded-xl shadow-xl border border-[#1e3a5f]/50 whitespace-normal text-left"
          style={{
            top: coords.top,
            left: coords.left,
            width: `${coords.width}px`,
            transform: coords.showAbove ? 'translateY(-100%)' : 'none',
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.32))'
          }}
        >
          <div
            className={`absolute w-2.5 h-2.5 bg-[#0D2B55] rotate-45 ${
              coords.showAbove ? '-bottom-1' : '-top-1'
            }`}
            style={{ left: `${coords.arrowLeft}px` }}
          />
          <div className="relative z-10 text-left font-normal">{text}</div>
        </div>
      )}
    </div>
  );
}

export default function IctDisciplinarySettingsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newItemName, setNewItemName] = useState('');
  const [adding, setAdding] = useState(false);

  // Inline Edit State
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Remove Modal State
  const [itemToRemove, setItemToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  // Feedback Banner
  const [feedback, setFeedback] = useState(null);

  const fetchItems = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get('/property-items');
      const data = Array.isArray(res.data?.data) ? res.data.data : [];
      setItems(data);
    } catch (err) {
      console.error('Failed to load property items:', err);
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Unable to load property checklist items.'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems(false);
  }, []);

  const showTempFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleAddItem = async (e) => {
    e?.preventDefault();
    const trimmed = newItemName.trim();
    if (!trimmed || adding) return;

    try {
      setAdding(true);
      setFeedback(null);
      const res = await api.post('/property-items', { name: trimmed });
      if (res.data?.success && res.data?.data) {
        setItems((prev) => [...prev, res.data.data]);
        setNewItemName('');
        showTempFeedback('success', `Added "${res.data.data.name}" to property checklist.`);
      }
    } catch (err) {
      console.error('Failed to add property item:', err);
      showTempFeedback('error', err?.response?.data?.message || 'Failed to add property item.');
    } finally {
      setAdding(false);
    }
  };

  const startEditing = (item) => {
    setEditingId(item._id);
    setEditingName(item.name);
    setFeedback(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditingName('');
  };

  const handleSaveEdit = async (item) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      showTempFeedback('error', 'Item name cannot be empty.');
      return;
    }
    if (trimmed === item.name) {
      cancelEditing();
      return;
    }

    try {
      setSavingEdit(true);
      const res = await api.put(`/property-items/${item._id}`, { name: trimmed });
      if (res.data?.success && res.data?.data) {
        setItems((prev) =>
          prev.map((it) => (it._id === item._id ? res.data.data : it))
        );
        cancelEditing();
        showTempFeedback('success', `Updated item to "${res.data.data.name}".`);
      }
    } catch (err) {
      console.error('Failed to update property item:', err);
      showTempFeedback('error', err?.response?.data?.message || 'Failed to rename property item.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!itemToRemove || removing) return;
    try {
      setRemoving(true);
      await api.delete(`/property-items/${itemToRemove._id}`);
      const removedName = itemToRemove.name;
      setItemToRemove(null);
      await fetchItems(true);
      showTempFeedback('success', `Removed "${removedName}" from the checklist.`);
    } catch (err) {
      console.error('Failed to remove property item:', err);
      showTempFeedback('error', err?.response?.data?.message || 'Failed to remove property item.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">
      {/* Page Header */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            Settings
          </h1>
          <TooltipBadge
            size="lg"
            maxWidth={290}
            text="System lists that ICT Admin maintains. Changes apply straight away and are recorded in the Audit Log."
          />
        </div>
        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Company property checklist used on dismissal
        </p>
      </div>

      {/* Status Feedback Banner */}
      {feedback && (
        <div
          className={`mb-4 px-4 py-3 rounded-xl flex items-center justify-between text-xs font-semibold border shadow-2xs animate-in fade-in duration-150 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle size={15} className="text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main White Card */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs p-6 max-w-6xl">
        {/* Card Header */}
        <div className="mb-4">
          <h2 className="text-[16px] font-bold text-[#0D2B55]">
            Property items
          </h2>
          <p className="text-[12px] text-[#7C746C] mt-0.5 font-normal">
            {items.length} {items.length === 1 ? 'item' : 'items'} — the Line Manager ticks these off when a dismissed employee returns company property
          </p>
        </div>

        {/* Checklist Table */}
        <div className="border border-[#E2DDD4] rounded-lg overflow-visible">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold uppercase tracking-wider">
                <th className="px-5 py-3 w-16 rounded-tl-[7px]">#</th>
                <th className="px-5 py-3">ITEM</th>
                <th className="px-5 py-3 text-right w-56 rounded-tr-[7px]"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {loading ? (
                <tr>
                  <td colSpan="3" className="px-5 py-10 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0D2B55]" />
                      <span>Loading property checklist items...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan="3" className="px-5 py-8 text-center text-slate-500 text-xs">
                    No property items configured yet. Add an item below to build the dismissal checklist.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const isEditing = editingId === item._id;
                  return (
                    <tr key={item._id} className="hover:bg-[#FAF8F4]/50 transition-colors">
                      {/* # */}
                      <td className="px-5 py-3.5 font-bold text-[#0D2B55]">
                        {idx + 1}
                      </td>

                      {/* ITEM */}
                      <td className="px-5 py-3 text-slate-800 font-normal">
                        {isEditing ? (
                          <div className="flex items-center gap-2 max-w-md">
                            <input
                              type="text"
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveEdit(item);
                                if (e.key === 'Escape') cancelEditing();
                              }}
                              autoFocus
                              className="w-full bg-white border border-[#0D2B55] rounded-md px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0D2B55]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(item)}
                              disabled={savingEdit}
                              className="px-3 py-1.5 bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold rounded-md flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                            >
                              {savingEdit ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditing}
                              disabled={savingEdit}
                              className="px-2.5 py-1.5 bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-md cursor-pointer shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span>{item.name}</span>
                        )}
                      </td>

                      {/* Edit & Remove Actions */}
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => startEditing(item)}
                            disabled={isEditing}
                            className="bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold px-3 py-1 rounded-md shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                          >
                            Edit
                          </button>
                          <TooltipBadge
                            maxWidth={170}
                            text="Rename this item."
                          />

                          <button
                            type="button"
                            onClick={() => setItemToRemove(item)}
                            className="bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] text-xs font-semibold px-3 py-1 rounded-md shadow-2xs transition-colors cursor-pointer"
                          >
                            Remove
                          </button>
                          <TooltipBadge
                            maxWidth={270}
                            text="Remove this item from the checklist. Items already recorded on past cases are kept."
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Add New Item Bar */}
        <form onSubmit={handleAddItem} className="mt-5">
          <div className="flex items-center gap-2.5">
            <input
              type="text"
              placeholder="New item, e.g. Radio"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              className="flex-1 bg-white border border-[#D5CEBF] rounded-lg px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0D2B55] focus:ring-1 focus:ring-[#0D2B55]"
            />
            <button
              type="submit"
              disabled={adding || !newItemName.trim()}
              className="bg-[#0D2B55] hover:bg-[#153B70] text-white text-xs font-bold px-4 py-2 rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 flex items-center gap-1.5"
            >
              {adding ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Adding...</span>
                </>
              ) : (
                <span>+ Add item</span>
              )}
            </button>
            <TooltipBadge
              maxWidth={240}
              text="Add a new item to the property checklist."
            />
          </div>
          <p className="text-[11px] text-[#8C827A] mt-2 font-normal">
            Removing or renaming an item doesn&apos;t change checklists already saved on past cases.
          </p>
        </form>
      </div>

      {/* Remove Confirmation Modal */}
      {itemToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-[#E2DDD4] flex items-center justify-between bg-[#FAF8F4]">
              <h3 className="font-bold text-[#0D2B55] text-[15px]">
                Remove checklist item
              </h3>
              <button
                type="button"
                onClick={() => setItemToRemove(null)}
                disabled={removing}
                className="p-1 text-slate-400 hover:text-slate-600 rounded transition-colors cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>
            <div className="p-6 text-xs text-slate-700 space-y-3">
              <p>
                Remove <strong className="text-[#0D2B55]">&ldquo;{itemToRemove.name}&rdquo;</strong> from the company property checklist?
              </p>
              <p className="text-[11px] text-[#7C746C]">
                Items already recorded on past cases are kept and will not be affected.
              </p>
            </div>
            <div className="px-6 py-4 border-t border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setItemToRemove(null)}
                disabled={removing}
                className="px-4 py-1.5 bg-white border border-[#D5CEBF] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                disabled={removing}
                className="px-4 py-1.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {removing && <Loader2 size={12} className="animate-spin" />}
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
