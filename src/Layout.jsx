import { useState } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { LayoutDashboard, Settings, PiggyBank, Wallet, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";
import AddPurchaseDialog from "@/components/budget/AddPurchaseDialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";

export default function Layout({ children, currentPageName }) {
  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const queryClient = useQueryClient();

  const navItems = [
  { name: "This Month", icon: LayoutDashboard, page: "Dashboard" },
  { name: "Savings", icon: PiggyBank, page: "Savings" },
  { name: "Budget", icon: Wallet, page: "Budget" },
  { name: "Settings", icon: Settings, page: "Settings" }];


  const createPurchase = useMutation({
    mutationFn: (data) => api.entities.Purchase.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['purchases'] })
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navigation - desktop only */}
      <nav className="hidden sm:block sticky top-0 z-50 bg-slate-50/85 backdrop-blur-lg border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to={createPageUrl("Dashboard")} aria-label="Spendsibly home" className="flex items-center">
              <Logo size="sm" />
            </Link>
            <div className="flex items-center gap-1">
              {navItems.map((item) =>
              <Link
                key={item.page}
                to={createPageUrl(item.page)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                  currentPageName === item.page ?
                  "bg-brand text-white" :
                  "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}>
                
                  <item.icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{item.name}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="pb-28 sm:pb-24">
        {children}
      </main>

      {/* Bottom Navigation - mobile only */}
      <nav aria-label="Main" className="sm:hidden fixed bottom-4 left-4 right-4 z-50 bg-white/95 backdrop-blur-lg border border-slate-200 rounded-[22px] shadow-xl shadow-black/40">
        <div className="flex items-center justify-around h-16 px-2">
          {/* Savings */}
          <Link
            to={createPageUrl("Dashboard")}
            className={cn("flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-all flex-1", currentPageName === "Dashboard" ? "text-brand" : "text-slate-500")}>
            
            <LayoutDashboard className={cn("h-5 w-5", currentPageName === "Dashboard" ? "text-brand" : "text-slate-500")} />
            <span className="truncate w-full text-center">This Month</span>
          </Link>

          <Link
            to={createPageUrl("Savings")}
            className={cn("flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-all flex-1", currentPageName === "Savings" ? "text-brand" : "text-slate-500")}>
            
            <PiggyBank className={cn("h-5 w-5", currentPageName === "Savings" ? "text-brand" : "text-slate-500")} />
            <span className="truncate w-full text-center">Savings</span>
          </Link>

          {/* Center + Button */}
          <div className="flex flex-col items-center flex-1">
            <button
              onClick={() => setShowAddPurchase(true)}
              aria-label="Add purchase" className="bg-brand text-white rounded-2xl w-12 h-12 flex items-center justify-center hover:bg-brand-dark transition-colors">
              
              <Plus className="h-6 w-6" />
            </button>
          </div>

          <Link
            to={createPageUrl("Budget")}
            className={cn("flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-all flex-1", currentPageName === "Budget" ? "text-brand" : "text-slate-500")}>
            
            <Wallet className={cn("h-5 w-5", currentPageName === "Budget" ? "text-brand" : "text-slate-500")} />
            <span className="truncate w-full text-center">Budget</span>
          </Link>

          <Link
            to={createPageUrl("Settings")}
            className={cn("flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs font-medium transition-all flex-1", currentPageName === "Settings" ? "text-brand" : "text-slate-500")}>
            
            <Settings className={cn("h-5 w-5", currentPageName === "Settings" ? "text-brand" : "text-slate-500")} />
            <span className="truncate w-full text-center">Settings</span>
          </Link>
        </div>
      </nav>

      <AddPurchaseDialog
        open={showAddPurchase}
        onOpenChange={setShowAddPurchase}
        onSave={async (data) => {await createPurchase.mutateAsync(data);setShowAddPurchase(false);}}
        editPurchase={null} />
      
    </div>);

}