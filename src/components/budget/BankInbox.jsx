import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, supabase } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Inbox, Loader2, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { canUseBankSync } from "@/lib/bankAccess";
import { money } from "@/lib/categoryColors";
import { merchantKey } from "@/lib/csvImport";
import { bankApi } from "@/lib/bankApi";
import IncomeReview from "@/components/budget/IncomeReview";
import FixedConfirm from "@/components/budget/FixedConfirm";

const SETUP_MONTHS = 3; // how long fixed-expense matches stay visible to confirm after connecting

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
  const { data: fixedExpenses = [] } = useQuery({
    queryKey: ["fixedExpenses"],
    queryFn: () => api.entities.FixedExpense.filter({}),
    enabled: allowed,
  });

  const { data: bankStatus } = useQuery({ queryKey: ["bankStatus"], queryFn: () => bankApi("status"), enabled: allowed, retry: false });

  // Setup period: the first 3 months after the bank was connected.
  const connectedAt = bankStatus?.created_at ? new Date(bankStatus.created_at) : null;
  const setupEnds = connectedAt ? new Date(connectedAt.getFullYear(), connectedAt.getMonth() + SETUP_MONTHS, connectedAt.getDate()) : null;
  const inSetup = !!setupEnds && new Date() < setupEnds;
  const monthsLeft = inSetup ? Math.max(1, Math.ceil((setupEnds - new Date()) / (30.44 * 24 * 3600 * 1000))) : 0;

  const pending = items.filter((t) => t.status === "pending" && !t.is_income);
  const income = items.filter((t) => t.status === "pending" && t.is_income);
  const toConfirm = inSetup ? items.filter((t) => t.status === "skipped" && t.fixed_match && !t.fixed_confirmed) : [];
  const skipped = items.filter((t) => t.status === "skipped" && !toConfirm.includes(t));
  const visible = showSkipped ? [...pending, ...skipped] : pending;
  const total = pending.length + income.length + toConfirm.length;

  const rows = useMemo(() => visible.map((t) => {
    const o = overrides[t.id] || {};
    const suggested = t.suggested_category && categoryNames.includes(t.suggested_category) ? t.suggested_category : "";
    return { ...t, selected: o.selected ?? t.status === "pending", category: o.category ?? suggested };
  }), [visible, overrides, categoryNames]);

  const selected = rows.filter((r) => r.selected);
  const ready = selected.filter((r) => r.category); // selected and categorised: can be added now
  const waiting = selected.length - ready.length;   // still need a category: they stay for later
  const setRow = (id, patch) => setOverrides((p) => ({ ...p, [id]: { ...p[id], ...patch } }));

  // Picking a category also fills it in for other items from the same merchant
  // (e.g. every Dollar Tree charge), unless you've already picked one for them yourself.
  // "Fixed expense" in the dropdown: set this charge aside (it's already in the budget)
  // and remember the bank name, so future charges from it are set aside automatically.
  const markFixed = async (row, name) => {
    const exp = fixedExpenses.find((e) => e.name === name);
    const key = merchantKey(row.description);
    const same = key ? rows.filter((o) => o.id !== row.id && o.status === "pending" && merchantKey(o.description) === key) : [];
    const ids = [row.id, ...same.map((o) => o.id)];
    setBusy(true);
    try {
      const { error } = await supabase.from("pending_transactions")
        .update({ status: "skipped", fixed_match: name, fixed_confirmed: true, expected_amount: exp ? Number(exp.amount) : null }).in("id", ids);
      if (error) throw error;
      if (exp && key && !(exp.bank_names || []).includes(key)) {
        await api.entities.FixedExpense.update(exp.id, { bank_names: [...(exp.bank_names || []), key] });
      }
      // Switched from a different fixed expense: that one stops matching this bank name.
      const old = row.fixed_match && row.fixed_match !== name && fixedExpenses.find((e) => e.name === row.fixed_match);
      if (old && key && (old.bank_names || []).includes(key)) {
        await api.entities.FixedExpense.update(old.id, { bank_names: old.bank_names.filter((n) => n !== key) });
      }
      setOverrides((p) => { const n = { ...p }; ids.forEach((id) => delete n[id]); return n; });
      queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["fixedExpenses"] });
      toast.success(`Set aside as ${name}${same.length ? ` (plus ${same.length} more from ${row.description})` : ""}. Future charges like this will be set aside automatically.`);
    } catch {
      toast.error("Couldn't mark that as a fixed expense. Try again.");
    }
    setBusy(false);
  };

  const pickCategory = (row, category) => {
    if (category.startsWith("fixed:")) return markFixed(row, category.slice(6));
    const key = merchantKey(row.description);
    const others = key ? rows.filter((o) => o.id !== row.id && o.status === "pending"
      && merchantKey(o.description) === key && !overrides[o.id]?.manual && o.category !== category) : [];
    setOverrides((p) => {
      const next = { ...p, [row.id]: { ...p[row.id], category, selected: true, manual: true } };
      for (const o of others) next[o.id] = { ...p[o.id], category };
      return next;
    });
    if (others.length) toast.success(`Also set ${others.length} other ${row.description} item${others.length === 1 ? "" : "s"} to ${category}`);
  };

  // Setup section: "Yes, Electric" confirms the match and remembers the bank name.
  const confirmFixed = async (row) => {
    const exp = fixedExpenses.find((e) => e.name === row.fixed_match);
    const key = merchantKey(row.description);
    setBusy(true);
    try {
      const { error } = await supabase.from("pending_transactions").update({ fixed_confirmed: true }).eq("id", row.id);
      if (error) throw error;
      if (exp && key && !(exp.bank_names || []).includes(key)) {
        await api.entities.FixedExpense.update(exp.id, { bank_names: [...(exp.bank_names || []), key] });
      }
      queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["fixedExpenses"] });
      toast.success(`Confirmed as ${row.fixed_match}`);
    } catch {
      toast.error("Couldn't save that. Try again.");
    }
    setBusy(false);
  };

  // "It's a purchase": move it into the purchases list and stop matching that bank name.
  const notFixed = async (row) => {
    const exp = fixedExpenses.find((e) => e.name === row.fixed_match);
    const key = merchantKey(row.description);
    setBusy(true);
    try {
      const { error } = await supabase.from("pending_transactions")
        .update({ status: "pending", fixed_match: null, fixed_confirmed: false, expected_amount: null }).eq("id", row.id);
      if (error) throw error;
      if (exp && key && (exp.bank_names || []).includes(key)) {
        await api.entities.FixedExpense.update(exp.id, { bank_names: exp.bank_names.filter((n) => n !== key) });
      }
      queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
      queryClient.invalidateQueries({ queryKey: ["fixedExpenses"] });
      toast.success(`${row.description} moved to purchases to review`);
    } catch {
      toast.error("Couldn't move that. Try again.");
    }
    setBusy(false);
  };

  if (!allowed || total === 0) return null;

  const done = () => {
    setOverrides({});
    queryClient.invalidateQueries({ queryKey: ["pendingTransactions"] });
    queryClient.invalidateQueries({ queryKey: ["purchases"] });
  };

  // Saves the categories picked so far, so the review can be finished later.
  const saveChoices = async (skipIds = new Set()) => {
    const changes = rows.filter((r) => !skipIds.has(r.id) && r.category && r.category !== (r.suggested_category || ""));
    await Promise.all(changes.map((r) =>
      supabase.from("pending_transactions").update({ suggested_category: r.category }).eq("id", r.id)));
    return changes.length;
  };

  const saveForLater = async () => {
    setBusy(true);
    try {
      await saveChoices();
      toast.success("Saved. Pick up where you left off any time.");
      done();
      setOpen(false);
    } catch {
      toast.error("Couldn't save. Try again.");
    }
    setBusy(false);
  };

  const close = async () => {
    try { if (Object.keys(overrides).length) { await saveChoices(); done(); } } catch { /* nothing lost but the picks */ }
    setOpen(false);
  };

  const approve = async () => {
    setBusy(true);
    let ok = 0;
    const added = new Set();
    for (const r of ready) {
      try {
        // Refunds are saved as negative purchases, so they lower that category's spending.
        const amount = r.is_refund ? -Number(r.amount) : Number(r.amount);
        const p = await api.entities.Purchase.create({ description: r.description, amount, category: r.category, date: r.date });
        await supabase.from("pending_transactions").update({ status: "approved", purchase_id: p.id }).eq("id", r.id);
        ok++;
        added.add(r.id);
      } catch { /* keep going; it stays in the list */ }
    }
    try { await saveChoices(added); } catch { /* picks for the rest just aren't kept */ }
    setBusy(false);
    toast.success(`Added ${ok}${waiting ? `. ${waiting} saved for later` : ""}`);
    done();
    if (total - ok <= 0) setOpen(false);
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
          <span className="block font-bold text-slate-900">{total} bank item{total === 1 ? "" : "s"} to review</span>
          <span className="block text-xs text-slate-500">
            {[pending.length && `${pending.length} purchase${pending.length === 1 ? "" : "s"}`,
              income.length && `${income.length} deposit${income.length === 1 ? "" : "s"}`,
              toConfirm.length && `${toConfirm.length} fixed expense${toConfirm.length === 1 ? "" : "s"} to confirm`].filter(Boolean).join(" · ")}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 text-slate-500" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={(v) => { if (busy) return; if (v) setOpen(true); else close(); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-3">
            <DialogTitle className="text-xl font-bold">To review</DialogTitle>
            <DialogDescription>New spending, refunds and income from your bank. You don't have to finish in one go.</DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6">
            <FixedConfirm items={toConfirm} fixedExpenses={fixedExpenses} monthsLeft={monthsLeft} busy={busy}
              onConfirm={confirmFixed} onChange={markFixed} onPurchase={notFixed} />
            <IncomeReview items={income} busy={busy} setBusy={setBusy} />
            {pending.length > 0 && (toConfirm.length > 0 || income.length > 0) && (
              <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">Purchases to add</h3>
            )}
            {rows.map((r) => (
              <div key={r.id} className={cn("flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 py-3 border-b border-slate-200 last:border-0", !r.selected && "opacity-50")}>
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Checkbox checked={r.selected} onCheckedChange={(v) => setRow(r.id, { selected: !!v })} aria-label={`Select ${r.description}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">{r.description}</div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                      <span>{format(new Date(r.date + "T12:00:00"), "MMM d")}</span>
                      {r.account_name && <span>{r.account_name}</span>}
                      {r.is_refund && <span className="font-semibold text-brand">Refund</span>}
                      {r.fixed_match && <span className="text-amber-600">Fixed expense: {r.fixed_match}</span>}
                      {!r.fixed_match && r.likely_transfer && <span className="text-amber-600">Payment or transfer</span>}
                    </div>
                  </div>
                  <span className={cn("text-sm font-bold tabular-nums sm:hidden", r.is_refund ? "text-brand" : "text-slate-900")}>{r.is_refund ? "+" : ""}{money(Number(r.amount))}</span>
                </div>
                <div className="flex items-center gap-3 pl-7 sm:pl-0">
                  <Select value={overrides[r.id]?.category || (r.status === "skipped" && r.fixed_match ? `fixed:${r.fixed_match}` : r.category || "")}
                    onValueChange={(v) => pickCategory(r, v)} disabled={busy}>
                    <SelectTrigger className="h-9 w-full sm:w-44"><SelectValue placeholder="Category" /></SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Category</SelectLabel>
                        {categoryNames.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectGroup>
                      {fixedExpenses.length > 0 && (
                        <>
                          <SelectSeparator />
                          <SelectGroup>
                            <SelectLabel>Fixed expense (not a purchase)</SelectLabel>
                            {fixedExpenses.map((e) => <SelectItem key={e.id} value={`fixed:${e.name}`}>{e.name}</SelectItem>)}
                          </SelectGroup>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                  <span className={cn("hidden sm:block w-24 text-right text-sm font-bold tabular-nums", r.is_refund ? "text-brand" : "text-slate-900")}>{r.is_refund ? "+" : ""}{money(Number(r.amount))}</span>
                </div>
              </div>
            ))}
            {skipped.length > 0 && (
              <button type="button" onClick={() => setShowSkipped((v) => !v)} className="my-3 text-sm font-semibold text-brand hover:underline">
                {showSkipped ? "Hide" : "Show"} {skipped.length} set aside (fixed expenses & transfers)
              </button>
            )}
          </div>

          <div className="p-4 sm:px-6 border-t border-slate-200 space-y-2">
            {waiting > 0 && ready.length > 0 && (
              <p className="text-xs text-slate-500">{waiting} without a category will stay here for later.</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" onClick={dismiss} disabled={busy || selected.length === 0}>Dismiss selected</Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={saveForLater} disabled={busy}>Save &amp; finish later</Button>
                <Button onClick={approve} disabled={busy || ready.length === 0} className="bg-brand hover:bg-brand-dark">
                  {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {ready.length === 0 && selected.length > 0 ? "Choose a category" : `Add ${ready.length} to purchases`}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
