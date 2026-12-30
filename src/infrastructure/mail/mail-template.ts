import { LOGO_CONTENT_ID } from './mail-logo.js';
import type { MailMessage } from './mail.queue.js';

type Tone = 'brand' | 'success' | 'warning' | 'error';

export interface MailContent {
  subject: string;
  /** Inbox preview line. Never put a code or token here. */
  preview: string;
  label: string;
  title: string;
  tone?: Tone;
  paragraphs: string[];
  /** A short code to type, or a long token to copy. */
  secret?: { label: string; value: string; size: 'code' | 'token' };
  amount?: string;
  details?: [label: string, value: string][];
  note?: string;
}

// Same palette as the Settlix web apps. Email clients need literal values.
const color = {
  primaryDark: '#5943bc',
  accent: '#efedff',
  background: '#f6f7fb',
  surface: '#ffffff',
  navy: '#11162c',
  text: '#171d33',
  muted: '#59647d',
  border: '#e4e7ef',
};
const tones: Record<Tone, { text: string; background: string }> = {
  brand: { text: '#674ce8', background: '#efedff' },
  success: { text: '#007858', background: '#e1f8f0' },
  warning: { text: '#996008', background: '#fff3d8' },
  error: { text: '#c54254', background: '#ffeaec' },
};
const sans =
  "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const mono = "'Geist Mono',SFMono-Regular,Menlo,Consolas,monospace";
const footer = 'This is an automated email from Settlix.';

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Groups thousands without converting the decimal string to a number. */
export function mailMoney(currency: string, amount: string) {
  const [whole, ...fraction] = amount.split('.');
  return [
    currency + ' ' + whole.replace(/\B(?=(\d{3})+$)/g, ','),
    ...fraction,
  ].join('.');
}

export function mailDate(date: Date) {
  return (
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(date) + ' UTC'
  );
}

/** Turns "paystack" or "OWNER" into "Paystack" or "Owner". */
export function mailName(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function renderMail(content: MailContent): Omit<MailMessage, 'email'> {
  return {
    subject: content.subject,
    text: renderText(content),
    html: renderHtml(content),
  };
}

function renderText({
  title,
  paragraphs,
  secret,
  amount,
  details = [],
  note,
}: MailContent) {
  const rows = [
    ...(amount ? ['Amount: ' + amount] : []),
    ...details.map(([label, value]) => label + ': ' + value),
  ];
  return [
    title,
    ...paragraphs,
    secret && secret.label + ':\n' + secret.value,
    rows.join('\n'),
    note,
    '--\n' + footer,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function renderHtml({
  subject,
  preview,
  label,
  title,
  tone = 'brand',
  paragraphs,
  secret,
  amount,
  details = [],
  note,
}: MailContent) {
  const body = [
    `<span style="display:inline-block;padding:4px 10px;border-radius:7px;background:${tones[tone].background};color:${tones[tone].text};font-size:12px;line-height:18px;font-weight:600;letter-spacing:.06em;text-transform:uppercase">${escapeHtml(label)}</span>`,
    `<h1 style="margin:16px 0 0;color:${color.text};font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.02em">${escapeHtml(title)}</h1>`,
    ...paragraphs.map(
      (paragraph) =>
        `<p style="margin:12px 0 0;color:${color.muted};font-size:15px;line-height:24px">${escapeHtml(paragraph)}</p>`,
    ),
    secret && renderSecret(secret),
    amount &&
      `<p style="margin:24px 0 0;color:${color.text};font-size:32px;line-height:40px;font-weight:600;letter-spacing:-.02em">${escapeHtml(amount)}</p>`,
    details.length && renderDetails(details),
    note &&
      `<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid ${color.border};color:${color.muted};font-size:13px;line-height:20px">${escapeHtml(note)}</p>`,
  ]
    .filter(Boolean)
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${color.background};font-family:${sans}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${color.background}">
<tr><td align="center" style="padding:32px 12px;font-family:${sans}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border-collapse:separate;border:1px solid ${color.border};border-radius:15px;overflow:hidden;background:${color.surface}">
<tr><td bgcolor="${color.navy}" style="padding:24px 32px;background:${color.navy}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:10px"><img src="cid:${LOGO_CONTENT_ID}" width="32" height="34" alt="" style="display:block;border:0"></td>
<td style="color:#ffffff;font-family:${sans};font-size:20px;line-height:34px;font-weight:700;letter-spacing:-.025em">Settlix</td>
</tr></table>
</td></tr>
<tr><td align="left" style="padding:32px;font-family:${sans}">
${body}
</td></tr>
</table>
<p style="margin:20px 0 0;color:${color.muted};font-size:12px;line-height:18px">${footer}</p>
</td></tr>
</table>
</body>
</html>`;
}

function renderSecret({
  label,
  value,
  size,
}: NonNullable<MailContent['secret']>) {
  const text =
    size === 'code'
      ? 'font-size:32px;line-height:40px;letter-spacing:.25em;text-indent:.25em;text-align:center'
      : 'font-size:14px;line-height:22px;word-break:break-all';
  return `<p style="margin:24px 0 8px;color:${color.text};font-size:14px;line-height:20px;font-weight:600">${escapeHtml(label)}</p>
<div style="padding:16px;border-radius:9px;background:${color.accent};color:${color.primaryDark};font-family:${mono};font-weight:600;${text}">${escapeHtml(value)}</div>`;
}

function renderDetails(details: [string, string][]) {
  const cell = `padding:12px 0;border-top:1px solid ${color.border};font-family:${sans};font-size:14px;line-height:20px;vertical-align:top`;
  const rows = details
    .map(
      ([label, value]) =>
        `<tr><td style="${cell};padding-right:16px;color:${color.muted}">${escapeHtml(label)}</td><td align="right" style="${cell};color:${color.text};font-weight:600;word-break:break-word">${escapeHtml(value)}</td></tr>`,
    )
    .join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px">
${rows}
</table>`;
}
