import { site } from './seo.ts'

export const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString('en-NG')}`

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The store's branded email: navy header with the logo, one heading, short paragraphs, an optional orange button and
 * the store's details in the footer. Tables and inline styles only, because that is all email apps reliably show.
 * Paragraph text is plain text (escaped here); a single newline becomes a line break.
 */
export function emailHtml(o: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; note?: string }) {
  const p = (t: string, style: string) => `<p style="margin:0 0 16px;${style}">${esc(t).replace(/\n/g, '<br>')}</p>`
  const button = o.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:8px;background:#f47820">
    <a href="${esc(o.button.url)}" style="display:inline-block;padding:14px 26px;font:700 16px Arial,sans-serif;color:#1a0d02;text-decoration:none;border-radius:8px">${esc(o.button.label)}</a></td></tr></table>
    <p style="margin:0 0 16px;font-size:13px;color:#68768b">If the button doesn't work, copy this link into your browser:<br><a href="${esc(o.button.url)}" style="color:#b84f0a;word-break:break-all">${esc(o.button.url)}</a></p>` : ''
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:#eef2f6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
    <tr><td style="background:#0b2144;padding:22px 28px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="padding-right:12px"><img src="${site()}/favicon.png" width="42" height="42" alt="" style="display:block;border-radius:50%"></td>
        <td style="font:800 20px Arial,sans-serif;letter-spacing:2px;color:#ffffff">ATMONSUR<br><span style="font:700 10px Arial,sans-serif;letter-spacing:2px;color:#c3d0e2">MULTIGLOBAL RESOURCES LTD</span></td>
      </tr></table></td></tr>
    <tr><td style="height:4px;background:#f47820;font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="padding:30px 28px 10px;font:16px/1.6 Arial,sans-serif;color:#12223c">
      <h1 style="margin:0 0 18px;font:800 24px/1.25 Arial,sans-serif;color:#0b2144">${esc(o.heading)}</h1>
      ${o.paragraphs.map(t => p(t, '')).join('\n      ')}
      ${button}
      ${o.note ? p(o.note, 'font-size:14px;color:#68768b') : ''}
    </td></tr>
    <tr><td style="padding:20px 28px;background:#f4f7fa;font:13px/1.6 Arial,sans-serif;color:#566378">
      <b style="color:#0b2144">Atmonsur Multiglobal Resources Ltd</b><br>
      Iraye Road, opposite Epe Grammar School, Epe, Lagos<br>
      WhatsApp 0907 843 2867 &middot; <a href="${site()}" style="color:#b84f0a">${esc(site().replace(/^https?:\/\//, ''))}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`
}

/**
 * Sends a plain-text email through Resend (resend.com). Returns false if not sent.
 * Without RESEND_API_KEY nothing is sent; outside production the email is printed to the log instead, so
 * verification and reset links can be tested locally.
 */
export async function sendEmail(to: string, subject: string, text: string, html?: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    if (process.env.NODE_ENV === 'production') console.warn(`Email not sent (set RESEND_API_KEY): ${subject}`)
    else console.log(`[email not configured: printed instead]\nTo: ${to}\nSubject: ${subject}\n${text}\n`)
    return false
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.NOTIFY_FROM ?? 'Atmonsur Store <onboarding@resend.dev>', to: to.split(','), subject, text, ...(html ? { html } : {}) }),
    })
    if (!res.ok) console.error('Email failed', res.status, await res.text())
    return res.ok
  } catch (e) {
    console.error('Email failed', e) // never block an order or enquiry on email
    return false
  }
}

/** Emails the shop owner. Skipped with a warning until OWNER_EMAIL is set. */
export async function notifyOwner(subject: string, text: string) {
  const to = process.env.OWNER_EMAIL
  if (!to) return console.warn(`Owner email not sent (set OWNER_EMAIL and RESEND_API_KEY): ${subject}`)
  // Owner alerts use the same look; their text is already laid out line by line.
  await sendEmail(to, subject, text, emailHtml({ heading: subject, paragraphs: text.split(/\n{2,}/) }))
}
