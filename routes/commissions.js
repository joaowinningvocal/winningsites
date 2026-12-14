/* João's commissions (Randy, Dec 13): $1 per paid stall booking, counted per horse (stall).
   - Monthly boarders: $1 per client horse for every month it boards here, once that month's board is paid.
   - Event / overnight stays: $1 per stall of the stay, once the stay is paid.
   - It counts in the month the money came in. The ranch's own horses don't count.
   Nothing is charged in the app, so "paid" comes from the Payments list (a paid event payment for the same person, or a paid
   reminder for that boarder's month's board) or from the office marking it here. The office also marks what was paid to
   João, so nothing is paid twice. Kept in db.commissions; tracked separately from the Winning Vocal profit share. */
module.exports = function commissions({ staff, db, store, now, str, isDate }) {
  if (!db.commissions || typeof db.commissions !== 'object') db.commissions = {};
  const C = db.commissions;
  if (!C.marks || typeof C.marks !== 'object') C.marks = {};      // group id -> { paidOn, by, at }: the money came in
  if (!Array.isArray(C.payouts)) C.payouts = [];                   // { id, amount, month, paidOn, by, at }: paid to João
  const RATE = 1;
  const START = '2026-11';                                         // the arrangement starts with November 2026
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const monthOf = (d) => String(d || '').slice(0, 7);
  const monthName = (m) => `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
  const addMonth = (m) => { let [y, mo] = m.split('-').map(Number); mo += 1; if (mo > 12) { mo = 1; y += 1; } return `${y}-${String(mo).padStart(2, '0')}`; };
  const office = (req, res, next) => (((req.user.position || 'office') === 'office' || req.user.master) ? next() : res.status(403).json({ error: 'Only the office sees the commissions.' }));
  const horseOf = (id) => (id ? db.horses.find((h) => h.id === id) : null);
  const stallName = (id) => ((db.stalls.find((s) => s.id === id) || {}).name || id);

  // The months a stay is here: arrival day up to the day before departure (open-ended monthly stays: up to today)
  function monthsOf(b) {
    const end = b.to ? b.to : today();
    const last = b.to ? monthOf(new Date(Date.parse(b.to + 'T12:00:00Z') - 86400000).toISOString()) : monthOf(end);
    const out = []; let m = monthOf(b.from);
    while (m <= last && out.length < 60) { out.push(m); m = addMonth(m); }
    return out.filter((x) => x >= START && x <= monthOf(today()));
  }
  const counts = (b) => ['confirmed', 'completed'].includes(b.status) && !b.ours && !(b.createdBy === 'Barn sheet' && !b.name && !(b.horses || []).some(Boolean));

  // Everything that can earn a commission, grouped the way it is paid: a boarder's month, or one stay
  function groups() {
    const out = new Map();
    const pays = db.payments || [];
    // The ranch's own horses: flagged on the horse, or boarded on one of the ranch's own monthly stalls (Dec 13: Hebe, Dior, Thor, Zeb and Drogo's overnight, once picked as horses, counted as a $5 guest stay)
    // …but never a horse that also boards in a client's name (the barn sheet marked Kelli Fyles's Superstar as ours for Oct 28–30)
    const live = (db.bookings || []).filter((x) => !['cancelled', 'declined'].includes(x.status));
    const theirs = live.filter((x) => !x.ours && x.name), ourB = live.filter((x) => x.ours);
    const cIds = new Set(theirs.flatMap((x) => x.horseIds || [])), cNames = new Set(theirs.flatMap((x) => (x.horses || []).map(norm)));
    const ourIds = new Set(ourB.flatMap((x) => x.horseIds || []).filter((x) => x && !cIds.has(x)));
    const ourNames = new Set(ourB.flatMap((x) => (x.horses || []).map(norm)).filter((x) => x && !cNames.has(x)));
    for (const b of db.bookings || []) {
      if (!counts(b)) continue;
      const stalls = b.stallIds || [];
      const horses = stalls.map((sid, i) => {
        const hn = norm((b.horses || [])[i]);   // a stay typed with names only (no horse picked) still knows our horses by name
        const h = horseOf((b.horseIds || [])[i]) || (hn ? (db.horses || []).find((x) => x.active !== false && norm(x.name) === hn && (x.ours || (x.ownerId && norm(((db.users || []).find((u) => u.id === x.ownerId) || {}).name) === norm(b.name)))) : null);
        return { key: h ? h.id : `${norm(b.name)}|${norm((b.horses || [])[i]) || sid}`, name: (h && h.name) || (b.horses || [])[i] || '', stall: stallName(sid), ours: h ? !!(h.ours || ourIds.has(h.id)) : !!(hn && !b.name && ourNames.has(hn)), ownerId: h ? h.ownerId : null };
      }).filter((h) => !h.ours);
      if (!horses.length) continue;
      if ((b.kind || 'nightly') === 'monthly') {
        for (const m of monthsOf(b)) {
          const ownerId = horses.find((h) => h.ownerId) ? horses.find((h) => h.ownerId).ownerId : null;
          const who = b.name || ((db.users || []).find((u) => u.id === ownerId) || {}).name || 'Boarder';
          const id = `board:${ownerId || norm(who)}:${m}`;
          const g = out.get(id) || { id, kind: 'board', who, ownerId, forMonth: m, label: `${monthName(m)} board`, units: new Map() };
          for (const h of horses) if (!g.units.has(h.key)) g.units.set(h.key, `${h.name || 'Horse'} (${h.stall})`);
          out.set(id, g);
        }
      } else if (b.from >= `${START}-01` || (b.to || '') > `${START}-01`) {
        const id = `stay:${b.id}`;
        out.set(id, { id, kind: 'stay', who: b.name || 'Guest', forMonth: monthOf(b.from), label: `Stay ${b.from} to ${b.to || '?'}${b.ref ? ` (${b.ref})` : ''}`,
          from: b.from, to: b.to, units: new Map(horses.map((h, i) => [`${h.key}#${i}`, `${h.name || 'Stall'} (${h.stall})`])) });
      }
    }
    // when was it paid: the office's mark wins, else the Payments list
    const list = [...out.values()].map((g) => {
      let paidOn = null, source = null;
      const mk = C.marks[g.id];
      if (mk && mk.paidOn) { paidOn = mk.paidOn; source = `marked by ${mk.by}`; }
      else if (g.kind === 'stay') {
        const p = pays.filter((x) => x.kind === 'event' && x.status === 'paid' && x.paidAt && norm(x.name) && norm(x.name) === norm(g.who) && Math.abs(Date.parse(x.createdAt) - Date.parse(g.from + 'T12:00:00Z')) < 45 * 86400000).sort((a, c) => a.paidAt.localeCompare(c.paidAt))[0];
        if (p) { paidOn = p.paidAt.slice(0, 10); source = `Payments: ${p.label}`; }
      } else {
        const mn = MONTHS[+g.forMonth.slice(5, 7) - 1].toLowerCase();
        const p = pays.filter((x) => x.status === 'paid' && x.paidAt && ((g.ownerId && x.userId === g.ownerId) || (norm(x.name) && norm(x.name) === norm(g.who))) && /board/i.test(x.label || '') && String(x.label || '').toLowerCase().includes(mn)).sort((a, c) => a.paidAt.localeCompare(c.paidAt))[0];
        if (p) { paidOn = p.paidAt.slice(0, 10); source = `Payments: ${p.label}`; }
      }
      const units = [...g.units.values()], payout = C.payouts.find((x) => x.id === g.id) || null;
      return { id: g.id, kind: g.kind, who: g.who, label: g.label, forMonth: g.forMonth, units, qty: units.length, amount: units.length * RATE,
        paidOn, month: paidOn ? monthOf(paidOn) : null, source, status: payout ? 'paid' : paidOn ? 'confirmed' : 'pending', payout };
    });
    return list.sort((a, b) => (a.forMonth.localeCompare(b.forMonth)) || a.who.localeCompare(b.who));
  }

  staff.get('/commissions', office, (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? req.query.month : monthOf(today());
    const all = groups(), sum = (l) => l.reduce((s, x) => s + x.amount, 0);
    const confirmed = all.filter((x) => x.status === 'confirmed' && x.month === month), paid = all.filter((x) => x.status === 'paid' && x.month === month);
    const months = {}; for (const x of all.filter((y) => y.month)) { const m = months[x.month] = months[x.month] || { month: x.month, name: monthName(x.month), confirmed: 0, paid: 0 }; m[x.status] += x.amount; }
    res.json({ month, monthName: monthName(month), start: START,
      rule: `$${RATE} per paid stall booking, per horse: monthly boarders every month they board (once that month is paid), event and overnight stays per stall (once the stay is paid). Counted in the month the money came in. The ranch's own horses don't count.`,
      confirmed, paid, pending: all.filter((x) => x.status === 'pending'),
      totals: { confirmed: sum(confirmed), paid: sum(paid), pending: sum(all.filter((x) => x.status === 'pending')), unpaidAll: sum(all.filter((x) => x.status === 'confirmed')) },
      months: Object.values(months).sort((a, b) => b.month.localeCompare(a.month)) });
  });

  // the office: the money for this came in on <day> (or undo)
  staff.post('/commissions/mark', office, async (req, res) => {
    const b = req.body || {}, id = str(b.id, 200);
    const g = groups().find((x) => x.id === id);
    if (!g) return res.status(404).json({ error: 'Not found. Refresh and try again.' });
    if (g.payout) return res.status(409).json({ error: 'This one was already paid to João. Undo that first.' });
    if (b.undo) { delete C.marks[id]; await store.save(); return res.json({ ok: true }); }
    if (!isDate(b.paidOn)) return res.status(400).json({ error: 'Pick the day the money came in.' });
    if (b.paidOn > today()) return res.status(400).json({ error: 'That day hasn’t happened yet.' });
    C.marks[id] = { paidOn: b.paidOn, by: req.user.name, at: now() };
    await store.save();
    res.json({ ok: true });
  });

  // the office: these were paid to João (or undo). Each one can be paid once.
  staff.post('/commissions/payout', office, async (req, res) => {
    const b = req.body || {}, ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map((x) => str(String(x), 200)).filter(Boolean))];
    if (!ids.length) return res.status(400).json({ error: 'Pick at least one.' });
    if (b.undo) { const before = C.payouts.length; C.payouts = C.payouts.filter((x) => !ids.includes(x.id)); await store.save(); return res.json({ ok: true, undone: before - C.payouts.length }); }
    const paidOn = isDate(b.paidOn) ? b.paidOn : today();
    const all = new Map(groups().map((x) => [x.id, x])), added = [], skipped = [];
    for (const id of ids) {
      const g = all.get(id);
      if (!g || g.status !== 'confirmed') { skipped.push(id); continue; }
      const rec = { id, amount: g.amount, month: g.month, who: g.who, label: g.label, paidOn, by: req.user.name, at: now() };
      C.payouts.push(rec); added.push(rec);
    }
    await store.save();
    res.json({ ok: true, added: added.length, skipped });
  });

  return { groups };
};
