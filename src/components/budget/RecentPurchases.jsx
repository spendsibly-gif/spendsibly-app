import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { ShoppingBag, Tag, Pencil, Trash2 } from "lucide-react";

export default function RecentPurchases({ purchases, onEdit, onDelete }) {
  const [showAll, setShowAll] = useState(false);
  const { data: currentUser } = useCurrentUser();
  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50),
    enabled: !!currentUser,
  });

  const colorMap = Object.fromEntries(
    (categories || []).map(cat => [cat.name, cat.color || "bg-slate-100 text-slate-700 border-slate-200"])
  );
  if (!purchases || purchases.length === 0) {
    return (
      <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-slate-800">Recent Purchases</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-slate-500">
            <ShoppingBag className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p>No purchases yet this month</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-slate-800">Recent Purchases</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {(showAll ? purchases : purchases.slice(0, 5)).map((purchase) => {
          const color = colorMap[purchase.category] || "bg-slate-100 text-slate-700 border-slate-200";
          return (
            <div 
              key={purchase.id} 
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`p-2 rounded-lg shrink-0 ${color.split(' ')[0]}`}>
                  <Tag className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">{purchase.description}</p>
                  <p className="text-xs text-slate-500">{format(new Date(String(purchase.date).slice(0, 10) + 'T12:00:00'), 'MMM d, yyyy')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  {purchase.amount < 0
                    ? <p className="font-semibold text-brand">+${Math.abs(purchase.amount).toFixed(2)} <span className="text-xs font-medium">refund</span></p>
                    : <p className="font-semibold text-slate-800">-${purchase.amount.toFixed(2)}</p>}
                  <Badge variant="outline" className={`text-xs ${color}`}>
                    {purchase.category}
                  </Badge>
                </div>
                {onEdit && (
                  <Button variant="ghost" size="icon" onClick={() => onEdit(purchase)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 h-7 w-7">
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
                {onDelete && (
                  <Button variant="ghost" size="icon" onClick={() => onDelete(purchase.id)} className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 h-7 w-7">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        {purchases.length > 5 && (
          <button
            onClick={() => setShowAll(!showAll)}
            className="w-full text-sm text-slate-500 hover:text-slate-800 pt-2 text-center transition-colors"
          >
            {showAll ? "Show less" : `View all ${purchases.length} purchases`}
          </button>
        )}
      </CardContent>
    </Card>
  );
}
