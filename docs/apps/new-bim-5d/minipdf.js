/* A very small PDF writer for one-off documents (an RFI sheet): A4 pages, Helvetica text that wraps, and JPEG pictures.
   No library, nothing leaves the browser. Text is written in WinAnsi (Latin-1), which covers English and Spanish. */
const W = 595.28, H = 841.89, M = 48;
const ctx = document.createElement('canvas').getContext('2d');
const width = (s, size, bold) => { ctx.font = (bold ? 'bold ' : '') + '100px Helvetica, Arial, sans-serif'; return ctx.measureText(s).width / 100 * size; };
const MAP = { '→': '->', '←': '<-', '×': 'x', '≈': '~', '–': '-', '—': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '…': '...', '•': '·', '−': '-' };
function enc(s) {
  s = String(s == null ? '' : s).replace(/[→←×≈–—‘’“”…•−]/g, (c) => MAP[c]);
  let o = '';
  for (const ch of s) { const c = ch.codePointAt(0); const b = c < 256 ? c : 63; o += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b < 32 || b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b); }
  return o;
}
function wrap(text, size, bold, maxW) {
  const out = [];
  String(text == null ? '' : text).split('\n').forEach((para) => {
    let line = '';
    para.split(/\s+/).forEach((w) => { const t = line ? line + ' ' + w : w; if (width(t, size, bold) <= maxW || !line) line = t; else { out.push(line); line = w; } });
    out.push(line);
  });
  return out;
}

export function makePdf() {
  const pages = []; let cur = null, y = 0; const images = [];
  const page = () => { cur = []; pages.push(cur); y = H - M; };
  page();
  const need = (h) => { if (y - h < M + 20) page(); };
  const api = {
    text(s, { size = 10.5, bold = false, color = [0.1, 0.1, 0.1], gap = 4, indent = 0 } = {}) {
      wrap(s, size, bold, W - 2 * M - indent).forEach((ln) => { need(size * 1.3); y -= size * 1.3; cur.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color.join(' ')} rg ${(M + indent).toFixed(2)} ${y.toFixed(2)} Td (${enc(ln)}) Tj ET`); });
      y -= gap; return api;
    },
    pair(k, v) { if (v == null || v === '') return api; const kw = 130; const lines = wrap(v, 10.5, false, W - 2 * M - kw); need(lines.length * 13.6);
      lines.forEach((ln, i) => { y -= 13.6; if (!i) cur.push(`BT /F1 9.5 Tf 0.45 0.45 0.45 rg ${M} ${y.toFixed(2)} Td (${enc(k)}) Tj ET`); cur.push(`BT /F1 10.5 Tf 0.1 0.1 0.1 rg ${M + kw} ${y.toFixed(2)} Td (${enc(ln)}) Tj ET`); });
      y -= 2; return api; },
    rule(gap = 8) { need(gap * 2); y -= gap; cur.push(`0.8 0.8 0.8 RG 0.6 w ${M} ${y.toFixed(2)} m ${W - M} ${y.toFixed(2)} l S`); y -= gap; return api; },
    space(h) { y -= h; return api; },
    box(h, label) { need(h + 16); if (label) api.text(label, { size: 9.5, color: [0.45, 0.45, 0.45], gap: 2 }); y -= h; cur.push(`0.75 0.75 0.75 RG 0.6 w ${M} ${y.toFixed(2)} ${(W - 2 * M).toFixed(2)} ${h} re S`); y -= 6; return api; },
    /* jpeg: Uint8Array of a JPEG, w/h its pixel size */
    image(jpeg, w, h, maxH = 320) { const s = Math.min((W - 2 * M) / w, maxH / h); const dw = w * s, dh = h * s; need(dh + 8); y -= dh; const n = images.push({ jpeg, w, h }); cur.push(`q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${M} ${y.toFixed(2)} cm /Im${n} Do Q`); y -= 8; return api; },
    footer(s) { pages.forEach((p, i) => p.push(`BT /F1 8 Tf 0.5 0.5 0.5 rg ${M} 26 Td (${enc(s + (pages.length > 1 ? '   ' + (i + 1) + ' / ' + pages.length : ''))}) Tj ET`)); return api; },
    blob() {
      const te = new TextEncoder(), parts = [], offs = []; let len = 0;
      const push = (x) => { const b = typeof x === 'string' ? te.encode(x) : x; parts.push(b); len += b.length; };
      const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); (Array.isArray(body) ? body : [body]).forEach(push); push('\nendobj\n'); };
      push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[\u0080-\u00ff]/g, 'x'));
      const nP = pages.length, nI = images.length, first = 5 + nI;   // 1 catalog, 2 pages, 3-4 fonts, images, then page+content pairs
      obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
      obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => first + 2 * i + ' 0 R').join(' ')}] /Count ${nP} >>`);
      obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      images.forEach((im, i) => obj(5 + i, [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n`, im.jpeg, '\nendstream']));
      const xo = images.length ? `/XObject << ${images.map((_, i) => `/Im${i + 1} ${5 + i} 0 R`).join(' ')} >>` : '';
      pages.forEach((p, i) => {
        const c = p.join('\n'), cb = te.encode(c);
        obj(first + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> ${xo} >> /Contents ${first + 2 * i + 1} 0 R >>`);
        obj(first + 2 * i + 1, [`<< /Length ${cb.length} >>\nstream\n`, cb, '\nendstream']);
      });
      const total = first + 2 * nP, xref = len;
      push(`xref\n0 ${total}\n0000000000 65535 f \n` + Array.from({ length: total - 1 }, (_, k) => String(offs[k + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
      push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
      return new Blob(parts, { type: 'application/pdf' });
    },
  };
  return api;
}
