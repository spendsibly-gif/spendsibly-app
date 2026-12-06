// Spendsibly's connection to its database and logins (Supabase).
//
// `api.entities.<Name>` keeps the same shape the app used with Base44
// (list / filter / create / update / delete), so pages didn't need rewriting.
// Privacy is enforced by the database itself: every table only returns the
// signed-in person's rows, whatever the page asks for.

import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  // Shows up in the browser console if the hosting settings are missing.
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY");
}

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const TABLES = {
  Purchase: "purchases",
  SpendingCategory: "spending_categories",
  IncomeSettings: "income_settings",
  FixedExpense: "fixed_expenses",
  SavingsGoal: "savings_goals",
  MonthlyCarryover: "monthly_carryovers",
};

// Old Base44 field names -> database column names
const FIELD_ALIASES = { created_date: "created_at", updated_date: "updated_at" };
// Fields the database fills in itself (or that only existed in Base44)
const READ_ONLY = new Set(["id", "user_id", "owner_email", "legacy_id", "created_at", "updated_at",
  "created_date", "updated_date", "created_by", "created_by_id", "is_sample"]);

const column = (f) => FIELD_ALIASES[f] || f;

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

// Adds Base44-style names so existing code that reads them keeps working.
const shape = (row) => row && { ...row, created_date: row.created_at, updated_date: row.updated_at };

function clean(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (!READ_ONLY.has(k) && v !== undefined) out[k] = v;
  }
  return out;
}

// sort: "name" (A→Z) or "-date" (newest first), as in Base44
function applySort(query, sort) {
  if (!sort) return query.order("created_at", { ascending: false });
  const desc = sort.startsWith("-");
  return query.order(column(desc ? sort.slice(1) : sort), { ascending: !desc });
}

function entity(table) {
  const select = async (filters = {}, sort, limit) => {
    let q = supabase.from(table).select("*");
    for (const [k, v] of Object.entries(filters || {})) {
      // created_by was Base44's "whose row is this"; the database handles that now.
      if (k === "created_by" || k === "created_by_id") continue;
      q = q.eq(column(k), v);
    }
    q = applySort(q, sort);
    if (limit) q = q.limit(limit);
    return unwrap(await q).map(shape);
  };

  return {
    list: (sort, limit) => select({}, sort, limit),
    filter: (filters, sort, limit) => select(filters, sort, limit),
    get: async (id) => shape(unwrap(await supabase.from(table).select("*").eq("id", id).single())),
    create: async (data) => shape(unwrap(await supabase.from(table).insert(clean(data)).select().single())),
    update: async (id, data) => shape(unwrap(await supabase.from(table).update(clean(data)).eq("id", id).select().single())),
    delete: async (id) => { unwrap(await supabase.from(table).delete().eq("id", id)); },
  };
}

export const api = {
  entities: Object.fromEntries(Object.entries(TABLES).map(([name, table]) => [name, entity(table)])),

  auth: {
    // The signed-in person, or an error with status 401 if nobody is.
    async me() {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) {
        const err = new Error("Not signed in");
        err.status = 401;
        throw err;
      }
      return {
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || user.user_metadata?.name || "",
        role: "user",
      };
    },
    async logout() {
      await supabase.auth.signOut();
      window.location.href = "/";
    },
    redirectToLogin() {
      window.location.href = "/login";
    },
    // Removes the person's login and (through the database) all their data.
    async deleteAccount() {
      unwrap(await supabase.rpc("delete_my_account"));
      await supabase.auth.signOut();
      window.location.href = "/";
    },
  },
};
