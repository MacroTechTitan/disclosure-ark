// Vercel serverless function: emails major-gift ($10,000+) enquiries to ISILP.
// Env vars (set in Vercel): RESEND_API_KEY, MAIL_FROM (e.g. "Disclosure Ark <donations@disclosureark.org>"), MAIL_TO (default info@isilp.org)
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => String(s || '').trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, error: 'Method not allowed' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  // Spam guards: hidden honeypot field must be empty, and the form must have been open at least 3 seconds.
  if (b.website) return res.status(200).json({ ok: true });
  const opened = Number(b.t || 0);
  if (!opened || Date.now() - opened < 3000) return res.status(400).json({ ok: false, error: 'Please try again.' });

  const d = {
    name: clip(b.name, 120), email: clip(b.email, 200), phone: clip(b.phone, 40), org: clip(b.org, 160),
    amount: clip(b.amount, 40), interest: clip(b.interest, 80), timing: clip(b.timing, 60), message: clip(b.message, 3000),
    consent: b.consent === true || b.consent === 'on' || b.consent === 'true',
  };
  if (!d.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email) || !d.amount || !d.consent) {
    return res.status(400).json({ ok: false, error: 'Please add your name, a valid email, a gift range, and tick the consent box.' });
  }
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM, to = process.env.MAIL_TO || 'info@isilp.org';
  if (!key || !from) return res.status(500).json({ ok: false, error: 'Email is not configured yet. Please write to info@isilp.org.' });

  const rows = [['Name', d.name], ['Email', d.email], ['Phone', d.phone], ['Organization', d.org], ['Gift range', d.amount], ['Interested in', d.interest], ['Timing', d.timing], ['Message', d.message], ['Consent to contact', d.consent ? 'Yes' : 'No'], ['Submitted', new Date().toISOString()], ['Source', 'disclosureark.org major gift form']];
  const html = `<h2>New major gift enquiry: Disclosure Ark</h2><table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows.map(([k, v]) => `<tr><td style="color:#555;vertical-align:top"><b>${esc(k)}</b></td><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], reply_to: d.email, subject: `Major gift enquiry (${d.amount}): ${d.name}`, html, text }),
    });
    if (!r.ok) { console.error('Resend error', r.status, await r.text()); return res.status(502).json({ ok: false, error: 'Could not send right now. Please write to info@isilp.org.' }); }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e); return res.status(502).json({ ok: false, error: 'Could not send right now. Please write to info@isilp.org.' });
  }
};
