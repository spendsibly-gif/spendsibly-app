// Server-only helpers for bank sync (runs on Vercel, never in the browser).
import { createClient } from "@supabase/supabase-js";
import {
  cleanDescription, buildHistory, suggestCategory, matchFixedExpense, isLikelyTransfer, isLikelyRefund, matchPaycheck, isOwnTransferIn,
} from "../../src/lib/csvImport.js";
import { BANK_SYNC_EMAILS } from "../../src/lib/bankAccess.js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function adminClient() {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    throw new Error("Server is missing SUPABASE_SERVICE_ROLE_KEY. Add it in Vercel > Settings > Environment Variables.");
  }
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Who is calling? Checks the Supabase sign-in token the website sends.
export async function userFromRequest(req, db) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export const canUseBankSync = (user) =>
  !!user?.email && BANK_SYNC_EMAILS.includes(user.email.toLowerCase());

// Only ever talk to SimpleFIN's own servers over HTTPS.
function checkSimplefinUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("That doesn't look like a SimpleFIN link."); }
  if (u.protocol !== "https:" || !(u.hostname === "simplefin.org" || u.hostname.endsWith(".simplefin.org"))) {
    throw new Error("Only SimpleFIN Bridge links are accepted.");
  }
  return u;
}

// Setup token (from SimpleFIN) -> claim it once -> permanent access URL.
export async function claimSetupToken(setupToken) {
  let claimUrl;
  try {
    claimUrl = Buffer.from(String(setupToken).trim(), "base64").toString("utf8").trim();
  } catch {
    throw new Error("That setup token couldn't be read. Copy it again from SimpleFIN.");
  }
  checkSimplefinUrl(claimUrl);
  const res = await fetch(claimUrl, { method: "POST", headers: { "Content-Length": "0" } });
  if (res.status === 403) {
    throw new Error("SimpleFIN says this setup token was already used. Create a new one in SimpleFIN and try again.");
  }
  if (!res.ok) throw new Error(`SimpleFIN didn't accept the setup token (error ${res.status}).`);
  const accessUrl = (await res.text()).trim();
  checkSimplefinUrl(accessUrl);
  return accessUrl;
}

// GET /accounts with the credentials moved from the URL into a header.
async function fetchAccounts(accessUrl, startDate) {
  const u = checkSimplefinUrl(accessUrl);
  const auth = Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString("base64");
  u.username = ""; u.password = "";
  const base = u.toString().replace(/\/$/, "");
  const url = `${base}/accounts?start-date=${Math.floor(startDate.getTime() / 1000)}`;
  const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
  if (res.status === 403) throw new Error("SimpleFIN refused the connection. It may have been revoked; reconnect your bank.");
  if (!res.ok) throw new Error(`SimpleFIN returned error ${res.status}.`);
  const body = await res.json();
  const errors = (body.errors || body.errlist || []).map((e) => (typeof e === "string" ? e : e.msg || e.message || JSON.stringify(e)));
  return { accounts: body.accounts || [], errors };
}

const toDate = (epochSeconds) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(epochSeconds * 1000));

// Pull new transactions for one person and put them in their review list.
export async function syncUser(db, userId, { force = false } = {}) {
  const { data: conn, error: connErr } = await db.from("bank_connections").select("*").eq("user_id", userId).maybeSingle();
  if (connErr) throw connErr;
  if (!conn) return { connected: false };

  // SimpleFIN updates about once a day and limits requests, so don't sync more than hourly.
  if (!force && conn.last_synced_at && Date.now() - new Date(conn.last_synced_at).getTime() < 60 * 60 * 1000) {
    return { connected: true, skipped: "Synced less than an hour ago", added: 0 };
  }

  // Always look back 30 days. Items already seen (pending, approved or dismissed) are
  // skipped by their bank ID, so this only picks up late-posting charges and refunds.
  const start = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  let result;
  try {
    result = await fetchAccounts(conn.access_url, start);
  } catch (e) {
    await db.from("bank_connections").update({ last_error: e.message, updated_at: new Date().toISOString() }).eq("user_id", userId);
    throw e;
  }

  const [cats, fixed, past, inc] = await Promise.all([
    db.from("spending_categories").select("name").eq("user_id", userId),
    db.from("fixed_expenses").select("name, amount, bank_names").eq("user_id", userId),
    db.from("purchases").select("description, category").eq("user_id", userId).order("date", { ascending: false }).limit(500),
    db.from("income_settings").select("id, label, paycheck_amount, bank_names").eq("user_id", userId),
  ]);
  const incomes = inc.data || [];
  const categoryNames = (cats.data || []).map((c) => c.name);
  const history = buildHistory(past.data || []);

  const rows = [];
  for (const acct of result.accounts) {
    for (const t of acct.transactions || []) {
      const amount = Number(t.amount);
      if (!Number.isFinite(amount) || amount === 0) continue;
      if (t.pending) continue;
      const when = t.transacted_at || t.posted;
      if (!when) continue;
      const raw = t.description || t.payee || "";
      const spent = Math.round(Math.abs(amount) * 100) / 100;
      const base = {
        user_id: userId,
        txn_key: `${acct.id}:${t.id}`,
        account_name: [acct.org?.name, acct.name].filter(Boolean).join(" · ").slice(0, 120),
        date: toDate(when),
        description: cleanDescription(raw) || "Bank transaction",
        amount: spent,
        suggested_category: suggestCategory(raw, categoryNames, history) || null,
        // Every row carries every field, so saving them together never blanks a column.
        is_refund: false, is_income: false, income_id: null, expected_amount: null,
        fixed_match: null, likely_transfer: false,
      };

      // Money coming in: refunds go to review as refunds; transfers between your own
      // accounts are ignored; everything else (paychecks, other deposits) is income to confirm.
      if (amount > 0) {
        if (isLikelyRefund(raw, history)) {
          rows.push({ ...base, is_refund: true, fixed_match: null, likely_transfer: false, status: "pending" });
        } else if (!isOwnTransferIn(raw)) {
          const pay = matchPaycheck(raw, spent, incomes);
          rows.push({
            ...base, suggested_category: null, is_refund: false, is_income: true,
            income_id: pay?.id || null, expected_amount: pay ? Number(pay.paycheck_amount) : null,
            fixed_match: null, likely_transfer: false, status: "pending",
          });
        }
        continue;
      }

      const fixedMatch = matchFixedExpense(raw, spent, fixed.data || []);
      const transfer = isLikelyTransfer(raw);
      const exp = fixedMatch && (fixed.data || []).find((e) => e.name === fixedMatch);
      rows.push({
        ...base,
        is_refund: false,
        is_income: false,
        expected_amount: exp ? Number(exp.amount) : null,
        fixed_match: fixedMatch,
        likely_transfer: transfer,
        status: fixedMatch || transfer ? "skipped" : "pending",
      });
    }
  }

  let added = 0;
  if (rows.length) {
    const { data: inserted, error } = await db.from("pending_transactions")
      .upsert(rows, { onConflict: "user_id,txn_key", ignoreDuplicates: true })
      .select("id");
    if (error) throw error;
    added = inserted?.length || 0;
  }

  const accounts = result.accounts.map((a) => ({ id: a.id, name: a.name, bank: a.org?.name || a.org?.domain || "" }));
  await db.from("bank_connections").update({
    accounts,
    last_synced_at: new Date().toISOString(),
    last_error: result.errors.length ? result.errors.join(" ").slice(0, 500) : null,
    updated_at: new Date().toISOString(),
  }).eq("user_id", userId);

  return { connected: true, added, seen: rows.length, warnings: result.errors };
}
