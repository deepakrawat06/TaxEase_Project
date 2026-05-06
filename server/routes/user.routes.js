const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const verifyJWT = require('../middleware/verifyJWT');

router.use(verifyJWT); // all user routes are protected

router.get('/profile', ctrl.getProfile);
router.patch('/profile', ctrl.updateProfile);
router.get('/profile/sensitive', ctrl.getSensitiveData);
router.get('/requests', ctrl.getMyRequests);
router.get('/requests/:id', ctrl.getRequestById);

module.exports = router;
