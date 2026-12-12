import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Landmark, Loader2, RefreshCw, Unplug } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { bankApi } from "@/lib/bankApi";

// Settings card: connect a bank through SimpleFIN Bridge, see status, sync, disconnect.
export default function BankConnection() {
  const queryClient = useQueryClient();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState("");

  const { data: status, isLoading } = useQuery({
    queryKey: ["bankStatus"],
    queryFn: () => bankApi("status"),
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["bankStatus"] });
    queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
  };

  const run = async (action, body, success) => {
    setBusy(action);
    try {
      const r = await bankApi(action, body);
      toast.success(success(r));
      refresh();
      if (action === "connect") setToken("");
    } catch (e) {
      toast.error(e.message);
    }
    setBusy("");
  };

  const added = (r) => (r.skipped ? "Already up to date (syncs at most once an hour)" : `${r.added || 0} new transaction${r.added === 1 ? "" : "s"} to review`);

  return (
    <Card className="border-slate-200/50 bg-white/80">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <Landmark className="h-4 w-4" aria-hidden="true" /> Bank connection
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
        ) : status?.connected ? (
          <>
            <div className="space-y-1">
              {(status.accounts || []).length > 0 ? (
                <ul className="space-y-1">
                  {status.accounts.map((a) => (
                    <li key={a.id} className="text-slate-800"><span className="font-semibold">{a.bank || "Bank"}</span> · {a.name}</li>
                  ))}
                </ul>
              ) : <p className="text-slate-700">Connected</p>}
              <p className="text-slate-500">
                {status.last_synced_at ? `Last checked ${format(new Date(status.last_synced_at), "MMM d, h:mm a")}` : "Not checked yet"} · checks automatically every morning
              </p>
              {status.last_error && <p className="text-amber-600">SimpleFIN says: {status.last_error}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => run("sync", {}, added)} disabled={!!busy} className="bg-brand hover:bg-brand-dark">
                {busy === "sync" ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" aria-hidden="true" />}Check now
              </Button>
              <Button size="sm" variant="outline" disabled={!!busy}
                onClick={() => { if (window.confirm("Disconnect your bank? Transactions already imported stay.")) run("disconnect", {}, () => "Bank disconnected"); }}>
                <Unplug className="h-4 w-4 mr-2" aria-hidden="true" />Disconnect
              </Button>
            </div>
          </>
        ) : (
          <>
            <ol className="list-decimal pl-5 space-y-1 text-slate-600">
              <li>Sign up at <a className="text-brand underline" href="https://beta-bridge.simplefin.org" target="_blank" rel="noreferrer">SimpleFIN Bridge</a> and connect your bank there.</li>
              <li>In SimpleFIN, create a <strong className="text-slate-800">setup token</strong> for a new app and copy it.</li>
              <li>Paste it below. Spendsibly only gets read-only access to transactions.</li>
            </ol>
            <div className="space-y-2">
              <Label htmlFor="setup-token">SimpleFIN setup token</Label>
              <textarea id="setup-token" rows={3} value={token} onChange={(e) => setToken(e.target.value)}
                autoComplete="off" spellCheck={false}
                className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand" />
            </div>
            <Button onClick={() => run("connect", { setupToken: token }, (r) => `Bank connected · ${added(r)}`)}
              disabled={!token.trim() || !!busy} className="bg-brand hover:bg-brand-dark">
              {busy === "connect" && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Connect bank
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
