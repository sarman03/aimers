// Vitest stand-in for "next/cache": the content layer's cacheLife/cacheTag calls are no-ops outside Next.js.
export function cacheLife(): void {}
export function cacheTag(): void {}
export function revalidateTag(): void {}
export function revalidatePath(): void {}
export function updateTag(): void {}
export function refresh(): void {}
