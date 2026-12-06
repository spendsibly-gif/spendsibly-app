import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileUp, Loader2, ChevronDown, ChevronUp, AlertTriangle, ArrowLeft, Lock } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  parseCSV, splitHeader, detectMapping, extractPurchases,
  buildHistory, suggestCategory, duplicateKey, matchFixedExpense,
} from "@/lib/csvImport";

const money = (n) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export default function ImportPurchasesDialog({ open, onOpenChange }) {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const fileInput = useRef(null);

  const [step, setStep] = useState("upload"); // upload | review | saving
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState(null); // { headers, rows }
  const [mapping, setMapping] = useState(null);
  const [overrides, setOverrides] = useState({}); // index -> { selected, category }
  const [showColumns, setShowColumns] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);

  const { data: categories } = useQuery({
    queryKey: ["spendingCategories"],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, "name", 50),
    enabled: !!currentUser?.email,
  });
  const { data: fixedExpenses } = useQuery({
    queryKey: ["fixedExpenses"],
    queryFn: () => api.entities.FixedExpense.filter({ created_by: currentUser.email }),
    enabled: !!currentUser?.email,
  });
  const { data: existing } = useQuery({
    queryKey: ["purchases"],
    queryFn: () => api.entities.Purchase.filter({ created_by: currentUser.email }, "-date"),
    enabled: !!currentUser?.email,
  });

  const categoryNames = useMemo(() => (categories || []).map((c) => c.name), [categories]);

  // Build the list of purchases found in the file, with suggestions.
  const { candidates, skipped } = useMemo(() => {
    if (!table || !mapping) return { candidates: [], skipped: 0 };
    const history = buildHistory(existing);
    const existingKeys = new Set((existing || []).map(duplicateKey));
    const { purchases, skipped } = extractPurchases(table.rows, mapping);
    return {
      skipped,
      candidates: purchases.map((p) => ({
        ...p,
        duplicate: existingKeys.has(duplicateKey(p)),
        fixedMatch: matchFixedExpense(p.rawDescription || p.description, p.amount, fixedExpenses),
        suggested: suggestCategory(p.rawDescription || p.description, categoryNames, history),
      })),
    };
  }, [table, mapping, existing, fixedExpenses, categoryNames]);

  const rows = candidates.map((p) => {
    const o = overrides[p.index] || {};
    return {
      ...p,
      selected: o.selected ?? (!p.duplicate && !p.likelyTransfer && !p.fixedMatch),
      category: o.category ?? p.suggested,
    };
  });
  const selectedRows = rows.filter((r) => r.selected);
  const fixedCount = rows.filter((r) => r.fixedMatch && !r.selected).length;
  const missingCategory = selectedRows.filter((r) => !r.category).length;
  const selectedTotal = selectedRows.reduce((s, r) => s + r.amount, 0);

  const setRow = (index, patch) =>
    setOverrides((prev) => ({ ...prev, [index]: { ...prev[index], ...patch } }));

  const updateMapping = (patch) => {
    setMapping((m) => ({ ...m, ...patch }));
    setOverrides({});
  };

  const reset = () => {
    setStep("upload"); setFileName(""); setTable(null); setMapping(null);
    setOverrides({}); setShowColumns(false); setError(""); setProgress(0);
  };

  const close = (val) => {
    if (step === "saving") return; // don't close mid-import
    if (!val) reset();
    onOpenChange(val);
  };

  const handleFile = async (file) => {
    setError("");
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name) && file.type !== "text/csv") {
      setError("Please choose a .csv file. Most banks offer this under Download or Export transactions.");
      return;
    }
    try {
      const text = await file.text();
      const all = parseCSV(text);
      if (all.length < 2) throw new Error("empty");
      const t = splitHeader(all);
      const m = detectMapping(t.headers, t.rows);
      if (m.date === -1 || (m.amount === -1 && m.debit === -1)) throw new Error("columns");
      setFileName(file.name);
      setTable(t);
      setMapping(m);
      setOverrides({});
      setStep("review");
    } catch {
      setError("We couldn't read purchases from that file. Make sure it's a transactions CSV with dates and amounts.");
    }
  };

  const applyToAllUncategorised = (category) => {
    setOverrides((prev) => {
      const next = { ...prev };
      rows.filter((r) => r.selected && !r.category).forEach((r) => {
        next[r.index] = { ...next[r.index], category };
      });
      return next;
    });
  };

  const setAllSelected = (selected) => {
    setOverrides((prev) => {
      const next = { ...prev };
      rows.forEach((r) => { next[r.index] = { ...next[r.index], selected }; });
      return next;
    });
  };

  const handleImport = async () => {
    const toSave = selectedRows;
    setStep("saving");
    setProgress(0);
    let saved = 0, failed = 0;
    for (let i = 0; i < toSave.length; i += 5) {
      const batch = toSave.slice(i, i + 5);
      const results = await Promise.allSettled(
        batch.map((r) => api.entities.Purchase.create({
          description: r.description,
          amount: r.amount,
          category: r.category,
          date: r.date,
        }))
      );
      results.forEach((res) => (res.status === "fulfilled" ? saved++ : failed++));
      setProgress(Math.round(((i + batch.length) / toSave.length) * 100));
    }
    await queryClient.invalidateQueries({ queryKey: ["purchases"] });
    if (failed) toast.error(`Imported ${saved} purchases. ${failed} couldn't be saved — try importing the file again.`);
    else toast.success(`Imported ${saved} purchase${saved === 1 ? "" : "s"}`);
    reset();
    onOpenChange(false);
  };

  const columnOptions = table?.headers.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` })) || [];
  const columnSelect = (label, value, onChange) => (
    <div className="space-y-1">
      <Label className="text-xs text-slate-500">{label}</Label>
      <Select value={value >= 0 ? String(value) : ""} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="h-9"><SelectValue placeholder="Choose column" /></SelectTrigger>
        <SelectContent>
          {columnOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle className="text-xl font-semibold">Import from bank file</DialogTitle>
          <DialogDescription>
            {step === "upload"
              ? "Download your transactions as a CSV from your bank or card's website, then add it here."
              : `${fileName} · ${candidates.length} purchase${candidates.length === 1 ? "" : "s"} found`}
          </DialogDescription>
        </DialogHeader>

        {step === "upload" && (
          <div className="px-6 pb-6 space-y-4">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
              className={cn(
                "w-full rounded-xl border-2 border-dashed px-6 py-10 flex flex-col items-center gap-3 transition-colors",
                dragging ? "border-slate-900 bg-slate-50" : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
              )}
            >
              <FileUp className="h-8 w-8 text-slate-400" />
              <span className="font-medium text-slate-900">Choose a CSV file</span>
              <span className="text-sm text-slate-500">or drag it here</span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
            />
            {error && (
              <p className="text-sm text-red-600 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{error}
              </p>
            )}
            <p className="text-xs text-slate-500 flex items-start gap-2">
              <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              The file is read on this device. Only the purchases you choose are saved to your account.
            </p>
          </div>
        )}

        {step !== "upload" && (
          <>
            <div className="px-6 pb-3 space-y-3 border-b border-slate-100">
              {/* Column settings */}
              <button
                type="button"
                onClick={() => setShowColumns((v) => !v)}
                className="text-sm text-slate-600 hover:text-slate-900 flex items-center gap-1"
              >
                {showColumns ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                Something look wrong? Adjust columns
              </button>
              {showColumns && mapping && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                  {columnSelect("Date", mapping.date, (v) => updateMapping({ date: v }))}
                  {columnSelect("Description", mapping.description, (v) => updateMapping({ description: v }))}
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-500">How amounts are shown</Label>
                    <Select value={mapping.mode} onValueChange={(v) => updateMapping({ mode: v })}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single">One amount column</SelectItem>
                        <SelectItem value="split">Separate money-out column</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {mapping.mode === "single" ? (
                    <>
                      {columnSelect("Amount", mapping.amount, (v) => updateMapping({ amount: v }))}
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs text-slate-500">Purchases show as</Label>
                        <Select value={mapping.purchaseSign} onValueChange={(v) => updateMapping({ purchaseSign: v })}>
                          <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="negative">Negative amounts (e.g. -25.00)</SelectItem>
                            <SelectItem value="positive">Positive amounts (e.g. 25.00)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  ) : (
                    columnSelect("Money out (debit)", mapping.debit, (v) => updateMapping({ debit: v }))
                  )}
                </div>
              )}

              {/* Summary + bulk actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="text-slate-600">
                  <span className="font-medium text-slate-900">{selectedRows.length} selected</span> · {money(selectedTotal)}
                  {skipped > 0 && <span className="text-slate-400"> · {skipped} deposits/other rows skipped</span>}
                  {fixedCount > 0 && <span className="text-slate-400"> · {fixedCount} fixed expense{fixedCount === 1 ? "" : "s"} left out</span>}
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setAllSelected(true)}>Select all</Button>
                  <Button variant="ghost" size="sm" onClick={() => setAllSelected(false)}>Clear</Button>
                </div>
              </div>
              {missingCategory > 0 && categoryNames.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-amber-700">{missingCategory} need a category.</span>
                  <Select value="" onValueChange={applyToAllUncategorised}>
                    <SelectTrigger className="h-8 w-48"><SelectValue placeholder="Set all of them to…" /></SelectTrigger>
                    <SelectContent>
                      {categoryNames.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {categoryNames.length === 0 && (
                <p className="text-sm text-amber-700">
                  You don't have any spending categories yet. Add some on the Budget page first, then import.
                </p>
              )}
            </div>

            {/* Purchase list */}
            <div className="flex-1 overflow-y-auto px-6 py-2">
              {rows.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-500">
                  No purchases found. Try "Adjust columns" above — for example, switch which way purchases show.
                </p>
              )}
              {rows.map((r) => (
                <div
                  key={r.index}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 py-3 border-b border-slate-100 last:border-0",
                    !r.selected && "opacity-50"
                  )}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Checkbox
                      checked={r.selected}
                      onCheckedChange={(v) => setRow(r.index, { selected: !!v })}
                      aria-label={`Import ${r.description}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate" title={r.rawDescription}>{r.description}</div>
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                        <span>{format(new Date(r.date + "T12:00:00"), "MMM d, yyyy")}</span>
                        {r.duplicate && <span className="text-amber-700">Possible duplicate</span>}
                        {r.fixedMatch && <span className="text-amber-700">Already in fixed expenses ({r.fixedMatch})</span>}
                        {!r.fixedMatch && r.likelyTransfer && <span className="text-amber-700">Looks like a payment or transfer</span>}
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 tabular-nums sm:hidden">{money(r.amount)}</div>
                  </div>
                  <div className="flex items-center gap-3 pl-7 sm:pl-0">
                    <Select value={r.category || ""} onValueChange={(v) => setRow(r.index, { category: v, selected: true })}>
                      <SelectTrigger className={cn("h-9 w-full sm:w-44", r.selected && !r.category && "border-amber-400")}>
                        <SelectValue placeholder="Category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryNames.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <div className="hidden sm:block w-24 text-right text-sm font-semibold text-slate-900 tabular-nums">{money(r.amount)}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-4 sm:px-6 border-t border-slate-100 flex items-center justify-between gap-3">
              <Button variant="ghost" onClick={reset} disabled={step === "saving"}>
                <ArrowLeft className="h-4 w-4 mr-1" /> Different file
              </Button>
              <Button
                onClick={handleImport}
                className="bg-slate-900 hover:bg-slate-800"
                disabled={step === "saving" || selectedRows.length === 0 || missingCategory > 0}
              >
                {step === "saving" ? (
                  <><Loader2 className="h-4 w-4 animate-spin mr-2" />Importing… {progress}%</>
                ) : missingCategory > 0 ? (
                  `Choose ${missingCategory} more categor${missingCategory === 1 ? "y" : "ies"}`
                ) : (
                  `Import ${selectedRows.length} purchase${selectedRows.length === 1 ? "" : "s"}`
                )}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
