import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2, Loader2, Tag } from "lucide-react";
import { toast } from "sonner";

const DEFAULT_COLORS = [
  "bg-red-100 text-red-700 border-red-200",
  "bg-orange-100 text-orange-700 border-orange-200",
  "bg-amber-100 text-amber-700 border-amber-200",
  "bg-green-100 text-green-700 border-green-200",
  "bg-teal-100 text-teal-700 border-teal-200",
  "bg-blue-100 text-blue-700 border-blue-200",
  "bg-indigo-100 text-indigo-700 border-indigo-200",
  "bg-purple-100 text-purple-700 border-purple-200",
  "bg-pink-100 text-pink-700 border-pink-200",
  "bg-slate-100 text-slate-700 border-slate-200",
];

export default function ManageCategories() {
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();

  const { data: categories, isLoading } = useQuery({
    queryKey: ['spendingCategories'],
    queryFn: () => api.entities.SpendingCategory.filter({ created_by: currentUser.email }, 'name', 50),
    enabled: !!currentUser,
  });

  const addCategory = async () => {
    if (!newName.trim()) return;
    if (categories?.length >= 10) {
      toast.error("Maximum 10 categories allowed");
      return;
    }

    setAdding(true);
    const colorIndex = (categories?.length || 0) % DEFAULT_COLORS.length;
    await api.entities.SpendingCategory.create({
      name: newName.trim(),
      color: DEFAULT_COLORS[colorIndex]
    });
    queryClient.invalidateQueries({ queryKey: ['spendingCategories'] });
    setNewName("");
    setAdding(false);
    toast.success("Category added!");
  };

  const deleteCategory = async (id) => {
    await api.entities.SpendingCategory.delete(id);
    queryClient.invalidateQueries({ queryKey: ['spendingCategories'] });
    toast.success("Category removed");
  };

  return (
    <Card className="border-slate-200/50 bg-white/80 backdrop-blur-sm">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-violet-600" />
              Spending Categories
            </CardTitle>
            <CardDescription>
              Customize up to 10 categories for tracking your purchases
            </CardDescription>
          </div>
          <Badge variant="secondary" className="text-sm px-3 py-1">
            {categories?.length || 0} / 10
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Add Category */}
        {(!categories || categories.length < 10) && (
          <div className="flex gap-3">
            <Input
              placeholder="New category name (e.g. Groceries)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCategory()}
              className="h-10"
            />
            <Button
              onClick={addCategory}
              disabled={!newName.trim() || adding}
              className="shrink-0"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </Button>
          </div>
        )}

        <Separator />

        {/* Category List */}
        {isLoading ? (
          <div className="text-center py-6">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-slate-400" />
          </div>
        ) : categories?.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Tag className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p>No categories yet. Add up to 10!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {categories?.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition-colors"
              >
                <Badge variant="outline" className={`text-sm px-3 py-1 ${cat.color}`}>
                  {cat.name}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteCategory(cat.id)}
                  className="text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}