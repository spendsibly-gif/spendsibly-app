import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Plus, Trash2, PiggyBank, Loader2, Target, Pause, Play, Pencil } from "lucide-react";
import { toast } from "sonner";
import EditGoalDialog from "@/components/savings/EditGoalDialog";
import Logo from "@/components/Logo";

export default function Savings() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("");
  const [monthlyContribution, setMonthlyContribution] = useState("");
  const [monthsToGoal, setMonthsToGoal] = useState("");
  const [adding, setAdding] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);

  const handleMonthsChange = (val) => {
    setMonthsToGoal(val);
    const months = parseInt(val);
    const target = parseFloat(targetAmount);
    const already = parseFloat(currentAmount) || 0;
    if (months > 0 && target > 0) {
      const needed = Math.max(0, target - already);
      setMonthlyContribution((needed / months).toFixed(2));
    }
  };

  const handleTargetOrCurrentChange = (field, val) => {
    if (field === "target") setTargetAmount(val);
    if (field === "current") setCurrentAmount(val);
    const months = parseInt(monthsToGoal);
    if (months > 0) {
      const target = field === "target" ? parseFloat(val) : parseFloat(targetAmount);
      const already = field === "current" ? parseFloat(val) || 0 : parseFloat(currentAmount) || 0;
      if (target > 0) {
        const needed = Math.max(0, target - already);
        setMonthlyContribution((needed / months).toFixed(2));
      }
    }
  };

  const { data: currentUser } = useCurrentUser();

  const { data: goals, isLoading } = useQuery({
    queryKey: ["savingsGoals"],
    queryFn: () => api.entities.SavingsGoal.filter({ created_by: currentUser.email }),
    enabled: !!currentUser,
  });

  const createGoal = useMutation({
    mutationFn: (data) => api.entities.SavingsGoal.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["savingsGoals"] })
  });

  const deleteGoal = useMutation({
    mutationFn: (id) => api.entities.SavingsGoal.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["savingsGoals"] })
  });

  const updateGoal = useMutation({
    mutationFn: ({ id, data }) => api.entities.SavingsGoal.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["savingsGoals"] })
  });

  const handleAdd = async () => {
    if (!name || !targetAmount) return;
    setAdding(true);
    await createGoal.mutateAsync({
      name,
      target_amount: parseFloat(targetAmount),
      current_amount: parseFloat(currentAmount) || 0,
      monthly_contribution: parseFloat(monthlyContribution) || 0
    });
    setName("");
    setTargetAmount("");
    setCurrentAmount("");
    setMonthlyContribution("");
    setMonthsToGoal("");
    setShowForm(false);
    setAdding(false);
    toast.success("Savings goal added!");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Logo size="md" className="mb-2 sm:hidden" />
              <div>
                <h1 className="text-slate-900 text-2xl font-bold tracking-tight">Savings Goals</h1>
                <p className="text-slate-500 mt-1 text-sm">Track your progress toward financial goals</p>
              </div>
            </div>
            <Button
              onClick={() => setShowForm(!showForm)}
              className="hidden sm:flex bg-brand hover:bg-brand-dark">
              
              <Plus className="h-4 w-4 mr-2" />
              New Goal
            </Button>
          </div>
          <Button
            onClick={() => setShowForm(!showForm)}
            className="sm:hidden mt-4 w-full bg-brand hover:bg-brand-dark">
            
            <Plus className="h-4 w-4 mr-2" />
            New Goal
          </Button>
        </div>

        {/* Add Goal Form */}
        {showForm &&
        <Card className="mb-6 border-slate-200/50 bg-white/80 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4 text-emerald-600" />
                New Savings Goal
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Goal Name</Label>
                  <Input placeholder="e.g. Emergency Fund" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Target Amount</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                    <Input className="pl-7" type="number" placeholder="0.00" value={targetAmount} onChange={(e) => handleTargetOrCurrentChange("target", e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Already Saved</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                    <Input className="pl-7" type="number" placeholder="0.00" value={currentAmount} onChange={(e) => handleTargetOrCurrentChange("current", e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Months to Achieve Goal</Label>
                  <Input type="number" placeholder="e.g. 12" value={monthsToGoal} onChange={(e) => handleMonthsChange(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Monthly Contribution</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                    <Input className="pl-7" type="number" placeholder="0.00" value={monthlyContribution} onChange={(e) => {setMonthlyContribution(e.target.value);setMonthsToGoal("");}} />
                  </div>
                  {monthsToGoal && monthlyContribution &&
                <p className="text-xs text-emerald-600">Auto-calculated from {monthsToGoal} months</p>
                }
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleAdd} disabled={!name || !targetAmount || adding} className="bg-brand hover:bg-brand-dark">
                  {adding ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                  Add Goal
                </Button>
                <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        }

        {/* Goals List */}
        {isLoading ?
        <div className="text-center py-16 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3" />
            Loading goals...
          </div> :
        goals?.length === 0 ?
        <div className="text-center py-16 text-slate-500">
            <PiggyBank className="h-16 w-16 mx-auto mb-4 text-slate-300" />
            <p className="text-lg font-medium">No savings goals yet</p>
            <p className="text-sm">Click "New Goal" to get started</p>
          </div> :

        <div className="space-y-4">
            {goals?.map((goal) => {
            const pct = Math.min(100, Math.round((goal.current_amount || 0) / goal.target_amount * 100));
            const remaining = goal.target_amount - (goal.current_amount || 0);
            const monthsLeft = goal.monthly_contribution > 0 ? Math.ceil(remaining / goal.monthly_contribution) : null;

            return (
              <Card key={goal.id} className={goal.paused ? "border-dashed border-slate-300 bg-white/50" : "border-slate-200/50 bg-white/80 backdrop-blur-sm"}>
                  <CardContent className="pt-6">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className={`font-semibold ${goal.paused ? "text-slate-600" : "text-slate-900"}`}>{goal.name}</h3>
                          {goal.paused && <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-600 border border-amber-300 rounded-full px-2 py-0.5">Paused</span>}
                        </div>
                        <p className="text-sm text-slate-500">
                          ${(goal.current_amount || 0).toLocaleString()} of ${goal.target_amount.toLocaleString()} saved
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold ${pct >= 100 ? "text-emerald-600" : "text-slate-700"}`}>{pct}%</span>
                        <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditingGoal(goal)}
                        className="text-slate-400 hover:text-slate-600 hover:bg-slate-50">
                        
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => updateGoal.mutate({ id: goal.id, data: { paused: !goal.paused } })}
                        className={goal.paused ? "text-amber-500 hover:text-amber-600 hover:bg-amber-50" : "text-slate-400 hover:text-amber-500 hover:bg-amber-50"}
                        title={goal.paused ? "Resume goal" : "Pause goal"}>
                        
                          {goal.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                        </Button>
                        <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteGoal.mutate(goal.id)}
                        className="text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                        
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <Progress value={pct} className="h-3 mb-3" />
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>${remaining > 0 ? remaining.toLocaleString() : "0"} remaining</span>
                      {goal.monthly_contribution > 0 &&
                    <span>
                          ${goal.monthly_contribution}/mo
                          {monthsLeft !== null && remaining > 0 && ` · ~${monthsLeft} months left`}
                          {remaining <= 0 && " · Goal reached! 🎉"}
                        </span>
                    }
                    </div>
                    {/* Add to savings */}
                    <AddToSavings goal={goal} onUpdate={(id, data) => updateGoal.mutate({ id, data })} />
                  </CardContent>
                </Card>);

          })}
          </div>
        }
      </div>

      <EditGoalDialog
        goal={editingGoal}
        open={!!editingGoal}
        onOpenChange={(val) => {if (!val) setEditingGoal(null);}}
        onSave={async (id, data) => {
          await updateGoal.mutateAsync({ id, data });
          toast.success("Goal updated!");
        }} />
      
    </div>);

}

function AddToSavings({ goal, onUpdate }) {
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (!amount) return;
    setSaving(true);
    await onUpdate(goal.id, { current_amount: (goal.current_amount || 0) + parseFloat(amount) });
    setAmount("");
    setSaving(false);
    toast.success("Savings updated!");
  };

  return (
    <div className="mt-4 flex gap-2">
      <div className="relative flex-1">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
        <Input className="pl-7 h-9 text-sm" type="number" placeholder="Add to savings" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <Button size="sm" onClick={handleAdd} disabled={!amount || saving} className="bg-emerald-600 hover:bg-emerald-700">
        {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
      </Button>
    </div>);

}