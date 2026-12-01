/* The pay page (pay.html?p=…&k=…): what's owed, Venmo with the amount filled in, and where to send it with Zelle.
   Same content as the pop-up after signing an event boarding agreement (public/js/sign.js). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const params = new URLSearchParams(location.search);
  const root = $('#pay-root');
  fetch(`/api/ranch/pay/${encodeURIComponent(params.get('p') || '')}?k=${encodeURIComponent(params.get('k') || '')}`)
    .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
    .then(({ ok, d: p }) => {
      if (!ok) { $('#pay-who').textContent = p.error || 'This payment link doesn’t work.'; root.hidden = true; return; }
      $('#pay-who').textContent = p.name ? `Hi ${p.name}, here is how to pay Winning Ranch.` : 'Here is how to pay Winning Ranch.';
      if (p.status === 'paid') { root.innerHTML = `<h2>Paid</h2><p>${esc(p.amountText)} for ${esc(p.label)}. Thank you!</p>`; return; }
      root.innerHTML = `<p class="pay__amt">${esc(p.amountText)}</p><p class="pay__what">${esc(p.label)}${p.due && p.due !== 'now' ? `, due ${esc(p.due)}` : ''}</p>
        ${p.totalText && p.totalText !== p.amountText ? `<p class="muted">Total ${esc(p.totalText)}${p.balanceText ? `; the balance of ${esc(p.balanceText)} is due ${esc(p.balanceDue || 'later')}` : ''}.</p>` : ''}
        ${p.venmo ? `<a class="btn btn--red pay__btn" href="${esc(p.venmo.url)}" target="_blank" rel="noopener">Pay ${esc(p.amountText)} with Venmo</a>
          ${p.venmo.fullUrl ? `<a class="btn pay__btn" href="${esc(p.venmo.fullUrl)}" target="_blank" rel="noopener">Pay the full ${esc(p.totalText)} with Venmo</a>` : ''}
          <p class="muted pay__small">Venmo: @${esc(p.venmo.handle)}</p>` : ''}
        ${p.zelle ? `<div class="pay__zelle"><strong>Zelle</strong><p>Send ${esc(p.amountText)} to <b>${esc(p.zelle.to)}</b>${p.zelle.name ? ` (${esc(p.zelle.name)})` : ''} from your bank&rsquo;s app.</p>
          <button class="btn pay__btn" type="button" data-copy="${esc(p.zelle.to)}">Copy ${/@/.test(p.zelle.to) ? 'the email' : 'the number'}</button></div>` : ''}
        ${p.other ? `<p class="muted">${esc(p.other)}</p>` : ''}
        ${!p.venmo && !p.zelle && !p.other ? '<p>Call (305) 409-9656 to pay.</p>' : ''}
        <p class="muted pay__small">Put “${esc(p.note)}” in the note so the ranch knows what it&rsquo;s for. Questions? Call <a class="textlink" href="tel:+13054099656">(305) 409-9656</a>.</p>`;
      root.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-copy]');
        if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch (_) { b.textContent = b.dataset.copy; }
      });
    })
    .catch(() => { $('#pay-who').textContent = 'This page didn’t load. Refresh, or call (305) 409-9656.'; });
}());
