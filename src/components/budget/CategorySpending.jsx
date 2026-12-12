import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Tag } from "lucide-react";
import { categoryHex, money } from "@/lib/categoryColors";
import { cn } from "@/lib/utils";

// One tile per category: amount spent, plus room left (or how far over) its limit.
export default function CategorySpending({ purchases }) {
  const { data: currentUser } = useCurrentUser();
  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50),
    enabled: !!currentUser,
  });

  const catIndex = Object.fromEntries((categories || []).map((c, i) => [c.name, { ...c, i }]));

  const totals = (purchases || []).reduce((acc, p) => {
    if (!p.category) return acc;
    acc[p.category] = (acc[p.category] || 0) + (p.amount || 0);
    return acc;
  }, {});
  // Refunds are negative purchases; hide categories that net to zero or less.
  const sorted = Object.entries(totals).filter(([, a]) => a > 0.005).sort(([, a], [, b]) => b - a);
  const grandTotal = sorted.reduce((sum, [, amt]) => sum + amt, 0);

  return (
    <section aria-labelledby="cat-heading" className="flex flex-col gap-3">
      <h2 id="cat-heading" className="text-base font-extrabold text-slate-900">By category</h2>
      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white text-center py-8 text-slate-500">
          <Tag className="h-7 w-7 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm">No spending recorded yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {sorted.map(([category, amount], idx) => {
            const cat = catIndex[category];
            const color = categoryHex(cat?.color, cat?.i ?? idx);
            const limit = cat?.limit_enabled && cat?.spending_limit > 0 ? cat.spending_limit : null;
            const over = limit != null && amount > limit;
            const note = limit != null
              ? over ? `${money(amount - limit, { minimumFractionDigits: 0 })} over limit` : `${money(limit - amount, { minimumFractionDigits: 0 })} left of ${money(limit, { minimumFractionDigits: 0 })}`
              : `${grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0}% of spending`;
            return (
              <div key={category}
                className={cn("rounded-2xl border bg-white p-3.5 flex flex-col gap-1.5 min-w-0", over ? "border-orange-300" : "border-slate-200")}>
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} aria-hidden="true" />
                  <span className="truncate">{category}</span>
                </span>
                <span className="text-xl font-extrabold tracking-tight text-slate-900">{money(amount)}</span>
                <span className={cn("text-xs", over ? "text-orange-600 font-semibold" : "text-slate-500")}>{note}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
