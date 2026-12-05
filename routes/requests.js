/* Boarder requests (Randy, Dec 2), mounted on the ranch router (/api/ranch/...).
   A boarder asks for something from the app (Home → Requests):
   - Complimentary (blanket, turn out, fly mask, Magnawave or PEMF self request) and paid ones (shavings, pellets,
     assisted grooming, bathing, PEMF, Magnawave) are tasks for the ranch hands: a card in the Workers chat on the day
     it's for (right away when it's for today, at 6 AM when it's for a later day), with a notification to their phones.
     Whoever does it taps Done and takes a photo; the photo goes to the boarder's chat with the ranch as proof, and
     that closes the task.
   - Paid ones also show how to pay (Venmo, Zelle) as soon as they're asked for; the office marks them paid in Payments.
   - Training (horse, horse and rider) goes to the trainer (Shelby, the lesson program) with the boarder's name and phone,
     by email and on her phone, so she calls to schedule it. The price is set with her.
   The menu and prices are below; Randy and Jenna change them by asking. */
const path = require('path');
const H = require('../lib/hours');

const FREE = 'free', PAID = 'paid', TRAINING = 'training';
const MENU = [
  { id: 'blanket', kind: FREE, title: 'Request Blanket' },
  { id: 'magnawave-self', kind: FREE, title: 'Magnawave Self Request' },
  { id: 'pemf-self', kind: FREE, title: 'PEMF / Massage / Heat Blanket Self Request' },
  { id: 'turnout', kind: FREE, title: 'Turn Out' },
  { id: 'fly-mask', kind: FREE, title: 'Fly Mask' },
  { id: 'shavings', kind: PAID, title: 'Request Shavings', price: 15 },
  { id: 'pellets', kind: PAID, title: 'Request Bedding Pellets', price: 15 },
  { id: 'groom-30', kind: PAID, title: 'Grooming Assisted 1/2 hour', price: 20 },
  { id: 'groom-60', kind: PAID, title: 'Grooming Assisted 1 hour', price: 30 },
  { id: 'bath-60', kind: PAID, title: 'Bathing Assisted 1 hour', price: 30 },
  { id: 'pemf-30', kind: PAID, title: 'PEMF / Massage / Heat Blanket Assisted 1/2 hour', price: 20 },
  { id: 'pemf-60', kind: PAID, title: 'PEMF / Massage / Heat Blanket Assisted 1 hour', price: 30 },
  { id: 'magnawave-30', kind: PAID, title: 'Magnawave Assisted 1/2 hour', price: 20 },
  { id: 'magnawave-60', kind: PAID, title: 'Magnawave Assisted 1 hour', price: 30 },
  { id: 'train-horse-30', kind: TRAINING, title: 'Training Horse 1/2 hour' },
  { id: 'train-horse-60', kind: TRAINING, title: 'Training Horse 1 hour' },
  { id: 'train-rider-60', kind: TRAINING, title: 'Training Horse and Rider 1 hour' },
];
const WHEN = { any: 'Anytime', am: 'Morning', pm: 'Afternoon' };
const ANNOUNCE_AT = '06:00'; // a task for a later day shows up in the Workers chat that morning

module.exports = function requests({ r, db, store, auth, newId, now, str, isDate, mediaUpload, removeFile, mailer, origin, chatApi, payApi, push, stallName }) {
  if (!Array.isArray(db.requests)) db.requests = [];
  const isStaff = (u) => !!u && u.role === 'staff';
  const isTeam = (u) => isStaff(u) && (u.position || 'office') !== 'lessons';
  const isLead = (u) => isStaff(u) && (['manager', 'office'].includes(u.position || 'office') || !!u.master);
  const isTrainer = (u) => isStaff(u) && u.position === 'lessons' && u.active !== false;
  const trainers = () => db.users.filter((u) => isTrainer(u) && !u.demo);
  const item = (id) => MENU.find((x) => x.id === id);
  const usd = (n) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceText = (it) => (it.kind === FREE ? 'Complimentary' : it.kind === PAID ? usd(it.price) : 'Price to be determined');
  const userOf = (id) => db.users.find((u) => u.id === id);
  const horseOf = (id) => db.horses.find((h) => h.id === id);
  const today = () => H.laDay();
  const dayText = (d) => (d === today() ? 'today' : d === H.addDays(today(), 1) ? 'tomorrow' : H.fmtDay(d));
  const horseText = (h) => (h ? `${h.name}${stallName(h) ? ` (${stallName(h)})` : ''}` : '');
  const isTask = (q) => q.kind !== TRAINING;

  // Who sees what: the boarder their own; the ranch team the tasks; the trainer the training; managers and the office all
  const canSee = (u, q) => !!u && (q.userId === u.id || (isTask(q) ? isTeam(u) : isTrainer(u) || isLead(u)));
  const canDo = (u, q) => ['requested', 'scheduled'].includes(q.status) && (isTask(q) ? isTeam(u) : isTrainer(u) || isLead(u));
  const canCancel = (u, q) => ['requested', 'scheduled'].includes(q.status) && (q.userId === u.id || isLead(u) || (!isTask(q) && isTrainer(u)));

  const out = (u, q) => {
    const owner = userOf(q.userId) || {};
    const h = horseOf(q.horseId);
    const pay = q.paymentId ? payApi.statusOf(q.paymentId) : null;
    return {
      id: q.id, item: q.item, title: q.title, kind: q.kind, price: q.price || null, priceText: priceText(item(q.item) || q),
      horse: h ? { id: h.id, name: h.name, stall: stallName(h) } : null, day: q.day, dayText: dayText(q.day), when: q.when, whenText: WHEN[q.when] || 'Anytime',
      note: q.note, status: q.status, at: q.at, by: owner.name || 'A boarder',
      ...(isStaff(u) ? { phone: owner.phone || '', email: owner.email || '' } : {}),
      scheduled: q.scheduled || '', doneBy: q.doneBy || '', doneAt: q.doneAt || null, doneNote: q.doneNote || '',
      photos: (q.photos || []).map((f) => `/api/ranch/chat-media/${f}`),
      payment: pay ? { id: q.paymentId, status: pay } : null,
      can: { done: canDo(u, q), cancel: canCancel(u, q), schedule: !isTask(q) && canDo(u, q) && q.status === 'requested' },
    };
  };

  // ---- the task in the Workers chat (on the day it's for)
  function announce(q) {
    if (q.announcedAt || !isTask(q) || q.status !== 'requested') return;
    const h = horseOf(q.horseId);
    const owner = userOf(q.userId) || {};
    q.announcedAt = now();
    const text = `Task for ${dayText(q.day)}${q.when !== 'any' ? ` (${WHEN[q.when].toLowerCase()})` : ''}: ${q.title}${h ? ` for ${horseText(h)}` : ''}. From ${owner.name || 'a boarder'}.${q.note ? ` Note: ${q.note}` : ''} Tap Done and take a photo when it’s done.`;
    const m = chatApi.postTask(q.id, q.userId, text);
    if (m) q.messageId = m.id;
  }
  // Later days: in the Workers chat at 6 AM that day (checked every few minutes, and when the server starts)
  async function announceDue() {
    if (H.laHM() < ANNOUNCE_AT) return;
    const due = db.requests.filter((q) => isTask(q) && q.status === 'requested' && !q.announcedAt && q.day <= today());
    if (!due.length) return;
    due.forEach(announce);
    await store.save();
  }
  setInterval(() => announceDue().catch((e) => console.error('[requests] announce failed:', e.message)), 5 * 60e3).unref();
  setTimeout(() => announceDue().catch(() => {}), 5000).unref();

  // How a task card in the chat looks to this person
  chatApi.setTaskView((u, id) => {
    const q = db.requests.find((x) => x.id === id);
    if (!q) return null;
    return { id: q.id, status: q.status, title: q.title, doneBy: q.doneBy || '', canDone: canDo(u, q), photos: (q.photos || []).map((f) => `/api/ranch/chat-media/${f}`) };
  });

  // ---- training: to the trainer, with the boarder's name and phone so she calls to schedule it
  async function toTrainer(req, q) {
    const owner = userOf(q.userId) || {};
    const h = horseOf(q.horseId);
    const line = `${owner.name} asked for ${q.title}${h ? ` for ${h.name}` : ''}${q.day ? ` (preferred day ${dayText(q.day)}${q.when !== 'any' ? `, ${WHEN[q.when].toLowerCase()}` : ''})` : ''}.`;
    const ts = trainers();
    push.sendMany(ts.map((u) => u.id), { title: 'Training request', body: `${line} Call ${owner.phone || owner.email || 'them'} to schedule.`, data: { type: 'training', requestId: q.id } });
    let emailed = 0;
    if (mailer.configured() === 'email') {
      const esc = (v) => String(v || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      for (const t of ts.filter((x) => x.email)) {
        const r0 = await mailer.sendEmail({
          to: t.email,
          subject: `Training request: ${owner.name}, ${q.title}`,
          html: mailer.layout({
            title: 'Training request',
            body: `<p>${esc(line)} Please get in touch to schedule it.</p>
              <p><strong>${esc(owner.name)}</strong><br>${owner.phone ? `Phone: <a href="tel:${esc(owner.phone)}">${esc(owner.phone)}</a><br>` : ''}${owner.email ? `Email: <a href="mailto:${esc(owner.email)}">${esc(owner.email)}</a>` : ''}</p>
              ${h ? `<p>Horse: ${esc(horseText(h))}</p>` : ''}${q.note ? `<p>Note: ${esc(q.note)}</p>` : ''}
              <p>When it’s set, mark it scheduled in the app (Home → Training requests) so ${esc(String(owner.name || '').split(' ')[0])} sees the day.</p>`,
            button: { url: `${origin(req)}/#/requests`, label: 'Open training requests' },
          }),
        }).catch((e) => ({ ok: false, error: e.message }));
        if (r0 && r0.ok) emailed++;
      }
    }
    chatApi.noteToManagement(`🏇 ${line} Sent to ${ts.map((t) => t.name.split(' ')[0]).join(', ') || 'the trainer (nobody is set up as the lesson program)'}.`, { requestId: q.id });
    return { trainers: ts.map((t) => t.name.split(' ')[0]), emailed };
  }

  // ---- the menu, for the boarder's screen
  r.get('/requests/menu', auth.requireUser, (req, res) => {
    const u = req.user;
    const horses = db.horses.filter((h) => h.active !== false && h.ownerId === u.id).map((h) => ({ id: h.id, name: h.name }));
    res.json({ menu: MENU.map((x) => ({ ...x, priceText: priceText(x) })), horses, howToPay: payApi.howToPay(), trainer: trainers().map((t) => t.name.split(' ')[0]).join(' or ') || 'the trainer' });
  });

  // ---- a boarder asks
  r.post('/requests', auth.requireUser, async (req, res) => {
    const u = req.user;
    if (u.role !== 'owner') return res.status(403).json({ error: 'Requests are for boarders.' });
    if (req.viewAs) return res.status(403).json({ error: 'Stop the preview first.' });
    const b = req.body || {};
    const it = item(b.item);
    if (!it) return res.status(400).json({ error: 'Pick what you need.' });
    const mine = db.horses.filter((h) => h.active !== false && h.ownerId === u.id);
    const h = mine.find((x) => x.id === b.horseId) || (mine.length === 1 ? mine[0] : null);
    if (mine.length > 1 && !h) return res.status(400).json({ error: 'Pick the horse.' });
    const day = isDate(b.day) ? b.day : today();
    if (day < today()) return res.status(400).json({ error: 'Pick today or a later day.' });
    if (day > H.addDays(today(), 60)) return res.status(400).json({ error: 'Pick a day in the next two months.' });
    const q = {
      id: newId(), item: it.id, kind: it.kind, title: it.title, price: it.price || null, userId: u.id, horseId: h ? h.id : null,
      day, when: WHEN[b.when] ? b.when : 'any', note: str(b.note, 500), status: 'requested', at: now(),
    };
    db.requests.push(q);
    let pay = null, trainer = null;
    if (it.kind === PAID) {
      pay = payApi.forRequest(req, q, u, `${it.title}${h ? `, ${h.name}` : ''}`);
      if (pay) q.paymentId = pay.id;
    }
    if (isTask(q)) {
      if (day <= today()) announce(q);
      chatApi.noteToOwner(u.id, `📋 You asked for ${it.title}${h ? ` for ${h.name}` : ''}, ${dayText(day)}. The team gets it ${day <= today() ? 'now' : 'that morning'}, and you’ll get a photo here when it’s done.`, { requestId: q.id });
    } else {
      trainer = await toTrainer(req, q);
      chatApi.noteToOwner(u.id, `🏇 You asked for ${it.title}${h ? ` for ${h.name}` : ''}. ${trainer.trainers.join(' or ') || 'The trainer'} will call you to schedule it.`, { requestId: q.id });
    }
    await store.save();
    res.status(201).json({ request: out(u, q), pay, trainer: trainer ? trainer.trainers.join(' or ') : null });
  });

  // ---- lists: the boarder's own; the team's tasks; the trainer's training
  r.get('/requests', auth.requireUser, (req, res) => {
    const u = req.user;
    const list = db.requests.filter((q) => canSee(u, q) && (u.role === 'owner' ? q.userId === u.id : true));
    const recent = H.addDays(today(), -14);
    const open = list.filter((q) => ['requested', 'scheduled'].includes(q.status)).sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at));
    const closed = list.filter((q) => !['requested', 'scheduled'].includes(q.status) && (q.doneAt || q.cancelledAt || q.at).slice(0, 10) >= recent)
      .sort((a, b) => (b.doneAt || b.cancelledAt || b.at).localeCompare(a.doneAt || a.cancelledAt || a.at));
    res.json({ today: today(), open: open.map((q) => out(u, q)), closed: closed.slice(0, 60).map((q) => out(u, q)) });
  });

  // The pay details again (the boarder's Pay button)
  r.get('/requests/:id/pay', auth.requireUser, (req, res) => {
    const q = db.requests.find((x) => x.id === req.params.id);
    if (!q || !canSee(req.user, q) || !q.paymentId) return res.status(404).json({ error: 'Nothing to pay for this one.' });
    res.json({ pay: payApi.view(req, q.paymentId) });
  });

  // ---- done: a task needs a photo (it goes to the boarder as proof); training can be closed without one
  r.post('/requests/:id/done', auth.requireUser, mediaUpload, async (req, res) => {
    const files = req.files || [];
    const drop = () => files.forEach((f) => removeFile('private', f.filename));
    const q = db.requests.find((x) => x.id === req.params.id);
    if (!q || !canSee(req.user, q)) { drop(); return res.status(404).json({ error: 'Request not found.' }); }
    if (!canDo(req.user, q)) { drop(); return res.status(q.status === 'done' ? 409 : 403).json({ error: q.status === 'done' ? `${q.doneBy || 'Someone'} already did this one.` : 'You can’t close this one.' }); }
    if (req.viewAs) { drop(); return res.status(403).json({ error: 'Stop the preview first.' }); }
    const photos = files.filter((f) => /^image\//.test(f.mimetype));
    if (isTask(q) && !photos.length) { drop(); return res.status(400).json({ error: 'Take a photo of it done: the boarder gets it as proof.' }); }
    const note = str((req.body || {}).note, 500);
    const h = horseOf(q.horseId);
    q.status = 'done'; q.doneAt = now(); q.doneBy = req.user.name; q.doneById = req.user.id; q.doneNote = note;
    q.photos = files.map((f) => f.filename);
    const media = files.map((f) => ({ file: f.filename, type: /^video\//.test(f.mimetype) ? 'video' : 'image' }));
    const text = `✅ Done: ${q.title}${h ? ` for ${h.name}` : ''}.${note ? ` ${note}` : ''}`;
    if (media.length) chatApi.photoToOwner(q.userId, req.user, text, media);
    else chatApi.noteToOwner(q.userId, text, { requestId: q.id });
    await store.save();
    res.json({ request: out(req.user, q) });
  });

  // ---- training: scheduled for a day; anyone who can see it: cancel
  r.patch('/requests/:id', auth.requireUser, async (req, res) => {
    const q = db.requests.find((x) => x.id === req.params.id);
    if (!q || !canSee(req.user, q)) return res.status(404).json({ error: 'Request not found.' });
    if (req.viewAs) return res.status(403).json({ error: 'Stop the preview first.' });
    const b = req.body || {};
    const view = out(req.user, q);
    const h = horseOf(q.horseId);
    if (b.action === 'schedule' && view.can.schedule) {
      const when = str(b.scheduled, 120);
      if (!when) return res.status(400).json({ error: 'Write the day and time, like Saturday at 9 AM.' });
      q.status = 'scheduled'; q.scheduled = when; q.scheduledBy = req.user.name;
      chatApi.noteToOwner(q.userId, `📅 ${q.title}${h ? ` for ${h.name}` : ''} is scheduled: ${when}, with ${req.user.name.split(' ')[0]}.`, { requestId: q.id });
    } else if (b.action === 'cancel' && view.can.cancel) {
      q.status = 'cancelled'; q.cancelledAt = now(); q.cancelledBy = req.user.name;
      if (q.paymentId) payApi.cancel(q.paymentId);
      if (req.user.id === q.userId) {
        if (q.announcedAt || !isTask(q)) chatApi.noteToManagement(`${req.user.name} cancelled ${q.title}${h ? ` for ${h.name}` : ''} (${dayText(q.day)}).`, { requestId: q.id });
      } else chatApi.noteToOwner(q.userId, `${q.title}${h ? ` for ${h.name}` : ''} (${dayText(q.day)}) was cancelled by the ranch.${b.note ? ` ${str(b.note, 300)}` : ''} Questions? Message us here.`, { requestId: q.id });
    } else return res.status(400).json({ error: 'That can’t be done here.' });
    await store.save();
    res.json({ request: out(req.user, q) });
  });

  // For the Home screens
  return {
    counts: (u) => {
      const open = db.requests.filter((q) => ['requested', 'scheduled'].includes(q.status) && canSee(u, q));
      if (u.role === 'owner') return { open: open.filter((q) => q.userId === u.id).length };
      const tasks = open.filter((q) => isTask(q) && q.day <= today());
      return { today: isTeam(u) ? tasks.length : 0, training: open.filter((q) => !isTask(q) && q.status === 'requested').length };
    },
    menu: MENU,
  };
};
