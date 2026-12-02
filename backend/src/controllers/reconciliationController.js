// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Reconciliation controller
// └──────────────────────────────────────────────────────────────────────────┘

const ReconciliationRequest = require('../models/ReconciliationRequest');
const ReconciliationTransaction = require('../models/ReconciliationTransaction');
const gepgClient = require('../services/gepgClient');
const xmlBuilder = require('../utils/xmlBuilder');
const { ACK, gepgError, ackCodeFor, httpStatusFor } = require('../utils/gepgErrors');
const Payment = require('../models/Payment');
const Bill = require('../models/Bill');
const { validationResult } = require('express-validator');
const reconciliationService = require('../services/reconciliationService');
const reportService = require('../services/reportService');

// Same local ONLINE/OFFLINE approximation paymentController uses.
const ONLINE_CHANNELS = new Set(['MC', 'VC', 'OT', 'AMEX', 'UPI']);

async function submitReconciliationRequest(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, code: '7318', message: errors.array()[0].msg, errors: errors.array() });
    }

    const { transactionDate } = req.body;

    if (!transactionDate) {
      return res.status(400).json({ success: false, code: '7318', message: 'transactionDate is required (YYYY-MM-DD)' });
    }

    const dateProblem = reconciliationService.validateDate(transactionDate);
    if (dateProblem) {
      return res.status(400).json({ success: false, code: dateProblem.code, message: dateProblem.message });
    }

    const result = await reconciliationService.request(transactionDate);
    if (!result.ok) {
      return res.status(422).json({
        success: false,
        code: result.code,
        message: result.message,
        data: { reconciliationRequestId: result.reqId, ...result.response }
      });
    }

    res.status(201).json({
      success: true,
      message: 'Reconciliation request submitted to GePG',
      data: { reconciliationRequestId: result.reqId, ...result.response }
    });
  } catch (error) {
    console.error('Submit reconciliation request error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function handleReconciliationResponseWebhook(req, res) {
  const envelopeXML = typeof req.body === 'string' ? req.body : req.body.toString();
  let reconcResp;

  try {
    const verified = await gepgClient.verifyIncomingMessage(envelopeXML);
    reconcResp = verified.sucSpPmtRes;

    if (!reconcResp) {
      throw gepgError('Payload did not contain sucSpPmtRes', ACK.INVALID_DATA);
    }

    const batchHdr = reconcResp.BatchHdr;
    const reconciliationRequestId = batchHdr.ReqId;

    const rawTransactions = xmlBuilder.toArray(reconcResp.PmtDtls && reconcResp.PmtDtls.PmtTrxDtl);
    const transactions = rawTransactions.map(t => ({
      spBillId: t.BillId,
      billControlNumber: t.BillCtrNum,
      pspTransactionId: t.TrxId,
      paidAmount: t.PaidAmt,
      billAmount: t.BillAmt,
      billPayOption: t.BillPayOpt,
      currency: t.Ccy,
      payRefId: t.PayRefId,
      transactionDateTime: t.TrxDtTm,
      creditedAccountNumber: t.CollAccNum,
      usedPaymentChannel: t.UsdPayChnl,
      pspName: t.PspName,
      pspCode: t.PspCode,
      // v5 renamed the v4 "depositor" (Dpt*) fields to "payer" (Pyr*) -
      // same semantic, kept in the existing depositor_* columns.
      depositorCellNum: t.PyrCellNum,
      depositorName: t.PyrName,
      depositorEmail: t.PyrEmail,
      remarks: t.Remarks
    }));

    await ReconciliationTransaction.createMany(reconciliationRequestId, transactions);

    const paymentIds = [];
    if (String(batchHdr.PayStsCode) === '7101') {
      for (const t of rawTransactions) {
        const bill = await Bill.findById(t.BillId);
        if (!bill) {
          console.warn(`Reconciliation: no local bill ${t.BillId} for transaction ${t.TrxId}, skipped`);
          continue;
        }

        const result = await Payment.create({
          transactionId: t.TrxId,
          spCode: t.SpCode,
          payRefId: t.PayRefId,
          billId: t.BillId,
          paymentControlNumber: t.BillCtrNum,
          billAmount: parseFloat(t.BillAmt),
          paidAmount: parseFloat(t.PaidAmt),
          billPayOption: t.BillPayOpt,
          currency: t.Ccy,
          transactionDateTime: t.TrxDtTm,
          usedPaymentChannel: t.UsdPayChnl,
          payerCellNumber: t.PyrCellNum,
          payerName: t.PyrName,
          payerEmail: t.PyrEmail,
          pspReceiptNumber: t.TrdPtyTrxId,
          pspName: t.PspName,
          pspCode: t.PspCode,
          creditedAccountNumber: t.CollAccNum,
          paymentType: ONLINE_CHANNELS.has((t.UsdPayChnl || '').toUpperCase()) ? 'ONLINE' : 'OFFLINE',
          source: 'reconciliation'
        });

        paymentIds.push(result.paymentId);
        if (!result.duplicate) {
          console.log(`Reconciliation: recovered missed payment ${t.TrxId} for bill ${t.BillId}`);
        }
      }
    }
    // only 7101 is a result; anything else (e.g. 7321 "try later") means GePG could not reconcile, so ask again later
    if (String(batchHdr.PayStsCode) === '7101') {
      await ReconciliationRequest.markCompleted(reconciliationRequestId, batchHdr.PayStsCode);
      // how many payments differ from ours; the Reconciliation page shows it and the alerts watch it
      try {
        const request = await ReconciliationRequest.findByRequestId(reconciliationRequestId);
        if (request) await ReconciliationRequest.setDifferences(reconciliationRequestId, await reportService.differenceCount(reconciliationRequestId, request.transaction_date));
      } catch (error) {
        console.error('Could not count reconciliation differences:', error.message);
      }
    } else {
      await ReconciliationRequest.markFailed(reconciliationRequestId, batchHdr.PayStsCode);
    }
    await Payment.acknowledgeMany(paymentIds);

    const ackXML = gepgClient.signedAcknowledgement({
      ackId: gepgClient.generateReqId(),
      referenceId: batchHdr.ResId,
      statusCode: '7101',
      type: 'sucSpPmtResAck'
    });
    res.set('Content-Type', 'application/xml');
    res.send(ackXML);
  } catch (error) {
    console.error('Reconciliation response webhook error:', error);
    const ackCode = ackCodeFor(error);
    if (ackCode === ACK.INVALID_SIGNATURE || ackCode === ACK.SIGNATURE_CONFIG) {
      console.warn(`Rejected inbound GePG message (${ackCode}): ${error.message}`);
    }
    const ackXML = gepgClient.signedAcknowledgement({
      ackId: gepgClient.generateReqId(),
      referenceId: reconcResp && reconcResp.BatchHdr ? reconcResp.BatchHdr.ResId : '',
      statusCode: ackCode,
      type: 'sucSpPmtResAck'
    });
    res.set('Content-Type', 'application/xml');
    res.status(httpStatusFor(ackCode)).send(ackXML);
  }
}

async function getReconciliationRequests(req, res) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const result = await ReconciliationRequest.findAll(page, limit, {
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    });

    res.json({ success: true, data: result.data, pagination: result.pagination });
  } catch (error) {
    console.error('Get reconciliation requests error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function getReconciliationRequestById(req, res) {
  try {
    const { requestId } = req.params;
    const request = await ReconciliationRequest.findByRequestId(requestId);

    if (!request) {
      return res.status(404).json({ success: false, message: 'Reconciliation request not found' });
    }

    const transactions = await ReconciliationTransaction.findByRequestId(requestId);
    res.json({ success: true, data: { ...request, transactions } });
  } catch (error) {
    console.error('Get reconciliation request error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

module.exports = {
  submitReconciliationRequest,
  handleReconciliationResponseWebhook,
  getReconciliationRequests,
  getReconciliationRequestById
};
