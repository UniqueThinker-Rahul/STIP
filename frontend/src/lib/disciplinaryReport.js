import api from './api';

export const DISCIPLINARY_REPORT_COLUMNS = [
  'Quarter',
  'Case Registration ID',
  'Company Code',
  'Name',
  'Nature of Offence',
  'Office Stations',
  'Case Creation Date',
  'Case Closing Date',
  'Status of Disciplinary'
];

export const DISCIPLINARY_PDF_COLUMN_STYLES = {
  0: { cellWidth: 18 },
  1: { cellWidth: 24 },
  2: { cellWidth: 18 },
  3: { cellWidth: 32 },
  4: { cellWidth: 74 },
  5: { cellWidth: 26 },
  6: { cellWidth: 24 },
  7: { cellWidth: 24 },
  8: { cellWidth: 29 }
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Fetch disciplinary cases available to HR / CEO reporting panels.
 * Uses /disciplinary/all-cases first and falls back to /disciplinary/hr-queue
 * so all authorized HR and Executive roles can load live records.
 */
export async function fetchDisciplinaryCases() {
  try {
    const res = await api.get('/disciplinary/all-cases');
    return Array.isArray(res.data?.data) ? res.data.data : [];
  } catch (primaryErr) {
    try {
      const fallbackRes = await api.get('/disciplinary/hr-queue');
      return Array.isArray(fallbackRes.data?.data) ? fallbackRes.data.data : [];
    } catch (fallbackErr) {
      throw new Error('Unable to fetch disciplinary cases for report.', { cause: fallbackErr || primaryErr });
    }
  }
}

/**
 * Format a disciplinary date value consistently as "DD MMM YYYY".
 */
export function formatDisciplinaryDate(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const day = String(d.getDate()).padStart(2, '0');
  return `${day} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Resolve which reporting Quarter & Year a case belongs to.
 * Matches configured AppraisalQuarter startDate..endDate windows first,
 * falling back to calendar quarter (Q1-Q4) when outside configured cycles.
 */
export function resolveDisciplinaryQuarter(caseDateInput, quarters = []) {
  if (!caseDateInput) {
    return { label: '—', quarterCode: '', year: null };
  }

  const d = new Date(caseDateInput);
  if (Number.isNaN(d.getTime())) {
    return { label: '—', quarterCode: '', year: null };
  }

  const caseMs = d.getTime();
  if (Array.isArray(quarters) && quarters.length > 0) {
    const matched = quarters.find((q) => {
      if (!q?.startDate || !q?.endDate) return false;
      const start = new Date(q.startDate);
      const end = new Date(q.endDate);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return caseMs >= start.getTime() && caseMs <= end.getTime();
    });

    if (matched) {
      const qMatch = String(matched.name || '').match(/Q([1-4])/i);
      const quarterCode = qMatch ? `Q${qMatch[1]}` : String(matched.name || '').trim();
      const year = matched.year ? Number(matched.year) : d.getFullYear();
      const label = quarterCode ? `${quarterCode} (${year})` : String(year);
      return { label, quarterCode, year };
    }
  }

  const qNum = Math.floor(d.getMonth() / 3) + 1;
  const quarterCode = `Q${qNum}`;
  const year = d.getFullYear();
  return {
    label: `${quarterCode} (${year})`,
    quarterCode,
    year
  };
}

/**
 * Resolve a human-readable disciplinary workflow / outcome status label.
 */
export function resolveDisciplinaryStatus(caseItem) {
  const status = String(caseItem?.status || '').toUpperCase();
  const wf = String(caseItem?.hrWorkflowStatus || '').toUpperCase();

  if (status === 'CLOSED' || wf === 'CLOSED') {
    if (caseItem?.reinstatement?.isReinstated) {
      return 'Closed — Reinstated';
    }
    const finalAction = String(caseItem?.finalAction || '').trim();
    return finalAction ? `Closed — ${finalAction}` : 'Closed';
  }

  if (status === 'DRAFT') return 'Draft';
  if (wf === 'WITH_CEO') return 'With CEO';
  if (wf === 'WITH_SMT') return 'With SMT';
  if (wf === 'AWAITING_RESPONSE') return 'Awaiting Response';
  if (wf === 'DECISION_READY') return 'Decision Ready';
  if (wf === 'INVESTIGATION_COMPLETE') return 'Investigation Complete';
  if (status === 'UNDER_INVESTIGATION') return 'Under Investigation';
  return 'With HR';
}

/**
 * Resolve the Case Closing Date (only populated when case status is Closed).
 */
export function resolveDisciplinaryClosingDate(caseItem) {
  const status = String(caseItem?.status || '').toUpperCase();
  const wf = String(caseItem?.hrWorkflowStatus || '').toUpperCase();
  const isClosed = status === 'CLOSED' || wf === 'CLOSED';
  if (!isClosed) return '—';

  const rawCloseDate = caseItem?.ceoDecisionAt || caseItem?.updatedAt || null;
  return formatDisciplinaryDate(rawCloseDate);
}

/**
 * Build filtered, chronologically sorted Disciplinary Report rows & title for CSV/PDF export.
 */
export function buildDisciplinaryReportData({
  cases = [],
  users = [],
  quarters = [],
  filterQuarter = 'ALL',
  filterYear = 'ALL'
} = {}) {
  const userById = new Map();
  if (Array.isArray(users)) {
    users.forEach((u) => {
      if (u?._id) userById.set(String(u._id), u);
    });
  }

  const normalizedFilterYear = String(filterYear || '').trim();
  const hasYearFilter = normalizedFilterYear && normalizedFilterYear !== 'ALL';
  const normalizedFilterQuarter = String(filterQuarter || 'ALL').trim().toUpperCase();
  const hasQuarterFilter = normalizedFilterQuarter && normalizedFilterQuarter !== 'ALL';

  const safeCases = Array.isArray(cases) ? cases : [];
  const sortedCases = safeCases.toSorted((a, b) => {
    const tA = new Date(a?.createdAt || a?.dateRaised || a?.updatedAt || 0).getTime();
    const tB = new Date(b?.createdAt || b?.dateRaised || b?.updatedAt || 0).getTime();
    return tB - tA;
  });

  const rows = [];

  sortedCases.forEach((c) => {
    const creationDateRaw = c?.createdAt || c?.dateRaised || c?.updatedAt || null;
    const qInfo = resolveDisciplinaryQuarter(creationDateRaw, quarters);

    if (hasYearFilter && String(qInfo.year || '') !== normalizedFilterYear) {
      return;
    }
    if (hasQuarterFilter && qInfo.quarterCode.toUpperCase() !== normalizedFilterQuarter) {
      return;
    }

    const empObj = c?.employeeId && typeof c.employeeId === 'object' ? c.employeeId : null;
    const empIdKey = String(empObj?._id || c?.employeeId || '');
    const userMatch = userById.get(empIdKey) || null;

    const caseRegId =
      String(c?.caseId || '').trim() ||
      (c?._id ? `DC-${String(c._id).slice(-4).toUpperCase()}` : '—');
    const companyCode =
      String(empObj?.companyCode || userMatch?.companyCode || c?.companyCode || '').trim() || '—';

    const firstName = empObj?.personalDetails?.firstName || userMatch?.personalDetails?.firstName || '';
    const lastName = empObj?.personalDetails?.lastName || userMatch?.personalDetails?.lastName || '';
    const name = `${firstName} ${lastName}`.trim() || empObj?.name || userMatch?.name || 'Unknown Employee';

    const offencesList = Array.isArray(c?.offences)
      ? c.offences.map((o) => String(o?.offence || o?.title || '').trim()).filter(Boolean)
      : [];
    const natureOfOffence = offencesList.length > 0 ? offencesList.join('\n') : 'Not Specified';

    const officeStation =
      String(
        empObj?.employmentDetails?.officeLocation ||
          userMatch?.employmentDetails?.officeLocation ||
          empObj?.officeLocation ||
          c?.station ||
          ''
      ).trim() || 'Unassigned';

    const creationDateStr = formatDisciplinaryDate(creationDateRaw);
    const closingDateStr = resolveDisciplinaryClosingDate(c);
    const statusStr = resolveDisciplinaryStatus(c);

    rows.push([
      qInfo.label,
      caseRegId,
      companyCode,
      name,
      natureOfOffence,
      officeStation,
      creationDateStr,
      closingDateStr,
      statusStr
    ]);
  });

  const scopeParts = [];
  if (hasQuarterFilter) scopeParts.push(normalizedFilterQuarter);
  if (hasYearFilter) scopeParts.push(normalizedFilterYear);
  const titleSuffix = scopeParts.length > 0 ? ` — ${scopeParts.join(' ')}` : ' — All Quarters';

  return {
    title: `Disciplinary Report${titleSuffix}`,
    columns: DISCIPLINARY_REPORT_COLUMNS,
    rows
  };
}
