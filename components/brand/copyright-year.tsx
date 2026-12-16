import { currentYear } from "@/lib/current-year";

export async function CopyrightYear() {
  return <>{await currentYear()}</>;
}
