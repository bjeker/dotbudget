// Small helpers for the DOM, dates and money. All money is stored as whole cents.

const $ = (selector) => document.querySelector(selector);

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- Dates, stored as "YYYY-MM-DD" strings ----

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Noon avoids daylight-saving surprises when adding days
const date = (s) => new Date(s + 'T12:00');

const addDays = (s, n) => {
  const d = date(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

// "2026-12-06" -> "12.06"
const monthDay = (s) => s.slice(5, 7) + '.' + s.slice(8);

// "2026-12-06" -> "Dec 6"
const shortDate = (s) => date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// 1 -> "1st", 22 -> "22nd"
const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// ---- Money ----

// -1234 -> "–$12.34"
const formatMoney = (cents) =>
  (cents < 0 ? '–' : '') +
  '$' +
  (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "12.34" typed by the user -> 1234
const toCents = (value) => Math.round(parseFloat(value) * 100) || 0;

const sumAmounts = (items) => items.reduce((sum, item) => sum + item.amt, 0);

// ---- HTML ----

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
