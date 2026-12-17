import { TestPage } from "@/components/exams/staff-pages";
import { addQuestionsAction, questionOpAction, randomPickAction, saveTestAction, sectionAction, testOpAction } from "../actions";

export const instant = false;

const ACTIONS = {
  saveTest: saveTestAction, section: sectionAction, questionOp: questionOpAction, addQuestions: addQuestionsAction, randomPick: randomPickAction, testOp: testOpAction,
};

export default function Page({ params, searchParams }: PageProps<"/teacher/tests/[id]">) {
  return <TestPage role="teacher" base="/teacher/tests" actions={ACTIONS} params={params} searchParams={searchParams} />;
}
