const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Consolidated all controller imports into one clean object
const {
  createCase,
  getCaseEligibilityPreview,
  getEmployeeCases,
  getMyCases,
  getPropertiesToRetrieve,
  savePropertyRetrieval,
  submitToHR,
  deleteDraft,
  toggleSeriousFlag,
  getCaseById,
  updateCase,
  getHrQueue,
  acknowledgeSeriousAlert,
  recordInvestigation,
  issueOfficialNotice,
  recordEmployeeResponse,
  proceedWithoutResponse,
  saveJuryDetails,
  forwardCaseToSmt,
  forwardCaseToCeo,
  submitSmtRecommendation,
  recordCeoDecision,
  createCounselling,
  getMyCounsellings,
  updateCounselling,
  deleteCounselling,
  escalateCounsellingToCase,
  getAllCounsellings,
  getAllCasesForIctAdmin,
  deleteCaseByIctAdmin,
  downloadCaseEvidenceZip,
  deleteCaseEvidence,
  getDismissedCasesForReinstatement,
  reinstateDismissedEmployee
} = require('../controllers/disciplinaryController');

const { authGuard } = require('../middleware/auth');

// Store uploaded files strictly in memory so nothing is written to local disk/folders;
// controllers stream buffers directly into MongoDB GridFS.
const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dll', '.vbs',
  '.js', '.mjs', '.cjs', '.html', '.htm', '.svg', '.php', '.asp', '.aspx'
]);

const disciplinaryFileFilter = function (req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (BLOCKED_UPLOAD_EXTENSIONS.has(ext)) {
    return cb(new Error('File type not permitted for security reasons.'));
  }
  cb(null, true);
};

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB per file
    files: 10
  },
  fileFilter: disciplinaryFileFilter
});

const uploadLineManager = uploadMemory;
const uploadHrAdmin = uploadMemory;


// ================= COUNSELLING ROUTES ================= //
// MOVED TO TOP: Prevent collision with the /:id dynamic routes below
router.post('/counselling', authGuard, createCounselling);
router.get('/counselling', authGuard, getMyCounsellings);
router.put('/counselling/:id', authGuard, updateCounselling);
router.delete('/counselling/:id', authGuard, deleteCounselling);
router.post('/counselling/:id/escalate', authGuard, escalateCounsellingToCase);
// Add this HR endpoint
router.get('/hr/counselling', authGuard, getAllCounsellings);

// ================= STATIC ROUTES ================= //
router.get('/my-cases', authGuard, getMyCases);
router.get('/properties', authGuard, getPropertiesToRetrieve);
router.put('/properties/:id', authGuard, savePropertyRetrieval);
router.get('/hr-queue', authGuard, getHrQueue);
router.get('/all-cases', authGuard, getAllCasesForIctAdmin);
router.get('/ceo-reinstatement', authGuard, getDismissedCasesForReinstatement);
router.post('/', authGuard, uploadLineManager.array('files', 10), createCase);

// ================= HR QUEUE WORKFLOW ROUTES ================= //
router.post('/hr-queue/:id/acknowledge', authGuard, acknowledgeSeriousAlert);
router.post('/hr-queue/:id/investigate', authGuard, uploadHrAdmin.array('files', 10), recordInvestigation);
router.post('/hr-queue/:id/issue-notice', authGuard, issueOfficialNotice);
router.post('/hr-queue/:id/record-response', authGuard, recordEmployeeResponse);
router.post('/hr-queue/:id/proceed-no-response', authGuard, proceedWithoutResponse);
router.post('/hr-queue/:id/jury', authGuard, saveJuryDetails);
router.post('/hr-queue/:id/forward-smt', authGuard, forwardCaseToSmt);
router.post('/hr-queue/:id/forward-ceo', authGuard, forwardCaseToCeo);
router.get('/hr-queue/:id/evidence-zip', authGuard, downloadCaseEvidenceZip);
router.delete('/hr-queue/:id/evidence', authGuard, deleteCaseEvidence);

// ================= ICT ADMIN RETENTION / PURGE ROUTES ================= //
router.delete('/purge/:id', authGuard, deleteCaseByIctAdmin);

// ================= PARAMETERIZED ROUTES ================= //
router.get('/employee/:employeeId/eligibility', authGuard, getCaseEligibilityPreview);
router.get('/employee/:employeeId', authGuard, getEmployeeCases);
router.patch('/:id/submit', authGuard, submitToHR);
router.patch('/:id/toggle-serious', authGuard, toggleSeriousFlag);
router.post('/:id/smt-recommend', authGuard, submitSmtRecommendation);
router.post('/:id/record-decision', authGuard, recordCeoDecision);
router.post('/:id/reinstate', authGuard, reinstateDismissedEmployee);
router.delete('/:id', authGuard, deleteDraft);
router.get('/:id', authGuard, getCaseById);
router.put('/:id', authGuard, uploadLineManager.array('files', 10), updateCase);


module.exports = router;