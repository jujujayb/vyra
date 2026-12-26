/** Address of a page or public file, wherever the site is hosted (own domain or a sub-folder). Full URLs pass through. */
export const url = (path: string) => (path.startsWith('/') ? import.meta.env.BASE_URL.replace(/\/$/, '') + path : path);
