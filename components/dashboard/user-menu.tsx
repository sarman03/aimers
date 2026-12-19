import { LogOut } from "lucide-react";
import { FormSpinner } from "@/components/ui/form-spinner";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <form action={signOut} className="flex items-center gap-2 sm:gap-3">
      <span className="hidden items-center gap-2.5 sm:flex">
        <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 font-display text-sm font-bold text-gold-200">{initials(user.name)}</span>
        <span className="text-sm font-semibold text-navy-900">{user.name}</span>
      </span>
      <button
        type="submit"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-mist hover:text-navy-900"
      >
        <FormSpinner /> <LogOut className="h-4 w-4" aria-hidden /> Sign out
      </button>
    </form>
  );
}
