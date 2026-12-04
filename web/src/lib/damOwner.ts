/**
 * Some dam owners in the National Register of Large Dams are a short office code, such as "CEDEOWRDJH" (an office of the Jharkhand Water
 * Resources Department: "WRDJH"). The code is kept, with the department named in words before it. Names that are already words are not touched.
 */
export function plainOwner(owner: string): string {
  const o = owner.trim()
  if (/^[A-Z()]+$/.test(o.replace(/\(.*\)$/, '').trim()) && /WRDJH/.test(o)) return `Jharkhand Water Resources Department (office code ${o})`
  return o
}
