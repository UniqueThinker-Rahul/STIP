const User = require('../models/User');
const Appraisal = require('../models/Appraisal');
const DisciplinaryCase = require('../models/DisciplinaryCase');
const Counselling = require('../models/Counselling');
const { Offence } = require('../models/Offence');
const bcrypt = require('bcryptjs');

// 1. REGISTRATION: Allows HR Admin to create an Executive Member
exports.createExecutive = async (req, res) => {
  try {
    const { employeeId, firstName, lastName, email, password, companyCode } = req.body;

    // Check if user already exists
    let user = await User.findOne({ employeeId });
    if (user) {
      return res.status(400).json({ success: false, message: 'User already exists in the system.' });
    }

    // Hash Password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create new Executive User
    // 🚨 FIX: Moved the role into the 'security' object to strictly match User schema
    user = new User({
      employeeId,
      companyCode: companyCode || 'FSM',
      personalDetails: { firstName, lastName, email },
      employmentDetails: { jobTitle: 'Executive Member' },
      security: { role: 'EXECUTIVE' }, 
      password: hashedPassword,
      isFirstLogin: true
    });

    await user.save();

    res.status(201).json({ success: true, data: user, message: 'Executive Member created successfully.' });
  } catch (error) {
    console.error("Error creating executive:", error);
    res.status(500).json({ success: false, message: 'Server error during creation.' });
  }
};

// 2. PRIVILEGES: Fetches the read-only oversight data for the Executive Dashboard
exports.getExecutiveDashboardData = async (req, res) => {
  try {
    const executiveId = req.user.id || req.user._id;

    // Fetch ONLY employees explicitly assigned to this Executive
    const portfolioStaff = await User.find({ 
        'employmentDetails.executiveTo': executiveId 
    })
    .select('-password')
    .populate('employmentDetails.reportingTo', 'personalDetails employmentDetails _id');
    
    // Extract staff IDs to filter appraisals
    const staffIds = portfolioStaff.map(emp => String(emp._id));

    // Fetch ONLY appraisals belonging to this Executive's staff
    const appraisals = await Appraisal.find({
        employeeId: { $in: staffIds }
    }).populate('employeeId', 'personalDetails employmentDetails companyCode employeeId');

    // Extract unique managers from the assigned staff to build portfolio metrics
    const managerMap = new Map();
    portfolioStaff.forEach(emp => {
        if (emp.employmentDetails?.reportingTo) {
            const mgr = emp.employmentDetails.reportingTo;
            managerMap.set(String(mgr._id), mgr);
        }
    });
    const managers = Array.from(managerMap.values());

    // Aggregate Manager Portfolios (Total Staff, Submitted, Remaining, Avg IPRF)
    const managerPortfolios = managers.map(mgr => {
      // Find all staff reporting to this specific manager within this portfolio
      const staff = portfolioStaff.filter(emp => 
        String(emp.employmentDetails?.reportingTo?._id || emp.employmentDetails?.reportingTo) === String(mgr._id)
      );
      const mgrStaffIds = staff.map(s => String(s._id));

      // Find appraisals belonging to this manager's staff
      const staffAppraisals = appraisals.filter(app => mgrStaffIds.includes(String(app.employeeId?._id || app.employeeId)));

      const submittedCount = staffAppraisals.filter(app => app.workflow?.status && app.workflow.status !== 'DRAFT').length;
      const remainingCount = staff.length - submittedCount;

      // Calculate Average IPRF for the manager's team
      const validIprfAppraisals = staffAppraisals.filter(app => app.calculatedResults?.finalIprfScore);
      const totalIprf = validIprfAppraisals.reduce((sum, app) => sum + app.calculatedResults.finalIprfScore, 0);
      const avgIprf = validIprfAppraisals.length > 0 ? (totalIprf / validIprfAppraisals.length) : 0;

      return {
        managerId: mgr._id,
        managerName: `${mgr.personalDetails?.firstName || ''} ${mgr.personalDetails?.lastName || ''}`.trim(),
        jobTitle: mgr.employmentDetails?.jobTitle,
        totalStaff: staff.length,
        submittedAppraisals: submittedCount,
        remainingAppraisals: remainingCount,
        averageTeamIprf: avgIprf.toFixed(2)
      };
    });

    res.status(200).json({
      success: true,
      data: {
        totalEmployees: portfolioStaff.length,
        portfolioStaff, 
        managerPortfolios,
        allAppraisals: appraisals 
      }
    });
  } catch (error) {
    console.error("Executive Dashboard Error:", error);
    res.status(500).json({ success: false, message: 'Server error fetching executive data.' });
  }
};

// 3. OVERSIGHT: Real-time Portfolio, Disciplinary Cases & Counselling records for Executive Member
exports.getExecutivePortfolioOversight = async (req, res) => {
  try {
    const executiveId = req.user.id || req.user._id;

    const [execUser, allPortfolioUsers, offencesCatalog] = await Promise.all([
      User.findById(executiveId).select('personalDetails employmentDetails companyCode').lean(),
      User.find({ 'employmentDetails.executiveTo': executiveId })
        .select('employeeId companyCode personalDetails employmentDetails')
        .populate('employmentDetails.reportingTo', 'personalDetails employmentDetails employeeId _id')
        .lean(),
      Offence.find({}).lean()
    ]);

    const execFirst = execUser?.personalDetails?.firstName?.trim() || '';
    const execLast = execUser?.personalDetails?.lastName?.trim() || '';
    const execName = `${execFirst} ${execLast}`.trim() || 'Executive Member';
    const execTitle = execUser?.employmentDetails?.jobTitle || 'Executive Member';
    const execArea = execUser?.employmentDetails?.officeLocation && execUser.employmentDetails.officeLocation !== 'Unassigned'
      ? execUser.employmentDetails.officeLocation
      : (execUser?.companyCode || '');

    const allPortfolioIds = allPortfolioUsers.map((u) => u._id);
    const activePortfolioUsers = allPortfolioUsers.filter((u) => !u.employmentDetails?.isDeleted);

    const [rawCases, rawCounsellings] = allPortfolioIds.length > 0
      ? await Promise.all([
          DisciplinaryCase.find({
            employeeId: { $in: allPortfolioIds },
            status: { $ne: 'DRAFT' }
          })
            .populate('employeeId', 'employeeId companyCode personalDetails employmentDetails')
            .populate('raisedBy', 'employeeId personalDetails')
            .sort({ dateRaised: -1, createdAt: -1 })
            .lean(),
          Counselling.find({ employeeId: { $in: allPortfolioIds } })
            .populate('employeeId', 'employeeId companyCode personalDetails employmentDetails')
            .populate('raisedBy', 'employeeId personalDetails employmentDetails')
            .sort({ date: -1, createdAt: -1 })
            .lean()
        ])
      : [[], []];

    const normalizeOffence = (str = '') => String(str || '').replace(/^\d+\.\s*/, '').trim().toLowerCase();
    const resolveOffenceCategory = (title = '') => {
      const target = normalizeOffence(title);
      if (!target) return '';
      const matched = offencesCatalog.find((o) => {
        const norm = normalizeOffence(o?.offence || '');
        return norm && (norm === target || target.includes(norm) || norm.includes(target));
      });
      return matched?.category || '';
    };

    const extractCode = (rawAction = '') => {
      const trimmed = String(rawAction || '').trim();
      if (!trimmed) return '';
      const match = trimmed.match(/^(S20|S10|S3|A|R|D)\b/i);
      if (match) return match[1].toUpperCase();
      const lower = trimmed.toLowerCase();
      if (lower.includes('admonishment') || lower.includes('verbal')) return 'A';
      if (lower.includes('written')) return 'R';
      if (lower.includes('3-day')) return 'S3';
      if (lower.includes('10-day')) return 'S10';
      if (lower.includes('20-day')) return 'S20';
      if (lower.includes('dismissal')) return 'D';
      return '';
    };

    const ACTION_LABELS = {
      A: 'Admonishment (verbal warning)',
      R: 'Written warning',
      S3: '3-day suspension (unpaid)',
      S10: '10-day suspension (unpaid)',
      S20: '20-day suspension (unpaid)',
      D: 'Dismissal'
    };

    const openCaseCountByEmp = new Map();
    const formattedCases = rawCases.map((c) => {
      const emp = c.employeeId || {};
      const empIdStr = String(emp._id || '');
      const empFirst = emp.personalDetails?.firstName?.trim() || '';
      const empLast = emp.personalDetails?.lastName?.trim() || '';
      const empName = `${empFirst} ${empLast}`.trim() || 'Unknown Employee';
      const empDept = (emp.employmentDetails?.officeLocation && emp.employmentDetails.officeLocation !== 'Unassigned'
        ? emp.employmentDetails.officeLocation
        : emp.companyCode) || 'General';

      const primaryOff = c.offences?.[0] || {};
      const offenceTitle = primaryOff.offence || primaryOff.title || 'Disciplinary Offence';
      const offenceCategory = primaryOff.category || resolveOffenceCategory(offenceTitle);
      const occRaw = String(primaryOff.occurrence || '1st').trim();
      const shortOcc = occRaw.replace(/\s*occurrence/i, '').trim() || '1st';

      const isClosed = c.status === 'CLOSED' || c.hrWorkflowStatus === 'CLOSED';
      const wfStatus = isClosed ? 'CLOSED' : (c.hrWorkflowStatus || 'WITH_HR');
      const isReinstated = Boolean(c.reinstatement?.isReinstated);

      const rawAction = c.finalAction || c.smtRecommendation?.action || c.hrRecommendedAction || primaryOff.action || '';
      const actionCode = extractCode(rawAction);
      const isDismissal = isClosed && !isReinstated && (actionCode === 'D' || /dismissal/i.test(rawAction));

      if (!isClosed && empIdStr) {
        openCaseCountByEmp.set(empIdStr, (openCaseCountByEmp.get(empIdStr) || 0) + 1);
      }

      const statusLabelMap = {
        CLOSED: 'Closed',
        WITH_CEO: 'With CEO',
        WITH_SMT: 'With SMT',
        AWAITING_RESPONSE: 'Awaiting Response',
        DECISION_READY: 'With HR',
        INVESTIGATION_COMPLETE: 'With HR',
        WITH_HR: 'With HR'
      };

      const actionLabel = ACTION_LABELS[actionCode] || rawAction;
      let statusNote = '';
      if (isClosed) {
        if (isReinstated) statusNote = 'Re-instated by CEO';
        else if (isDismissal) statusNote = c.ceoNote || 'Dismissal upheld by CEO';
        else if (c.ceoNote) statusNote = c.ceoNote;
        else if (actionLabel) statusNote = `${actionLabel} issued`;
      }

      return {
        _id: c._id,
        caseCode: c.caseId || `DC-${String(c._id || '').slice(-4).toUpperCase()}`,
        employeeObjectId: emp._id || null,
        employeeId: emp.employeeId || '—',
        employeeName: empName,
        designation: emp.employmentDetails?.jobTitle || 'Staff',
        department: empDept,
        offenceTitle,
        offenceCategory,
        occurrence: shortOcc,
        actionCode: actionCode || (isReinstated ? 'REIN' : ''),
        actionLabel,
        effectiveStatus: wfStatus,
        statusLabel: statusLabelMap[wfStatus] || 'With HR',
        statusNote,
        dateRaised: c.dateRaised || c.createdAt,
        ceoDecisionAt: c.ceoDecisionAt || null,
        isClosed,
        isDismissal,
        isReinstated,
        reinstatement: c.reinstatement || null
      };
    });

    const formattedStaff = activePortfolioUsers.map((emp) => {
      const idStr = String(emp._id);
      const first = emp.personalDetails?.firstName?.trim() || '';
      const middle = emp.personalDetails?.middleName?.trim() || '';
      const last = emp.personalDetails?.lastName?.trim() || '';
      const fullFirst = middle ? `${first} ${middle}` : first;
      const fullName = `${fullFirst} ${last}`.trim() || emp.employeeId || 'Unknown';

      const dept = (emp.employmentDetails?.officeLocation && emp.employmentDetails.officeLocation !== 'Unassigned'
        ? emp.employmentDetails.officeLocation
        : emp.companyCode) || 'General';

      const rt = emp.employmentDetails?.reportingTo;
      const supervisorName = rt && typeof rt === 'object' && rt.personalDetails
        ? `${rt.personalDetails.firstName || ''} ${rt.personalDetails.lastName || ''}`.trim()
        : `${execName} (direct)`;

      return {
        id: idStr,
        employeeId: emp.employeeId || '—',
        firstName: fullFirst,
        lastName: last,
        fullName,
        title: emp.employmentDetails?.jobTitle || 'Staff',
        department: dept,
        supervisorId: rt?._id ? String(rt._id) : null,
        supervisorName: supervisorName || `${execName} (direct)`,
        openCasesCount: openCaseCountByEmp.get(idStr) || 0
      };
    });

    const escalatedCases = await DisciplinaryCase.find({
      escalatedFromCounsellingId: { $in: rawCounsellings.map((r) => r._id) }
    }).select('_id caseId escalatedFromCounsellingId').lean();

    const caseByCounsellingId = new Map(
      escalatedCases.map((ec) => [String(ec.escalatedFromCounsellingId), ec.caseId || `DC-${String(ec._id).slice(-4).toUpperCase()}`])
    );

    const formattedCounsellings = rawCounsellings.map((rec, idx) => {
      const emp = rec.employeeId || {};
      const mgr = rec.raisedBy || {};
      const empName = `${emp.personalDetails?.firstName || ''} ${emp.personalDetails?.lastName || ''}`.trim() || 'Unknown Employee';
      const mgrName = `${mgr.personalDetails?.firstName || ''} ${mgr.personalDetails?.lastName || ''}`.trim() || 'Line Manager';
      const dept = (emp.employmentDetails?.officeLocation && emp.employmentDetails.officeLocation !== 'Unassigned'
        ? emp.employmentDetails.officeLocation
        : emp.companyCode) || 'General';
      const linkedCode = rec.escalatedCaseId || caseByCounsellingId.get(String(rec._id)) || '';

      return {
        _id: rec._id,
        refCode: rec.refCode || `CN-${2001 + idx}`,
        employeeName: empName,
        employeeId: emp.employeeId || '—',
        designation: emp.employmentDetails?.jobTitle || 'Staff',
        department: dept,
        issue: rec.issue || '',
        discussed: rec.discussed || '',
        outcome: rec.outcome || '',
        date: rec.date || rec.createdAt,
        raisedByName: mgrName,
        isEscalated: Boolean(rec.isEscalated || linkedCode),
        escalatedCaseId: linkedCode
      };
    });

    res.status(200).json({
      success: true,
      data: {
        executive: {
          name: execName,
          title: execTitle,
          area: execArea
        },
        staff: formattedStaff,
        cases: formattedCases,
        counsellings: formattedCounsellings
      }
    });
  } catch (error) {
    console.error("Executive Portfolio Oversight Error:", error);
    res.status(500).json({ success: false, message: 'Server error fetching executive oversight data.' });
  }
};