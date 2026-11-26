'use client';

import React, { useState, useEffect } from 'react';
import { Download, Loader2, Info, Lock } from 'lucide-react';
import * as XLSX from 'xlsx';
import api from '../../../../lib/api';
import usePersistentFilter from '../../../../hooks/usePersistentFilter';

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

export default function Reports() {
  const [quarters, setQuarters] = useState([]);
  const [selectedQuarterId, setSelectedQuarterId] = usePersistentFilter('reports_qtr_id', '');
  const [activeQuarterData, setActiveQuarterData] = useState(null);

  // 🚨 NEW: States for the new Office Station filter
  const [officeLocations, setOfficeLocations] = useState([]);
  const [selectedOffice, setSelectedOffice] = usePersistentFilter('reports_office_loc', '');

  const [loading, setLoading] = useState(true);
  const [exportingState, setExportingState] = useState({ key: null, format: null });
  const [success, setSuccess] = useState({ show: false, icon: '', title: '', detail: '' });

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

        // Guard clause: Only set default if no persistent quarter is selected or if the saved one doesn't exist
        if (fetchedQuarters.length > 0) {
          setSelectedQuarterId((prev) => {
            if (!prev || !fetchedQuarters.some(q => q._id === prev)) {
              return fetchedQuarters[0]._id;
            }
            return prev;
          });
        }

        // 🚨 UPGRADE: Dynamically fetch all unique office stations from the database
        let offices = configRes.data?.data?.officeLocations || [];
        if (!offices || offices.length === 0) {
          const allUsers = usersRes.data?.data || [];
          offices = [...new Set(allUsers.map(u => u.employmentDetails?.officeLocation).filter(Boolean))];
        }
        setOfficeLocations(offices.sort());

      } catch (err) {
        console.error("Failed to load reporting data", err);
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, []);

  // Update active quarter data when dropdown changes
  useEffect(() => {
    if (selectedQuarterId) {
      const q = quarters.find(q => q._id === selectedQuarterId);
      setActiveQuarterData(q);
    }
  }, [selectedQuarterId, quarters]);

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

        const rawScore = matchingAppraisal?.calculatedResults?.finalIprfScore;
        const numericScore =
          rawScore !== null && rawScore !== undefined && rawScore !== '' && !Number.isNaN(Number(rawScore))
            ? Number(rawScore)
            : null;

        if (numericScore !== null) {
          validRatings.push(numericScore);
          return Number(numericScore.toFixed(2));
        }

        return 'NA';
      });

      const hasAvailableRatings = validRatings.length > 0;
      const overallAverage = hasAvailableRatings
        ? validRatings.reduce((sum, val) => sum + val, 0) / validRatings.length
        : null;

      const averageCell =
        overallAverage !== null ? Number(overallAverage.toFixed(2)) : 'NA';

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

  const handleDownload = async (reportType, format) => {
    if (reportType !== 'quarterly_performance' && !selectedQuarterId) {
      return setSuccess({ show: true, icon: '⚠️', title: 'Action Required', detail: 'Please select a reporting quarter first.' });
    }

    // 🚨 DEBUGGING: Print the exact quarter object from the database to your browser console
    console.log("QUARTER DATA FROM DB:", activeQuarterData);

    // 🚨 FIX: Make the lock check more resilient. 
    // It will check for 'isLocked: true', OR 'status: "LOCKED"', OR if the word "lock" appears anywhere.
    const isActuallyLocked =
      activeQuarterData?.isLocked === true ||
      activeQuarterData?.status === 'LOCKED' ||
      activeQuarterData?.isLocked === 'true' ||
      JSON.stringify(activeQuarterData).toLowerCase().includes('"islocked":true');

    // Security Check
    if ((reportType === 'awards' || reportType === 'board') && !isActuallyLocked) {
      return setSuccess({
        show: true,
        icon: '🔒',
        title: 'Scorecard Not Locked',
        detail: `This report is highly sensitive. It is only available after the CEO locks the KPA scorecard for the ${activeQuarterData?.name} quarter. If you believe this is an error, please check the browser console.`
      });
    }

    setExportingState({ key: reportType, format });

    try {
      const [appRes, usersRes, quartersRes] = await Promise.all([
        api.get('/appraisals').catch(() => ({ data: { data: [] } })),
        api.get('/users').catch(() => ({ data: { data: [] } })),
        reportType === 'quarterly_performance'
          ? api.get('/quarters').catch(() => ({ data: { data: quarters } }))
          : Promise.resolve({ data: { data: quarters } })
      ]);

      const allAppraisals = appRes.data?.data || [];
      const allUsers = usersRes.data?.data || [];
      const createdQuarters = quartersRes.data?.data || quarters || [];

      if (reportType === 'quarterly_performance') {
        const title = 'Employee Average Performance Report';
        const reportYear =
          activeQuarterData?.year ||
          (createdQuarters || []).find((q) => q?._id === selectedQuarterId)?.year ||
          createdQuarters?.[0]?.year ||
          new Date().getFullYear();

        const cpByQuarter = await fetchAllFourQuarterCPs(reportYear, createdQuarters);

        const { headers, rows, orderedQuarters } = buildQuarterlyPerformanceDataset(
          allUsers,
          allAppraisals,
          createdQuarters,
          cpByQuarter
        );

        if (rows.length === 0) {
          return setSuccess({ show: true, icon: '📉', title: 'No Data', detail: 'There is no employee performance data available for this report.' });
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
          XLSX.writeFile(workbook, `${title.replace(/\s+/g, '_')}.xlsx`);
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

          doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
          return;
        }
      }

      const quarterAppraisals = allAppraisals.filter(app => (app.appraisalQuarter?._id || app.appraisalQuarter) === selectedQuarterId);
      const submittedUserIds = quarterAppraisals.map(app => app.employeeId?._id || app.employeeId);

      // --- Data Aggregation Logic ---
      let columns = [];
      let rows = [];
      let title = "";

      if (reportType === 'completion') {
        title = `Appraisal Completion Report - ${activeQuarterData?.name}`;
        columns = ['Employee ID', 'Employee Name', 'Job Title', 'Company', 'Status'];
        allUsers.forEach(u => {
          if (!u.employmentDetails?.isActive || u.security?.role === 'CEO') return;
          const empName = `${u.personalDetails?.firstName || ''} ${u.personalDetails?.lastName || ''}`;
          const isSubmitted = submittedUserIds.includes(u._id);
          const appRecord = quarterAppraisals.find(a => (a.employeeId?._id || a.employeeId) === u._id);
          const status = isSubmitted ? (appRecord?.workflow?.status || 'SUBMITTED') : 'PENDING / NOT STARTED';
          rows.push([u.employeeId || 'N/A', empName, u.employmentDetails?.jobTitle || '', u.companyCode || 'FSM', status]);
        });
      }

      if (reportType === 'awards') {
        title = `Full STIP Award Report - ${activeQuarterData?.name}`;
        columns = ['Employee ID', 'Employee Name', 'Job Title', 'IPRF Score', 'Pro-Rata', 'Base CP%', 'Final Award (%)'];
        const targetYear = activeQuarterData?.year || new Date().getFullYear();
        quarterAppraisals.forEach(app => {
          const empId = app.employeeId?.employeeId || 'N/A';
          const empName = `${app.employeeId?.personalDetails?.firstName || ''} ${app.employeeId?.personalDetails?.lastName || ''}`;
          const hireDate =
            app.employeeId?.employmentDetails?.lastHireDate ||
            app.employeeId?.employmentDetails?.dateOfHire ||
            app.employeeId?.employmentDetails?.hireDate ||
            null;
          const monthlyCalc = getProRata(hireDate, targetYear);
          const prorateValue = monthlyCalc
            ? monthlyCalc.proRata
            : Number(((app.employeeId?.employmentDetails?.prorateValue || 12) / 12).toFixed(3));
          rows.push([empId, empName, app.employeeId?.employmentDetails?.jobTitle || '', (app.calculatedResults?.finalIprfScore || 0).toString(), prorateValue.toFixed(3), '13.01%', `${app.stipAward || 0}%`]);
        });
      }

      if (reportType === 'board') {
        title = `Board of Directors Summary - ${activeQuarterData?.name}`;
        columns = ['Category', 'Total Count', 'Percentage'];
        const totalStaffCount = allUsers.length;
        const processedPct = totalStaffCount > 0 ? `${((quarterAppraisals.length / totalStaffCount) * 100).toFixed(1)}%` : '0.0%';
        const exceeds = quarterAppraisals.filter(a => a.calculatedResults?.finalIprfScore >= 1.3).length;
        const exceedsPct = totalStaffCount > 0 ? `${((exceeds / totalStaffCount) * 100).toFixed(1)}%` : '0.0%';
        rows.push(['Total Active Staff', totalStaffCount, totalStaffCount > 0 ? '100%' : '0%']);
        rows.push(['Appraisals Processed', quarterAppraisals.length, processedPct]);
        rows.push(['Exceeds Performance Ratings', exceeds, exceedsPct]);
      }

      if (reportType === 'office') {
        title = `Performance by Company Code - ${activeQuarterData?.name}`;
        columns = ['Company Code', 'Total Headcount', 'Appraisals Submitted', 'Completion Rate', 'Average IPRF Score'];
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

      if (reportType === 'criteria') {
        title = `Evaluated Criteria (NI/LS Tracking) - ${activeQuarterData?.name}`;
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
          rows.push([stat.company, stat.manager, stat.total.toString(), avgScore, stat.niCount.toString(), `${niConcentration}%`]);
        });
      }

      if (reportType === 'office_missing') {
        title = `Unappraised Staff - ${selectedOffice || 'All Offices'} - ${activeQuarterData?.name}`;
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

        if (rows.length === 0) {
          return setSuccess({ show: true, icon: '🎉', title: 'Complete', detail: `All staff in ${selectedOffice || 'all offices'} have been appraised for this quarter.` });
        }
      }

      if (rows.length === 0) {
        return setSuccess({ show: true, icon: '📉', title: 'No Data', detail: 'There is no data available for this report in the selected quarter.' });
      }

      // --- EXPORT TO CSV ---
      if (format === 'CSV') {
        let csvString = columns.join(',') + '\n';
        rows.forEach(row => {
          // Quote strings to prevent comma splitting issues
          const cleanRow = row.map(cell => typeof cell === 'string' && cell.includes(',') ? `"${cell}"` : cell);
          csvString += cleanRow.join(',') + '\n';
        });

        const blob = new Blob([csvString], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${title.replace(/\s+/g, '_')}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      // --- EXPORT TO PDF ---
      if (format === 'PDF') {
        const doc = new jsPDF('landscape');
        doc.setFontSize(16);
        doc.setTextColor(13, 43, 85);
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

        doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
      }

    } catch (err) {
      console.error("Export Error:", err);
      setSuccess({ show: true, icon: '❌', title: 'Export Failed', detail: 'An error occurred while generating the report.' });
    } finally {
      setExportingState({ key: null, format: null });
    }
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center text-slate-500 font-semibold animate-pulse">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#0D2B55]" /> Loading HR Reporting Suite...
      </div>
    );
  }

  const isLocked = activeQuarterData?.isLocked || false;

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-20 font-sans animate-in fade-in duration-500">

      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">📊 Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Download and view real-time STIP program metrics.</p>
      </div>

      {/* Global Quarter Selector Bar */}
      <div className="bg-[#EBF5FF] border border-[#BFDBFE] p-4 rounded-xl mb-6 flex flex-col sm:flex-row items-center gap-4 shadow-sm">
        <Info className="w-5 h-5 text-blue-600 shrink-0" />
        <div className="flex-grow">
          <span className="text-[13px] text-blue-900 font-medium block">
            Select a tracking quarter to generate reports. Note: CEO-level reports are disabled until the quarter scorecard is formally locked.
          </span>
        </div>
        <select
          value={selectedQuarterId}
          onChange={(e) => setSelectedQuarterId(e.target.value)}
          className="w-full sm:w-auto p-2.5 px-4 border border-blue-200 rounded-[8px] text-[13px] font-bold outline-none bg-white text-blue-900 focus:ring-2 focus:ring-blue-500/20 shadow-sm"
        >
          {quarters.length === 0 ? <option value="">No Quarters Found</option> : quarters.map(q => (
            <option key={q._id} value={q._id}>{q.name} ({q.year})</option>
          ))}
        </select>
      </div>

      {/* Reports Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

        {/* Card 1: Completion */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">✅</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Appraisal Completion Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Per-employee status across all 4 quarters — submitted, approved, pending, not started.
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

        {/* Card 2: Full Award */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">💰</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Full Award Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              All approved employees — IPRF, pro-rata, base award%, final award%, STIP pay ($) — payroll-ready.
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

        {/* Card 3: Board Summary */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">📄</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Board Summary Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              High-level summary — CP%, KPA breakdown, EP count, total payout for Board presentation.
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

        {/* 🚨 NEW Card 4: Report by Office Station (Missing Staff Filter) */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow flex flex-col">
            <div className="text-4xl mb-4">📍</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Report by Office Station</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-4">
              Identify staff missing appraisals, isolated by a specific office location.
            </div>

            <div className="mt-auto mb-4">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Filter Station</label>
              <select
                value={selectedOffice}
                onChange={e => setSelectedOffice(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 bg-slate-50 focus:border-blue-400 outline-none"
              >
                <option value="">-- All Office Stations --</option>
                {officeLocations.map(loc => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>

            <div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('office_missing', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'office_missing' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('office_missing', 'CSV')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'office_missing' && exportingState.format === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'CSV'} Download
            </button>
          </div>
        </div>

        {/* Card 5: Performance by Company Code */}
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

        {/* Card 6: Evaluated Criteria */}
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

        {/* Card 7: Employee Average Performance Report */}
        <div className="bg-white border border-slate-200 rounded-[16px] flex flex-col hover:border-slate-300 hover:shadow-md transition-all duration-200 overflow-hidden">
          <div className="p-6 flex-grow">
            <div className="text-4xl mb-4">📈</div>
            <div className="text-[16px] font-bold text-slate-900 mb-2">Employee Average Performance Report</div>
            <div className="text-xs text-slate-500 leading-relaxed mb-6">
              Each employee&apos;s final ratings across all created quarters, overall average rating, and final overall performance rating.
            </div>
            <div className="mt-auto">
              <span className="inline-flex items-center px-2.5 py-1 rounded-[6px] text-[10px] font-bold tracking-wide bg-green-50 text-green-700">✓ Available any time</span>
            </div>
          </div>
          <div className="flex bg-slate-50/50 border-t border-slate-100 p-4 gap-3">
            <button onClick={() => handleDownload('quarterly_performance', 'PDF')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'quarterly_performance' && exportingState.format === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'PDF'} Download
            </button>
            <button onClick={() => handleDownload('quarterly_performance', 'XLSX')} disabled={exportingState.key !== null} className="flex-1 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors">
              {exportingState.key === 'quarterly_performance' && exportingState.format === 'XLSX' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /> : 'XLSX'} Download
            </button>
          </div>
        </div>

      </div>

      {/* Dynamic Modal */}
      {success.show && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-8 text-center animate-in zoom-in-95 duration-200">
            <div className="text-5xl mb-4">{success.icon}</div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">{success.title}</h2>
            <p className="text-sm text-slate-500 mb-6">{success.detail}</p>
            <button
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl shadow-sm transition-colors"
              onClick={() => setSuccess({ ...success, show: false })}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}