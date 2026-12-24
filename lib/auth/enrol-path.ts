/** The course slug in a ?next=/student/enrol/<slug> path: the course a visitor pressed Enrol on before logging in or signing up. */
export function courseSlugFromNext(next: string | null): string | undefined {
  return next?.match(/^\/student\/enrol\/([^/?#]+)$/)?.[1];
}
