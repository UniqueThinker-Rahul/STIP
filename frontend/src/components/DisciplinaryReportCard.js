'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Shared Disciplinary Report card rendered in both HR and CEO Reports panels.
 */
export default function DisciplinaryReportCard({
  year,
  onYearChange,
  isManualYear,
  onToggleManualYear,
  quarter,
  onQuarterChange,
  exportingState,
  onDownload
}) {
  const currentYear = new Date().getFullYear();
  const dynamicYears = [
    currentYear - 2,
    currentYear - 1,
    currentYear,
    currentYear + 1
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
      <div className="p-6 flex-grow flex flex-col">
        <div className="text-4xl mb-4">⚖️</div>
        <div className="text-[16px] font-bold text-slate-900 mb-2">Disciplinary Report</div>
        <div className="text-xs text-slate-500 leading-relaxed mb-4">
          Complete register of disciplinary cases including Quarter, Case Registration ID, Company Code, Name, Nature of Offence, Office Stations, Case Creation Date, Case Closing Date, and Disciplinary Status.
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3 mb-4">
          <div>
            <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
              Select Year:
            </label>
            <select
              value={isManualYear ? 'Manual Entry' : year}
              onChange={(e) => {
                if (e.target.value === 'Manual Entry') {
                  onToggleManualYear(true);
                  onYearChange('');
                } else {
                  onToggleManualYear(false);
                  onYearChange(e.target.value);
                }
              }}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="ALL">All Years</option>
              {dynamicYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
              <option value="Manual Entry">Manual Entry</option>
            </select>

            {isManualYear && (
              <input
                type="number"
                placeholder={`e.g. ${currentYear}`}
                value={year}
                onChange={(e) => onYearChange(e.target.value)}
                className="w-full mt-2 p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
              />
            )}
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
              Select Quarter:
            </label>
            <select
              value={quarter}
              onChange={(e) => onQuarterChange(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="ALL">All Quarters (Q1 - Q4)</option>
              <option value="Q1">Q1</option>
              <option value="Q2">Q2</option>
              <option value="Q3">Q3</option>
              <option value="Q4">Q4</option>
            </select>
          </div>
        </div>

        <div className="mt-auto">
          <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">
            ✓ Available any time
          </span>
        </div>
      </div>

      <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
        <button
          type="button"
          onClick={() => onDownload('disciplinary', 'PDF')}
          disabled={exportingState.key !== null}
          className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
        >
          {exportingState.key === 'disciplinary' && exportingState.format === 'PDF' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            'PDF'
          )}{' '}
          Download
        </button>
        <button
          type="button"
          onClick={() => onDownload('disciplinary', 'CSV')}
          disabled={exportingState.key !== null}
          className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
        >
          {exportingState.key === 'disciplinary' && exportingState.format === 'CSV' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
          ) : (
            'CSV'
          )}{' '}
          Download
        </button>
      </div>
    </div>
  );
}
