/* Each horse's health log (Randy and João, Nov 2026), mounted on the ranch router (/api/ranch/...).
   - Problems the team flags ("Limping front left", urgent / soon / keep an eye on it), with photos and a history of
     follow-ups until someone resolves it. Barn Management hears about every one (chat + phones). A problem flagged by a
     ranch hand stays inside the team until a manager or the office taps "Tell the owner" (a false alarm never scares
     an owner); one flagged by a manager or the office can be shared right away.
   - Service requests from the owner (vet, farrier, dentist, chiropractor, other) with a preferred day: the team sees them
     in the owner's chat and here, schedules them and marks them done; the owner follows each step.
   - Records the team keeps: vet visit, farrier, vaccine, deworming, dental, note. Owners always see these.
   Photos are private: only people who can see the horse (and the entry) open them. */
const path = require('path');

const ISSUE = 'issue', REQUEST = 'request';
const RECORDS = ['vet', 'farrier', 'vaccine', 'deworm', 'dental', 'note'];
const SERVICES = ['vet', 'farrier', 'dentist', 'chiro', 'other'];
const SEVERITY = ['watch', 'soon', 'urgent'];
const LABEL = {
  vet: 'Vet visit', farrier: 'Farrier', vaccine: 'Vaccine', deworm: 'Deworming', dental: 'Dental', note: 'Note',
  dentist: 'Dentist', chiro: 'Chiropractor', other: 'Other service',
  watch: 'Keep an eye on it', soon: 'Needs attention soon', urgent: 'Urgent',
};

module.exports = function health({ r, db, store, auth, newId, now, str, isDate, uploads, mediaUpload, removeFile, stallName, chatApi, push }) {
  if (!db.health) db.health = [];
  const isStaff = (u) => !!u && u.role === 'staff';
  const isLead = (u) => isStaff(u) && (['manager', 'office'].includes(u.position || 'office') || u.master);
  const horseOf = (id) => db.horses.find((h) => h.id === id);
  const canSeeHorse = (u, h) => !!(u && h && (isStaff(u) || h.ownerId === u.id));
  // Owners see records and their own requests; problems only once the team shared them
  const visible = (u, e) => isStaff(u) || e.kind !== ISSUE || !!e.shared;
  const where = (h) => `${h.name}${stallName(h) ? ` (${stallName(h)})` : ''}`;
  const media = (e) => (e.media || []).map((m) => ({ type: m.type, url: `/api/ranch/health-media/${m.file}` }));
  const out = (u, e) => ({
    id: e.id, horseId: e.horseId, kind: e.kind, title: e.title, details: e.details, severity: e.severity || null, service: e.service || null,
    status: e.status || null, date: e.date || null, shared: !!e.shared, by: e.by, at: e.at, media: media(e),
    log: (e.log || []).map((x) => ({ at: x.at, by: x.by, text: x.text, status: x.status || null })),
    can: {
      resolve: isStaff(u) && e.kind === ISSUE && e.status === 'open',
      share: isLead(u) && e.kind === ISSUE && !e.shared,
      schedule: isStaff(u) && e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status),
      done: isStaff(u) && e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status),
      cancel: e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status) && (isStaff(u) || e.byId === u.id),
      follow: isStaff(u) && ((e.kind === ISSUE && e.status === 'open') || (e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status))),
    },
  });
  const summary = (u, h) => {
    const list = db.health.filter((e) => e.horseId === h.id && visible(u, e));
    const last = (k) => list.filter((e) => (e.kind === k || (e.kind === REQUEST && e.service === k && e.status === 'done'))).map((e) => e.date || e.at.slice(0, 10)).sort().pop() || null;
    return {
      openIssues: list.filter((e) => e.kind === ISSUE && e.status === 'open').length,
      urgent: list.some((e) => e.kind === ISSUE && e.status === 'open' && e.severity === 'urgent'),
      requests: list.filter((e) => e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status)).length,
      lastVet: last('vet'), lastFarrier: last('farrier'),
      next: list.filter((e) => e.kind === REQUEST && e.status === 'scheduled' && e.date).map((e) => ({ date: e.date, what: LABEL[e.service] })).sort((a, b) => a.date.localeCompare(b.date))[0] || null,
    };
  };

  r.get('/horses/:id/health', auth.requireUser, (req, res) => {
    const h = horseOf(req.params.id);
    if (!canSeeHorse(req.user, h)) return res.status(404).json({ error: 'Horse not found.' });
    const list = db.health.filter((e) => e.horseId === h.id && visible(req.user, e))
      .sort((a, b) => (b.date || b.at).localeCompare(a.date || a.at) || b.at.localeCompare(a.at));
    res.json({ summary: summary(req.user, h), entries: list.map((e) => out(req.user, e)), labels: LABEL, staff: isStaff(req.user), lead: isLead(req.user) });
  });

  // New entry: the team flags a problem or adds a record; an owner asks for a service
  r.post('/horses/:id/health', auth.requireUser, mediaUpload, async (req, res) => {
    const files = req.files || [];
    const drop = () => files.forEach((f) => removeFile('private', f.filename));
    const h = horseOf(req.params.id);
    if (!canSeeHorse(req.user, h)) { drop(); return res.status(404).json({ error: 'Horse not found.' }); }
    if (req.viewAs) { drop(); return res.status(403).json({ error: 'Stop the preview first.' }); }
    const b = req.body || {};
    const kind = String(b.kind || '');
    const staff = isStaff(req.user);
    if (!staff && kind !== REQUEST) { drop(); return res.status(403).json({ error: 'Owners can ask for a service; the team keeps the records.' }); }
    if (![ISSUE, REQUEST, ...RECORDS].includes(kind)) { drop(); return res.status(400).json({ error: 'Pick what this is.' }); }
    const title = str(b.title, 120), details = str(b.details, 2000);
    const date = isDate(b.date) ? b.date : '';
    const e = { id: newId(), horseId: h.id, kind, title, details, by: req.user.name, byId: req.user.id, at: now(),
      media: files.map((f) => ({ file: f.filename, type: /^video\//.test(f.mimetype) ? 'video' : 'image' })), log: [] };
    if (kind === ISSUE) {
      if (!title) { drop(); return res.status(400).json({ error: 'Say what’s wrong, like “Limping front left”.' }); }
      e.severity = SEVERITY.includes(b.severity) ? b.severity : 'soon';
      e.status = 'open';
      e.shared = isLead(req.user) && String(b.share) === 'true';
    } else if (kind === REQUEST) {
      e.service = SERVICES.includes(b.service) ? b.service : 'other';
      e.title = title || LABEL[e.service];
      e.status = 'requested';
      e.date = date;
    } else {
      if (!title && !details) { drop(); return res.status(400).json({ error: 'Write what was done.' }); }
      e.title = title || LABEL[kind];
      e.date = date || now().slice(0, 10);
    }
    db.health.push(e);
    // Who hears about it
    if (kind === ISSUE) {
      chatApi.noteToManagement(`${e.severity === 'urgent' ? '🚨' : '⚠️'} ${req.user.name} flagged ${where(h)}: ${e.title}${e.severity === 'urgent' ? ' (urgent)' : ''}`, { horseId: h.id });
      if (e.shared) chatApi.noteToOwner(h.ownerId, `Health note for ${h.name}: ${e.title}. The team is on it.`, { horseId: h.id });
    } else if (kind === REQUEST) {
      const ask = `${req.user.name} asked for ${LABEL[e.service].toLowerCase()} for ${h.name}${e.date ? ` (preferred day ${e.date})` : ''}${details ? `: ${details.slice(0, 120)}` : ''}`;
      if (!staff) chatApi.noteToOwner(h.ownerId, `🩺 ${ask}`, { horseId: h.id });
      chatApi.noteToManagement(`🩺 ${ask}`, { horseId: h.id });
    }
    await store.save();
    res.status(201).json({ entry: out(req.user, e) });
  });

  // Follow-ups: resolve a problem, tell the owner, schedule / finish / cancel a request, or just add a note
  r.patch('/health/:id', auth.requireUser, async (req, res) => {
    const e = db.health.find((x) => x.id === req.params.id);
    const h = e && horseOf(e.horseId);
    if (!e || !canSeeHorse(req.user, h) || !visible(req.user, e)) return res.status(404).json({ error: 'Not found.' });
    const b = req.body || {};
    const act = String(b.action || '');
    const view = out(req.user, e);
    const text = str(b.note, 1000);
    const add = (status, t) => e.log.push({ at: now(), by: req.user.name, text: t || '', ...(status ? { status } : {}) });
    if (act === 'resolve' && view.can.resolve) {
      e.status = 'resolved'; e.resolvedAt = now(); add('resolved', text);
      if (e.shared) chatApi.noteToOwner(h.ownerId, `${h.name}: “${e.title}” is resolved.${text ? ` ${text}` : ''}`, { horseId: h.id });
    } else if (act === 'share' && view.can.share) {
      e.shared = true; add(null, 'Shared with the owner');
      chatApi.noteToOwner(h.ownerId, `Health note for ${h.name}: ${e.title}.${text ? ` ${text}` : ' The team is on it.'}`, { horseId: h.id });
    } else if (act === 'schedule' && view.can.schedule) {
      if (!isDate(b.date)) return res.status(400).json({ error: 'Pick the day.' });
      e.status = 'scheduled'; e.date = b.date; add('scheduled', text);
      chatApi.noteToOwner(h.ownerId, `📅 ${LABEL[e.service]} for ${h.name} is scheduled for ${b.date}.${text ? ` ${text}` : ''}`, { horseId: h.id });
    } else if (act === 'done' && view.can.done) {
      e.status = 'done'; e.date = isDate(b.date) ? b.date : now().slice(0, 10); add('done', text);
      chatApi.noteToOwner(h.ownerId, `✅ ${LABEL[e.service]} for ${h.name} is done.${text ? ` ${text}` : ''}`, { horseId: h.id });
    } else if (act === 'cancel' && view.can.cancel) {
      e.status = 'cancelled'; add('cancelled', text);
      if (isStaff(req.user)) chatApi.noteToOwner(h.ownerId, `${LABEL[e.service]} for ${h.name} was cancelled.${text ? ` ${text}` : ''}`, { horseId: h.id });
      else chatApi.noteToManagement(`${req.user.name} cancelled the ${LABEL[e.service].toLowerCase()} request for ${where(h)}.`, { horseId: h.id });
    } else if (act === 'note' && view.can.follow && text) {
      add(null, text);
    } else return res.status(400).json({ error: 'That can’t be done here.' });
    await store.save();
    res.json({ entry: out(req.user, e) });
  });

  r.get('/health-media/:file', auth.requireUser, (req, res) => {
    const file = path.basename(req.params.file);
    const e = db.health.find((x) => (x.media || []).some((m) => m.file === file));
    const h = e && horseOf(e.horseId);
    if (!e || !canSeeHorse(req.user, h) || !visible(req.user, e)) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400').sendFile(path.join(uploads, 'private', file));
  });

  // The team's list: every open problem and service request, urgent first
  r.get('/health/open', auth.requireUser, (req, res) => {
    if (!isStaff(req.user)) return res.status(403).json({ error: 'Team only.' });
    const rank = (e) => (e.kind === ISSUE ? { urgent: 0, soon: 1, watch: 2 }[e.severity] : 3);
    const list = db.health.filter((e) => (e.kind === ISSUE && e.status === 'open') || (e.kind === REQUEST && ['requested', 'scheduled'].includes(e.status)))
      .filter((e) => horseOf(e.horseId)).sort((a, b) => rank(a) - rank(b) || b.at.localeCompare(a.at));
    res.json({ entries: list.map((e) => ({ ...out(req.user, e), horse: { id: e.horseId, name: horseOf(e.horseId).name, stall: stallName(horseOf(e.horseId)) } })), labels: LABEL });
  });

  // For the Home screens: open problems / requests counts, and a horse's summary line
  return {
    counts: (u) => {
      if (!isStaff(u)) return null;
      const open = db.health.filter((e) => horseOf(e.horseId) && e.kind === ISSUE && e.status === 'open');
      return { issues: open.length, urgent: open.filter((e) => e.severity === 'urgent').length, requests: db.health.filter((e) => horseOf(e.horseId) && e.kind === REQUEST && e.status === 'requested').length };
    },
    summary,
  };
};
