// backend/src/models/Notification.js
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  sender: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' 
  },
  title: { 
    type: String, 
    required: true 
  },
  message: { 
    type: String, 
    required: true 
  },
  type: { 
    type: String, 
    enum: [
      'APPRAISAL_SUBMITTED',
      'APPRAISAL_FORWARDED',
      'APPRAISAL_APPROVED',
      'APPRAISAL_REJECTED',
      'SYSTEM_ALERT',
      'SECURITY_ALERT',
      'DISCIPLINARY_ALERT',
      'DISCIPLINARY_RAISED',
      'DISCIPLINARY_SERIOUS_ALERT',
      'DISCIPLINARY_INVESTIGATION',
      'DISCIPLINARY_NOTICE_ISSUED',
      'DISCIPLINARY_RESPONSE_RECORDED',
      'DISCIPLINARY_FORWARDED_SMT',
      'DISCIPLINARY_FORWARDED_CEO',
      'DISCIPLINARY_SMT_RECOMMENDED',
      'DISCIPLINARY_DECISION_RECORDED',
      'DISCIPLINARY_REINSTATEMENT'
    ],
    default: 'SYSTEM_ALERT'
  },
  actionUrl: { 
    type: String 
  },
  targetRole: {
    type: String,
    enum: ['EMPLOYEE', 'MANAGER', 'HR_ADMIN', 'CEO', 'ICT_ADMIN', 'EXECUTIVE', 'SMT'],
    required: true
  },
  isRead: { 
    type: Boolean, 
    default: false 
  }
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);