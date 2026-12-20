import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { accountSummary } from "@/lib/auth/account";
import { signOut as signOutAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { AccountMenu, Avatar } from "./account-menu";

/** The public header's right side: the account menu when signed in, otherwise Login and Register. Render inside <Suspense>. */
export async function HeaderAccount() {
  const user = await getCurrentUser();
  if (user) return <AccountMenu account={accountSummary(user)} tone="header" />;
  return (
    <>
      <Link
        href="/login"
        className="rounded-full px-4 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-white/[0.08] group-data-[surface=light]/header:text-navy-900 group-data-[surface=light]/header:hover:bg-navy-50"
      >
        Login
      </Link>
      <ButtonLink href="/register" variant="cta" size="sm" className="whitespace-nowrap">Register Now</ButtonLink>
    </>
  );
}

/** The same for the phone menu's foot. */
export async function MobileHeaderAccount() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <ButtonLink href="/login" variant="glass">Login</ButtonLink>
        <ButtonLink href="/register" variant="cta">Register Now</ButtonLink>
      </div>
    );
  }
  const a = accountSummary(user);
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={a.name} image={a.image} className="h-10 w-10" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{a.name}</p>
          <p className="truncate text-sm text-navy-100/80">{a.roleLabel}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ButtonLink href={a.dashboard} variant="cta">My dashboard</ButtonLink>
        <form action={signOutAction}><button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/20 px-4 text-sm font-semibold text-white hover:bg-white/10">Sign out</button></form>
      </div>
    </div>
  );
}
