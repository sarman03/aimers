import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False in the server's HTML, true once React runs the page. Disable controls that only work with JavaScript until
 * then, so a click on a page that is still loading isn't silently lost.
 */
export const useReady = (): boolean => useSyncExternalStore(never, () => true, () => false);
