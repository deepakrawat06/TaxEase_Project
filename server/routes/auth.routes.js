const router = require('express').Router();
const ctrl = require('../controllers/auth.controller');
const verifyJWT = require('../middleware/verifyJWT');

router.post('/send-otp', ctrl.sendOTP);
router.post('/verify-otp', ctrl.verifyOTP);
router.post('/google', ctrl.googleLogin);
router.post('/refresh', ctrl.refreshToken);
router.post('/logout', verifyJWT, ctrl.logout);

module.exports = router;
