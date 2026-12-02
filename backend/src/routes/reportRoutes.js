// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Report routes: every signed-in dashboard user may read reports
// └──────────────────────────────────────────────────────────────────────────┘

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/reportController');

router.use(authenticate);

router.get('/', controller.catalog);
router.get('/summary', controller.summary);
router.get('/:id', controller.run);

module.exports = router;
