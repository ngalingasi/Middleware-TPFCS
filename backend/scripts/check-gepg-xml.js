// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 27/11/2026
// │ Checks that every request we send GePG has exactly the tags of the v5 document, in its order
// └──────────────────────────────────────────────────────────────────────────┘

// GePG (Nov 2026): "tag zote ni mandatory ... kwa mpangilio ule ule" - every tag in the
// document's sample must be sent, in the same order; only values may be empty.
// The lists below are the samples of BillAndPaymentInformationPostingAPIv5.0.pdf:
// 4.2.2.1 normal bill, 4.3.2.1 reuse, 4.4.2.1 change, 4.5.2 cancellation, 7.2 reconciliation.
const xmlBuilder = require('../src/utils/xmlBuilder');

const HEADER = ['BillHdr', 'ReqId', 'SpGrpCode', 'SysCode', 'BillTyp', 'PayTyp', 'GrpBillId'];
// the reuse request has one more header tag than the document shows: GePG told us <CustCntrNum> goes after GrpBillId (14 Dec 2026)
const REUSE_HEADER = [...HEADER, 'CustCntrNum'];
const CUSTOMER_AND_AMOUNTS = ['BillId', 'SpCode', 'CollCentCode', 'BillDesc', 'CustTin', 'CustId', 'CustIdTyp', 'CustAccnt', 'CustName',
  'CustCellNum', 'CustEmail', 'BillGenDt', 'BillExprDt', 'BillGenBy', 'BillApprBy', 'BillAmt', 'BillEqvAmt', 'MinPayAmt', 'Ccy',
  'ExchRate', 'BillPayOpt', 'PayPlan', 'PayLimTyp', 'PayLimAmt', 'CollPsp'];
const ITEMS = ['BillItems', 'BillItem', 'RefBillId', 'SubSpCode', 'GfsCode', 'BillItemRef', 'UseItemRefOnPay', 'BillItemAmt', 'BillItemEqvAmt', 'CollSp'];

const EXPECTED = {
  'normal bill (4.2.2.1)': ['billSubReq', ...HEADER, 'BillDtls', 'BillDtl', ...CUSTOMER_AND_AMOUNTS, ...ITEMS],
  'reuse (4.3.2.1)': ['billSubReq', ...REUSE_HEADER, 'BillDtls', 'BillDtl', ...CUSTOMER_AND_AMOUNTS, 'BillCntrNum', 'ReuseReasn', ...ITEMS],
  'change (4.4.2.1)': ['billSubReq', ...HEADER, 'BillDtls', 'BillDtl', 'BillId', 'SpCode', 'BillExprDt', 'BillGenBy', 'BillApprBy', 'UpdateReasn'],
  'cancellation (4.5.2)': ['billCanclReq', 'ReqId', 'SpGrpCode', 'SysCode', 'BillTyp', 'GrpBillId', 'CanclGenBy', 'CanclApprBy', 'CanclReasn'],
  'reconciliation (7.2)': ['sucSpPmtReq', 'ReqId', 'SpGrpCode', 'SysCode', 'TrxDt', 'Rsv1', 'Rsv2', 'Rsv3']
};

// the smallest bill a caller can send: every optional value empty, so a dropped empty tag shows
const minimal = {
  billId: 'B1', spCode: 'SP1', sysCode: 'S1', reqId: 'R1', billAmount: 1, billEquivAmount: 1, payerId: 'P', payerName: 'N',
  items: [{ billItemRef: 'I1', billItemAmount: 1, billItemEquivAmount: 1, gfsCode: '140101' }]
};

const BUILT = {
  'normal bill (4.2.2.1)': xmlBuilder.buildBillSubmissionRequest(minimal),
  'reuse (4.3.2.1)': xmlBuilder.buildBillSubmissionRequest({ ...minimal, paymentControlNumber: '991000000001', reuseReason: 'r' }),
  'change (4.4.2.1)': xmlBuilder.buildBillChangeRequest({ billId: 'B1', spCode: 'SP1', sysCode: 'S1', reqId: 'R1', billExpiryDate: '2027-01-01T00:00:00' }),
  'cancellation (4.5.2)': xmlBuilder.buildBillCancellationRequest({ billId: 'B1', spCode: 'SP1', sysCode: 'S1', reqId: 'R1', cancellationReason: 'x' }),
  'reconciliation (7.2)': xmlBuilder.buildReconciliationRequest({ reqId: 'R1', spCode: 'SP1', sysCode: 'S1', transactionDate: '2026-01-01' })
};

const tagsOf = (xml) => [...xml.matchAll(/<([A-Za-z][A-Za-z0-9]*)(\/)?>/g)].map((m) => m[1]);

let failed = 0;
for (const [name, expected] of Object.entries(EXPECTED)) {
  const actual = tagsOf(BUILT[name]);
  const same = actual.length === expected.length && actual.every((t, i) => t === expected[i]);
  if (same) {
    console.log(`ok    ${name}: ${expected.length} tags, same order as the document`);
  } else {
    failed += 1;
    const at = actual.findIndex((t, i) => t !== expected[i]);
    console.log(`FAIL  ${name}: differs at position ${at + 1}: expected ${expected[at] || '(end)'}, built ${actual[at] || '(end)'}`);
    console.log(`      missing: ${expected.filter((t) => !actual.includes(t)).join(', ') || '-'}; extra: ${actual.filter((t) => !expected.includes(t)).join(', ') || '-'}`);
  }
}
// empty values are written one way only, <Tag/>, the form of every request GePG has accepted the layout of
if (/<([A-Za-z][A-Za-z0-9]*)><\/\1>/.test(Object.values(BUILT).join(''))) {
  failed += 1;
  console.log('FAIL  an empty value is written <Tag></Tag>; write it <Tag/> like the rest');
} else {
  console.log('ok    empty values written <Tag/>');
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll GePG request layouts match the v5 document');
process.exit(failed ? 1 : 0);
