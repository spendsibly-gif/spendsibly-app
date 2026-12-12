// Helpers for importing purchases from a bank or credit card CSV export.
// Everything here runs in the browser; nothing is sent anywhere until the
// user clicks Import.

// ---------- CSV parsing ----------

function detectDelimiter(text) {
  const sample = text.split(/\r?\n/).slice(0, 10).join("\n");
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of sample) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

export function parseCSV(text) {
  text = text.replace(/^﻿/, ""); // strip byte-order mark
  const delim = detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }

  return rows
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c !== ""));
}

// ---------- Values ----------

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");

function makeDate(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. Feb 30
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Returns "yyyy-MM-dd" or null. Assumes US month/day order for slash dates.
export function parseDate(value) {
  if (!value) return null;
  const s = String(value).trim();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return makeDate(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) return makeDate(m[3], m[1], m[2]);
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
    const mo = MONTHS[m[1].toLowerCase().slice(0, 4)] || MONTHS[m[1].toLowerCase().slice(0, 3)];
    return mo ? makeDate(m[3], mo, m[2]) : null;
  }
  if ((m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-,]+(\d{2,4})/))) {
    const mo = MONTHS[m[2].toLowerCase().slice(0, 4)] || MONTHS[m[2].toLowerCase().slice(0, 3)];
    return mo ? makeDate(m[3], mo, m[1]) : null;
  }
  return null;
}

// Returns a number (negative for money out when the bank uses signs) or null.
export function parseAmount(value) {
  if (value === undefined || value === null) return null;
  let s = String(value).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/-\s*$/.test(s)) { negative = true; s = s.replace(/-\s*$/, ""); }
  if (/\bDR\b/i.test(s)) negative = true;
  s = s.replace(/\b(CR|DR|USD)\b/gi, "").replace(/[$\s,]/g, "");
  if (s.startsWith("-")) { negative = !negative; s = s.slice(1); }
  if (s.startsWith("+")) s = s.slice(1);
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s);
  return negative ? -n : n;
}

// Tidies bank-style descriptions, e.g.
// "POS PURCHASE SQ *JOES COFFEE #1234 NEW YORK NY" -> "Joes Coffee New York NY"
export function cleanDescription(raw) {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  s = s
    .replace(/^(pos|debit card|debit|check card|card|recurring|visa|ach)( purchase| debit| payment| withdrawal)*\s*[-:]?\s*/i, "")
    .replace(/^purchase authorized on \d{1,2}\/\d{1,2}\s*/i, "")
    .replace(/^check ?card \d{4}\s*/i, "")
    .replace(/^(sq|tst|sp|py|pp|dd|ec)\s?\*\s*/i, "")
    .replace(/\bcard\s*(ending\s*(in)?\s*)?x*\d{4}\b/gi, "")
    .replace(/\s#\s?\d+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (s && s === s.toUpperCase()) {
    s = s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase())
      .replace(/ ([A-Z][a-z])$/, (w) => w.toUpperCase()); // keep a trailing state like NY
  }
  return s || String(raw || "").trim();
}

// A short key used to recognise the same merchant across purchases.
export function merchantKey(description) {
  return cleanDescription(description)
    .toLowerCase()
    .replace(/[^a-z& ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 2)
    .join(" ");
}

// ---------- Column detection ----------

const findHeader = (headers, patterns) => {
  for (const p of patterns) {
    const i = headers.findIndex((h) => p.test(h));
    if (i !== -1) return i;
  }
  return -1;
};

function looksLikeHeader(row) {
  const dateCells = row.filter((c) => parseDate(c)).length;
  const numCells = row.filter((c) => parseAmount(c) !== null).length;
  return dateCells === 0 && numCells === 0 && row.some((c) => /[a-z]/i.test(c));
}

// Finds the header row (some banks put account info above it) and returns
// { headers, rows } where rows are the data rows below it.
export function splitHeader(allRows) {
  const widest = Math.max(...allRows.map((r) => r.length));
  for (let i = 0; i < Math.min(allRows.length, 20); i++) {
    const r = allRows[i];
    if (r.length >= Math.min(3, widest) && looksLikeHeader(r) &&
        r.some((c) => /date/i.test(c)) && r.some((c) => /amount|debit|credit|withdraw/i.test(c))) {
      return { headers: r, rows: allRows.slice(i + 1).filter((x) => x.length >= 2) };
    }
  }
  // No recognisable header (e.g. Wells Fargo exports): name columns by number.
  const start = allRows.findIndex((r) => r.length >= 2 && r.some((c) => parseDate(c)));
  const rows = allRows.slice(Math.max(start, 0)).filter((x) => x.length >= 2);
  const headers = Array.from({ length: widest }, (_, i) => `Column ${i + 1}`);
  return { headers, rows };
}

function bestColumnBy(rows, width, score, exclude = []) {
  let best = -1, bestScore = 0;
  for (let c = 0; c < width; c++) {
    if (exclude.includes(c)) continue;
    const s = score(rows.map((r) => r[c] ?? ""));
    if (s > bestScore) { best = c; bestScore = s; }
  }
  return best;
}

// Guesses which columns hold the date, description and amount(s).
export function detectMapping(headers, rows) {
  const h = headers.map((x) => x.toLowerCase());
  const sample = rows.slice(0, 50);
  const width = headers.length;

  let date = findHeader(h, [/^trans(action)?\.? ?date/, /^date$/, /^posting date/, /^post(ed)? date/, /date/]);
  if (date === -1) date = bestColumnBy(sample, width, (vals) => vals.filter(parseDate).length);

  let debit = findHeader(h, [/^debit/, /withdrawal/, /money out/, /^charge/, /^spent/]);
  let credit = findHeader(h, [/^credit$/, /^credit amount/, /deposit/, /money in/]);
  let amount = findHeader(h, [/^amount$/, /^transaction amount/, /amount/]);
  if (amount === -1 && debit === -1) {
    amount = bestColumnBy(sample, width, (vals) => vals.filter((v) => parseAmount(v) !== null && !parseDate(v)).length, [date]);
  }

  let description = findHeader(h, [/^description$/, /description/, /merchant/, /payee/, /^name$/, /details/, /narrative/, /memo/]);
  if (description === -1) {
    description = bestColumnBy(sample, width, (vals) =>
      vals.filter((v) => /[a-z]/i.test(v) && parseAmount(v) === null && !parseDate(v))
        .reduce((sum, v) => sum + v.length, 0),
      [date, amount, debit, credit]);
  }

  const mode = debit !== -1 && (amount === -1 || debit !== amount) ? "split" : "single";

  // In single-amount files, purchases are usually the negative numbers
  // (checking accounts, Chase cards) but some cards (Amex, Discover) list
  // purchases as positive. Go with whichever sign is more common.
  let purchaseSign = "negative";
  if (mode === "single" && amount !== -1) {
    const nums = sample.map((r) => parseAmount(r[amount])).filter((n) => n !== null && n !== 0);
    const neg = nums.filter((n) => n < 0).length;
    purchaseSign = neg >= nums.length - neg ? "negative" : "positive";
  }

  return { date, description, amount, debit, credit, mode, purchaseSign };
}

// Turns raw rows into purchase candidates using the mapping.
export function extractPurchases(rows, mapping) {
  const out = [];
  let skipped = 0;
  rows.forEach((r, index) => {
    const date = parseDate(r[mapping.date]);
    let amount = null;
    if (mapping.mode === "split") {
      const v = parseAmount(r[mapping.debit]);
      if (v !== null && v !== 0) amount = Math.abs(v);
    } else {
      const v = parseAmount(r[mapping.amount]);
      if (v !== null && v !== 0) {
        const isPurchase = mapping.purchaseSign === "negative" ? v < 0 : v > 0;
        if (isPurchase) amount = Math.abs(v);
      }
    }
    if (!date || amount === null) { skipped++; return; }
    const raw = r[mapping.description] || "";
    out.push({
      index,
      date,
      amount: Math.round(amount * 100) / 100,
      rawDescription: raw,
      description: cleanDescription(raw) || "Imported purchase",
      likelyTransfer: isLikelyTransfer(raw),
    });
  });
  return { purchases: out, skipped };
}

// ---------- Categories ----------

// Each bucket: which of the user's category names it applies to, and
// merchant keywords that belong in it.
const BUCKETS = [
  { name: /grocer|supermarket|food(?!.*(out|dining))/i, words: ["kroger", "safeway", "whole foods", "trader joe", "aldi", "publix", "wegmans", "h-e-b", "heb ", "food lion", "stop & shop", "shoprite", "sprouts", "giant", "harris teeter", "meijer", "albertsons", "market", "grocery", "instacart"] },
  { name: /dining|restaurant|\beat|takeout|coffee|food/i, words: ["doordash", "uber eats", "ubereats", "grubhub", "starbucks", "dunkin", "mcdonald", "chipotle", "chick-fil-a", "panera", "subway", "wendy", "taco bell", "burger", "pizza", "domino", "cafe", "coffee", "restaurant", "bagel", "bar & grill", "kitchen", "sweetgreen", "shake shack"] },
  { name: /gas|fuel|transport|car|auto|commut|travel/i, words: ["shell", "exxon", "mobil", "chevron", "bp ", "sunoco", "wawa", "speedway", "citgo", "marathon", "valero", "circle k", "quiktrip", "sheetz", "uber", "lyft", "parking", "toll", "e-zpass", "ezpass", "metro", "transit", "jiffy lube"] },
  { name: /shop|retail|amazon|cloth|household|misc/i, words: ["amazon", "amzn", "target", "walmart", "wal-mart", "costco", "sam's club", "etsy", "ebay", "best buy", "tj maxx", "marshalls", "old navy", "kohl", "macy", "nordstrom", "shein", "temu", "dollar tree", "dollar general"] },
  { name: /entertain|fun|subscri|stream|leisure|hobb/i, words: ["netflix", "spotify", "hulu", "disney", "hbo", "youtube", "apple.com", "itunes", "steam", "playstation", "xbox", "nintendo", "cinema", "amc ", "regal", "ticketmaster", "audible", "peacock", "paramount"] },
  { name: /health|medic|pharm|fitness|gym|wellness/i, words: ["cvs", "walgreens", "rite aid", "pharmacy", "planet fitness", "gym", "fitness", "dental", "doctor", "clinic", "hospital", "optical"] },
  { name: /bill|utilit|phone|internet|electric/i, words: ["verizon", "at&t", "t-mobile", "comcast", "xfinity", "spectrum", "electric", "energy", "water", "gas co", "power", "internet"] },
  { name: /travel|vacation|trip/i, words: ["airline", "delta", "united air", "american air", "southwest", "jetblue", "hotel", "airbnb", "marriott", "hilton", "expedia", "booking.com"] },
  { name: /pet/i, words: ["petco", "petsmart", "chewy", "vet "] },
  { name: /home|house|garden/i, words: ["home depot", "lowe's", "lowes", "ikea", "wayfair", "bed bath"] },
  { name: /personal|beauty|care/i, words: ["ulta", "sephora", "salon", "barber", "nail"] },
];

// Learns merchant -> category from the user's past purchases.
export function buildHistory(pastPurchases) {
  const counts = {};
  for (const p of pastPurchases || []) {
    const key = merchantKey(p.description);
    if (!key || !p.category) continue;
    counts[key] = counts[key] || {};
    counts[key][p.category] = (counts[key][p.category] || 0) + 1;
  }
  const history = {};
  for (const [key, cats] of Object.entries(counts)) {
    history[key] = Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0];
  }
  return history;
}

// Returns a category name from the user's categories, or "" if unsure.
export function suggestCategory(description, categoryNames, history = {}) {
  if (!categoryNames?.length) return "";
  const text = ` ${String(description).toLowerCase()} `;

  // 1. Same merchant as a past purchase
  const past = history[merchantKey(description)];
  if (past && categoryNames.includes(past)) return past;

  // 2. The category name itself appears in the description
  const direct = categoryNames.find((c) => c.length > 2 && text.includes(c.toLowerCase()));
  if (direct) return direct;

  // 3. Known merchant keywords
  for (const bucket of BUCKETS) {
    if (bucket.words.some((w) => text.includes(w))) {
      const match = categoryNames.find((c) => bucket.name.test(c));
      if (match) return match;
    }
  }
  return "";
}

// Payments, transfers and ATM withdrawals usually aren't spending, so the
// import screen leaves them unticked (the user can still tick them).
export function isLikelyTransfer(rawDescription) {
  return /\b(payment|autopay|transfer|xfer|zelle|online banking|atm|withdrawal|cash advance|credit card|loan pmt|to savings|from savings)\b/i
    .test(String(rawDescription || ""));
}

// Money coming in that's a refund or return (not a paycheck or transfer):
// it says refund/return, or it's from a store the user has bought from before.
export function isLikelyRefund(rawDescription, history = {}) {
  const text = String(rawDescription || "");
  if (isLikelyTransfer(text)) return false;
  if (/\b(payroll|direct dep|dir dep|deposit|salary|paycheck|interest|dividend|venmo|cash app|paypal|tax ref|irs|treas)\b/i.test(text)) return false;
  if (/\b(refund|return|returned|reversal|merchant credit|purchase credit|credit adj)/i.test(text)) return true;
  const key = merchantKey(text);
  return !!key && !!history[key];
}

// Money coming in that's just moving between your own accounts (or a credit card
// payment showing up on the card), so it isn't income.
export function isOwnTransferIn(rawDescription) {
  return /\b(transfer|xfer|from savings|from checking|to savings|online banking|payment thank you|payment received|autopay|credit card|cash advance|loan)\b/i
    .test(String(rawDescription || ""));
}

// A deposit that looks like a paycheck: a bank name the user already linked to an
// income, or payroll words (then the income with the closest paycheck amount).
export function matchPaycheck(rawDescription, amount, incomes = []) {
  if (!incomes?.length) return null;
  const key = merchantKey(rawDescription);
  const learned = key && incomes.find((i) => (i.bank_names || []).includes(key));
  if (learned) return learned;
  if (!/\b(payroll|payrl|direct dep|dir dep|salary|paycheck|pay check|wages)\b/i.test(String(rawDescription || ""))) return null;
  return [...incomes].sort((a, b) => Math.abs(a.paycheck_amount - amount) - Math.abs(b.paycheck_amount - amount))[0];
}

// Same date and amount as something already saved = possible duplicate.
export const duplicateKey = (p) => `${p.date}|${Number(p.amount).toFixed(2)}`;

// ---------- Fixed expenses ----------

// Generic words that appear in expense names but don't identify a merchant.
const FIXED_STOPWORDS = new Set([
  "bill", "bills", "payment", "payments", "pay", "pmt", "monthly", "month", "the", "and", "for", "my",
  "fee", "fees", "plan", "service", "services", "account", "auto", "online", "subscription",
]);

// Checks whether a bank transaction is one of the user's fixed expenses
// (already counted in the budget), so it isn't added again as a purchase.
// Matches on the expense name (e.g. "Netflix", "Verizon", "Rent") or, for
// bigger bills paid under a different name, the exact same amount.
// Returns the matching expense's name, or null.
export function matchFixedExpense(rawDescription, amount, fixedExpenses) {
  if (!fixedExpenses?.length) return null;
  // Bank names the user has already linked to a fixed expense.
  const key = merchantKey(rawDescription);
  if (key) {
    const learned = fixedExpenses.find((e) => (e.bank_names || []).includes(key));
    if (learned) return learned.name;
  }
  const text = ` ${String(rawDescription || "").toLowerCase().replace(/[^a-z0-9&]+/g, " ")} `;

  for (const e of fixedExpenses) {
    const words = String(e.name || "").toLowerCase().replace(/[^a-z0-9&]+/g, " ")
      .split(" ").filter((w) => w.length >= 3 && !FIXED_STOPWORDS.has(w));
    if (words.some((w) => text.includes(` ${w} `) || (w.length >= 5 && text.includes(w)))) return e.name;
  }
  for (const e of fixedExpenses) {
    if (Number(e.amount) >= 50 && Math.abs(Number(e.amount) - amount) < 0.01) return e.name;
  }
  return null;
}
