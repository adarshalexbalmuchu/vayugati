/**
 * Which blocks of the report go on which page. The heights are measured by the caller; this only fills pages in order. Pure.
 */
export interface PageItem {
  height: number
  /** a heading: not to be left at the foot of a page without what follows it */
  keepWithNext?: boolean
  /** blocks of one section; a section that runs onto a new page gets a "continued" line of `contHeight` there */
  section?: string
  contHeight?: number
  /** rows of one table; every page they appear on repeats its head, `headHeight` high */
  group?: string
  headHeight?: number
}

/** The indexes of the items on each page. An item taller than a page gets a page of its own. */
export function paginate(items: PageItem[], capacity: number): number[][] {
  const pages: number[][] = [[]]
  const started = new Set<string>()
  let used = 0
  const cost = (i: number, page: number[]) => {
    const it = items[i]
    let c = it.height
    if (it.group && !page.some((j) => items[j].group === it.group)) c += it.headHeight ?? 0
    if (!page.length && it.section && started.has(it.section)) c += it.contHeight ?? 0
    return c
  }
  items.forEach((_, i) => {
    let page = pages[pages.length - 1]
    // the item and whatever it has to stay with
    const together = [i]
    while (items[together[together.length - 1]].keepWithNext && together[together.length - 1] + 1 < items.length) together.push(together[together.length - 1] + 1)
    const trial = [...page]
    let need = 0
    for (const j of together) { need += cost(j, trial); trial.push(j) }
    if (page.length && used + need > capacity) {
      page = []
      pages.push(page)
      used = 0
    }
    used += cost(i, page)
    page.push(i)
    const section = items[i].section
    if (section) started.add(section)
  })
  return pages.filter((p) => p.length)
}
