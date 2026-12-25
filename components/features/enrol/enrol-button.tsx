import { Suspense } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { EnrolDialogButton } from "./enrol-dialog-button";

/** `name` is read out after "Enrol", for pages with more than one of these buttons. */
type Props = { slug: string; series?: boolean; name?: string; className?: string };

async function EnrolForVisitor({ slug, series, name, className }: Props) {
  const enrolHref = `/student/enrol/${slug}`;
  if (await getCurrentUser()) return <ButtonLink href={enrolHref} variant="cta" size="lg" className={className}>Enrol{name && <span className="sr-only"> in {name}</span>}</ButtonLink>;
  return <EnrolDialogButton enrolHref={enrolHref} series={series} name={name} className={className} />;
}

/** The course and test series pages' "Enrol": straight to enrolment when signed in, otherwise a dialog to create an account or log in. */
export function EnrolButton(props: Props) {
  return (
    <Suspense fallback={<Button type="button" variant="cta" size="lg" className={props.className} disabled>Enrol</Button>}>
      <EnrolForVisitor {...props} />
    </Suspense>
  );
}
