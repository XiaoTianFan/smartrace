declare const __DRIVE_FILES__: Record<string, string>;

/** Vite supplies content-versioned URLs in production. Authoring, native
 * review, tests and the local dev server can use the raw public paths. */
export function driveUrl(path: string) {
  return typeof __DRIVE_FILES__ !== 'undefined' ? __DRIVE_FILES__[path] ?? path : path;
}
