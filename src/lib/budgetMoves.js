import { api } from "@/api/client";
import { format } from "date-fns";

// The yyyy-MM month a bank date (yyyy-MM-dd) belongs to, and its name ("December").
export const monthKeyOf = (date) => String(date).slice(0, 7);
export const monthNameOf = (date) => format(new Date(monthKeyOf(date) + "-15T12:00:00"), "MMMM");

// Raise (positive) or lower (negative) a month's spending budget.
// Uses the same monthly adjustment the "One-off income" tool on the Budget page uses.
export async function adjustMonthBudget(monthKey, amount) {
  const value = Math.round(amount * 100) / 100;
  if (!value) return;
  await api.entities.MonthlyCarryover.create({ month: monthKey, amount: value });
}

// Add money to a savings goal (never past its target, like the One-off income tool).
export async function addToSavingsGoal(goal, amount) {
  const next = Math.min((goal.current_amount || 0) + amount, goal.target_amount);
  await api.entities.SavingsGoal.update(goal.id, { current_amount: Math.round(next * 100) / 100 });
}

// Goals that can still take money.
export const activeGoals = (goals) => (goals || []).filter((g) => !g.paused && (g.current_amount || 0) < g.target_amount);
