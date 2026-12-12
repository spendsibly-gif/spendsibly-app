import { useState } from "react";
import { api } from "@/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LogOut, Mail, Trash2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import Logo from "@/components/Logo";
import BankConnection from "@/components/budget/BankConnection";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { canUseBankSync } from "@/lib/bankAccess";

export default function Settings() {
  const { data: currentUser } = useCurrentUser();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleClearAllData = async () => {
    setClearing(true);
    const user = await api.auth.me();
    const email = user.email;
    await Promise.all([
      api.entities.IncomeSettings.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.IncomeSettings.delete(i.id)))),
      api.entities.FixedExpense.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.FixedExpense.delete(i.id)))),
      api.entities.Purchase.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.Purchase.delete(i.id)))),
      api.entities.SavingsGoal.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.SavingsGoal.delete(i.id)))),
      api.entities.SpendingCategory.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.SpendingCategory.delete(i.id)))),
      api.entities.MonthlyCarryover.filter({ created_by: email }).then(items => Promise.all(items.map(i => api.entities.MonthlyCarryover.delete(i.id)))),
    ]);
    setClearing(false);
    setShowClearConfirm(false);
    toast.success("All data cleared! You're starting fresh.");
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      // Deletes the login; the database removes all of this person's data with it.
      await api.auth.deleteAccount();
    } catch {
      setDeleting(false);
      toast.error("Couldn't delete your account. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <Logo size="md" className="mb-2 sm:hidden" />
            <div>
              <h1 className="text-slate-900 text-2xl font-bold tracking-tight">Settings</h1>
              <p className="text-slate-500 mt-1 text-sm font-normal">Manage your account</p>
            </div>
          </div>
        </div>

        {canUseBankSync(currentUser?.email) && (
          <div className="mb-6"><BankConnection /></div>
        )}

        {/* Contact */}
        <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-slate-600" />
              Contact Us
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-500 mb-3">Have a question or feedback? Reach out to us anytime.</p>
            <a
              href="mailto:spendsibly@gmail.com"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4">
              <Mail className="h-4 w-4" />
              spendsibly@gmail.com
            </a>
          </CardContent>
        </Card>

        {/* Account */}
        <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LogOut className="h-5 w-5 text-slate-600" />
              Account
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => api.auth.logout()}
              className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700">
              <LogOut className="h-4 w-4 mr-2" />
              Log Out
            </Button>
          </CardContent>
        </Card>

        {/* Clear All Data */}
        <Card className="border-amber-200/50 bg-white/80 backdrop-blur-sm mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-600">
              <RotateCcw className="h-5 w-5" />
              Reset & Start Over
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-500 mb-4">Clear all your budget data and start fresh — removes all purchases, income, fixed expenses, savings goals, categories, limits, and surplus. Your account stays active.</p>
            <Button
              variant="outline"
              onClick={() => setShowClearConfirm(true)}
              className="border-amber-300 text-amber-600 hover:bg-amber-50 hover:text-amber-700">
              <RotateCcw className="h-4 w-4 mr-2" />
              Clear All Data & Start Over
            </Button>
          </CardContent>
        </Card>

        {/* Delete Account */}
        <Card className="border-rose-200/50 bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-rose-600">
              <Trash2 className="h-5 w-5" />
              Delete Account & Clear Data
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-500 mb-4">Permanently delete all your data including income, expenses, purchases, savings goals, and categories. This cannot be undone.</p>
            <Button
              variant="outline"
              onClick={() => setShowDeleteConfirm(true)}
              className="border-rose-300 text-rose-600 hover:bg-rose-50 hover:text-rose-700">
              <Trash2 className="h-4 w-4 mr-2" />
              Delete My Data & Log Out
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset your budget?</DialogTitle>
            <DialogDescription>
              This will permanently delete all your purchases, income settings, fixed expenses, savings goals, categories, spending limits, and surplus data. Your account will remain active but completely empty. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowClearConfirm(false)} disabled={clearing}>Cancel</Button>
            <Button
              onClick={handleClearAllData}
              disabled={clearing}
              className="bg-amber-500 hover:bg-amber-600 text-white">
              <RotateCcw className="h-4 w-4 mr-2" />
              {clearing ? "Clearing..." : "Yes, Clear Everything"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Are you sure?</DialogTitle>
            <DialogDescription>
              This will permanently delete all your data — income settings, fixed expenses, purchases, savings goals, categories, and carryovers. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteConfirm(false)} disabled={deleting}>Cancel</Button>
            <Button
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="bg-rose-600 hover:bg-rose-700 text-white">
              <Trash2 className="h-4 w-4 mr-2" />
              {deleting ? "Deleting..." : "Yes, Delete Everything"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
