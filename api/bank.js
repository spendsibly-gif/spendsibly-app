// /api/bank?action=status|connect|sync|disconnect
// Called by the website with the signed-in person's Supabase token.
import { adminClient, userFromRequest, canUseBankSync, claimSetupToken, syncUser } from "./_lib/bank.js";

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body) return JSON.parse(req.body);
  return {};
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const db = adminClient();
    const user = await userFromRequest(req, db);
    if (!user) return res.status(401).json({ error: "Please sign in again." });
    if (!canUseBankSync(user)) return res.status(403).json({ error: "Bank sync isn't available for this account yet." });

    const action = req.query.action;

    if (action === "status" && req.method === "GET") {
      const { data } = await db.from("bank_connections")
        .select("accounts, last_synced_at, last_error, created_at").eq("user_id", user.id).maybeSingle();
      return res.json({ connected: !!data, ...(data || {}) });
    }

    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    if (action === "connect") {
      const { setupToken } = await readJson(req);
      if (!setupToken || String(setupToken).length > 2000) return res.status(400).json({ error: "Paste your SimpleFIN setup token." });
      const accessUrl = await claimSetupToken(setupToken);
      const { error } = await db.from("bank_connections").upsert({
        user_id: user.id, access_url: accessUrl, last_synced_at: null, last_error: null, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      const result = await syncUser(db, user.id, { force: true });
      return res.json({ ok: true, ...result });
    }

    if (action === "sync") {
      const result = await syncUser(db, user.id);
      return res.json({ ok: true, ...result });
    }

    if (action === "disconnect") {
      const { error } = await db.from("bank_connections").delete().eq("user_id", user.id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: "Unknown action" });
  } catch (e) {
    console.error("bank api error:", e?.message);
    return res.status(500).json({ error: e?.message || "Something went wrong." });
  }
}
