import { supabase } from "@/api/client";

// Calls Spendsibly's own server (/api/bank) with the signed-in person's token.
export async function bankApi(action, body) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`/api/bank?action=${encodeURIComponent(action)}`, {
    method: body === undefined && action === "status" ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session?.access_token || ""}`,
    },
    body: action === "status" ? undefined : JSON.stringify(body || {}),
  });
  let json = {};
  try { json = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
