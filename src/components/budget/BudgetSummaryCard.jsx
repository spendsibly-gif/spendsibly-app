import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

export default function BudgetSummaryCard({ title, amount, subtitle, type = "neutral", icon: Icon = Wallet }) {
  const colors = {
    income: "from-emerald-500/10 to-emerald-500/5 border-emerald-500/20",
    expense: "from-rose-500/10 to-rose-500/5 border-rose-500/20",
    budget: "from-blue-500/10 to-blue-500/5 border-blue-500/20",
    savings: "from-purple-500/10 to-purple-500/5 border-purple-500/20",
    neutral: "from-slate-500/10 to-slate-500/5 border-slate-200"
  };

  const iconColors = {
    income: "text-emerald-600 bg-emerald-100",
    expense: "text-rose-600 bg-rose-100",
    budget: "text-blue-600 bg-blue-100",
    savings: "text-purple-600 bg-purple-100",
    neutral: "text-slate-600 bg-slate-100"
  };

  const amountColors = {
    income: "text-emerald-700",
    expense: "text-rose-700",
    budget: "text-blue-700",
    savings: "text-purple-700",
    neutral: "text-slate-900"
  };

  return (
    <Card className={cn(
      "border bg-gradient-to-br transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5",
      colors[type]
    )}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-500 tracking-wide uppercase">{title}</p>
            <p className={cn("text-3xl font-bold tracking-tight", amountColors[type])}>
              ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            {subtitle && (
              <p className="text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <div className={cn("p-3 rounded-xl", iconColors[type])}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}