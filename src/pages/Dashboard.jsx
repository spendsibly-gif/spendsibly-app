import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useFixedExpenseAdjustment } from "@/hooks/useFixedExpenseAdjustment";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { Plus, FileUp } from "lucide-react";
import SpendingProgress from "@/components/budget/SpendingProgress";
import RecentPurchases from "@/components/budget/RecentPurchases";
import AddPurchaseDialog from "@/components/budget/AddPurchaseDialog";
import CategorySpending from "@/components/budget/CategorySpending";
import PurchaseFilters from "@/components/budget/PurchaseFilters";
import ImportPurchasesDialog from "@/components/budget/ImportPurchasesDialog";
import BankInbox from "@/components/budget/BankInbox";
import Logo from "@/components/Logo";

export default function Dashboard() {
  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState("current");
  const [filters, setFilters] = useState({ search: "", category: "", minAmount: "", maxAmount: "", dateFrom: "", dateTo: "" });
  const queryClient = useQueryClient();

  const { data: currentUser } = useCurrentUser();
  const currentMonthKey = format(new Date(), 'yyyy-MM');

  const { data: incomeSettings } = useQuery({ queryKey: ['incomeSettings'], queryFn: () => api.entities.IncomeSettings.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: fixedExpenses } = useQuery({ queryKey: ['fixedExpenses'], queryFn: () => api.entities.FixedExpense.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: purchases } = useQuery({ queryKey: ['purchases'], queryFn: () => api.entities.Purchase.filter({ created_by: currentUser.email }, '-date'), enabled: !!currentUser });
  const { data: savingsGoals } = useQuery({ queryKey: ['savingsGoals'], queryFn: () => api.entities.SavingsGoal.filter({ created_by: currentUser.email }), enabled: !!currentUser });
  const { data: carryovers } = useQuery({ queryKey: ['monthlyCarryover', currentMonthKey], queryFn: () => api.entities.MonthlyCarryover.filter({ created_by: currentUser.email }), enabled: !!currentUser });

  const monthlyIncome = (incomeSettings || []).reduce(
    (sum, i) => sum + (i.paycheck_amount * i.paychecks_per_year) / 12,
    0
  );
  const totalFixedExpenses = fixedExpenses?.reduce((sum, e) => sum + (e.amount || 0), 0) || 0;
  const totalMonthlySavings = savingsGoals?.reduce((sum, g) => !g.paused ? sum + (g.monthly_contribution || 0) : sum, 0) || 0;
  const carryoverAmount = carryovers?.filter((c) => c.month === currentMonthKey).reduce((sum, c) => sum + (c.amount || 0), 0) || 0;
  // Fixed expenses charged more or less than usual this month move the budget by the difference.
  const { adjustment: fixedAdjustment } = useFixedExpenseAdjustment(currentMonthKey, fixedExpenses);
  const monthlyBudget = monthlyIncome - totalFixedExpenses - totalMonthlySavings + carryoverAmount + fixedAdjustment;

  const now = new Date();
  const currentMonthStart = format(startOfMonth(now), 'yyyy-MM-dd');
  const currentMonthEnd = format(endOfMonth(now), 'yyyy-MM-dd');

  // Past month keys for the dropdown
  const allPastPurchases = purchases?.filter((p) => p.date < currentMonthStart) || [];
  const pastMonthKeys = [...new Set(allPastPurchases.map((p) => p.date.substring(0, 7)))].sort((a, b) => b.localeCompare(a));

  // Determine active month range
  const activeMonthKey = selectedMonth === "current" ? currentMonthKey : selectedMonth;
  const activeMonthStart = selectedMonth === "current" ? currentMonthStart : activeMonthKey + '-01';
  const activeMonthEnd = selectedMonth === "current" ?
  currentMonthEnd :
  format(endOfMonth(new Date(activeMonthKey + '-15')), 'yyyy-MM-dd');

  const activeMonthPurchases = purchases?.filter((p) => p.date >= activeMonthStart && p.date <= activeMonthEnd) || [];

  const filteredPurchases = activeMonthPurchases.filter((p) => {
    if (filters.search && !p.description.toLowerCase().includes(filters.search.toLowerCase())) return false;
    if (filters.category && p.category !== filters.category) return false;
    if (filters.minAmount && p.amount < parseFloat(filters.minAmount)) return false;
    if (filters.maxAmount && p.amount > parseFloat(filters.maxAmount)) return false;
    if (filters.dateFrom && p.date < filters.dateFrom) return false;
    if (filters.dateTo && p.date > filters.dateTo) return false;
    return true;
  });
  const monthlySpending = activeMonthPurchases.reduce((sum, p) => sum + (p.amount || 0), 0);

  const daysLeft = selectedMonth === "current" ? Math.max(1, endOfMonth(now).getDate() - now.getDate() + 1) : null;

  const activeMonthLabel = selectedMonth === "current" ?
  format(now, 'MMMM yyyy') :
  format(new Date(activeMonthKey + '-15'), 'MMMM yyyy');

  const createPurchase = useMutation({ mutationFn: (data) => api.entities.Purchase.create(data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }) });
  const updatePurchase = useMutation({ mutationFn: ({ id, data }) => api.entities.Purchase.update(id, data), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }) });
  const deletePurchase = useMutation({ mutationFn: (id) => api.entities.Purchase.delete(id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }) });

  const handleSave = async (data) => {
    if (editingPurchase) {await updatePurchase.mutateAsync({ id: editingPurchase.id, data });setEditingPurchase(null);} else
    {await createPurchase.mutateAsync(data);}
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Logo className="sm:hidden" />
          <h1 className="sr-only sm:not-sr-only text-slate-900 text-2xl font-extrabold tracking-tight">This Month</h1>
          <div className="flex items-center gap-2">
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger aria-label="Month" className="w-auto h-9 gap-1.5 rounded-full border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-semibold text-slate-900">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">{format(now, 'MMMM yyyy')}</SelectItem>
                {pastMonthKeys.map((mk) =>
                  <SelectItem key={mk} value={mk}>
                    {format(new Date(mk + '-15'), 'MMMM yyyy')}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            <button
              onClick={() => setShowImport(true)}
              aria-label="Import from bank file"
              className="flex items-center justify-center gap-2 h-9 min-w-9 px-2.5 sm:px-4 rounded-full text-sm font-semibold border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 transition-colors">
              <FileUp className="h-4 w-4" />
              <span className="hidden sm:inline">Import</span>
            </button>
            <button
              onClick={() => setShowAddPurchase(true)}
              className="hidden sm:flex items-center gap-2 h-9 px-4 rounded-full text-sm font-semibold bg-brand text-white hover:bg-brand-dark transition-colors">
              <Plus className="h-4 w-4" />
              Add Purchase
            </button>
          </div>
        </div>

        <div className="mb-4 empty:hidden"><BankInbox /></div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
          <SpendingProgress spent={monthlySpending} budget={monthlyBudget} purchases={activeMonthPurchases} daysLeft={daysLeft} />
          <CategorySpending purchases={activeMonthPurchases} />
          <div className="lg:col-span-2">
            <PurchaseFilters filters={filters} onChange={setFilters} />
          </div>
          <div className="lg:col-span-2">
            <RecentPurchases
              purchases={filteredPurchases}
              onEdit={(p) => {setEditingPurchase(p);setShowAddPurchase(true);}}
              onDelete={(id) => deletePurchase.mutate(id)} />
            
          </div>
        </div>
      </div>

      <AddPurchaseDialog
        open={showAddPurchase}
        onOpenChange={(val) => {setShowAddPurchase(val);if (!val) setEditingPurchase(null);}}
        onSave={handleSave}
        editPurchase={editingPurchase} />

      <ImportPurchasesDialog open={showImport} onOpenChange={setShowImport} />
      
    </div>);

}
