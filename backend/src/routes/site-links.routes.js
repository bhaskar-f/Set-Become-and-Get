const router = require('express').Router();
const { asyncHandler } = require('../utils/http');
const { requireAuth } = require('../middleware/auth.middleware');
const { superAdminOnly } = require('../middleware/role.middleware');
const { validate } = require('../middleware/validate.middleware');
const controller = require('../controllers/site-links.controller');

router.get('/', asyncHandler(controller.get));
router.put('/', requireAuth, superAdminOnly, validate(controller.schema), asyncHandler(controller.save));
module.exports = router;
