// קריאה וכתיבה של קובצי אקסל (xlsx) בלי ספרייה חיצונית, כך שהאפליקציה נשארת קלה ועובדת בלי קליטה.
// גיליון = { name, rows: [[ערך, ...], ...] }. ערך: מחרוזת, מספר, או { date: 'YYYY-MM-DD' } לתאריך.
'use strict';

const XLSX_MINI = (() => {
  const enc = new TextEncoder();
  const xesc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

  // ---------- תאריכים: אקסל סופר ימים מ-30/12/1899
  const EPOCH = Date.UTC(1899, 11, 30);
  const toSerial = isoDate => (Date.UTC(+isoDate.slice(0, 4), +isoDate.slice(5, 7) - 1, +isoDate.slice(8, 10)) - EPOCH) / 864e5;
  const fromSerial = n => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);

  // ---------- CRC32 ו-ZIP (בלי דחיסה: הקבצים קטנים ואקסל פותח אותם בלי בעיה)
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  function zip(files) {
    const parts = [], central = [];
    let off = 0;
    for (const [name, text] of files) {
      const nm = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
      head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
      head.setUint16(12, 0x21, true); head.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(head.buffer), nm, data);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
      cd.setUint16(14, 0x21, true); cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
      cd.setUint16(28, nm.length, true); cd.setUint32(42, off, true);
      central.push(new Uint8Array(cd.buffer), nm);
      off += 30 + nm.length + data.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  async function unzip(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf), dec = new TextDecoder();
    let e = u.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip');
    const count = v.getUint16(e + 10, true);
    let p = v.getUint32(e + 16, true);
    const out = {};
    for (let i = 0; i < count; i++) {
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
      const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
      const lho = v.getUint32(p + 42, true), name = dec.decode(u.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      if (!/\.(xml|rels)$/i.test(name)) continue;
      const start = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true);
      const raw = u.subarray(start, start + csize);
      if (method === 0) out[name] = dec.decode(raw);
      else if (method === 8) out[name] = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    return out;
  }

  // ---------- כתיבה
  const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

  function sheetXml(rows) {
    const width = Math.max(1, ...rows.map(r => r.length));
    const lens = Array.from({ length: width }, (_, c) => Math.min(40, Math.max(8, ...rows.map(r => String(r[c]?.date ? '00/00/0000' : r[c] ?? '').length + 2))));
    const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      const ref = colName(ci) + (ri + 1);
      if (v === '' || v == null) return '';
      if (v.date) return `<c r="${ref}" s="1"><v>${toSerial(v.date)}</v></c>`;
      if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${ri === 0 ? ' s="2"' : ''}><v>${v}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="2"' : ''}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>
<cols>${lens.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData></worksheet>`;
  }

  function write(sheets) {
    const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const files = [
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><bookViews><workbookView/></bookViews><sheets>
${sheets.map((s, i) => `<sheet name="${xesc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
<Relationship Id="rId${sheets.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows)]),
    ];
    return zip(files);
  }

  // ---------- קריאה
  const xml = t => new DOMParser().parseFromString(t, 'application/xml');
  const kids = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  const colIndex = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const textOf = el => kids(el, 't').map(t => t.textContent).join('');

  async function read(buf) {
    const f = await unzip(buf);
    const shared = f['xl/sharedStrings.xml'] ? kids(xml(f['xl/sharedStrings.xml']), 'si').map(textOf) : [];
    // סגנונות של תאריך: לפי מספר הפורמט (14-22 מובנים) או פורמט שיש בו d/m/y
    const dateStyles = new Set();
    if (f['xl/styles.xml']) {
      const st = xml(f['xl/styles.xml']), custom = {};
      for (const n of kids(st, 'numFmt')) custom[n.getAttribute('numFmtId')] = n.getAttribute('formatCode') || '';
      const xfs = kids(st, 'cellXfs')[0];
      if (xfs) kids(xfs, 'xf').forEach((x, i) => {
        const id = +x.getAttribute('numFmtId');
        if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dy]/i.test((custom[id] || '').replace(/\[[^\]]*\]|"[^"]*"/g, ''))) dateStyles.add(i);
      });
    }
    const rels = {};
    for (const r of kids(xml(f['xl/_rels/workbook.xml.rels'] || '<x/>'), 'Relationship')) rels[r.getAttribute('Id')] = r.getAttribute('Target');
    const out = [];
    for (const s of kids(xml(f['xl/workbook.xml']), 'sheet')) {
      const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let path = (rels[rid] || '').replace(/^\//, '');
      if (!path.startsWith('xl/')) path = 'xl/' + path;
      if (!f[path]) continue;
      const rows = [];
      for (const row of kids(xml(f[path]), 'row')) {
        const r = [];
        kids(row, 'c').forEach((c, i) => {
          const ref = c.getAttribute('r'), ci = ref ? colIndex(ref) : i, t = c.getAttribute('t');
          const v = kids(c, 'v')[0]?.textContent ?? '';
          let val;
          if (t === 's') val = shared[+v] ?? '';
          else if (t === 'inlineStr') val = textOf(c);
          else if (t === 'str' || t === 'e') val = v;
          else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
          else if (v === '') val = '';
          else if (dateStyles.has(+c.getAttribute('s'))) val = { date: fromSerial(+v) };
          else val = +v;
          r[ci] = val;
        });
        rows[(+row.getAttribute('r') || rows.length + 1) - 1] = Array.from(r, x => x ?? '');
      }
      out.push({ name: s.getAttribute('name') || '', rows: Array.from(rows, x => x || []) });
    }
    return out;
  }

  // CSV (גם מה שאקסל שומר: פסיק, נקודה-פסיק או טאב)
  function readCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0];
    const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = [[]];
    let cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { rows.at(-1).push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; rows.at(-1).push(cell); cell = ''; rows.push([]); }
      else cell += ch;
    }
    rows.at(-1).push(cell);
    return [{ name: '', rows: rows.filter(r => r.some(c => c !== '')) }];
  }

  return { write, read, readCsv, fromSerial };
})();
