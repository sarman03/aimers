import { UploadPlanPage } from "@/components/plan/plan-pages";
import { commitPlanAction, previewPlanAction } from "../actions";

export const instant = false;

export default function Page() {
  return <UploadPlanPage role="admin" previewAction={previewPlanAction} commitAction={commitPlanAction} />;
}
