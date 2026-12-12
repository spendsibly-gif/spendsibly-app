import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HelpCircle } from "lucide-react";
import { format } from "date-fns";
import { money } from "@/lib/categoryColors";
import { monthNameOf } from "@/lib/budgetMoves";

// Setup period: charges Spendsibly set aside as fixed expenses stay visible so you can
// confirm them, switch them to a different expense, or say they're really a purchase.
export default function FixedConfirm({ items, fixedExpenses, monthsLeft, busy, onConfirm, onChange, onPurchase }) {
  if (!items.length) return null;
  return (
    <section className="rounded-2xl border border-brand/40 bg-brand/5 p-4 my-3">
      <div className="flex items-start gap-3 mb-1">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-brand shrink-0"><HelpCircle className="h-4 w-4" aria-hidden="true" /></span>
        <div>
          <h3 className="font-bold text-slate-900">
            Are these your fixed expenses?
            <span className="ml-2 align-middle rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-bold text-brand">
              Setup · {monthsLeft} month{monthsLeft === 1 ? "" : "s"} left
            </span>
          </h3>
          <p className="text-xs text-slate-500">These won't count as purchases. Confirm them so Spendsibly gets it right every month.</p>
        </div>
      </div>
      {items.map((row) => (
        <FixedRow key={row.id} row={row} fixedExpenses={fixedExpenses} busy={busy}
          onConfirm={onConfirm} onChange={onChange} onPurchase={onPurchase} />
      ))}
    </section>
  );
}

function FixedRow({ row, fixedExpenses, busy, onConfirm, onChange, onPurchase }) {
  const [changing, setChanging] = useState(false);
  const exp = fixedExpenses.find((e) => e.name === row.fixed_match);
  const usual = exp ? Number(exp.amount) : null;
  const diff = usual != null ? Math.round((Number(row.amount) - usual) * 100) / 100 : 0;

  return (
    <div className="py-3 border-t border-slate-200">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 truncate">{row.description}</div>
          <div className="text-xs text-slate-500">
            {format(new Date(row.date + "T12:00:00"), "MMM d")} · looks like <b className="text-slate-700">{row.fixed_match}</b>
            {usual != null && <> · usually {money(usual)}</>}
          </div>
          {Math.abs(diff) > 0.009 && (
            <div className={diff > 0 ? "text-xs text-amber-600" : "text-xs text-brand"}>
              {money(Math.abs(diff))} {diff > 0 ? "more" : "less"} than usual, so {monthNameOf(row.date)}'s budget is {money(Math.abs(diff))} {diff > 0 ? "lower" : "higher"}
            </div>
          )}
        </div>
        <span className="text-sm font-bold text-slate-900 tabular-nums">{money(Number(row.amount))}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        {changing ? (
          <Select onValueChange={(name) => { setChanging(false); onChange(row, name); }} disabled={busy}>
            <SelectTrigger className="h-8 w-52"><SelectValue placeholder="Which fixed expense?" /></SelectTrigger>
            <SelectContent>{fixedExpenses.map((e) => <SelectItem key={e.id} value={e.name}>{e.name}</SelectItem>)}</SelectContent>
          </Select>
        ) : (
          <>
            <Button size="sm" disabled={busy} onClick={() => onConfirm(row)} className="bg-brand hover:bg-brand-dark">Yes, {row.fixed_match}</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setChanging(true)}>Change…</Button>
          </>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onPurchase(row)}>It's a purchase</Button>
      </div>
    </div>
  );
}
