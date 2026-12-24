export const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
