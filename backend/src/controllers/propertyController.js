const PropertyItem = require('../models/PropertyItem');
const AppConfig = require('../models/AppConfig');
const { logAudit } = require('../utils/logger');

const DEFAULT_PROPERTY_ITEMS = [
  'Laptop / computer',
  'Mobile phone / SIM',
  'Access keys',
  'ID / access card',
  'Uniform / PPE',
  'Company vehicle',
  'Fuel card',
  'Tools / equipment',
  'Documents / files',
  'Other'
];

const isIctAdminUser = (req) => {
  const role = String(req.user?.role || '').toUpperCase();
  const secondaryRoles = Array.isArray(req.user?.secondaryRoles)
    ? req.user.secondaryRoles.map((r) => String(r).toUpperCase())
    : [];
  const allowed = ['ICT_ADMIN', 'ICT ADMIN', 'ADMIN'];
  return allowed.includes(role) || secondaryRoles.some((r) => allowed.includes(r));
};

const ensureAndFetchPropertyItems = async () => {
  const count = await PropertyItem.countDocuments();
  if (count === 0) {
    const initialized = await AppConfig.findOne({ configType: 'PROPERTY_ITEMS_INITIALIZED' });
    if (!initialized) {
      await PropertyItem.insertMany(
        DEFAULT_PROPERTY_ITEMS.map((name, idx) => ({
          order: idx + 1,
          name,
          isActive: true
        }))
      );
      try {
        await AppConfig.create({ configType: 'PROPERTY_ITEMS_INITIALIZED' });
      } catch (_err) {
        // Ignore duplicate race condition
      }
    }
  }

  return PropertyItem.find({ isActive: true })
    .sort({ order: 1, createdAt: 1 })
    .lean();
};

// GET /api/v1/property-items
exports.getPropertyItems = async (req, res) => {
  try {
    const items = await ensureAndFetchPropertyItems();
    res.status(200).json({
      success: true,
      count: items.length,
      data: items
    });
  } catch (error) {
    console.error('Error fetching property checklist items:', error);
    res.status(500).json({ success: false, message: 'Server error fetching property items.' });
  }
};

// POST /api/v1/property-items
exports.createPropertyItem = async (req, res) => {
  try {
    if (!isIctAdminUser(req)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only ICT Admin can modify property checklist settings.' });
    }

    const trimmedName = String(req.body?.name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ success: false, message: 'Item name is required.' });
    }

    await ensureAndFetchPropertyItems();

    const escaped = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await PropertyItem.findOne({
      name: { $regex: new RegExp(`^${escaped}$`, 'i') },
      isActive: true
    });

    if (duplicate) {
      return res.status(409).json({ success: false, message: `"${duplicate.name}" already exists in the checklist.` });
    }

    const lastItem = await PropertyItem.findOne({ isActive: true }).sort({ order: -1 });
    const nextOrder = lastItem ? (lastItem.order || 0) + 1 : 1;

    const created = await PropertyItem.create({
      order: nextOrder,
      name: trimmedName,
      isActive: true,
      updatedBy: req.user?.id || req.user?._id || null
    });

    await logAudit({
      user: req.user,
      role: req.user?.role || 'ICT_ADMIN',
      action: 'PROPERTY_ITEM_ADDED',
      category: 'SYSTEM_CONFIG',
      severity: 'LOW',
      details: `Added company property checklist item: "${trimmedName}".`,
      req
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    console.error('Error creating property checklist item:', error);
    res.status(500).json({ success: false, message: 'Server error creating property item.' });
  }
};

// PUT /api/v1/property-items/:id
exports.updatePropertyItem = async (req, res) => {
  try {
    if (!isIctAdminUser(req)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only ICT Admin can modify property checklist settings.' });
    }

    const { id } = req.params;
    const trimmedName = String(req.body?.name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ success: false, message: 'Item name cannot be empty.' });
    }

    const existing = await PropertyItem.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Property item not found.' });
    }

    const escaped = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await PropertyItem.findOne({
      _id: { $ne: id },
      name: { $regex: new RegExp(`^${escaped}$`, 'i') },
      isActive: true
    });

    if (duplicate) {
      return res.status(409).json({ success: false, message: `"${duplicate.name}" already exists in the checklist.` });
    }

    const oldName = existing.name;
    existing.name = trimmedName;
    existing.updatedBy = req.user?.id || req.user?._id || null;
    await existing.save();

    await logAudit({
      user: req.user,
      role: req.user?.role || 'ICT_ADMIN',
      action: 'PROPERTY_ITEM_UPDATED',
      category: 'SYSTEM_CONFIG',
      severity: 'LOW',
      details: `Renamed company property checklist item from "${oldName}" to "${trimmedName}".`,
      req
    });

    res.status(200).json({ success: true, data: existing });
  } catch (error) {
    console.error('Error updating property checklist item:', error);
    res.status(500).json({ success: false, message: 'Server error updating property item.' });
  }
};

// DELETE /api/v1/property-items/:id
exports.deletePropertyItem = async (req, res) => {
  try {
    if (!isIctAdminUser(req)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only ICT Admin can modify property checklist settings.' });
    }

    const { id } = req.params;
    const deleted = await PropertyItem.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Property item not found.' });
    }

    // Re-sequence order of remaining active items cleanly
    const remaining = await PropertyItem.find({ isActive: true }).sort({ order: 1, createdAt: 1 });
    await Promise.all(
      remaining.map((item, idx) => {
        if (item.order !== idx + 1) {
          item.order = idx + 1;
          return item.save();
        }
        return Promise.resolve();
      })
    );

    await logAudit({
      user: req.user,
      role: req.user?.role || 'ICT_ADMIN',
      action: 'PROPERTY_ITEM_REMOVED',
      category: 'SYSTEM_CONFIG',
      severity: 'MEDIUM',
      details: `Removed company property checklist item: "${deleted.name}".`,
      req
    });

    res.status(200).json({ success: true, message: 'Item removed from checklist.' });
  } catch (error) {
    console.error('Error deleting property checklist item:', error);
    res.status(500).json({ success: false, message: 'Server error removing property item.' });
  }
};

exports.ensureAndFetchPropertyItems = ensureAndFetchPropertyItems;
