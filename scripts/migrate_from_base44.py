"""Turn Base44 CSV exports into one SQL file to paste into Supabase's SQL Editor.

Usage:
    python3 scripts/migrate_from_base44.py <folder with *_export.csv> <users.csv> <output.sql>

users.csv needs a user ID column ("id") and an email column ("email"); other
columns are ignored. Rows whose owner has no email in users.csv are left out
and reported. Re-running the output is safe: rows already loaded are skipped.
"""
import csv
import sys
from pathlib import Path

TABLES = {
    # Base44 export        Supabase table         columns: (csv name, db name, kind)
    "SpendingCategory": ("spending_categories", [("name", "name", "text"), ("color", "color", "text_null"),
                                                  ("icon", "icon", "text_null"), ("limit_enabled", "limit_enabled", "bool"),
                                                  ("spending_limit", "spending_limit", "num_null")]),
    "Purchase": ("purchases", [("description", "description", "text"), ("amount", "amount", "num"),
                               ("category", "category", "text"), ("date", "date", "date")]),
    "IncomeSettings": ("income_settings", [("label", "label", "text_null"), ("paycheck_amount", "paycheck_amount", "num"),
                                           ("paychecks_per_year", "paychecks_per_year", "num")]),
    "FixedExpense": ("fixed_expenses", [("name", "name", "text"), ("amount", "amount", "num")]),
    "SavingsGoal": ("savings_goals", [("name", "name", "text"), ("target_amount", "target_amount", "num"),
                                      ("current_amount", "current_amount", "num0"),
                                      ("monthly_contribution", "monthly_contribution", "num_null"),
                                      ("paused", "paused", "bool")]),
    "MonthlyCarryover": ("monthly_carryovers", [("month", "month", "text"), ("amount", "amount", "num")]),
}


def q(s):
    return "'" + str(s).replace("'", "''") + "'"


def value(raw, kind):
    raw = (raw or "").strip()
    if kind == "text":
        return q(raw)
    if kind == "text_null":
        return q(raw) if raw else "null"
    if kind == "bool":
        return "true" if raw.lower() == "true" else "false"
    if kind in ("num", "num0", "num_null"):
        if raw == "":
            return {"num": "0", "num0": "0", "num_null": "null"}[kind]
        float(raw)  # fails loudly on bad data
        return raw
    if kind == "date":
        return q(raw[:10])
    raise ValueError(kind)


def read_users(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    cols = {c.lower().strip(): c for c in rows[0].keys()} if rows else {}
    id_col = next((cols[c] for c in ("id", "user id", "user_id", "_id") if c in cols), None)
    email_col = next((cols[c] for c in ("email", "e-mail", "email address") if c in cols), None)
    if not id_col or not email_col:
        sys.exit(f"Couldn't find id and email columns in {path}: {list(cols)}")
    return {r[id_col].strip(): r[email_col].strip().lower() for r in rows if r[id_col].strip() and r[email_col].strip()}


def main(folder, users_csv, out_path):
    users = read_users(users_csv)
    lines = ["-- Spendsibly: data moved from Base44. Paste into Supabase > SQL Editor and Run.",
             "-- Each person's rows are linked to them automatically when they sign in.",
             "begin;"]
    missing, counts = {}, {}
    for export, (table, cols) in TABLES.items():
        path = Path(folder) / f"{export}_export.csv"
        if not path.exists():
            print(f"skip {export}: no file")
            continue
        with open(path, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        values = []
        for r in rows:
            if r.get("is_sample", "").lower() == "true":
                continue
            email = users.get(r["created_by_id"].strip())
            if not email:
                missing[r["created_by_id"]] = missing.get(r["created_by_id"], 0) + 1
                continue
            vals = [value(r.get(c), kind) for c, _, kind in cols]
            created = r.get("created_date") or ""
            updated = r.get("updated_date") or created
            values.append("(" + ", ".join([q(email), q(r["id"])] + vals +
                                          [q(created) if created else "now()", q(updated) if updated else "now()"]) + ")")
        counts[table] = len(values)
        if values:
            names = ", ".join(["owner_email", "legacy_id"] + [d for _, d, _ in cols] + ["created_at", "updated_at"])
            lines.append(f"\n-- {table}: {len(values)} rows")
            lines.append(f"insert into public.{table} ({names}) values\n  " + ",\n  ".join(values) +
                         "\non conflict (legacy_id) do nothing;")
    lines.append("""
-- Anyone who already signed up before this ran gets their rows now.
update public.spending_categories t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
update public.purchases           t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
update public.income_settings     t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
update public.fixed_expenses      t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
update public.savings_goals       t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
update public.monthly_carryovers  t set user_id = u.id from auth.users u where t.user_id is null and u.email_confirmed_at is not null and lower(u.email) = t.owner_email;
commit;""")
    Path(out_path).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("rows:", counts)
    if missing:
        print("left out (no email for these user IDs):", missing)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
