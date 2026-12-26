import { NewPlanPage } from "@/components/plan/plan-pages";
import { savePlanAction } from "../actions";

export const instant = false;

export default function Page() {
  return <NewPlanPage role="teacher" action={savePlanAction} />;
}
