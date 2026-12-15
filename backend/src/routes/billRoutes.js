// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill routes
// └──────────────────────────────────────────────────────────────────────────┘

const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const billController = require('../controllers/billController');
const printController = require('../controllers/printController');
const authenticateAny = require('../middleware/authenticateAny');
const { billValidation, reuseValidation, resolveOwner } = require('../middleware/billValidation');
const { authenticate } = require('../middleware/auth');

router.post('/create', authenticateAny, resolveOwner, billValidation, billController.createBill);

router.post('/submit/:billId', authenticateAny, billController.submitBill);

router.post('/create-and-submit', authenticateAny, resolveOwner, billValidation, billController.createAndSubmit);

router.post('/bulk', authenticateAny, resolveOwner, billController.bulkCreateAndSubmit);

router.post(
  '/reuse',
  authenticateAny,
  billValidation,
  reuseValidation,
  billController.reuseBill
);

router.post('/change/:billId', authenticateAny, billController.changeBillExpiry);

router.post(
  '/cancel/:billId',
  authenticateAny,
  [body('reason').notEmpty().withMessage('Cancellation reason is required')],
  billController.cancelBill
);

// staff set the billing system's real invoice number on a bill they created for it
router.post('/:billId/reference', authenticate, [body('externalRef').trim().notEmpty().withMessage('The invoice number is required')], billController.setInvoiceReference);

router.post('/:billId/notify-payer', authenticate, billController.notifyPayer);

router.post('/webhook/response', billController.handleBillResponseWebhook);

router.get('/', authenticateAny, billController.getBills);

// the billing systems staff can create a bill for (dashboard users only)
router.get('/systems', authenticate, billController.getSystemsForNewBill);

router.get('/:billId', authenticateAny, billController.getBillById);

router.get('/:billId/print', authenticateAny, printController.getBillPrintData);

router.get('/:billId/status', authenticateAny, billController.getBillStatus);

module.exports = router;
