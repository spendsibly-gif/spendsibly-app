import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CreditCard, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function FixedExpenses() {
  const { data: currentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [adding, setAdding] = useState(false);

  const { data: fixedExpenses, isLoading } = useQuery({ queryKey: ['fixedExpenses'], queryFn: () => api.entities.FixedExpense.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email });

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

  const total = fixedExpenses?.reduce((sum, e) => sum + (e.amount || 0), 0) || 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Fixed Expenses</h1>
          <p className="text-slate-500 mt-1">Recurring monthly costs subtracted from your income</p>
        </div>
        <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-rose-600" />Fixed Monthly Expenses</CardTitle>
              <Badge variant="secondary" className="text-base px-3 py-1">${total.toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo</Badge>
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
              {isLoading ? <Loader2 className="h-5 w-5 animate-spin mx-auto" /> :
                fixedExpenses?.length === 0 ? <p className="text-center text-slate-500 py-4">No fixed expenses yet</p> :
                fixedExpenses?.map(exp => (
                  <div key={exp.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                    <span className="font-medium text-slate-800">{exp.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-slate-700">${exp.amount?.toFixed(2)}/mo</span>
                      <Button variant="ghost" size="icon" onClick={() => deleteExpense(exp.id)} className="text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              }
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}