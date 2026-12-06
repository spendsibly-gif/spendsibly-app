import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Loader2, Tag } from "lucide-react";
import { toast } from "sonner";

export default function CategoryLimits({ purchases, monthlyBudget }) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState({});
  const { data: currentUser } = useCurrentUser();

  const { data: categories, isLoading } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50),
    enabled: !!currentUser,
  });

  const handleToggle = async (cat, enabled) => {
    setSaving((s) => ({ ...s, [cat.id]: true }));
    await api.entities.SpendingCategory.update(cat.id, { limit_enabled: enabled });
    queryClient.invalidateQueries({ queryKey: ['spendingCategories'] });
    setSaving((s) => ({ ...s, [cat.id]: false }));
    toast.success(enabled ? `Limit enabled for ${cat.name}` : `Limit disabled for ${cat.name}`);
  };

  const handleLimitChange = async (cat, value) => {
    setSaving((s) => ({ ...s, [cat.id]: true }));
    await api.entities.SpendingCategory.update(cat.id, { spending_limit: parseFloat(value) || 0 });
    queryClient.invalidateQueries({ queryKey: ['spendingCategories'] });
    setSaving((s) => ({ ...s, [cat.id]: false }));
    toast.success(`Limit updated for ${cat.name}`);
  };

  const totalLimits = categories?.filter((c) => c.limit_enabled && c.spending_limit > 0).reduce((sum, c) => sum + c.spending_limit, 0) || 0;

  if (isLoading) return <div className="text-center py-12"><Loader2 className="h-6 w-6 animate-spin mx-auto text-slate-400" /></div>;

  if (!categories?.length) return (
    <div className="text-center py-12 text-slate-500">
      <Tag className="h-12 w-12 mx-auto mb-3 text-slate-300" />
      <p>No categories yet. Add categories in Settings first.</p>
    </div>);


  return (
    <div className="space-y-3">
      <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
        <CardContent className="pt-4 pb-4 flex items-center justify-between">
          <span className="text-slate-600 font-medium">Total Monthly Limits</span>
          <span className="text-xl font-bold text-slate-900">
            ${totalLimits.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            <span className="text-base font-normal text-slate-400"> / ${(monthlyBudget || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
          </span>
        </CardContent>
      </Card>

      {categories.map((cat) => {
        const spent = purchases?.filter((p) => p.category === cat.name).reduce((sum, p) => sum + (p.amount || 0), 0) || 0;
        const pct = cat.limit_enabled && cat.spending_limit > 0 ? Math.min(100, Math.round(spent / cat.spending_limit * 100)) : null;
        const overLimit = pct !== null && pct >= 100;

        return (
          <Card key={cat.id} className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Switch
                    checked={!!cat.limit_enabled}
                    onCheckedChange={(val) => handleToggle(cat, val)}
                    disabled={saving[cat.id]} />
                  
                  <span className="font-medium text-slate-800 truncate">{cat.name}</span>
                </div>

                {cat.limit_enabled ?
                <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500 text-sm">$</span>
                    <LimitInput
                    defaultValue={cat.spending_limit || ""}
                    onBlur={(val) => handleLimitChange(cat, val)}
                    disabled={saving[cat.id]} />
                  
                    <span className="text-xs text-slate-500">/mo</span>
                  </div> :

                <span className="text-xs text-slate-400 shrink-0">No limit</span>
                }
              </div>

              {cat.limit_enabled && cat.spending_limit > 0 &&
              <div className="mt-3 space-y-1">
                  


                
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    

                  
                  
                  </div>
                  
                </div>
              }
            </CardContent>
          </Card>);

      })}
    </div>);

}

function LimitInput({ defaultValue, onBlur, disabled }) {
  const [val, setVal] = useState(defaultValue);
  useState(() => {setVal(defaultValue);}, [defaultValue]);
  return (
    <Input
      type="number"
      step="0.01"
      min="0"
      placeholder="0.00"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => onBlur(val)}
      disabled={disabled}
      className="w-28 h-8 text-sm" />);


}