/**
 * Sheet and costs: the markup and behaviour shared by Table.astro (rendered at build time)
 * and LiveTable.astro (rendered in the browser from the CMS on every page view).
 *
 * One tab per table (FX Spot, Shares…), the selected one's table below. A row shows the
 * main columns; the other columns are its details, opened with the info button in its first
 * cell (or a click on the row). Tables without columns (not translated) are left out.
 */

export type SheetColumn = { name: string; label: string };
export type SheetTable = { name: string; title: string; columns: SheetColumn[]; rows: Record<string, string>[] };

export type SheetOptions = {
  /** Unique prefix for ids */
  id: string;
  /** Columns shown in the row: the first N, or their names. The rest are details. Default 6 */
  main?: number | string[];
  /** Columns never shown (by name), e.g. ["markup"] */
  hide?: string[];
  /** Interface strings in the page's language */
  labels: { tabs: string; details: string };
};

const escape = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const infoIcon = `<svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="8" cy="8" r="6.5"/><path d="M8 7.25v4M8 4.9v.1" stroke-linecap="round"/></svg>`;

/** The tables that have columns (an untranslated table is empty in that language) */
export const usableTables = (tables: SheetTable[] | null | undefined) => (tables ?? []).filter((t) => t?.columns?.length);

/** The markup of the tabs and tables */
export function renderSheet(tables: SheetTable[], options: SheetOptions): string {
  const { id, main = 6, hide = [], labels } = options;
  const list = usableTables(tables);
  if (!list.length) return "";

  const tabs = list
    .map(
      (table, i) =>
        `<button type="button" role="tab" id="${id}-tab-${i}" aria-controls="${id}-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"
          class="min-h-12 border border-border bg-background px-4 py-3 text-sm font-semibold transition-colors hover:border-primary aria-selected:border-primary aria-selected:bg-primary aria-selected:font-normal aria-selected:text-primary-foreground"
        >${escape(table.title)}</button>`,
    )
    .join("");

  const panels = list
    .map((table, i) => {
      const columns = table.columns.filter((c) => !hide.includes(c.name));
      const isMain = (c: SheetColumn, index: number) => (Array.isArray(main) ? main.includes(c.name) : index < main);
      const head = columns.filter(isMain);
      const details = columns.filter((c, index) => !isMain(c, index));

      const rows = table.rows
        .map((row, r) => {
          const detailsId = `${id}-${i}-row-${r}`;
          const cells = head
            .map((c, index) => {
              const value = `<span class="whitespace-pre-line">${escape(row[c.name])}</span>`;
              if (index > 0 || !details.length) return `<td class="px-3 py-4 align-top">${value}</td>`;
              return `<td class="px-3 py-4 align-top">
                <button type="button" class="sheet-toggle inline-flex items-start gap-1.5 text-left" aria-expanded="false" aria-controls="${detailsId}">
                  <span class="mt-0.5 text-muted-foreground">${infoIcon}</span>${value}<span class="sr-only">, ${escape(labels.details)}</span>
                </button>
              </td>`;
            })
            .join("");
          const detailRow = details.length
            ? `<tr id="${detailsId}" hidden><td colspan="${head.length}" class="p-0">
                <dl class="border-y border-border">
                  ${details
                    .map(
                      (c) =>
                        `<div class="flex justify-between gap-6 px-3 py-2.5 odd:bg-muted"><dt>${escape(c.label)}</dt><dd class="text-right font-semibold whitespace-pre-line">${escape(row[c.name])}</dd></div>`,
                    )
                    .join("")}
                </dl>
              </td></tr>`
            : "";
          return `<tbody class="border-t border-border"><tr class="${details.length ? "sheet-row cursor-pointer hover:bg-muted/50" : ""}">${cells}</tr>${detailRow}</tbody>`;
        })
        .join("");

      // relative: the scroll box contains the rows' sr-only text (position: absolute); without it,
      // those spans are placed on the page and stretch it to the whole table's height
      return `<div role="tabpanel" id="${id}-panel-${i}" aria-labelledby="${id}-tab-${i}" tabindex="0" ${i === 0 ? "" : "hidden"}
          class="relative max-h-[32rem] overflow-auto border border-border">
          <table class="w-full min-w-[40rem] border-collapse text-sm text-muted-foreground">
            <thead class="sticky top-0 z-[1] bg-background">
              <tr>${head
                .map(
                  (c) =>
                    `<th scope="col" class="border-b border-border px-3 py-4 text-left align-bottom text-xs font-bold text-foreground uppercase">${escape(c.label)}</th>`,
                )
                .join("")}</tr>
            </thead>
            ${rows}
          </table>
        </div>`;
    })
    .join("");

  return `<div class="grid gap-4 border border-border p-4">
      <div role="tablist" aria-label="${escape(labels.tabs)}" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">${tabs}</div>
      ${panels}
    </div>`;
}

/** Tabs (click, arrow keys, Home / End) and row details (the info button or a click on the row) */
export function initSheet(root: HTMLElement) {
  if (root.dataset.sheetReady) return;
  root.dataset.sheetReady = "1";

  const tabs = () => Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const select = (tab: HTMLButtonElement) => {
    for (const other of tabs()) {
      const selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      other.tabIndex = selected ? 0 : -1;
      const panel = root.querySelector<HTMLElement>(`#${other.getAttribute("aria-controls")}`);
      if (panel) panel.hidden = !selected;
    }
  };
  const toggle = (button: HTMLButtonElement) => {
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    const details = root.querySelector<HTMLElement>(`#${button.getAttribute("aria-controls")}`);
    if (details) details.hidden = !open;
  };

  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const tab = target.closest<HTMLButtonElement>('[role="tab"]');
    if (tab) return select(tab);
    const button =
      target.closest<HTMLButtonElement>(".sheet-toggle") ?? target.closest(".sheet-row")?.querySelector<HTMLButtonElement>(".sheet-toggle");
    if (button) toggle(button);
  });
  root.addEventListener("keydown", (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]');
    if (!tab) return;
    const list = tabs();
    const at = list.indexOf(tab);
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = list[(next + list.length) % list.length];
    target.focus();
    select(target);
  });
}
