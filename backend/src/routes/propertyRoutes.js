const express = require('express');
const router = express.Router();
const { authGuard } = require('../middleware/auth');
const {
  getPropertyItems,
  createPropertyItem,
  updatePropertyItem,
  deletePropertyItem
} = require('../controllers/propertyController');

router.use(authGuard);

router.route('/')
  .get(getPropertyItems)
  .post(createPropertyItem);

router.route('/:id')
  .put(updatePropertyItem)
  .delete(deletePropertyItem);

module.exports = router;
