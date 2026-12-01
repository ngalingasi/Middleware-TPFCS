// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest routes (admin only)
// └──────────────────────────────────────────────────────────────────────────┘

const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const controller = require('../controllers/digestController');

router.use(authenticate, authorize('ADMIN'));

router.get('/', controller.overview);
router.put('/settings', controller.saveSettings);

router.get('/recipients', controller.listRecipients);
router.post('/recipients', controller.addRecipient);
router.put('/recipients/:id', controller.updateRecipient);
router.delete('/recipients/:id', controller.removeRecipient);
router.post('/recipients/:id/test', controller.sendTest);

router.get('/templates', controller.getTemplates);
router.put('/templates/:channel', controller.saveTemplate);
router.delete('/templates/:channel', controller.resetTemplate);
router.post('/preview', controller.preview);

router.post('/run', controller.runNow);
router.get('/history', controller.history);

module.exports = router;
