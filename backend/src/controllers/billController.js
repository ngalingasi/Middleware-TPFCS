// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill controller
// └──────────────────────────────────────────────────────────────────────────┘

const customerAccount = require('../utils/customerAccount');
const timezone = require('../utils/timezone');
const { validationResult } = require('express-validator');
const Bill = require('../models/Bill');
const BillItem = require('../models/BillItem');
const Payment = require('../models/Payment');
const gepgClient = require('../services/gepgClient');
const xmlBuilder = require('../utils/xmlBuilder');
const { ACK, gepgError, ackCodeFor, httpStatusFor } = require('../utils/gepgErrors');
const GfsCode = require('../models/GfsCode');
const { describeCode, describeCodes } = require('../utils/gepgCodes');
const caller = require('../utils/caller');
const { gfsProblem, expiryProblem, totalsProblem, payOptionProblem, currencyProblem, parseLocal } = require('../middleware/billValidation');
const BillingSystem = require('../models/BillingSystem');
const payerNotify = require('../services/payerNotifyService');

// the caller's own id and the id GePG knows the bill by
function billRef(bill) {
  return { billId: bill.externalRef || bill.billId, gepgBillId: bill.billId, origin: bill.origin };
}

// A billing system asking again for a bill that already exists (staff made it while the system was down, or a plain retry)
// gets that bill back, with its control number once it has one. Only when the amount and payer are the same.
async function matchingBill(owner, prepared) {
  if (owner.origin !== 'api') return null;
  const found = await Bill.findForSystem(owner.system.id, prepared.bill.externalRef);
  if (!found) return null;
  const same = Number(found.bill_amount) === Number(prepared.bill.billAmount) && String(found.payer_id) === String(prepared.bill.payerId);
  return same ? found : 'conflict';
}

function existingBillBody(row) {
  return {
    success: true,
    existing: true,
    message: 'This bill already exists, so it was not created again',
    bill: {
      billId: row.external_ref || row.bill_id,
      gepgBillId: row.bill_id,
      controlNumber: row.payment_control_number || null,
      status: row.status,
      origin: row.origin
    }
  };
}

// a saved bill that never reached GePG can still be sent
const neverSent = (row) => row.status === 'PENDING' && !row.payment_control_number && !row.transaction_status_code;

// 7223 when it is a GFS code that is wrong, otherwise 7242 (invalid request data)
function invalidRequest(res, errors) {
  const first = errors.array()[0];
  const code = /GFS code/.test(first.msg) ? '7223' : /expiry/i.test(first.msg) ? '7231' : '7242';
  return res.status(400).json({ success: false, code, message: first.msg, errors: errors.array() });
}

function duplicateResponse(res) {
  return res.status(409).json({ success: false, code: '7226', message: 'A bill with this billId already exists' });
}

function invalidBill(res, error) {
  return res.status(400).json({ success: false, code: error.code, message: error.message });
}

// finds the bill named in the URL among the caller's own bills (404 for anyone else's)
function withBill(handler) {
  return async (req, res) => {
    try {
      const bill = await caller.resolveBill(req, req.params.billId);
      if (!bill) {
        return res.status(404).json({ success: false, code: '7204', message: 'Bill not found' });
      }
      req.bill = bill;
    } catch (error) {
      console.error('Find bill error:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
    return handler(req, res);
  };
}

async function createBill(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return invalidRequest(res, errors);
    }

    const owner = caller.ownerFrom(req);
    const prepared = caller.prepare(owner.system, req.body, actorName(req), owner.origin);
    if (prepared.error) return invalidBill(res, prepared.error);

    const match = await matchingBill(owner, prepared);
    if (match === 'conflict') return duplicateResponse(res);
    if (match) return res.status(200).json(existingBillBody(match));

    const result = await Bill.create(prepared.bill, req.body.items || []);
    res.status(201).json({ success: true, message: 'Bill created successfully', data: result, bill: billRef(prepared.bill) });
  } catch (error) {
    if (caller.isDuplicate(error)) return duplicateResponse(res);
    console.error('Create bill error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// Shared helper: load a bill + its items and shape them into the payload gepgClient/xmlBuilder expect
async function loadBillDataForSubmission(billId, actor) {
  const bill = await Bill.findById(billId);
  if (!bill) {
    throw new Error('Bill not found');
  }

  const items = await BillItem.findByBillId(billId);

  // bills saved before the bridge generated customer accounts: make one now and keep it
  let custAccnt = bill.cust_accnt;
  if (!custAccnt || !String(custAccnt).trim()) {
    const systemCode = bill.billing_system_id && bill.external_ref && bill.bill_id.endsWith(`-${bill.external_ref}`)
      ? bill.bill_id.slice(0, bill.bill_id.length - bill.external_ref.length - 1)
      : null;
    custAccnt = customerAccount.generate(systemCode, bill.payer_id);
    await Bill.setCustomerAccountIfMissing(bill.bill_id, custAccnt);
  }

  return {
    billId: bill.bill_id,
    billAmount: bill.bill_amount,
    miscAmount: bill.misc_amount,
    billExpiryDate: formatDateTime(bill.bill_expiry_date),
    payerId: bill.payer_id,
    payerName: bill.payer_name,
    payerCellNumber: bill.payer_cell_num,
    payerEmail: bill.payer_email,
    billDescription: bill.bill_description,
    billGeneratedDate: formatDateTime(bill.created_at),
    // BillGenBy / BillApprBy are String(30) in the spec
    billGeneratedBy: actor || 'SYSTEM',
    billApprovedBy: actor || 'SYSTEM',
    currency: bill.currency,
    billEquivAmount: bill.bill_equiv_amount,
    billPayOption: bill.bill_pay_option,
    // v5 fields the create form doesn't collect yet; xmlBuilder defaults apply when null
    // bills saved before these defaults: other ID (5); a TIN-type bill carries the TIN in CustTin too
    custIdTyp: bill.cust_id_typ || '5',
    custTin: bill.cust_tin || (String(bill.cust_id_typ) === '4' ? bill.payer_id : null),
    custAccnt,
    collCentCode: bill.coll_cent_code,
    minPayAmt: bill.min_pay_amt,
    exchRate: bill.exch_rate,
    payPlan: bill.pay_plan,
    payLimTyp: bill.pay_lim_typ,
    payLimAmt: bill.pay_lim_amt,
    collPsp: bill.coll_psp,
    items: items.map(item => ({
      billItemRef: item.bill_item_ref,
      useItemRefOnPay: item.use_item_ref_on_pay,
      billItemAmount: item.bill_item_amount,
      billItemEquivAmount: item.bill_item_equiv_amount,
      billItemMiscAmount: item.bill_item_misc_amount,
      gfsCode: item.gfs_code,
      refBillId: item.ref_bill_id,
      collSp: item.coll_sp
    }))
  };
}

function actorName(req) {
  const name = (req.user && req.user.username) || (req.apiKey && req.apiKey.name) || 'SYSTEM';
  return String(name).slice(0, 30);
}

// Interpret GePG's immediate acknowledgement (billSubReqAck) and record it
async function recordSubmissionAck(billId, response) {
  const ack = response && response.billSubReqAck;
  if (!ack) {
    // never assume success: without GePG's acknowledgement we do not know what happened
    return { ok: false, code: null, codes: [], description: 'GePG answered without an acknowledgement (billSubReqAck); see Logs > To GePG' };
  }

  const code = String(ack.AckStsCode || '');
  await Bill.markSubmitted(billId, code, ack.AckStsDesc);

  const codes = code.split(';').map(c => c.trim()).filter(Boolean);
  const ok = codes.length > 0 && codes.every(c => c === '7101');

  if (!ok && !codes.includes('7226')) {
    await Bill.markRejectedByAck(billId, code);
  }

  return {
    ok,
    code,
    description: ack.AckStsDesc || describeCodes(code).map(c => c.description).join('; '),
    codes: describeCodes(code)
  };
}

function ackFailureBody(ack, response) {
  return {
    success: false,
    code: ack.code,
    codes: ack.codes,
    message: ack.description || 'GePG did not accept the request',
    data: response
  };
}

// GePG wants local (Tanzania) time; toISOString gave UTC, 3 hours behind
function formatDateTime(date) {
  return timezone.gepgDateTime(date);
}

async function submitBill(req, res) {
  const billId = req.bill.bill_id;

  try {
    // a bill saved earlier may have passed its expiry date (or was saved before this was checked): GePG must never get it
    const expired = expiryProblem(formatDateTime(req.bill.bill_expiry_date));
    if (expired) {
      return res.status(400).json({
        success: false,
        code: '7231',
        message: `${expired}. This bill's expiry date is ${formatDateTime(req.bill.bill_expiry_date).slice(0, 10)}; create a new bill with a later expiry date.`
      });
    }

    const billData = await loadBillDataForSubmission(billId, actorName(req));
    const response = await gepgClient.submitBill(billData);

    const ack = await recordSubmissionAck(billId, response);
    if (!ack.ok) {
      return res.status(422).json(ackFailureBody(ack, response));
    }

    res.json({ success: true, message: 'Bill submitted to GePG successfully', ack, data: response });
  } catch (error) {
    console.error('Submit bill error:', error);
    await Bill.markSubmissionFailed(billId, error.message);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function createAndSubmit(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return invalidRequest(res, errors);
    }

    const owner = caller.ownerFrom(req);
    const prepared = caller.prepare(owner.system, req.body, actorName(req), owner.origin);
    if (prepared.error) return invalidBill(res, prepared.error);
    let gepgBillId = prepared.bill.billId;

    const match = await matchingBill(owner, prepared);
    if (match === 'conflict') return duplicateResponse(res);
    if (match && !neverSent(match)) return res.status(200).json(existingBillBody(match));

    if (match) {
      gepgBillId = match.bill_id; // saved earlier but never sent: send that one
    } else {
      await Bill.create(prepared.bill, req.body.items || []);
    }

    const billData = await loadBillDataForSubmission(gepgBillId, actorName(req));
    const response = await gepgClient.submitBill(billData);

    const ack = await recordSubmissionAck(gepgBillId, response);
    if (!ack.ok) {
      // the bill is kept (as REJECTED) so it can be fixed and resubmitted
      return res.status(422).json({
        ...ackFailureBody(ack, response),
        message: `Bill created but GePG rejected it: ${ack.description || ack.code}`
      });
    }

    res.status(201).json({ success: true, message: 'Bill created and submitted successfully', ack, data: response, bill: billRef(prepared.bill) });
  } catch (error) {
    if (caller.isDuplicate(error)) return duplicateResponse(res);
    console.error('Create and submit error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function cancelBill(req, res) {
  try {
    const billId = req.bill.bill_id;
    const { reason } = req.body;

    const bill = await Bill.findCancellable(billId);
    if (!bill) {
      return res.status(400).json({ success: false, message: 'Bill not found or cannot be cancelled' });
    }

    // cancellation is synchronous: the response is the billCanclRes
    const response = await gepgClient.cancelBill(billId, reason, actorName(req));
    const canclRes = response.billCanclRes;

    if (!canclRes) {
      return res.status(502).json({
        success: false,
        message: 'GePG answered without a cancellation result (billCanclRes); the bill was not cancelled. See Logs > To GePG',
        data: response
      });
    }

    if (canclRes.CanclSts !== 'GS') {
      return res.status(502).json({
        success: false,
        code: canclRes.CanclStsCode,
        message: canclRes.CanclStsDesc || describeCode(canclRes.CanclStsCode) || 'GePG declined the cancellation',
        data: response
      });
    }

    await Bill.markCancelled(billId);

    res.json({ success: true, message: 'Bill cancelled successfully', data: response });
  } catch (error) {
    console.error('Cancel bill error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function reuseBill(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return invalidRequest(res, errors);
    }

    const { paymentControlNumber, reuseReason } = req.body;

    // GePG only lets an institution reuse a control number it was issued.
    const prior = await Bill.findByControlNumber(paymentControlNumber);
    const system = caller.systemOf(req);
    if (!prior || (system && prior.billing_system_id !== system.id)) {
      return res.status(404).json({
        success: false,
        code: '7335',
        message: describeCode('7335'),
      });
    }

    const owner = caller.ownerFrom(req);
    const prepared = caller.prepare(owner.system, req.body, actorName(req), owner.origin);
    if (prepared.error) return invalidBill(res, prepared.error);
    let gepgBillId = prepared.bill.billId;

    const match = await matchingBill(owner, prepared);
    if (match === 'conflict') return duplicateResponse(res);
    if (match && !neverSent(match)) return res.status(200).json(existingBillBody(match));

    if (match) {
      gepgBillId = match.bill_id; // saved earlier but never sent: send that one
    } else {
      await Bill.create(prepared.bill, req.body.items || []);
    }

    const billData = await loadBillDataForSubmission(gepgBillId, actorName(req));
    billData.paymentControlNumber = String(paymentControlNumber);
    billData.reuseReason = reuseReason;

    const response = await gepgClient.reuseBillControlNumber(billData);

    const ack = await recordSubmissionAck(gepgBillId, response);
    if (!ack.ok) {
      return res.status(422).json({
        ...ackFailureBody(ack, response),
        message: `Bill created but GePG rejected the reuse request: ${ack.description || ack.code}`
      });
    }

    res.status(201).json({ success: true, message: 'Control number reuse submitted to GePG', ack, data: response, bill: billRef(prepared.bill) });
  } catch (error) {
    if (caller.isDuplicate(error)) return duplicateResponse(res);
    console.error('Reuse bill error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function changeBillExpiry(req, res) {
  try {
    const billId = req.bill.bill_id;
    const { billExpiryDate, reason } = req.body;

    if (!billExpiryDate || !reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, code: '7242', message: 'billExpiryDate and reason are required' });
    }

    const expiryError = expiryProblem(billExpiryDate);
    if (expiryError) {
      return res.status(400).json({ success: false, code: '7231', message: expiryError });
    }
    const newExpiry = parseLocal(billExpiryDate);

    const bill = await Bill.findById(billId);
    if (!bill) {
      return res.status(404).json({ success: false, code: '7204', message: describeCode('7204') });
    }

    // paid or cancelled bills are final, use reuse for those
    if (bill.status !== 'APPROVED' || !bill.payment_control_number) {
      return res.status(400).json({
        success: false,
        code: '7333',
        message: `Only an approved bill with a control number can have its expiry changed (this bill is ${bill.status}).`
      });
    }

    // This API extends: the new date must be in the future and later than the current one.
    if (newExpiry <= new Date() || newExpiry <= new Date(bill.bill_expiry_date)) {
      return res.status(400).json({
        success: false,
        code: '7231',
        message: 'New expiry date must be in the future and later than the current expiry date'
      });
    }

    const actor = actorName(req);
    const response = await gepgClient.updateBill({
      billId,
      billExpiryDate: formatDateTime(newExpiry),
      updateReason: String(reason).trim(),
      billGeneratedBy: actor,
      billApprovedBy: actor
    });

    const ack = await recordSubmissionAck(billId, response);
    if (!ack.ok) {
      return res.status(422).json({
        ...ackFailureBody(ack, response),
        message: `GePG rejected the expiry change: ${ack.description || ack.code}`
      });
    }

    // keep the local expiry in step with GePG
    await Bill.updateExpiry(billId, billExpiryDate);

    res.json({ success: true, message: 'Bill expiry change submitted to GePG', ack, data: response });
  } catch (error) {
    console.error('Change bill expiry error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function validateBulkBill(bill, system) {
  const invalid = (message) => ({ code: '7242', message });

  if (!bill || typeof bill !== 'object') return invalid('Bill must be an object');
  if (!bill.billId) return invalid('Bill ID is required');
  if (!(Number(bill.billAmount) > 0)) return invalid('Bill amount must be a number greater than zero');
  const expiry = expiryProblem(bill.billExpiryDate);
  if (expiry) return { code: '7231', message: expiry };
  if (!bill.payerId) return invalid('Payer ID is required');
  if (!bill.payerName) return invalid('Payer name is required');
  if (!Array.isArray(bill.items) || bill.items.length === 0) return invalid('At least one bill item is required');
  if (bill.items.some(i => !(Number(i && i.billItemAmount) > 0))) {
    return invalid('Each bill item amount must be a number greater than zero');
  }
  const total = totalsProblem(bill) || payOptionProblem(bill) || currencyProblem(bill);
  if (total) return invalid(total);

  const submitted = [...new Set(bill.items.map(i => i && i.gfsCode).filter(Boolean))];
  if (system) {
    const problem = gfsProblem(system, await GfsCode.classifyFor(system.id, submitted));
    if (problem) return { code: '7223', message: problem };
  } else {
    const valid = submitted.length ? await GfsCode.findActiveCodesIn(submitted) : [];
    const unknown = submitted.filter(c => !valid.includes(c));
    if (unknown.length > 0) return { code: '7223', message: `Unknown or inactive GFS code(s): ${unknown.join(', ')}` };
  }

  return null;
}

const BULK_MAX_BILLS = 100;

async function bulkCreateAndSubmit(req, res) {
  const { bills } = req.body || {};

  if (!Array.isArray(bills) || bills.length === 0) {
    return res.status(400).json({ success: false, code: '7242', message: 'bills must be a non-empty array' });
  }
  if (bills.length > BULK_MAX_BILLS) {
    return res.status(400).json({ success: false, code: '7242', message: `A bulk request may contain at most ${BULK_MAX_BILLS} bills` });
  }

  const actor = actorName(req);
  const { system, origin } = caller.ownerFrom(req); // staff may pick one billing system for the whole file
  const results = [];

  for (const bill of bills) {
    const billId = bill && bill.billId;

    try {
      const problem = await validateBulkBill(bill, system);
      if (problem) {
        results.push({ billId, success: false, code: problem.code, message: problem.message });
        continue;
      }

      const prepared = caller.prepare(system, bill, actor, origin);
      if (prepared.error) {
        results.push({ billId, success: false, code: prepared.error.code, message: prepared.error.message });
        continue;
      }
      const gepgBillId = prepared.bill.billId;

      await Bill.create(prepared.bill, bill.items);

      const billData = await loadBillDataForSubmission(gepgBillId, actor);
      const response = await gepgClient.submitBill(billData);
      const ack = await recordSubmissionAck(gepgBillId, response);

      results.push(ack.ok
        ? { billId, success: true, code: ack.code, message: 'Submitted to GePG' }
        : { billId, success: false, code: ack.code, message: ack.description || 'GePG rejected the bill' });
    } catch (error) {
      console.error(`Bulk bill ${billId} error:`, error);
      // Duplicate local billId (UNIQUE) is the usual cause - report it plainly.
      const duplicate = error.code === 'ER_DUP_ENTRY';
      results.push({
        billId,
        success: false,
        code: duplicate ? '7226' : undefined,
        message: duplicate ? `${describeCode('7226')} (billId already exists)` : error.message
      });
    }
  }

  const succeeded = results.filter(r => r.success).length;
  res.status(200).json({
    success: succeeded === results.length,
    message: `${succeeded} of ${results.length} bills submitted to GePG`,
    summary: { total: results.length, succeeded, failed: results.length - succeeded },
    results
  });
}

async function getBills(req, res) {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const system = caller.systemOf(req);
    const result = await Bill.findAll(page, limit, {
      billingSystemId: system ? system.id : req.query.systemId,
      status: req.query.status,
      origin: req.query.origin,
      paymentControlNumber: req.query.controlNumber,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    });

    res.json({ success: true, data: result.data, pagination: result.pagination });
  } catch (error) {
    console.error('Get bills error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// the billing systems staff can pick when creating a bill on the dashboard
async function getSystemsForNewBill(req, res) {
  try {
    const systems = await BillingSystem.findAll();
    res.json({ success: true, data: systems.filter((x) => x.status === 'ACTIVE').map((x) => ({ id: x.id, code: x.code, name: x.name })) });
  } catch (error) {
    console.error('List billing systems error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// Staff give a bill created on the dashboard the billing system's real invoice number. A bill that is already
// the system's keeps its GePG id and gets a new reference; a bill with no system yet is handed to the one chosen.
async function setInvoiceReference(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, code: '7242', message: errors.array()[0].msg });

    const bill = await Bill.findById(req.params.billId);
    if (!bill) return res.status(404).json({ success: false, code: '7204', message: 'Bill not found' });
    if (bill.origin !== 'dashboard') {
      return res.status(400).json({ success: false, code: '7242', message: 'This bill came from a billing system, which owns its invoice number' });
    }

    const ref = String(req.body.externalRef).trim();
    if (ref.length > caller.MAX_REF_LENGTH) {
      return res.status(400).json({ success: false, code: '7242', message: `The invoice number can be at most ${caller.MAX_REF_LENGTH} characters` });
    }

    let systemId = bill.billing_system_id;
    const attaching = !systemId;
    if (attaching) {
      systemId = Number(req.body.billingSystemId);
      const system = systemId ? await BillingSystem.findById(systemId) : null;
      if (!system || system.status !== 'ACTIVE') {
        return res.status(400).json({ success: false, code: '7242', message: 'Choose the billing system this invoice belongs to' });
      }
    } else if (ref === bill.external_ref) {
      return res.json({ success: true, message: 'Invoice number unchanged', data: { billId: ref, gepgBillId: bill.bill_id } });
    }

    const clash = await Bill.findForSystem(systemId, ref);
    if (clash && clash.bill_id !== bill.bill_id) {
      return res.status(409).json({ success: false, code: '7226', message: `That billing system already has a bill with the reference ${ref} (${clash.bill_id})` });
    }

    const result = attaching ? await Bill.attachToSystem(bill.bill_id, systemId, ref) : await Bill.setExternalRef(bill.bill_id, ref);
    if (result.duplicate) {
      return res.status(409).json({ success: false, code: '7226', message: `That billing system already has a bill with the reference ${ref}` });
    }
    if (!result.success) {
      return res.status(409).json({ success: false, code: '7242', message: 'This bill was changed by someone else; reload it and try again' });
    }
    res.json({
      success: true,
      message: attaching ? 'The bill now belongs to the billing system, which is told about it and its payments' : 'Invoice number saved; the billing system is told',
      data: { billId: ref, gepgBillId: bill.bill_id }
    });
  } catch (error) {
    console.error('Set invoice reference error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// Send the control number to the payer again (the Send again button on the bill page)
async function notifyPayer(req, res) {
  try {
    const result = await payerNotify.sendControlNumber(req.bill.bill_id, { kind: 'manual', actor: actorName(req) });
    const ok = result.status === 'SENT';
    res.status(ok ? 200 : 422).json({ success: ok, message: ok ? 'SMS sent to the payer' : (result.error || 'Nothing was sent'), data: result });
  } catch (error) {
    console.error('Notify payer error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function getBillById(req, res) {
  try {
    const billId = req.bill.bill_id;
    const bill = await Bill.findById(billId);

    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill not found' });
    }

    const items = await BillItem.findByBillId(billId);
    const payments = await Payment.findByBillId(billId);

    const owner = bill.billing_system_id ? await BillingSystem.findById(bill.billing_system_id) : null;

    res.json({
      success: true,
      data: {
        ...bill,
        billing_system_code: owner ? owner.code : null,
        items,
        payments,
        payerMessages: await payerNotify.messagesFor(billId),
        payerSmsEnabled: payerNotify.enabled(),
        ...paymentSummary(bill, payments)
      }
    });
  } catch (error) {
    console.error('Get bill error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function getBillStatus(req, res) {
  try {
    const billId = req.bill.bill_id;
    const bill = await Bill.findById(billId);

    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill not found' });
    }

    const payments = await Payment.findByBillId(billId);

    res.json({
      success: true,
      data: {
        billId: bill.external_ref || bill.bill_id,
        gepgBillId: bill.bill_id,
        status: bill.status,
        paymentControlNumber: bill.payment_control_number,
        transactionStatus: bill.transaction_status,
        transactionStatusCode: bill.transaction_status_code,
        ...paymentSummary(bill, payments)
      }
    });
  } catch (error) {
    console.error('Get bill status error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

function paymentSummary(bill, payments) {
  const totalPaid = payments.reduce((sum, p) => sum + parseFloat(p.paid_amount || 0), 0);
  const billAmount = parseFloat(bill.bill_amount || 0);

  return {
    isPaid: bill.status === 'PAID',
    totalPaid,
    remainingAmount: Math.max(billAmount - totalPaid, 0)
  };
}

async function handleBillResponseWebhook(req, res) {
  const envelopeXML = typeof req.body === 'string' ? req.body : req.body.toString();
  let billResp;

  try {
    const verified = await gepgClient.verifyIncomingMessage(envelopeXML);
    billResp = verified.billSubRes;

    if (!billResp) {
      throw gepgError('Payload did not contain billSubRes', ACK.INVALID_DATA);
    }

    const billDtlList = xmlBuilder.toArray(billResp.BillDtls && billResp.BillDtls.BillDtl);

    for (const billDtl of billDtlList) {
      await Bill.applySubmissionResponse(billDtl.BillId, {
        paymentControlNumber: billDtl.BillCntrNum,
        transactionStatus: billResp.BillHdr.ResSts,
        transactionStatusCode: billDtl.BillStsCode,
        statusDescription: billDtl.BillStsDesc
      });
    }

    // text the payer their control number (when switched on); this never delays or fails the answer to GePG
    payerNotify.afterApproval(billDtlList.map((d) => d.BillId));

    const ackXML = gepgClient.signedAcknowledgement({
      ackId: gepgClient.generateReqId(),
      referenceId: billResp.BillHdr.ResId,
      statusCode: '7101',
      type: 'billSubResAck'
    });
    res.set('Content-Type', 'application/xml');
    res.send(ackXML);
  } catch (error) {
    console.error('Bill response webhook error:', error);
    const ackCode = ackCodeFor(error);
    if (ackCode === ACK.INVALID_SIGNATURE || ackCode === ACK.SIGNATURE_CONFIG) {
      console.warn(`Rejected inbound GePG message (${ackCode}): ${error.message}`);
    }
    const ackXML = gepgClient.signedAcknowledgement({
      ackId: gepgClient.generateReqId(),
      referenceId: billResp && billResp.BillHdr ? billResp.BillHdr.ResId : '',
      statusCode: ackCode,
      type: 'billSubResAck'
    });
    res.set('Content-Type', 'application/xml');
    res.status(httpStatusFor(ackCode)).send(ackXML);
  }
}

module.exports = {
  createBill,
  submitBill: withBill(submitBill),
  createAndSubmit,
  cancelBill: withBill(cancelBill),
  reuseBill,
  changeBillExpiry: withBill(changeBillExpiry),
  bulkCreateAndSubmit,
  getBills,
  getSystemsForNewBill,
  setInvoiceReference,
  notifyPayer: withBill(notifyPayer),
  getBillById: withBill(getBillById),
  getBillStatus: withBill(getBillStatus),
  handleBillResponseWebhook
};
