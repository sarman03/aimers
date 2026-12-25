import type { Actor } from "@/lib/admin/actor";
import { removeSchedulePage, saveSchedulePage, setSchedulePublic } from "@/lib/admin/catalog/series-schedule";
import { toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { ImageError } from "@/lib/media/images";

const ok = (message: string): AdminFormState => ({ ok: true, at: Date.now(), message });

/** The body of the admin and teacher schedule actions: they differ only in who acts. */
export async function scheduleForm(actor: Actor, fd: FormData): Promise<AdminFormState> {
  const id = String(fd.get("id") ?? "");
  const page = String(fd.get("page") ?? "");
  try {
    switch (fd.get("op")) {
      case "remove": await removeSchedulePage(id, page, actor); return ok("Page removed.");
      case "show": await setSchedulePublic(id, true, actor); return ok("The website shows the schedule now.");
      case "hide": await setSchedulePublic(id, false, actor); return ok("Only students who have this series see the schedule now.");
      default: {
        const file = fd.get("image");
        if (!(file instanceof File) || file.size === 0) return { error: "Choose an image to upload." };
        await saveSchedulePage(id, file, actor, page || undefined);
        return ok(page ? "Page replaced." : "Page added.");
      }
    }
  } catch (err) {
    if (err instanceof ImageError) return { error: err.message };
    return toFormError(err);
  }
}
