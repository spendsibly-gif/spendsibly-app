import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useFixedExpenseAdjustment } from "@/hooks/useFixedExpenseAdjustment";
import { api } from "@/api/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { PiggyBank, CreditCard, Plus, Trash2, Loader2, SlidersHorizontal, Pencil, Check, X } from "lucide-react";
import CategoryLimits from "@/components/budget/CategoryLimits";
import ManageCategories from "@/components/budget/ManageCategories";
import OneOffIncome from "@/components/budget/OneOffIncome";
import IncomeSettingsPanel from "@/components/budget/IncomeSettings";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import Logo from "@/components/Logo";

export default function Budget() {
  const queryClient = useQueryClient();
  const currentMonth = format(new Date(), 'yyyy-MM');
  const now = new Date();
  const { data: currentUser } = useCurrentUser();

  // Fixed expenses state
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");

  const { data: incomeSettings } = useQuery({ queryKey: ['incomeSettings'], queryFn: () => api.entities.IncomeSettings.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: fixedExpenses, isLoading: loadingExpenses } = useQuery({ queryKey: ['fixedExpenses'], queryFn: () => api.entities.FixedExpense.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: purchases } = useQuery({ queryKey: ['purchases'], queryFn: () => api.entities.Purchase.filter({ created_by: currentUser.email }, '-date'), enabled: !!currentUser });
  const { data: savingsGoals } = useQuery({ queryKey: ['savingsGoals'], queryFn: () => api.entities.SavingsGoal.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: carryovers } = useQuery({ queryKey: ['monthlyCarryover', currentMonth], queryFn: () => api.entities.MonthlyCarryover.filter({ created_by: currentUser.email }), enabled: !!currentUser });

  // Fixed expense handlers
  const addExpense = async () => {
    if (!name || !amount) return;
    setAdding(true);
    await api.entities.FixedExpense.create({ name, amount: parseFloat(amount) });
    queryClient.invalidateQueries({ queryKey: ['fixedExpenses'] });
    setName(""); setAmount(""); setAdding(false);
    toast.success("Expense added!");
  };

  const deleteExpense = async (id) => {
    await api.entities.FixedExpense.delete(id);
    queryClient.invalidateQueries({ queryKey: ['fixedExpenses'] });
    toast.success("Expense removed");
  };

  const startEdit = (exp) => {
    setEditingId(exp.id);
    setEditName(exp.name);
    setEditAmount(exp.amount?.toString() || "");
  };

  const forgetBankName = async (exp, name) => {
    await api.entities.FixedExpense.update(exp.id, { bank_names: (exp.bank_names || []).filter((n) => n !== name) });
    queryClient.invalidateQueries({ queryKey: ['fixedExpenses'] });
    toast.success(`${exp.name} will no longer match "${name}"`);
  };

  const saveEdit = async () => {
    if (!editName || !editAmount) return;
    await api.entities.FixedExpense.update(editingId, { name: editName, amount: parseFloat(editAmount) });
    queryClient.invalidateQueries({ queryKey: ['fixedExpenses'] });
    setEditingId(null);
    toast.success("Expense updated!");
  };

  // Budget calculations — sum ALL income sources
  const monthlyIncome = (incomeSettings || []).reduce(
    (sum, i) => sum + (i.paycheck_amount * i.paychecks_per_year) / 12,
    0
  );
  const totalFixedExpenses = fixedExpenses?.reduce((sum, e) => sum + (e.amount || 0), 0) || 0;
  const totalMonthlySavings = savingsGoals?.reduce((sum, g) => !g.paused ? sum + (g.monthly_contribution || 0) : sum, 0) || 0;
  const carryoverAmount = carryovers?.filter((c) => c.month === currentMonth).reduce((sum, c) => sum + (c.amount || 0), 0) || 0;
  // Fixed expenses charged more or less than usual this month move the budget by the difference.
  const { adjustment: fixedAdjustment, details: fixedDetails } = useFixedExpenseAdjustment(currentMonth, fixedExpenses);
  const monthlyBudget = monthlyIncome - totalFixedExpenses - totalMonthlySavings + carryoverAmount + fixedAdjustment;

  const monthStart = format(startOfMonth(now), 'yyyy-MM-dd');
  const monthEnd = format(endOfMonth(now), 'yyyy-MM-dd');
  const thisMonthPurchases = purchases?.filter((p) => p.date >= monthStart && p.date <= monthEnd) || [];
  const monthlySpending = thisMonthPurchases.reduce((sum, p) => sum + (p.amount || 0), 0);
  const remaining = monthlyBudget - monthlySpending;
  const pct = monthlyBudget > 0 ? Math.min(100, Math.round(monthlySpending / monthlyBudget * 100)) : 0;

  const rows = [
    { label: "Monthly Income", amount: monthlyIncome, color: "text-emerald-600", sign: "+" },
    { label: "Fixed Expenses", amount: totalFixedExpenses, color: "text-rose-600", sign: "-" },
    { label: "Savings Contributions", amount: totalMonthlySavings, color: "text-blue-600", sign: "-" },
    ...(Math.abs(carryoverAmount) >= 0.01 ? [{ label: "Carryover & income adjustments", amount: Math.abs(carryoverAmount), color: carryoverAmount > 0 ? "text-teal-600" : "text-amber-600", sign: carryoverAmount > 0 ? "+" : "-" }] : []),
    ...fixedDetails.map((d) => ({
      label: `${d.name} charged ${d.diff > 0 ? "less" : "more"} than usual`,
      amount: Math.abs(d.diff), color: d.diff > 0 ? "text-teal-600" : "text-amber-600", sign: d.diff > 0 ? "+" : "-",
    })),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <Logo size="md" className="mb-2 sm:hidden" />
            <div>
              <h1 className="text-slate-900 text-2xl font-bold tracking-tight">Budget</h1>
              <p className="text-slate-500 mt-1 text-sm">{format(now, 'MMMM yyyy')}</p>
            </div>
          </div>
        </div>

        <Tabs defaultValue="overview">
          <TabsList className="w-full mb-6">
            <TabsTrigger value="overview" className="flex-1 text-xs sm:text-sm">Overview</TabsTrigger>
            <TabsTrigger value="income" className="flex-1 text-xs sm:text-sm">Income</TabsTrigger>
            <TabsTrigger value="expenses" className="flex-1 text-xs sm:text-sm">Fixed Expenses</TabsTrigger>
            <TabsTrigger value="limits" className="flex-1 text-xs sm:text-sm">Categories & Limits</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><PiggyBank className="h-5 w-5 text-slate-600" />Budget Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {rows.map((row) =>
                  <div key={row.label} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <span className="text-slate-700">{row.label}</span>
                    <span className={`font-semibold ${row.color}`}>{row.sign}${row.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-3 font-bold text-slate-900 text-lg">
                  <span>Monthly Budget</span>
                  <span>${monthlyBudget.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="text-base">This Month's Spending</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between text-sm text-slate-600 mb-1">
                  <span>${monthlySpending.toFixed(2)} spent</span>
                  <span>${monthlyBudget.toFixed(2)} budget</span>
                </div>
                <Progress value={pct} className="h-3" />
                <p className={`text-sm font-semibold ${remaining >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {remaining >= 0 ? `$${remaining.toFixed(2)} remaining` : `$${Math.abs(remaining).toFixed(2)} over budget`}
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Income Tab */}
          <TabsContent value="income" className="space-y-4">
            <IncomeSettingsPanel />
            <OneOffIncome />
          </TabsContent>

          {/* Fixed Expenses Tab */}
          <TabsContent value="expenses">
            <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-rose-600" />Fixed Monthly Expenses</CardTitle>
                  <Badge variant="secondary" className="text-base px-3 py-1">${totalFixedExpenses.toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input placeholder="Expense name" value={name} onChange={(e) => setName(e.target.value)} />
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                      <Input type="number" step="0.01" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} className="pl-7" />
                    </div>
                  </div>
                  <Button onClick={addExpense} disabled={!name || !amount || adding}>
                    {adding ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}Add Expense
                  </Button>
                </div>
                <Separator />
                <div className="space-y-2">
                  {loadingExpenses ? <Loader2 className="h-5 w-5 animate-spin mx-auto" /> :
                    fixedExpenses?.length === 0 ? <p className="text-center text-slate-500 py-4">No fixed expenses yet</p> :
                    fixedExpenses?.map((exp) =>
                      editingId === exp.id ? (
                        <div key={exp.id} className="flex items-center gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200">
                          <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-8 text-sm flex-1" />
                          <div className="relative w-28">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
                            <Input type="number" step="0.01" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} className="h-8 text-sm pl-6" />
                          </div>
                          <Button size="icon" variant="ghost" onClick={saveEdit} className="h-8 w-8 text-emerald-600 hover:bg-emerald-50">
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => setEditingId(null)} className="h-8 w-8 text-slate-400 hover:bg-slate-100">
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div key={exp.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                          <div className="min-w-0">
                            <span className="font-medium text-slate-800">{exp.name}</span>
                            {(exp.bank_names || []).length > 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                                <span>Matches bank charges from:</span>
                                {exp.bank_names.map((n) => (
                                  <span key={n} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 capitalize">
                                    {n}
                                    <button type="button" onClick={() => forgetBankName(exp, n)} aria-label={`Stop matching ${n}`} className="hover:text-rose-600">
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-semibold text-slate-700">${exp.amount?.toFixed(2)}/mo</span>
                            <Button variant="ghost" size="icon" onClick={() => startEdit(exp)} className="text-slate-400 hover:text-blue-600 hover:bg-blue-50">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => deleteExpense(exp.id)} className="text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )
                    )
                  }
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Categories & Limits Tab */}
          <TabsContent value="limits">
            <ManageCategories />
            <div className="mt-4">
              <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm mb-4">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><SlidersHorizontal className="h-5 w-5 text-violet-600" />Category Spending Limits</CardTitle>
                  <CardDescription>Toggle a limit on/off per category and set your monthly cap. You'll see how much you've spent vs. your limit.</CardDescription>
                </CardHeader>
              </Card>
              <CategoryLimits purchases={thisMonthPurchases} monthlyBudget={monthlyBudget} />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
