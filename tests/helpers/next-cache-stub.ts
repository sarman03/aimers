// Vitest stand-in for "next/cache": the content layer's cacheLife/cacheTag calls are no-ops outside Next.js.
export function cacheLife(..._args: unknown[]): void {}
export function cacheTag(..._tags: string[]): void {}
export function revalidateTag(..._args: unknown[]): void {}
export function revalidatePath(..._args: unknown[]): void {}
