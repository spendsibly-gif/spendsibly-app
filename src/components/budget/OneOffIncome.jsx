import { useState } from "react";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PiggyBank, CalendarDays, Loader2, Plus } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export default function OneOffIncome() {
  const { data: currentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const currentMonth = format(new Date(), "yyyy-MM");

  const [amount, setAmount] = useState("");
  const [showDialog, setShowDialog] = useState(false);
  const [choice, setChoice] = useState(null); // 'savings' | 'budget'
  const [selectedGoalId, setSelectedGoalId] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: savingsGoals } = useQuery({
    queryKey: ["savingsGoals"],
    queryFn: () => api.entities.SavingsGoal.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email,
  });

  const activeGoals = savingsGoals?.filter((g) => !g.paused && g.current_amount < g.target_amount) || [];

  const handleSubmit = () => {
    if (!amount || parseFloat(amount) <= 0) return;
    setShowDialog(true);
    setChoice(null);
    setSelectedGoalId("");
  };

  const handleConfirm = async () => {
    const value = parseFloat(amount);
    setSaving(true);

    if (choice === "budget") {
      await api.entities.MonthlyCarryover.create({ month: currentMonth, amount: value });
      queryClient.invalidateQueries({ queryKey: ["monthlyCarryover", currentMonth] });
      toast.success(`$${value.toFixed(2)} added to this month's budget!`);
    } else if (choice === "savings" && selectedGoalId) {
      const goal = savingsGoals.find((g) => g.id === selectedGoalId);
      if (goal) {
        const newAmount = Math.min((goal.current_amount || 0) + value, goal.target_amount);
        await api.entities.SavingsGoal.update(selectedGoalId, { current_amount: newAmount });
        queryClient.invalidateQueries({ queryKey: ["savingsGoals"] });
        toast.success(`$${value.toFixed(2)} added to "${goal.name}"!`);
      }
    }

    setSaving(false);
    setAmount("");
    setShowDialog(false);
  };

  const canConfirm = choice === "budget" || (choice === "savings" && selectedGoalId);

  return (
    <>
      <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-teal-600" />
            One-Off Income
          </CardTitle>
          <CardDescription>Got a bonus, gift, or side income? Add it here and choose where it goes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 pl-7"
              />
            </div>
          </div>
          <Button
            onClick={handleSubmit}
            disabled={!amount || parseFloat(amount) <= 0}
            className="bg-teal-700 hover:bg-teal-800 text-white"
          >
            Add Income
          </Button>
        </CardContent>
      </Card>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Where should this money go?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-500 -mt-2">
            You're adding <span className="font-semibold text-slate-800">${parseFloat(amount || 0).toFixed(2)}</span>. Choose where to apply it:
          </p>

          <div className="grid grid-cols-1 gap-3 mt-2">
            <button
              onClick={() => setChoice("budget")}
              className={`flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all ${
                choice === "budget"
                  ? "border-teal-500 bg-teal-50"
                  : "border-slate-200 hover:border-slate-300 bg-white"
              }`}
            >
              <CalendarDays className={`h-6 w-6 flex-shrink-0 ${choice === "budget" ? "text-teal-600" : "text-slate-400"}`} />
              <div>
                <p className="font-semibold text-slate-800">Add to this month's budget</p>
                <p className="text-xs text-slate-500">Increases your spendable budget for {format(new Date(), "MMMM yyyy")}</p>
              </div>
            </button>

            <button
              onClick={() => setChoice("savings")}
              className={`flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all ${
                choice === "savings"
                  ? "border-violet-500 bg-violet-50"
                  : "border-slate-200 hover:border-slate-300 bg-white"
              }`}
            >
              <PiggyBank className={`h-6 w-6 flex-shrink-0 ${choice === "savings" ? "text-violet-600" : "text-slate-400"}`} />
              <div>
                <p className="font-semibold text-slate-800">Add to a savings goal</p>
                <p className="text-xs text-slate-500">Put it toward one of your savings goals</p>
              </div>
            </button>
          </div>

          {choice === "savings" && (
            <div className="space-y-2 mt-1">
              <Label>Select a goal</Label>
              {activeGoals.length === 0 ? (
                <p className="text-sm text-slate-400">No active savings goals found.</p>
              ) : (
                <Select value={selectedGoalId} onValueChange={setSelectedGoalId}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Choose a goal" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeGoals.map((goal) => (
                      <SelectItem key={goal.id} value={goal.id}>
                        {goal.name} (${(goal.current_amount || 0).toFixed(0)} / ${goal.target_amount.toFixed(0)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="flex gap-3 mt-2">
            <Button variant="outline" className="flex-1" onClick={() => setShowDialog(false)}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-slate-900 hover:bg-slate-800"
              disabled={!canConfirm || saving}
              onClick={handleConfirm}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Confirm
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}