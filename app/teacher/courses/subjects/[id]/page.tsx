import Link from "next/link";
import { notFound } from "next/navigation";
import { ChapterManager } from "@/components/admin/catalog/chapter-manager";
import { listChapterTree } from "@/lib/admin/catalog/chapters";
import { requireRole } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { Subject } from "@/lib/db/models";
import { coTeachers, teachesSubject } from "@/lib/teaching/my-courses";
import { removeOutlineItemTeacher, saveOutlineItemTeacher } from "../../actions";

export const instant = false;

const listNames = (n: string[]) => (n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`);

export default async function TeacherSubjectPage({ params }: PageProps<"/teacher/courses/subjects/[id]">) {
  const { id } = await params;
  const user = await requireRole(["teacher"], `/teacher/courses/subjects/${id}`);
  if (!/^[a-f0-9]{24}$/.test(id) || !(await teachesSubject({ id: user.id, role: user.role }, id))) notFound();
  await connectDB();
  const [subject, tree, others] = await Promise.all([Subject.findById(id, { name: 1 }).lean(), listChapterTree(id), coTeachers({ id: user.id, role: user.role }, id)]);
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
      {others.length > 0 && (
        <p role="note" className="mt-4 max-w-3xl rounded-xl border border-navy-100 bg-white p-4 text-sm text-navy-900">
          <span className="font-semibold">You share {subject.name} with {listNames(others)}.</span>{" "}
          Changes here show for {others.length === 1 ? "both of you" : "all of you"}. You can delete only the chapters and topics you added.
        </p>
      )}
      <ChapterManager subjectId={id} tree={tree} viewerId={user.id} actions={{ save: saveOutlineItemTeacher, remove: removeOutlineItemTeacher }} />
    </>
  );
}
