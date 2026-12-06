import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DollarSign, Loader2, Check } from "lucide-react";
import { toast } from "sonner";

const paycheckOptions = [
  { value: 52, label: "Weekly (52/year)" },
  { value: 26, label: "Bi-weekly (26/year)" },
  { value: 24, label: "Semi-monthly (24/year)" },
  { value: 12, label: "Monthly (12/year)" }
];

export default function Income() {
  const { data: currentUser } = useCurrentUser();
  const queryClient = useQueryClient();
  const [paycheckAmount, setPaycheckAmount] = useState("");
  const [paychecksPerYear, setPaychecksPerYear] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: incomeSettings } = useQuery({ queryKey: ['incomeSettings'], queryFn: () => api.entities.IncomeSettings.filter({ created_by: currentUser.email }), enabled: !!currentUser?.email });

  useEffect(() => {
    if (incomeSettings?.[0]) {
      setPaycheckAmount(incomeSettings[0].paycheck_amount?.toString() || "");
      setPaychecksPerYear(incomeSettings[0].paychecks_per_year?.toString() || "");
    }
  }, [incomeSettings]);

  const handleSave = async () => {
    if (!paycheckAmount || !paychecksPerYear) return;
    setSaving(true);
    const data = { paycheck_amount: parseFloat(paycheckAmount), paychecks_per_year: parseInt(paychecksPerYear) };
    if (incomeSettings?.[0]) await api.entities.IncomeSettings.update(incomeSettings[0].id, data);
    else await api.entities.IncomeSettings.create(data);
    queryClient.invalidateQueries({ queryKey: ['incomeSettings'] });
    setSaving(false);
    toast.success("Income settings saved!");
  };

  const monthlyIncome = paycheckAmount && paychecksPerYear
    ? (parseFloat(paycheckAmount) * parseInt(paychecksPerYear)) / 12 : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      <div className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Monthly Income</h1>
          <p className="text-slate-500 mt-1">Configure your paycheck and pay frequency</p>
        </div>
        <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><DollarSign className="h-5 w-5 text-emerald-600" />Income Settings</CardTitle>
            <CardDescription>Monthly income = paycheck amount × paychecks per year ÷ 12</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Paycheck Amount (after taxes)</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                  <Input type="number" step="0.01" placeholder="0.00" value={paycheckAmount} onChange={(e) => setPaycheckAmount(e.target.value)} className="h-11 pl-7" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Pay Frequency</Label>
                <Select value={paychecksPerYear} onValueChange={setPaychecksPerYear}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="Select frequency" /></SelectTrigger>
                  <SelectContent>
                    {paycheckOptions.map((opt) => <SelectItem key={opt.value} value={opt.value.toString()}>{opt.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {monthlyIncome > 0 && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-sm text-emerald-700">Monthly Income: <span className="font-bold">${monthlyIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></p>
              </div>
            )}
            <Button onClick={handleSave} disabled={!paycheckAmount || !paychecksPerYear || saving} className="bg-slate-900 hover:bg-slate-800">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}Save
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}