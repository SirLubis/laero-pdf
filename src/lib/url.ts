/**
 * Membuat alamat halaman di dalam situs.
 * `base` adalah tempat situs dipasang: '/' atau '/nama-repo'.
 */
export function pageUrl(base: string, page: string): string {
  const root = base.endsWith('/') ? base : `${base}/`;
  return page ? `${root}${page}/` : root;
}
