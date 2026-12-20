import { AccountMenu } from "@/components/brand/account-menu";
import { accountSummary } from "@/lib/auth/account";
import { getCurrentUser } from "@/lib/auth/session";

/** The dashboard top bar's account menu: photo or initials, name, and a menu with Settings and Sign out. */
export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <AccountMenu account={accountSummary(user)} />;
}
