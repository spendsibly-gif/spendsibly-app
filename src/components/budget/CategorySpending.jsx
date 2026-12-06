import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tag } from "lucide-react";

export default function CategorySpending({ purchases }) {
  const { data: currentUser } = useCurrentUser();
  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50),
    enabled: !!currentUser,
  });

  const categoryMap = Object.fromEntries(
    (categories || []).map(cat => [cat.name, cat])
  );

  // Sum spending by category
  const totals = (purchases || []).reduce((acc, p) => {
    if (!p.category) return acc;
    acc[p.category] = (acc[p.category] || 0) + (p.amount || 0);
    return acc;
  }, {});

  const sorted = Object.entries(totals).sort(([, a], [, b]) => b - a);
  const grandTotal = sorted.reduce((sum, [, amt]) => sum + amt, 0);

  return (
    <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-semibold text-slate-800">Spending by Category</CardTitle>
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <div className="text-center py-6 text-slate-400">
            <Tag className="h-8 w-8 mx-auto mb-2" />
            <p className="text-sm">No spending recorded yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sorted.map(([category, amount]) => {
              const cat = categoryMap[category];
              const color = cat?.color || "bg-slate-100 text-slate-700 border-slate-200";
              const hasLimit = cat?.limit_enabled && cat?.spending_limit > 0;
              const limit = hasLimit ? cat.spending_limit : null;

              const pct = hasLimit
                ? Math.min(100, Math.round((amount / limit) * 100))
                : grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;

              const isOverLimit = hasLimit && amount > limit;

              return (
                <div key={category} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className={`text-xs ${color}`}>{category}</Badge>
                    <div className="flex items-center gap-2">
                      {hasLimit ? (
                        <span className={`text-xs font-medium ${isOverLimit ? "text-rose-500" : "text-slate-400"}`}>
                          ${amount.toFixed(2)} / ${limit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      ) : (
                        <>
                          <span className="text-xs text-slate-400">{pct}%</span>
                          <span className="font-semibold text-slate-800 text-sm">
                            ${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isOverLimit ? "bg-rose-400" : hasLimit ? "bg-emerald-400" : "bg-slate-400"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}