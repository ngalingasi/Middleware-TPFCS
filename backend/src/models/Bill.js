// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill model
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const settings = require('../services/settingsService');
const events = require('../services/eventService');

// all database access for the bills table
class Bill {
  // Create a bill + its items in a single transaction
  async create(billData, items = []) {
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      await connection.query(
        `INSERT INTO bills (
          bill_id, sub_sp_code, sp_sys_id, bill_amount, misc_amount,
          bill_expiry_date, payer_id, payer_name, payer_cell_num,
          payer_email, bill_description, currency, bill_equiv_amount,
          reminder_flag, bill_pay_option,
          cust_tin, cust_id_typ, cust_accnt, coll_cent_code, min_pay_amt,
          exch_rate, pay_plan, pay_lim_typ, pay_lim_amt, coll_psp,
          generated_by, billing_system_id, external_ref, origin, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
        [
          billData.billId,
          billData.subSpCode,
          billData.spSysId,
          billData.billAmount,
          billData.miscAmount || 0,
          billData.billExpiryDate,
          billData.payerId,
          billData.payerName,
          billData.payerCellNumber,
          billData.payerEmail,
          billData.billDescription,
          billData.currency || 'TZS',
          billData.billEquivAmount,
          billData.reminderFlag !== false,
          billData.billPayOption || 1,
          billData.custTin || null,
          billData.custIdTyp || null,
          billData.custAccnt || null,
          billData.collCentCode || settings.get('gepg_coll_cent_code') || null,
          billData.minPayAmt != null ? billData.minPayAmt : null,
          billData.exchRate != null ? billData.exchRate : null,
          billData.payPlan || null,
          billData.payLimTyp || null,
          billData.payLimAmt != null ? billData.payLimAmt : null,
          billData.collPsp || null,
          billData.generatedBy || null,
          billData.billingSystemId || null,
          billData.externalRef || null,
          billData.origin || 'api'
        ]
      );

      if (items.length > 0) {
        const itemValues = items.map(item => [
          billData.billId,
          item.billItemRef,
          item.useItemRefOnPay || 'N',
          item.billItemAmount,
          item.billItemEquivAmount,
          item.billItemMiscAmount || 0,
          item.gfsCode,
          item.refBillId || billData.billId,
          item.collSp || null
        ]);

        await connection.query(
          `INSERT INTO bill_items (
            bill_id, bill_item_ref, use_item_ref_on_pay, bill_item_amount,
            bill_item_equiv_amount, bill_item_misc_amount, gfs_code,
            ref_bill_id, coll_sp
          ) VALUES ?`,
          [itemValues]
        );
      }

      await connection.commit();
      return { success: true, billId: billData.billId };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  async findById(billId) {
    const [rows] = await db.query('SELECT * FROM bills WHERE bill_id = ?', [billId]);
    return rows.length > 0 ? rows[0] : null;
  }

  // Staff replace the generated reference of a dashboard bill with the billing system's real invoice number.
  // The GePG bill id never changes; only the id the billing system knows the bill by does.
  async setExternalRef(billId, externalRef) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query('SELECT * FROM bills WHERE bill_id = ? FOR UPDATE', [billId]);
      const before = rows[0];
      await connection.query('UPDATE bills SET external_ref = ? WHERE bill_id = ?', [externalRef, billId]);
      const [after] = await connection.query('SELECT * FROM bills WHERE bill_id = ?', [billId]);
      await events.emit(connection, after[0], 'bill.reference_changed', { previousBillId: before.external_ref || before.bill_id });
      await connection.commit();
      return { success: true };
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') return { success: false, duplicate: true };
      throw error;
    } finally {
      connection.release();
    }
  }

  // A bill staff made on the dashboard without a billing system is handed to one later, with that system's invoice number.
  // GePG's bill id stays as it is. The system is then told everything it missed: the bill, and each payment already made.
  async attachToSystem(billId, systemId, externalRef) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query('SELECT * FROM bills WHERE bill_id = ? FOR UPDATE', [billId]);
      if (!rows[0] || rows[0].billing_system_id) {
        await connection.rollback();
        return { success: false, notAttachable: true };
      }
      await connection.query('UPDATE bills SET billing_system_id = ?, external_ref = ? WHERE bill_id = ?', [systemId, externalRef, billId]);
      const [after] = await connection.query('SELECT * FROM bills WHERE bill_id = ?', [billId]);
      const bill = after[0];

      if (bill.payment_control_number) {
        await events.emit(connection, bill, 'bill.approved');
        const [payments] = await connection.query('SELECT * FROM payments WHERE bill_id = ? ORDER BY id', [billId]);
        const totals = await events.totalsFor(connection, bill);
        for (const p of payments) {
          await events.emit(connection, bill, 'payment.received', { payment: events.paymentBlock(p), totals, source: 'attach' });
        }
        if (bill.status === 'PAID') await events.emit(connection, bill, 'bill.paid', { totals });
      }
      await connection.commit();
      return { success: true };
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') return { success: false, duplicate: true };
      throw error;
    } finally {
      connection.release();
    }
  }

  // fills in the customer account of an older bill saved without one, so it stays the same on every resubmission
  async setCustomerAccountIfMissing(billId, custAccnt) {
    await db.query("UPDATE bills SET cust_accnt = ? WHERE bill_id = ? AND (cust_accnt IS NULL OR cust_accnt = '')", [custAccnt, billId]);
  }

  // Bills eligible for cancellation per GePG rules (not already paid/cancelled)
  async findCancellable(billId) {
    const [rows] = await db.query(
      `SELECT * FROM bills WHERE bill_id = ? AND status IN ('PENDING', 'APPROVED')`,
      [billId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  async findAll(page = 1, limit = 20, filters = {}) {
    const offset = (page - 1) * limit;
    const whereClause = [];
    const params = [];

    if (filters.billingSystemId) {
      whereClause.push('b.billing_system_id = ?');
      params.push(filters.billingSystemId);
    }
    if (filters.status) {
      whereClause.push('b.status = ?');
      params.push(filters.status);
    }
    if (filters.origin === 'api' || filters.origin === 'dashboard') {
      whereClause.push('b.origin = ?');
      params.push(filters.origin);
    }
    if (filters.paymentControlNumber) {
      whereClause.push('b.payment_control_number = ?');
      params.push(filters.paymentControlNumber);
    }
    if (filters.startDate && filters.endDate) {
      whereClause.push('DATE(b.created_at) BETWEEN ? AND ?');
      params.push(filters.startDate, filters.endDate);
    }

    const where = whereClause.length > 0 ? `WHERE ${whereClause.join(' AND ')}` : '';

    const [countResult] = await db.query(`SELECT COUNT(*) as total FROM bills b ${where}`, params);
    const [bills] = await db.query(
      `SELECT
        b.*,
        s.code AS billing_system_code,
        s.name AS billing_system_name,
        (SELECT COUNT(*) FROM bill_items WHERE bill_id = b.bill_id) as item_count
       FROM bills b
       LEFT JOIN billing_systems s ON s.id = b.billing_system_id
       ${where}
       ORDER BY b.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return {
      data: bills,
      pagination: {
        page,
        limit,
        total: countResult[0].total,
        pages: Math.ceil(countResult[0].total / limit)
      }
    };
  }

  // Called after GePG's immediate acknowledgement (billSubReqAck) to the submit call
  async markSubmitted(billId, ackStatusCode, ackDescription = null) {
    await db.query(
      'UPDATE bills SET transaction_status_code = ?, transaction_status_desc = ? WHERE bill_id = ?',
      [ackStatusCode, ackDescription ? String(ackDescription).slice(0, 500) : null, billId]
    );
  }

  async markSubmissionFailed(billId, errorMessage) {
    await db.query(
      'UPDATE bills SET status = ?, transaction_status_code = ?, transaction_status_desc = NULL WHERE bill_id = ?',
      // column is VARCHAR(50); a longer message would fail the UPDATE itself
      ['REJECTED', String(errorMessage).slice(0, 50), billId]
    );
  }

  async applySubmissionResponse(billId, { paymentControlNumber, transactionStatus, transactionStatusCode, statusDescription }) {
    // GePG sends BillCntrNum=0 for a failed bill, don't overwrite a stored number with it
    const hasControlNumber = paymentControlNumber && String(paymentControlNumber) !== '0';

    // Per-bill status code decides the outcome, falling back to the header ResSts when absent
    const isDuplicateWithControlNumber = String(transactionStatusCode) === '7226' && hasControlNumber;
    const succeeded = transactionStatusCode
      ? String(transactionStatusCode) === '7101' || String(transactionStatusCode) === '7334' || isDuplicateWithControlNumber
      : transactionStatus === 'GS';

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const [found] = await connection.query('SELECT * FROM bills WHERE bill_id = ? FOR UPDATE', [billId]);
      const before = found[0];
      if (!before) {
        await connection.rollback();
        return null;
      }

      await connection.query(
        `UPDATE bills SET
          payment_control_number = CASE WHEN ? THEN ? ELSE payment_control_number END,
          status = CASE
            WHEN status IN ('PAID', 'CANCELLED') THEN status
            WHEN ? = 'APPROVED' THEN 'APPROVED'
            WHEN status = 'APPROVED' AND payment_control_number IS NOT NULL THEN status
            ELSE 'REJECTED'
          END,
          transaction_status = ?,
          transaction_status_code = ?,
          transaction_status_desc = ?
        WHERE bill_id = ?`,
        [
          hasControlNumber ? 1 : 0,
          hasControlNumber ? String(paymentControlNumber) : null,
          succeeded ? 'APPROVED' : 'REJECTED',
          succeeded ? 'GS' : 'GF',
          transactionStatusCode,
          statusDescription ? String(statusDescription).slice(0, 500) : null,
          billId
        ]
      );

      const [updated] = await connection.query('SELECT * FROM bills WHERE bill_id = ?', [billId]);
      const after = updated[0];

      // tell the owning billing system, but only when the status really changed (GePG may repeat a response)
      if (before.status !== after.status) {
        if (after.status === 'APPROVED') {
          await events.emit(connection, after, 'bill.approved');
        } else if (after.status === 'REJECTED') {
          await events.emit(connection, after, 'bill.rejected', {
            reason: { code: String(transactionStatusCode || ''), description: statusDescription || '' }
          });
        }
      }

      await connection.commit();
      return after;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // status of many of a system's bills at once, by its own references
  async statusSummaries(systemId, refs) {
    const [rows] = await db.query(
      `SELECT b.bill_id, b.external_ref, b.status, b.payment_control_number, b.bill_amount, b.currency,
              b.bill_expiry_date, COALESCE(SUM(p.paid_amount), 0) AS total_paid
       FROM bills b LEFT JOIN payments p ON p.bill_id = b.bill_id
       WHERE b.billing_system_id = ? AND (b.external_ref IN (?) OR b.bill_id IN (?))
       GROUP BY b.id`,
      [systemId, refs, refs]
    );
    return rows;
  }

  // the owner's own reference or the GePG bill id both find it, but only among that system's bills
  async findForSystem(systemId, ref) {
    const [rows] = await db.query(
      'SELECT * FROM bills WHERE billing_system_id = ? AND (external_ref = ? OR bill_id = ?) LIMIT 1',
      [systemId, ref, ref]
    );
    return rows[0] || null;
  }

  async findByControlNumber(controlNumber) {
    const [rows] = await db.query(
      'SELECT * FROM bills WHERE payment_control_number = ? ORDER BY id DESC LIMIT 1',
      [String(controlNumber)]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  async updateExpiry(billId, billExpiryDate) {
    await db.query('UPDATE bills SET bill_expiry_date = ? WHERE bill_id = ?', [billExpiryDate, billId]);
  }

  async markRejectedByAck(billId, ackStatusCode) {
    await db.query(
      `UPDATE bills SET status = 'REJECTED', transaction_status_code = ? WHERE bill_id = ? AND status = 'PENDING'`,
      [String(ackStatusCode).slice(0, 50), billId]
    );
  }

  async markCancelled(billId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [found] = await connection.query('SELECT * FROM bills WHERE bill_id = ? FOR UPDATE', [billId]);
      const before = found[0];
      if (!before) {
        await connection.rollback();
        return;
      }

      await connection.query('UPDATE bills SET status = ? WHERE bill_id = ?', ['CANCELLED', billId]);
      if (before.status !== 'CANCELLED') {
        await events.emit(connection, { ...before, status: 'CANCELLED' }, 'bill.cancelled');
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // approved bills past their expiry date become EXPIRED, once, and the owner is told
  async expireDue() {
    const [due] = await db.query(`SELECT bill_id FROM bills WHERE status = 'APPROVED' AND bill_expiry_date < NOW() LIMIT 200`);
    let expired = 0;

    for (const { bill_id: billId } of due) {
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const [found] = await connection.query(
          `SELECT * FROM bills WHERE bill_id = ? AND status = 'APPROVED' AND bill_expiry_date < NOW() FOR UPDATE`,
          [billId]
        );
        const bill = found[0];
        if (bill) {
          await connection.query(`UPDATE bills SET status = 'EXPIRED' WHERE bill_id = ?`, [billId]);
          const expiredBill = { ...bill, status: 'EXPIRED' };
          await events.emit(connection, expiredBill, 'bill.expired', { totals: await events.totalsFor(connection, expiredBill) });
          expired++;
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        console.error(`Could not expire bill ${billId}:`, error.message);
      } finally {
        connection.release();
      }
    }
    return expired;
  }

  async markPaid(billId) {
    await db.query('UPDATE bills SET status = ? WHERE bill_id = ?', ['PAID', billId]);
  }
}

module.exports = new Bill();
