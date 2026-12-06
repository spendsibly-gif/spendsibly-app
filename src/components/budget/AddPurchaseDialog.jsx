import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export default function AddPurchaseDialog({ open, onOpenChange, onSave, editPurchase }) {
  const { data: currentUser } = useCurrentUser();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(new Date());
  const [saving, setSaving] = useState(false);

  // Populate fields when editing
  useEffect(() => {
    if (editPurchase) {
      setDescription(editPurchase.description || "");
      setAmount(editPurchase.amount?.toString() || "");
      setCategory(editPurchase.category || "");
      setDate(editPurchase.date ? new Date(editPurchase.date + 'T12:00:00') : new Date());
    } else {
      setDescription("");
      setAmount("");
      setCategory("");
      setDate(new Date());
    }
  }, [editPurchase, open]);

  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50), enabled: !!currentUser?.email,
  });

  const handleSave = async () => {
    if (!amount || !category) return;
    
    setSaving(true);
    await onSave({
      description,
      amount: parseFloat(amount),
      category,
      date: format(date, 'yyyy-MM-dd')
    });
    setSaving(false);
    setDescription("");
    setAmount("");
    setCategory("");
    setDate(new Date());
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">{editPurchase ? "Edit Purchase" : "Add Purchase"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label htmlFor="amount">Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
              <Input
                id="amount"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 pl-7"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-11">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((cat) => (
                  <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full h-11 justify-start text-left font-normal",
                    !date && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => d && setDate(d)}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description <span className="text-slate-400 font-normal">(optional)</span></Label>
            <Input
              id="description"
              placeholder="What did you buy?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-11"
            />
          </div>
          
          <Button 
            onClick={handleSave} 
            className="w-full h-11 bg-slate-900 hover:bg-slate-800"
            disabled={!amount || !category || saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {editPurchase ? "Save Changes" : "Add Purchase"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}