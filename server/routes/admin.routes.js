const router = require('express').Router();
const ctrl = require('../controllers/admin.controller');
const verifyJWT = require('../middleware/verifyJWT');
const roleGuard = require('../middleware/roleGuard');

router.use(verifyJWT, roleGuard('admin', 'ca'));

// Admin-only routes
router.get('/users', roleGuard('admin'), ctrl.getAllUsers);
router.patch('/users/:id/role', roleGuard('admin'), ctrl.updateUserRole);
router.get('/audit-logs', roleGuard('admin'), ctrl.getAuditLogs);

// Admin + CA routes
router.get('/requests', ctrl.getAllRequests);
router.patch('/requests/:id/status', ctrl.updateRequestStatus);
router.patch('/requests/:id/assign-ca', roleGuard('admin'), ctrl.assignCA);
router.patch('/documents/:docId/review', ctrl.reviewDocument);

module.exports = router;
