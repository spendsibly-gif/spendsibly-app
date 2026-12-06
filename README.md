# Spendsibly

A monthly budget and spending tracker.

- **Website:** React + Vite + Tailwind, hosted on Vercel
- **Database and logins:** Supabase (email/password and Google)

## Run it on your computer

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Run `npm install`, then `npm run dev`.

## Database

- `supabase/schema.sql`: tables, privacy rules (each person only sees their own rows) and automatic linking of moved-over Base44 data.
- `supabase/02-delete-account.sql`: lets people delete their account from Settings.
- `scripts/migrate_from_base44.py`: turns Base44 CSV exports into SQL for the one-time data move.

## Hosting settings (Vercel)

Add these under Project Settings > Environment Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
