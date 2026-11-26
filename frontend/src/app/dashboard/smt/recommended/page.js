"use client";

import React, { useState, useEffect } from "react";
import { Info, Loader2 } from "lucide-react";
import api from "../../../../lib/api";

const ACTIONS = {
  A: "Admonishment (verbal warning)",
  R: "Written warning",
  S3: "3-day suspension (unpaid)",
  S10: "10-day suspension (unpaid)",
  S20: "20-day suspension (unpaid)",
  D: "Dismissal"
};

const getActionCode = (actionText) => {
  if (!actionText) return "";
  const trimmed = String(actionText).trim();
  const prefixMatch = trimmed.match(/^(S20|S10|S3|A|R|D)\b/i);
  if (prefixMatch) {
    return prefixMatch[1].toUpperCase();
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes("admonishment") || lower.includes("verbal")) return "A";
  if (lower.includes("written")) return "R";
  if (lower.includes("3-day")) return "S3";
  if (lower.includes("10-day")) return "S10";
  if (lower.includes("20-day")) return "S20";
  if (lower.includes("dismissal")) return "D";
  return "";
};

const getActionLabel = (actionText) => {
  if (!actionText) return "";
  const trimmed = String(actionText).trim();
  const stripped = trimmed.replace(/^(S20|S10|S3|A|R|D)\s*[—-]\s*/i, "").trim();
  return stripped || trimmed;
};

const getSmtRecommendedText = (c) =>
  c?.smtRecommendation?.action ||
  c?.smtRecommendation?.recommendedAction ||
  "";

const hasSmtRecommended = (c) =>
  Boolean(
    String(getSmtRecommendedText(c)).trim() ||
    String(c?.smtRecommendation?.rationale || "").trim() ||
    c?.smtRecommendation?.recommendedAt ||
    c?.forwardedToSmtAt
  );

export default function SmtRecommendedPage() {
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState([]);
  const [showInfo, setShowInfo] = useState(true);
  const [showTooltip, setShowTooltip] = useState(false);

  useEffect(() => {
    fetchRecommendedCases();
  }, []);

  const fetchRecommendedCases = async () => {
    try {
      setLoading(true);
      const res = await api.get("/disciplinary/hr-queue");
      const allCases = Array.isArray(res.data?.data) ? res.data.data : [];
      const recommendedCases = allCases.filter(
        (c) =>
          hasSmtRecommended(c) &&
          (c.hrWorkflowStatus === "WITH_CEO" ||
            c.hrWorkflowStatus === "CLOSED" ||
            c.status === "CLOSED" ||
            Boolean(c.forwardedToCeoAt))
      );
      setCases(recommendedCases);
    } catch (error) {
      console.error("Failed to fetch SMT recommended cases:", error);
      setCases([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F3EE]">
        <Loader2 className="w-9 h-9 animate-spin text-[#0D2B55]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6 sm:p-8 font-sans text-slate-800 pb-24">
      {/* Header */}
      <div className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[26px] font-bold text-[#0D2B55] tracking-tight">
            Recommended
          </h1>

          {/* Interactive Info Icon with Tooltip */}
          <div
            className="relative inline-flex items-center group"
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
          >
            <button
              type="button"
              className="inline-flex items-center justify-center w-[20px] h-[20px] rounded-full bg-[#0D2B55] text-[#E7C96A] text-[11px] font-bold italic shadow-xs cursor-pointer hover:opacity-90 transition-opacity focus:outline-none"
              aria-label="Recommended Information"
            >
              i
            </button>

            {/* Hover Tooltip Popover */}
            {showTooltip && (
              <div className="absolute left-0 top-[calc(100%+6px)] z-50 animate-in fade-in zoom-in-95 duration-150 pointer-events-none">
                {/* Upward caret arrow */}
                <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[6px] border-b-[#0D2B55] ml-[4px]" />
                {/* Tooltip content box */}
                <div className="bg-[#0D2B55] text-white text-[12.5px] font-normal leading-snug px-3.5 py-2.5 rounded-[10px] shadow-2xl w-[285px] -mt-[1px]">
                  Cases the SMT has recommended on and sent to the CEO, with the CEO’s final decision.
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-[13px] text-[#7C746C] mt-1 font-normal">
          Cases the SMT has recommended on and sent to the CEO
        </p>
      </div>

      {/* Collapsible Info Box */}
      {showInfo ? (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-4 mb-6 shadow-xs transition-all">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="bg-[#3B82F6] text-white rounded-[4px] w-4 h-4 inline-flex items-center justify-center text-[10px] font-bold shadow-xs">
                i
              </span>
              <h2 className="font-bold text-[#0D2B55] text-[14px]">
                How Recommended works
              </h2>
              <span className="bg-[#FFEDD5] text-[#C2410C] text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                SMT
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              className="text-[12px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
            >
              Hide
            </button>
          </div>
          <ul className="text-[13px] text-[#4A5568] space-y-1.5 list-disc pl-5 ml-1 leading-relaxed">
            <li>Cases the SMT has already recommended on and sent to the CEO.</li>
            <li>Shows your recommended action and rationale, and the CEO&apos;s final decision once made.</li>
          </ul>
        </div>
      ) : (
        <div className="bg-[#FAF8F4] border border-[#E2DDD4] border-l-4 border-l-[#C9A84C] rounded-xl px-5 py-3 mb-6 flex items-center justify-between shadow-xs transition-all">
          <div className="flex items-center gap-2.5">
            <span className="bg-[#3B82F6] text-white rounded-[4px] w-4 h-4 inline-flex items-center justify-center text-[10px] font-bold shadow-xs">
              i
            </span>
            <h2 className="font-bold text-[#0D2B55] text-[14px]">
              How Recommended works
            </h2>
            <span className="bg-[#FFEDD5] text-[#C2410C] text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
              SMT
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            className="text-[12px] text-[#7C746C] hover:text-[#0D2B55] font-semibold transition-colors cursor-pointer"
          >
            Show
          </button>
        </div>
      )}

      {/* Table Container */}
      <div className="bg-white border border-[#E2DDD4] rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0D2B55] text-[#E8C96A] text-[11px] font-bold uppercase tracking-wider border-b border-[#0D2B55]">
                <th className="py-3.5 px-6 whitespace-nowrap">CASE</th>
                <th className="py-3.5 px-6 whitespace-nowrap">EMPLOYEE</th>
                <th className="py-3.5 px-6 whitespace-nowrap">OFFENCE</th>
                <th className="py-3.5 px-6 whitespace-nowrap">SMT RECOMMENDED</th>
                <th className="py-3.5 px-6 whitespace-nowrap">CEO DECISION</th>
                <th className="py-3.5 px-6 whitespace-nowrap">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6] text-[13px]">
              {cases.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 px-6 text-center text-slate-400 text-[13px]"
                  >
                    No cases have been recommended to the CEO yet.
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const caseCode =
                    c.caseId ||
                    (c._id ? `DC-${String(c._id).slice(-4).toUpperCase()}` : "");
                  const employeeName =
                    c.employeeName ||
                    `${c.employeeId?.personalDetails?.firstName || ""} ${
                      c.employeeId?.personalDetails?.lastName || ""
                    }`.trim();
                  const primaryOffence = c.offences?.[0] || {};
                  const offenceTitle = primaryOffence.offence || "";
                  const offenceCategory =
                    primaryOffence.category || primaryOffence.type || "";

                  const smtRaw = getSmtRecommendedText(c);
                  const smtCode = getActionCode(smtRaw);
                  const smtLabel = getActionLabel(smtRaw);

                  const isClosed =
                    c.hrWorkflowStatus === "CLOSED" || c.status === "CLOSED";
                  const ceoDecisionText =
                    c.ceoDecision?.finalAction ||
                    c.ceoDecision?.action ||
                    c.finalAction ||
                    c.ceoDecisionLabel ||
                    "";
                  const ceoCode = getActionCode(ceoDecisionText) || smtCode;
                  const ceoLabel = getActionLabel(ceoDecisionText);

                  return (
                    <tr
                      key={c._id}
                      className="hover:bg-[#FAF8F5] transition-colors align-middle"
                    >
                      <td className="py-4 px-6 font-bold text-[#0D2B55] whitespace-nowrap">
                        {caseCode}
                      </td>
                      <td className="py-4 px-6 font-bold text-slate-900 whitespace-nowrap">
                        {employeeName}
                      </td>
                      <td className="py-4 px-6 text-slate-700">
                        <span>{offenceTitle}</span>
                        {offenceCategory ? (
                          <span className="text-[12px] text-slate-400 font-normal ml-0.5">
                            {offenceCategory}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {smtCode ? (
                            <span className="bg-[#FEE2E2] text-[#DC2626] text-[11px] font-bold px-1.5 py-0.5 rounded-[4px] min-w-[20px] text-center">
                              {smtCode}
                            </span>
                          ) : null}
                          <span className="text-slate-800 font-normal">
                            {smtLabel || ACTIONS[smtCode] || smtRaw || "Dismissal"}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        {isClosed ? (
                          <div className="inline-flex items-center gap-2">
                            {ceoCode ? (
                              <span className="bg-[#FEE2E2] text-[#DC2626] text-[11px] font-bold px-1.5 py-0.5 rounded-[4px] min-w-[20px] text-center">
                                {ceoCode}
                              </span>
                            ) : null}
                            <span className="text-slate-800 font-normal">
                              {ceoDecisionText?.toLowerCase().includes("ceo")
                                ? ceoDecisionText
                                : ceoLabel
                                ? `${ceoLabel} upheld by CEO`
                                : smtLabel
                                ? `${smtLabel} upheld by CEO`
                                : "Dismissal upheld by CEO"}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-normal">Awaiting CEO</span>
                        )}
                      </td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        {isClosed ? (
                          <span className="inline-flex items-center bg-[#D1FAE5] text-[#065F46] text-[11px] font-bold px-3 py-1 rounded-full whitespace-nowrap">
                            Closed
                          </span>
                        ) : (
                          <span className="inline-flex items-center bg-[#EDE9FE] text-[#6D28D9] text-[11px] font-bold px-3 py-1 rounded-full whitespace-nowrap">
                            With CEO
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Action Buttons in Bottom Right */}
      <div className="fixed bottom-6 right-6 flex flex-col items-end gap-2.5 z-40">
        <button
          type="button"
          className="bg-[#C9A84C] hover:bg-[#b8953d] text-[#0D2B55] text-xs font-bold px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full bg-white inline-block"></span>
          Help
        </button>
        <button
          type="button"
          className="bg-[#0D2B55] hover:bg-[#153b75] text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
        >
          <span className="font-bold">?</span> Guided tour
        </button>
      </div>
    </div>
  );
}
