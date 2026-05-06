const router = require('express').Router();
const ctrl = require('../controllers/chat.controller');
const verifyJWT = require('../middleware/verifyJWT');

router.use(verifyJWT);

router.get('/:requestId/messages', ctrl.getMessages);
router.post('/:requestId/messages', ctrl.sendMessage);

module.exports = router;
