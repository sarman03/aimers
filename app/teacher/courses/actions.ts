"use server";

import { refresh, updateTag } from "next/cache";
import { chapterSchema, createChapter, createTopic, deleteChapter, deleteTopic, updateChapter, updateTopic } from "@/lib/admin/catalog/chapters";
import { syllabusTexts } from "@/lib/admin/catalog/syllabus";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { outlineSubject, saveCourseSyllabus, teachesSubject, whyTeacherCannotDelete } from "@/lib/teaching/my-courses";

async function teacher() {
  const user = await requireRole(["teacher"], "/teacher/courses");
  return { id: user.id, role: user.role };
}

const NOT_YOURS = { error: "You can only change chapters of subjects you teach." };

/** Chapters and topics of a subject the teacher teaches: kind = "chapter" | "topic", like the admin's. */
export async function saveOutlineItemTeacher(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const parsed = chapterSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const kind = fd.get("kind") === "topic" ? "topic" : "chapter";
  const id = String(fd.get("id") ?? "");
  const parentId = String(fd.get("parentId") ?? "");
  const subject = await outlineSubject(kind, { id: id || undefined, parentId: parentId || undefined });
  if (!subject || !(await teachesSubject(actor, subject))) return NOT_YOURS;
  try {
    if (kind === "chapter") {
      if (id) await updateChapter(id, parsed.data, actor);
      else await createChapter(parentId, parsed.data, actor);
    } else {
      if (id) await updateTopic(id, parsed.data, actor);
      else await createTopic(parentId, parsed.data, actor);
    }
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: id ? "Saved." : "Added." };
}

export async function removeOutlineItemTeacher(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const kind = fd.get("kind") === "topic" ? "topic" : "chapter";
  const id = String(fd.get("id") ?? "");
  const subject = await outlineSubject(kind, { id });
  if (!subject || !(await teachesSubject(actor, subject))) return NOT_YOURS;
  const refused = await whyTeacherCannotDelete(actor, kind, id);
  if (refused) return { error: refused };
  try {
    if (kind === "topic") await deleteTopic(id, actor);
    else await deleteChapter(id, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Deleted." };
}

export async function saveSyllabusAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  try {
    await saveCourseSyllabus(actor, String(fd.get("courseId") ?? ""), syllabusTexts(fd));
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  refresh();
  return { ok: true, at: Date.now(), message: "Syllabus saved. The course page shows it now." };
}
