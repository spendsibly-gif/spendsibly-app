import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { DollarSign, Plus, Trash2, Loader2, Check } from "lucide-react";
import { toast } from "sonner";

const paycheckOptions = [
  { value: 52, label: "Weekly (52/year)" },
  { value: 26, label: "Bi-weekly (26/year)" },
  { value: 24, label: "Semi-monthly (24/year)" },
  { value: 12, label: "Monthly (12/year)" },
];

function IncomeRow({ income, onDelete }) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState(income.label || "");
  const [amount, setAmount] = useState(income.paycheck_amount?.toString() || "");
  const [freq, setFreq] = useState(income.paychecks_per_year?.toString() || "");
  const [saving, setSaving] = useState(false);

  const monthly = amount && freq ? parseFloat(amount) * parseInt(freq) / 12 : 0;

  const handleSave = async () => {
    if (!amount || !freq) return;
    setSaving(true);
    await api.entities.IncomeSettings.update(income.id, {
      label,
      paycheck_amount: parseFloat(amount),
      paychecks_per_year: parseInt(freq),
    });
    queryClient.invalidateQueries({ queryKey: ["incomeSettings"] });
    setSaving(false);
    toast.success("Income updated!");
  };

  return (
    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <Input
          placeholder="Label (e.g. Primary Job, Side Hustle)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="max-w-xs text-sm font-medium"
        />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onDelete(income.id)}
          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Paycheck Amount (after taxes)</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
            <Input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-10 pl-7"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-slate-500">Pay Frequency</Label>
          <Select value={freq} onValueChange={setFreq}>
            <SelectTrigger className="h-10">
              <SelectValue placeholder="Select frequency" />
            </SelectTrigger>
            <SelectContent>
              {paycheckOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value.toString()}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {monthly > 0 && (
        <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
          Monthly: <span className="font-bold">${monthly.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
        </p>
      )}
      <Button
        onClick={handleSave}
        disabled={!amount || !freq || saving}
        size="sm"
        className="bg-slate-900 hover:bg-slate-800"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
        Save
      </Button>
    </div>
  );
}

export default function IncomeSettingsPanel() {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const { data: currentUser } = useCurrentUser();

  const { data: incomeSettings = [], isLoading } = useQuery({
    queryKey: ["incomeSettings"],
    queryFn: () => api.entities.IncomeSettings.filter({ created_by: currentUser.email }),
    enabled: !!currentUser,
  });

  const totalMonthly = incomeSettings.reduce(
    (sum, i) => sum + (i.paycheck_amount * i.paychecks_per_year) / 12,
    0
  );

  const handleAdd = async () => {
    setAdding(true);
    await api.entities.IncomeSettings.create({
      label: "",
      paycheck_amount: 0,
      paychecks_per_year: 12,
    });
    queryClient.invalidateQueries({ queryKey: ["incomeSettings"] });
    setAdding(false);
  };

  const handleDelete = async (id) => {
    await api.entities.IncomeSettings.delete(id);
    queryClient.invalidateQueries({ queryKey: ["incomeSettings"] });
    toast.success("Income source removed");
  };

  return (
    <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-emerald-600" />
              Income Sources
            </CardTitle>
            <CardDescription>Monthly income = paycheck amount × paychecks per year ÷ 12</CardDescription>
          </div>
          {incomeSettings.length > 0 && (
            <div className="text-right">
              <p className="text-xs text-slate-500">Total monthly</p>
              <p className="text-lg font-bold text-emerald-600">
                ${totalMonthly.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </p>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin mx-auto" />
        ) : incomeSettings.length === 0 ? (
          <p className="text-center text-slate-500 py-4 text-sm">No income sources yet. Add one below.</p>
        ) : (
          incomeSettings.map((income) => (
            <IncomeRow key={income.id} income={income} onDelete={handleDelete} />
          ))
        )}
        <Separator />
        <Button
          onClick={handleAdd}
          disabled={adding}
          variant="outline"
          className="w-full"
        >
          {adding ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
          Add Income Source
        </Button>
      </CardContent>
    </Card>
  );
}