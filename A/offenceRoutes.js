const express = require('express');
const router = express.Router();
const {
  getOffences,
  createOffence,
  updateOffence,
  deleteOffence,
  getCategories,
  addCategory
} = require('../controllers/offenceController');

router.route('/')
  .get(getOffences)
  .post(createOffence);

router.get('/categories', getCategories);
router.post('/categories', addCategory);

router.route('/:id')
  .put(updateOffence)
  .delete(deleteOffence);

module.exports = router;
