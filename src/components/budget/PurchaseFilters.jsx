import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, X, SlidersHorizontal } from "lucide-react";

export default function PurchaseFilters({ filters, onChange }) {
  const { data: currentUser } = useCurrentUser();
  const [expanded, setExpanded] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50), enabled: !!currentUser?.email,
  });

  const hasActiveFilters = filters.search || filters.category || filters.minAmount || filters.maxAmount || filters.dateFrom || filters.dateTo;

  const clear = () => onChange({ search: "", category: "", minAmount: "", maxAmount: "", dateFrom: "", dateTo: "" });

  return (
    <div className="bg-white/80 backdrop-blur-sm border border-slate-200/50 rounded-xl p-4 space-y-3">
      {/* Search + toggle row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search purchases..."
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            className="pl-9 h-9"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setExpanded(!expanded)}
          className={expanded || hasActiveFilters ? "border-slate-900 text-slate-900" : ""}
        >
          <SlidersHorizontal className="h-4 w-4 mr-1" />
          Filters
          {hasActiveFilters && <span className="ml-1 bg-slate-900 text-white rounded-full w-4 h-4 text-xs flex items-center justify-center">•</span>}
        </Button>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clear} className="text-slate-400 hover:text-slate-700 px-2">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Expanded filters */}
      {expanded && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
          <div className="col-span-2 sm:col-span-1">
            <label className="text-xs text-slate-500 mb-1 block">Category</label>
            <Select value={filters.category} onValueChange={(v) => onChange({ ...filters, category: v === "all" ? "" : v })}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {categories?.map((c) => (
                  <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">Min amount</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
              <Input
                type="number"
                placeholder="0"
                value={filters.minAmount}
                onChange={(e) => onChange({ ...filters, minAmount: e.target.value })}
                className="pl-6 h-9"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">Max amount</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
              <Input
                type="number"
                placeholder="Any"
                value={filters.maxAmount}
                onChange={(e) => onChange({ ...filters, maxAmount: e.target.value })}
                className="pl-6 h-9"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">From date</label>
            <Input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
              className="h-9"
            />
          </div>

          <div>
            <label className="text-xs text-slate-500 mb-1 block">To date</label>
            <Input
              type="date"
              value={filters.dateTo}
              onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
              className="h-9"
            />
          </div>
        </div>
      )}
    </div>
  );
}