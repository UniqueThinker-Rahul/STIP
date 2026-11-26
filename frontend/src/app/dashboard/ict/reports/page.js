'use client';

import React, { useState, useEffect } from 'react';
import { BarChart2, CheckSquare, DollarSign, Building, Star, ClipboardList, Users, Network, Lock, Info, Loader2, FileText, Download, MapPin, History, Target, TrendingUp } from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../../../../lib/api';
import usePersistentFilter from '../../../../hooks/usePersistentFilter';

// Import PDF Libraries
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const CEO_RATING_DEFINITIONS = {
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

export default function ICTReportsPage() {
  const [quarters, setQuarters] = useState([]);
  const [selectedQuarterId, setSelectedQuarterId] = usePersistentFilter('ict_reports_qtr', '');

  // HR Panel Report state: Office Station filter
  const [officeLocations, setOfficeLocations] = useState([]);
  const [selectedOffice, setSelectedOffice] = usePersistentFilter('ict_reports_office_loc', '');

  // CEO Panel Report state: Staff Performance Rating filter
  const [selectedPerformanceFilter, setSelectedPerformanceFilter] = useState('NI');
  const [selectedPerformanceYear, setSelectedPerformanceYear] = useState('');
  const [selectedPerformanceQuarter, setSelectedPerformanceQuarter] = useState('ALL');
  const [isManualYear, setIsManualYear] = useState(false);

  // Track exactly which button is loading
  const [exportingState, setExportingState] = useState({ key: null, format: null });
  const [loading, setLoading] = useState(true);

  const availableYears = Array.from(new Set(quarters.map(q => q.year).filter(Boolean))).sort((a, b) => String(b).localeCompare(String(a)));
  const activePerformanceYear = selectedPerformanceYear || (availableYears.length > 0 ? availableYears[0] : new Date().getFullYear().toString());

  // Fetch active quarters for the global selector (plus HR office stations)
  useEffect(() => {
    const initData = async () => {
      try {
        const [res, configRes, usersRes] = await Promise.all([
          api.get('/quarters').catch(() => ({ data: { data: [] } })),
          api.get('/config/dropdowns').catch(() => ({ data: { data: {} } })),
          api.get('/users').catch(() => ({ data: { data: [] } }))
        ]);

        const fetchedQuarters = res.data?.data || [];
        setQuarters(fetchedQuarters);

        if (fetchedQuarters.length > 0) {
          setSelectedQuarterId((prev) => {
            if (!prev || !fetchedQuarters.some(q => q._id === prev)) {
              return fetchedQuarters[0]._id;
            }
            return prev;
          });
        }

        let offices = configRes.data?.data?.officeLocations || [];
        if (!offices || offices.length === 0) {
          const allUsers = usersRes.data?.data || [];
          offices = [...new Set(allUsers.map(u => u.employmentDetails?.officeLocation).filter(Boolean))];
        }
        setOfficeLocations(offices.sort());
      } catch (err) {
        console.error("Failed to load quarters", err);
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, []);

  const getCeoAppraisalRatingCode = (app) => {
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

  const sortQuartersAscending = (list) => {
    const parseQuarterKey = (q) => {
      const yearNum = Number(q?.year) || 0;
      const nameStr = String(q?.name || '');
      const qMatch = nameStr.match(/q\s*([1-4])/i) || nameStr.match(/quarter\s*([1-4])/i);
      const qNum = qMatch ? Number(qMatch[1]) : 99;
      const startTime = q?.startDate ? new Date(q.startDate).getTime() : Number.POSITIVE_INFINITY;
      return { yearNum, qNum, startTime, nameStr };
    };

    return [...(list || [])].sort((a, b) => {
      const ka = parseQuarterKey(a);
      const kb = parseQuarterKey(b);
      if (ka.yearNum !== kb.yearNum) return ka.yearNum - kb.yearNum;
      if (ka.qNum !== kb.qNum) return ka.qNum - kb.qNum;
      if (ka.startTime !== kb.startTime) return ka.startTime - kb.startTime;
      return ka.nameStr.localeCompare(kb.nameStr);
    });
  };

  const getFinalPerformanceRatingLabel = (avgScore) => {
    if (avgScore === null || avgScore === undefined || Number.isNaN(avgScore)) {
      return 'Not Available';
    }
    if (avgScore >= 1.3) return 'Exceeds Performance';
    if (avgScore >= 1.0) return 'Meets Performance';
    return 'Needs Improvement';
  };

  const buildQuarterlyPerformanceDataset = (allUsers, allAppraisals, createdQuarters) => {
    const ascendingQuarters = sortQuartersAscending(createdQuarters);
    const activeEmployees = allUsers.filter(
      (u) => u.employmentDetails?.isActive && u.security?.role !== 'CEO'
    );

    const quarterColumns = ascendingQuarters.map((q) =>
      q.year ? `${q.name} (${q.year})` : (q.name || 'Quarter')
    );

    const headers = [
      'Employee ID',
      'Employee Name',
      'Job Title',
      'Department / Company',
      ...quarterColumns,
      'Overall Average Rating',
      'Final Overall Performance Rating'
    ];

    const rows = activeEmployees.map((u) => {
      const empId = u.employeeId || 'N/A';
      const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim() || 'Unknown Employee';
      const jobTitle = u.employmentDetails?.jobTitle || 'N/A';
      const deptOrCompany = u.employmentDetails?.department || u.companyCode || 'N/A';

      const validRatings = [];
      const quarterCells = ascendingQuarters.map((q) => {
        const matchingAppraisal = allAppraisals.find((app) => {
          const appEmpId = app.employeeId?._id || app.employeeId;
          const appQuarterId = app.appraisalQuarter?._id || app.appraisalQuarter;
          return String(appEmpId) === String(u._id) && String(appQuarterId) === String(q._id);
        });

        const rawScore = matchingAppraisal?.calculatedResults?.finalIprfScore;
        const numericScore =
          rawScore !== null && rawScore !== undefined && rawScore !== '' && !Number.isNaN(Number(rawScore))
            ? Number(rawScore)
            : null;

        if (numericScore !== null) {
          validRatings.push(numericScore);
          return Number(numericScore.toFixed(2));
        }

        return 'Not Available';
      });

      const hasAvailableRatings = validRatings.length > 0;
      const overallAverage = hasAvailableRatings
        ? validRatings.reduce((sum, val) => sum + val, 0) / validRatings.length
        : null;

      const averageCell =
        overallAverage !== null ? Number(overallAverage.toFixed(2)) : 'Not Available';
      const finalRatingCell = getFinalPerformanceRatingLabel(overallAverage);

      return [
        empId,
        empName,
        jobTitle,
        deptOrCompany,
        ...quarterCells,
        averageCell,
        finalRatingCell
      ];
    });

    return { headers, rows, orderedQuarters: ascendingQuarters };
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
      hpt: idx === 0 ? 26 : 20
    }));
  };

  const buildCeoPerformanceTableData = (allAppraisals) => {
    const yearQuarters = quarters.filter(q => String(q.year) === String(activePerformanceYear)).map(q => q._id);
    const yearlyAppraisals = allAppraisals.filter(app => {
      const qId = app.appraisalQuarter?._id || app.appraisalQuarter;
      return yearQuarters.includes(qId);
    });

    const ratingDef = CEO_RATING_DEFINITIONS[selectedPerformanceFilter] || CEO_RATING_DEFINITIONS['NI'];
    let columns = [];
    let rows = [];
    let title = '';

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
            const ratingCode = getCeoAppraisalRatingCode(app);
            const scoreVal = app.calculatedResults?.finalIprfScore !== undefined ? app.calculatedResults.finalIprfScore.toFixed(2) : '—';
            const label = `${scoreVal} — ${CEO_RATING_DEFINITIONS[ratingCode]?.title || ratingCode}`;

            if (selectedPerformanceFilter === 'ALL') {
              matchesFilter = true;
              rowQuarters[qName] = label;
            } else if (ratingCode === selectedPerformanceFilter) {
              matchesFilter = true;
              rowQuarters[qName] = label;
            } else {
              rowQuarters[qName] = '--';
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
      const specificQuarters = quarters
        .filter(q => String(q.year) === String(activePerformanceYear) && q.name === selectedPerformanceQuarter)
        .map(q => q._id);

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
        const ratingCode = getCeoAppraisalRatingCode(a);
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
        const iprfScore = a.calculatedResults?.finalIprfScore ? a.calculatedResults.finalIprfScore.toFixed(2) : '—';
        const ratingLabel = CEO_RATING_DEFINITIONS[ratingCode]?.fullLabel || ratingCode;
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

    return { title, columns, rows };
  };

  // ---------------------------------------------------------
  // 1. CSV / XLSX EXPORT ENGINE
  // ---------------------------------------------------------
  const handleCSVExport = async (reportType) => {
    const requiresQuarter = !reportType.startsWith('SYSTEM_') &&
      reportType !== 'CEO_STAFF_PERFORMANCE' &&
      reportType !== 'CEO_QUARTERLY_PERFORMANCE';

    if (requiresQuarter && !selectedQuarterId) {
      return alert("Please select a tracking quarter for this specific report.");
    }
    setExportingState({ key: reportType, format: reportType === 'CEO_QUARTERLY_PERFORMANCE' ? 'XLSX' : 'CSV' });

    try {
      const [appRes, usersRes, quartersRes] = await Promise.all([
        api.get('/appraisals').catch(() => ({ data: { data: [] } })),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        reportType === 'CEO_QUARTERLY_PERFORMANCE'
          ? api.get('/quarters').catch(() => ({ data: { data: quarters } }))
          : Promise.resolve({ data: { data: quarters } })
      ]);

      const allAppraisals = appRes.data?.data || [];
      const allUsers = usersRes.data?.data || [];
      const createdQuarters = quartersRes.data?.data || quarters || [];

      if (reportType === 'CEO_QUARTERLY_PERFORMANCE') {
        const { headers, rows } = buildQuarterlyPerformanceDataset(allUsers, allAppraisals, createdQuarters);
        if (rows.length === 0) {
          return alert('No data available for the selected filters.');
        }
        const aoaData = [headers, ...rows];
        const worksheet = XLSX.utils.aoa_to_sheet(aoaData);
        worksheet['!cols'] = headers.map((header, colIdx) => {
          const maxCellLen = aoaData.reduce((max, row) => {
            const val = row[colIdx] !== null && row[colIdx] !== undefined ? String(row[colIdx]) : '';
            return Math.max(max, val.length);
          }, String(header).length);
          return { wch: Math.min(Math.max(maxCellLen + 4, 14), 38) };
        });
        applyPdfMatchingExcelStyling(worksheet, aoaData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Quarterly Performance');
        XLSX.writeFile(workbook, 'Employee_Quarterly_Performance_Report.xlsx');
        return;
      }

      const targetQuarter = quarters.find(q => q._id === selectedQuarterId);
      const quarterAppraisals = allAppraisals.filter(app => (app.appraisalQuarter?._id || app.appraisalQuarter) === selectedQuarterId);
      const submittedUserIds = quarterAppraisals.map(app => app.employeeId?._id || app.employeeId);

      let csvRows = [];
      let filename = reportType.startsWith('SYSTEM_')
        ? `ICT_Export_${reportType}.csv`
        : `ICT_Export_${targetQuarter?.name}_${reportType}.csv`;

      // 1. BOARD SUMMARY REPORT
      if (reportType === 'BOARD_SUMMARY') {
        csvRows.push('Category,Total Count,Percentage');
        csvRows.push(`Total Staff,${allUsers.length},100%`);
        csvRows.push(`Appraisals Submitted,${quarterAppraisals.length},${((quarterAppraisals.length / allUsers.length) * 100).toFixed(1)}%`);
        const exceeds = quarterAppraisals.filter(a => a.calculatedResults?.finalIprfScore >= 1.3).length;
        csvRows.push(`Exceeds Performance (EP),${exceeds},${((exceeds / quarterAppraisals.length) * 100).toFixed(1)}%`);
      }

      // 2. APPRAISAL COMPLETION REPORT
      if (reportType === 'COMPLETION') {
        csvRows.push('Employee ID,Employee Name,Job Title,Company,Status');
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`;
          const isSubmitted = submittedUserIds.includes(u._id);
          const appRecord = quarterAppraisals.find(a => (a.employeeId?._id || a.employeeId) === u._id);
          const status = isSubmitted ? (appRecord?.workflow?.status || 'SUBMITTED') : 'PENDING / NOT STARTED';

          csvRows.push([
            u.employeeId || 'N/A', `"${empName}"`, `"${u.employmentDetails?.jobTitle || ''}"`, u.companyCode || 'FSM', status
          ].join(','));
        });
      }

      // 3. FULL AWARD REPORT
      if (reportType === 'FULL_AWARD') {
        csvRows.push('Employee ID,Employee Name,Job Title,IPRF Score,Pro-Rata Months,Base CP%,Final STIP Award (%),Status');
        quarterAppraisals.forEach(app => {
          const empId = app.employeeId?.employeeId || 'N/A';
          const empName = `${app.employeeId?.personalDetails?.firstName || ''} ${app.employeeId?.personalDetails?.lastName || ''}`;
          const prorate = app.employeeId?.employmentDetails?.prorateValue || 12;
          csvRows.push([
            empId, `"${empName}"`, `"${app.employeeId?.employmentDetails?.jobTitle || ''}"`,
            app.calculatedResults?.finalIprfScore || 0, prorate, '13.01%', `${app.stipAward || 0}%`, app.workflow?.status || 'PENDING'
          ].join(','));
        });
      }

      // 4. REPORT BY OFFICE
      if (reportType === 'BY_OFFICE') {
        csvRows.push('Company Code,Headcount,Submitted,Completion Rate,Avg IPRF');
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
        Object.keys(officeStats).forEach(code => {
          const stats = officeStats[code];
          const rate = stats.head > 0 ? ((stats.sub / stats.head) * 100).toFixed(1) : 0;
          const avgIprf = stats.sub > 0 ? (stats.iprfTotal / stats.sub).toFixed(2) : 0;
          csvRows.push([code, stats.head, stats.sub, `${rate}%`, avgIprf].join(','));
        });
      }

      // 🚨 NEW: 5. REPORT ON EVALUATED CRITERIA (NI/LS Concentrations)
      if (reportType === 'CRITERIA') {
        csvRows.push('Department (Company),Manager Name,Total Appraisals,Average Score (IPRF),Needs Improvement Count (Score < 1.0),NI Concentration %');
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

          // Identify NI/LS (Needs Improvement / Low Score) - Assuming standard < 1.0 threshold
          if (score < 1.0) {
            criteriaStats[key].niCount += 1;
          }
        });

        Object.values(criteriaStats).forEach(stat => {
          const avgScore = stat.total > 0 ? (stat.iprfSum / stat.total).toFixed(2) : 0;
          const niConcentration = stat.total > 0 ? ((stat.niCount / stat.total) * 100).toFixed(1) : 0;
          csvRows.push([
            stat.company,
            `"${stat.manager}"`,
            stat.total,
            avgScore,
            stat.niCount,
            `${niConcentration}%`
          ].join(','));
        });
      }

      // 6. SYSTEM: ALL STAFF DATABASE
      if (reportType === 'SYSTEM_ALL_STAFF') {
        csvRows.push('Employee ID,Company,First Name,Last Name,Email,Job Title,System Role,Account Status,Manager Name');
        allUsers.forEach(u => {
          const mgr = u.employmentDetails?.reportingTo?.personalDetails;
          const mgrName = mgr ? `${mgr.firstName} ${mgr.lastName}` : (u.employmentDetails?.rawManagerName || 'Unassigned');
          csvRows.push([
            u.employeeId || 'N/A', u.companyCode || 'FSM', `"${u.personalDetails?.firstName || ''}"`, `"${u.personalDetails?.lastName || ''}"`,
            `"${u.email || ''}"`, `"${u.employmentDetails?.jobTitle || ''}"`, u.security?.role || 'EMPLOYEE', u.employmentDetails?.isActive ? 'Active' : 'Inactive', `"${mgrName}"`
          ].join(','));
        });
      }

      // 7. SYSTEM: MANAGER HIERARCHY
      if (reportType === 'SYSTEM_HIERARCHY') {
        csvRows.push('Manager Name,Total Direct Reports,Staff ID,Staff Name,Staff Job Title,Staff Status');
        const managerGroups = {};
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const mgrObj = u.employmentDetails?.reportingTo;
          const mgrName = mgrObj ? `${mgrObj.personalDetails?.firstName || ''} ${mgrObj.personalDetails?.lastName || ''}` : (u.employmentDetails?.rawManagerName || 'Unassigned');
          if (!managerGroups[mgrName]) managerGroups[mgrName] = [];
          managerGroups[mgrName].push(u);
        });
        Object.keys(managerGroups).sort().forEach(mgr => {
          const count = managerGroups[mgr].length;
          managerGroups[mgr].forEach(staff => {
            const staffName = `${staff.personalDetails?.firstName || ''} ${staff.personalDetails?.lastName || ''}`;
            csvRows.push([
              `"${mgr}"`, count, staff.employeeId || 'N/A', `"${staffName}"`, `"${staff.employmentDetails?.jobTitle || ''}"`, staff.employmentDetails?.isActive ? 'Active' : 'Inactive'
            ].join(','));
          });
        });
      }

      // CEO PANEL: SYSTEM AUDIT TRAIL REPORT
      if (reportType === 'CEO_AUDIT_TRAIL') {
        csvRows.push('S.No.,Appraisal Ref,Employee Name,Action Date,Workflow Status,Last Action By');
        let index = 1;
        quarterAppraisals.forEach(a => {
          const empName = `${a.employeeId?.personalDetails?.firstName || ''} ${a.employeeId?.personalDetails?.lastName || ''}`.trim();
          const dateStr = new Date(a.updatedAt || a.createdAt).toLocaleString('en-GB');
          csvRows.push([
            index++,
            `"${a.appraisalRef || a._id}"`,
            `"${empName}"`,
            `"${dateStr}"`,
            `"${a.workflow?.status || 'UNKNOWN'}"`,
            `"${a.workflow?.lastUpdatedBy || 'System'}"`
          ].join(','));
        });
        filename = `CEO_Audit_Trail_${targetQuarter?.name || ''}.csv`;
      }

      // CEO PANEL: STAFF PERFORMANCE RATING REPORT
      if (reportType === 'CEO_STAFF_PERFORMANCE') {
        const { title: perfTitle, columns: perfCols, rows: perfRows } = buildCeoPerformanceTableData(allAppraisals);
        if (perfRows.length > 0) {
          csvRows.push(perfCols.map(c => `"${c}"`).join(','));
          perfRows.forEach(r => {
            csvRows.push(r.map(cell => typeof cell === 'string' && cell.includes(',') ? `"${cell}"` : cell).join(','));
          });
        }
        filename = `${perfTitle.replace(/[\s—]+/g, '_')}.csv`;
      }

      // HR PANEL: REPORT BY OFFICE STATION (MISSING STAFF)
      if (reportType === 'HR_OFFICE_MISSING') {
        csvRows.push('Employee ID,Employee Name,Job Title,Office Station,Manager Name');
        const missingUsers = allUsers.filter(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return false;
          if (selectedOffice && u.employmentDetails?.officeLocation !== selectedOffice) return false;
          return !submittedUserIds.includes(u._id);
        });
        missingUsers.forEach(u => {
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim();
          const mgr = u.employmentDetails?.reportingTo;
          let mgrName = 'Unassigned';
          if (mgr) {
            if (mgr.personalDetails) {
              mgrName = `${mgr.personalDetails.firstName} ${mgr.personalDetails.lastName}`.trim();
            } else {
              const foundMgr = allUsers.find(s => s._id === mgr || s._id === mgr._id);
              if (foundMgr) mgrName = `${foundMgr.personalDetails?.firstName} ${foundMgr.personalDetails?.lastName}`.trim();
            }
          } else if (u.employmentDetails?.rawManagerName) {
            mgrName = u.employmentDetails.rawManagerName;
          }
          csvRows.push([
            u.employeeId || 'N/A',
            `"${empName}"`,
            `"${u.employmentDetails?.jobTitle || ''}"`,
            `"${u.employmentDetails?.officeLocation || 'N/A'}"`,
            `"${mgrName}"`
          ].join(','));
        });
        filename = `HR_Unappraised_Staff_${selectedOffice || 'All_Offices'}_${targetQuarter?.name || ''}.csv`;
      }

      if (csvRows.length === 1) return alert('No data available for the selected filters.');
      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename.replace(/\s+/g, '_'));
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (err) {
      console.error("Export Error:", err);
      alert('Error generating report.');
    } finally {
      setExportingState({ key: null, format: null });
    }
  };


  // ---------------------------------------------------------
  // 2. UPGRADED PDF EXPORT ENGINE (jsPDF + autoTable)
  // ---------------------------------------------------------
  const handlePDFExport = async (reportType) => {
    const requiresQuarter = !reportType.startsWith('SYSTEM_') &&
      reportType !== 'CEO_STAFF_PERFORMANCE' &&
      reportType !== 'CEO_QUARTERLY_PERFORMANCE';

    if (requiresQuarter && !selectedQuarterId) {
      return alert("Please select a tracking quarter for this specific report.");
    }
    setExportingState({ key: reportType, format: 'PDF' });

    try {
      const [appRes, usersRes, quartersRes] = await Promise.all([
        api.get('/appraisals').catch(() => ({ data: { data: [] } })),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        reportType === 'CEO_QUARTERLY_PERFORMANCE'
          ? api.get('/quarters').catch(() => ({ data: { data: quarters } }))
          : Promise.resolve({ data: { data: quarters } })
      ]);

      const allAppraisals = appRes.data?.data || [];
      const allUsers = usersRes.data?.data || [];
      const createdQuarters = quartersRes.data?.data || quarters || [];

      if (reportType === 'CEO_QUARTERLY_PERFORMANCE') {
        const { headers, rows, orderedQuarters } = buildQuarterlyPerformanceDataset(allUsers, allAppraisals, createdQuarters);
        if (rows.length === 0) return alert('No data available for the selected filters.');
        const doc = new jsPDF('landscape');
        doc.setFontSize(16);
        doc.setTextColor(13, 43, 85);
        doc.text('Employee Quarterly Performance Report', 14, 15);
        doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(`Generated on: ${new Date().toLocaleString()} | Created Quarters Included: ${orderedQuarters.length}`, 14, 22);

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

        doc.save('Employee_Quarterly_Performance_Report.pdf');
        return;
      }

      const targetQuarter = quarters.find(q => q._id === selectedQuarterId);
      const quarterAppraisals = allAppraisals.filter(app => (app.appraisalQuarter?._id || app.appraisalQuarter) === selectedQuarterId);
      const submittedUserIds = quarterAppraisals.map(app => app.employeeId?._id || app.employeeId);

      // Initialize PDF Document (Landscape mode for tables)
      const doc = new jsPDF('landscape');
      let title = "System Report";
      let columns = [];
      let rows = [];

      // 1. BOARD SUMMARY REPORT
      if (reportType === 'BOARD_SUMMARY') {
        title = `Board Summary Report - ${targetQuarter?.name || ''}`;
        columns = ['Category', 'Total Count', 'Percentage'];
        rows.push(['Total Staff', allUsers.length, '100%']);
        rows.push(['Appraisals Submitted', quarterAppraisals.length, `${((quarterAppraisals.length / allUsers.length) * 100).toFixed(1)}%`]);
        const exceeds = quarterAppraisals.filter(a => a.calculatedResults?.finalIprfScore >= 1.3).length;
        rows.push(['Exceeds Performance (EP)', exceeds, `${((exceeds / quarterAppraisals.length) * 100).toFixed(1)}%`]);
      }

      // 2. APPRAISAL COMPLETION REPORT
      if (reportType === 'COMPLETION') {
        title = `Appraisal Completion Report - ${targetQuarter?.name || ''}`;
        columns = ['Employee ID', 'Employee Name', 'Job Title', 'Company Code', 'Status'];
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`;
          const isSubmitted = submittedUserIds.includes(u._id);
          const appRecord = quarterAppraisals.find(a => (a.employeeId?._id || a.employeeId) === u._id);
          const status = isSubmitted ? (appRecord?.workflow?.status || 'SUBMITTED') : 'PENDING / NOT STARTED';
          rows.push([u.employeeId || 'N/A', empName, u.employmentDetails?.jobTitle || '', u.companyCode || 'FSM', status]);
        });
      }

      // 3. FULL AWARD REPORT
      if (reportType === 'FULL_AWARD') {
        title = `Full Award Report - ${targetQuarter?.name || ''}`;
        columns = ['Employee ID', 'Employee Name', 'IPRF Score', 'Pro-Rata', 'Base CP%', 'Final Award (%)', 'Status'];
        quarterAppraisals.forEach(app => {
          const empId = app.employeeId?.employeeId || 'N/A';
          const empName = `${app.employeeId?.personalDetails?.firstName || ''} ${app.employeeId?.personalDetails?.lastName || ''}`;
          const prorate = app.employeeId?.employmentDetails?.prorateValue || 12;
          rows.push([
            empId, empName, (app.calculatedResults?.finalIprfScore || 0).toString(),
            prorate.toString(), '13.01%', `${app.stipAward || 0}%`, app.workflow?.status || 'PENDING'
          ]);
        });
      }

      // 4. REPORT BY OFFICE
      if (reportType === 'BY_OFFICE') {
        title = `Appraisal Report by Office - ${targetQuarter?.name || ''}`;
        columns = ['Company Code', 'Headcount', 'Submitted', 'Completion Rate', 'Avg IPRF'];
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
        Object.keys(officeStats).forEach(code => {
          const stats = officeStats[code];
          const rate = stats.head > 0 ? ((stats.sub / stats.head) * 100).toFixed(1) : 0;
          const avgIprf = stats.sub > 0 ? (stats.iprfTotal / stats.sub).toFixed(2) : 0;
          rows.push([code, stats.head.toString(), stats.sub.toString(), `${rate}%`, avgIprf]);
        });
      }

      // 🚨 NEW: 5. REPORT ON EVALUATED CRITERIA
      if (reportType === 'CRITERIA') {
        title = `Report on Evaluated Criteria (NI/LS) - ${targetQuarter?.name || ''}`;
        columns = ['Department', 'Manager Name', 'Total Appraisals', 'Avg Score (IPRF)', 'NI Count (<1.0)', 'NI Concentration %'];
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

        Object.values(criteriaStats).forEach(stat => {
          const avgScore = stat.total > 0 ? (stat.iprfSum / stat.total).toFixed(2) : 0;
          const niConcentration = stat.total > 0 ? ((stat.niCount / stat.total) * 100).toFixed(1) : 0;
          rows.push([
            stat.company, stat.manager, stat.total.toString(), avgScore, stat.niCount.toString(), `${niConcentration}%`
          ]);
        });
      }

      // 6. SYSTEM: ALL STAFF DATABASE
      if (reportType === 'SYSTEM_ALL_STAFF') {
        title = "Global Staff Database Export";
        columns = ['Employee ID', 'Company', 'Name', 'Email', 'Role', 'Status'];
        allUsers.forEach(u => {
          rows.push([
            u.employeeId || 'N/A', u.companyCode || 'FSM', `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`,
            u.email || '', u.security?.role || 'EMPLOYEE', u.employmentDetails?.isActive ? 'Active' : 'Inactive'
          ]);
        });
      }

      // 7. SYSTEM: MANAGER HIERARCHY
      if (reportType === 'SYSTEM_HIERARCHY') {
        title = "Manager Hierarchy Mapping";
        columns = ['Manager Name', 'Total Direct Reports', 'Staff ID', 'Staff Name', 'Staff Job Title'];
        const managerGroups = {};
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const mgrObj = u.employmentDetails?.reportingTo;
          const mgrName = mgrObj ? `${mgrObj.personalDetails?.firstName || ''} ${mgrObj.personalDetails?.lastName || ''}` : (u.employmentDetails?.rawManagerName || 'Unassigned');
          if (!managerGroups[mgrName]) managerGroups[mgrName] = [];
          managerGroups[mgrName].push(u);
        });
        Object.keys(managerGroups).sort().forEach(mgr => {
          const count = managerGroups[mgr].length;
          managerGroups[mgr].forEach(staff => {
            const staffName = `${staff.personalDetails?.firstName || ''} ${staff.personalDetails?.lastName || ''}`;
            rows.push([mgr, count.toString(), staff.employeeId || 'N/A', staffName, staff.employmentDetails?.jobTitle || '']);
          });
        });
      }

      // CEO PANEL: SYSTEM AUDIT TRAIL REPORT
      if (reportType === 'CEO_AUDIT_TRAIL') {
        title = `System Audit Trail Report - ${targetQuarter?.name || ''}`;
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

      // CEO PANEL: STAFF PERFORMANCE RATING REPORT
      if (reportType === 'CEO_STAFF_PERFORMANCE') {
        const perfData = buildCeoPerformanceTableData(allAppraisals);
        title = perfData.title;
        columns = perfData.columns;
        rows = perfData.rows;
      }

      // HR PANEL: REPORT BY OFFICE STATION (MISSING STAFF)
      if (reportType === 'HR_OFFICE_MISSING') {
        title = `Unappraised Staff - ${selectedOffice || 'All Offices'} - ${targetQuarter?.name || ''}`;
        columns = ['Employee ID', 'Employee Name', 'Job Title', 'Office Station', 'Manager Name'];
        const missingUsers = allUsers.filter(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return false;
          if (selectedOffice && u.employmentDetails?.officeLocation !== selectedOffice) return false;
          return !submittedUserIds.includes(u._id);
        });
        missingUsers.forEach(u => {
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`.trim();
          const mgr = u.employmentDetails?.reportingTo;
          let mgrName = 'Unassigned';
          if (mgr) {
            if (mgr.personalDetails) {
              mgrName = `${mgr.personalDetails.firstName} ${mgr.personalDetails.lastName}`.trim();
            } else {
              const foundMgr = allUsers.find(s => s._id === mgr || s._id === mgr._id);
              if (foundMgr) mgrName = `${foundMgr.personalDetails?.firstName} ${foundMgr.personalDetails?.lastName}`.trim();
            }
          } else if (u.employmentDetails?.rawManagerName) {
            mgrName = u.employmentDetails.rawManagerName;
          }
          rows.push([
            u.employeeId || 'N/A',
            empName,
            u.employmentDetails?.jobTitle || '',
            u.employmentDetails?.officeLocation || 'N/A',
            mgrName
          ]);
        });
      }

      if (rows.length === 0) return alert('No data available for the selected filters.');

      // --- Draw the PDF ---
      doc.setFontSize(16);
      doc.setTextColor(13, 43, 85); // #0D2B55
      doc.text(title, 14, 15);

      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 22);

      autoTable(doc, {
        startY: 28,
        head: [columns],
        body: rows,
        theme: 'striped',
        headStyles: { fillColor: [13, 43, 85], textColor: 255, fontSize: 9, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, textColor: 50 },
        alternateRowStyles: { fillColor: [245, 248, 250] },
      });

      const filename = reportType.startsWith('SYSTEM_')
        ? `ICT_Export_${reportType}.pdf`
        : reportType === 'CEO_STAFF_PERFORMANCE'
          ? `${title.replace(/[\s—]+/g, '_')}.pdf`
          : `ICT_Export_${targetQuarter?.name || 'Report'}_${reportType}.pdf`;

      doc.save(filename.replace(/\s+/g, '_'));

    } catch (err) {
      console.error("PDF Export Error:", err);
      alert('Error generating PDF report.');
    } finally {
      setExportingState({ key: null, format: null });
    }
  };


  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center text-slate-500 font-semibold animate-pulse">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#0D2B55]" /> Initializing Reports Center...
      </div>
    );
  }

  // --- UI COMPONENT: REPORT CARD ---
  const ReportCard = ({
    icon: Icon,
    title,
    description,
    badgeText,
    badgeClass,
    iconColor,
    reportKey,
    secondaryFormat = 'CSV',
    children = null
  }) => (
    <div className="bg-white rounded-[16px] border border-gray-200 shadow-sm flex flex-col h-full overflow-hidden hover:border-[#0D2B55]/30 transition-all">
      <div className="p-5 flex-grow flex flex-col">
        <div className="mb-3"><Icon className={`w-7 h-7 ${iconColor}`} strokeWidth={1.5} /></div>
        <h3 className="text-[15px] font-bold text-[#0D2B55] mb-1.5 leading-tight">{title}</h3>
        <p className="text-[12px] text-gray-500 leading-relaxed mb-4">{description}</p>
        {children && <div className="mb-4">{children}</div>}
        <div className="mt-auto">
          {badgeText && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide ${badgeClass}`}>
              {badgeText.includes('lock') ? <Lock className="w-3 h-3" /> : null}
              {badgeText}
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons Footer */}
      <div className="p-4 border-t border-gray-100 flex gap-3 bg-gray-50/30">
        <button
          onClick={() => handlePDFExport(reportKey)}
          disabled={exportingState.key !== null}
          className="flex-1 bg-[#0D2B55] hover:bg-[#1a3d6e] text-white py-2.5 rounded-[8px] flex items-center justify-center gap-2 text-[11px] font-bold transition-colors shadow-sm disabled:opacity-50"
        >
          {exportingState.key === reportKey && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
          Download PDF
        </button>
        <button
          onClick={() => handleCSVExport(reportKey)}
          disabled={exportingState.key !== null}
          className="flex-1 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 py-2.5 rounded-[8px] flex items-center justify-center gap-2 text-[11px] font-bold transition-colors shadow-sm disabled:opacity-50"
        >
          {exportingState.key === reportKey && exportingState.format === secondaryFormat ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : <Download className="w-3.5 h-3.5 text-blue-500" />}
          Download {secondaryFormat}
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-[1400px] mx-auto pb-20 font-sans text-[#0F172A] px-4 xl:px-0 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header Area */}
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1 text-[#0D2B55]">
          <BarChart2 className="w-7 h-7" strokeWidth={1.5} />
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        </div>
        <p className="text-sm text-gray-500 font-medium">
          Download and view STIP program reports — CEO, HR Manager, and Admin access only.
        </p>
      </div>

      {/* Global Quarter Selector Bar */}
      <div className="bg-[#EBF5FF] border border-[#BFDBFE] p-3 rounded-[10px] mb-6 flex flex-col sm:flex-row items-center gap-3">
        <Info className="w-5 h-5 text-blue-600 shrink-0" />
        <span className="text-[12px] text-blue-900 font-medium flex-grow">
          Click <strong>PDF</strong> for a formatted printable report or <strong>CSV</strong> for Excel/payroll import.
        </span>
        <select
          value={selectedQuarterId}
          onChange={(e) => setSelectedQuarterId(e.target.value)}
          className="w-full sm:w-auto p-2 border border-blue-200 rounded-[8px] text-[12px] font-bold outline-none bg-white text-blue-900 focus:ring-2 focus:ring-blue-500/20"
        >
          {quarters.length === 0 ? <option value="">No Quarters Found</option> : quarters.map(q => (
            <option key={q._id} value={q._id}>{q.name} ({q.year})</option>
          ))}
        </select>
      </div>

      {/* Existing ICT Admin Reports Grid (Untouched) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

        <ReportCard
          icon={ClipboardList} iconColor="text-[#D97706]" // Amber
          title="Board Summary Report"
          description="High-level summary — total headcount, CP%, EP count, and total estimated payout for Board presentation."
          badgeText="After scorecard lock" badgeClass="bg-[#FEF3C7] text-[#92400E]"
          reportKey="BOARD_SUMMARY"
        />

        <ReportCard
          icon={CheckSquare} iconColor="text-[#059669]" // Emerald
          title="Appraisal Completion Report"
          description="Per-employee appraisal status across the selected quarter — submitted, approved, pending, not started."
          badgeText="✓ Available any time" badgeClass="bg-[#D1FAE5] text-[#065F46]"
          reportKey="COMPLETION"
        />

        <ReportCard
          icon={DollarSign} iconColor="text-[#D97706]" // Amber
          title="Full Award Report"
          description="All employees — IPRF, pro-rata, base award%, final award%, STIP pay ($) — payroll-ready."
          badgeText="After scorecard lock" badgeClass="bg-[#FEF3C7] text-[#92400E]"
          reportKey="FULL_AWARD"
        />

        <ReportCard
          icon={Building} iconColor="text-[#64748B]" // Slate
          title="Report by Office"
          description="Statistics grouped by Company Code (FSM, CDU, NAR, GUM) — headcount, completion rate, average IPRF."
          badgeText="✓ Available any time" badgeClass="bg-[#D1FAE5] text-[#065F46]"
          reportKey="BY_OFFICE"
        />

        {/* 🚨 NEW: 5. Criteria Report */}
        <ReportCard
          icon={Star} iconColor="text-[#EAB308]" // Yellow/Gold
          title="Report on Evaluated Criteria"
          description="Average scores per criterion — identifies NI/LS concentrations by department and manager."
          badgeText="✓ Available any time" badgeClass="bg-[#D1FAE5] text-[#065F46]"
          reportKey="CRITERIA"
        />

        {/* ICT Specific God-Mode Reports */}
        <ReportCard
          icon={Users} iconColor="text-[#4C1D95]" // Purple
          title="Global Staff Database"
          description="Full system architecture dump. Extracts all registered employee records, IDs, company codes, and account statuses."
          badgeText="Admin only" badgeClass="bg-[#F3E8FF] text-[#6B21A8]"
          reportKey="SYSTEM_ALL_STAFF"
        />

        <ReportCard
          icon={Network} iconColor="text-[#4C1D95]" // Purple
          title="Manager Hierarchy Mapping"
          description="Extracts the complete reporting structure. Lists every manager alongside their assigned direct reports."
          badgeText="Admin only" badgeClass="bg-[#F3E8FF] text-[#6B21A8]"
          reportKey="SYSTEM_HIERARCHY"
        />

      </div>

      {/* CEO Panel Reports Section */}
      <div className="mt-10 pt-8 border-t border-gray-200">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-[#0D2B55] tracking-tight">CEO Panel Reports</h2>
          <p className="text-xs text-gray-500 font-medium">
            Executive reports available in the CEO Reports panel not already listed above.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <ReportCard
            icon={History}
            iconColor="text-[#6B21A8]"
            title="System Audit Trail Report"
            description="Full system log — every submit, approve, reject, and lock action with timestamps and user IDs."
            badgeText="CEO & Admin Only"
            badgeClass="bg-[#F3E8FF] text-[#6B21A8]"
            reportKey="CEO_AUDIT_TRAIL"
          />

          <ReportCard
            icon={Target}
            iconColor="text-[#0D2B55]"
            title="Staff Performance Rating Report"
            description="Filter and download staff appraisal details across quarters for a selected year based on performance levels and quarter."
            badgeText="⚠️ Performance Filter Active"
            badgeClass="bg-[#FEF3C7] text-[#92400E]"
            reportKey="CEO_STAFF_PERFORMANCE"
          >
            <div className="bg-gray-50 p-3 rounded-[10px] border border-gray-200 space-y-2.5">
              <div>
                <label className="text-[10px] font-bold text-gray-700 block uppercase tracking-wider mb-1">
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
                  className="w-full p-2 border border-gray-300 rounded-[8px] text-xs font-semibold text-gray-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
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
                          <option key={year} value={year}>{year}</option>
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
                    className="w-full mt-2 p-2 border border-gray-300 rounded-[8px] text-xs font-semibold text-gray-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
                  />
                )}
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-700 block uppercase tracking-wider mb-1">
                  Select Quarter:
                </label>
                <select
                  value={selectedPerformanceQuarter}
                  onChange={(e) => setSelectedPerformanceQuarter(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-[8px] text-xs font-semibold text-gray-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
                >
                  <option value="ALL">All Quarters (Q1 - Q4 Matrix)</option>
                  <option value="Q1">Q1</option>
                  <option value="Q2">Q2</option>
                  <option value="Q3">Q3</option>
                  <option value="Q4">Q4</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-700 block uppercase tracking-wider mb-1">
                  Filter by Performance Level:
                </label>
                <select
                  value={selectedPerformanceFilter}
                  onChange={(e) => setSelectedPerformanceFilter(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-[8px] text-xs font-semibold text-gray-800 bg-white focus:ring-2 focus:ring-blue-500/20 outline-none"
                >
                  <option value="ALL">All Performance Ratings (Consolidated)</option>
                  <option value="NI">0.7 — NI (Needs Improvement)</option>
                  <option value="LS">0.0 — LS (Less Than Satisfactory)</option>
                  <option value="E">1.0 — E (Fully Effective)</option>
                  <option value="EP">1.3 — EP (Exceeds Performance)</option>
                </select>
                <p className="text-[10px] text-gray-500 leading-normal pt-1">
                  {CEO_RATING_DEFINITIONS[selectedPerformanceFilter]?.description}
                </p>
              </div>
            </div>
          </ReportCard>

          <ReportCard
            icon={TrendingUp}
            iconColor="text-[#059669]"
            title="Employee Quarterly Performance Report"
            description="Each employee's final ratings across all created quarters in ascending order, overall average rating, and final overall performance rating."
            badgeText="✓ Available any time"
            badgeClass="bg-[#D1FAE5] text-[#065F46]"
            reportKey="CEO_QUARTERLY_PERFORMANCE"
            secondaryFormat="XLSX"
          />
        </div>
      </div>

      {/* HR Panel Reports Section */}
      <div className="mt-10 pt-8 border-t border-gray-200">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-[#0D2B55] tracking-tight">HR Panel Reports</h2>
          <p className="text-xs text-gray-500 font-medium">
            Human Resources reports available in the HR Admin panel not already listed above.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <ReportCard
            icon={MapPin}
            iconColor="text-[#0D2B55]"
            title="Report by Office Station"
            description="Identify staff missing appraisals, isolated by a specific office location."
            badgeText="✓ Available any time"
            badgeClass="bg-[#D1FAE5] text-[#065F46]"
            reportKey="HR_OFFICE_MISSING"
          >
            <div>
              <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider mb-1.5 block">
                Filter Station
              </label>
              <select
                value={selectedOffice}
                onChange={(e) => setSelectedOffice(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-[8px] text-xs font-bold text-gray-700 bg-gray-50 focus:ring-2 focus:ring-blue-500/20 outline-none"
              >
                <option value="">-- All Office Stations --</option>
                {officeLocations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
          </ReportCard>
        </div>
      </div>

    </div>
  );
}