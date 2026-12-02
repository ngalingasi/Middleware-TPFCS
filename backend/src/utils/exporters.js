// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Turns a report into a CSV, Excel (.xlsx) or PDF file, with no outside libraries
// └──────────────────────────────────────────────────────────────────────────┘

const zlib = require('zlib');

// A report is { title, subtitle, generatedAt, columns: [{ key, label, type }], rows: [{...}], totals: {...} | null }
// where type is 'text' | 'int' | 'money' | 'date' | 'datetime'.

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const isNumber = (c) => c.type === 'int' || c.type === 'money';

// a cell that starts with = + - @ is read as a formula by Excel; a payer named "=HYPERLINK(...)" must stay text
function safeText(value) {
  const s = value === undefined || value === null ? '' : String(value);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function plain(value, column) {
  if (value === undefined || value === null) return '';
  if (isNumber(column)) return Number.isFinite(Number(value)) ? Number(value) : '';
  if (value instanceof Date) return column.type === 'date' ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}` : stamp(value);
  return String(value);
}

// ---------------------------------------------------------------------------
// CSV: opens in Excel (the byte order mark makes it read UTF-8 names correctly)
// ---------------------------------------------------------------------------

function toCsv(report) {
  const esc = (v) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [report.columns.map((c) => esc(c.label)).join(',')];
  for (const row of report.rows) {
    lines.push(report.columns.map((c) => esc(isNumber(c) ? plain(row[c.key], c) : safeText(plain(row[c.key], c)))).join(','));
  }
  if (report.totals) {
    lines.push(report.columns.map((c, i) => esc(c.key in report.totals ? (isNumber(c) ? plain(report.totals[c.key], c) : safeText(report.totals[c.key])) : (i === 0 ? 'Total' : ''))).join(','));
  }
  return Buffer.from(`﻿${lines.join('\r\n')}\r\n`, 'utf8');
}

// ---------------------------------------------------------------------------
// XLSX: a zip of a few XML files
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8');
    const packed = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12); // 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, packed);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}

const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i) => { let n = i + 1; let s = ''; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };

// styles: 0 plain, 1 title, 2 header, 3 money, 4 integer, 5 bold text, 6 bold money, 7 bold integer
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function toXlsx(report) {
  const rows = [];
  const text = (r, c, value, style = 0) => `<c r="${colName(c)}${r}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  const number = (r, c, value, style) => `<c r="${colName(c)}${r}" s="${style}"><v>${value}</v></c>`;
  let r = 1;
  rows.push(`<row r="${r}">${text(r, 0, report.title, 1)}</row>`); r++;
  if (report.subtitle) { rows.push(`<row r="${r}">${text(r, 0, report.subtitle)}</row>`); r++; }
  rows.push(`<row r="${r}">${text(r, 0, `Made ${stamp(report.generatedAt || new Date())}`)}</row>`); r += 2;
  const headerRow = r;
  rows.push(`<row r="${r}">${report.columns.map((c, i) => text(r, i, c.label, 2)).join('')}</row>`); r++;
  const widths = report.columns.map((c) => Math.max(String(c.label).length, 8));
  for (const row of report.rows) {
    const cells = report.columns.map((c, i) => {
      const v = plain(row[c.key], c);
      const len = String(v).length + (c.type === 'money' ? 3 : 0);
      if (len > widths[i]) widths[i] = len;
      if (isNumber(c) && v !== '') return number(r, i, v, c.type === 'money' ? 3 : 4);
      return v === '' ? '' : text(r, i, safeText(v));
    }).join('');
    rows.push(`<row r="${r}">${cells}</row>`); r++;
  }
  if (report.totals) {
    const cells = report.columns.map((c, i) => {
      if (c.key in report.totals) {
        const v = plain(report.totals[c.key], c);
        return isNumber(c) && v !== '' ? number(r, i, v, c.type === 'money' ? 6 : 7) : text(r, i, v, 5);
      }
      return i === 0 ? text(r, i, 'Total', 5) : '';
    }).join('');
    rows.push(`<row r="${r}">${cells}</row>`); r++;
  }
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(w + 2, 60)}" customWidth="1"/>`).join('');
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;

  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(String(report.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report')}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ['xl/worksheets/sheet1.xml', sheet]
  ]);
}

// ---------------------------------------------------------------------------
// PDF: A4 landscape, a table that continues on new pages, built from PDF's own Helvetica
// ---------------------------------------------------------------------------

const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 36;
const FONT = 8;
const ROW_H = 14;
const AVG_CHAR = FONT * 0.52; // Helvetica's average character width, close enough to fit text in a cell

// PDF's standard fonts hold Latin-1 only; anything else becomes ?
const pdfText = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/[^\x20-\x7e\xa0-\xff]/g, '?')
  .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function toPdf(report) {
  const columns = report.columns;
  const usable = PAGE_W - 2 * MARGIN;

  // column widths from the longest text in each, squeezed to the page
  const want = columns.map((c) => {
    let longest = String(c.label).length;
    for (const row of report.rows.slice(0, 300)) {
      const v = plain(row[c.key], c);
      const len = isNumber(c) && v !== '' ? Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }).length : String(v).length;
      if (len > longest) longest = len;
    }
    return Math.min(Math.max(longest, 6), 40) * AVG_CHAR + 10;
  });
  const total = want.reduce((a, b) => a + b, 0);
  const widths = want.map((w) => (w / total) * usable);
  const xs = widths.reduce((acc, w, i) => { acc.push(i === 0 ? MARGIN : acc[i - 1] + widths[i - 1]); return acc; }, []);

  const cell = (c, value, width, header = false) => {
    let s = !header && isNumber(c) && value !== '' ? Number(value).toLocaleString('en-US', { minimumFractionDigits: c.type === 'money' ? 2 : 0, maximumFractionDigits: 2 }) : String(value);
    const fit = Math.max(Math.floor((width - 8) / AVG_CHAR), 3);
    if (s.length > fit) s = `${s.slice(0, fit - 1)}...`;
    return s;
  };

  const bodyRows = report.rows.map((row) => columns.map((c) => plain(row[c.key], c)));
  if (report.totals) bodyRows.push(columns.map((c, i) => (c.key in report.totals ? plain(report.totals[c.key], c) : i === 0 ? 'Total' : '')));

  const firstTop = PAGE_H - MARGIN - 64;
  const otherTop = PAGE_H - MARGIN - 8;
  const perFirst = Math.max(Math.floor((firstTop - MARGIN - 14) / ROW_H) - 1, 1);
  const perOther = Math.max(Math.floor((otherTop - MARGIN - 14) / ROW_H) - 1, 1);

  const pages = [];
  let index = 0;
  do {
    const first = pages.length === 0;
    const take = first ? perFirst : perOther;
    pages.push(bodyRows.slice(index, index + take));
    index += take;
  } while (index < bodyRows.length);

  const drawRow = (out, y, values, { bold = false, fill = null, header = false } = {}) => {
    if (fill) out.push(`${fill} rg ${MARGIN} ${y - 4} ${usable} ${ROW_H} re f 0 g`);
    values.forEach((value, i) => {
      const c = columns[i];
      const s = cell(c, value, widths[i], header);
      const w = s.length * AVG_CHAR;
      const x = isNumber(c) ? xs[i] + widths[i] - 4 - w : xs[i] + 4;
      out.push(`BT /${bold ? 'F2' : 'F1'} ${FONT} Tf ${x.toFixed(1)} ${y} Td (${pdfText(s)}) Tj ET`);
    });
  };

  const streams = pages.map((rows, p) => {
    const out = [];
    let y;
    if (p === 0) {
      out.push(`BT /F2 15 Tf ${MARGIN} ${PAGE_H - MARGIN - 12} Td (${pdfText(report.title)}) Tj ET`);
      if (report.subtitle) out.push(`BT /F1 9 Tf ${MARGIN} ${PAGE_H - MARGIN - 28} Td (${pdfText(report.subtitle)}) Tj ET`);
      out.push(`BT /F1 8 Tf ${MARGIN} ${PAGE_H - MARGIN - 41} Td (${pdfText(`Made ${stamp(report.generatedAt || new Date())}`)}) Tj ET`);
      y = firstTop;
    } else {
      y = otherTop;
    }
    drawRow(out, y, columns.map((c) => c.label), { bold: true, fill: '0.9 0.91 0.92', header: true });
    y -= ROW_H;
    rows.forEach((values, i) => {
      const isTotal = report.totals && p === pages.length - 1 && i === rows.length - 1;
      drawRow(out, y, values, { bold: !!isTotal, fill: !isTotal && i % 2 ? '0.97 0.97 0.98' : null });
      y -= ROW_H;
    });
    out.push(`BT /F1 8 Tf ${PAGE_W / 2 - 20} ${MARGIN - 18} Td (${pdfText(`Page ${p + 1} of ${pages.length}`)}) Tj ET`);
    return out.join('\n');
  });

  // objects: 1 catalog, 2 pages, 3 and 4 fonts, then a page and its content for each page
  const objects = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  const kids = [];
  streams.forEach((stream, i) => {
    const pageNo = 5 + i * 2;
    kids.push(`${pageNo} 0 R`);
    objects[pageNo] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageNo + 1} 0 R >>`;
    objects[pageNo + 1] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;

  const chunks = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const offsets = [];
  let length = chunks[0].length;
  for (let n = 1; n < objects.length; n++) {
    offsets[n] = length;
    const buf = Buffer.from(`${n} 0 obj\n${objects[n]}\nendobj\n`, 'latin1');
    chunks.push(buf);
    length += buf.length;
  }
  const xref = [`xref\n0 ${objects.length}\n0000000000 65535 f \n`];
  for (let n = 1; n < objects.length; n++) xref.push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  xref.push(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`);
  chunks.push(Buffer.from(xref.join(''), 'latin1'));
  return Buffer.concat(chunks);
}

const FORMATS = {
  csv: { make: toCsv, type: 'text/csv; charset=utf-8', ext: 'csv' },
  xlsx: { make: toXlsx, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' },
  pdf: { make: toPdf, type: 'application/pdf', ext: 'pdf' }
};

module.exports = { toCsv, toXlsx, toPdf, FORMATS, crc32 };
