import { Suspense } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { EnrolDialogButton } from "./enrol-dialog-button";

type Props = { slug: string; className?: string };

async function EnrolForVisitor({ slug, className }: Props) {
  const enrolHref = `/student/enrol/${slug}`;
  if (await getCurrentUser()) return <ButtonLink href={enrolHref} variant="cta" size="lg" className={className}>Enrol</ButtonLink>;
  return <EnrolDialogButton enrolHref={enrolHref} className={className} />;
}

/** The course page's "Enrol": straight to enrolment when signed in, otherwise a dialog to create an account or log in. */
export function EnrolButton(props: Props) {
  return (
    <Suspense fallback={<Button type="button" variant="cta" size="lg" className={props.className} disabled>Enrol</Button>}>
      <EnrolForVisitor {...props} />
    </Suspense>
  );
}
