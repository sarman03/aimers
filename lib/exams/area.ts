/** Tests live in one of two places: a test series, or a course's own chapter tests. Older tests have no area: chapter tests. */
export const TEST_AREAS = ["course", "series"] as const;
export type TestArea = (typeof TEST_AREAS)[number];

export const areaOf = (t: { area?: string | null }): TestArea => (t.area === "series" ? "series" : "course");
export const areaFilter = (area: TestArea) => (area === "series" ? { area: "series" as const } : { area: { $ne: "series" as const } });

/** Where an area's tests live: <listing>, and <tests>/<id> for one test. */
export function testPaths(role: "admin" | "teacher", area: TestArea): { list: string; tests: string } {
  return area === "series" ? { list: `/${role}/test-series`, tests: `/${role}/test-series/tests` } : { list: `/${role}/tests`, tests: `/${role}/tests` };
}

export const AREA_TEXT: Record<TestArea, { place: string; one: string; newTitle: string; choose: string; chooseLegend: string }> = {
  series: { place: "Test series", one: "Test series", newTitle: "New series test", choose: "Choose at least one test series", chooseLegend: "Which test series?" },
  course: { place: "Chapter tests", one: "Chapter test", newTitle: "New chapter test", choose: "Choose at least one batch", chooseLegend: "Batches" },
};
