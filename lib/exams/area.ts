/**
 * Who a test is for. "series": everyone who has the test series, which includes students of the courses that come with
 * it. "course": only the students of chosen course batches. Older tests have no area: course students only.
 */
export const TEST_AREAS = ["series", "course"] as const;
export type TestArea = (typeof TEST_AREAS)[number];

export const areaOf = (t: { area?: string | null }): TestArea => (t.area === "series" ? "series" : "course");
export const areaFilter = (area: TestArea) => (area === "series" ? { area: "series" as const } : { area: { $ne: "series" as const } });
export const isArea = (v: unknown): v is TestArea => TEST_AREAS.some((a) => a === v);

/** Where staff make and find every test. */
export const testsPath = (role: "admin" | "teacher") => `/${role}/tests`;

export const AREA_TEXT: Record<TestArea, { who: string; hint: string; choose: string; chooseLegend: string }> = {
  series: { who: "Test series and course students", hint: "Everyone who has the test series, and students of the courses that include it.", choose: "Choose at least one test series", chooseLegend: "Which test series?" },
  course: { who: "Course students only", hint: "Students who have only the test series don't get it.", choose: "Choose at least one batch", chooseLegend: "Which batches?" },
};
