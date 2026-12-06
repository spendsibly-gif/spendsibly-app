import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export default function SpendingProgress({ spent, budget }) {
  const percentage = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const remaining = budget - spent;
  const isOverBudget = spent > budget;
  
  return (
    <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-semibold text-slate-800">This Month's Spending</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-slate-600">
              ${spent.toLocaleString('en-US', { minimumFractionDigits: 2 })} spent
            </span>
            <span className="text-slate-500">
              of ${budget.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="relative">
            <Progress 
              value={percentage} 
              className={cn(
                "h-3 rounded-full",
                isOverBudget ? "[&>div]:bg-rose-500" : percentage > 80 ? "[&>div]:bg-amber-500" : "[&>div]:bg-emerald-500"
              )}
            />
          </div>
        </div>
        
        <div className={cn(
          "p-4 rounded-xl text-center",
          isOverBudget ? "bg-rose-50" : "bg-emerald-50"
        )}>
          <p className={cn(
            "text-2xl font-bold",
            isOverBudget ? "text-rose-700" : "text-emerald-700"
          )}>
            {isOverBudget ? "-" : ""}${Math.abs(remaining).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className={cn(
            "text-sm",
            isOverBudget ? "text-rose-600" : "text-emerald-600"
          )}>
            {isOverBudget ? "Over budget" : "Remaining this month"}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}