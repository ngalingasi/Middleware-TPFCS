// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Monitor routes: health, alerts and automation (admin only)
// └──────────────────────────────────────────────────────────────────────────┘

const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const controller = require('../controllers/monitorController');

router.use(authenticate, authorize('ADMIN'));

router.get('/health', controller.overview);
router.post('/alerts/check', controller.checkNow);
router.post('/alerts/:id/dismiss', controller.dismissAlert);

router.get('/automation', controller.getAutomation);
router.put('/automation', controller.saveAutomation);
router.post('/automation/reconcile-now', controller.reconcileNow);

module.exports = router;
