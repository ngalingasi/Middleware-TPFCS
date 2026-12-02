// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Reports controller: view a report, or download it as CSV, Excel or PDF
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const reports = require('../services/reportService');
const { FORMATS } = require('../utils/exporters');

const fail = (res, error) => {
  const status = error.status || 500;
  if (status >= 500) console.error('Report error:', error);
  res.status(status).json({ success: false, message: error.message });
};

// what the Reports page needs to draw its filters
async function catalog(req, res) {
  try {
    const [systems] = await db.query("SELECT id, code, name FROM billing_systems WHERE status = 'ACTIVE' ORDER BY code");
    res.json({ success: true, data: { reports: reports.CATALOG, groups: reports.GROUPS, systems } });
  } catch (error) {
    fail(res, error);
  }
}

const safeName = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function run(req, res) {
  try {
    const report = await reports.run(req.params.id, req.query);
    const format = FORMATS[req.query.format];
    if (!format) return res.json({ success: true, data: report });
    const stamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': format.type,
      'Content-Disposition': `attachment; filename="${safeName(report.title)}-${stamp}.${format.ext}"`,
      'Cache-Control': 'no-store'
    });
    res.send(format.make(report));
  } catch (error) {
    fail(res, error);
  }
}

// the figures behind the dashboard charts: last 30 days, by channel, top revenue codes, unpaid by age
async function summary(req, res) {
  try {
    const [daily, channels, codes, ageing] = await Promise.all([
      reports.run('collections', { groupBy: 'day' }),
      reports.run('collections', { groupBy: 'psp' }),
      reports.run('collections', { groupBy: 'gfs' }),
      reports.run('ageing', {})
    ]);
    res.json({
      success: true,
      data: {
        daily: daily.rows,
        channels: channels.rows.slice(0, 8),
        codes: codes.rows.slice(0, 8),
        ageing: ageing.rows,
        from: reports.addDays(new Date().toISOString().slice(0, 10), -29)
      }
    });
  } catch (error) {
    fail(res, error);
  }
}

module.exports = { catalog, run, summary };
