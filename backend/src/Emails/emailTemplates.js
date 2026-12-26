const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);

/** Returns the subject plus HTML and plain-text versions. A text version helps avoid spam filters. */
export function renderEmail({ subject, title, name, body, action, footnote }) {
  const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:32px 16px;background:#f2f2f2;color:#111111;font-family:Arial,sans-serif">
  <main style="max-width:560px;margin:0 auto;padding:36px;border:1px solid #dddddd;border-radius:20px;background:#fff">
    <p style="margin:0 0 26px;color:#000000;font-size:23px;font-weight:700;letter-spacing:-1px">mingle<span style="color:#8fb80f">.</span></p>
    <h1 style="margin:0 0 14px;font-size:25px;letter-spacing:-.6px">${escapeHtml(title)}</h1>
    <p style="margin:0 0 12px;color:#444444;font-size:15px;line-height:1.65">Hi ${escapeHtml(name)},</p>
    <p style="margin:0;color:#444444;font-size:15px;line-height:1.65">${escapeHtml(body)}</p>
    <p style="margin:25px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:13px 20px;border-radius:11px;background:#c6f432;color:#0b0b0c;text-decoration:none;font-size:14px;font-weight:700">${escapeHtml(action.label)}</a></p>
    <p style="margin:0;color:#666666;font-size:12px;line-height:1.6">Button not working? Copy this link:<br><span style="word-break:break-all">${escapeHtml(action.url)}</span></p>
    ${footnote ? `<p style="margin:18px 0 0;color:#666666;font-size:12px;line-height:1.6">${escapeHtml(footnote)}</p>` : ""}
    <p style="margin:28px 0 0;color:#666666;font-size:12px">Good conversations, a little closer.<br>The mingle team</p>
  </main>
</body></html>`;
  const text = [`Hi ${name},`, body, `${action.label}: ${action.url}`, footnote, "The mingle team"]
    .filter(Boolean)
    .join("\n\n");
  return { subject, html, text };
}
