const { Offence, OffenceCategory } = require('../models/Offence');

const defaultOffences = [
  { id: 1, category: 'Attendance', offence: 'Unexcused tardiness (late without good reason)', first: 'A', second: 'R -> S3', third: 'S10 -> D' },
  { id: 2, category: 'Attendance', offence: 'Unexcused or unauthorised absence (AWOL)', first: 'R -> S3', second: 'S10 -> S20', third: 'D' },
  { id: 3, category: 'Attendance', offence: 'Abandonment of position', first: 'D', second: 'D', third: 'D' },
  { id: 4, category: 'Attendance', offence: 'Leaving assigned job during working hours without permission', first: 'A -> R', second: 'S3 -> S10', third: 'S20 -> D' },
  { id: 5, category: 'Performance', offence: 'Loafing, idleness, wasting time', first: 'A', second: 'R -> S3', third: 'S20 -> D' },
  { id: 6, category: 'Performance', offence: 'Careless or negligent workmanship causing waste or delay', first: 'A -> R', second: 'R -> D', third: 'D' },
  { id: 7, category: 'Safety', offence: 'Traffic violation, reckless driving, improper vehicle operation', first: 'A -> S10', second: 'S10 -> S20', third: 'D' },
  { id: 8, category: 'Safety', offence: 'Ignoring safety precautions or not using safety clothing/equipment', first: 'S10', second: 'S10 -> S20', third: 'D' },
  { id: 9, category: 'Safety', offence: 'Smoking in "No Smoking" areas; matches/lighters in explosive areas', first: 'R -> D', second: 'D', third: 'D' },
  { id: 10, category: 'Safety', offence: 'Carrying explosives, firearms or lethal weapons without authorisation', first: 'R -> D', second: 'D', third: 'D' },
  { id: 11, category: 'Safety', offence: 'Endangering the safety of, or injuring, other personnel', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 12, category: 'Safety', offence: 'Failure to report a personal injury or accident at work', first: 'A -> R', second: 'A -> R', third: 'R -> S3' },
  { id: 13, category: 'Performance', offence: 'Deliberate failure/delay in carrying out instructions (e.g. monthly reports)', first: 'R -> S3', second: 'S10 -> D', third: 'D' },
  { id: 14, category: 'Performance', offence: 'Sleeping on duty (public safety NOT endangered)', subtext: 'If public safety IS endangered, the penalty is Dismissal (D) on the first offence.', first: 'A -> S10', second: 'R -> S10', third: 'D' },
  { id: 15, category: 'Conduct', offence: 'Physical/verbal abuse, disrespect, gossip, insulting language, defamation', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 16, category: 'Performance', offence: 'Excessive/improper personal use of Company equipment (phone, PC, email, internet)', first: 'A -> R', second: 'R -> S3', third: 'S3 -> S10' },
  { id: 17, category: 'Conflict of Interest', offence: 'Outside employment or financial interest without CEO approval', first: 'R -> D', second: 'S10 -> D', third: 'D' },
  { id: 18, category: 'Conflict of Interest', offence: 'Outside activities/relationships creating a conflict of interest', first: 'A -> D', second: 'S3 -> D', third: 'D' },
  { id: 19, category: 'Conflict of Interest', offence: 'Unauthorised access/disclosure/misuse of confidential info or PII', first: 'A -> D', second: 'S3 -> D', third: 'D' },
  { id: 20, category: 'Conduct', offence: 'Inappropriate fraternisation (abuse of chain-of-command relationships)', first: 'D', second: 'D', third: 'D' },
  { id: 21, category: 'Conduct', offence: 'Insubordination — refusing a proper order or abusive language to supervisors', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 22, category: 'Conduct', offence: 'Reporting for / being on duty under the influence of intoxicants', first: 'R -> D', second: 'S10 -> D', third: 'S20 -> D' },
  { id: 23, category: 'Conduct', offence: 'Giving or selling intoxicants to others on Company premises', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 24, category: 'Conduct', offence: 'Gambling or unlawful betting on Company premises', first: 'R -> S20', second: 'S20 -> D', third: 'D' },
  { id: 25, category: 'Conduct', offence: 'Promotion of gambling on Company premises', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 26, category: 'Conduct', offence: 'Indebtedness — not paying just financial obligations to the Company in good faith', first: 'A', second: 'A -> R', third: 'R -> D' },
  { id: 27, category: 'Integrity', offence: 'Actual or attempted theft of Company or personal property', first: 'D', second: 'D', third: 'D' },
  { id: 28, category: 'Integrity', offence: 'Falsifying attendance records (for self or another)', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 29, category: 'Integrity', offence: 'Falsification/concealment of material facts; forging records; false info', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 30, category: 'Conduct', offence: 'Loss, damage or unauthorised use of Company property', first: 'R -> D', second: 'S20 -> D', third: 'D' },
  { id: 31, category: 'Conduct', offence: 'Wilful unofficial use of Company vehicle', first: 'S20 -> D', second: 'D', third: 'D' },
  { id: 32, category: 'Conduct', offence: 'Borrowing from a subordinate; borrowing/lending over $20 on premises', first: 'R -> D', second: 'D', third: 'D' },
  { id: 33, category: 'Conduct', offence: 'Soliciting contributions / promoting unendorsed campaigns on premises', first: 'A -> S3', second: 'S10 -> D', third: 'D' },
  { id: 34, category: 'Conduct', offence: 'Selling tickets, goods, commodities or services on Company premises', first: 'A -> D', second: 'S10 -> D', third: 'D' },
  { id: 35, category: 'Integrity', offence: 'Accepting/soliciting gifts or gratuities from those doing business with Company', first: 'R -> D', second: 'D', third: 'D' },
  { id: 36, category: 'Integrity', offence: 'Engaging in black-market activity (e.g. selling Company fuel privately)', first: 'R -> D', second: 'D', third: 'D' },
  { id: 37, category: 'Integrity', offence: 'Accepting bribes or improper payments for favourable treatment', first: 'D', second: 'D', third: 'D' },
  { id: 38, category: 'Conduct', offence: 'Misconduct off duty (where it creates risk to safety, operations or trust)', first: 'A -> R', second: 'S3 -> D', third: 'D' },
  { id: 39, category: 'Integrity', offence: 'Refusal to testify or furnish information in Company investigations', first: 'R -> D', second: 'D', third: 'D' },
  { id: 40, category: 'Integrity', offence: 'Failure of security directives; failure to safeguard sensitive information', first: 'R -> D', second: 'R -> D', third: 'R -> D' }
];

// @desc    Get all offences
// @route   GET /api/v1/offences
const getOffences = async (req, res) => {
  try {
    let offences = await Offence.find({}).sort({ id: 1 });
    if (offences.length === 0) {
      await Offence.insertMany(defaultOffences);
      offences = await Offence.find({}).sort({ id: 1 });
    }
    res.status(200).json({ success: true, count: offences.length, data: offences });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all categories (standard + custom)
// @route   GET /api/v1/offences/categories
const getCategories = async (req, res) => {
  try {
    const defaultCats = ['Attendance', 'Performance', 'Safety', 'Conduct', 'Conflict of Interest', 'Integrity'];
    const customCats = await OffenceCategory.find({}).select('name');
    const customCatNames = customCats.map(c => c.name);
    const distinctOffenceCats = await Offence.distinct('category');
    
    const allCategories = Array.from(new Set([...defaultCats, ...customCatNames, ...distinctOffenceCats]));
    res.status(200).json({ success: true, data: allCategories });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a new offence
// @route   POST /api/v1/offences
const createOffence = async (req, res) => {
  try {
    const { category, offence, first, second, third, subtext } = req.body;
    if (!category || !offence) {
      return res.status(400).json({ success: false, message: 'Category and Offence description are required' });
    }

    // Find highest ID to auto-increment
    const lastOffence = await Offence.findOne({}).sort({ id: -1 });
    const newId = lastOffence ? lastOffence.id + 1 : 1;

    const newOffence = await Offence.create({
      id: newId,
      category: category.trim(),
      offence: offence.trim(),
      first: first || 'A',
      second: second || 'R',
      third: third || 'D',
      subtext: subtext ? subtext.trim() : ''
    });

    res.status(201).json({ success: true, data: newOffence });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update an offence
// @route   PUT /api/v1/offences/:id
const updateOffence = async (req, res) => {
  try {
    const { id } = req.params;
    const query = id.length === 24 ? { _id: id } : { id: Number(id) };

    const updated = await Offence.findOneAndUpdate(query, req.body, { new: true, runValidators: true });
    
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Offence not found' });
    }

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete an offence
// @route   DELETE /api/v1/offences/:id
const deleteOffence = async (req, res) => {
  try {
    const { id } = req.params;
    const query = id.length === 24 ? { _id: id } : { id: Number(id) };

    const deleted = await Offence.findOneAndDelete(query);
    
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Offence not found' });
    }

    res.status(200).json({ success: true, message: 'Offence deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add a custom category
// @route   POST /api/v1/offences/categories
const addCategory = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const cleanName = name.trim();
    let category = await OffenceCategory.findOne({ name: cleanName });
    if (!category) {
      category = await OffenceCategory.create({ name: cleanName });
    }

    res.status(201).json({ success: true, data: category });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = {
  getOffences,
  getCategories,
  createOffence,
  updateOffence,
  deleteOffence,
  addCategory
};
