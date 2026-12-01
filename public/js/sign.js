(() => {
  const API = '/api/ranch';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = $('#sign-root');
  const params = new URLSearchParams(location.search);
  const docId = params.get('doc');
  const inApp = params.get('app') === '1';
  const appQ = inApp ? '&app=1' : '';
  if (inApp) {
    // Opened from the Winning Ranch app: no website header/footer, a back link to Documents
    document.body.classList.add('in-app');
    document.body.insertAdjacentHTML('afterbegin', '<div class="appbar" data-own-back><a href="/#/documents">&lsaquo; Documents</a><span>Winning Ranch</span></div>');
  }
  let doc = null;
  let pad = null;
  let ranch = {}; // the instructor and insurance details the office filled in (riding forms)
  // Blanks that are check boxes on paper (same as CHECKBOXES in lib/docs.js)
  const W9_CLASSES = ['Individual/sole proprietor or single-member LLC', 'C Corporation', 'S Corporation', 'Partnership', 'Trust/estate', 'Limited liability company', 'Other'];
  const CHECKBOXES = { iConfirmed: ['Yes', 'No'], photo: ['I consent', 'I do not consent'], w9Class: W9_CLASSES, w9TinType: ['Social Security number', 'Employer identification number'] };
  // the event boarding agreement's check boxes take their options from the form (render adds them)
  const EVENT_BOXES = ['stayType', 'rateBasis', 'balanceDue', 'surgery', 'activity'];
  const MINOR_KEYS = ['minor', 'minor2', 'minor3', 'minor4', 'minor5', 'minor6'];
  const HORSE_NAME_KEYS = ['horseName', 'h2Name', 'h3Name', 'h4Name', 'h5Name', 'h6Name', 'h7Name', 'h8Name', 'h9Name', 'h10Name'];
  // Dates a person types read the way they would on paper: 04/12/1990 (same list as DATE_KEYS in lib/docs.js)
  const DATE_KEYS = ['dob', 'arrivalDate', 'departureDate', ...MINOR_KEYS.map((k) => k + 'Dob')];
  const money = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
  const usd = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // The itemized charges the office filled in (same as feeSummary in lib/docs.js)
  function feeSummary(f) {
    const lines = [];
    for (let i = 1; i <= 10; i++) {
      const item = String(f[`fee${i}Item`] || '').trim(), qty = money(f[`fee${i}Qty`]), price = money(f[`fee${i}Price`]);
      if (item && qty !== null && price !== null) lines.push({ item, qty, price, total: Math.round(qty * price * 100) / 100 });
    }
    const total = Math.round(lines.reduce((x, l) => x + l.total, 0) * 100) / 100;
    const deposit = money(f.deposit) || 0;
    return { lines, total, deposit, balance: Math.max(0, Math.round((total - deposit) * 100) / 100) };
  }
  const feeTableHtml = (fee) => `<table class="fee-table"><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>${fee.lines.map((l) => `<tr><td>${esc(l.item)}</td><td>${esc(l.qty)}</td><td>${esc(usd(l.price))}</td><td>${esc(usd(l.total))}</td></tr>`).join('')}<tr><td colspan="3"><strong>Total</strong></td><td><strong>${esc(usd(fee.total))}</strong></td></tr></table>`;
  // The combined blanks of the event boarding agreement (same as eventFills in lib/docs.js)
  function eventFills(f, boxes, date) {
    const d = (k) => boxes[k] || f[k] || '';
    const when = (x, y) => [d(x), f[y]].filter(Boolean).join(', ');
    const minor = f.hasMinor === 'Yes';
    const kids = minor ? MINOR_KEYS.filter((k) => f[k + 'Name']) : [];
    const fee = feeSummary(f);
    const anyFee = fee.lines.length > 0;
    return {
      arrivalWhen: when('arrivalDate', 'arrivalTime'), departureWhen: when('departureDate', 'departureTime'),
      horseNames: HORSE_NAME_KEYS.map((k) => f[k]).filter(Boolean).join(', '),
      arenaDates: f.arenaDates || (f.arrivalDate && f.departureDate ? `${d('arrivalDate')} to ${d('departureDate')}` : ''),
      minorNames: minor ? kids.map((k) => f[k + 'Name']).join('; ') : f.hasMinor === 'No' ? 'Not applicable: no participant under 18' : '',
      minorDobs: kids.map((k) => d(k + 'Dob')).filter(Boolean).join('; '),
      minorAcks: kids.map((k) => f[k + 'Ack']).filter(Boolean).join('; '),
      minorGuardian: minor ? f.name : '', minorGuardianPhone: minor ? f.cell : '',
      minorDate: minor ? date : '', minorAckDate: kids.some((k) => f[k + 'Ack']) ? date : '',
      feeTotal: anyFee ? usd(fee.total).slice(1) : '', balance: anyFee ? usd(fee.balance).slice(1) : '',
    };
  }
  // What the office filled in before sending the link (event boarding): shown, not editable
  let preset = null;
  let howToPay = '';
  // Where people get stuck (Jenna, Dec 1): the field and the message go to the ranch's server, never what was typed
  const reported = new Set();
  function report(kind, message, field) {
    const key = kind + message;
    if (reported.has(key) || reported.size > 20) return;
    reported.add(key);
    try { fetch(API + '/sign-issues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, docId: docId, message: String(message).slice(0, 300), field: field || '', request: !!params.get('r') }), keepalive: true }).catch(() => {}); } catch (_) {}
  }
  window.addEventListener('error', (e) => report('script', `${e.message} @${String(e.filename || '').split('/').pop()}:${e.lineno}`));
  // Phones without a date picker show a text box: 04/12/1990 works there too
  const isoDate = (v) => {
    const t = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
    if (!m) return t;
    const y = m[3].length === 2 ? (+m[3] > 30 ? '19' : '20') + m[3] : m[3];
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  };
  const showAttrs = (showIf) => (showIf ? ` data-show-if="${esc(showIf[0])}" data-show-val="${esc([].concat(showIf[1]).join('|'))}" hidden` : '');
  // The W-9 number as it reads on the form while typing (the server encrypts it when signed)
  const tinText = (v, type) => {
    const d = String(v || '').replace(/[^0-9]/g, '');
    if (d.length !== 9) return '';
    return /^Employer/.test(type || '') ? `${d.slice(0, 2)}-${d.slice(2)}` : `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
  };
  const DRAFT = () => 'wr-sign-' + doc.id;
  const PERSON_KEYS = ['name', 'email', 'cell', 'homePhone', 'street', 'city', 'state', 'zip'];

  // ---------------------------------------------------------------- signature pad
  function SignaturePad(canvas) {
    const ctx = canvas.getContext('2d');
    let drawing = false, empty = true, last = null;
    function setup() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const keep = empty ? null : canvas.toDataURL();
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Object.assign(ctx, { lineWidth: 2.6, lineCap: 'round', lineJoin: 'round', strokeStyle: '#0E0E0E', fillStyle: '#0E0E0E' });
      if (keep) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = keep; }
    }
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      drawing = true; last = pos(e);
      canvas.setPointerCapture(e.pointerId);
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fill();
      empty = false; canvas.dispatchEvent(new Event('change'));
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y);
      ctx.quadraticCurveTo(last.x, last.y, (last.x + p.x) / 2, (last.y + p.y) / 2);
      ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p;
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    window.addEventListener('resize', setup);
    setup();
    return {
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); empty = true; canvas.dispatchEvent(new Event('change')); },
      isEmpty: () => empty,
      toDataURL: () => canvas.toDataURL('image/png'),
    };
  }

  // ---------------------------------------------------------------- form building
  function fieldHtml(f) {
    const id = 'f-' + f.key;
    const req = f.required ? ' required' : '';
    const opt = f.required ? '' : ' <small class="opt">optional</small>';
    const cls = `field w-${f.w || 'full'}`;
    const show = showAttrs(f.showIf);
    if (f.type === 'choice') {
      return `<fieldset class="${cls} choice-group"${show}><legend>${esc(f.label)}${opt}</legend>
        ${f.options.map((o, i) => `<label class="choice"><input type="radio" name="${esc(f.key)}" value="${esc(o)}"${i === 0 ? req : ''}><span>${esc(o)}</span></label>`).join('')}</fieldset>`;
    }
    if (f.type === 'count') {
      return `<div class="${cls}"${show}><label for="${id}">${esc(f.label)}${opt}</label><input id="${id}" name="${esc(f.key)}" type="number" inputmode="numeric" min="${f.min}" max="${f.max}" step="1" placeholder="${f.min} to ${f.max}"${req}></div>`;
    }
    const type = { email: 'email', tel: 'tel', date: 'date' }[f.type] || 'text';
    if (f.type === 'tin') {
      return `<div class="${cls}"${show}><label for="${id}">${esc(f.label)}${opt}</label><input id="${id}" name="${esc(f.key)}" type="text" inputmode="numeric" autocomplete="off" maxlength="11" placeholder="${esc(f.placeholder || '')}"${req}></div>`;
    }
    const ac = { name: 'name', email: 'email', cell: 'tel', street: 'street-address', city: 'address-level2', state: 'address-level1', zip: 'postal-code' }[f.key];
    const control = f.type === 'textarea'
      ? `<textarea id="${id}" name="${esc(f.key)}" rows="2"${req}></textarea>`
      : `<input id="${id}" name="${esc(f.key)}" type="${type}"${ac ? ` autocomplete="${ac}"` : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${f.max ? ` maxlength="${f.max}"` : ''}${req}>`;
    return `<div class="${cls}"${show}><label for="${id}">${esc(f.label)}${opt}</label>${control}</div>`;
  }

  function sectionHtml(s, i) {
    if (s.ranchOnly) return `<section class="fsec" id="fees-box" hidden><h3><span class="num">${i + 2}</span>${esc(s.title)}</h3><p class="muted fsec-note" id="fees-by"></p><div id="fees-sum"></div></section>`;
    const body = `<div class="fgrid">${s.fields.map(fieldHtml).join('')}</div>`;
    if (s.collapsed) return `<details class="fsec"><summary>${esc(s.title)} <small class="opt">optional</small></summary>${body}</details>`;
    return `<section class="fsec"${showAttrs(s.showIf)}><h3><span class="num">${i + 2}</span>${esc(s.title)}${s.optional ? ' <small class="opt">optional</small>' : ''}</h3>${s.note ? `<p class="muted fsec-note">${esc(s.note)}</p>` : ''}${body}
      ${s.id === 'person' && doc.minor ? `
        <label class="choice minor-toggle"><input type="checkbox" name="__minor"><span>${esc(doc.minor.label)}<small>A parent or guardian fills this out and signs.</small></span></label>
        <div class="fgrid" id="guardian" hidden><div class="field w-full"><label for="f-guardian">Parent or guardian&rsquo;s full legal name</label><input id="f-guardian" name="__guardian" autocomplete="off"></div></div>` : ''}</section>`;
  }

  async function render() {
    const data = await (await fetch(API + '/docs')).json();
    const { docs } = data;
    doc = docs.find((d) => d.id === docId);
    ranch = (doc && doc.instructor && data.instructor) || {};
    if (!doc) return renderPicker(docs);
    for (const s of doc.sections) for (const f of s.fields) if (EVENT_BOXES.includes(f.key)) CHECKBOXES[f.key] = f.options;
    document.title = `${doc.title} | Winning Ranch`;
    $('#doc-title').textContent = doc.title;
    $('#doc-who').textContent = `${doc.who} About ${doc.minutes} minutes. Read the agreement, then scroll down to fill in the boxes and sign.`;
    const n = doc.sections.filter((s) => !s.collapsed).length;
    root.innerHTML = `
      <div class="wrap sign__grid">
        <form id="sign-form" class="sign__form" novalidate>
          <section class="fsec">
            <h3><span class="num">1</span>Read the agreement</h3>
            <p class="reader__hint">The agreement scrolls inside this box. <strong>The boxes to fill in and sign are below it.</strong> <a class="textlink" href="#form-start" data-to-form>Go to the form &darr;</a></p>
            <div class="reader" id="reader" tabindex="0" aria-label="${esc(doc.title)} text"><p class="muted">Loading the document…</p></div>
            <p class="reader__foot"><a class="textlink" href="docs/${esc(doc.file || doc.id)}.pdf" target="_blank" rel="noopener">Open the original (PDF)</a><span id="read-progress" class="muted"></span></p>
          </section>
          <span id="form-start" aria-hidden="true"></span>
          ${doc.sections.map((s, i) => sectionHtml(s, i)).join('')}
          <section class="fsec sign-box">
            <h3><span class="num">${n + 2}</span>Sign</h3>
            <label class="choice"><input type="checkbox" name="__agree" required><span>I read the whole ${esc(doc.title.toLowerCase())} and I agree to it.</span></label>
            <label class="choice"><input type="checkbox" name="__esign" required><span>I agree to sign electronically.<small>My electronic signature means the same as signing on paper.</small></span></label>
            <div class="field"><label for="f-typed">Type your full legal name to sign</label><input id="f-typed" name="__typed" autocomplete="off" required><small class="muted" id="typed-hint"></small></div>
            <div class="field"><label id="pad-label">Draw your signature</label>
              <div class="pad"><canvas id="pad" aria-labelledby="pad-label"></canvas><span class="pad__line" aria-hidden="true"></span>
                <button type="button" class="pad__clear" id="pad-clear">Clear</button></div>
            </div>
            <p class="muted" id="sign-date"></p>
            <p class="form-error" id="sign-error" role="alert"></p>
            <button class="btn btn--red sign__submit" type="submit">Sign ${esc(doc.title.toLowerCase())}</button>
          </section>
        </form>
      </div>
      <a class="to-form" id="to-form" href="#form-start" data-to-form hidden>Scroll down to fill out the form &darr;</a>`;

    pad = SignaturePad($('#pad'));
    toFormHint();
    $('#pad-clear').addEventListener('click', () => pad.clear());
    $('#sign-date').textContent = 'Date: ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    loadReader();
    root.querySelectorAll('input[name]').forEach((el) => {
      const f = doc.sections.flatMap((x) => x.fields).find((x) => x.key === el.name);
      if (f && f.type === 'date') { el.dataset.date = '1'; if (el.type !== 'date') el.placeholder = 'MM/DD/YYYY'; }
    });
    restoreDraft();
    prefillAccount();
    wire();
  }

  // Phones: the agreement box fills the screen and people didn't see the form under it (Jenna, Dec 1).
  // A button at the bottom of the screen until they reach the form.
  function toFormHint() {
    const pill = $('#to-form');
    const start = $('#form-start');
    const go = (e) => {
      e.preventDefault();
      const kids = [...start.parentNode.children];
      const first = kids.slice(kids.indexOf(start) + 1).find((x) => x.matches('.fsec') && !x.hidden);
      (first || start).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    root.querySelectorAll('[data-to-form]').forEach((a) => a.addEventListener('click', go));
    let reached = false;
    const check = () => {
      if (reached) return;
      const top = start.getBoundingClientRect().top;
      if (top < window.innerHeight * 0.7) { reached = true; pill.hidden = true; return; }
      pill.hidden = false;
    };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    $('#reader').addEventListener('scroll', check, { passive: true });
    check();
  }

  async function loadReader() {
    const reader = $('#reader');
    try {
      const res = await fetch(`docs/${doc.file || doc.id}.html`);
      reader.innerHTML = res.ok ? await res.text() : '<p>The document didn’t load. Open the PDF below to read it.</p>';
    } catch { reader.innerHTML = '<p>The document didn’t load. Open the PDF below to read it.</p>'; }
    fillReader();
    const prog = $('#read-progress');
    const update = () => {
      const max = reader.scrollHeight - reader.clientHeight;
      const pct = max > 0 ? Math.min(100, Math.round((reader.scrollTop / max) * 100)) : 100;
      prog.textContent = pct >= 99 ? 'Read to the end' : `${pct}% read`;
    };
    reader.addEventListener('scroll', update, { passive: true });
    update();
  }

  // ---------------------------------------------------------------- behavior
  function values() {
    const f = $('#sign-form');
    const out = {};
    for (const el of f.elements) {
      if (!el.name || el.name.startsWith('__')) continue;
      if (el.closest('[hidden]')) continue;
      if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; } else out[el.name] = el.dataset.date ? isoDate(el.value) : el.value;
    }
    return preset ? { ...out, ...preset } : out;
  }
  // The document's marked blanks show what's typed in the form (same values as fillValues in lib/docs.js);
  // the signature blank stays a line until the signed copy
  function fillReader() {
    const v = values();
    const cityStateZip = [v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const dates = {};
    for (const k of DATE_KEYS) if (/^\d{4}-\d{2}-\d{2}$/.test(v[k] || '')) { const [y, m, d] = v[k].split('-'); dates[k] = `${m}/${d}/${y}`; }
    const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const all = { ...ranch, ...v, ...dates, cityStateZip, fullAddress: [v.street, cityStateZip].filter(Boolean).join(', '),
      childrenNames: [v.name, v.child2Name, v.child3Name].filter(Boolean).join(', '),
      ...eventFills(v, dates, today), date: today };
    all.w9TinShown = tinText(v.w9Tin, v.w9TinType);
    all.w9BackupText = v.w9Backup === 'Yes' ? 'Item 2 is crossed out: the IRS has notified me that I am currently subject to backup withholding.' : v.w9Backup === 'No' ? 'Item 2 applies (not subject to backup withholding).' : '';
    all.w9ClassDetail = v.w9Class === 'Limited liability company' && v.w9Llc ? `Tax classification: ${String(v.w9Llc).toUpperCase()}` : v.w9Class === 'Other' && v.w9Other ? `Other: ${v.w9Other}` : '';
    for (const [k, opts] of Object.entries(CHECKBOXES)) if (all[k]) all[k] = opts.map((o) => `${o === all[k] ? '☒' : '☐'} ${o}`).join('   ');
    const fee = feeSummary(all);
    root.querySelectorAll('#reader [data-fill]').forEach((el) => {
      if (el.dataset.line === undefined) el.dataset.line = el.textContent;
      if (el.dataset.fill === 'feeTable') {
        if (fee.lines.length) el.innerHTML = feeTableHtml(fee); else el.textContent = el.dataset.line;
        el.classList.toggle('filled', fee.lines.length > 0);
        return;
      }
      const val = el.dataset.fill === 'signature' ? '' : String(all[el.dataset.fill] || '').trim();
      el.textContent = val || el.dataset.line;
      el.classList.toggle('filled', !!val);
    });
  }
  // Who signs: the parent or guardian on the minor consent (or when "under 18" is ticked), else the person named
  const signerName = () => (doc.signedByGuardian ? ($('#f-guardianName') || {}).value || ''
    : $('[name="__minor"]') && $('[name="__minor"]').checked ? $('#f-guardian').value : ($('#f-name') || {}).value || '').trim();

  function syncVisibility() {
    const v = values();
    for (let pass = 0; pass < 3; pass++) {
      const now = values();
      root.querySelectorAll('[data-show-if]').forEach((el) => { el.hidden = !el.dataset.showVal.split('|').includes(now[el.dataset.showIf] || ''); });
    }
    // sections that open (a second horse) keep the steps numbered 1, 2, 3…
    root.querySelectorAll('#sign-form > .fsec:not([hidden]) > h3 > .num').forEach((el, i) => { el.textContent = i + 1; });
    const minor = $('[name="__minor"]');
    if (minor) $('#guardian').hidden = !minor.checked;
    const who = signerName();
    $('#typed-hint').textContent = who ? `Type it exactly as: ${who}` : '';
    fillReader();
  }

  function saveDraft() {
    try {
      const minor = $('[name="__minor"]');
      sessionStorage.setItem(DRAFT(), JSON.stringify({ v: values(), minor: !!(minor && minor.checked), guardian: ($('#f-guardian') || {}).value || '' }));
    } catch (_) {}
  }

  function fill(v) {
    const f = $('#sign-form');
    for (const [k, val] of Object.entries(v || {})) {
      const els = f.querySelectorAll(`[name="${CSS.escape(k)}"]`);
      els.forEach((el) => { if (el.type === 'radio') el.checked = el.value === val; else el.value = val; });
    }
  }

  function restoreDraft() {
    let d = null;
    try { d = JSON.parse(sessionStorage.getItem(DRAFT()) || 'null'); } catch (_) {}
    if (!d) {
      // Signing another document? Bring the person's details along.
      // (on the minor consent those details are the parent's, not the child's)
      try {
        const p = JSON.parse(sessionStorage.getItem('wr-sign-person') || 'null');
        if (p) fill(doc.signedByGuardian ? { ...p, name: undefined, guardianName: p.name } : p);
      } catch (_) {}
    } else {
      fill(d.v);
      const minor = $('[name="__minor"]');
      if (minor && d.minor) { minor.checked = true; $('#f-guardian').value = d.guardian || ''; }
    }
    syncVisibility();
  }

  function applyPreset(p, by) {
    preset = {};
    for (const s of doc.sections) for (const f of s.fields) {
      if (!f.ranch || !p[f.key]) continue;
      preset[f.key] = p[f.key];
      root.querySelectorAll(`[name="${CSS.escape(f.key)}"]`).forEach((el) => {
        if (el.type === 'radio') { el.checked = el.value === p[f.key]; el.disabled = !el.checked; } else { el.value = p[f.key]; el.readOnly = true; }
        const box = el.closest('.field, fieldset');
        if (box && !box.querySelector('.by-ranch')) box.insertAdjacentHTML('beforeend', '<small class="by-ranch">Filled in by the ranch</small>');
      });
    }
    const fee = feeSummary(preset);
    const box = $('#fees-box');
    if (box && (fee.lines.length || preset.deposit || preset.payMethod)) {
      box.hidden = false;
      $('#fees-by').textContent = `Filled in by ${by || 'the ranch'}. Call (305) 409-9656 if something looks off.`;
      const due = preset.balanceDue === 'by a set date' && preset.balanceBy ? `by ${preset.balanceBy}` : preset.balanceDue || '';
      $('#fees-sum').innerHTML = (fee.lines.length ? feeTableHtml(fee) : '')
        + `<p class="fees-line">${fee.deposit ? `Deposit ${esc(usd(fee.deposit))}${preset.depositDue ? `, due ${esc(preset.depositDue)}` : ''}. ` : ''}${fee.lines.length ? `Balance ${esc(usd(fee.balance))}${due ? `, due ${esc(due)}` : ''}.` : ''}${preset.payMethod ? ` Payment: ${esc(preset.payMethod)}.` : ''}</p>`
        + (howToPay ? `<p class="muted">After you sign, you can pay right away with ${esc(howToPay)}.</p>` : '');
    }
  }

  // Logged in through the app? Fill in what the account already knows
  async function prefillAccount() {
    const reqId = params.get('r');
    if (reqId) {
      // Opened from a signing link the ranch sent: fill in who it was sent to
      try {
        const q = await (await fetch(API + '/sign-requests/' + encodeURIComponent(reqId))).json();
        const set = (id, v) => { const el = $('#' + id); if (el && !el.value && v) el.value = v; };
        if (q && q.docId === doc.id) {
          set(doc.signedByGuardian ? 'f-guardianName' : 'f-name', q.name); set('f-email', q.email); set('f-cell', q.phone);
          if (q.preset && doc.prepared) { howToPay = q.howToPay || ''; applyPreset(q.preset, q.by); }
          syncVisibility();
        }
      } catch (_) { /* link already used: the form still works */ }
    }
    try {
      const { user } = await (await fetch(API + '/auth/me')).json();
      if (!user) return;
      const set = (id, v) => { const el = $('#' + id); if (el && !el.value && v) el.value = v; };
      set(doc.signedByGuardian ? 'f-guardianName' : 'f-name', user.name);
      set('f-w9Name', user.name); set('f-email', user.email); set('f-cell', user.phone);
      if (doc.id === 'boarding' && user.role === 'owner') {
        const { horses } = await (await fetch(API + '/my/horses')).json();
        if (horses.length === 1) set('f-horseName', horses[0].name);
      }
      syncVisibility();
    } catch (_) { /* not logged in: nothing to fill */ }
  }

  function wire() {
    const form = $('#sign-form');
    form.addEventListener('input', () => { syncVisibility(); saveDraft(); });
    form.addEventListener('change', () => { syncVisibility(); saveDraft(); });
    form.addEventListener('submit', submit);
  }

  function firstProblem() {
    const form = $('#sign-form');
    for (const el of form.querySelectorAll('input[required], textarea[required]')) {
      if (el.closest('[hidden]')) continue;
      if (el.type === 'radio') { if (!form.querySelector(`[name="${CSS.escape(el.name)}"]:checked`)) return { el, msg: `Pick an option for “${el.closest('fieldset').querySelector('legend').firstChild.textContent.trim()}”.` }; continue; }
      if (el.type === 'checkbox') { if (!el.checked) return { el, msg: el.name === '__agree' ? 'Confirm you read the whole document and agree to it.' : 'Agree to sign electronically.' }; continue; }
      if (!el.value.trim()) return { el, msg: el.name === '__typed' ? 'Type your full name to sign.' : `Fill in “${(form.querySelector(`label[for="${el.id}"]`) || {}).firstChild?.textContent?.trim() || 'this field'}”.` };
      if (el.type === 'email' && !el.checkValidity()) return { el, msg: 'Check the email address.' };
    }
    const minor = $('[name="__minor"]');
    if (minor && minor.checked && !$('#f-guardian').value.trim()) return { el: $('#f-guardian'), msg: 'Add the parent or guardian’s full name.' };
    const typed = $('#f-typed').value.trim().toLowerCase().replace(/\s+/g, ' ');
    if (typed !== signerName().toLowerCase().replace(/\s+/g, ' ')) return { el: $('#f-typed'), msg: `Type your name exactly as: ${signerName()}` };
    if (pad.isEmpty()) return { el: $('#pad'), msg: 'Draw your signature in the box.' };
    return null;
  }

  function showAt(el, msg) {
    const box = el.closest('.field, fieldset, .choice, .pad') || el;
    const p = document.createElement('p');
    p.className = 'field-err'; p.setAttribute('role', 'alert'); p.textContent = msg;
    box.insertAdjacentElement('afterend', p);
    const clear = () => { p.remove(); el.removeEventListener('input', clear); el.removeEventListener('change', clear); };
    el.addEventListener('input', clear); el.addEventListener('change', clear);
  }

  async function submit(e) {
    e.preventDefault();
    const err = $('#sign-error');
    err.textContent = '';
    root.querySelectorAll('.field-err').forEach((x) => x.remove());
    const problem = firstProblem();
    if (problem) {
      err.textContent = problem.msg;
      showAt(problem.el, problem.msg);
      report('form', problem.msg, problem.el.name);
      problem.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      if (problem.el.focus) problem.el.focus({ preventScroll: true });
      return;
    }
    const minor = $('[name="__minor"]');
    const body = {
      docId: doc.id, fields: values(),
      minor: !!(minor && minor.checked), guardianName: minor && minor.checked ? $('#f-guardian').value : '',
      requestId: params.get('r') || undefined,
      typedSignature: $('#f-typed').value, agree: $('[name="__agree"]').checked, esign: $('[name="__esign"]').checked,
      signature: pad.toDataURL(),
    };
    const btn = $('.sign__submit');
    btn.disabled = true; btn.textContent = 'Signing…';
    try {
      const res = await fetch(API + '/waivers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        report('send', data.error || `HTTP ${res.status}`);
        // "Fill in “Feed / …”": point at that field
        const m = /“([^”]+)”/.exec(data.error || '');
        const lab = m && [...root.querySelectorAll('#sign-form label, #sign-form legend')].find((l) => !l.closest('[hidden]') && l.textContent.replace(/optional$/, '').trim().startsWith(m[1]));
        const el = lab && (lab.htmlFor ? document.getElementById(lab.htmlFor) : lab.closest('fieldset') && lab.closest('fieldset').querySelector('input'));
        if (el) { showAt(el, data.error); el.scrollIntoView({ block: 'center' }); }
        throw new Error(data.error || 'It didn’t go through.');
      }
      const person = {};
      PERSON_KEYS.forEach((k) => { if (body.fields[k]) person[k] = body.fields[k]; });
      if (doc.signedByGuardian) person.name = body.fields.guardianName; // carry the parent's details, not the child's
      try { sessionStorage.setItem('wr-sign-person', JSON.stringify(person)); sessionStorage.removeItem(DRAFT()); } catch (_) {}
      done(data);
    } catch (ex) {
      err.textContent = `${ex.message} If it keeps happening, call (305) 409-9656.`;
      btn.disabled = false; btn.textContent = `Sign ${doc.title.toLowerCase()}`;
    }
  }

  function done(data) {
    const when = new Date(data.signedAt).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });
    root.innerHTML = `
      <div class="wrap"><div class="signed">
        <h2>Signed</h2>
        <p class="lede">Your ${esc(doc.title.toLowerCase())} was signed on ${esc(when)}. The ranch team has it now.</p>
        <p>Open your signed copy and save or print it for your records. Keep the link private: anyone who has it can open the copy.</p>
        <div class="btn-row">
          <a class="btn btn--red" href="${esc(data.copyUrl)}" target="_blank" rel="noopener">Open my signed copy</a>
          ${doc.id === 'boarding' ? `<a class="btn" href="sign.html?doc=boarding${appQ}">Fill one out for another horse</a>` : ''}
          ${doc.id === 'lesson' || doc.id === 'lessonwr' ? `<a class="btn" href="sign.html?doc=liability${appQ}">Next: Adult Liability Waiver</a>` : ''}
          ${inApp ? '<a class="btn" href="/#/documents">Back to my documents</a>' : '<a class="btn" href="waivers.html">Back to all waivers</a>'}
        </div>
      </div></div>`;
    $('#doc-who').textContent = 'Thank you.';
    window.scrollTo({ top: 0 });
    if (data.pay) showPay(data.pay);
  }

  function payHtml(p) {
    return `<p class="pay__amt">${esc(p.amountText)}</p><p class="pay__what">${esc(p.label)}${p.due && p.due !== 'now' ? `, due ${esc(p.due)}` : ''}</p>
      ${p.totalText && p.totalText !== p.amountText ? `<p class="muted">Total ${esc(p.totalText)}${p.balanceText ? `; the balance of ${esc(p.balanceText)} is due ${esc(p.balanceDue || 'later')}` : ''}.</p>` : ''}
      ${p.venmo ? `<a class="btn btn--red pay__btn" href="${esc(p.venmo.url)}" target="_blank" rel="noopener">Pay ${esc(p.amountText)} with Venmo</a>
        ${p.venmo.fullUrl ? `<a class="btn pay__btn" href="${esc(p.venmo.fullUrl)}" target="_blank" rel="noopener">Pay the full ${esc(p.totalText)} with Venmo</a>` : ''}
        <p class="muted pay__small">Venmo: @${esc(p.venmo.handle)}</p>` : ''}
      ${p.zelle ? `<div class="pay__zelle"><strong>Zelle</strong><p>Send ${esc(p.amountText)} to <b>${esc(p.zelle.to)}</b>${p.zelle.name ? ` (${esc(p.zelle.name)})` : ''} from your bank&rsquo;s app.</p>
        <button class="btn pay__btn" type="button" data-copy="${esc(p.zelle.to)}">Copy ${/@/.test(p.zelle.to) ? 'the email' : 'the number'}</button></div>` : ''}
      ${p.other ? `<p class="muted">${esc(p.other)}</p>` : ''}
      <p class="muted pay__small">Put “${esc(p.note)}” in the note so the ranch knows what it&rsquo;s for.</p>`;
  }
  function showPay(p) {
    const card = document.createElement('div');
    card.className = 'wrap';
    card.innerHTML = `<div class="signed pay"><h2>Payment</h2>${payHtml(p)}<a class="textlink" href="${esc(p.url)}" target="_blank" rel="noopener">Open this on its own page</a></div>`;
    root.appendChild(card);
    const dlg = document.createElement('dialog');
    dlg.className = 'pay-dialog';
    dlg.innerHTML = `<form method="dialog" class="pay-dialog__x"><button aria-label="Close">&times;</button></form><h2>Signed. Now the payment</h2>${payHtml(p)}`;
    document.body.appendChild(dlg);
    const copy = async (e) => {
      const b = e.target.closest('[data-copy]');
      if (!b) return;
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch (_) { b.textContent = b.dataset.copy; }
    };
    dlg.addEventListener('click', copy); card.addEventListener('click', copy);
    try { dlg.showModal(); } catch (_) { /* old browsers: the card below the confirmation has it */ }
  }

  function renderPicker(docs) {
    $('#doc-title').textContent = 'Sign a waiver';
    $('#doc-who').textContent = 'Pick the document you need to sign.';
    root.innerHTML = `<div class="wrap"><ul class="doc-list">${docs.filter((d) => !d.retired).map((d) => `<li><a class="doc" href="sign.html?doc=${esc(d.id)}"><span><strong>${esc(d.title)}</strong><small>${esc(d.who)}</small></span><span class="go">Sign</span></a></li>`).join('')}</ul></div>`;
  }

  render().catch((ex) => { report('script', 'render: ' + (ex && ex.message)); root.innerHTML = '<div class="wrap"><p class="form-error">This page didn’t load. Refresh, or call (305) 409-9656.</p></div>'; });
})();
