// backend/src/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const Notification = require('../models/Notification'); 

const eventBus = require('../events/eventBus');

// Import BOTH email senders directly
const { sendPasswordResetEmail, sendAdminPasswordAlertEmail } = require('../utils/emailService');

const { authGuard, roleGuard } = require('../middleware/auth');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { updatePassword } = require('../controllers/authController');
const { logAudit } = require('../utils/logger');


// 1. PUBLIC ROUTE: Handle incoming forgot password requests
router.post('/forgot-password', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), async (req, res) => {
  try {
    const { employeeId, contactData } = req.body;

    if (!employeeId || !contactData) {
      return res.status(400).json({ message: 'Employee ID and Username/Email are required.' });
    }

    const user = await User.findOne({
      employeeId: employeeId,
      $or: [ { username: contactData }, { email: contactData } ]
    });

    if (user) {
      if (!user.security) user.security = {};
      
      const rawRoles = [user.security?.role, ...(user.security?.secondaryRoles || [])].filter(Boolean);
      const normalizedRoles = rawRoles.map(r => r.toUpperCase().replace(' ', '_'));
      
      // Check if the user requesting the reset is an ICT Admin
      const isIctAdmin = normalizedRoles.includes('ICT_ADMIN') || normalizedRoles.includes('ADMIN');

      // ============================================================================
      // PATH A: AUTOMATED SECURE RECOVERY FOR ICT_ADMIN ONLY
      // ============================================================================
      if (isIctAdmin) {
        let adminEmail = null;
        
        // Extract the best email to send the automated link to
        if (user.personalDetails?.notificationEmails) {
          const emails = user.personalDetails.notificationEmails;
          adminEmail = typeof emails.get === 'function' ? emails.get('ICT_ADMIN') : emails['ICT_ADMIN'];
          
          if (!adminEmail) {
            const allEmails = typeof emails.values === 'function' ? Array.from(emails.values()) : Object.values(emails);
            adminEmail = allEmails.find(e => e && typeof e === 'string' && e.includes('@'));
          }
        }
        
        if (!adminEmail && contactData.includes('@')) adminEmail = contactData;
        if (!adminEmail && user.email) adminEmail = user.email;
        if (!adminEmail && user.username && user.username.includes('@')) adminEmail = user.username;

        if (!adminEmail || !adminEmail.includes('@')) {
           return res.status(400).json({ success: false, message: 'No valid email address is associated with this ICT Admin account to receive the secure link.' });
        }

        // Generate Secure Token
        const rawResetToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = crypto.createHash('sha256').update(rawResetToken).digest('hex');

        user.security.resetPasswordToken = hashedToken;
        user.security.resetPasswordExpire = Date.now() + 15 * 60 * 1000;
        
        // Ensure they are NOT placed in the manual queue
        user.security.resetRequested = false; 
        
        await user.save({ validateBeforeSave: false });

        // 🚨 FIX: Extract canonical base URL to handle comma-separated environment variables safely
        let rawFrontend = process.env.FRONTEND_URL || 'https://hrportal.fsmpc.com';
        let frontendUrl = rawFrontend.split(',')[0].trim();

        if (!frontendUrl || frontendUrl === 'undefined' || frontendUrl === 'null' || frontendUrl.includes('undefined')) {
            frontendUrl = 'http://localhost:3000';
        }

        // 🚨 FIX: Add the secure token to the correct unified frontend URL
        const resetUrl = `${frontendUrl}/ict-forgot-password?token=${rawResetToken}`;

        console.log(`[AUTH] Dispatching automated ICT reset to: ${adminEmail}`);

        try {
          // 1. Send the email to the ICT Admin's inbox
          await sendPasswordResetEmail({
            toEmail: adminEmail,
            adminName: user.personalDetails?.firstName || 'Admin',
            resetUrl
          });
          
          // 2. Send a Bell Notification to the ICT Admin's portal (Audit trail)
          await Notification.create({
            recipient: user._id,
            sender: user._id, 
            title: 'Automated Reset Dispatched',
            message: `A secure password recovery link was dispatched to ${adminEmail} to restore access to this portal.`,
            type: 'SECURITY_ALERT',
            targetRole: 'ICT_ADMIN'
          }).catch(err => console.error("[AUTH] Failed to create bell notification:", err));

          logAudit({
            user: user, role: 'ICT_ADMIN', action: 'PASSWORD_RESET_REQUESTED', category: 'AUTH', severity: 'MEDIUM',
            details: `ICT Admin requested an automated password reset. Email dispatched to ${adminEmail}.`, req
          }).catch(e => console.error(e));

          return res.status(200).json({ 
            success: true, 
            isAdminReset: true, 
            message: 'Administrator clearance verified. An automated recovery link has been dispatched to your registered secure email. The link will expire in 15 minutes.' 
          });

        } catch (emailErr) {
          console.error("[AUTH] Automated Email dispatch failed:", emailErr);
          return res.status(500).json({ success: false, message: 'Failed to dispatch the secure recovery email. Please check the server SMTP configuration.' });
        }
      } 
      // ============================================================================
      // PATH B: STANDARD MANUAL RECOVERY FOR REGULAR EMPLOYEES
      // ============================================================================
      else {
        
        // Place the employee in the manual approval queue
        user.security.resetRequested = true; 
        user.security.resetRequestDate = new Date();
        user.markModified('security'); 
        
        await user.save({ validateBeforeSave: false });
        
        logAudit({
          user, role: 'SYSTEM', action: 'PASSWORD_RESET_REQUESTED', category: 'SECURITY', severity: 'MEDIUM',
          details: `User requested a manual password reset via public portal.`, req
        }).catch(e => console.error(e));

        const empName = `${user.personalDetails?.firstName} ${user.personalDetails?.lastName}`;
        const requestDate = new Date().toLocaleString('en-GB');

        console.log(`[AUTH] Queued manual reset request for ${empName} (${employeeId})`);

        // Notify the ICT Admins in the background
        setTimeout(async () => {
          try {
            const ictAdmins = await User.find({
              'employmentDetails.isActive': true,
              'employmentDetails.isDeleted': { $ne: true },$or: [
                { 'security.role': { $in: ['ICT_ADMIN', 'ICT Admin', 'ict_admin', 'ADMIN', 'admin'] } }, 
                { 'security.secondaryRoles': { $in: ['ICT_ADMIN', 'ICT Admin', 'ict_admin', 'ADMIN', 'admin'] } }
              ]
            });

            for (const admin of ictAdmins) {
              
              // Bell Notification for the ICT Admin
              await Notification.create({
                recipient: admin._id,
                sender: user._id, 
                title: 'Password Reset Request',
                message: `${empName} (ID: ${user.employeeId}) has requested a manual password reset.`,
                type: 'SECURITY_ALERT',
                targetRole: 'ICT_ADMIN'
              }).catch(err => console.error("[AUTH] Failed to create bell notification:", err));

              let targetEmail = null;
              if (admin.personalDetails?.notificationEmails) {
                const emails = admin.personalDetails.notificationEmails;
                targetEmail = typeof emails.get === 'function' ? emails.get('ICT_ADMIN') : emails['ICT_ADMIN'];
                if (!targetEmail) {
                  const allEmails = typeof emails.values === 'function' ? Array.from(emails.values()) : Object.values(emails);
                  targetEmail = allEmails.find(e => e && typeof e === 'string' && e.includes('@'));
                }
              }
              if (!targetEmail && admin.email) targetEmail = admin.email;
              if (!targetEmail && admin.username && admin.username.includes('@')) targetEmail = admin.username;

              if (targetEmail && targetEmail.includes('@')) {
                await sendAdminPasswordAlertEmail({
                  toEmail: targetEmail,
                  adminName: admin.personalDetails?.firstName || 'Admin',
                  empName: empName,
                  empId: user.employeeId,
                  empTitle: user.employmentDetails?.jobTitle || 'Unknown',
                  empCompany: user.companyCode || 'FSM',
                  empOffice: user.employmentDetails?.officeLocation || 'Unassigned',
                  requestDate: requestDate,
                  contactDataProvided: contactData
                }).catch(err => console.error("[AUTH] Failed to send alert email:", err));
              }
            }
          } catch (backgroundError) {
            console.error("[AUTH] Background processing error:", backgroundError);
          }
        }, 0);

        return res.status(200).json({ 
          success: true, 
          isAdminReset: false,
          message: 'If the details match, a request has been added to the ICT Admin verification queue.' 
        });
      }
    } else {
      // Failsafe if user does not exist (Prevents user enumeration attacks)
      return res.status(200).json({ success: true, message: 'If the details match, a request has been sent to ICT Admin.' });
    }
  } catch (error) {
    console.error("Forgot Password Error:", error);
    res.status(200).json({ success: true, message: 'If the details match, a request has been sent to ICT Admin.' });
  }
});


// Execute the automated reset token
router.post('/reset-password/:token', async (req, res) => {
  try {
    const { password } = req.body;
    
    const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

    const user = await User.findOne({
      'security.resetPasswordToken': hashedToken,
      'security.resetPasswordExpire': { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Your reset link is invalid or has expired. Please request a new one.' });
    }

    user.password = password; 
    user.security.resetPasswordToken = undefined;
    user.security.resetPasswordExpire = undefined;
    
    user.security.resetRequested = false;
    user.security.isFirstLogin = false;
    user.markModified('security');
    
    await user.save();

    await logAudit({
      user: user, role: 'ICT_ADMIN', action: 'PASSWORD_RESET_SUCCESS', category: 'AUTH', severity: 'HIGH',
      details: `ICT Admin successfully reset their password via secure email token.`, req
    });

    res.status(200).json({ success: true, message: 'Password has been successfully updated. You may now securely log in.' });
  } catch (error) {
    console.error("Reset Password Execution Error:", error);
    res.status(500).json({ success: false, message: 'Server error during password update.' });
  }
});


// PROTECTED ROUTE: Fetch all pending manual password reset requests
router.get('/password-requests', authGuard, roleGuard('ICT_ADMIN'), async (req, res) => {
  try {
    const requests = await User.find({ 
      'security.resetRequested': true 
    }).select('employeeId username personalDetails.firstName personalDetails.lastName security.resetRequestDate');

    res.status(200).json({ success: true, data: requests });
  } catch (error) {
    console.error("Fetch Password Requests Error:", error);
    res.status(500).json({ success: false, message: 'Failed to fetch password reset requests.' });
  }
});

// PROTECTED ROUTE: Dismiss an invalid password reset request
router.patch('/password-requests/:id/dismiss', authGuard, roleGuard('ICT_ADMIN'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (user.security) {
      user.security.resetRequested = false;
      user.markModified('security');
      await user.save();
    }

    res.status(200).json({ success: true, message: 'Request dismissed successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to dismiss request.' });
  }
});

// PROTECTED ROUTE: Admin manual password reset (Execution)
router.patch('/admin-reset-password', authGuard, roleGuard('ICT_ADMIN'), async (req, res) => {
  try {
    const { employeeId, username, newPassword } = req.body;

    const user = await User.findOne({ employeeId, username });

    if (!user) {
      return res.status(404).json({ message: 'User not found. Verify Employee ID and Username.' });
    }

    user.password = newPassword;
    
    if (!user.security) user.security = {};
    
    user.security.resetRequested = false;
    user.security.isFirstLogin = true; 
    user.markModified('security');

    await user.save();

    res.status(200).json({ success: true, message: 'Password successfully overridden and request cleared.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Internal server error during password reset.' });
  }
});

// PROTECTED ROUTE: GLOBAL MASS PASSWORD RESET
router.patch('/admin-mass-reset', authGuard, roleGuard('ICT_ADMIN'), async (req, res) => {
  try {
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ message: 'New password must be at least 8 characters long.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    // Update ALL users except the current ICT Admin
    const result = await User.updateMany(
      { _id: { $ne: req.user.id } }, 
      { 
        $set: {            password: hashedPassword,            'security.isFirstLogin': true,            'security.currentSessionId': null          },$unset: {
          'security.resetRequested': 1,
          'security.resetRequestDate': 1
        }
      }
    );

    await logAudit({
      user: req.user, role: req.user.role, action: 'ADMIN_MASS_PASSWORD_RESET', category: 'SECURITY', severity: 'CRITICAL',
      details: `ICT Admin initiated a global mass password reset for ${result.modifiedCount} employee accounts.`, req
    });

    res.status(200).json({ success: true, message: `Successfully reset passwords for ${result.modifiedCount} employees.` });
  } catch (error) {
    console.error("Admin Mass Reset Error:", error);
    res.status(500).json({ success: false, message: 'Internal server error during mass reset.' });
  }
});

// ============================================================================

router.patch('/update-password', authGuard, updatePassword);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 25, // Allow 25 attempts per specific user to prevent false locks
  message: { message: 'Too many login attempts. Account temporarily locked.' },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req, res) => {
    // 🚨 FIX: Rate limit by username to prevent false corporate subnet lockouts
    // Uses ipKeyGenerator for safe fallback to prevent IPv6 bypass vulnerabilities
    return req.body.username ? req.body.username.trim().toLowerCase() : ipKeyGenerator(req, res);
  }
});

// POST /api/v1/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password, requestedPortal } = req.body;
    const safeUsername = username ? username.trim() : '';

    const user = await User.findOne({ username: safeUsername });
    
    if (!user) {
      await logAudit({
        user: null, role: 'SYSTEM', action: 'LOGIN_FAILED', category: 'SECURITY', severity: 'MEDIUM',
        details: `Failed login attempt for unknown username: ${safeUsername}`, req
      });
      return res.status(401).json({ message: 'Invalid Username or Password.' });
    }

    // Block inactive/locked users
    if (user.employmentDetails?.isActive === false) {
      return res.status(403).json({ message: 'Account locked. Contact ICT Admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    
    if (!isMatch) {
      await logAudit({
        user, role: user.security.role, action: 'LOGIN_FAILED', category: 'AUTH', severity: 'HIGH',
        details: `Invalid password provided during login`, req
      });
      return res.status(401).json({ message: 'Invalid Username or Password.' });
    }

    const actualRole = user.security.role;
    const secondaryRoles = user.security.secondaryRoles || [];
    const allUserRoles = [actualRole, ...secondaryRoles];
    
    let authorized = false;

    if (requestedPortal && allUserRoles.includes(requestedPortal)) {
        authorized = true; 
    } 
    else if (requestedPortal === 'MANAGER' && allUserRoles.some(role => ['CEO', 'HR_ADMIN', 'ICT_ADMIN', 'EXECUTIVE', 'SMT'].includes(role))) {
        authorized = true; 
    }

    if (!authorized && requestedPortal) {
      await logAudit({
        user, role: actualRole, action: 'UNAUTHORIZED_ACCESS', category: 'SECURITY', severity: 'CRITICAL',
        details: `Attempted to access ${requestedPortal} portal without proper clearance.`, req
      });
      return res.status(403).json({ message: `Access Denied: Your Job Role does not have clearance for the ${requestedPortal} portal.` });
    }

    const sessionId = crypto.randomBytes(16).toString('hex');
    
    await User.updateOne(
      { _id: user._id },
      { $set: { 'security.currentSessionId': sessionId } }
    );

    const tokenRole = requestedPortal || actualRole;

    const token = jwt.sign(
      { id: user._id, role: tokenRole, sessionId: sessionId },
      process.env.JWT_SECRET,
      { expiresIn: '30m' }
    );

    await logAudit({
      user, role: actualRole, action: 'LOGIN_SUCCESS', category: 'AUTH', severity: 'LOW',
      details: `Successfully logged into the ${tokenRole} portal.`, req
    });

    res.json({
      token,
      user: {
        id: user._id, employeeId: user.employeeId, username: user.username,
        firstName: user.personalDetails.firstName, lastName: user.personalDetails.lastName,
        role: tokenRole, isFirstLogin: user.security.isFirstLogin
      }
    });

  } catch (error) {
    console.error('Login Route Error:', error);
    res.status(500).json({ message: 'Server error during login processing.' });
  }
});

// POST /api/v1/auth/staff-login
router.post('/staff-login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    const safeUsername = username ? username.trim() : '';

    const user = await User.findOne({ username: safeUsername });

    if (!user) {
      await logAudit({
        user: null, role: 'SYSTEM', action: 'LOGIN_FAILED', category: 'SECURITY', severity: 'MEDIUM',
        details: `Failed staff login attempt for unknown username: ${safeUsername}`, req
      });
      return res.status(401).json({ message: 'Invalid Username or Password.' });
    }

    // Block inactive/locked users
    if (user.employmentDetails?.isActive === false) {
      return res.status(403).json({ message: 'Account locked. Contact ICT Admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      await logAudit({
        user, role: user.security.role, action: 'LOGIN_FAILED', category: 'AUTH', severity: 'HIGH',
        details: `Invalid password provided during staff login`, req
      });
      return res.status(401).json({ message: 'Invalid Username or Password.' });
    }

    const sessionId = crypto.randomBytes(16).toString('hex');
    
    await User.updateOne(
      { _id: user._id },
      { $set: { 'security.currentSessionId': sessionId } }
    );

    const token = jwt.sign(
      { id: user._id, role: 'EMPLOYEE', sessionId: sessionId },
      process.env.JWT_SECRET,
      { expiresIn: '30m' }
    );

    await logAudit({
      user, role: user.security.role, action: 'LOGIN_SUCCESS', category: 'AUTH', severity: 'LOW',
      details: `Successfully logged into the STAFF portal.`, req
    });

    res.json({
      token,
      user: {
        id: user._id, employeeId: user.employeeId, username: user.username,
        firstName: user.personalDetails.firstName, lastName: user.personalDetails.lastName,
        role: 'EMPLOYEE', isFirstLogin: user.security.isFirstLogin 
      }
    });

  } catch (error) {
    console.error('Staff Login Route Error:', error);
    res.status(500).json({ message: 'Server error during staff verification.' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', authGuard, async (req, res) => {
  try {
    const fullUser = await User.findById(req.user.id);

    await User.updateOne(
      { _id: req.user.id },
      { $set: { 'security.currentSessionId': null } }
    );
    
    await logAudit({
      user: fullUser || { _id: req.user.id, personalDetails: { firstName: 'User', lastName: req.user.id } },
      role: req.user.role, action: 'LOGOUT', category: 'AUTH', severity: 'LOW',
      details: `User manually logged out and terminated session.`, req
    });

    res.json({ message: 'Successfully logged out.' });
  } catch (error) {
    console.error('Logout Route Error:', error);
    res.status(500).json({ message: 'Server error during logout.' });
  }
});

// PATCH /api/v1/auth/change-password
router.patch('/change-password', authGuard, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ message: 'New password must be at least 8 characters long.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Incorrect current password.' });
    }

    user.password = newPassword;
    user.security.isFirstLogin = false;
    user.markModified('security');
    
    await user.save();

    await logAudit({
      user, role: user.security.role, action: 'PASSWORD_UPDATE', category: 'SECURITY', severity: 'MEDIUM',
      details: `User successfully updated their account password.`, req
    });

    res.json({ message: 'Password successfully updated. Your account is secure.' });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error during password update.' });
  }
});

// GET /api/v1/auth/me
router.get('/me', authGuard, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User profile not found.' });
    res.json({ data: user, activeRole: req.user.role || user.security?.role });
  } catch (error) {
    console.error("Error fetching current user:", error);
    res.status(500).json({ message: 'Server error fetching user profile.' });
  }
});

// ICT Admin route to override notification emails
router.patch('/:id/alert-email', authGuard, roleGuard('ICT_ADMIN'), async (req, res) => {
  try {
    const { targetRole, newEmail } = req.body;
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.personalDetails) user.personalDetails = {};

    if (user.personalDetails.notificationEmails instanceof Map) {
      user.personalDetails.notificationEmails.set(targetRole, newEmail);
    } else {
      user.personalDetails.notificationEmails = {
        ...user.personalDetails.notificationEmails,
        [targetRole]: newEmail
      };
    }

    user.markModified('personalDetails.notificationEmails');
    await user.save();

    await Notification.create({
      recipient: user._id,
      sender: req.user.id,
      title: 'Alert Email Updated',
      message: `The ICT Admin has updated your notification email address for the ${targetRole.replace('_', ' ')} portal to: ${newEmail}`,
      type: 'SYSTEM_ALERT',
      targetRole: targetRole
    });

    res.status(200).json({ success: true, message: 'Notification email successfully updated.' });
  } catch (error) {
    console.error("Alert Email Update Error:", error);
    res.status(500).json({ message: 'Server error updating email preference.' });
  }
});

module.exports = router;