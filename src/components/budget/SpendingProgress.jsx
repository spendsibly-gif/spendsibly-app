import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { categoryHex, money } from "@/lib/categoryColors";
import { cn } from "@/lib/utils";

const R = 52;
const CIRC = 2 * Math.PI * R;

// Ring chart: each category's share of the month's budget, plus what's left to spend.
export default function SpendingProgress({ spent, budget, purchases = [], daysLeft = null }) {
  const { data: currentUser } = useCurrentUser();
  const { data: categories } = useQuery({
    queryKey: ["spendingCategories"],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, "name", 50),
    enabled: !!currentUser,
  });

  const colorOf = Object.fromEntries((categories || []).map((c, i) => [c.name, categoryHex(c.color, i)]));
  const totals = purchases.reduce((acc, p) => {
    const key = p.category || "Other";
    acc[key] = (acc[key] || 0) + (p.amount || 0);
    return acc;
  }, {});
  // Refunds are negative, so a fully refunded category nets to zero and drops off the ring.
  const slices = Object.entries(totals).filter(([, a]) => a > 0.005).sort(([, a], [, b]) => b - a);

  const hasBudget = budget > 0;
  const scale = hasBudget ? Math.max(budget, spent) : Math.max(spent, 1);
  const pct = hasBudget ? Math.round((spent / budget) * 100) : null;
  const remaining = budget - spent;
  const over = hasBudget && spent > budget;

  let used = 0;
  const arcs = slices.map(([name, amount], i) => {
    const len = (amount / scale) * CIRC;
    const arc = { name, color: colorOf[name] || categoryHex("", i), dash: `${Math.max(len - 2, 0.01)} ${CIRC}`, offset: -used };
    used += len;
    return arc;
  });

  const perDay = daysLeft && remaining > 0 ? remaining / daysLeft : null;

  return (
    <section aria-label="This month's spending" className="rounded-3xl border border-slate-200 bg-white p-5 flex items-center gap-5">
      <div className="relative w-[132px] h-[132px] shrink-0">
        <svg width="132" height="132" viewBox="0 0 132 132" className="-rotate-90" role="img"
          aria-label={hasBudget ? `${pct}% of budget spent` : "Spending by category"}>
          <circle cx="66" cy="66" r={R} fill="none" stroke="#26332B" strokeWidth="14" />
          {arcs.map((a) => (
            <circle key={a.name} cx="66" cy="66" r={R} fill="none" stroke={a.color} strokeWidth="14"
              strokeDasharray={a.dash} strokeDashoffset={a.offset} />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {hasBudget ? (
            <>
              <span className={cn("text-[22px] font-extrabold", over ? "text-rose-400" : "text-slate-900")}>{pct}%</span>
              <span className="text-[11px] text-slate-500">of budget</span>
            </>
          ) : (
            <span className="text-[11px] text-slate-500 text-center px-4">Set your income to see your budget</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-xs font-semibold text-slate-500">{over ? "Over budget by" : hasBudget ? "Left to spend" : "Spent"}</span>
        <span className={cn("text-[28px] leading-tight font-extrabold tracking-tight", over ? "text-rose-400" : "text-brand")}>
          {hasBudget ? money(remaining) : money(spent)}
        </span>
        <span className="text-xs text-slate-500 leading-relaxed">
          {hasBudget && <>{money(spent)} of {money(budget, { minimumFractionDigits: 0 })} spent<br /></>}
          {perDay ? <>{daysLeft} day{daysLeft === 1 ? "" : "s"} left · ~{money(perDay, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/day</> : null}
        </span>
      </div>
    </section>
  );
}
