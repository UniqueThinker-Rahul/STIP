const DisciplinaryCase = require('../models/DisciplinaryCase');
const Notification = require('../models/Notification'); // Optional, keeps your existing setup
const User = require('../models/User');
const Counselling = require('../models/Counselling'); // Moved cleanly to the top

const ACTION_CODE_MAP = {
  'Admonishment (verbal warning)': 'A',
  'Written warning': 'R',
  '3-day suspension (unpaid)': 'S3',
  '10-day suspension (unpaid)': 'S10',
  '20-day suspension (unpaid)': 'S20',
  'Dismissal': 'D'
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

const resolveActorRoleLabel = (req) => {
  const rawRole = String(req?.user?.role || '').toUpperCase();
  if (rawRole.includes('HR')) return 'HR Manager';
  if (rawRole.includes('MANAGER') || rawRole === 'LM' || rawRole === 'LINE_MANAGER') return 'Line Manager';
  if (rawRole === 'CEO') return 'CEO';
  if (rawRole === 'SMT') return 'SMT';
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

    // Extract saved filenames from Multer's req.files array
    const attachedFiles = req.files ? req.files.map(file => file.filename) : [];

    const offenceCount = Array.isArray(offences) ? offences.length : 0;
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

    const newCase = new DisciplinaryCase({
      employeeId,
      raisedBy: req.user.id,
      offences,
      dateRaised,
      statement,
      isSerious,
      status,
      hrWorkflowStatus: 'WITH_HR',
      auditTrail: initialAuditTrail,
      attachedFiles
    });

    await newCase.save();

    if (isSerious && status === 'SUBMITTED_TO_HR') {
      try {
        const hrAlert = new Notification({
          recipientRole: 'HR_MANAGER',
          title: '🚨 Urgent: Serious Disciplinary Offence Raised',
          message: `A serious offence has been reported. Immediate review required.`,
          type: 'DISCIPLINARY_ALERT',
          relatedId: newCase._id
        });
        await hrAlert.save();
      } catch (notifErr) {
        console.log("Notification logic skipped or schema not found.");
      }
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
    }).sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: pastCases });
  } catch (error) {
    console.error("Error fetching employee cases:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching case history.' });
  }
};

// 3. Fetch cases raised by the logged-in Line Manager
exports.getMyCases = async (req, res) => {
  try {
    const cases = await DisciplinaryCase.find({ raisedBy: req.user.id })
      .populate('employeeId', 'personalDetails employmentDetails')
      .sort({ createdAt: -1 });

    const formattedCases = cases.map(c => ({
      _id: c._id,
      caseId: `DC-${c._id.toString().slice(-4).toUpperCase()}`,
      employeeName: `${c.employeeId?.personalDetails?.firstName || ''} ${c.employeeId?.personalDetails?.lastName || ''}`.trim(),
      jobTitle: c.employeeId?.employmentDetails?.jobTitle || '',
      offences: c.offences,
      isSerious: c.isSerious,
      status: c.status,
      dateRaised: c.dateRaised,
      auditTrail: c.auditTrail || []
    }));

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

    res.status(200).json({ success: true, message: 'Draft successfully deleted.' });
  } catch (error) {
    console.error("Error deleting case:", error);
    res.status(500).json({ success: false, message: 'Server Error deleting case.' });
  }
};

// 7. Fetch properties pending retrieval (Mocked based on Dismissal cases)
exports.getPropertiesToRetrieve = async (req, res) => {
  try {
    const dismissalCases = await DisciplinaryCase.find({
      raisedBy: req.user.id,
      'offences.action': { $regex: /^D/ }
    }).populate('employeeId', 'personalDetails employmentDetails');

    const pendingProperties = dismissalCases.map(c => ({
      _id: c._id,
      caseId: `DC-${c._id.toString().slice(-4).toUpperCase()}`,
      employeeName: `${c.employeeId?.personalDetails?.firstName || ''} ${c.employeeId?.personalDetails?.lastName || ''}`.trim(),
      jobTitle: c.employeeId?.employmentDetails?.jobTitle || '',
      department: c.employeeId?.employmentDetails?.department || '',
      returnedCount: 0,
      totalCount: 3
    }));

    res.status(200).json({ success: true, data: pendingProperties });
  } catch (error) {
    console.error("Error fetching properties:", error);
    res.status(500).json({ success: false, message: 'Server Error fetching properties.' });
  }
};

// Fetch a single case by ID for editing
exports.getCaseById = async (req, res) => {
  try {
    const caseData = await DisciplinaryCase.findOne({ _id: req.params.id, raisedBy: req.user.id })
      .populate('employeeId', 'personalDetails employmentDetails');
    if (!caseData) return res.status(404).json({ success: false, message: 'Case not found' });
    res.status(200).json({ success: true, data: caseData });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// Update an existing draft case
exports.updateCase = async (req, res) => {
  try {
    const { id } = req.params;
    const offences = JSON.parse(req.body.offences);
    const dateRaised = req.body.dateRaised;
    const statement = req.body.statement;
    const isSerious = req.body.isSerious === 'true';
    const status = req.body.status;

    // Handle files: Keep old ones not deleted, and add new ones uploaded
    const retainedFiles = req.body.retainedFiles ? JSON.parse(req.body.retainedFiles) : [];
    const newAttachedFiles = req.files ? req.files.map(file => file.filename) : [];
    const attachedFiles = [...retainedFiles, ...newAttachedFiles];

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
        $push: { auditTrail: auditEntry }
      },
      { new: true }
    );

    if (!updatedCase) return res.status(404).json({ success: false, message: 'Draft not found or cannot be edited' });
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
      .populate('employeeId', 'personalDetails employmentDetails')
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

      return {
        ...c,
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
          evidence: Array.isArray(c.attachedFiles) && c.attachedFiles.length > 0
            ? `${c.attachedFiles.length} file(s) attached`
            : '',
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

// Save HR investigation notes and witnesses
exports.recordInvestigation = async (req, res) => {
  try {
    const { id } = req.params;
    const { findings = '', discussionManager = '', discussionEmployee = '', witnesses = [] } = req.body;

    const cleanWitnesses = Array.isArray(witnesses)
      ? witnesses.filter(w => String(w?.name || '').trim() !== '')
      : [];

    const auditEntry = buildAuditEntry(req, 'Recorded investigation notes', '', new Date(), 'HR Manager');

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
        $push: { auditTrail: auditEntry }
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
      .sort({ date: -1 });

    res.status(200).json({ success: true, data: records });
  } catch (error) {
    console.error("Error fetching counselling records:", error);
    res.status(500).json({ success: false, message: 'Server error fetching counselling.' });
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