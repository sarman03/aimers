import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="hidden text-sm font-medium text-slate-700 sm:inline">{user.name}</span>
      <button
        type="submit"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50"
      >
        <LogOut className="h-4 w-4" aria-hidden /> Sign out
      </button>
    </form>
  );
}
