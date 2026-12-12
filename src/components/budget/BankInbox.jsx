import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, supabase } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Inbox, Loader2, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { canUseBankSync } from "@/lib/bankAccess";
import { money } from "@/lib/categoryColors";

// "To review" card on This Month + the review dialog for bank transactions.
export default function BankInbox() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const allowed = canUseBankSync(currentUser?.email);
  const [open, setOpen] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const [overrides, setOverrides] = useState({}); // id -> { selected, category }
  const [busy, setBusy] = useState(false);

  const { data: items = [] } = useQuery({
    queryKey: ["pendingTransactions"],
    queryFn: async () => {
      const { data, error } = await supabase.from("pending_transactions")
        .select("*").in("status", ["pending", "skipped"]).order("date", { ascending: false }).limit(300);
      if (error) throw error;
      return data;
    },
    enabled: allowed,
  });
  const { data: categories } = useQuery({
    queryKey: ["spendingCategories"],
    queryFn: () => api.entities.SpendingCategory.filter({}, "name", 50),
    enabled: allowed,
  });
  const categoryNames = (categories || []).map((c) => c.name);

  const pending = items.filter((t) => t.status === "pending");
  const skipped = items.filter((t) => t.status === "skipped");
  const visible = showSkipped ? [...pending, ...skipped] : pending;

  const rows = useMemo(() => visible.map((t) => {
    const o = overrides[t.id] || {};
    const suggested = t.suggested_category && categoryNames.includes(t.suggested_category) ? t.suggested_category : "";
    return { ...t, selected: o.selected ?? t.status === "pending", category: o.category ?? suggested };
  }), [visible, overrides, categoryNames]);

  const selected = rows.filter((r) => r.selected);
  const missing = selected.filter((r) => !r.category).length;
  const setRow = (id, patch) => setOverrides((p) => ({ ...p, [id]: { ...p[id], ...patch } }));

  if (!allowed || pending.length === 0) return null;

  const done = () => {
    setOverrides({});
    queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
    queryClient.invalidateQueries({ queryKey: ["purchases"] });
  };

  const approve = async () => {
    setBusy(true);
    let ok = 0;
    for (const r of selected) {
      try {
        const p = await api.entities.Purchase.create({ description: r.description, amount: Number(r.amount), category: r.category, date: r.date });
        await supabase.from("pending_transactions").update({ status: "approved", purchase_id: p.id }).eq("id", r.id);
        ok++;
      } catch { /* keep going; it stays in the list */ }
    }
    setBusy(false);
    toast.success(`Added ${ok} purchase${ok === 1 ? "" : "s"}`);
    done();
    if (ok === selected.length && pending.length - ok <= 0) setOpen(false);
  };

  const dismiss = async () => {
    setBusy(true);
    const ids = selected.map((r) => r.id);
    const { error } = await supabase.from("pending_transactions").update({ status: "dismissed" }).in("id", ids);
    setBusy(false);
    if (error) toast.error("Couldn't dismiss those. Try again.");
    else toast.success(`Dismissed ${ids.length}`);
    done();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 rounded-2xl border border-brand/40 bg-white p-4 text-left hover:bg-slate-100 transition-colors">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/15 text-brand"><Inbox className="h-5 w-5" aria-hidden="true" /></span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-slate-900">{pending.length} bank transaction{pending.length === 1 ? "" : "s"} to review</span>
          <span className="block text-xs text-slate-500">Approve them as purchases in one tap</span>
        </span>
        <ChevronRight className="h-5 w-5 text-slate-500" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={(v) => { if (!busy) setOpen(v); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-3">
            <DialogTitle className="text-xl font-bold">To review</DialogTitle>
            <DialogDescription>New spending from your bank. Fixed expenses and transfers are set aside for you.</DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6">
            {rows.map((r) => (
              <div key={r.id} className={cn("flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 py-3 border-b border-slate-200 last:border-0", !r.selected && "opacity-50")}>
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Checkbox checked={r.selected} onCheckedChange={(v) => setRow(r.id, { selected: !!v })} aria-label={`Select ${r.description}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">{r.description}</div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                      <span>{format(new Date(r.date + "T12:00:00"), "MMM d")}</span>
                      {r.account_name && <span>{r.account_name}</span>}
                      {r.fixed_match && <span className="text-amber-600">Fixed expense: {r.fixed_match}</span>}
                      {!r.fixed_match && r.likely_transfer && <span className="text-amber-600">Payment or transfer</span>}
                    </div>
                  </div>
                  <span className="text-sm font-bold text-slate-900 tabular-nums sm:hidden">{money(Number(r.amount))}</span>
                </div>
                <div className="flex items-center gap-3 pl-7 sm:pl-0">
                  <Select value={r.category || ""} onValueChange={(v) => setRow(r.id, { category: v, selected: true })}>
                    <SelectTrigger className={cn("h-9 w-full sm:w-44", r.selected && !r.category && "border-amber-500")}><SelectValue placeholder="Category" /></SelectTrigger>
                    <SelectContent>{categoryNames.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                  <span className="hidden sm:block w-24 text-right text-sm font-bold text-slate-900 tabular-nums">{money(Number(r.amount))}</span>
                </div>
              </div>
            ))}
            {skipped.length > 0 && (
              <button type="button" onClick={() => setShowSkipped((v) => !v)} className="my-3 text-sm font-semibold text-brand hover:underline">
                {showSkipped ? "Hide" : "Show"} {skipped.length} set aside (fixed expenses & transfers)
              </button>
            )}
          </div>

          <div className="p-4 sm:px-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={dismiss} disabled={busy || selected.length === 0}>Dismiss selected</Button>
            <Button onClick={approve} disabled={busy || selected.length === 0 || missing > 0} className="bg-brand hover:bg-brand-dark">
              {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {missing > 0 ? `Choose ${missing} more categor${missing === 1 ? "y" : "ies"}` : `Add ${selected.length} to purchases`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
