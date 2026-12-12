import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { canUseBankSync } from "@/lib/bankAccess";

// When a fixed expense is charged more or less than its usual amount, the month's
// budget moves by the difference. Looks at bank charges set aside as fixed expenses
// for that month (yyyy-MM). Returns { adjustment, details }; adjustment > 0 raises the budget.
export function useFixedExpenseAdjustment(monthKey, fixedExpenses) {
  const { data: currentUser } = useCurrentUser();
  const { data: charges = [] } = useQuery({
    queryKey: ["pendingTransactions", "fixed", monthKey],
    queryFn: async () => {
      const [y, m] = monthKey.split("-").map(Number);
      const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
      const { data, error } = await supabase.from("pending_transactions")
        .select("fixed_match, amount").eq("status", "skipped").not("fixed_match", "is", null)
        .gte("date", `${monthKey}-01`).lt("date", `${next}-01`);
      if (error) throw error;
      return data;
    },
    enabled: canUseBankSync(currentUser?.email) && !!monthKey,
  });

  const charged = {};
  for (const c of charges) charged[c.fixed_match] = (charged[c.fixed_match] || 0) + Number(c.amount);

  const details = [];
  for (const [name, total] of Object.entries(charged)) {
    const exp = (fixedExpenses || []).find((e) => e.name === name);
    if (!exp) continue;
    const diff = Math.round((Number(exp.amount) - total) * 100) / 100;
    if (Math.abs(diff) >= 0.01) details.push({ name, usual: Number(exp.amount), charged: total, diff });
  }
  const adjustment = Math.round(details.reduce((s, d) => s + d.diff, 0) * 100) / 100;
  return { adjustment, details };
}
