import { Button } from "@/components/ui/button";

export function SubmitButton({ pending, children, size = "md" }: { pending: boolean; children: React.ReactNode; size?: "sm" | "md" }) {
  return (
    <Button type="submit" size={size} disabled={pending} aria-disabled={pending}>
      {pending ? "Saving…" : children}
    </Button>
  );
}
