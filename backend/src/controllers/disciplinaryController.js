const mongoose = require('mongoose');
const path = require('path');
const AdmZip = require('adm-zip');
const DisciplinaryCase = require('../models/DisciplinaryCase');
const Notification = require('../models/Notification'); // Optional, keeps your existing setup
const User = require('../models/User');
const Counselling = require('../models/Counselling'); // Moved cleanly to the top
const AuditLog = require('../models/AuditLog');
const { Offence } = require('../models/Offence');
const { SystemConfig } = require('../models/SystemConfig');
const { ensureAndFetchPropertyItems } = require('./propertyController');
const eventBus = require('../events/eventBus');
const {
  saveUploadedEvidenceToDB,
  readEvidenceBufferFromStorage,
  deleteEvidenceFromGridFS
} = require('../utils/evidenceStorage');

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

const ACTION_CODE_MAP = {
  'Admonishment (verbal warning)': 'A',
  'Written warning': 'R',
  '3-day suspension (unpaid)': 'S3',
  '10-day suspension (unpaid)': 'S10',
  '20-day suspension (unpaid)': 'S20',
  'Dismissal': 'D'
};

const ACTION_FULL_LABEL_MAP = {
  A: 'A — Admonishment (verbal warning)',
  R: 'R — Written warning',
  S3: 'S3 — 3-day suspension (unpaid)',
  S10: 'S10 — 10-day suspension (unpaid)',
  S20: 'S20 — 20-day suspension (unpaid)',
  D: 'D — Dismissal'
};

const toActionCode = (rawAction = '') => {
  const trimmed = String(rawAction || '').trim();
  if (!trimmed) return '';
  if (ACTION_CODE_MAP[trimmed]) return ACTION_CODE_MAP[trimmed];
  const codeMatch = trimmed.match(/^(S20|S10|S3|A|R|D)\b/i);
  if (codeMatch) return codeMatch[1].toUpperCase();
  const lower = trimmed.toLowerCase();
  if (lower.includes('admonishment') || lower.includes('verbal')) return 'A';
  if (lower.includes('written')) return 'R';
  if (lower.includes('3-day')) return 'S3';
  if (lower.includes('10-day')) return 'S10';
  if (lower.includes('20-day')) return 'S20';
  if (lower.includes('dismissal')) return 'D';
  return trimmed;
};

const getSixMonthCutoff = (referenceDate = new Date()) => {
  const ref = new Date(referenceDate || Date.now());
  const cutoff = new Date(ref.getTime());
  cutoff.setMonth(cutoff.getMonth() - 6);
  const msCutoff = new Date(ref.getTime() - SIX_MONTHS_MS);
  return cutoff < msCutoff ? cutoff : msCutoff;
};

const isWithinSixMonths = (caseRecord, referenceDate = new Date()) => {
  const rawDate = caseRecord?.dateRaised || caseRecord?.createdAt;
  if (!rawDate) return false;
  const recordTime = new Date(rawDate).getTime();
  if (Number.isNaN(recordTime)) return false;
  return recordTime >= getSixMonthCutoff(referenceDate).getTime();
};

const normalizeOffenceText = (str = '') =>
  String(str || '')
    .replace(/^\d+\.\s*/, '')
    .trim()
    .toLowerCase();

const getOccurrenceLabel = (count) => {
  const n = Math.max(Number(count) || 1, 1);
  if (n === 1) return '1st occurrence';
  if (n === 2) return '2nd occurrence';
  if (n === 3) return '3rd occurrence';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th occurrence`;
  if (n % 10 === 1) return `${n}st occurrence`;
  if (n % 10 === 2) return `${n}nd occurrence`;
  if (n % 10 === 3) return `${n}rd occurrence`;
  return `${n}th occurrence`;
};

const expandRangeToActions = (rangeStr = '') => {
  const parts = String(rangeStr || '')
    .split('->')
    .map(p => toActionCode(p))
    .filter(Boolean);

  if (parts.length === 0) return [];
  if (parts.length === 1) {
    return [ACTION_FULL_LABEL_MAP[parts[0]] || parts[0]];
  }

  const orderedCodes = ['A', 'R', 'S3', 'S10', 'S20', 'D'];
  const startIdx = orderedCodes.indexOf(parts[0]);
  const endIdx = orderedCodes.indexOf(parts[1]);

  if (startIdx !== -1 && endIdx !== -1 && startIdx <= endIdx) {
    return orderedCodes
      .slice(startIdx, endIdx + 1)
      .map(code => ACTION_FULL_LABEL_MAP[code] || code);
  }

  return Array.from(new Set(parts)).map(code => ACTION_FULL_LABEL_MAP[code] || code);
};

const resolveOffenceRecommendation = (offenceDoc, occurrenceNumber) => {
  if (!offenceDoc) {
    return { range: '', recommendedActions: [] };
  }
  const range =
    occurrenceNumber === 1
      ? offenceDoc.first
      : occurrenceNumber === 2
        ? offenceDoc.second
        : offenceDoc.third;

  return {
    range: range || '',
    recommendedActions: expandRangeToActions(range)
  };
};

const getQualifyingEmployeeCases = async (employeeId, referenceDate = new Date(), excludeCaseId = null) => {
  const query = {
    employeeId,
    status: { $ne: 'DRAFT' }
  };
  if (excludeCaseId) {
    query._id = { $ne: excludeCaseId };
  }

  const allPriorCases = await DisciplinaryCase.find(query).sort({ dateRaised: -1, createdAt: -1 }).lean();
  return allPriorCases.filter(c => isWithinSixMonths(c, referenceDate));
};

const resolveActorRoleLabel = (req) => {
  const rawRole = String(req?.user?.role || '').toUpperCase();
  if (rawRole.includes('HR')) return 'HR Manager';
  if (rawRole.includes('MANAGER') || rawRole === 'LM' || rawRole === 'LINE_MANAGER') return 'Line Manager';
  if (rawRole === 'CEO') return 'CEO';
  if (rawRole === 'SMT') return 'SMT';
  if (rawRole.includes('ICT')) return 'ICT Admin';
  if (rawRole === 'EMPLOYEE' || rawRole === 'STAFF') return 'Staff';
  return req?.user?.role ? String(req.user.role) : 'System';
};

const buildAuditEntry = (req, action, details = '', timestamp = new Date(), overrideRole = null) => {
  const roleLabel = overrideRole || resolveActorRoleLabel(req);
  const fullName = `${req?.user?.personalDetails?.firstName || ''} ${req?.user?.personalDetails?.lastName || ''}`.trim()
    || req?.user?.name
    || req?.user?.email
    || '';

  return {
    timestamp,
    actorRole: roleLabel,
    actorName: fullName,
    action,
    details
  };
};

const resolveEvidenceRole = (filename, caseDoc, detailMap, hrInvestigateTimestamps) => {
  if (!filename || typeof filename !== 'string') return 'LINE_MANAGER';
  if (filename.startsWith('HR-')) return 'HR_ADMIN';
  if (filename.startsWith('LM-')) return 'LINE_MANAGER';
  if (Array.isArray(caseDoc?.hrAdminEvidence) && caseDoc.hrAdminEvidence.includes(filename)) {
    return 'HR_ADMIN';
  }
  if (Array.isArray(caseDoc?.lineManagerEvidence) && caseDoc.lineManagerEvidence.includes(filename)) {
    return 'LINE_MANAGER';
  }
  if (detailMap.has(filename)) {
    return detailMap.get(filename);
  }
  const tsMatch = filename.match(/^(\d{10,})-/);
  if (tsMatch && hrInvestigateTimestamps.length > 0) {
    const fileTs = Number(tsMatch[1]);
    const createdTs = caseDoc?.createdAt ? new Date(caseDoc.createdAt).getTime() : 0;
    const isNearHrAudit = hrInvestigateTimestamps.some((hrTs) => Math.abs(fileTs - hrTs) <= 120000);
    if (isNearHrAudit && (!createdTs || Math.abs(fileTs - createdTs) > 30000)) {
      return 'HR_ADMIN';
    }
  }
  return 'LINE_MANAGER';
};

const enrichCaseEvidence = (caseDoc) => {
  const raw = typeof caseDoc?.toObject === 'function' ? caseDoc.toObject() : (caseDoc || {});
  const detailMap = new Map();
  if (Array.isArray(raw.evidenceDetails)) {
    raw.evidenceDetails.forEach((d) => {
      if (d?.filename) {
        detailMap.set(d.filename, d.uploadedByRole === 'HR_ADMIN' ? 'HR_ADMIN' : 'LINE_MANAGER');
      }
    });
  }

  const hrInvestigateTimestamps = Array.isArray(raw.auditTrail)
    ? raw.auditTrail
      .filter((a) => String(a?.action || '').toLowerCase().includes('investigation') && a?.timestamp)
      .map((a) => new Date(a.timestamp).getTime())
      .filter((t) => !Number.isNaN(t))
    : [];

  const allSet = new Set();
  [
    ...(Array.isArray(raw.attachedFiles) ? raw.attachedFiles : []),
    ...(Array.isArray(raw.lineManagerEvidence) ? raw.lineManagerEvidence : []),
    ...(Array.isArray(raw.hrAdminEvidence) ? raw.hrAdminEvidence : []),
    ...(Array.isArray(raw.evidenceDetails) ? raw.evidenceDetails.map((d) => d?.filename).filter(Boolean) : [])
  ].forEach((f) => {
    if (typeof f === 'string' && f.trim()) allSet.add(f);
  });

  const attachedFiles = Array.from(allSet);
  const lineManagerEvidence = [];
  const hrAdminEvidence = [];
  const evidenceDetails = [];

  attachedFiles.forEach((filename) => {
    const uploadedByRole = resolveEvidenceRole(filename, raw, detailMap, hrInvestigateTimestamps);
    if (uploadedByRole === 'HR_ADMIN') {
      hrAdminEvidence.push(filename);
    } else {
      lineManagerEvidence.push(filename);
    }
    const existingDetail = Array.isArray(raw.evidenceDetails)
      ? raw.evidenceDetails.find((d) => d?.filename === filename)
      : null;
    evidenceDetails.push({
      filename,
      uploadedByRole,
      uploadedAt: existingDetail?.uploadedAt || raw.updatedAt || raw.createdAt || new Date()
    });
  });

  return {
    attachedFiles,
    lineManagerEvidence,
    hrAdminEvidence,
    evidenceDetails
  };
};

const formatDisciplinaryCaseCode = (caseDoc) => {
  if (!caseDoc) return '';
  if (caseDoc.caseId && String(caseDoc.caseId).trim()) return String(caseDoc.caseId).trim();
  return caseDoc._id ? `DC-${String(caseDoc._id).slice(-4).toUpperCase()}` : '';
};

const generateNextDisciplinaryCaseId = async (referenceDate = new Date()) => {
  const ref = new Date(referenceDate);
  const fullYear = Number.isNaN(ref.getTime()) ? new Date().getFullYear() : ref.getFullYear();
  const yy = String(fullYear).slice(-2);
  const prefix = `DC${yy}`;
  const seqKey = `disciplinary_case_seq_${yy}`;

  // Seed sequence counter from any existing DC<YY><NNN> cases if not initialized yet
  const existingCounter = await SystemConfig.findOne({ key: seqKey });
  if (!existingCounter) {
    const existingWithPrefix = await DisciplinaryCase.find({
      caseId: { $regex: `^${prefix}\\d+$` }
    }).select('caseId').lean();

    let maxSeq = 0;
    existingWithPrefix.forEach((doc) => {
      const num = parseInt(String(doc.caseId).slice(prefix.length), 10);
      if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
    });

    try {
      await SystemConfig.create({ key: seqKey, value: { seq: maxSeq } });
    } catch (dupErr) {
      // Ignore concurrent counter creation race
    }
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const updatedCounter = await SystemConfig.findOneAndUpdate(
      { key: seqKey },
      { $inc: { 'value.seq': 1 } },
      { new: true, upsert: true }
    );
    const seqNum = Number(updatedCounter?.value?.seq) || 1;
    const candidate = `${prefix}${String(seqNum).padStart(3, '0')}`;
    const alreadyExists = await DisciplinaryCase.exists({ caseId: candidate });
    if (!alreadyExists) return candidate;
  }

  return `${prefix}${String(Date.now()).slice(-4)}`;
};

const emitDisciplinaryNotification = ({
  caseDoc,
  senderId,
  recipientRole,
  recipientIds = [],
  targetRole,
  title,
  message,
  type = 'DISCIPLINARY_ALERT',
  actionPath = '',
  emailSubject = '',
  emailHeading = '',
  emailIntro = '',
  extraRows = [],
  calloutHtml = ''
}) => {
  if (!caseDoc || !targetRole || !title || !message) return;

  setImmediate(async () => {
    try {
      const caseCode = formatDisciplinaryCaseCode(caseDoc);
      let empName = 'Staff Member';
      let empId = 'N/A';

      if (caseDoc.employeeId && typeof caseDoc.employeeId === 'object' && caseDoc.employeeId.personalDetails) {
        empName = `${caseDoc.employeeId.personalDetails.firstName || ''} ${caseDoc.employeeId.personalDetails.lastName || ''}`.trim() || empName;
        empId = caseDoc.employeeId.employeeId || empId;
      } else if (caseDoc.employeeId) {
        const emp = await User.findById(caseDoc.employeeId).select('employeeId personalDetails').lean();
        if (emp) {
          empName = `${emp.personalDetails?.firstName || ''} ${emp.personalDetails?.lastName || ''}`.trim() || empName;
          empId = emp.employeeId || empId;
        }
      }

      const primaryOffence = Array.isArray(caseDoc.offences) && caseDoc.offences[0]?.offence
        ? caseDoc.offences[0].offence
        : 'Disciplinary Offence';
      const primaryOccurrence = Array.isArray(caseDoc.offences) && caseDoc.offences[0]?.occurrence
        ? caseDoc.offences[0].occurrence
        : '';
      const caseOffencesCount = Array.isArray(caseDoc.offences) && caseDoc.offences.length > 0
        ? caseDoc.offences.length
        : 1;

      let exactEmployeeOffenceCount = caseOffencesCount;
      if (caseDoc.employeeId) {
        const empObjId = caseDoc.employeeId?._id || caseDoc.employeeId;
        const refDate = caseDoc.dateRaised || caseDoc.createdAt || new Date();
        const empCases = await DisciplinaryCase.find({
          employeeId: empObjId,
          status: { $ne: 'DRAFT' }
        }).select('offences dateRaised createdAt').lean();

        const activeCases = empCases.filter(
          (c) => String(c._id) === String(caseDoc._id) || isWithinSixMonths(c, refDate)
        );
        const scopedCases = activeCases.length > 0 ? activeCases : empCases;
        if (scopedCases.length > 0) {
          exactEmployeeOffenceCount = scopedCases.reduce(
            (sum, c) => sum + (Array.isArray(c.offences) && c.offences.length > 0 ? c.offences.length : 1),
            0
          );
        }
      }

      const offenceCountDisplay = exactEmployeeOffenceCount > caseOffencesCount
        ? `${exactEmployeeOffenceCount} (${caseOffencesCount} in this case${primaryOccurrence ? ` — ${primaryOccurrence}` : ''})`
        : `${exactEmployeeOffenceCount}${primaryOccurrence ? ` (${primaryOccurrence})` : ''}`;

      eventBus.emit('DISCIPLINARY_EVENT', {
        senderId: senderId || undefined,
        recipientRole,
        recipientIds,
        targetRole,
        title: title.replace('{CASE}', caseCode).replace('{EMP}', empName),
        message: message.replace('{CASE}', caseCode).replace('{EMP}', empName),
        type,
        actionPath,
        emailSubject: (emailSubject || title).replace('{CASE}', caseCode).replace('{EMP}', empName),
        emailHeading: (emailHeading || title).replace('{CASE}', caseCode).replace('{EMP}', empName),
        emailIntro: (emailIntro || message).replace('{CASE}', caseCode).replace('{EMP}', empName),
        emailRows: [
          { label: 'Case ID', value: `<strong>${caseCode}</strong>` },
          { label: 'Employee', value: `${empName} (ID: ${empId})` },
          { label: 'Offence', value: primaryOffence },
          { label: 'Offence Count', value: offenceCountDisplay },
          ...extraRows
        ],
        calloutHtml
      });
    } catch (err) {
      console.error('Disciplinary notification dispatch error:', err);
    }
  });
};

// Notify ONLY the assigned Executive Member (employmentDetails.executiveTo) for an employee's disciplinary case
const notifyPortfolioExecutiveForCase = async ({
  caseDoc,
  senderId,
  title,
  message,
  type = 'DISCIPLINARY_ALERT',
  extraRows = [],
  calloutHtml = ''
}) => {
  try {
    const empObjId = caseDoc?.employeeId?._id || caseDoc?.employeeId;
    if (!empObjId) return;
    const emp = await User.findById(empObjId).select('employmentDetails.executiveTo').lean();
    const executiveId = emp?.employmentDetails?.executiveTo;
    if (!executiveId) return;

    emitDisciplinaryNotification({
      caseDoc,
      senderId,
      recipientIds: [executiveId],
      targetRole: 'EXECUTIVE',
      title,
      message,
      type,
      actionPath: '/dashboard/executive/disciplinary/discipline',
      extraRows,
      calloutHtml
    });
  } catch (err) {
    console.error('Executive portfolio case notification error:', err);
  }
};

// Preview 6-month qualifying cases, occurrence counts, and recommended actions for an employee
exports.getCaseEligibilityPreview = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const referenceDate = req.query?.dateRaised ? new Date(req.query.dateRaised) : new Date();
    const qualifyingCases = await getQualifyingEmployeeCases(employeeId, referenceDate);
    const qualifyingCaseCount = qualifyingCases.length;
    const isFourthCaseBlocked = false;

    const offencesCatalog = await Offence.find({}).lean();

    const offenceBreakdown = offencesCatalog.map(offDoc => {
      const targetNorm = normalizeOffenceText(offDoc.offence);
      const priorSameCount = qualifyingCases.filter(c =>
        Array.isArray(c.offences) &&
        c.offences.some(o => normalizeOffenceText(o?.offence) === targetNorm)
      ).length;
      const nextOccurrenceNumber = priorSameCount + 1;
      const rec = resolveOffenceRecommendation(offDoc, Math.min(nextOccurrenceNumber, 3));

      return {
        offenceId: offDoc.id,
        offence: offDoc.offence,
        category: offDoc.category,
        priorSixMonthCount: priorSameCount,
        occurrenceNumber: nextOccurrenceNumber,
        occurrence: getOccurrenceLabel(nextOccurrenceNumber),
        recommendedRange: rec.range,
        recommendedActions: rec.recommendedActions
      };
    });

    res.status(200).json({
      success: true,
      data: {
        qualifyingCaseCount,
        maxCasesAllowed: null,
        isFourthCaseBlocked,
        qualifyingCases,
        offenceBreakdown
      }
    });
  } catch (error) {
    console.error("Error computing case eligibility preview:", error);
    res.status(500).json({ success: false, message: 'Server Error checking case eligibility.' });
  }
};

// 1. Create a new case or save as draft (UPDATED FOR MULTER FILE UPLOADS)
exports.createCase = async (req, res) => {
  try {
    // FormData sends complex objects as JSON strings, so we parse them
    const employeeId = req.body.employeeId;
    const offences = JSON.parse(req.body.offences);
    const dateRaised = req.body.dateRaised;
    const statement = req.body.statement;
    const isSerious = req.body.isSerious === 'true'; // FormData boolean handling
    const status = req.body.status;

    const qualifyingCases = await getQualifyingEmployeeCases(employeeId, dateRaised || new Date());

    const offencesCatalog = await Offence.find({}).lean();
    const enrichedOffences = Array.isArray(offences)
      ? offences.map(offItem => {
        const targetNorm = normalizeOffenceText(offItem?.offence);
        const priorSameCount = qualifyingCases.filter(c =>
          Array.isArray(c.offences) &&
          c.offences.some(o => normalizeOffenceText(o?.offence) === targetNorm)
        ).length;
        const occurrenceNumber = priorSameCount + 1;
        const occurrenceLabel = getOccurrenceLabel(occurrenceNumber);

        const matchedDoc = offencesCatalog.find(d => normalizeOffenceText(d.offence) === targetNorm);
        const { recommendedActions } = resolveOffenceRecommendation(matchedDoc, Math.min(occurrenceNumber, 3));
        const chosenAction =
          offItem?.action && (recommendedActions.length === 0 || recommendedActions.includes(offItem.action))
            ? offItem.action
            : (recommendedActions[0] || offItem?.action || '');

        return {
          offence: offItem?.offence || '',
          action: chosenAction,
          occurrence: occurrenceLabel
        };
      })
      : [];

    // Upload evidence buffers directly into MongoDB GridFS (no local disk storage)
    const attachedFiles = await saveUploadedEvidenceToDB(req.files, 'LM-', {
      caseEmployeeId: String(employeeId || ''),
      uploadedBy: String(req.user.id || '')
    });
    const evidenceDetails = attachedFiles.map(filename => ({
      filename,
      uploadedByRole: 'LINE_MANAGER',
      uploadedAt: new Date()
    }));

    const offenceCount = enrichedOffences.length;
    const initialAuditTrail = [
      buildAuditEntry(
        req,
        status === 'SUBMITTED_TO_HR'
          ? `Raised case with ${offenceCount} offence(s)`
          : `Saved draft case with ${offenceCount} offence(s)`,
        isSerious ? 'Flagged as a serious offence' : '',
        dateRaised ? new Date(dateRaised) : new Date(),
        'Line Manager'
      )
    ];

    const caseId = await generateNextDisciplinaryCaseId(new Date());

    const newCase = new DisciplinaryCase({
      caseId,
      employeeId,
      raisedBy: req.user.id,
      offences: enrichedOffences,
      dateRaised,
      statement,
      isSerious,
      status,
      hrWorkflowStatus: 'WITH_HR',
      auditTrail: initialAuditTrail,
      attachedFiles,
      lineManagerEvidence: attachedFiles,
      hrAdminEvidence: [],
      evidenceDetails
    });

    await newCase.save();

    if (status === 'SUBMITTED_TO_HR') {
      emitDisciplinaryNotification({
        caseDoc: newCase,
        senderId: req.user.id || req.user._id,
        recipientRole: 'HR_ADMIN',
        targetRole: 'HR_ADMIN',
        title: isSerious ? 'Urgent: Serious Disciplinary Case ({CASE})' : 'New Disciplinary Case Submitted ({CASE})',
        message: isSerious
          ? `A serious disciplinary case ({CASE}) for {EMP} was raised and requires immediate HR review.`
          : `Line Manager submitted disciplinary case {CASE} for {EMP} to HR Queue.`,
        type: isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED',
        actionPath: '/dashboard/hr/disciplinary/queue',
        extraRows: [
          { label: 'Severity', value: isSerious ? '<strong style="color:#DC2626;">SERIOUS OFFENCE</strong>' : 'Standard Case' }
        ]
      });

      notifyPortfolioExecutiveForCase({
        caseDoc: newCase,
        senderId: req.user.id || req.user._id,
        title: isSerious ? 'Portfolio Serious Disciplinary Case ({CASE})' : 'New Portfolio Disciplinary Case ({CASE})',
        message: isSerious
          ? `A serious disciplinary case ({CASE}) was raised for {EMP} (under your portfolio) and submitted to HR.`
          : `Line Manager submitted disciplinary case {CASE} for {EMP} (under your portfolio) to HR.`,
        type: isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED',
        extraRows: [
          { label: 'Severity', value: isSerious ? '<strong style="color:#DC2626;">SERIOUS OFFENCE</strong>' : 'Standard Case' }
        ]
      });
    }

    res.status(201).json({ success: true, data: newCase });
  } catch (error) {
    console.error("Error creating disciplinary case:", error);
    res.status(500).json({ success: false, message: 'Server Error saving case.' });
  }
};

// 2. Fetch past cases for an employee
exports.getEmployeeCases = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const pastCases = await DisciplinaryCase.find({
      employeeId,
      status: { $ne: 'DRAFT' }
    }).sort({ createdAt: -1 }).lean();

    const enrichedCases = pastCases.map((c) => ({
      ...c,
      ...enrichCaseEvidence(c)
    }));

    res.status(200).json({ success: true, data: enrichedCases });
  } catch (error) {
    console.error("Error fetching employee cases:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching case history.' });
  }
};

// 3. Fetch cases raised by the logged-in Line Manager
exports.getMyCases = async (req, res) => {
  try {
    const cases = await DisciplinaryCase.find({ raisedBy: req.user.id })
      .populate('employeeId', 'personalDetails employmentDetails companyCode')
      .sort({ createdAt: -1 });

    const formattedCases = cases.map(c => {
      const ev = enrichCaseEvidence(c);
      return {
        _id: c._id,
        caseId: formatDisciplinaryCaseCode(c),
        employeeId: c.employeeId,
        employeeName: `${c.employeeId?.personalDetails?.firstName || ''} ${c.employeeId?.personalDetails?.lastName || ''}`.trim(),
        jobTitle: c.employeeId?.employmentDetails?.jobTitle || '',
        offences: c.offences,
        isSerious: c.isSerious,
        status: c.status,
        hrWorkflowStatus: c.hrWorkflowStatus,
        finalAction: c.finalAction || '',
        dateRaised: c.dateRaised,
        attachedFiles: ev.attachedFiles,
        lineManagerEvidence: ev.lineManagerEvidence,
        hrAdminEvidence: ev.hrAdminEvidence,
        evidenceDetails: ev.evidenceDetails,
        auditTrail: c.auditTrail || []
      };
    });

    res.status(200).json({ success: true, data: formattedCases });
  } catch (error) {
    console.error("Error fetching my cases:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching cases.' });
  }
};

// 4. Update a case status from DRAFT to SUBMITTED_TO_HR
exports.submitToHR = async (req, res) => {
  try {
    const { id } = req.params;
    const existingCase = await DisciplinaryCase.findOne({ _id: id, raisedBy: req.user.id, status: 'DRAFT' });
    if (!existingCase) {
      return res.status(404).json({ success: false, message: 'Draft not found or unauthorized.' });
    }

    const offenceCount = Array.isArray(existingCase.offences) ? existingCase.offences.length : 0;
    const auditEntry = buildAuditEntry(
      req,
      `Submitted case to HR with ${offenceCount} offence(s)`,
      '',
      new Date(),
      'Line Manager'
    );

    const updatedCase = await DisciplinaryCase.findOneAndUpdate(
      { _id: id, raisedBy: req.user.id, status: 'DRAFT' },
      {
        status: 'SUBMITTED_TO_HR',
        hrWorkflowStatus: 'WITH_HR',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (updatedCase) {
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        recipientRole: 'HR_ADMIN',
        targetRole: 'HR_ADMIN',
        title: updatedCase.isSerious ? 'Urgent: Serious Disciplinary Case ({CASE})' : 'New Disciplinary Case Submitted ({CASE})',
        message: updatedCase.isSerious
          ? `Serious disciplinary case {CASE} for {EMP} was submitted to HR Queue.`
          : `Line Manager submitted disciplinary case {CASE} for {EMP} to HR Queue.`,
        type: updatedCase.isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED',
        actionPath: '/dashboard/hr/disciplinary/queue'
      });

      notifyPortfolioExecutiveForCase({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        title: updatedCase.isSerious ? 'Portfolio Serious Disciplinary Case ({CASE})' : 'Portfolio Disciplinary Case Submitted ({CASE})',
        message: `Line Manager submitted disciplinary case {CASE} for {EMP} (under your portfolio) to HR.`,
        type: updatedCase.isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED'
      });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error submitting case:", error);
    res.status(500).json({ success: false, message: 'Server Error submitting case.' });
  }
};

// 5. Toggle the Serious flag (Flag / Unflag)
exports.toggleSeriousFlag = async (req, res) => {
  try {
    const { id } = req.params;
    const { isSerious } = req.body;
    const auditEntry = buildAuditEntry(
      req,
      isSerious ? 'Flagged case as a serious offence' : 'Removed serious offence flag'
    );

    const updatedCase = await DisciplinaryCase.findOneAndUpdate(
      { _id: id, raisedBy: req.user.id },
      {
        isSerious: Boolean(isSerious),
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found or unauthorized.' });
    }

    if (updatedCase.isSerious && updatedCase.status !== 'DRAFT') {
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        recipientRole: 'HR_ADMIN',
        targetRole: 'HR_ADMIN',
        title: 'Urgent: Serious Offence Flagged ({CASE})',
        message: `Case {CASE} for {EMP} has been flagged as a serious offence requiring immediate HR review.`,
        type: 'DISCIPLINARY_SERIOUS_ALERT',
        actionPath: '/dashboard/hr/disciplinary/queue'
      });

      notifyPortfolioExecutiveForCase({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        title: 'Portfolio Case Flagged Serious ({CASE})',
        message: `Case {CASE} for {EMP} (under your portfolio) was flagged as a serious offence.`,
        type: 'DISCIPLINARY_SERIOUS_ALERT'
      });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error toggling serious flag:", error);
    res.status(500).json({ success: false, message: 'Server Error toggling flag.' });
  }
};

// 6. Delete a draft case
exports.deleteDraft = async (req, res) => {
  try {
    const { id } = req.params;

    const deletedCase = await DisciplinaryCase.findOneAndDelete({
      _id: id,
      raisedBy: req.user.id,
      status: 'DRAFT'
    });

    if (!deletedCase) {
      return res.status(404).json({ success: false, message: 'Draft not found, already submitted, or unauthorized.' });
    }

    await deleteEvidenceFromGridFS(deletedCase.attachedFiles || []);

    res.status(200).json({ success: true, message: 'Draft successfully deleted.' });
  } catch (error) {
    console.error("Error deleting case:", error);
    res.status(500).json({ success: false, message: 'Server Error deleting case.' });
  }
};

// 7. Fetch properties pending retrieval (Dynamic: real Dismissal cases + live PropertyItem checklist)
exports.getPropertiesToRetrieve = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const masterItems = await ensureAndFetchPropertyItems();

    // Include cases raised by this manager OR cases belonging to employees reporting to this manager
    const directReports = await User.find({ 'employmentDetails.reportingTo': userId }).select('_id').lean();
    const directReportIds = directReports.map((u) => u._id);

    const ownershipQuery = directReportIds.length > 0
      ? { $or: [{ raisedBy: userId }, { employeeId: { $in: directReportIds } }] }
      : { raisedBy: userId };

    const dismissalCases = await DisciplinaryCase.find({
      ...ownershipQuery,
      $or: [
        { status: 'CLOSED', finalAction: { $regex: /(^D\b|dismissal)/i } },
        { hrWorkflowStatus: 'CLOSED', finalAction: { $regex: /(^D\b|dismissal)/i } }
      ]
    })
      .populate('employeeId', 'personalDetails employmentDetails companyCode')
      .sort({ ceoDecisionAt: -1, updatedAt: -1 })
      .lean();

    const formatPropertyRow = (c) => {
      const savedItems = Array.isArray(c.propertyRetrieval?.items) && c.propertyRetrieval.items.length > 0
        ? c.propertyRetrieval.items
        : null;

      // Use saved snapshot if already started/recorded; otherwise dynamically use latest ICT Settings master items
      const checklistItems = savedItems
        ? savedItems.map((it) => ({
          itemId: it.itemId || null,
          name: it.name,
          returned: Boolean(it.returned),
          returnedAt: it.returnedAt || null,
          notes: it.notes || ''
        }))
        : masterItems.map((m) => ({
          itemId: m._id,
          name: m.name,
          returned: false,
          returnedAt: null,
          notes: ''
        }));

      const totalCount = checklistItems.length;
      const returnedCount = checklistItems.filter((it) => it.returned).length;

      let statusText = 'Not started';
      let retrievalStatus = 'NOT_STARTED';
      if (totalCount > 0 && returnedCount === totalCount) {
        statusText = `All ${totalCount} returned`;
        retrievalStatus = 'COMPLETED';
      } else if (returnedCount > 0) {
        statusText = `${returnedCount} of ${totalCount} returned`;
        retrievalStatus = 'IN_PROGRESS';
      } else if (savedItems && c.propertyRetrieval?.status === 'IN_PROGRESS') {
        statusText = `0 of ${totalCount} returned`;
        retrievalStatus = 'IN_PROGRESS';
      }

      const empDetails = c.employeeId?.employmentDetails || {};
      const department =
        empDetails.department ||
        empDetails.officeLocation ||
        c.employeeId?.companyCode ||
        '—';

      return {
        _id: c._id,
        caseId: formatDisciplinaryCaseCode(c),
        employeeName: `${c.employeeId?.personalDetails?.firstName || ''} ${c.employeeId?.personalDetails?.lastName || ''}`.trim() || 'Unknown Employee',
        jobTitle: empDetails.jobTitle || '—',
        department,
        returnedCount,
        totalCount,
        statusText,
        retrievalStatus,
        hasSavedChecklist: Boolean(savedItems),
        items: checklistItems,
        updatedAt: c.propertyRetrieval?.updatedAt || null
      };
    };

    const pendingProperties = dismissalCases.map(formatPropertyRow);

    res.status(200).json({ success: true, data: pendingProperties });
  } catch (error) {
    console.error("Error fetching properties:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching properties.' });
  }
};

// Save or update returned company property checklist for a dismissed employee case
exports.savePropertyRetrieval = async (req, res) => {
  try {
    const { id } = req.params;
    const { items } = req.body;
    const userId = req.user.id || req.user._id;

    if (!Array.isArray(items)) {
      return res.status(400).json({ success: false, message: 'Checklist items array is required.' });
    }

    const targetCase = await DisciplinaryCase.findById(id)
      .populate('employeeId', 'personalDetails employmentDetails companyCode');

    if (!targetCase) {
      return res.status(404).json({ success: false, message: 'Disciplinary case not found.' });
    }

    // Verify ownership or leadership authorization
    const role = String(req.user?.role || '').toUpperCase();
    const isAdminOrHr = ['HR_ADMIN', 'HR_MANAGER', 'ICT_ADMIN', 'CEO', 'ADMIN'].includes(role);
    const isCaseRaiser = String(targetCase.raisedBy) === String(userId);
    const isDirectManager = String(targetCase.employeeId?.employmentDetails?.reportingTo || '') === String(userId);

    if (!isAdminOrHr && !isCaseRaiser && !isDirectManager) {
      return res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to update property retrieval for this case.' });
    }

    const now = new Date();
    const sanitizedItems = items
      .filter((it) => it && String(it.name || '').trim())
      .map((it) => ({
        itemId: it.itemId || null,
        name: String(it.name).trim(),
        returned: Boolean(it.returned),
        returnedAt: it.returned ? (it.returnedAt ? new Date(it.returnedAt) : now) : null,
        notes: String(it.notes || '').trim()
      }));

    const totalCount = sanitizedItems.length;
    const returnedCount = sanitizedItems.filter((it) => it.returned).length;

    let status = 'NOT_STARTED';
    let statusText = 'Not started';
    if (totalCount > 0 && returnedCount === totalCount) {
      status = 'COMPLETED';
      statusText = `All ${totalCount} returned`;
    } else if (returnedCount > 0) {
      status = 'IN_PROGRESS';
      statusText = `${returnedCount} of ${totalCount} returned`;
    } else if (totalCount > 0) {
      status = 'IN_PROGRESS';
      statusText = `0 of ${totalCount} returned`;
    }

    const auditEntry = buildAuditEntry(
      req,
      `Updated company property retrieval (${returnedCount} of ${totalCount} returned)`,
      returnedCount === totalCount ? 'All company property items marked returned' : '',
      now
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        propertyRetrieval: {
          status,
          items: sanitizedItems,
          updatedAt: now,
          updatedBy: userId
        },
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    )
      .populate('employeeId', 'personalDetails employmentDetails companyCode')
      .lean();

    const empDetails = updatedCase.employeeId?.employmentDetails || {};
    res.status(200).json({
      success: true,
      data: {
        _id: updatedCase._id,
        caseId: formatDisciplinaryCaseCode(updatedCase),
        employeeName: `${updatedCase.employeeId?.personalDetails?.firstName || ''} ${updatedCase.employeeId?.personalDetails?.lastName || ''}`.trim() || 'Unknown Employee',
        jobTitle: empDetails.jobTitle || '—',
        department: empDetails.department || empDetails.officeLocation || updatedCase.employeeId?.companyCode || '—',
        returnedCount,
        totalCount,
        statusText,
        retrievalStatus: status,
        hasSavedChecklist: true,
        items: sanitizedItems,
        updatedAt: now
      }
    });
  } catch (error) {
    console.error("Error saving property retrieval:", error);
    res.status(500).json({ success: false, message: 'Server Error saving property retrieval checklist.' });
  }
};

// Fetch a single case by ID for editing
exports.getCaseById = async (req, res) => {
  try {
    const caseData = await DisciplinaryCase.findOne({ _id: req.params.id, raisedBy: req.user.id })
      .populate('employeeId', 'personalDetails employmentDetails')
      .lean();
    if (!caseData) return res.status(404).json({ success: false, message: 'Case not found' });
    res.status(200).json({ success: true, data: { ...caseData, ...enrichCaseEvidence(caseData) } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// Update an existing draft case
exports.updateCase = async (req, res) => {
  try {
    const { id } = req.params;
    const existingDraft = await DisciplinaryCase.findOne({ _id: id, raisedBy: req.user.id, status: 'DRAFT' });
    if (!existingDraft) {
      return res.status(404).json({ success: false, message: 'Draft not found or cannot be edited' });
    }

    const offences = JSON.parse(req.body.offences);
    const dateRaised = req.body.dateRaised;
    const statement = req.body.statement;
    const isSerious = req.body.isSerious === 'true';
    const status = req.body.status;

    // Handle files: Keep old ones not deleted, store newly uploaded buffers in MongoDB GridFS
    const retainedFiles = req.body.retainedFiles ? JSON.parse(req.body.retainedFiles) : [];
    const removedFiles = (existingDraft.attachedFiles || []).filter(f => !retainedFiles.includes(f));
    if (removedFiles.length > 0) {
      await deleteEvidenceFromGridFS(removedFiles);
    }
    const newAttachedFiles = await saveUploadedEvidenceToDB(req.files, 'LM-', {
      caseId: String(id),
      uploadedBy: String(req.user.id || '')
    });
    const existingHrFiles = Array.isArray(existingDraft.hrAdminEvidence) ? existingDraft.hrAdminEvidence : [];
    const lineManagerEvidence = [...retainedFiles.filter(f => !existingHrFiles.includes(f)), ...newAttachedFiles];
    const attachedFiles = Array.from(new Set([...lineManagerEvidence, ...existingHrFiles]));

    const existingDetails = Array.isArray(existingDraft.evidenceDetails) ? existingDraft.evidenceDetails : [];
    const retainedSet = new Set(attachedFiles);
    const keptDetails = existingDetails.filter(d => d?.filename && retainedSet.has(d.filename));
    const keptDetailNames = new Set(keptDetails.map(d => d.filename));
    const backfilledRetained = lineManagerEvidence
      .filter(f => !keptDetailNames.has(f))
      .map(filename => ({ filename, uploadedByRole: 'LINE_MANAGER', uploadedAt: existingDraft.createdAt || new Date() }));
    const newDetails = newAttachedFiles.map(filename => ({
      filename,
      uploadedByRole: 'LINE_MANAGER',
      uploadedAt: new Date()
    }));
    const evidenceDetails = [...keptDetails, ...backfilledRetained, ...newDetails];

    const auditEntry = buildAuditEntry(
      req,
      status === 'SUBMITTED_TO_HR'
        ? `Updated and submitted case to HR with ${offences.length} offence(s)`
        : `Updated draft case with ${offences.length} offence(s)`
    );

    const updatedCase = await DisciplinaryCase.findOneAndUpdate(
      { _id: id, raisedBy: req.user.id, status: 'DRAFT' },
      {
        offences,
        dateRaised,
        statement,
        isSerious,
        status,
        attachedFiles,
        lineManagerEvidence,
        evidenceDetails,
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) return res.status(404).json({ success: false, message: 'Draft not found or cannot be edited' });

    if (status === 'SUBMITTED_TO_HR') {
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        recipientRole: 'HR_ADMIN',
        targetRole: 'HR_ADMIN',
        title: updatedCase.isSerious ? 'Urgent: Serious Disciplinary Case ({CASE})' : 'New Disciplinary Case Submitted ({CASE})',
        message: `Line Manager submitted updated case {CASE} for {EMP} to HR Queue.`,
        type: updatedCase.isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED',
        actionPath: '/dashboard/hr/disciplinary/queue'
      });

      notifyPortfolioExecutiveForCase({
        caseDoc: updatedCase,
        senderId: req.user.id || req.user._id,
        title: updatedCase.isSerious ? 'Portfolio Serious Disciplinary Case ({CASE})' : 'Portfolio Disciplinary Case Submitted ({CASE})',
        message: `Line Manager submitted updated disciplinary case {CASE} for {EMP} (under your portfolio) to HR.`,
        type: updatedCase.isSerious ? 'DISCIPLINARY_SERIOUS_ALERT' : 'DISCIPLINARY_RAISED'
      });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error updating case' });
  }
};

// Fetch queue / referred cases for HR, SMT, and CEO
exports.getHrQueue = async (req, res) => {
  try {
    const role = String(req.user?.role || '').toUpperCase();
    const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
      ? req.user.secondaryRoles.map(r => String(r).toUpperCase())
      : [];
    const allowedRoles = ['HR_ADMIN', 'HR_MANAGER', 'ADMIN', 'ICT_ADMIN', 'SMT', 'CEO'];
    const hasAccess = allowedRoles.includes(role) || secondaryRoles.some(r => allowedRoles.includes(r));

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'Forbidden: insufficient role permissions.' });
    }

    const filter = { status: { $ne: 'DRAFT' } };
    if (role === 'SMT' && !['HR_ADMIN', 'HR_MANAGER', 'ADMIN', 'ICT_ADMIN', 'CEO'].includes(role)) {
      filter.hrWorkflowStatus = { $in: ['WITH_SMT', 'WITH_CEO'] };
    }

    const cases = await DisciplinaryCase.find(filter)
      .populate('employeeId', 'personalDetails employmentDetails companyCode')
      .populate('raisedBy', 'personalDetails employmentDetails')
      .sort({ updatedAt: -1 })
      .lean();

    const formatted = cases.map(c => {
      const raisedByName = `${c.raisedBy?.personalDetails?.firstName || ''} ${c.raisedBy?.personalDetails?.lastName || ''}`.trim();
      const hasSmt = Boolean(
        String(c.smtRecommendation?.action || '').trim() ||
        String(c.smtRecommendation?.rationale || '').trim() ||
        c.forwardedToSmtAt
      );

      const ev = enrichCaseEvidence(c);

      return {
        ...c,
        ...ev,
        raisedByName,
        incidentDetails: c.statement,
        auditTrail: Array.isArray(c.auditTrail) ? c.auditTrail : [],
        history: {
          chargeDate: c.dateRaised ? new Date(c.dateRaised).toISOString().slice(0, 10) : '',
          manager: {
            name: raisedByName,
            date: c.dateRaised ? new Date(c.dateRaised).toISOString().slice(0, 10) : ''
          },
          managerAction: c.offences?.[0]?.action || '',
          isSerious: Boolean(c.isSerious),
          hrReviewDate: c.noticeDate ? new Date(c.noticeDate).toISOString().slice(0, 10) : '',
          hrNotes: c.statement || '',
          discussionManager: c.investigationDetails?.discussionManager || '',
          discussionEmployee: c.investigationDetails?.discussionEmployee || '',
          witnesses: c.investigationDetails?.witnesses || [],
          evidence: ev.attachedFiles.length > 0
            ? `${ev.attachedFiles.length} file(s) attached`
            : '',
          evidenceFiles: ev.attachedFiles,
          lineManagerEvidence: ev.lineManagerEvidence,
          hrAdminEvidence: ev.hrAdminEvidence,
          evidenceDetails: ev.evidenceDetails,
          escalation: hasSmt ? 'HR → SMT → CEO' : 'HR → CEO (direct)',
          employeeResponse: c.employeeResponse || ''
        }
      };
    });

    res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    console.error("Error fetching HR queue:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching HR queue.' });
  }
};

// Acknowledge serious offence alert in HR Queue
exports.acknowledgeSeriousAlert = async (req, res) => {
  try {
    const { id } = req.params;
    const auditEntry = buildAuditEntry(req, 'Acknowledged serious offence alert', '', new Date(), 'HR Manager');

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        hrAcknowledged: true,
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error acknowledging alert:", error);
    res.status(500).json({ success: false, message: 'Server Error acknowledging alert.' });
  }
};

// Save HR investigation notes, witnesses, and uploaded evidence files
exports.recordInvestigation = async (req, res) => {
  try {
    const { id } = req.params;
    const { findings = '', discussionManager = '', discussionEmployee = '', witnesses = [] } = req.body;

    let parsedWitnesses = witnesses;
    if (typeof witnesses === 'string') {
      try {
        parsedWitnesses = JSON.parse(witnesses);
      } catch {
        parsedWitnesses = [];
      }
    }

    const cleanWitnesses = Array.isArray(parsedWitnesses)
      ? parsedWitnesses.filter(w => String(w?.name || '').trim() !== '')
      : [];

    const newAttachedFiles = await saveUploadedEvidenceToDB(req.files, 'HR-', {
      caseId: String(id),
      uploadedBy: String(req.user.id || req.user._id || '')
    });
    const newEvidenceDetails = newAttachedFiles.map(filename => ({
      filename,
      uploadedByRole: 'HR_ADMIN',
      uploadedAt: new Date()
    }));

    const auditDetails = newAttachedFiles.length > 0
      ? `Uploaded ${newAttachedFiles.length} investigation evidence file(s)`
      : '';
    const auditEntry = buildAuditEntry(req, 'Recorded investigation notes', auditDetails, new Date(), 'HR Manager');

    const pushPayload = newAttachedFiles.length > 0
      ? {
        auditTrail: auditEntry,
        attachedFiles: { $each: newAttachedFiles },
        hrAdminEvidence: { $each: newAttachedFiles },
        evidenceDetails: { $each: newEvidenceDetails }
      }
      : { auditTrail: auditEntry };

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        status: 'UNDER_INVESTIGATION',
        hrWorkflowStatus: 'INVESTIGATION_COMPLETE',
        investigationDetails: {
          findings: String(findings),
          discussionManager: String(discussionManager),
          discussionEmployee: String(discussionEmployee),
          witnesses: cleanWitnesses
        },
        $push: pushPayload
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error saving investigation:", error);
    res.status(500).json({ success: false, message: 'Server Error saving investigation.' });
  }
};

// Issue official notice and start 5 working-day response window
exports.issueOfficialNotice = async (req, res) => {
  try {
    const { id } = req.params;
    const { noticeDate } = req.body;

    if (!noticeDate) {
      return res.status(400).json({ success: false, message: 'Notice date is required.' });
    }

    const auditEntry = buildAuditEntry(
      req,
      'Issued official notice',
      '5 working-day response window started',
      new Date(),
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        noticeDate: new Date(noticeDate),
        hrWorkflowStatus: 'AWAITING_RESPONSE',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    if (updatedCase.employeeId) {
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user?.id || req.user?._id,
        recipientIds: [updatedCase.employeeId],
        targetRole: 'EMPLOYEE',
        title: 'Official Disciplinary Notice Issued ({CASE})',
        message: 'HR has issued an official disciplinary notice ({CASE}). Please review and submit your response within 5 working days.',
        type: 'DISCIPLINARY_NOTICE_ISSUED',
        actionPath: '/dashboard/employee/disciplinary/notices',
        extraRows: [
          { label: 'Notice Date', value: new Date(noticeDate).toISOString().slice(0, 10) }
        ]
      });
    }

    if (updatedCase.raisedBy) {
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user?.id || req.user?._id,
        recipientIds: [updatedCase.raisedBy],
        targetRole: 'MANAGER',
        title: 'Notice Issued for Case ({CASE})',
        message: 'HR has issued the official notice to {EMP} for case {CASE}.',
        type: 'DISCIPLINARY_NOTICE_ISSUED',
        actionPath: '/dashboard/manager/disciplinary/team'
      });
    }

    notifyPortfolioExecutiveForCase({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      title: 'Portfolio Case Notice Issued ({CASE})',
      message: 'HR issued an official disciplinary notice to {EMP} (under your portfolio) for case {CASE}.',
      type: 'DISCIPLINARY_NOTICE_ISSUED',
      extraRows: [
        { label: 'Notice Date', value: new Date(noticeDate).toISOString().slice(0, 10) }
      ]
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error issuing notice:", error);
    res.status(500).json({ success: false, message: 'Server Error issuing notice.' });
  }
};

// Record employee written response
exports.recordEmployeeResponse = async (req, res) => {
  try {
    const { id } = req.params;
    const { response = '' } = req.body;

    if (!String(response).trim()) {
      return res.status(400).json({ success: false, message: 'Employee response is required.' });
    }

    const auditEntry = buildAuditEntry(req, 'Employee submitted response', '', new Date(), 'Staff');

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        employeeResponse: String(response).trim(),
        hrWorkflowStatus: 'DECISION_READY',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'HR_ADMIN',
      targetRole: 'HR_ADMIN',
      title: 'Employee Response Recorded ({CASE})',
      message: '{EMP} submitted a written response for disciplinary case {CASE}. Ready for decision / forwarding.',
      type: 'DISCIPLINARY_RESPONSE_RECORDED',
      actionPath: '/dashboard/hr/disciplinary/queue'
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error recording response:", error);
    res.status(500).json({ success: false, message: 'Server Error recording response.' });
  }
};

// Proceed to decision stage without employee response after 5 working days
exports.proceedWithoutResponse = async (req, res) => {
  try {
    const { id } = req.params;
    const auditEntry = buildAuditEntry(
      req,
      'Proceeded without employee response',
      '5 working-day response window elapsed',
      new Date(),
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        hrWorkflowStatus: 'DECISION_READY',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'HR_ADMIN',
      targetRole: 'HR_ADMIN',
      title: 'Response Window Elapsed ({CASE})',
      message: 'Case {CASE} for {EMP} moved to Decision Ready after the 5 working-day window.',
      type: 'DISCIPLINARY_RESPONSE_RECORDED',
      actionPath: '/dashboard/hr/disciplinary/queue'
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error proceeding without response:", error);
    res.status(500).json({ success: false, message: 'Server Error updating case status.' });
  }
};

// Save Jury of Peers details
exports.saveJuryDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const { finding = '', recommendedAction = '', panelNotes = '', juryMembers = [] } = req.body;

    const cleanMembers = Array.isArray(juryMembers)
      ? juryMembers.filter(m => String(m?.name || '').trim() !== '')
      : [];

    const auditEntry = buildAuditEntry(
      req,
      'Recorded Jury of Peers panel',
      recommendedAction ? `Recommended ${toActionCode(recommendedAction) || recommendedAction}` : '',
      new Date(),
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        juryDetails: {
          isActive: true,
          finding: String(finding),
          recommendedAction: String(recommendedAction),
          panelNotes: String(panelNotes),
          juryMembers: cleanMembers
        },
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error saving jury details:", error);
    res.status(500).json({ success: false, message: 'Server Error saving jury details.' });
  }
};

// HR forwards case to SMT with recommendation
exports.forwardCaseToSmt = async (req, res) => {
  try {
    const { id } = req.params;
    const { smtMember, smtMemberName = '', hrRecommendedAction, hrRationale } = req.body;

    if (!smtMember || !hrRecommendedAction || !hrRationale || !String(hrRationale).trim()) {
      return res.status(400).json({
        success: false,
        message: 'SMT member, HR recommendation, and rationale are required.'
      });
    }

    const now = new Date();
    const actionCode = toActionCode(hrRecommendedAction);
    const auditEntry = buildAuditEntry(
      req,
      'Forwarded case to SMT',
      `HR recommends ${actionCode || hrRecommendedAction}`,
      now,
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        smtMember,
        smtMemberName: String(smtMemberName).trim(),
        hrRecommendedAction: String(hrRecommendedAction).trim(),
        hrRationale: String(hrRationale).trim(),
        forwardedToSmtAt: now,
        hrWorkflowStatus: 'WITH_SMT',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    const isValidSmtId = mongoose.Types.ObjectId.isValid(smtMember);
    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientIds: isValidSmtId ? [smtMember] : [],
      recipientRole: isValidSmtId ? undefined : 'SMT',
      targetRole: 'SMT',
      title: 'Disciplinary Referral for SMT Review ({CASE})',
      message: 'HR referred case {CASE} ({EMP}) to SMT with recommended action: ' + (actionCode || hrRecommendedAction) + '.',
      type: 'DISCIPLINARY_FORWARDED_SMT',
      actionPath: '/dashboard/smt/referrals',
      extraRows: [
        { label: 'HR Recommends', value: String(hrRecommendedAction) },
        { label: 'HR Rationale', value: String(hrRationale).trim() }
      ]
    });

    notifyPortfolioExecutiveForCase({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      title: 'Portfolio Case Referred to SMT ({CASE})',
      message: 'HR referred disciplinary case {CASE} for {EMP} (under your portfolio) to the SMT.',
      type: 'DISCIPLINARY_FORWARDED_SMT',
      extraRows: [
        { label: 'HR Recommends', value: String(hrRecommendedAction) },
        { label: 'HR Rationale', value: String(hrRationale).trim() }
      ]
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error forwarding to SMT:", error);
    res.status(500).json({ success: false, message: 'Server Error forwarding case to SMT.' });
  }
};

// HR forwards case directly to CEO with recommendation
exports.forwardCaseToCeo = async (req, res) => {
  try {
    const { id } = req.params;
    const { hrRecommendedAction, hrRationale } = req.body;

    if (!hrRecommendedAction || !hrRationale || !String(hrRationale).trim()) {
      return res.status(400).json({
        success: false,
        message: 'HR recommendation and rationale are required.'
      });
    }

    const now = new Date();
    const actionCode = toActionCode(hrRecommendedAction);
    const auditEntry = buildAuditEntry(
      req,
      'Forwarded case directly to the CEO',
      `HR recommends ${actionCode || hrRecommendedAction}`,
      now,
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        hrRecommendedAction: String(hrRecommendedAction).trim(),
        hrRationale: String(hrRationale).trim(),
        forwardedToCeoAt: now,
        hrWorkflowStatus: 'WITH_CEO',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'CEO',
      targetRole: 'CEO',
      title: 'Disciplinary Referral Awaiting CEO Decision ({CASE})',
      message: 'HR forwarded disciplinary case {CASE} for {EMP} directly to the CEO for final decision.',
      type: 'DISCIPLINARY_FORWARDED_CEO',
      actionPath: '/dashboard/ceo/disciplinary/referrals',
      extraRows: [
        { label: 'HR Recommends', value: String(hrRecommendedAction) },
        { label: 'HR Rationale', value: String(hrRationale).trim() }
      ]
    });

    notifyPortfolioExecutiveForCase({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      title: 'Portfolio Case Forwarded to CEO ({CASE})',
      message: 'HR forwarded disciplinary case {CASE} for {EMP} (under your portfolio) directly to the CEO.',
      type: 'DISCIPLINARY_FORWARDED_CEO',
      extraRows: [
        { label: 'HR Recommends', value: String(hrRecommendedAction) },
        { label: 'HR Rationale', value: String(hrRationale).trim() }
      ]
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error forwarding to CEO:", error);
    res.status(500).json({ success: false, message: 'Server Error forwarding case to CEO.' });
  }
};

// SMT submits recommendation and forwards case to CEO
exports.submitSmtRecommendation = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, rationale } = req.body;

    if (!action || !rationale || !String(rationale).trim()) {
      return res.status(400).json({ success: false, message: 'Recommendation action and rationale are required.' });
    }

    const recommendedAt = new Date();
    const actionCode = toActionCode(action);
    const auditEntry = buildAuditEntry(
      req,
      `Forwarded recommendation to CEO — SMT recommends ${actionCode || action}`,
      String(rationale).trim(),
      recommendedAt,
      'SMT'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        smtRecommendation: {
          action,
          rationale: String(rationale).trim(),
          recommendedBy: req.user.id || req.user._id || null,
          recommendedAt
        },
        hrWorkflowStatus: 'WITH_CEO',
        forwardedToCeoAt: recommendedAt,
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'CEO',
      targetRole: 'CEO',
      title: 'SMT Recommendation Submitted ({CASE})',
      message: 'SMT submitted recommendation (' + (actionCode || action) + ') for {EMP} ({CASE}) — awaiting CEO final decision.',
      type: 'DISCIPLINARY_SMT_RECOMMENDED',
      actionPath: '/dashboard/ceo/disciplinary/referrals',
      extraRows: [
        { label: 'SMT Recommends', value: String(action) },
        { label: 'SMT Rationale', value: String(rationale).trim() }
      ]
    });

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'HR_ADMIN',
      targetRole: 'HR_ADMIN',
      title: 'SMT Forwarded Case {CASE} to CEO',
      message: 'SMT submitted recommendation (' + (actionCode || action) + ') for {EMP} and forwarded case {CASE} to the CEO.',
      type: 'DISCIPLINARY_SMT_RECOMMENDED',
      actionPath: '/dashboard/hr/disciplinary/cases'
    });

    notifyPortfolioExecutiveForCase({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      title: 'Portfolio Case SMT Recommendation ({CASE})',
      message: 'SMT submitted recommendation (' + (actionCode || action) + ') for {EMP} ({CASE}, under your portfolio) and forwarded it to the CEO.',
      type: 'DISCIPLINARY_SMT_RECOMMENDED',
      extraRows: [
        { label: 'SMT Recommends', value: String(action) },
        { label: 'SMT Rationale', value: String(rationale).trim() }
      ]
    });

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error submitting SMT recommendation:", error);
    res.status(500).json({ success: false, message: 'Server Error submitting SMT recommendation.' });
  }
};

// CEO records final decision and closes the case
exports.recordCeoDecision = async (req, res) => {
  try {
    const { id } = req.params;
    const { finalAction, action, ceoNote, note } = req.body;
    const resolvedAction = String(finalAction || action || '').trim();
    const resolvedNote = String(ceoNote ?? note ?? '').trim();

    if (!resolvedAction) {
      return res.status(400).json({ success: false, message: 'Final action is required.' });
    }

    const existingCase = await DisciplinaryCase.findById(id);
    if (!existingCase) {
      return res.status(404).json({ success: false, message: 'Case not found.' });
    }

    const decisionAt = new Date();
    const actionCode = toActionCode(resolvedAction);
    const auditEntry = buildAuditEntry(
      req,
      `Recorded final decision — ${actionCode || resolvedAction}`,
      resolvedNote,
      decisionAt,
      'CEO'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        finalAction: resolvedAction,
        ceoNote: resolvedNote,
        ceoDecisionBy: req.user?.id || req.user?._id || null,
        ceoDecisionAt: decisionAt,
        status: 'CLOSED',
        hrWorkflowStatus: 'CLOSED',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (updatedCase) {
      const isDismissalDecision = actionCode === 'D' || /dismissal/i.test(resolvedAction);
      emitDisciplinaryNotification({
        caseDoc: updatedCase,
        senderId: req.user?.id || req.user?._id,
        recipientRole: 'HR_ADMIN',
        targetRole: 'HR_ADMIN',
        title: isDismissalDecision
          ? 'Employee Dismissed by CEO ({CASE})'
          : 'CEO Final Decision Recorded ({CASE})',
        message: isDismissalDecision
          ? 'CEO announced Dismissal for {EMP} ({CASE}). Case closed — please review in Staff Management to manually move this employee to the Recycle Bin.'
          : 'CEO recorded final decision (' + (actionCode || resolvedAction) + ') for {EMP} ({CASE}). Case closed.',
        type: 'DISCIPLINARY_DECISION_RECORDED',
        actionPath: isDismissalDecision ? '/dashboard/hr/staff' : '/dashboard/hr/disciplinary/cases',
        extraRows: [
          { label: 'Final Decision', value: resolvedAction },
          ...(isDismissalDecision
            ? [{ label: 'Action Required', value: 'Review in Staff Management and manually move employee to Recycle Bin if required' }]
            : []),
          ...(resolvedNote ? [{ label: 'CEO Note', value: resolvedNote }] : [])
        ]
      });

      if (updatedCase.raisedBy) {
        emitDisciplinaryNotification({
          caseDoc: updatedCase,
          senderId: req.user?.id || req.user?._id,
          recipientIds: [updatedCase.raisedBy],
          targetRole: 'MANAGER',
          title: 'CEO Final Decision on Case {CASE}',
          message: 'CEO recorded final decision (' + (actionCode || resolvedAction) + ') for {EMP} ({CASE}).',
          type: 'DISCIPLINARY_DECISION_RECORDED',
          actionPath: '/dashboard/manager/disciplinary/team',
          extraRows: [
            { label: 'Final Decision', value: resolvedAction },
            ...(resolvedNote ? [{ label: 'CEO Note', value: resolvedNote }] : [])
          ]
        });
      }

      if (updatedCase.employeeId) {
        emitDisciplinaryNotification({
          caseDoc: updatedCase,
          senderId: req.user?.id || req.user?._id,
          recipientIds: [updatedCase.employeeId],
          targetRole: 'EMPLOYEE',
          title: 'Disciplinary Case Decision ({CASE})',
          message: 'The CEO has recorded the final decision (' + (actionCode || resolvedAction) + ') on disciplinary case {CASE}.',
          type: 'DISCIPLINARY_DECISION_RECORDED',
          actionPath: '/dashboard/employee/disciplinary/notices',
          extraRows: [
            { label: 'Final Decision', value: resolvedAction }
          ]
        });
      }

      notifyPortfolioExecutiveForCase({
        caseDoc: updatedCase,
        senderId: req.user?.id || req.user?._id,
        title: isDismissalDecision
          ? 'Portfolio Employee Dismissed by CEO ({CASE})'
          : 'Portfolio Case CEO Decision Recorded ({CASE})',
        message: 'CEO recorded final decision (' + (actionCode || resolvedAction) + ') for {EMP} ({CASE}, under your portfolio). Case closed.',
        type: 'DISCIPLINARY_DECISION_RECORDED',
        extraRows: [
          { label: 'Final Decision', value: resolvedAction },
          ...(resolvedNote ? [{ label: 'CEO Note', value: resolvedNote }] : [])
        ]
      });
    }

    res.status(200).json({ success: true, data: updatedCase });
  } catch (error) {
    console.error("Error recording CEO decision:", error);
    res.status(500).json({ success: false, message: 'Server Error recording final decision.' });
  }
};

// ================= COUNSELLING CONTROLLERS ================= //

// 1. Create a new counselling record
exports.createCounselling = async (req, res) => {
  try {
    const { employeeId, issue, discussed, outcome, date } = req.body;

    // Safety mapping for auth middleware payload variations
    const userId = req.user._id || req.user.id;

    const newCounselling = new Counselling({
      employeeId,
      raisedBy: userId,
      issue,
      discussed,
      outcome,
      date
    });

    await newCounselling.save();
    res.status(201).json({ success: true, data: newCounselling });
  } catch (error) {
    console.error("Error saving counselling:", error);
    res.status(500).json({ success: false, message: 'Server error saving counselling.' });
  }
};

// 2. Fetch all counselling records logged by this manager
exports.getMyCounsellings = async (req, res) => {
  try {
    // Safety mapping for auth middleware payload variations
    const userId = req.user._id || req.user.id;

    const records = await Counselling.find({ raisedBy: userId })
      .populate('employeeId', 'personalDetails employmentDetails')
      .sort({ date: -1 })
      .lean();

    const escalatedCases = await DisciplinaryCase.find({
      escalatedFromCounsellingId: { $in: records.map(r => r._id) }
    }).select('_id caseId escalatedFromCounsellingId').lean();

    const caseByCounsellingId = new Map(
      escalatedCases.map(c => [String(c.escalatedFromCounsellingId), formatDisciplinaryCaseCode(c)])
    );

    const formatted = records.map((rec, idx) => {
      const idStr = String(rec._id);
      const linkedCaseCode = rec.escalatedCaseId || caseByCounsellingId.get(idStr) || '';
      return {
        ...rec,
        refCode: rec.refCode || `CN-${2001 + idx}`,
        isEscalated: Boolean(rec.isEscalated || linkedCaseCode),
        escalatedCaseId: linkedCaseCode
      };
    });

    res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    console.error("Error fetching counselling records:", error);
    res.status(500).json({ success: false, message: 'Server error fetching counselling.' });
  }
};

// 3. Update a counselling record
exports.updateCounselling = async (req, res) => {
  try {
    const { id } = req.params;
    const { issue, discussed, outcome, date } = req.body;
    const userId = req.user._id || req.user.id;

    const updated = await Counselling.findOneAndUpdate(
      { _id: id, raisedBy: userId },
      {
        ...(issue !== undefined ? { issue } : {}),
        ...(discussed !== undefined ? { discussed } : {}),
        ...(outcome !== undefined ? { outcome } : {}),
        ...(date !== undefined ? { date } : {})
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Counselling record not found or unauthorized.' });
    }

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating counselling:", error);
    res.status(500).json({ success: false, message: 'Server error updating counselling.' });
  }
};

// 4. Delete a counselling record
exports.deleteCounselling = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id || req.user.id;

    const deleted = await Counselling.findOneAndDelete({ _id: id, raisedBy: userId });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Counselling record not found or unauthorized.' });
    }

    res.status(200).json({ success: true, message: 'Counselling record deleted.' });
  } catch (error) {
    console.error("Error deleting counselling:", error);
    res.status(500).json({ success: false, message: 'Server error deleting counselling.' });
  }
};

// 5. Escalate a counselling record into a formal disciplinary case (WITH_HR in HR Queue)
exports.escalateCounsellingToCase = async (req, res) => {
  try {
    const { id } = req.params;
    const { offences = [], dateRaised, statement } = req.body;
    const userId = req.user._id || req.user.id;

    const counsellingRecord = await Counselling.findOne({ _id: id, raisedBy: userId });
    if (!counsellingRecord) {
      return res.status(404).json({ success: false, message: 'Counselling record not found or unauthorized.' });
    }

    const effectiveDate = dateRaised || new Date();
    const qualifyingCases = await getQualifyingEmployeeCases(counsellingRecord.employeeId, effectiveDate);

    const offencesCatalog = await Offence.find({}).lean();
    const enrichedOffences = Array.isArray(offences)
      ? offences.map(offItem => {
        const targetNorm = normalizeOffenceText(offItem?.offence);
        const priorSameCount = qualifyingCases.filter(c =>
          Array.isArray(c.offences) &&
          c.offences.some(o => normalizeOffenceText(o?.offence) === targetNorm)
        ).length;
        const occurrenceNumber = priorSameCount + 1;
        const occurrenceLabel = getOccurrenceLabel(occurrenceNumber);

        const matchedDoc = offencesCatalog.find(d => normalizeOffenceText(d.offence) === targetNorm);
        const { recommendedActions } = resolveOffenceRecommendation(matchedDoc, Math.min(occurrenceNumber, 3));
        const chosenAction =
          offItem?.action && (recommendedActions.length === 0 || recommendedActions.includes(offItem.action))
            ? offItem.action
            : (recommendedActions[0] || offItem?.action || '');

        return {
          offence: offItem?.offence || '',
          action: chosenAction,
          occurrence: occurrenceLabel
        };
      })
      : [];

    const cnRef = counsellingRecord.refCode || `CN-${String(counsellingRecord._id).slice(-4).toUpperCase()}`;
    const carriedNotes = [
      counsellingRecord.issue ? `Counselling Issue: ${counsellingRecord.issue}` : '',
      counsellingRecord.discussed ? `Discussion Notes: ${counsellingRecord.discussed}` : '',
      statement ? String(statement).trim() : ''
    ].filter(Boolean).join('\n\n');

    const auditEntry = buildAuditEntry(
      req,
      `Escalated counselling ${cnRef} to formal disciplinary case`,
      `Submitted to HR (${enrichedOffences.length} offence(s))`,
      new Date(),
      'Line Manager'
    );

    const nextCaseId = await generateNextDisciplinaryCaseId(new Date());

    const newCase = new DisciplinaryCase({
      caseId: nextCaseId,
      employeeId: counsellingRecord.employeeId,
      raisedBy: req.user.id || userId,
      escalatedFromCounsellingId: counsellingRecord._id,
      escalatedFromCounsellingRef: cnRef,
      offences: enrichedOffences,
      dateRaised: effectiveDate,
      statement: carriedNotes || counsellingRecord.issue || 'Escalated from counselling.',
      isSerious: false,
      status: 'SUBMITTED_TO_HR',
      hrWorkflowStatus: 'WITH_HR',
      auditTrail: [auditEntry],
      attachedFiles: []
    });

    await newCase.save();

    const caseCode = formatDisciplinaryCaseCode(newCase);
    await Counselling.findByIdAndUpdate(id, {
      isEscalated: true,
      escalatedCaseId: caseCode,
      escalatedCaseObjectId: newCase._id
    });

    emitDisciplinaryNotification({
      caseDoc: newCase,
      senderId: req.user?.id || userId,
      recipientRole: 'HR_ADMIN',
      targetRole: 'HR_ADMIN',
      title: 'Counselling Escalated to Case ({CASE})',
      message: 'Line Manager escalated counselling record ' + cnRef + ' for {EMP} into formal disciplinary case {CASE}.',
      type: 'DISCIPLINARY_RAISED',
      actionPath: '/dashboard/hr/disciplinary/queue'
    });

    notifyPortfolioExecutiveForCase({
      caseDoc: newCase,
      senderId: req.user?.id || userId,
      title: 'Portfolio Counselling Escalated ({CASE})',
      message: 'Line Manager escalated counselling record ' + cnRef + ' for {EMP} (under your portfolio) into disciplinary case {CASE}.',
      type: 'DISCIPLINARY_RAISED'
    });

    res.status(201).json({
      success: true,
      data: {
        case: newCase,
        caseCode,
        counsellingId: counsellingRecord._id
      }
    });
  } catch (error) {
    console.error("Error escalating counselling to case:", error);
    res.status(500).json({ success: false, message: 'Server error escalating counselling to a formal case.' });
  }
};

// Fetch ALL counselling records for HR Oversight
exports.getAllCounsellings = async (req, res) => {
  try {
    const records = await Counselling.find()
      .populate('employeeId', 'personalDetails employmentDetails')
      .sort({ date: -1 });

    res.status(200).json({ success: true, data: records });
  } catch (error) {
    console.error("Error fetching all counselling records for HR:", error);
    res.status(500).json({ success: false, message: 'Server error fetching counselling logs.' });
  }
};

// ================= ICT ADMIN CONTROLLER METHODS ================= //

// Fetch ALL disciplinary cases across the company for ICT Admin
exports.getAllCasesForIctAdmin = async (req, res) => {
  try {
    const role = String(req.user?.role || '').toUpperCase();
    const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
      ? req.user.secondaryRoles.map(r => String(r).toUpperCase())
      : [];
    const allowedRoles = ['ICT_ADMIN', 'ADMIN', 'HR_ADMIN', 'CEO'];
    const hasAccess = allowedRoles.includes(role) || secondaryRoles.some(r => allowedRoles.includes(r));

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'Forbidden: Insufficient role permissions.' });
    }

    const cases = await DisciplinaryCase.find()
      .populate('employeeId', 'personalDetails employmentDetails companyCode employeeId staffId email name')
      .populate('raisedBy', 'personalDetails employmentDetails name email')
      .populate('smtMember', 'personalDetails employmentDetails name')
      .populate('ceoDecisionBy', 'personalDetails employmentDetails name')
      .sort({ createdAt: -1 })
      .lean();

    const formatted = cases.map(c => {
      const raisedByName = `${c.raisedBy?.personalDetails?.firstName || ''} ${c.raisedBy?.personalDetails?.lastName || ''}`.trim()
        || c.raisedBy?.name || 'Line Manager';
      const hasSmt = Boolean(
        String(c.smtRecommendation?.action || '').trim() ||
        String(c.smtRecommendation?.rationale || '').trim() ||
        c.forwardedToSmtAt
      );

      const caseDate = c.createdAt || c.dateRaised || new Date();
      const ageInMs = Date.now() - new Date(caseDate).getTime();
      const ageInDays = Math.max(0, Math.floor(ageInMs / (1000 * 60 * 60 * 24)));
      const isOlderThan3Months = ageInDays >= 90;
      const isOlderThan6Months = ageInDays >= 180;

      const ev = enrichCaseEvidence(c);

      return {
        ...c,
        ...ev,
        caseId: c.caseId || `DC-${String(c._id || '').slice(-4).toUpperCase()}`,
        raisedByName,
        incidentDetails: c.statement,
        auditTrail: Array.isArray(c.auditTrail) ? c.auditTrail : [],
        ageInDays,
        isOlderThan3Months,
        isOlderThan6Months,
        history: {
          chargeDate: c.dateRaised ? new Date(c.dateRaised).toISOString().slice(0, 10) : '',
          manager: {
            name: raisedByName,
            date: c.dateRaised ? new Date(c.dateRaised).toISOString().slice(0, 10) : ''
          },
          managerAction: c.offences?.[0]?.action || '',
          isSerious: Boolean(c.isSerious),
          hrReviewDate: c.noticeDate ? new Date(c.noticeDate).toISOString().slice(0, 10) : '',
          hrNotes: c.statement || '',
          discussionManager: c.investigationDetails?.discussionManager || '',
          discussionEmployee: c.investigationDetails?.discussionEmployee || '',
          witnesses: c.investigationDetails?.witnesses || [],
          evidence: Array.isArray(c.attachedFiles) && c.attachedFiles.length > 0
            ? `${c.attachedFiles.length} file(s) attached`
            : '',
          evidenceFiles: Array.isArray(c.attachedFiles) ? c.attachedFiles : [],
          escalation: hasSmt ? 'HR → SMT → CEO' : 'HR → CEO (direct)',
          employeeResponse: c.employeeResponse || ''
        }
      };
    });

    res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    console.error("Error fetching all cases for ICT Admin:", error);
    res.status(500).json({ success: false, message: 'Server error fetching disciplinary cases.' });
  }
};

// Permanently purge a case older than 3 months (or 6 months) by ICT Admin
exports.deleteCaseByIctAdmin = async (req, res) => {
  try {
    const role = String(req.user?.role || '').toUpperCase();
    const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
      ? req.user.secondaryRoles.map(r => String(r).toUpperCase())
      : [];
    const allowedRoles = ['ICT_ADMIN', 'ADMIN'];
    const hasAccess = allowedRoles.includes(role) || secondaryRoles.some(r => allowedRoles.includes(r));

    if (!hasAccess) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only ICT Admin can perform case purging.' });
    }

    const { id } = req.params;
    const targetCase = await DisciplinaryCase.findById(id)
      .populate('employeeId', 'personalDetails employmentDetails employeeId name');

    if (!targetCase) {
      return res.status(404).json({ success: false, message: 'Disciplinary case not found.' });
    }

    // Check age: must be older than 3 months (90 days)
    const caseDate = new Date(targetCase.createdAt || targetCase.dateRaised || Date.now());
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    const ageInDays = Math.floor((Date.now() - caseDate.getTime()) / (1000 * 60 * 60 * 24));

    if (ageInDays < 90 && caseDate > threeMonthsAgo) {
      return res.status(400).json({
        success: false,
        message: `Retention constraint: Only cases older than 3 months (90 days) can be purged by ICT Admin. This case is ${ageInDays} day(s) old.`
      });
    }

    const caseCode = formatDisciplinaryCaseCode(targetCase);
    const empName = `${targetCase.employeeId?.personalDetails?.firstName || ''} ${targetCase.employeeId?.personalDetails?.lastName || ''}`.trim()
      || targetCase.employeeId?.name || 'Unknown Employee';

    await DisciplinaryCase.findByIdAndDelete(id);
    await deleteEvidenceFromGridFS(targetCase.attachedFiles || []);

    // Audit log entry
    try {
      await AuditLog.create({
        user: req.user.id,
        role: 'ICT_ADMIN',
        action: `Purged disciplinary case ${caseCode} (Age: ${ageInDays} days)`,
        category: 'ADMIN_ACTION',
        severity: 'MEDIUM',
        details: `Disciplinary case ${caseCode} for ${empName} was deleted by ICT Admin (${ageInDays} days old).`,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || ''
      });
    } catch (auditErr) {
      console.warn("Could not write to AuditLog:", auditErr.message);
    }

    res.status(200).json({
      success: true,
      message: `Case ${caseCode} (${ageInDays} days old) has been permanently deleted.`
    });
  } catch (error) {
    console.error("Error purging disciplinary case by ICT Admin:", error);
    res.status(500).json({ success: false, message: 'Server error purging disciplinary case.' });
  }
};

const hasHrEvidenceManageRole = (req) => {
  const role = String(req.user?.role || '').toUpperCase();
  const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
    ? req.user.secondaryRoles.map(r => String(r).toUpperCase())
    : [];
  const allowedRoles = ['HR_ADMIN', 'HR_MANAGER', 'ADMIN'];
  return allowedRoles.includes(role) || secondaryRoles.some(r => allowedRoles.includes(r));
};

const sanitizeZipSegment = (val, fallback = '') => {
  const cleaned = String(val || '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
};

// Download all evidence files on a closed case as a named .zip archive
exports.downloadCaseEvidenceZip = async (req, res) => {
  try {
    if (!hasHrEvidenceManageRole(req)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only HR Admin can download and manage case evidence archives.'
      });
    }

    const { id } = req.params;
    const targetCase = await DisciplinaryCase.findById(id)
      .populate('employeeId', 'employeeId personalDetails name');

    if (!targetCase) {
      return res.status(404).json({ success: false, message: 'Disciplinary case not found.' });
    }

    const isClosed = targetCase.status === 'CLOSED' || targetCase.hrWorkflowStatus === 'CLOSED';
    if (!isClosed) {
      return res.status(400).json({
        success: false,
        message: 'Case evidence can only be archived and deleted once the case is Closed.'
      });
    }

    const ev = enrichCaseEvidence(targetCase);
    if (!Array.isArray(ev.attachedFiles) || ev.attachedFiles.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No evidence files are attached to this case.'
      });
    }

    const zip = new AdmZip();
    const usedEntryNames = new Set();
    let addedFilesCount = 0;

    for (const rawFilename of ev.attachedFiles) {
      const fileData = await readEvidenceBufferFromStorage(rawFilename);
      if (!fileData || !fileData.buffer) continue;

      const detail = (ev.evidenceDetails || []).find(d => d?.filename === rawFilename);
      const rolePrefix = detail?.uploadedByRole === 'HR_ADMIN' ? 'HR_Admin' : 'Line_Manager';
      const cleanOriginal = String(fileData.originalname || rawFilename)
        .replace(/^(?:LM-|HR-)?\d{10,}-\d+-/, '')
        .replace(/[\\/:*?"<>|]/g, '_') || 'evidence_file';

      let entryName = `${rolePrefix}_${cleanOriginal}`;
      if (usedEntryNames.has(entryName.toLowerCase())) {
        const ext = path.extname(entryName);
        const base = ext ? entryName.slice(0, -ext.length) : entryName;
        let counter = 2;
        while (usedEntryNames.has(`${base}_(${counter})${ext}`.toLowerCase())) {
          counter++;
        }
        entryName = `${base}_(${counter})${ext}`;
      }
      usedEntryNames.add(entryName.toLowerCase());
      zip.addFile(entryName, fileData.buffer);
      addedFilesCount++;
    }

    if (addedFilesCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Evidence files could not be retrieved from storage.'
      });
    }

    const empIdSeg = sanitizeZipSegment(targetCase.employeeId?.employeeId, 'EMP');
    const empNameRaw = `${targetCase.employeeId?.personalDetails?.firstName || ''} ${targetCase.employeeId?.personalDetails?.lastName || ''}`.trim()
      || targetCase.employeeId?.name;
    const empNameSeg = sanitizeZipSegment(empNameRaw, 'Employee');
    const caseCodeRaw = targetCase.caseId || `DC-${String(targetCase._id).slice(-4).toUpperCase()}`;
    const caseCodeSeg = sanitizeZipSegment(caseCodeRaw, `DC-${String(targetCase._id).slice(-4).toUpperCase()}`);
    const zipFilename = `${empIdSeg}_${empNameSeg}_${caseCodeSeg}.zip`;

    const downloadTimestamp = new Date();
    await DisciplinaryCase.findByIdAndUpdate(id, {
      evidenceArchiveDownloadedAt: downloadTimestamp,
      evidenceArchiveDownloadedBy: req.user?.id || req.user?._id || null,
      $push: {
        auditTrail: buildAuditEntry(
          req,
          'Downloaded all case evidence (.zip)',
          `${addedFilesCount} file(s) exported as ${zipFilename}`,
          downloadTimestamp,
          'HR Manager'
        )
      }
    });

    const zipBuffer = zip.toBuffer();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
    res.setHeader('X-Evidence-Zip-Filename', zipFilename);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Evidence-Zip-Filename');
    res.setHeader('Content-Length', zipBuffer.length);
    return res.status(200).send(zipBuffer);
  } catch (error) {
    console.error("Error generating case evidence zip:", error);
    res.status(500).json({ success: false, message: 'Server error creating case evidence .zip archive.' });
  }
};

// Permanently delete all case evidence on a closed case after .zip archive has been downloaded
exports.deleteCaseEvidence = async (req, res) => {
  try {
    if (!hasHrEvidenceManageRole(req)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only HR Admin can delete case evidence.'
      });
    }

    const { id } = req.params;
    const targetCase = await DisciplinaryCase.findById(id)
      .populate('employeeId', 'employeeId personalDetails name');

    if (!targetCase) {
      return res.status(404).json({ success: false, message: 'Disciplinary case not found.' });
    }

    const isClosed = targetCase.status === 'CLOSED' || targetCase.hrWorkflowStatus === 'CLOSED';
    if (!isClosed) {
      return res.status(400).json({
        success: false,
        message: 'Case evidence can only be deleted once the case is in Closed status.'
      });
    }

    const ev = enrichCaseEvidence(targetCase);
    const allFilenames = ev.attachedFiles || [];
    if (allFilenames.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No evidence files remain on this case to delete.'
      });
    }

    if (!targetCase.evidenceArchiveDownloadedAt) {
      return res.status(400).json({
        success: false,
        message: 'You must download all case evidence as a .zip archive before deleting evidence.'
      });
    }

    await deleteEvidenceFromGridFS(allFilenames);

    const caseCode = targetCase.caseId || `DC-${String(targetCase._id).slice(-4).toUpperCase()}`;
    const empName = `${targetCase.employeeId?.personalDetails?.firstName || ''} ${targetCase.employeeId?.personalDetails?.lastName || ''}`.trim()
      || targetCase.employeeId?.name || 'Employee';
    const deletedCount = allFilenames.length;
    const deleteAuditEntry = buildAuditEntry(
      req,
      'Deleted all case evidence',
      `${deletedCount} evidence file(s) permanently removed after .zip archive download`,
      new Date(),
      'HR Manager'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        attachedFiles: [],
        lineManagerEvidence: [],
        hrAdminEvidence: [],
        evidenceDetails: [],
        evidenceArchiveDownloadedAt: null,
        evidenceArchiveDownloadedBy: null,
        $push: { auditTrail: deleteAuditEntry }
      },
      { new: true }
    );

    try {
      await AuditLog.create({
        user: req.user?.id || req.user?._id,
        role: 'HR_ADMIN',
        action: `Deleted case evidence for ${caseCode} (${deletedCount} file(s))`,
        category: 'ADMIN_ACTION',
        severity: 'MEDIUM',
        details: `HR Admin permanently deleted ${deletedCount} evidence file(s) from closed case ${caseCode} (${empName}) after downloading the .zip archive.`,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || ''
      });
    } catch (auditErr) {
      console.warn("Could not write evidence deletion to AuditLog:", auditErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `${deletedCount} evidence file(s) deleted from case ${caseCode}.`,
      data: updatedCase
    });
  } catch (error) {
    console.error("Error deleting case evidence:", error);
    res.status(500).json({ success: false, message: 'Server error deleting case evidence.' });
  }
};

// ================= CEO RE-INSTATEMENT CONTROLLERS ================= //

const hasCeoReinstatementRole = (req) => {
  const role = String(req.user?.role || '').toUpperCase();
  const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
    ? req.user.secondaryRoles.map(r => String(r).toUpperCase())
    : [];
  return role === 'CEO' || secondaryRoles.includes('CEO');
};

// Fetch all dismissed disciplinary cases (and previously reinstated cases) for CEO Re-instatement panel
exports.getDismissedCasesForReinstatement = async (req, res) => {
  try {
    if (!hasCeoReinstatementRole(req)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the CEO can access Re-instatement.'
      });
    }

    const cases = await DisciplinaryCase.find({
      $and: [
        { $or: [{ status: 'CLOSED' }, { hrWorkflowStatus: 'CLOSED' }] },
        {
          $or: [
            { finalAction: { $regex: /(^D\b|dismissal)/i } },
            { 'reinstatement.isReinstated': true }
          ]
        }
      ]
    })
      .populate('employeeId', 'employeeId companyCode personalDetails employmentDetails')
      .populate('raisedBy', 'employeeId personalDetails')
      .populate('reinstatement.reinstatedBy', 'personalDetails')
      .sort({ ceoDecisionAt: -1, updatedAt: -1 })
      .lean();

    const formatted = cases.map((c) => {
      const emp = c.employeeId || {};
      const empPersonal = emp.personalDetails || {};
      const empEmployment = emp.employmentDetails || {};
      const empName = `${empPersonal.firstName || ''} ${empPersonal.lastName || ''}`.trim() || emp.name || 'Unknown Employee';
      const primaryOffence = c.offences?.[0] || {};
      const reinstatedByObj = c.reinstatement?.reinstatedBy;
      const reinstatedByName = reinstatedByObj && typeof reinstatedByObj === 'object'
        ? `${reinstatedByObj.personalDetails?.firstName || ''} ${reinstatedByObj.personalDetails?.lastName || ''}`.trim()
        : '';

      return {
        _id: c._id,
        caseCode: c.caseId || `DC-${String(c._id || '').slice(-4).toUpperCase()}`,
        employeeObjectId: emp._id || null,
        employeeId: emp.employeeId || '—',
        employeeName: empName,
        designation: empEmployment.jobTitle || '—',
        department: empEmployment.officeLocation || emp.companyCode || '—',
        isInRecycleBin: Boolean(empEmployment.isDeleted),
        offenceTitle: primaryOffence.offence || primaryOffence.title || 'Disciplinary Offence',
        occurrence: primaryOffence.occurrence || '1st occurrence',
        finalAction: c.finalAction || '',
        ceoNote: c.ceoNote || '',
        ceoDecisionAt: c.ceoDecisionAt || c.updatedAt || c.createdAt,
        reinstatement: {
          isReinstated: Boolean(c.reinstatement?.isReinstated),
          reason: c.reinstatement?.reason || '',
          effectiveDate: c.reinstatement?.effectiveDate || null,
          reinstatedAt: c.reinstatement?.reinstatedAt || null,
          reinstatedByName,
          previousFinalAction: c.reinstatement?.previousFinalAction || ''
        }
      };
    });

    res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    console.error("Error fetching dismissed cases for re-instatement:", error);
    res.status(500).json({ success: false, message: 'Server error fetching dismissed cases.' });
  }
};

// CEO re-instates a dismissed employee back to payroll and notifies HR Admin with full details
exports.reinstateDismissedEmployee = async (req, res) => {
  try {
    if (!hasCeoReinstatementRole(req)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the CEO can re-instate a dismissed employee.'
      });
    }

    const { id } = req.params;
    const { reason = '', effectiveDate } = req.body;
    const trimmedReason = String(reason || '').trim();

    if (!trimmedReason) {
      return res.status(400).json({ success: false, message: 'Reason for re-instatement is required.' });
    }
    if (!effectiveDate) {
      return res.status(400).json({ success: false, message: 'Effective date is required.' });
    }

    const parsedEffectiveDate = new Date(effectiveDate);
    if (Number.isNaN(parsedEffectiveDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid effective date provided.' });
    }

    const existingCase = await DisciplinaryCase.findById(id)
      .populate('employeeId', 'employeeId companyCode personalDetails employmentDetails');

    if (!existingCase) {
      return res.status(404).json({ success: false, message: 'Disciplinary case not found.' });
    }

    const isClosed = existingCase.status === 'CLOSED' || existingCase.hrWorkflowStatus === 'CLOSED';
    const isDismissal = /(^D\b|dismissal)/i.test(existingCase.finalAction || '');
    if (!isClosed || !isDismissal) {
      return res.status(400).json({
        success: false,
        message: 'Only closed cases with a Dismissal decision can be re-instated.'
      });
    }
    if (existingCase.reinstatement?.isReinstated) {
      return res.status(400).json({
        success: false,
        message: 'This case has already been re-instated.'
      });
    }

    const now = new Date();
    const effectiveDateFormatted = parsedEffectiveDate.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const effectiveDateIso = parsedEffectiveDate.toISOString().slice(0, 10);
    const previousAction = existingCase.finalAction || 'Dismissal';
    const caseCode = existingCase.caseId || `DC-${existingCase._id.toString().slice(-4).toUpperCase()}`;

    let ceoName = 'CEO';
    const actorUser = await User.findById(req.user?.id || req.user?._id)
      .select('personalDetails username')
      .lean();
    if (actorUser) {
      ceoName = `${actorUser.personalDetails?.firstName || ''} ${actorUser.personalDetails?.lastName || ''}`.trim()
        || actorUser.username
        || 'CEO';
    }

    const auditEntry = buildAuditEntry(
      req,
      `Re-instated employee to payroll (effective ${effectiveDateIso})`,
      `Reversed ${previousAction} — Reason: ${trimmedReason}`,
      now,
      'CEO'
    );

    const updatedCase = await DisciplinaryCase.findByIdAndUpdate(
      id,
      {
        reinstatement: {
          isReinstated: true,
          reason: trimmedReason,
          effectiveDate: parsedEffectiveDate,
          reinstatedBy: req.user?.id || req.user?._id || null,
          reinstatedAt: now,
          previousFinalAction: previousAction
        },
        finalAction: 'Re-instated (Dismissal Reversed)',
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    const emp = existingCase.employeeId || {};
    const empName = `${emp.personalDetails?.firstName || ''} ${emp.personalDetails?.lastName || ''}`.trim() || 'Employee';
    const empCode = emp.employeeId || 'N/A';
    const empDesignation = emp.employmentDetails?.jobTitle || '—';
    const submittedOnFormatted = now.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    try {
      await AuditLog.create({
        user: req.user?.id || req.user?._id,
        role: 'CEO',
        action: `Re-instated dismissed employee ${empName} (${caseCode})`,
        category: 'ADMIN_ACTION',
        severity: 'HIGH',
        details: `CEO reversed dismissal for ${empName} (ID: ${empCode}, ${caseCode}) effective ${effectiveDateFormatted}. Reason: ${trimmedReason}`,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || ''
      });
    } catch (auditErr) {
      console.warn('Could not write Re-instatement to AuditLog:', auditErr.message);
    }

    emitDisciplinaryNotification({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      recipientRole: 'HR_ADMIN',
      targetRole: 'HR_ADMIN',
      title: 'CEO Re-instatement Issued ({CASE})',
      message: `CEO re-instated dismissed employee {EMP} ({CASE}) to payroll effective ${effectiveDateFormatted}. Reason: ${trimmedReason}`,
      type: 'DISCIPLINARY_REINSTATEMENT',
      actionPath: '/dashboard/hr/staff',
      emailSubject: `CEO Re-instatement Notice — ${empName} (${caseCode})`,
      emailHeading: `Employee Re-instatement Notice (${caseCode})`,
      emailIntro: `The CEO has reversed the dismissal for <strong>${empName}</strong> (${caseCode}) and authorized re-instatement to payroll. Please review the details below and restore HR/Payroll records if the employee was moved to the Recycle Bin.`,
      extraRows: [
        { label: 'Employee ID', value: String(empCode) },
        { label: 'Designation', value: String(empDesignation) },
        { label: 'Previous Decision', value: String(previousAction) },
        { label: 'Updated Case Decision', value: 'Re-instated (Dismissal Reversed)' },
        { label: 'Effective Date', value: `<strong>${effectiveDateFormatted}</strong>` },
        { label: 'Reason Submitted by CEO', value: trimmedReason },
        { label: 'Submitted By', value: `${ceoName} (CEO)` },
        { label: 'Submitted On', value: submittedOnFormatted },
        { label: 'HR Action Required', value: 'Restore employee record from Staff Management Recycle Bin (if moved) and restore payroll status.' }
      ]
    });

    notifyPortfolioExecutiveForCase({
      caseDoc: updatedCase,
      senderId: req.user?.id || req.user?._id,
      title: 'Portfolio Employee Re-instated ({CASE})',
      message: `CEO re-instated dismissed employee {EMP} ({CASE}, under your portfolio) to payroll effective ${effectiveDateFormatted}. Reason: ${trimmedReason}`,
      type: 'DISCIPLINARY_REINSTATEMENT',
      extraRows: [
        { label: 'Previous Decision', value: String(previousAction) },
        { label: 'Updated Case Decision', value: 'Re-instated (Dismissal Reversed)' },
        { label: 'Effective Date', value: effectiveDateFormatted },
        { label: 'Reason Submitted by CEO', value: trimmedReason }
      ]
    });

    return res.status(200).json({
      success: true,
      message: `${empName} has been re-instated to payroll effective ${effectiveDateFormatted}.`,
      data: updatedCase
    });
  } catch (error) {
    console.error("Error re-instating dismissed employee:", error);
    res.status(500).json({ success: false, message: 'Server error processing re-instatement.' });
  }
};