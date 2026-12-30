const mongoose = require('mongoose');

const offenceSchema = new mongoose.Schema({
  offence: { type: String, required: true },
  action: { type: String, required: true },
  occurrence: { type: String, required: true }
});

const witnessSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  statement: { type: String, default: '' }
}, { _id: false });

const juryMemberSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  role: { type: String, default: '' }
}, { _id: false });

const auditTrailSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },
  actorRole: { type: String, required: true },
  actorName: { type: String, default: '' },
  action: { type: String, required: true },
  details: { type: String, default: '' }
}, { _id: false });

const disciplinaryCaseSchema = new mongoose.Schema({
  caseId: {
    type: String,
    trim: true,
    unique: true,
    sparse: true
  },
  employeeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  raisedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true // The manager who raised it
  },
  escalatedFromCounsellingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Counselling',
    default: null
  },
  escalatedFromCounsellingRef: {
    type: String,
    default: ''
  },
  offences: [offenceSchema],
  dateRaised: {
    type: Date,
    required: true
  },
  statement: {
    type: String,
    required: true
  },
  isSerious: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['DRAFT', 'SUBMITTED_TO_HR', 'UNDER_INVESTIGATION', 'CLOSED'],
    default: 'DRAFT'
  },
  hrWorkflowStatus: {
    type: String,
    enum: ['WITH_HR', 'INVESTIGATION_COMPLETE', 'AWAITING_RESPONSE', 'DECISION_READY', 'WITH_SMT', 'WITH_CEO', 'CLOSED'],
    default: 'WITH_HR'
  },
  hrAcknowledged: {
    type: Boolean,
    default: false
  },
  noticeDate: {
    type: Date,
    default: null
  },
  employeeResponse: {
    type: String,
    default: ''
  },
  investigationDetails: {
    findings: { type: String, default: '' },
    discussionManager: { type: String, default: '' },
    discussionEmployee: { type: String, default: '' },
    witnesses: [witnessSchema]
  },
  juryDetails: {
    isActive: { type: Boolean, default: false },
    finding: { type: String, default: '' },
    recommendedAction: { type: String, default: '' },
    panelNotes: { type: String, default: '' },
    juryMembers: [juryMemberSchema]
  },
  smtMember: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  smtMemberName: {
    type: String,
    default: ''
  },
  hrRecommendedAction: {
    type: String,
    default: ''
  },
  hrRationale: {
    type: String,
    default: ''
  },
  smtRecommendation: {
    action: { type: String, default: '' },
    rationale: { type: String, default: '' },
    recommendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    recommendedAt: { type: Date, default: null }
  },
  finalAction: {
    type: String,
    default: ''
  },
  ceoNote: {
    type: String,
    default: ''
  },
  ceoDecisionBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  ceoDecisionAt: {
    type: Date,
    default: null
  },
  forwardedToSmtAt: {
    type: Date,
    default: null
  },
  forwardedToCeoAt: {
    type: Date,
    default: null
  },
  propertyRetrieval: {
    status: {
      type: String,
      enum: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'NOT_STARTED'
    },
    items: [{
      itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'PropertyItem', default: null },
      name: { type: String, required: true },
      returned: { type: Boolean, default: false },
      returnedAt: { type: Date, default: null },
      notes: { type: String, default: '' }
    }],
    updatedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  auditTrail: [auditTrailSchema],
  attachedFiles: [{ type: String }], // Array of file names (can be upgraded to S3 URLs later)
  lineManagerEvidence: [{ type: String }],
  hrAdminEvidence: [{ type: String }],
  evidenceDetails: [{
    filename: { type: String, required: true },
    uploadedByRole: {
      type: String,
      enum: ['LINE_MANAGER', 'HR_ADMIN'],
      default: 'LINE_MANAGER'
    },
    uploadedAt: { type: Date, default: Date.now }
  }],
  evidenceArchiveDownloadedAt: { type: Date, default: null },
  evidenceArchiveDownloadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reinstatement: {
    isReinstated: { type: Boolean, default: false },
    reason: { type: String, default: '' },
    effectiveDate: { type: Date, default: null },
    reinstatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reinstatedAt: { type: Date, default: null },
    previousFinalAction: { type: String, default: '' }
  },
}, { timestamps: true });

module.exports = mongoose.model('DisciplinaryCase', disciplinaryCaseSchema);