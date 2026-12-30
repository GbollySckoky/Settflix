import { expect, it } from 'vitest';
import { LOGO_CONTENT_ID } from './mail-logo.js';
import { mailMoney, renderMail } from './mail-template.js';

const content = {
  subject: 'Receipt',
  preview: 'Preview',
  label: 'Paid',
  title: 'Thank you',
  paragraphs: ['Paid to <img src=x onerror="alert(1)">'],
  amount: 'NGN 15.00',
  details: [['Reference', '<b>A&B</b>']] as [string, string][],
};

it('escapes supplied values in HTML and keeps them readable in plain text', () => {
  const { html, text } = renderMail(content);
  expect(html).not.toContain('<img src=x');
  expect(html).toContain('&lt;b&gt;A&amp;B&lt;/b&gt;');
  expect(html).toContain('cid:' + LOGO_CONTENT_ID);
  expect(text).toContain('Amount: NGN 15.00\nReference: <b>A&B</b>');
});

it.each([
  ['15.00', 'NGN 15.00'],
  ['999', 'NGN 999'],
  ['1000.50', 'NGN 1,000.50'],
  ['12345678901234.10', 'NGN 12,345,678,901,234.10'],
])('groups %s without losing precision', (amount, expected) => {
  expect(mailMoney('NGN', amount)).toBe(expected);
});
