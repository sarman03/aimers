import { redirect } from "next/navigation";

/** The tests are listed with their series. */
export default function Page() {
  redirect("/admin/test-series");
}
