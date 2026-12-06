import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ShoppingBag, Loader2, Filter, Tag, Pencil } from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import AddPurchaseDialog from "@/components/budget/AddPurchaseDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Purchases() {
  const { data: currentUser } = useCurrentUser();
  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pastCategoryFilter, setPastCategoryFilter] = useState("all");
  const [selectedPastMonth, setSelectedPastMonth] = useState(null);
  const queryClient = useQueryClient();



  const { data: purchases, isLoading } = useQuery({
    queryKey: ['purchases'],
    queryFn: () => api.entities.Purchase.filter({ created_by: currentUser.email }, '-date'), enabled: !!currentUser?.email,
  });

  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name'), enabled: !!currentUser?.email,
  });

  const { data: incomeSettings } = useQuery({
    queryKey: ['incomeSettings'],
    queryFn: () => api.entities.IncomeSettings.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email,
  });

  const { data: fixedExpenses } = useQuery({
    queryKey: ['fixedExpenses'],
    queryFn: () => api.entities.FixedExpense.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email,
  });

  const { data: savingsGoals } = useQuery({
    queryKey: ['savingsGoals'],
    queryFn: () => api.entities.SavingsGoal.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email,
  });

  const categoryColorMap = Object.fromEntries(
    (categories || []).map(cat => [cat.name, cat.color || "bg-slate-100 text-slate-700 border-slate-200"])
  );

  const createPurchase = useMutation({
    mutationFn: (data) => api.entities.Purchase.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }),
  });

  const deletePurchase = useMutation({
    mutationFn: (id) => api.entities.Purchase.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }),
  });

  const updatePurchase = useMutation({
    mutationFn: ({ id, data }) => api.entities.Purchase.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] }),
  });

  const handleEdit = (purchase) => {
    setEditingPurchase(purchase);
    setShowAddPurchase(true);
  };

  const handleSave = async (data) => {
    if (editingPurchase) {
      await updatePurchase.mutateAsync({ id: editingPurchase.id, data });
      setEditingPurchase(null);
    } else {
      await createPurchase.mutateAsync(data);
    }
  };

  const now = new Date();
  const currentMonthStart = format(startOfMonth(now), 'yyyy-MM-dd');
  const currentMonthEnd = format(endOfMonth(now), 'yyyy-MM-dd');

  // Current month purchases
  const currentMonthPurchases = purchases?.filter(p =>
    p.date >= currentMonthStart && p.date <= currentMonthEnd &&
    (categoryFilter === "all" || p.category === categoryFilter)
  ) || [];

  const totalSpent = currentMonthPurchases.reduce((sum, p) => sum + (p.amount || 0), 0);

  const groupByDate = (list) => list.reduce((groups, purchase) => {
    const date = purchase.date;
    if (!groups[date]) groups[date] = [];
    groups[date].push(purchase);
    return groups;
  }, {});

  const groupedPurchases = groupByDate(currentMonthPurchases);

  // All past purchases grouped by month (unfiltered, for the dropdown)
  const allPastPurchases = purchases?.filter(p => p.date < currentMonthStart) || [];
  const pastMonthKeys = [...new Set(allPastPurchases.map(p => p.date.substring(0, 7)))].sort((a, b) => b.localeCompare(a));

  // Auto-select most recent past month when data loads
  useEffect(() => {
    if (!selectedPastMonth && pastMonthKeys.length > 0) {
      setSelectedPastMonth(pastMonthKeys[0]);
    }
  }, [pastMonthKeys.join(',')]);

  const activePastMonth = selectedPastMonth || pastMonthKeys[0] || null;

  // Filtered purchases for the selected past month
  const selectedMonthPurchases = allPastPurchases.filter(p =>
    p.date.startsWith(activePastMonth || '') &&
    (pastCategoryFilter === "all" || p.category === pastCategoryFilter)
  );

  const groupedByDate = groupByDate(selectedMonthPurchases);

  // Budget calculation
  const income = incomeSettings?.[0];
  const monthlyIncome = income ? (income.paycheck_amount * income.paychecks_per_year) / 12 : 0;
  const totalFixedExpenses = fixedExpenses?.reduce((sum, e) => sum + (e.amount || 0), 0) || 0;
  const totalMonthlySavings = savingsGoals?.reduce((sum, g) => !g.paused ? sum + (g.monthly_contribution || 0) : sum, 0) || 0;
  const monthlyBudget = monthlyIncome - totalFixedExpenses - totalMonthlySavings;

  const selectedMonthTotal = allPastPurchases
    .filter(p => p.date.startsWith(activePastMonth || ''))
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const budgetDiff = monthlyBudget - selectedMonthTotal;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Purchases</h1>
            <p className="text-slate-500 mt-1">Track and manage your spending</p>
          </div>
          <Button 
            onClick={() => setShowAddPurchase(true)}
            className="bg-slate-900 hover:bg-slate-800 shadow-lg shadow-slate-900/10"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Purchase
          </Button>
        </div>

        <Tabs defaultValue="current">
          <TabsList className="mb-6">
            <TabsTrigger value="current">This Month</TabsTrigger>
            <TabsTrigger value="past">Past Months</TabsTrigger>
          </TabsList>

          {/* THIS MONTH TAB */}
          <TabsContent value="current">
            <Card className="mb-6 border-slate-200/50 bg-white/80 backdrop-blur-sm">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Filter className="h-4 w-4 text-slate-400" />
                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                      <SelectTrigger className="w-40 h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {categories?.map((cat) => (
                          <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-500">{currentMonthPurchases.length} purchases</p>
                    <p className="text-xl font-bold text-slate-900">
                      ${totalSpent.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {isLoading ? (
              <div className="text-center py-16"><Loader2 className="h-8 w-8 animate-spin mx-auto text-slate-400" /></div>
            ) : currentMonthPurchases.length === 0 ? (
              <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
                <CardContent className="py-16 text-center">
                  <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-slate-300" />
                  <h3 className="text-lg font-semibold text-slate-700 mb-2">No purchases this month</h3>
                  <p className="text-slate-500 mb-4">Start tracking your spending</p>
                  <Button onClick={() => setShowAddPurchase(true)}><Plus className="h-4 w-4 mr-2" />Add Purchase</Button>
                </CardContent>
              </Card>
            ) : (
              <PurchaseDateGroups grouped={groupedPurchases} categoryColorMap={categoryColorMap} onEdit={handleEdit} onDelete={(id) => deletePurchase.mutate(id)} />
            )}
          </TabsContent>

          {/* PAST MONTHS TAB */}
          <TabsContent value="past">
            {isLoading ? (
              <div className="text-center py-16"><Loader2 className="h-8 w-8 animate-spin mx-auto text-slate-400" /></div>
            ) : pastMonthKeys.length === 0 ? (
              <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
                <CardContent className="py-16 text-center">
                  <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-slate-300" />
                  <h3 className="text-lg font-semibold text-slate-700 mb-2">No past purchases</h3>
                  <p className="text-slate-500">Purchases from previous months will appear here</p>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Controls */}
                <Card className="mb-6 border-slate-200/50 bg-white/80 backdrop-blur-sm">
                  <CardContent className="p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <Select value={activePastMonth} onValueChange={setSelectedPastMonth}>
                          <SelectTrigger className="w-44 h-9">
                            <SelectValue placeholder="Select month" />
                          </SelectTrigger>
                          <SelectContent>
                            {pastMonthKeys.map(mk => (
                              <SelectItem key={mk} value={mk}>
                                {format(new Date(mk + '-01T12:00:00'), 'MMMM yyyy')}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select value={pastCategoryFilter} onValueChange={setPastCategoryFilter}>
                          <SelectTrigger className="w-40 h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Categories</SelectItem>
                            {categories?.map((cat) => (
                              <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold text-slate-900">
                          ${selectedMonthTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })} spent
                        </p>
                        {monthlyBudget > 0 && (
                          <p className={`text-sm font-medium ${budgetDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {budgetDiff >= 0
                              ? `$${budgetDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })} under budget`
                              : `$${Math.abs(budgetDiff).toLocaleString('en-US', { minimumFractionDigits: 2 })} over budget`}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {selectedMonthPurchases.length === 0 ? (
                  <p className="text-center text-slate-500 py-8">No purchases match the selected filter.</p>
                ) : (
                  <PurchaseDateGroups grouped={groupedByDate} categoryColorMap={categoryColorMap} onEdit={handleEdit} onDelete={(id) => deletePurchase.mutate(id)} />
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <AddPurchaseDialog
 
        open={showAddPurchase} 
        onOpenChange={(val) => { setShowAddPurchase(val); if (!val) setEditingPurchase(null); }}
        onSave={handleSave}
        editPurchase={editingPurchase}
      />
    </div>
  );
}

function PurchaseDateGroups({ grouped, categoryColorMap, onEdit, onDelete }) {
  return (
    <div className="space-y-4">
      {Object.entries(grouped)
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([date, dayPurchases]) => (
          <div key={date}>
            <h3 className="text-sm font-medium text-slate-500 mb-3 px-1">
              {format(new Date(date + 'T12:00:00'), 'EEEE, MMMM d, yyyy')}
            </h3>
            <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm overflow-hidden">
              <div className="divide-y divide-slate-100">
                {dayPurchases.map((purchase) => {
                  const color = categoryColorMap[purchase.category] || "bg-slate-100 text-slate-700 border-slate-200";
                  return (
                    <div key={purchase.id} className="flex items-center justify-between p-4 hover:bg-slate-50/80 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`p-2.5 rounded-xl ${color.split(' ')[0]}`}>
                          <Tag className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-800">{purchase.description}</p>
                          <Badge variant="outline" className={`text-xs mt-1 ${color}`}>
                            {purchase.category}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800 text-lg">
                          {purchase.amount < 0 ? `+$${Math.abs(purchase.amount).toFixed(2)}` : `-$${purchase.amount?.toFixed(2)}`}
                        </span>
                        <Button variant="ghost" size="icon" onClick={() => onEdit(purchase)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => onDelete(purchase.id)} className="text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        ))}
    </div>
  );
}