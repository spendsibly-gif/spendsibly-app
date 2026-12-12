import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, supabase } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CircleDollarSign } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/categoryColors";
import { merchantKey } from "@/lib/csvImport";
import { adjustMonthBudget, addToSavingsGoal, activeGoals, monthKeyOf, monthNameOf } from "@/lib/budgetMoves";

// "Money in" section of the review dialog: confirm paychecks against the usual amount,
// send any extra to the budget or a savings goal, and sort out other deposits.
export default function IncomeReview({ items, busy, setBusy }) {
  const queryClient = useQueryClient();
  const { data: incomes = [] } = useQuery({ queryKey: ["incomeSettings"], queryFn: () => api.entities.IncomeSettings.filter({}) });
  const { data: goals = [] } = useQuery({ queryKey: ["savingsGoals"], queryFn: () => api.entities.SavingsGoal.filter({}) });
  const openGoals = activeGoals(goals);

  if (!items.length) return null;

  const refresh = () => {
    for (const key of ["pendingTransactions", "monthlyCarryover", "savingsGoals", "incomeSettings"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  // Runs one confirm action, marks the deposit handled, and refreshes the page.
  const finish = async (row, status, work, message) => {
    setBusy(true);
    try {
      await work();
      const { error } = await supabase.from("pending_transactions").update({ status }).eq("id", row.id);
      if (error) throw error;
      toast.success(message);
      refresh();
    } catch {
      toast.error("Couldn't save that. Try again.");
    }
    setBusy(false);
  };

  // Sends extra money to the month's budget or a savings goal.
  const sendExtra = async (row, amount, where, goalId) => {
    if (where === "budget") await adjustMonthBudget(monthKeyOf(row.date), amount);
    if (where === "savings") {
      const goal = openGoals.find((g) => g.id === goalId);
      if (goal) await addToSavingsGoal(goal, amount);
    }
  };

  const whereText = (row, where, goalId) =>
    where === "budget" ? `added to ${monthNameOf(row.date)}'s budget`
      : where === "savings" ? `added to ${openGoals.find((g) => g.id === goalId)?.name || "savings"}`
      : "not counted";

  const confirmPaycheck = (row, income, choice) => finish(row, "approved", async () => {
    const diff = Math.round((Number(row.amount) - Number(income.paycheck_amount)) * 100) / 100;
    if (diff > 1) await sendExtra(row, diff, choice.where, choice.goalId);
    if (diff < -1 && choice.lower) await adjustMonthBudget(monthKeyOf(row.date), diff);
    // Remember this bank name so future deposits from it are recognised as this paycheck.
    const key = merchantKey(row.description);
    if (key && !(income.bank_names || []).includes(key)) {
      await api.entities.IncomeSettings.update(income.id, { bank_names: [...(income.bank_names || []), key] });
    }
  }, "Paycheck confirmed");

  const confirmExtra = (row, choice) => finish(row, "approved",
    () => sendExtra(row, Number(row.amount), choice.where, choice.goalId),
    `${money(Number(row.amount))} ${whereText(row, choice.where, choice.goalId)}`);

  const notIncome = (row) => finish(row, "dismissed", async () => {}, "Marked as not income");

  return (
    <section className="rounded-2xl border border-brand/40 bg-brand/5 p-4 my-3">
      <div className="flex items-start gap-3 mb-1">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-brand shrink-0"><CircleDollarSign className="h-4 w-4" aria-hidden="true" /></span>
        <div>
          <h3 className="font-bold text-slate-900">Money in</h3>
          <p className="text-xs text-slate-500">Confirm your income so the budget stays accurate.</p>
        </div>
      </div>
      {items.map((row) => (
        <IncomeRow key={row.id} row={row} incomes={incomes} goals={openGoals} busy={busy}
          onPaycheck={confirmPaycheck} onExtra={confirmExtra} onNotIncome={notIncome} />
      ))}
    </section>
  );
}

function IncomeRow({ row, incomes, goals, busy, onPaycheck, onExtra, onNotIncome }) {
  const matched = incomes.find((i) => i.id === row.income_id);
  // Choices start empty and fall back to sensible defaults once incomes and goals have loaded.
  const [modeChoice, setMode] = useState(null); // paycheck | ask | extra
  const [incomeChoice, setIncomeId] = useState("");
  const [where, setWhere] = useState("budget");
  const [goalChoice, setGoalId] = useState("");
  const [lower, setLower] = useState(true);
  const mode = modeChoice || (matched ? "paycheck" : "ask");
  const incomeId = incomeChoice || matched?.id || incomes[0]?.id || "";
  const goalId = goalChoice || goals[0]?.id || "";

  const income = incomes.find((i) => i.id === incomeId);
  const amount = Number(row.amount);
  const diff = income ? Math.round((amount - Number(income.paycheck_amount)) * 100) / 100 : 0;
  const month = monthNameOf(row.date);
  const ready = where !== "savings" || goalId;

  const destination = (
    <div className="space-y-2 mt-2 text-sm">
      {[["budget", `Add to ${month}'s budget`], ["savings", "Put it in a savings goal"], ["none", mode === "extra" ? "Don't count it" : "Don't count the extra"]]
        .filter(([v]) => v !== "savings" || goals.length)
        .map(([v, label]) => (
          <label key={v} className="flex flex-wrap items-center gap-2 cursor-pointer">
            <input type="radio" name={`where-${row.id}`} checked={where === v} onChange={() => setWhere(v)} className="accent-[#7BD88F]" />
            {label}
            {v === "savings" && where === "savings" && (
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger className="h-8 w-48"><SelectValue placeholder="Choose a goal" /></SelectTrigger>
                <SelectContent>{goals.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </label>
        ))}
    </div>
  );

  return (
    <div className="py-3 border-t border-slate-200">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 truncate">{row.description}</div>
          <div className="text-xs text-slate-500">
            {format(new Date(row.date + "T12:00:00"), "MMM d")}
            {mode === "paycheck" && income && <> · {income.label || "Paycheck"} · usually {money(Number(income.paycheck_amount))}</>}
            {mode === "ask" && " · Is this income?"}
          </div>
        </div>
        <span className="text-sm font-bold text-brand tabular-nums">+{money(amount)}</span>
      </div>

      {mode === "paycheck" && income && (
        <div className={cn("mt-2 rounded-xl border p-3 text-sm",
          diff > 1 ? "border-brand/40 bg-brand/5" : diff < -1 ? "border-amber-500/40 bg-amber-500/5" : "border-slate-200")}>
          {incomes.length > 1 && (
            <Select value={incomeId} onValueChange={setIncomeId}>
              <SelectTrigger className="h-8 w-56 mb-2"><SelectValue /></SelectTrigger>
              <SelectContent>{incomes.map((i) => <SelectItem key={i.id} value={i.id}>{i.label || "Paycheck"} ({money(Number(i.paycheck_amount))})</SelectItem>)}</SelectContent>
            </Select>
          )}
          {diff > 1 && <><p><b className="text-brand">{money(diff)} more than usual.</b> Where should the extra go?</p>{destination}</>}
          {diff < -1 && (
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox checked={lower} onCheckedChange={(v) => setLower(!!v)} />
              <span><b className="text-amber-600">{money(-diff)} less than usual.</b> Lower {month}'s budget by {money(-diff)}</span>
            </label>
          )}
          {Math.abs(diff) <= 1 && <p className="text-slate-500">Matches your usual paycheck.</p>}
          <div className="flex flex-wrap gap-2 mt-3">
            <Button size="sm" disabled={busy || !ready} onClick={() => onPaycheck(row, income, { where, goalId, lower })} className="bg-brand hover:bg-brand-dark">Confirm paycheck</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("ask")}>Not a paycheck</Button>
          </div>
        </div>
      )}

      {mode === "ask" && (
        <div className="flex flex-wrap gap-2 mt-2">
          {incomes.length > 0 && <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("paycheck")}>It's my paycheck</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("extra")}>Extra income…</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onNotIncome(row)}>Not income (pay-back or transfer)</Button>
        </div>
      )}

      {mode === "extra" && (
        <div className="mt-2 rounded-xl border border-brand/40 bg-brand/5 p-3 text-sm">
          <p>Where should this {money(amount)} go?</p>
          {destination}
          <div className="flex flex-wrap gap-2 mt-3">
            <Button size="sm" disabled={busy || !ready} onClick={() => onExtra(row, { where, goalId })} className="bg-brand hover:bg-brand-dark">Confirm</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("ask")}>Back</Button>
          </div>
        </div>
      )}
    </div>
  );
}
