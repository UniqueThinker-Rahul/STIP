const mongoose = require('mongoose');

const propertyItemSchema = new mongoose.Schema({
  order: {
    type: Number,
    required: true,
    default: 1
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.models.PropertyItem || mongoose.model('PropertyItem', propertyItemSchema);
