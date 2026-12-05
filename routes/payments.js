/* Payments (Randy and Jenna, Dec 1). Nothing is charged here: a payment is an amount someone owes the ranch, with a
   page that links to Venmo with the amount filled in and shows where to send it with Zelle. The office marks it paid.
   - How to pay (Venmo username, Zelle email or phone and name, anything else): set by the office in the app
     ("Payment options"), kept in db.payOptions, never in the code.
   - After signing an event boarding agreement the client gets a pop-up with the amount and the ways to pay.
   - Payment reminders for boarders: an email with a Pay button and a message in their chat (and on their phone). */
const crypto = require('crypto');

module.exports = function payments({ r, staff, db, store, newId, now, str, origin, mailer, validEmail, chat }) {
  if (!Array.isArray(db.payments)) db.payments = [];
  if (!db.payOptions || typeof db.payOptions !== 'object') db.payOptions = {};

  const money = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
  const usd = (n) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const options = () => {
    const o = db.payOptions;
    return { venmo: String(o.venmo || '').replace(/^@/, ''), zelleTo: o.zelleTo || '', zelleName: o.zelleName || '', other: o.other || '' };
  };
  // Venmo opens on the phone with the amount and the note filled in
  const venmoUrl = (handle, amount, note) => (handle
    ? `https://venmo.com/?txn=pay&recipients=${encodeURIComponent(handle)}&amount=${amount.toFixed(2)}&note=${encodeURIComponent(note.slice(0, 120))}` : '');
  const payUrl = (req, p) => `${origin(req)}/pay.html?p=${p.id}&k=${p.key}`;
  const howToPay = () => {
    const o = options();
    return [o.venmo ? `Venmo @${o.venmo}` : '', o.zelleTo ? `Zelle ${o.zelleTo}${o.zelleName ? ` (${o.zelleName})` : ''}` : ''].filter(Boolean).join(' or ');
  };

  function create(fields) {
    const p = {
      id: newId(), key: crypto.randomBytes(12).toString('base64url'), status: 'open', createdAt: now(),
      ...fields,
    };
    db.payments.push(p);
    return p;
  }

  // After an event boarding agreement is signed with the office's charges: the deposit (or the whole amount) is due now
  function forEventWaiver(req, w, fee, preset) {
    if (!fee || !fee.lines.length || !fee.total) return null;
    const due = fee.deposit > 0 ? fee.deposit : fee.total;
    const what = `Event boarding${preset.reason ? `: ${preset.reason}` : ''}`;
    const p = create({
      kind: 'event', waiverId: w.id, requestId: w.requestId || null, userId: w.userId || null,
      name: w.fields.name || '', email: w.fields.email || '', phone: w.fields.cell || '',
      amount: due, label: fee.deposit > 0 ? `Deposit, ${what}` : what,
      total: fee.total, balance: fee.balance, balanceDue: preset.balanceDue === 'by a set date' && preset.balanceBy ? `by ${preset.balanceBy}` : preset.balanceDue || '',
      due: fee.deposit > 0 ? (preset.depositDue || 'now') : 'now', createdBy: w.preparedBy || 'Winning Ranch',
    });
    return { id: p.id, url: payUrl(req, p), ...publicView(p) };
  }

  function publicView(p) {
    const o = options();
    const first = String(p.name || '').split(' ')[0];
    const note = `${p.label}${p.name ? `, ${p.name}` : ''}`;
    return {
      name: first, label: p.label, amount: p.amount, amountText: usd(p.amount), due: p.due || '', status: p.status,
      total: p.total || null, totalText: p.total ? usd(p.total) : '', balanceText: p.balance ? usd(p.balance) : '', balanceDue: p.balanceDue || '',
      venmo: o.venmo ? { handle: o.venmo, url: venmoUrl(o.venmo, p.amount, note), fullUrl: p.total && p.total !== p.amount ? venmoUrl(o.venmo, p.total, `${p.label.replace(/^Deposit, /, '')}${p.name ? `, ${p.name}` : ''}`) : '' } : null,
      zelle: o.zelleTo ? { to: o.zelleTo, name: o.zelleName } : null,
      other: o.other, note,
    };
  }

  // ---- public: the pay page
  r.get('/pay/:id', (req, res) => {
    const p = db.payments.find((x) => x.id === req.params.id);
    if (!p || p.status === 'cancelled' || !req.query.k || req.query.k !== p.key) return res.status(404).json({ error: 'This payment link doesn’t work. Call (305) 409-9656.' });
    res.json(publicView(p));
  });

  // ---- the office: how clients pay
  staff.get('/payment-options', (_req, res) => res.json({ options: options() }));
  staff.patch('/payment-options', async (req, res) => {
    const b = req.body || {};
    const o = db.payOptions;
    if (typeof b.venmo === 'string') o.venmo = str(b.venmo, 60).replace(/^@/, '').replace(/\s/g, '');
    if (typeof b.zelleTo === 'string') o.zelleTo = str(b.zelleTo, 120);
    if (typeof b.zelleName === 'string') o.zelleName = str(b.zelleName, 80);
    if (typeof b.other === 'string') o.other = str(b.other, 300);
    o.updatedBy = req.user.name; o.updatedAt = now();
    await store.save();
    res.json({ options: options() });
  });

  // ---- the office: payments and reminders
  const listOut = (req, p) => ({
    id: p.id, kind: p.kind, name: p.name, email: p.email, phone: p.phone, amount: p.amount, amountText: usd(p.amount), label: p.label, due: p.due || '',
    status: p.status, createdAt: p.createdAt, createdBy: p.createdBy, paidAt: p.paidAt || null, paidMarkedBy: p.paidMarkedBy || null,
    remindedAt: p.remindedAt || null, url: payUrl(req, p),
  });
  staff.get('/payments', (req, res) => {
    const list = db.payments.filter((p) => p.status !== 'cancelled').sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'open' ? -1 : 1)).slice(0, 300);
    res.json({ payments: list.map((p) => listOut(req, p)), options: options(), howToPay: howToPay() });
  });

  async function remind(req, p) {
    const view = publicView(p);
    const url = payUrl(req, p);
    let emailed = false, emailError;
    if (p.email && mailer.configured() === 'email') {
      const out = await mailer.sendEmail({
        to: p.email,
        subject: `Payment due: ${view.amountText}, ${p.label}`,
        html: mailer.layout({
          title: `Hi ${view.name || 'there'}`,
          body: `<p>This is a reminder from Winning Ranch: <strong>${view.amountText}</strong> for ${p.label.replace(/</g, '&lt;')}${p.due ? `, due ${p.due.replace(/</g, '&lt;')}` : ''}.</p>
            ${howToPay() ? `<p>You can pay with ${howToPay().replace(/</g, '&lt;')}. The button opens the details, with Venmo ready to go.</p>` : ''}
            ${p.note ? `<p>${String(p.note).replace(/</g, '&lt;')}</p>` : ''}<p>Questions? Call (305) 409-9656.</p>`,
          button: { url, label: `Pay ${view.amountText}` },
        }),
      });
      emailed = !!out.ok; emailError = out.ok ? undefined : out.error;
    }
    let messaged = false;
    const c = chat();
    if (p.userId && c) {
      c.noteToOwner(p.userId, `Payment reminder: ${view.amountText} for ${p.label}${p.due ? `, due ${p.due}` : ''}. Pay here: ${url}`, { type: 'payment', payId: p.id });
      messaged = true;
    }
    p.remindedAt = now();
    p.reminders = (p.reminders || 0) + 1;
    await store.save();
    const sms = `Hi ${view.name || 'there'}, a reminder from Winning Ranch: ${view.amountText} for ${p.label}${p.due ? `, due ${p.due}` : ''}. Pay with Venmo or Zelle here: ${url}`;
    return { emailed, emailError, messaged, url, sms };
  }

  staff.post('/payments', async (req, res) => {
    const b = req.body || {};
    const amount = money(b.amount);
    if (!amount) return res.status(400).json({ error: 'Add the amount.' });
    const label = str(b.label, 120);
    if (!label) return res.status(400).json({ error: 'Add what it’s for, like December board.' });
    const user = b.userId ? db.users.find((u) => u.id === b.userId && u.active !== false) : null;
    if (b.userId && !user) return res.status(400).json({ error: 'Pick the boarder again.' });
    const name = user ? user.name : str(b.name, 100);
    const email = user ? user.email : str(b.email, 160).toLowerCase();
    const phone = user ? user.phone || '' : str(b.phone, 40);
    if (!name) return res.status(400).json({ error: 'Pick the boarder or add a name.' });
    if (email && !validEmail(email)) return res.status(400).json({ error: 'Check the email address.' });
    const p = create({ kind: 'reminder', userId: user ? user.id : null, name, email, phone, amount, label, due: str(b.due, 60), note: str(b.note, 300), createdBy: req.user.name, createdById: req.user.id });
    const out = await remind(req, p);
    res.status(201).json({ payment: listOut(req, p), ...out });
  });

  staff.post('/payments/:id/remind', async (req, res) => {
    const p = db.payments.find((x) => x.id === req.params.id && x.status === 'open');
    if (!p) return res.status(404).json({ error: 'Payment not found or already paid.' });
    res.json(await remind(req, p));
  });

  staff.patch('/payments/:id', async (req, res) => {
    const p = db.payments.find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Payment not found.' });
    const s = (req.body || {}).status;
    if (!['open', 'paid', 'cancelled'].includes(s)) return res.status(400).json({ error: 'Unknown status.' });
    p.status = s;
    if (s === 'paid') { p.paidAt = now(); p.paidMarkedBy = req.user.name; } else { delete p.paidAt; delete p.paidMarkedBy; }
    await store.save();
    res.json({ payment: listOut(req, p) });
  });

  // A boarder's paid request (shavings, grooming...): what they owe and how to pay, shown right after they ask
  function forRequest(req, rq, user, label) {
    if (!rq.price) return null;
    const p = create({ kind: 'request', requestId: rq.id, userId: user.id, name: user.name, email: user.email || '', phone: user.phone || '',
      amount: rq.price, label, due: 'now', createdBy: user.name });
    return { id: p.id, url: payUrl(req, p), ...publicView(p) };
  }
  // The same, for a request asked earlier (the Pay button in the boarder's list)
  function view(req, id) {
    const p = db.payments.find((x) => x.id === id);
    return p ? { id: p.id, url: payUrl(req, p), ...publicView(p) } : null;
  }
  const statusOf = (id) => ((db.payments.find((x) => x.id === id) || {}).status || null);
  const cancel = (id) => { const p = db.payments.find((x) => x.id === id && x.status === 'open'); if (p) p.status = 'cancelled'; };

  return { forEventWaiver, forRequest, view, statusOf, cancel, howToPay, options };
};
