const router = require('express').Router();
const ctrl = require('../controllers/filing.controller');
const verifyJWT = require('../middleware/verifyJWT');
const upload = require('../middleware/upload');

router.use(verifyJWT);

router.get('/checklist', ctrl.getChecklist);
router.post('/request', ctrl.createRequest);
router.post('/request/:id/documents', upload.single('file'), ctrl.uploadDocument);
router.post('/documents/:docId/reupload', upload.single('file'), ctrl.reUploadDocument);
router.get('/documents/:docId/url', ctrl.getDocumentUrl);

module.exports = router;
