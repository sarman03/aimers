import Link from "next/link";
import { notFound } from "next/navigation";
import { ChapterManager } from "@/components/admin/catalog/chapter-manager";
import { listChapterTree } from "@/lib/admin/catalog/chapters";
import { requireRole } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { Subject } from "@/lib/db/models";
import { teachesSubject } from "@/lib/teaching/my-courses";
import { removeOutlineItemTeacher, saveOutlineItemTeacher } from "../../actions";

export const instant = false;

export default async function TeacherSubjectPage({ params }: PageProps<"/teacher/courses/subjects/[id]">) {
  const { id } = await params;
  const user = await requireRole(["teacher"], `/teacher/courses/subjects/${id}`);
  if (!/^[a-f0-9]{24}$/.test(id) || !(await teachesSubject({ id: user.id, role: user.role }, id))) notFound();
  await connectDB();
  const [subject, tree] = await Promise.all([Subject.findById(id, { name: 1 }).lean(), listChapterTree(id)]);
  if (!subject) notFound();
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/teacher/courses" className="font-semibold text-navy-800 underline-offset-4 hover:underline">My courses</Link> / {subject.name}
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">{subject.name}</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Add, rename and order the chapters and topics you teach. Every course with {subject.name} uses them, and your questions, lectures and materials are filed under them.
      </p>
      <ChapterManager subjectId={id} tree={tree} actions={{ save: saveOutlineItemTeacher, remove: removeOutlineItemTeacher }} />
    </>
  );
}
