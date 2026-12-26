import { EditPlanPage } from "@/components/plan/plan-pages";
import { deletePlanAction, savePlanAction } from "../actions";

export const instant = false;

export default function Page({ params }: PageProps<"/admin/study-plan/[id]">) {
  return <EditPlanPage role="admin" params={params} action={savePlanAction} deleteAction={deletePlanAction} />;
}
