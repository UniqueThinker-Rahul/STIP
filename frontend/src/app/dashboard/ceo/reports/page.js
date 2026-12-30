'use client';

import React, { useState, useEffect } from 'react';
import { Download, Loader2, Info, Lock, Eye, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../../../../lib/api';
import { getRawIprfScore } from '../../../../lib/iprf';
import usePersistentFilter from '../../../../hooks/usePersistentFilter';
import {
  fetchDisciplinaryCases,
  buildDisciplinaryReportData,
  DISCIPLINARY_PDF_COLUMN_STYLES
} from '../../../../lib/disciplinaryReport';
import DisciplinaryReportCard from '../../../../components/DisciplinaryReportCard';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const getProRata = (hireDate, year) => {
  if (!hireDate || !year) return null;
  const dateStr = String(hireDate instanceof Date ? hireDate.toISOString() : hireDate).slice(0, 10);
  const [y, m] = dateStr.split('-').map(Number);
  const targetYear = Number(year);
  if (!y || !m || !targetYear) return null;
  let months;
  if (y < targetYear) months = 12;
  else if (y > targetYear) months = 0;
  else months = 13 - m;
  return { months, proRata: Number((months / 12).toFixed(3)) };
};

const CRITERIA_ITEMS = [
  {
    key: 'deliveredResults',
    label: 'Delivered Expected Results',
    matches: ['Delivered Expected Results:', 'Delivered Results:'],
    aliases: ['delivered expected results', 'delivered results', 'expected results', 'results', 'deliveredresults']
  },
  {
    key: 'behaviors',
    label: 'Demonstrated Initiative',
    matches: ['Behaviors & Initiative:', 'Demonstrated Initiative:', 'Behaviors and Initiative:'],
    aliases: ['demonstrated initiative', 'behaviors & initiative', 'behaviors and initiative', 'initiative', 'behaviors']
  },
  {
    key: 'safeWorking',
    label: 'Demonstrated Safe Working',
    matches: ['Safe Working:', 'Demonstrated Safe Working:'],
    aliases: ['demonstrated safe working', 'safe working', 'safety', 'safeworking']
  },
  {
    key: 'jobCompetence',
    label: 'Job Competence',
    matches: ['Job Competence:'],
    aliases: ['job competence', 'competence', 'jobcompetence']
  },
  {
    key: 'dependability',
    label: 'Dependability',
    matches: ['Dependability:'],
    aliases: ['dependability']
  },
  {
    key: 'adaptability',
    label: 'Adaptability',
    matches: ['Adaptability:'],
    aliases: ['adaptability']
  }
];

const parseComments = (combinedString) => {
  if (!combinedString || typeof combinedString !== 'string') return {};
  const comments = {};

  const labels = CRITERIA_ITEMS.map((item) => ({
    key: item.key,
    matches: item.matches
  }));

  const foundLabels = [];
  labels.forEach((labelDef) => {
    let bestIdx = -1;
    let bestMatch = '';
    for (const matchStr of labelDef.matches) {
      const idx = combinedString.indexOf(matchStr);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
        bestMatch = matchStr;
      }
    }
    if (bestIdx !== -1) {
      foundLabels.push({ key: labelDef.key, index: bestIdx, match: bestMatch });
    }
  });

  foundLabels.sort((a, b) => a.index - b.index);

  foundLabels.forEach((label, i) => {
    const start = label.index + label.match.length;
    if (i + 1 < foundLabels.length) {
      const nextLabelIdx = foundLabels[i + 1].index;
      let content = combinedString.substring(start, nextLabelIdx);
      content = content.replace(/\s*\d+\.\s*$/, '');
      comments[label.key] = content.trim();
    } else {
      comments[label.key] = combinedString.substring(start).trim();
    }
  });

  return comments;
};

const formatCommentDate = (app) => {
  const rawDate =
    app?.updatedAt ||
    app?.createdAt ||
    app?.managerCommentDate ||
    app?.commentsDate ||
    app?.commentDate ||
    app?.managerReviewDate ||
    app?.reviewedAt ||
    null;

  if (!rawDate) return '—';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const extractCriterionComment = (app, parsedFromNarrative, criterion) => {
  if (parsedFromNarrative[criterion.key]) {
    return parsedFromNarrative[criterion.key];
  }

  const scoreComment =
    app?.scores?.[criterion.key]?.comment ||
    app?.scores?.[criterion.key]?.managerComment ||
    app?.scores?.[criterion.key]?.justification ||
    app?.scores?.[criterion.key]?.remarks;
  if (typeof scoreComment === 'string' && scoreComment.trim()) {
    return scoreComment.trim();
  }

  const candidateCollections = [
    app?.criteriaScores,
    app?.criteriaBreakdown,
    app?.criteriaEvaluations,
    app?.appraisalCriteria,
    app?.criteria,
    app?.evaluations,
    app?.kpaScores,
    app?.kpaItems
  ];

  for (const col of candidateCollections) {
    if (!col) continue;
    if (Array.isArray(col)) {
      const matched = col.find((item) => {
        const name = String(
          item?.criterionName ||
          item?.criterion ||
          item?.kpa ||
          item?.area ||
          item?.name ||
          item?.title ||
          ''
        )
          .toLowerCase()
          .trim();
        return (
          name === criterion.label.toLowerCase() ||
          criterion.aliases.some((alias) => name.includes(alias))
        );
      });
      if (matched) {
        const txt =
          matched.comment ||
          matched.managerComment ||
          matched.justification ||
          matched.remarks ||
          matched.feedback ||
          '';
        if (typeof txt === 'string' && txt.trim()) return txt.trim();
      }
    } else if (typeof col === 'object') {
      for (const [k, v] of Object.entries(col)) {
        const normKey = String(k).toLowerCase().trim();
        if (
          normKey === criterion.key.toLowerCase() ||
          normKey === criterion.label.toLowerCase() ||
          criterion.aliases.some((alias) => normKey.includes(alias))
        ) {
          if (typeof v === 'string' && v.trim()) return v.trim();
          if (v && typeof v === 'object') {
            const txt = v.comment || v.managerComment || v.justification || v.remarks || v.feedback || '';
            if (typeof txt === 'string' && txt.trim()) return txt.trim();
          }
        }
      }
    }
  }

  return '—';
};

const extractConclusionComment = (app, hasParsedComments) => {
  const parts = [];
  const general = app?.narrative?.generalComments;
  if (typeof general === 'string' && general.trim() && !hasParsedComments) {
    parts.push(general.trim());
  }
  const epJust = app?.narrative?.epJustification;
  if (typeof epJust === 'string' && epJust.trim()) {
    parts.push(`EP Justification: ${epJust.trim()}`);
  }
  const hrComm = app?.narrative?.hrComments;
  if (typeof hrComm === 'string' && hrComm.trim()) {
    parts.push(`HR / Admin Notes: ${hrComm.trim()}`);
  }

  if (parts.length > 0) return parts.join(' | ');

  const fallback =
    app?.conclusionComment ||
    app?.overallComment ||
    app?.managerComment ||
    app?.conclusion ||
    '';
  return typeof fallback === 'string' && fallback.trim() ? fallback.trim() : '—';
};

const resolveEmployeeManagerName = (u, app, allUsers = []) => {
  const appMgrName = `${app?.managerId?.personalDetails?.firstName || ''} ${app?.managerId?.personalDetails?.lastName || ''}`.trim();
  if (appMgrName) return appMgrName;

  const repTo = u?.employmentDetails?.reportingTo;
  if (repTo) {
    if (typeof repTo === 'object' && repTo.personalDetails) {
      const full = `${repTo.personalDetails.firstName || ''} ${repTo.personalDetails.lastName || ''}`.trim();
      if (full) return full;
    }
    const foundMgr = allUsers.find((s) => String(s._id) === String(repTo?._id || repTo));
    if (foundMgr) {
      const full = `${foundMgr.personalDetails?.firstName || ''} ${foundMgr.personalDetails?.lastName || ''}`.trim();
      if (full) return full;
    }
  }

  if (u?.employmentDetails?.rawManagerName) {
    return String(u.employmentDetails.rawManagerName).trim();
  }

  return 'Unassigned';
};

const getNumericRatingValue = (app) => {
  if (!app) return null;
  const computedRaw = getRawIprfScore(app);
  if (computedRaw !== null) {
    return computedRaw;
  }

  const rawScore =
    app?.calculatedResults?.finalIprfScore ??
    app?.finalIprfScore ??
    app?.iprfScore ??
    app?.score ??
    null;

  if (rawScore !== null && rawScore !== undefined && rawScore !== '' && !Number.isNaN(Number(rawScore))) {
    return Number(rawScore);
  }

  const ratingStr = String(
    app?.calculatedResults?.ratingCode ||
    app?.calculatedResults?.rating ||
    app?.overallRating ||
    app?.rating ||
    ''
  ).toUpperCase();

  if (ratingStr.includes('LS') || ratingStr.includes('LESS THAN SATISFACTORY')) return 0.0;
  if (ratingStr.includes('NI') || ratingStr.includes('NEEDS IMPROVEMENT')) return 0.7;
  if (ratingStr.includes('EP') || ratingStr.includes('EXCEEDS')) return 1.3;
  if (ratingStr === 'E' || ratingStr.includes('EFFECTIVE')) return 1.0;

  return null;
};

const buildManagerCommentsRecords = (allUsers, relevantAppraisals, filterOptions = {}) => {
  const { selectedManager = '', onlyBelowOne = true } = filterOptions;
  const activeEmployees = allUsers.filter(
    (u) => u.employmentDetails?.isActive && u.security?.role !== 'CEO'
  );

  const filteredRecords = [];

  activeEmployees.forEach((u) => {
    const app = relevantAppraisals.find(
      (a) => String(a.employeeId?._id || a.employeeId) === String(u._id)
    );

    const empId = u.employeeId || app?.employeeId?.employeeId || 'N/A';
    const empName =
      `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim() ||
      'Unknown Employee';
    const jobTitle = u.employmentDetails?.jobTitle || 'N/A';
    const deptOrCompany = u.employmentDetails?.department || u.companyCode || 'FSM';
    const mgrName = resolveEmployeeManagerName(u, app, allUsers);

    if (selectedManager && mgrName !== selectedManager) {
      return;
    }

    const numericRating = getNumericRatingValue(app);
    if (onlyBelowOne && (numericRating === null || numericRating >= 1)) {
      return;
    }

    const commentDate = app ? formatCommentDate(app) : '—';
    const parsedFromNarrative = app ? parseComments(app.narrative?.generalComments) : {};
    const hasParsedComments = Object.keys(parsedFromNarrative).length > 0;

    const criterionComments = {};
    CRITERIA_ITEMS.forEach((item) => {
      criterionComments[item.key] = app
        ? extractCriterionComment(app, parsedFromNarrative, item)
        : '—';
    });

    const conclusionComment = app ? extractConclusionComment(app, hasParsedComments) : '—';

    filteredRecords.push({
      serialNo: filteredRecords.length + 1,
      employeeId: empId,
      employeeName: empName,
      jobTitle,
      departmentCompany: deptOrCompany,
      managerName: mgrName,
      ratingScore: numericRating !== null ? numericRating.toFixed(3) : '—',
      commentDate,
      criterionComments,
      conclusionComment,
      hasAppraisal: Boolean(app)
    });
  });

  return filteredRecords;
};

const generateStyledExcelXml = (title, columns, rows) => {
  const sanitize = (val) => {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  };

  let xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF" ss:FontName="Calibri" ss:Size="11"/>
   <Interior ss:Color="#0D2B55" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1E293B"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1E293B"/>
   </Borders>
  </Style>
  <Style ss:ID="EvenRow">
   <Font ss:Color="#1E293B" ss:FontName="Calibri" ss:Size="10"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="OddRow">
   <Font ss:Color="#1E293B" ss:FontName="Calibri" ss:Size="10"/>
   <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="EvenRowCenter">
   <Font ss:Color="#1E293B" ss:FontName="Calibri" ss:Size="10"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
  <Style ss:ID="OddRowCenter">
   <Font ss:Color="#1E293B" ss:FontName="Calibri" ss:Size="10"/>
   <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>
 </Styles>
 <Worksheet ss:Name="Line Manager Comments">
  <Table ss:DefaultRowHeight="20">
`;

  const colWidths = [45, 75, 130, 140, 100, 120, 85, 200, 200, 200, 200, 200, 200, 220];
  colWidths.forEach((w) => {
    xml += `   <Column ss:Width="${w}"/>\n`;
  });

  xml += `   <Row ss:Height="28" ss:StyleID="Header">\n`;
  columns.forEach((col) => {
    xml += `    <Cell><Data ss:Type="String">${sanitize(col)}</Data></Cell>\n`;
  });
  xml += `   </Row>\n`;

  rows.forEach((row, rIdx) => {
    const isOdd = rIdx % 2 === 1;
    xml += `   <Row ss:StyleID="${isOdd ? 'OddRow' : 'EvenRow'}">\n`;
    row.forEach((cell, cIdx) => {
      const isNum = typeof cell === 'number' || (cIdx === 0 && !isNaN(Number(cell)));
      const cellStyle =
        cIdx === 0 || cIdx === 1
          ? isOdd
            ? 'OddRowCenter'
            : 'EvenRowCenter'
          : isOdd
            ? 'OddRow'
            : 'EvenRow';
      xml += `    <Cell ss:StyleID="${cellStyle}"><Data ss:Type="${isNum ? 'Number' : 'String'}">${sanitize(
        cell
      )}</Data></Cell>\n`;
    });
    xml += `   </Row>\n`;
  });

  xml += `  </Table>
 </Worksheet>
</Workbook>`;

  return xml;
};

// Rating definitions and description mappings
const RATING_DEFINITIONS = {
  ALL: {
    code: 'ALL',
    scoreLabel: '0.0 - 1.3+',
    title: 'All Performance Ratings',
    fullLabel: 'All Performance Ratings (LS, NI, E, EP)',
    description: 'Consolidated report including all evaluated staff across all performance levels.'
  },
  NI: {
    code: 'NI',
    scoreLabel: '0.7',
    title: 'Needs Improvement',
    fullLabel: '0.7 — NI (Needs Improvement)',
    description: 'Possesses basic understanding but hits technical gaps when working through non-standard system dependencies.'
  },
  LS: {
    code: 'LS',
    scoreLabel: '0.0',
    title: 'Less Than Satisfactory',
    fullLabel: '0.0 — LS (Less Than Satisfactory)',
    description: 'Lacks core technical competencies required for execution. Causes high frequency of errors requiring operational rebuilds.'
  },
  E: {
    code: 'E',
    scoreLabel: '1.0',
    title: 'Fully Effective',
    fullLabel: '1.0 — E (Fully Effective)',
    description: 'Demonstrates total mastery over the required domain logic, completing technical tasks cleanly without design bugs.'
  },
  EP: {
    code: 'EP',
    scoreLabel: '1.3',
    title: 'Exceeds Performance',
    fullLabel: '1.3 — EP (Exceeds Performance)',
    description: 'Serves as an organizational subject matter expert, resolving complex architecture problems and designing framework workarounds.'
  }
};

export default function CEOReports() {
  const [quarters, setQuarters] = useState([]);
  const [scorecards, setScorecards] = useState([]);
  const [activeQuarterMetrics, setActiveQuarterMetrics] = useState(null);
  const [selectedFilterYear, setSelectedFilterYear] = usePersistentFilter('ceo_reports_filter_year', '');
  const [isManualFilterYear, setIsManualFilterYear] = useState(false);
  const [selectedQuarterId, setSelectedQuarterId] = usePersistentFilter('ceo_reports_qtr_id', '');
  const [selectedPerformanceFilter, setSelectedPerformanceFilter] = useState('NI');
  const [selectedPerformanceYear, setSelectedPerformanceYear] = useState('');
  const [selectedPerformanceQuarter, setSelectedPerformanceQuarter] = useState('ALL');
  const [activeQuarterData, setActiveQuarterData] = useState(null);

  // Line Manager Comments & Criteria Breakdown filter states
  const [annualYearInput, setAnnualYearInput] = useState('');
  const [checkedAnnualYear, setCheckedAnnualYear] = useState('');
  const [annualYearStatus, setAnnualYearStatus] = useState('');

  // Disciplinary Report filter states
  const [selectedDisciplinaryYear, setSelectedDisciplinaryYear] = useState('ALL');
  const [selectedDisciplinaryQuarter, setSelectedDisciplinaryQuarter] = useState('ALL');
  const [isManualDisciplinaryYear, setIsManualDisciplinaryYear] = useState(false);

  const [loading, setLoading] = useState(true);
  const [exportingState, setExportingState] = useState({ key: null, format: null });
  const [modal, setModal] = useState({ show: false, icon: '', title: '', detail: '' });

  const [commentsViewer, setCommentsViewer] = useState({
    open: false,
    loading: false,
    quarterLabel: '',
    records: [],
    selectedEmployeeKey: ''
  });

  const [isManualYear, setIsManualYear] = useState(false);

  const availableYears = Array.from(new Set(quarters.map(q => q.year).filter(Boolean))).sort((a, b) => String(b).localeCompare(String(a)));
  const currentCalendarYear = new Date().getFullYear();
  const topYearOptions = Array.from(
    new Set([
      currentCalendarYear - 2,
      currentCalendarYear - 1,
      currentCalendarYear,
      currentCalendarYear + 1,
      ...availableYears.map(y => Number(y)).filter(Boolean)
    ])
  ).sort((a, b) => b - a);
  const effectiveFilterYear = String(selectedFilterYear || '').trim();
  const filteredQuarters = effectiveFilterYear
    ? quarters.filter(q => String(q.year) === effectiveFilterYear)
    : quarters;
  const activePerformanceYear = selectedPerformanceYear || (availableYears.length > 0 ? availableYears[0] : new Date().getFullYear().toString());

  // Dynamic multi-field scorecard lock inspector (matches ceo/kpa and ceo/QuarterlyScorecard)
  const checkIsQuarterLocked = (qData, scorecardsList = [], metricData = null) => {
    if (!qData) return false;

    if (
      qData.isLocked === true ||
      qData.isLocked === 'true' ||
      qData.isScorecardLocked === true ||
      qData.isScorecardLocked === 'true' ||
      qData.isKpaLocked === true ||
      qData.isKpaLocked === 'true' ||
      qData.scorecardLocked === true ||
      qData.kpaLocked === true ||
      qData.locked === true ||
      qData.locked === 'true'
    ) {
      return true;
    }

    const statusStr = String(qData.status || qData.state || '').toUpperCase();
    if (['LOCKED', 'LOCKED_BY_CEO', 'COMPLETED', 'APPROVED', 'CLOSED', 'FINALIZED'].includes(statusStr)) {
      return true;
    }

    if (metricData && (metricData.locked === true || metricData.locked === 'true')) {
      return true;
    }

    const qNumMatch = String(qData.name || '').match(/Q([1-4])/i);
    const qLabel = qNumMatch ? `Q${qNumMatch[1]}` : '';

    if (scorecardsList && scorecardsList.length > 0) {
      const matchingScorecard = scorecardsList.find((s) => {
        if ((s.quarterId?._id || s.quarterId) === qData._id) return true;
        const dQ = String(s.quarter || s.period?.quarter || '').trim().toUpperCase();
        const normalizedDQ = dQ && !dQ.startsWith('Q') ? `Q${dQ}` : dQ;
        const yearMatches = s.year === undefined || Number(s.year) === Number(qData.year);
        return Boolean(qLabel && normalizedDQ === qLabel && yearMatches);
      });
      if (matchingScorecard) {
        if (
          matchingScorecard.isLocked === true ||
          matchingScorecard.isLocked === 'true' ||
          matchingScorecard.locked === true ||
          matchingScorecard.locked === 'true' ||
          ['LOCKED', 'LOCKED_BY_CEO', 'COMPLETED', 'APPROVED', 'FINALIZED'].includes(String(matchingScorecard.status).toUpperCase())
        ) {
          return true;
        }
      }
    }

    const jsonStr = JSON.stringify(qData).toLowerCase();
    if (
      jsonStr.includes('"islocked":true') ||
      jsonStr.includes('"islocked":"true"') ||
      jsonStr.includes('"isscorecardlocked":true') ||
      jsonStr.includes('"iskpalocked":true') ||
      jsonStr.includes('"scorecardlocked":true') ||
      jsonStr.includes('"status":"locked"')
    ) {
      return true;
    }

    return false;
  };

  // Helper to categorize dynamic DB performance rating code
  const getAppraisalRatingCode = (app) => {
    const ratingStr = String(
      app.calculatedResults?.ratingCode ||
      app.calculatedResults?.rating ||
      app.overallRating ||
      app.rating ||
      ''
    ).toUpperCase();

    if (ratingStr.includes('LS') || ratingStr.includes('LESS THAN SATISFACTORY')) return 'LS';
    if (ratingStr.includes('NI') || ratingStr.includes('NEEDS IMPROVEMENT')) return 'NI';
    if (ratingStr.includes('EP') || ratingStr.includes('EXCEEDS')) return 'EP';
    if (ratingStr === 'E' || ratingStr.includes('EFFECTIVE')) return 'E';

    const score = typeof app.calculatedResults?.finalIprfScore === 'number'
      ? app.calculatedResults.finalIprfScore
      : parseFloat(app.calculatedResults?.finalIprfScore || 0);

    if (score >= 1.3) return 'EP';
    if (score >= 1.0) return 'E';
    if (score >= 0.35 || score === 0.7) return 'NI';
    return 'LS';
  };

  const extractQuarterNumber = (q) => {
    if (!q) return null;
    if (typeof q === 'number' && q >= 1 && q <= 4) return q;
    const str = String(q?.name || q || '');
    const match = str.match(/q\s*([1-4])/i) || str.match(/quarter\s*([1-4])/i);
    if (match) return Number(match[1]);
    const numericMatch = str.trim().match(/^([1-4])$/);
    return numericMatch ? Number(numericMatch[1]) : null;
  };

  const resolveEmployeeProRata = (u, targetYear) => {
    const hireDate =
      u?.employmentDetails?.lastHireDate ||
      u?.employmentDetails?.dateOfHire ||
      u?.employmentDetails?.hireDate ||
      u?.lastHireDate ||
      u?.dateOfHire ||
      u?.hireDate ||
      null;

    const monthlyCalc = getProRata(hireDate, targetYear);
    if (monthlyCalc) {
      return monthlyCalc.proRata;
    }

    const prMonths = u?.employmentDetails?.prorateValue ?? 12;
    return Number((Number(prMonths) / 12).toFixed(3));
  };

  const fetchAllFourQuarterCPs = async (reportYear, createdQuarters) => {
    const cpByQuarter = { 1: null, 2: null, 3: null, 4: null };
    const monthByQuarter = { 1: 3, 2: 6, 3: 9, 4: 12 };

    await Promise.all([1, 2, 3, 4].map(async (qNum) => {
      try {
        const res = await api.get(`/company-metrics/${reportYear}/${monthByQuarter[qNum]}`);
        const mData = res.data?.data;

        if (mData) {
          const kpaActuals = [
            mData.financialResilience,
            mData.operationalEffectiveness,
            mData.humanCapital,
            mData.safetyEnvironment,
            mData.reputationalCapital
          ];

          const anyKpaEntered = kpaActuals.some(v => v !== null && v !== undefined && v !== '');

          if (anyKpaEntered) {
            const calcBscRaw = kpaActuals.reduce((sum, val, idx) => {
              const maxPts = [120, 400, 230, 110, 27][idx];
              const pts = ((Number(val) || 0) / 100) * maxPts;
              return sum + Number(pts.toFixed(1));
            }, 0);
            const rawCp = calcBscRaw / 100;
            cpByQuarter[qNum] = Number((Math.round((rawCp + Number.EPSILON) * 100) / 100).toFixed(2));
            return;
          }

          const directCp = mData.cpPct ?? mData.companyPerformance ?? mData.cp;
          if (directCp !== undefined && directCp !== null && directCp !== '' && !Number.isNaN(Number(directCp))) {
            cpByQuarter[qNum] = Number(Number(directCp).toFixed(2));
            return;
          }
        }
      } catch (e) {
        // Fallback to quarter record if metrics endpoint is unavailable
      }

      const matchedQtr = (createdQuarters || []).find(
        (q) => extractQuarterNumber(q) === qNum && String(q?.year || reportYear) === String(reportYear)
      );
      const qtrCp = matchedQtr?.cpPct ?? matchedQtr?.companyPerformance ?? matchedQtr?.cp;
      if (qtrCp !== undefined && qtrCp !== null && qtrCp !== '' && !Number.isNaN(Number(qtrCp))) {
        cpByQuarter[qNum] = Number(Number(qtrCp).toFixed(2));
      }
    }));

    return cpByQuarter;
  };

  const buildQuarterlyPerformanceDataset = (allUsers, allAppraisals, createdQuarters, cpByQuarter) => {
    const reportYear =
      activeQuarterData?.year ||
      (createdQuarters || []).find((q) => q?._id === selectedQuarterId)?.year ||
      createdQuarters?.[0]?.year ||
      new Date().getFullYear();

    const activeEmployees = allUsers.filter(
      (u) => u.employmentDetails?.isActive && u.security?.role !== 'CEO'
    );

    const allFourQuarters = [1, 2, 3, 4].map((qNum) => {
      const matchedQuarter = (createdQuarters || []).find(
        (q) => extractQuarterNumber(q) === qNum && (!q?.year || String(q.year) === String(reportYear))
      ) || (createdQuarters || []).find((q) => extractQuarterNumber(q) === qNum);

      const cpValue = cpByQuarter?.[qNum];
      const cpLabel = cpValue !== null && cpValue !== undefined && !Number.isNaN(Number(cpValue))
        ? `CP: ${Number(cpValue).toFixed(2)}%`
        : 'CP: NA';

      return {
        qNum,
        matchedQuarter,
        headerText: `Q${qNum} (${reportYear})\n${cpLabel}`
      };
    });

    const quarterColumns = allFourQuarters.map((item) => item.headerText);

    const headers = [
      'Employee ID',
      'Employee Name',
      'Job Title',
      'Department / Company',
      'Pro-Rata',
      ...quarterColumns,
      'Overall Average Rating'
    ];

    const rows = activeEmployees.map((u) => {
      const empId = u.employeeId || 'NA';
      const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim() || 'Unknown Employee';
      const jobTitle = u.employmentDetails?.jobTitle || 'NA';
      const deptOrCompany = u.employmentDetails?.department || u.companyCode || 'NA';
      const proRataValue = resolveEmployeeProRata(u, reportYear).toFixed(3);

      const validRatings = [];
      const quarterCells = allFourQuarters.map(({ qNum, matchedQuarter }) => {
        const matchingAppraisal = allAppraisals.find((app) => {
          const appEmpId = app.employeeId?._id || app.employeeId;
          if (String(appEmpId) !== String(u._id)) return false;

          const appQuarterRaw = app.appraisalQuarter?._id || app.appraisalQuarter || app.period?.quarter;
          const matchesId = matchedQuarter?._id && String(appQuarterRaw) === String(matchedQuarter._id);
          const matchesQNum = extractQuarterNumber(appQuarterRaw) === qNum || extractQuarterNumber(app.appraisalQuarter) === qNum;
          const appYear = app.reviewYear || app.appraisalQuarter?.year || app.period?.year;
          const matchesYear = !appYear || String(appYear) === String(reportYear);

          return (matchesId || matchesQNum) && matchesYear;
        });

        const numericScore = getRawIprfScore(matchingAppraisal);

        if (numericScore !== null) {
          validRatings.push(numericScore);
          return numericScore.toFixed(3);
        }

        return 'NA';
      });

      const hasAvailableRatings = validRatings.length > 0;
      const overallAverage = hasAvailableRatings
        ? validRatings.reduce((sum, val) => sum + val, 0) / validRatings.length
        : null;

      const averageCell =
        overallAverage !== null ? overallAverage.toFixed(3) : 'NA';

      return [
        empId,
        empName,
        jobTitle,
        deptOrCompany,
        proRataValue,
        ...quarterCells,
        averageCell
      ];
    });

    return { headers, rows, orderedQuarters: allFourQuarters, reportYear };
  };

  const applyPdfMatchingExcelStyling = (worksheet, aoaData) => {
    const headerStyle = {
      font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: '0D2B55' } },
      alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: '0D2B55' } },
        bottom: { style: 'thin', color: { rgb: '0D2B55' } },
        left: { style: 'thin', color: { rgb: '1E3A5F' } },
        right: { style: 'thin', color: { rgb: '1E3A5F' } }
      }
    };

    const evenRowStyle = {
      font: { color: { rgb: '323232' }, sz: 10, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
      alignment: { vertical: 'center', horizontal: 'left' },
      border: {
        bottom: { style: 'thin', color: { rgb: 'E5E7EB' } }
      }
    };

    const oddRowStyle = {
      font: { color: { rgb: '323232' }, sz: 10, name: 'Calibri' },
      fill: { patternType: 'solid', fgColor: { rgb: 'F5F8FA' } },
      alignment: { vertical: 'center', horizontal: 'left' },
      border: {
        bottom: { style: 'thin', color: { rgb: 'E5E7EB' } }
      }
    };

    aoaData.forEach((row, rIdx) => {
      row.forEach((_, cIdx) => {
        const cellRef = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (!worksheet[cellRef]) return;
        if (rIdx === 0) {
          worksheet[cellRef].s = headerStyle;
        } else {
          worksheet[cellRef].s = rIdx % 2 === 1 ? evenRowStyle : oddRowStyle;
        }
      });
    });

    worksheet['!rows'] = aoaData.map((_, idx) => ({
      hpt: idx === 0 ? 32 : 20
    }));
  };

  useEffect(() => {
    const initData = async () => {
      try {
        setLoading(true);
        const [qRes, usersRes, appRes] = await Promise.all([
          api.get('/quarters').catch(() => ({ data: { data: [] } })),
          api.get('/users').catch(() => ({ data: { data: [] } })),
          api.get('/appraisals').catch(() => ({ data: { data: [] } }))
        ]);

        const fetchedQuarters = qRes.data?.data || [];
        const allUsers = usersRes.data?.data || [];
        const allAppraisals = appRes.data?.data || [];

        const uniqueYears = Array.from(new Set(fetchedQuarters.map(q => q.year).filter(Boolean)));
        const scorecardResponses = await Promise.all(
          uniqueYears.map(yr => api.get(`/quarterly-scorecards/${yr}`).catch(() => ({ data: { data: [] } })))
        );
        const fetchedScorecards = scorecardResponses.flatMap(r => r.data?.data || []);

        setQuarters(fetchedQuarters);
        setScorecards(fetchedScorecards);

        if (fetchedQuarters.length > 0) {
          setSelectedFilterYear((prevY) => {
            if (prevY && String(prevY).trim()) return String(prevY);
            return String(fetchedQuarters[0]?.year || new Date().getFullYear());
          });
          setSelectedQuarterId((prev) => {
            if (!prev || !fetchedQuarters.some(q => q._id === prev)) {
              return fetchedQuarters[0]._id;
            }
            return prev;
          });
        } else {
          setSelectedFilterYear((prevY) => (prevY && String(prevY).trim() ? String(prevY) : String(new Date().getFullYear())));
        }
      } catch (err) {
        console.error("Failed to initialize CEO report filters", err);
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, []);

  useEffect(() => {
    if (quarters.length === 0) return;
    if (filteredQuarters.length === 0) {
      if (selectedQuarterId) setSelectedQuarterId('');
      setActiveQuarterData(null);
      setActiveQuarterMetrics(null);
      return;
    }
    if (!filteredQuarters.some(q => q._id === selectedQuarterId)) {
      setSelectedQuarterId(filteredQuarters[0]._id);
    }
  }, [selectedFilterYear, quarters]);

  useEffect(() => {
    if (selectedQuarterId && quarters.length > 0) {
      const q = quarters.find(q => q._id === selectedQuarterId);
      setActiveQuarterData(q || null);

      if (q) {
        const qNumMatch = String(q.name || '').match(/Q([1-4])/i);
        const qNum = qNumMatch ? parseInt(qNumMatch[1], 10) : null;
        const targetYear = q.year || new Date().getFullYear();
        const targetMonth = qNum ? qNum * 3 : null;

        Promise.all([
          targetMonth
            ? api.get(`/company-metrics/${targetYear}/${targetMonth}`).catch(() => ({ data: { data: null } }))
            : Promise.resolve({ data: { data: null } }),
          api.get(`/quarterly-scorecards/${targetYear}`).catch(() => ({ data: { data: [] } }))
        ]).then(([mRes, scRes]) => {
          setActiveQuarterMetrics(mRes?.data?.data || null);
          const scList = scRes?.data?.data || [];
          if (scList.length > 0) {
            setScorecards((prev) => {
              const otherYears = prev.filter(s => Number(s.year) !== Number(targetYear));
              return [...otherYears, ...scList];
            });
          }
        }).catch(() => {});
      } else {
        setActiveQuarterMetrics(null);
      }
    }
  }, [selectedQuarterId, quarters]);

  const handleCheckAnnualYear = () => {
    const trimmed = String(annualYearInput || '').trim();
    if (!/^\d{4}$/.test(trimmed)) {
      setCheckedAnnualYear('');
      setAnnualYearStatus('Enter a valid 4-digit year');
      return;
    }
    setCheckedAnnualYear(trimmed);
    setAnnualYearStatus(`Annual year ${trimmed} verified`);
  };

  const getFilteredCommentsAppraisals = (allAppraisals, allQuarters) => {
    if (checkedAnnualYear) {
      const yearQuarterIds = (allQuarters || [])
        .filter((q) => String(q?.year) === String(checkedAnnualYear))
        .map((q) => String(q._id));

      return allAppraisals.filter((app) => {
        const appYear = app?.reviewYear || app?.appraisalQuarter?.year || app?.period?.year;
        if (appYear && String(appYear) === String(checkedAnnualYear)) return true;
        const qId = String(app?.appraisalQuarter?._id || app?.appraisalQuarter || '');
        return qId && yearQuarterIds.includes(qId);
      });
    }

    return allAppraisals.filter(
      (app) => (app.appraisalQuarter?._id || app.appraisalQuarter) === selectedQuarterId
    );
  };

  const handleOpenCommentsViewer = async () => {
    if (!selectedQuarterId && !checkedAnnualYear) {
      return setModal({
        show: true,
        icon: '⚠️',
        title: 'Action Required',
        detail: 'Please select a tracking quarter or check an annual year first.'
      });
    }

    const qObj = quarters.find((q) => q._id === selectedQuarterId) || activeQuarterData;
    const qLabel = checkedAnnualYear
      ? `Annual ${checkedAnnualYear}`
      : qObj ? `${qObj.name} (${qObj.year})` : 'Selected Quarter';

    setCommentsViewer({
      open: true,
      loading: true,
      quarterLabel: qLabel,
      records: [],
      selectedEmployeeKey: ''
    });

    try {
      const [appRes, usersRes, qRes] = await Promise.all([
        api.get('/appraisals').catch(() => ({ data: { data: [] } })),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        api.get('/quarters').catch(() => ({ data: { data: quarters } }))
      ]);

      const allAppraisals = appRes.data?.data || [];
      const allUsers = usersRes.data?.data || [];
      const allQuarters = qRes.data?.data || quarters || [];
      const relevantAppraisals = getFilteredCommentsAppraisals(allAppraisals, allQuarters);

      const records = buildManagerCommentsRecords(allUsers, relevantAppraisals, {
        onlyBelowOne: true
      });
      const firstKey = records.length > 0 ? `${records[0].serialNo}_${records[0].employeeId}` : '';

      setCommentsViewer({
        open: true,
        loading: false,
        quarterLabel: qLabel,
        records,
        selectedEmployeeKey: firstKey
      });
    } catch (err) {
      console.error('Failed to load line manager comments', err);
      setCommentsViewer((prev) => ({ ...prev, loading: false }));
      setModal({
        show: true,
        icon: '❌',
        title: 'Load Failed',
        detail: 'Unable to fetch line manager comments for the selected filter.'
      });
    }
  };

  const handleDownload = async (reportType, format) => {
    if (!selectedQuarterId && reportType !== 'performance' && reportType !== 'quarterly_performance' && reportType !== 'manager_comments' && reportType !== 'disciplinary') {
      return setModal({
        show: true,
        icon: '⚠️',
        title: 'Action Required',
        detail: 'Please select a tracking quarter first.'
      });
    }
    if (reportType === 'manager_comments' && !selectedQuarterId && !checkedAnnualYear) {
      return setModal({
        show: true,
        icon: '⚠️',
        title: 'Action Required',
        detail: 'Please select a tracking quarter or check an annual year first.'
      });
    }

    let currentQuarter = activeQuarterData;
    let currentScorecards = scorecards;
    let currentMetrics = activeQuarterMetrics;
    let freshQuartersList = quarters;

    try {
      const freshQRes = await api.get('/quarters').catch(() => null);
      if (freshQRes?.data?.data) {
        freshQuartersList = freshQRes.data.data;
        const found = freshQuartersList.find(q => q._id === selectedQuarterId);
        if (found) currentQuarter = found;
      }

      const qNumMatch = String(currentQuarter?.name || '').match(/Q([1-4])/i);
      const qNum = qNumMatch ? parseInt(qNumMatch[1], 10) : null;
      const targetYear = currentQuarter?.year || new Date().getFullYear();
      const targetMonth = qNum ? qNum * 3 : null;

      const [freshMRes, freshScRes] = await Promise.all([
        targetMonth
          ? api.get(`/company-metrics/${targetYear}/${targetMonth}`).catch(() => null)
          : Promise.resolve(null),
        api.get(`/quarterly-scorecards/${targetYear}`).catch(() => null)
      ]);

      if (freshMRes?.data?.data) {
        currentMetrics = freshMRes.data.data;
        setActiveQuarterMetrics(currentMetrics);
      }
      if (freshScRes?.data?.data) {
        currentScorecards = freshScRes.data.data;
      }
    } catch (err) {
      console.warn("Could not re-verify lock status from server", err);
    }

    const isActuallyLocked = checkIsQuarterLocked(currentQuarter, currentScorecards, currentMetrics);

    if ((reportType === 'board' || reportType === 'awards') && !isActuallyLocked) {
      return setModal({
        show: true,
        icon: '🔒',
        title: 'Scorecard Not Locked',
        detail: `This report is executive-restricted and only available after the KPA scorecard for ${currentQuarter?.name || 'this quarter'} is locked.`
      });
    }

    setExportingState({ key: reportType, format });

    try {
      const qNumMatchForMetrics = String(currentQuarter?.name || '').match(/Q([1-4])/i);
      const qMonthForMetrics = qNumMatchForMetrics ? parseInt(qNumMatchForMetrics[1], 10) * 3 : null;
      const metricsUrl = qMonthForMetrics
        ? `/company-metrics/${currentQuarter?.year || '2026'}/${qMonthForMetrics}`
        : `/company-metrics/${currentQuarter?.year || '2026'}`;

      const [appRes, usersRes, metricsRes] = await Promise.all([
        reportType === 'disciplinary'
          ? Promise.resolve({ data: { data: [] } })
          : api.get('/appraisals').catch(() => ({ data: { data: [] } })),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        reportType === 'quarterly_performance' || reportType === 'manager_comments' || reportType === 'disciplinary'
          ? Promise.resolve({ data: { data: null } })
          : api.get(metricsUrl).catch(() => ({ data: { data: null } }))
      ]);

      const allAppraisals = appRes.data?.data || [];
      const allUsers = usersRes.data?.data || [];
      const metrics = metricsRes.data?.data || null;

      if (reportType === 'quarterly_performance') {
        const title = 'Employee Quarterly Performance Report';
        const reportYear =
          (/^\d{4}$/.test(effectiveFilterYear) ? Number(effectiveFilterYear) : null) ||
          currentQuarter?.year ||
          (freshQuartersList || []).find((q) => q?._id === selectedQuarterId)?.year ||
          freshQuartersList?.[0]?.year ||
          new Date().getFullYear();

        const cpByQuarter = await fetchAllFourQuarterCPs(reportYear, freshQuartersList);

        const { headers, rows, orderedQuarters } = buildQuarterlyPerformanceDataset(
          allUsers,
          allAppraisals,
          freshQuartersList,
          cpByQuarter
        );

        if (rows.length === 0) {
          return setModal({
            show: true,
            icon: '📉',
            title: 'No Data Available',
            detail: 'There is no employee performance data available for this report.'
          });
        }

        if (format === 'XLSX') {
          const aoaData = [headers, ...rows];
          const worksheet = XLSX.utils.aoa_to_sheet(aoaData);
          worksheet['!cols'] = headers.map((header, colIdx) => {
            const headerLines = String(header).split('\n');
            const longestHeaderLine = headerLines.reduce((m, line) => Math.max(m, line.length), 0);
            const maxCellLen = aoaData.reduce((max, row) => {
              const val = row[colIdx] !== null && row[colIdx] !== undefined ? String(row[colIdx]) : '';
              return Math.max(max, val.length);
            }, longestHeaderLine);
            return { wch: Math.min(Math.max(maxCellLen + 4, 14), 38) };
          });

          applyPdfMatchingExcelStyling(worksheet, aoaData);

          const workbook = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(workbook, worksheet, 'Quarterly Performance');
          XLSX.writeFile(workbook, `${title.replace(/[\s—]+/g, '_')}.xlsx`);
          return;
        }

        if (format === 'PDF') {
          const doc = new jsPDF('landscape');
          doc.setFontSize(16);
          doc.setTextColor(13, 43, 85);
          doc.text(title, 14, 15);
          doc.setFontSize(9);
          doc.setTextColor(100, 100, 100);
          doc.text(`Generated on: ${new Date().toLocaleString()} | Year: ${reportYear} | Quarters Included: ${orderedQuarters.length} (Q1–Q4)`, 14, 22);

          autoTable(doc, {
            startY: 28,
            head: [headers],
            body: rows,
            theme: 'striped',
            headStyles: { fillColor: [13, 43, 85], textColor: 255, fontSize: 8, fontStyle: 'bold' },
            bodyStyles: { fontSize: 7.5, textColor: 50 },
            alternateRowStyles: { fillColor: [245, 248, 250] },
            styles: { cellPadding: 2.5, overflow: 'linebreak' }
          });

          doc.save(`${title.replace(/[\s—]+/g, '_')}.pdf`);
          return;
        }
      }

      const quarterAppraisals = allAppraisals.filter(app =>
        (app.appraisalQuarter?._id || app.appraisalQuarter) === selectedQuarterId
      );
      const submittedUserIds = quarterAppraisals.map(app => app.employeeId?._id || app.employeeId);

      let columns = [];
      let rows = [];
      let title = "";

      // 1. Board Summary Report
      if (reportType === 'board') {
        title = `Board of Directors Summary — ${currentQuarter?.name || ''}`;
        columns = ['Metric', 'Value', 'Notes'];

        const cpPct = metrics?.cpPct || 13.01;
        const bscRaw = metrics?.bscRawScore || 86.7;
        const totalStaff = allUsers.filter(u => u.employmentDetails?.isActive && u.security?.role !== 'CEO').length;
        const epCount = quarterAppraisals.filter(a => (a.calculatedResults?.finalIprfScore || 0) >= 1.3).length;

        rows = [
          ['Final CP%', `${cpPct.toFixed(2)}%`, 'Board-approved KPA Scorecard result'],
          ['BSC Raw Score', `${bscRaw.toFixed(2)} / 100`, 'Sum of KPA weighted contributions'],
          ['Total Staff Covered', totalStaff.toString(), `STIP-eligible employees ${currentQuarter?.year || ''}`],
          ['EP-Rated Staff', `${epCount} Staff`, 'Exceeds Performance rating count'],
          ['CEO Approved Appraisals', quarterAppraisals.length.toString(), 'Completed appraisals for quarter'],
          ['Estimated Gross Payout', 'Not Available', 'Subject to FSM income tax']
        ];
      }

      // 2. Appraisal Completion Report
      if (reportType === 'completion') {
        title = `Appraisal Completion Report — ${currentQuarter?.name || ''}`;
        columns = ['S.No.', 'Employee ID', 'Employee Name', 'Job Title', 'Company', 'Status', 'IPRF Score'];

        let index = 1;
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim();
          const isSubmitted = submittedUserIds.includes(u._id);
          const appRecord = quarterAppraisals.find(a => (a.employeeId?._id || a.employeeId) === u._id);
          const status = isSubmitted ? (appRecord?.workflow?.status || 'SUBMITTED') : 'PENDING / NOT STARTED';
          const iprf = appRecord?.calculatedResults?.finalIprfScore ? appRecord.calculatedResults.finalIprfScore.toFixed(2) : '—';

          rows.push([index++, u.employeeId || 'N/A', empName, u.employmentDetails?.jobTitle || '', u.companyCode || 'FSM', status, iprf]);
        });
      }

      // 3. Full STIP Award Report
      if (reportType === 'awards') {
        title = `Full STIP Award Report — ${currentQuarter?.name || ''}`;
        columns = ['S.No.', 'Employee ID', 'Employee Name', 'Company', 'Base Salary', 'IPRF Score', 'Pro-Rata', 'Final Award (%)', 'STIP Pay ($)'];

        const cpPct = metrics?.cpPct || 13.01;
        let index = 1;
        quarterAppraisals.forEach(a => {
          const empId = a.employeeId?.employeeId || 'N/A';
          const empName = `${a.employeeId?.personalDetails?.firstName || ''} ${a.employeeId?.personalDetails?.lastName || ''}`.trim();
          const iprf = a.calculatedResults?.finalIprfScore || 0;
          const proRata = (a.employeeId?.employmentDetails?.prorateValue || 12) / 12;
          const finalAward = (cpPct * iprf) * proRata;

          rows.push([
            index++,
            empId,
            empName,
            a.employeeId?.companyCode || 'FSM',
            'Not Available',
            iprf.toFixed(2),
            proRata.toFixed(3),
            `${finalAward.toFixed(2)}%`,
            'Not Available'
          ]);
        });
      }

      // 4. Report by Office
      if (reportType === 'office') {
        title = `Performance by Company Code — ${currentQuarter?.name || ''}`;
        columns = ['S.No.', 'Company Code', 'Total Headcount', 'Appraisals Submitted', 'Completion Rate', 'Average IPRF Score'];

        const officeStats = {};
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const code = u.companyCode || 'FSM';
          if (!officeStats[code]) officeStats[code] = { head: 0, sub: 0, iprfTotal: 0 };
          officeStats[code].head += 1;
          const appRecord = quarterAppraisals.find(a => (a.employeeId?._id || a.employeeId) === u._id);
          if (appRecord) {
            officeStats[code].sub += 1;
            officeStats[code].iprfTotal += (appRecord.calculatedResults?.finalIprfScore || 0);
          }
        });

        let index = 1;
        Object.keys(officeStats).forEach(code => {
          const stats = officeStats[code];
          const rate = stats.head > 0 ? ((stats.sub / stats.head) * 100).toFixed(1) : 0;
          const avgIprf = stats.sub > 0 ? (stats.iprfTotal / stats.sub).toFixed(2) : 0;
          rows.push([index++, code, stats.head.toString(), stats.sub.toString(), `${rate}%`, avgIprf]);
        });
      }

      // 5. Evaluated Criteria
      if (reportType === 'criteria') {
        title = `Evaluated Criteria (NI/LS Tracking) — ${currentQuarter?.name || ''}`;
        columns = ['S.No.', 'Department / Company', 'Manager Name', 'Total Appraisals', 'Avg Score (IPRF)', 'NI Count (<1.0)', 'NI Concentration %'];

        const criteriaStats = {};
        quarterAppraisals.forEach(app => {
          const company = app.employeeId?.companyCode || 'FSM';
          const mgrName = `${app.managerId?.personalDetails?.firstName || ''} ${app.managerId?.personalDetails?.lastName || ''}`.trim() || 'Unassigned';
          const key = `${company}_${mgrName}`;

          if (!criteriaStats[key]) {
            criteriaStats[key] = { company, manager: mgrName, total: 0, iprfSum: 0, niCount: 0 };
          }
          criteriaStats[key].total += 1;
          const score = app.calculatedResults?.finalIprfScore || 0;
          criteriaStats[key].iprfSum += score;
          if (score < 1.0) criteriaStats[key].niCount += 1;
        });

        let index = 1;
        Object.values(criteriaStats).forEach(stat => {
          const avgScore = stat.total > 0 ? (stat.iprfSum / stat.total).toFixed(2) : 0;
          const niConcentration = stat.total > 0 ? ((stat.niCount / stat.total) * 100).toFixed(1) : 0;
          rows.push([index++, stat.company, stat.manager, stat.total.toString(), avgScore, stat.niCount.toString(), `${niConcentration}%`]);
        });
      }

      // 6. Audit Trail Report
      if (reportType === 'audit') {
        title = `System Audit Trail Report — ${currentQuarter?.name || ''}`;
        columns = ['S.No.', 'Appraisal Ref', 'Employee Name', 'Action Date', 'Workflow Status', 'Last Action By'];

        let index = 1;
        quarterAppraisals.forEach(a => {
          const empName = `${a.employeeId?.personalDetails?.firstName || ''} ${a.employeeId?.personalDetails?.lastName || ''}`.trim();
          const dateStr = new Date(a.updatedAt || a.createdAt).toLocaleString('en-GB');
          rows.push([
            index++,
            a.appraisalRef || a._id,
            empName,
            dateStr,
            a.workflow?.status || 'UNKNOWN',
            a.workflow?.lastUpdatedBy || 'System'
          ]);
        });
      }

      // 7. Staff Performance Rating Report (ALL / Specific Quarter Matrix Analysis)
      if (reportType === 'performance') {
        const yearQuarters = quarters.filter(q => String(q.year) === String(activePerformanceYear)).map(q => q._id);

        const yearlyAppraisals = allAppraisals.filter(app => {
          const qId = app.appraisalQuarter?._id || app.appraisalQuarter;
          return yearQuarters.includes(qId);
        });

        const ratingDef = RATING_DEFINITIONS[selectedPerformanceFilter] || RATING_DEFINITIONS['NI'];

        if (selectedPerformanceQuarter === 'ALL') {
          columns = ['S.No.', 'Employee ID', 'Employee Name', 'Company / Dept', 'Job Title', 'Manager Name', 'Q1', 'Q2', 'Q3', 'Q4'];
          title = selectedPerformanceFilter === 'ALL'
            ? `All Staff Performance Ratings Report Matrix — ${activePerformanceYear}`
            : `Staff Performance Report Matrix (${ratingDef.fullLabel}) — ${activePerformanceYear}`;

          const qIdToName = {};
          quarters.forEach(q => {
            if (q._id) qIdToName[q._id] = q.name;
          });

          const employeeMap = {};
          yearlyAppraisals.forEach(app => {
            const empObj = app.employeeId;
            const empIdKey = empObj?._id || empObj;
            if (!empIdKey) return;

            if (!employeeMap[empIdKey]) {
              employeeMap[empIdKey] = {
                employeeIdStr: empObj?.employeeId || 'N/A',
                employeeName: `${empObj?.personalDetails?.firstName || ''} ${empObj?.personalDetails?.lastName || ''}`.trim() || 'N/A',
                companyDept: `${empObj?.companyCode || 'FSM'} - ${empObj?.employmentDetails?.department || 'N/A'}`,
                jobTitle: empObj?.employmentDetails?.jobTitle || 'N/A',
                managerName: `${app.managerId?.personalDetails?.firstName || ''} ${app.managerId?.personalDetails?.lastName || ''}`.trim() || 'Unassigned',
                quartersData: {}
              };
            }

            const qId = app.appraisalQuarter?._id || app.appraisalQuarter;
            const qName = qIdToName[qId] || 'Q1';
            employeeMap[empIdKey].quartersData[qName] = app;
          });

          let index = 1;
          Object.values(employeeMap).forEach(emp => {
            let matchesFilter = false;
            const qColumns = ['Q1', 'Q2', 'Q3', 'Q4'];
            const rowQuarters = {};

            qColumns.forEach(qName => {
              const app = emp.quartersData[qName];
              if (app) {
                const ratingCode = getAppraisalRatingCode(app);
                const rawScore = getRawIprfScore(app);
                const scoreVal = rawScore !== null ? rawScore.toFixed(3) : '—';
                const label = `${scoreVal} — ${RATING_DEFINITIONS[ratingCode]?.title || ratingCode}`;

                if (selectedPerformanceFilter === 'ALL') {
                  matchesFilter = true;
                  rowQuarters[qName] = label;
                } else {
                  if (ratingCode === selectedPerformanceFilter) {
                    matchesFilter = true;
                    rowQuarters[qName] = label;
                  } else {
                    rowQuarters[qName] = '--';
                  }
                }
              } else {
                rowQuarters[qName] = '--';
              }
            });

            if (matchesFilter) {
              rows.push([
                index++,
                emp.employeeIdStr,
                emp.employeeName,
                emp.companyDept,
                emp.jobTitle,
                emp.managerName,
                rowQuarters['Q1'] || '--',
                rowQuarters['Q2'] || '--',
                rowQuarters['Q3'] || '--',
                rowQuarters['Q4'] || '--'
              ]);
            }
          });

        } else {
          const specificQuarters = quarters.filter(q => String(q.year) === String(activePerformanceYear) && q.name === selectedPerformanceQuarter).map(q => q._id);

          const specificAppraisals = yearlyAppraisals.filter(app => {
            const qId = app.appraisalQuarter?._id || app.appraisalQuarter;
            return specificQuarters.includes(qId);
          });

          title = selectedPerformanceFilter === 'ALL'
            ? `Staff Performance Ratings Report (${selectedPerformanceQuarter}) — ${activePerformanceYear}`
            : `Staff Performance Report (${ratingDef.fullLabel} - ${selectedPerformanceQuarter}) — ${activePerformanceYear}`;

          columns = ['S.No.', 'Quarter', 'Employee ID', 'Employee Name', 'Company / Dept', 'Job Title', 'Manager Name', 'IPRF Score', 'Performance Rating', 'Status'];

          let index = 1;
          specificAppraisals.forEach(a => {
            const ratingCode = getAppraisalRatingCode(a);
            if (selectedPerformanceFilter && selectedPerformanceFilter !== 'ALL' && ratingCode !== selectedPerformanceFilter) {
              return;
            }

            const qId = a.appraisalQuarter?._id || a.appraisalQuarter;
            const qObj = quarters.find(q => q._id === qId);
            const qName = qObj ? qObj.name : selectedPerformanceQuarter;

            const empId = a.employeeId?.employeeId || 'N/A';
            const empName = `${a.employeeId?.personalDetails?.firstName || ''} ${a.employeeId?.personalDetails?.lastName || ''}`.trim() || 'N/A';
            const companyDept = `${a.employeeId?.companyCode || 'FSM'} - ${a.employeeId?.employmentDetails?.department || 'N/A'}`;
            const jobTitle = a.employeeId?.employmentDetails?.jobTitle || 'N/A';
            const mgrName = `${a.managerId?.personalDetails?.firstName || ''} ${a.managerId?.personalDetails?.lastName || ''}`.trim() || 'Unassigned';
            const rawScore = getRawIprfScore(a);
            const iprfScore = rawScore !== null ? rawScore.toFixed(3) : '—';
            const ratingLabel = RATING_DEFINITIONS[ratingCode]?.fullLabel || ratingCode;
            const status = a.workflow?.status || 'SUBMITTED';

            rows.push([
              index++,
              qName,
              empId,
              empName,
              companyDept,
              jobTitle,
              mgrName,
              iprfScore,
              ratingLabel,
              status
            ]);
          });
        }
      }

      // 9. Line Manager Comments & Criteria Breakdown Report (Below 1 Rating + Annual Year Filter)
      if (reportType === 'manager_comments') {
        const periodLabel = checkedAnnualYear
          ? `Annual ${checkedAnnualYear}`
          : (currentQuarter?.name || '');
        title = `Line Manager Comments & Criteria Breakdown (Below 1) — ${periodLabel}`;
        columns = [
          'S.No.',
          'Employee ID',
          'Employee Name',
          'Job Title',
          'Department / Company',
          'Line Manager',
          'Comment Date',
          'Delivered Expected Results',
          'Demonstrated Initiative',
          'Demonstrated Safe Working',
          'Job Competence',
          'Dependability',
          'Adaptability',
          'Conclusion Comment'
        ];

        const filteredAppraisals = getFilteredCommentsAppraisals(allAppraisals, freshQuartersList);
        const commentRecords = buildManagerCommentsRecords(allUsers, filteredAppraisals, {
          onlyBelowOne: true
        });
        rows = commentRecords.map((rec) => [
          rec.serialNo,
          rec.employeeId,
          rec.employeeName,
          rec.jobTitle,
          rec.departmentCompany,
          rec.managerName,
          rec.commentDate,
          rec.criterionComments.deliveredResults,
          rec.criterionComments.behaviors,
          rec.criterionComments.safeWorking,
          rec.criterionComments.jobCompetence,
          rec.criterionComments.dependability,
          rec.criterionComments.adaptability,
          rec.conclusionComment
        ]);
      }

      // 10. Disciplinary Report
      if (reportType === 'disciplinary') {
        const discCases = await fetchDisciplinaryCases();
        const discReport = buildDisciplinaryReportData({
          cases: discCases,
          users: allUsers,
          quarters: freshQuartersList,
          filterQuarter: selectedDisciplinaryQuarter,
          filterYear: selectedDisciplinaryYear
        });
        title = discReport.title;
        columns = discReport.columns;
        rows = discReport.rows;
      }

      if (rows.length === 0) {
        return setModal({
          show: true,
          icon: '📉',
          title: 'No Data Available',
          detail: reportType === 'performance'
            ? `No employee appraisal records found with rating level (${RATING_DEFINITIONS[selectedPerformanceFilter]?.fullLabel || 'selected rating'}) for the year ${activePerformanceYear} (${selectedPerformanceQuarter}).`
            : reportType === 'manager_comments'
              ? 'No employees with rating below 1 match the selected filter.'
              : reportType === 'disciplinary'
                ? 'No disciplinary cases match the selected year and quarter filter.'
                : 'No records were found for the selected quarter.'
        });
      }

      // CSV / EXCEL SPREADSHEET EXPORT GENERATOR
      if (format === 'CSV') {
        if (reportType === 'manager_comments') {
          // Export styled Excel spreadsheet with professional coloring (Navy #0D2B55 header, alternating rows, borders)
          const xmlContent = generateStyledExcelXml(title, columns, rows);
          const blob = new Blob([xmlContent], { type: 'application/vnd.ms-excel;charset=utf-8;' });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.setAttribute('download', `${title.replace(/[\s—]+/g, '_')}.xls`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } else {
          let csvContent = columns.join(',') + '\n';
          rows.forEach(row => {
            const cleanRow = row.map(cell => {
              const strVal = cell === null || cell === undefined ? '' : String(cell);
              const escaped = strVal.replace(/"/g, '""');
              return (escaped.includes(',') || escaped.includes('"') || escaped.includes('\n')) ? `"${escaped}"` : escaped;
            });
            csvContent += cleanRow.join(',') + '\n';
          });

          const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.setAttribute('download', `${title.replace(/[\s—]+/g, '_')}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }

      // PDF EXPORT GENERATOR
      if (format === 'PDF') {
        const doc = new jsPDF('landscape');
        doc.setFontSize(16);
        doc.setTextColor(13, 43, 85);
        doc.text(title, 14, 15);
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(`Generated on: ${new Date().toLocaleString()} | Executive CEO Copy`, 14, 22);

        if (reportType === 'manager_comments') {
          const filteredAppraisals = getFilteredCommentsAppraisals(allAppraisals, freshQuartersList);
          const commentRecords = buildManagerCommentsRecords(allUsers, filteredAppraisals, {
            onlyBelowOne: true
          });
          const pdfColumns = [
            'S.No.',
            'Employee ID',
            'Employee Name',
            'Job Title',
            'Department / Company',
            'Line Manager'
          ];

          const pdfBody = [];
          commentRecords.forEach((rec) => {
            // 1. Employee Primary Info Row
            pdfBody.push([
              { content: String(rec.serialNo), styles: { fontStyle: 'bold', halign: 'center', fillColor: [241, 245, 249] } },
              { content: String(rec.employeeId), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
              { content: String(rec.employeeName), styles: { fontStyle: 'bold', textColor: [13, 43, 85], fillColor: [241, 245, 249] } },
              { content: String(rec.jobTitle), styles: { fillColor: [241, 245, 249] } },
              { content: String(rec.departmentCompany), styles: { fillColor: [241, 245, 249] } },
              { content: String(rec.managerName), styles: { fillColor: [241, 245, 249] } }
            ]);

            // 2. Sub-Header: Comment Date Banner
            pdfBody.push([
              {
                content: `Comment Date: ${rec.commentDate}`,
                colSpan: 6,
                styles: {
                  fontStyle: 'bold',
                  fontSize: 7.5,
                  fillColor: [234, 242, 250],
                  textColor: [13, 43, 85],
                  cellPadding: { top: 2, bottom: 2, left: 6, right: 6 }
                }
              }
            ]);

            // 3. Structured Criteria Rows (each criterion gets its own row with Label and Comment)
            const criteriaList = [
              { label: 'Delivered Expected Results', comment: rec.criterionComments.deliveredResults },
              { label: 'Demonstrated Initiative', comment: rec.criterionComments.behaviors },
              { label: 'Demonstrated Safe Working', comment: rec.criterionComments.safeWorking },
              { label: 'Job Competence', comment: rec.criterionComments.jobCompetence },
              { label: 'Dependability', comment: rec.criterionComments.dependability },
              { label: 'Adaptability', comment: rec.criterionComments.adaptability },
              { label: 'Conclusion Comment', comment: rec.conclusionComment }
            ];

            criteriaList.forEach((crit, critIdx) => {
              const isAlt = critIdx % 2 === 1;
              pdfBody.push([
                {
                  content: `• ${crit.label}`,
                  colSpan: 2,
                  styles: {
                    fontStyle: 'bold',
                    fontSize: 7.5,
                    textColor: [13, 43, 85],
                    fillColor: isAlt ? [248, 250, 252] : [255, 255, 255],
                    cellPadding: { top: 2.2, bottom: 2.2, left: 6, right: 4 }
                  }
                },
                {
                  content: crit.comment && crit.comment.trim() ? crit.comment.trim() : '—',
                  colSpan: 4,
                  styles: {
                    fontStyle: 'normal',
                    fontSize: 7.5,
                    textColor: [51, 65, 85],
                    fillColor: isAlt ? [248, 250, 252] : [255, 255, 255],
                    cellPadding: { top: 2.2, bottom: 2.2, left: 4, right: 6 }
                  }
                }
              ]);
            });
          });

          autoTable(doc, {
            startY: 28,
            head: [pdfColumns],
            body: pdfBody,
            theme: 'grid',
            headStyles: {
              fillColor: [13, 43, 85],
              textColor: 255,
              fontSize: 8.5,
              fontStyle: 'bold'
            },
            columnStyles: {
              0: { halign: 'center' }
            },
            bodyStyles: {
              fontSize: 8,
              textColor: 50
            },
            alternateRowStyles: false,
            styles: {
              cellPadding: 2.5,
              overflow: 'linebreak',
              lineColor: [226, 232, 240],
              lineWidth: 0.1
            }
          });
        } else {
          autoTable(doc, {
            startY: 28,
            head: [columns],
            body: rows,
            theme: 'striped',
            headStyles: {
              fillColor: [13, 43, 85],
              textColor: 255,
              fontSize: reportType === 'disciplinary' ? 7.5 : 9,
              fontStyle: 'bold'
            },
            bodyStyles: {
              fontSize: reportType === 'disciplinary' ? 7.5 : 8,
              textColor: 50
            },
            alternateRowStyles: { fillColor: [245, 248, 250] },
            styles: {
              cellPadding: 2,
              overflow: 'linebreak',
              ...(reportType === 'disciplinary' ? { valign: 'top' } : {})
            },
            ...(reportType === 'disciplinary' ? {
              columnStyles: DISCIPLINARY_PDF_COLUMN_STYLES,
              rowPageBreak: 'avoid'
            } : {})
          });
        }

        doc.save(`${title.replace(/[\s—]+/g, '_')}.pdf`);
      }

    } catch (err) {
      console.error("Failed to generate CEO report", err);
      setModal({
        show: true,
        icon: '❌',
        title: 'Export Failed',
        detail: 'An error occurred while compiling report data.'
      });
    } finally {
      setExportingState({ key: null, format: null });
    }
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center text-slate-500 font-semibold animate-pulse">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#0D2B55]" /> Loading CEO Reporting Suite...
      </div>
    );
  }

  const isLocked = checkIsQuarterLocked(activeQuarterData, scorecards, activeQuarterMetrics);

  const activeCommentRecord =
    commentsViewer.records.find(
      (r) => `${r.serialNo}_${r.employeeId}` === commentsViewer.selectedEmployeeKey
    ) || commentsViewer.records[0] || null;

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-20 font-sans animate-in fade-in duration-500">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">📊 Executive Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Download and inspect real-time STIP performance metrics across quarters.</p>
      </div>

      {/* Global Quarterly Filter Bar */}
      <div className="bg-[#EBF5FF] border border-[#BFDBFE] p-4 rounded-xl mb-6 flex flex-col sm:flex-row items-center gap-4 shadow-sm">
        <Info className="w-5 h-5 text-blue-600 shrink-0" />
        <div className="flex-grow">
          <span className="text-[13px] text-blue-900 font-medium block">
            Select a reporting year and quarter to calculate metrics. Note: Board Summary and Award reports require the quarter scorecard to be locked first.
          </span>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <select
            value={isManualFilterYear ? 'Manual Entry' : selectedFilterYear}
            onChange={(e) => {
              if (e.target.value === 'Manual Entry') {
                setIsManualFilterYear(true);
                setSelectedFilterYear('');
              } else {
                setIsManualFilterYear(false);
                setSelectedFilterYear(e.target.value);
              }
            }}
            className="w-full sm:w-auto p-2.5 px-3 border border-blue-200 rounded-[8px] text-[13px] font-bold outline-none bg-white text-blue-900 focus:ring-2 focus:ring-blue-500/20 shadow-sm"
          >
            <option value="">All Years</option>
            {topYearOptions.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}{yr === currentCalendarYear ? ' (Current)' : ''}
              </option>
            ))}
            <option value="Manual Entry">Enter Year...</option>
          </select>

          {isManualFilterYear && (
            <input
              type="number"
              placeholder={`e.g. ${currentCalendarYear}`}
              value={selectedFilterYear}
              onChange={(e) => setSelectedFilterYear(e.target.value)}
              className="w-28 p-2.5 px-3 border border-blue-200 rounded-[8px] text-[13px] font-bold outline-none bg-white text-blue-900 focus:ring-2 focus:ring-blue-500/20 shadow-sm"
            />
          )}

          <select
            value={selectedQuarterId}
            onChange={(e) => setSelectedQuarterId(e.target.value)}
            className="w-full sm:w-auto p-2.5 px-4 border border-blue-200 rounded-[8px] text-[13px] font-bold outline-none bg-white text-blue-900 focus:ring-2 focus:ring-blue-500/20 shadow-sm"
          >
            {filteredQuarters.length === 0 ? (
              <option value="">{effectiveFilterYear ? `No Quarters (${effectiveFilterYear})` : 'No Quarters Found'}</option>
            ) : (
              filteredQuarters.map(q => (
                <option key={q._id} value={q._id}>{q.name} ({q.year})</option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Reports Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

        {/* Card 1: Board Summary */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">📄</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Board Summary Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Final CP%, BSC raw breakdown, KPA contributions, max award values, total staff, and EP count for Board presentation.
            </div>
            <div className="mt-auto">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide ${isLocked ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
                {!isLocked && <Lock className="w-3 h-3" />}
                {isLocked ? '✓ Unlocked' : 'After scorecard lock'}
              </span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('board', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'board' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('board', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'board' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 2: Appraisal Completion */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">✅</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Appraisal Completion Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Per-employee status for the selected quarter — submitted, approved, pending, not started.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('completion', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'completion' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('completion', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'completion' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 3: Full STIP Award */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">💰</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Full STIP Award Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              All approved staff — IPRF score, pro-rata, base award%, final award%, STIP pay ($) — payroll-ready.
            </div>
            <div className="mt-auto">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide ${isLocked ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
                {!isLocked && <Lock className="w-3 h-3" />}
                {isLocked ? '✓ Unlocked' : 'After scorecard lock'}
              </span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('awards', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'awards' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('awards', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'awards' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 4: Report by Office Code */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">🏢</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Report by Company Code</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Statistics grouped by FSM, CDU, NAR, GUM — headcount, completion rate, average IPRF.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('office', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'office' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('office', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'office' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 5: Evaluated Criteria */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">⭐</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Report on Evaluated Criteria</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Average scores per criterion — identifies NI/LS concentrations by department and manager.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('criteria', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'criteria' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('criteria', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'criteria' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 6: Audit Trail */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">📋</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">System Audit Trail Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Full system log — every submit, approve, reject, and lock action with timestamps and user IDs.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-purple-50 text-purple-700">CEO & Admin Only</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('audit', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'audit' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('audit', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'audit' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 7: Staff Performance Rating Report (ALL / Quarter Matrix / Filter) */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">🎯</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Staff Performance Rating Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-4">
              Filter and download staff appraisal details across quarters for a selected year based on performance levels and quarter.
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3 mb-2">
              {/* Year Selector */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
                  Select Year:
                </label>
                <select
                  value={isManualYear ? "Manual Entry" : activePerformanceYear}
                  onChange={(e) => {
                    if (e.target.value === "Manual Entry") {
                      setIsManualYear(true);
                      setSelectedPerformanceYear("");
                    } else {
                      setIsManualYear(false);
                      setSelectedPerformanceYear(e.target.value);
                    }
                  }}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  {(() => {
                    const currentYear = new Date().getFullYear();
                    const dynamicYears = [
                      currentYear - 2,
                      currentYear - 1,
                      currentYear,
                      currentYear + 1,
                    ];

                    return (
                      <>
                        {dynamicYears.map((year) => (
                          <option key={year} value={year}>
                            {year}
                          </option>
                        ))}
                        <option value="Manual Entry">Manual Entry</option>
                      </>
                    );
                  })()}
                </select>

                {isManualYear && (
                  <input
                    type="number"
                    placeholder={`e.g. ${new Date().getFullYear()}`}
                    value={selectedPerformanceYear}
                    onChange={(e) => setSelectedPerformanceYear(e.target.value)}
                    className="w-full mt-2 p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                )}
              </div>

              {/* Quarter Selector */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
                  Select Quarter:
                </label>
                <select
                  value={selectedPerformanceQuarter}
                  onChange={(e) => setSelectedPerformanceQuarter(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="ALL">All Quarters (Q1 - Q4 Matrix)</option>
                  <option value="Q1">Q1</option>
                  <option value="Q2">Q2</option>
                  <option value="Q3">Q3</option>
                  <option value="Q4">Q4</option>
                </select>
              </div>

              {/* Performance Level Selector */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
                  Filter by Performance Level:
                </label>
                <select
                  value={selectedPerformanceFilter}
                  onChange={(e) => setSelectedPerformanceFilter(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="ALL">All Performance Ratings (Consolidated)</option>
                  <option value="NI">0.7 — NI (Needs Improvement)</option>
                  <option value="LS">0.0 — LS (Less Than Satisfactory)</option>
                  <option value="E">1.0 — E (Fully Effective)</option>
                  <option value="EP">1.3 — EP (Exceeds Performance)</option>
                </select>
                <p className="text-[10px] text-slate-500 leading-normal pt-1">
                  {RATING_DEFINITIONS[selectedPerformanceFilter]?.description}
                </p>
              </div>
            </div>

            <div className="mt-auto pt-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-amber-50 text-amber-800">
                ⚠️ Performance Filter Active
              </span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button
              onClick={() => handleDownload('performance', 'PDF')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'performance' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button
              onClick={() => handleDownload('performance', 'CSV')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'performance' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 8: Employee Quarterly Performance Report */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">📈</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Employee Quarterly Performance Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Each employee&apos;s final ratings across all created quarters, overall average rating, and final overall performance rating.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button
              onClick={() => handleDownload('quarterly_performance', 'PDF')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'quarterly_performance' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button
              onClick={() => handleDownload('quarterly_performance', 'XLSX')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'quarterly_performance' && exportingState.format === 'XLSX' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'XLSX'} Download
            </button>
          </div>
        </div>

        {/* Card 9: Line Manager Comments & Criteria Breakdown Report */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">💬</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Line Manager Comments &amp; Criteria Breakdown</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-4">
              Comment date, all 6 criteria comments (Delivered Expected Results, Demonstrated Initiative, Demonstrated Safe Working, Job Competence, Dependability, Adaptability), and conclusion comment per employee.
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3 mb-4">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block uppercase tracking-wider mb-1">
                  Annual Report Year:
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="e.g. 2026"
                    value={annualYearInput}
                    onChange={(e) => {
                      setAnnualYearInput(e.target.value);
                      if (annualYearStatus) setAnnualYearStatus('');
                    }}
                    className="flex-1 p-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCheckAnnualYear}
                    className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors"
                  >
                    Check
                  </button>
                </div>
                {annualYearStatus && (
                  <p className="text-[10px] font-semibold text-slate-600 mt-1">{annualYearStatus}</p>
                )}
              </div>

              <div className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                Includes only employees with rating below 1 (&lt; 1.0)
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenCommentsViewer}
              className="mb-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-[11px] font-bold border border-blue-200 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" /> View All 6 Comments per Employee
            </button>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button
              onClick={() => handleDownload('manager_comments', 'PDF')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'manager_comments' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button
              onClick={() => handleDownload('manager_comments', 'CSV')}
              disabled={exportingState.key !== null}
              className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
            >
              {exportingState.key === 'manager_comments' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 10: Disciplinary Report */}
        <DisciplinaryReportCard
          year={selectedDisciplinaryYear}
          onYearChange={setSelectedDisciplinaryYear}
          isManualYear={isManualDisciplinaryYear}
          onToggleManualYear={setIsManualDisciplinaryYear}
          quarter={selectedDisciplinaryQuarter}
          onQuarterChange={setSelectedDisciplinaryQuarter}
          exportingState={exportingState}
          onDownload={handleDownload}
        />

      </div>

      {/* Line Manager 6 Criteria Comments Viewer Modal */}
      {commentsViewer.open && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Line Manager Comments &amp; Criteria Breakdown — {commentsViewer.quarterLabel}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inspect comment date, all 6 criteria comments, and final conclusion comment by employee.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommentsViewer((prev) => ({ ...prev, open: false }))}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-grow">
              {commentsViewer.loading ? (
                <div className="py-16 flex items-center justify-center text-slate-500 font-semibold">
                  <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#0D2B55]" /> Loading employee comments...
                </div>
              ) : commentsViewer.records.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-sm">
                  No employees with rating below 1 match the selected filter.
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-blue-50/70 border border-blue-200 p-4 rounded-xl">
                    <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Select Employee:
                    </label>
                    <select
                      value={commentsViewer.selectedEmployeeKey}
                      onChange={(e) =>
                        setCommentsViewer((prev) => ({ ...prev, selectedEmployeeKey: e.target.value }))
                      }
                      className="sm:w-96 p-2.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      {commentsViewer.records.map((rec) => {
                        const key = `${rec.serialNo}_${rec.employeeId}`;
                        return (
                          <option key={key} value={key}>
                            {rec.employeeId} — {rec.employeeName} ({rec.departmentCompany})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {activeCommentRecord && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 p-4 rounded-xl text-xs">
                        <div>
                          <span className="text-slate-400 font-semibold block">Employee</span>
                          <span className="font-bold text-slate-900 whitespace-pre-line block">
                            [{activeCommentRecord.employeeId}] {activeCommentRecord.employeeName}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-semibold block">Job Title / Dept</span>
                          <span className="font-bold text-slate-900">
                            {activeCommentRecord.jobTitle} ({activeCommentRecord.departmentCompany})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-semibold block">Line Manager</span>
                          <span className="font-bold text-slate-900">{activeCommentRecord.managerName}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-semibold block">Comment Date</span>
                          <span className="font-bold text-slate-900">{activeCommentRecord.commentDate}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {CRITERIA_ITEMS.map((item, idx) => (
                          <div
                            key={item.key}
                            className="border border-slate-200 rounded-xl p-4 bg-white space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-900">
                                {idx + 1}. {item.label}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-400">
                                {activeCommentRecord.commentDate}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                              {activeCommentRecord.criterionComments[item.key]}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-amber-950">
                            Conclusion Comment
                          </span>
                          <span className="text-[10px] font-semibold text-amber-800">
                            Date: {activeCommentRecord.commentDate}
                          </span>
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                          {activeCommentRecord.conclusionComment}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => handleDownload('manager_comments', 'CSV')}
                className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors"
              >
                Download CSV
              </button>
              <button
                type="button"
                onClick={() => handleDownload('manager_comments', 'PDF')}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setCommentsViewer((prev) => ({ ...prev, open: false }))}
                className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert / Notification Modal */}
      {modal.show && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-8 text-center animate-in zoom-in-95 duration-200">
            <div className="text-5xl mb-4">{modal.icon}</div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">{modal.title}</h2>
            <p className="text-sm text-slate-500 mb-6">{modal.detail}</p>
            <button
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl shadow-sm transition-colors"
              onClick={() => setModal({ ...modal, show: false })}
            >
              Close
            </button>
          </div>
        </div>
      )}

    </div>
  );
}