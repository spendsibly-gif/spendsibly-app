// Daily automatic sync, run by Vercel Cron (see vercel.json).
// Vercel sends "Authorization: Bearer <CRON_SECRET>"; anything else is refused.
import { adminClient, syncUser } from "./_lib/bank.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const db = adminClient();
  const { data: conns, error } = await db.from("bank_connections").select("user_id");
  if (error) return res.status(500).json({ error: error.message });

  const results = [];
  for (const c of conns || []) {
    try {
      const r = await syncUser(db, c.user_id, { force: true });
      results.push({ added: r.added || 0 });
    } catch (e) {
      results.push({ error: e.message });
    }
  }
  return res.json({ ok: true, synced: results.length, results });
}
