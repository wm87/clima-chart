/** Liefert ein Element aus index.html und meldet Abweichungen vom Markup sofort. */
export function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Element #${id} fehlt oder hat den falschen Typ.`);
  }
  return element;
}
