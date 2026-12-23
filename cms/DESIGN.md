# CMS design rules

How the CMS app looks and behaves. Follow these when adding or changing screens; structure
and code conventions are in `AGENTS.md`.

## In sync with the ProcessWire admin

**The CMS is a second editor for what ProcessWire has, never more.** Everything it shows or
changes is a ProcessWire page, field, template or setting that the ProcessWire admin shows
and changes too, laid out the same way (the template's tabs, field groups, labels,
descriptions, required, column widths), so both editors stay in sync:

- No CMS-only data, settings or features. A new feature starts in ProcessWire (a field, a
  template setting, a FieldsetPage), and the CMS follows it (e.g. the SEO tab: a ProcessWire
  tab and FieldsetPage, shown as a tab in both).
- The CMS may make the same thing easier (block dialogs instead of raw JSON, pickers, bulk
  actions, search, drag and drop), but what it changes is the same ProcessWire data.
- When the ProcessWire admin does something its own way (Content tab for fields outside
  tabs, "Children sorted by" deciding manual sort), the CMS does the same.

## Theme and style

- **Colors, radius and font come from a theme** (`src/themes/`, chosen on the home page in
  the ProcessWire admin or with `VITE_CMS_THEME`; `default`: neutral grays, light gray sidebar, slightly darker main area, white cards,
  green accent, Inter; `duo`: `default` with a dark gray sidebar). Use
  the shadcn tokens (`bg-primary`, `text-muted-foreground`, `border`, `bg-sidebar`…), never
  palette colors (`bg-green-600`) or color values in components, so every theme applies.
- **Accent color**: the network's (the home page's Accent color, else `VITE_CMS_ACCENT`, else
  the theme's). A website may have its own (its Accent color setting): it replaces the network's
  while that website is open; Network and Account keep the network's.
- **Alerts** (`components/ui/alert.tsx`): `default` (a plain card), `info` (the accent),
  `muted`, `success`, `warning`, `danger` (`destructive` is the same), tinted like the language
  bar: a 10% wash of the color, a border of it, the text in a readable shade of it. Compact:
  the icon, then "Title: description" on one line where it fits (several warnings as
  paragraphs go on lines under the title).
- **Dialogs** have a header (title, description) and a footer: a light gray strip across the
  bottom with a line above it, Cancel on the left and the main action on the right
  (`DialogFooter`; a `plain` PageEditor's actions become it inside a dialog). What the dialog
  edits, when it has one (a page's title and URL), is a `DialogBar` right under the header,
  edge to edge. A dialog's own notices are `DialogAlerts` under it (or the header), edge to edge. A whole form (a page) goes in `DialogContent size="lg"`: wider, scrolls
  inside, the footer stays at the bottom.
- Status colors: `destructive` for errors and deleting, `warning` (amber) for actions that
  can't be undone easily but delete nothing (e.g. overwrite, restore); nothing else gets its own color.
- Buttons, by weight: `default` (primary, the accent: one main action per screen), `outline`
  (white: everything else), `warning`, `destructive` (danger); `ghost` for icon buttons in rows
  and toolbars, `link` inline. Not `secondary` (it stays in `button.tsx`, stock shadcn).
- App sidebar: the current item is `bg-sidebar-active` (white in `default`) with a thin
  `sidebar-border` line (inset ring, no shadow), hover
  `sidebar-accent`. The website switcher (top) and user menu (bottom) are plain, set apart by a
  border under the header and above the footer.
- Hover is a light gray: `bg-muted/60` on buttons, toggles and list items (full `bg-muted` is
  for surfaces such as tab bars), `bg-accent` on menu items, `sidebar-accent` in the sidebar.
- **Snappy before stylish.** When an effect makes the app feel slow, drop it: no
  `backdrop-blur` (overlays, dialogs, toasts, sticky bars), open/close animations of about
  100–150ms with ease-out and no overshoot, and a large dialog body mounts a frame after the
  dialog opens (`BlockDialog`).
- Light and dark mode both work in every theme (user menu); check both.
- Layout, spacing and components are the same in every theme: themes don't change them.

## Components

- **Build from the UI kit.** The UI kit (user menu → UI kit, `/ui-kit`,
  `src/features/ui-kit/ui-kit-page.tsx`) shows every component and pattern the app uses.
  Use what it shows the way it shows it; don't build a look-alike. A new component or
  pattern (or a new variant of one) goes into the UI kit in the same change, with the file
  it lives in. Whole screens are restyled on their sample under `/ui-kit/` (top bar of
  the UI kit), which renders the real screen's component with sample data: the page edit screen
  is `/ui-kit/page-edit-screen`.
- Use the stock shadcn components (`src/components/ui/`) with their **default variants**.
  Customize only when a rule below or a request asks for it.
- Icons: Phosphor (`@phosphor-icons/react`, `…Icon` names such as `PlusIcon`), regular weight; pass `weight` (`bold`, `fill`) only for a deliberate one.
- **A section's screen opens with a banner** (Dashboard, Pages, Menus, Settings, a collection's
  list…; `PageHeader art`), edge to edge under the top bar, not a box: the title, under it one short live fact (`summary`: "12 pages",
  "3 new", the website's address on the dashboard), and a small drawing of what the section
  holds (`components/section-art.tsx`), on a wash of the accent. The search box and the primary
  action share one row below it; without a search box, the action is in the banner. The drawing
  is plain shapes in theme colors, still, and left out where there is no room. A new section
  uses the closest drawing or adds one.
- The screen of one named thing (a page, an item, a table, a block type) has no banner: it shows
  its name (`showTitle`), which the breadcrumb shortens, and under it only what the name doesn't
  say (its address). New… screens show no title (screen readers only). No text that only explains
  the screen, in the banner either; a first-time hint goes in the empty state.
- The top bar breadcrumb keeps each name to about 16 characters, then an ellipsis. The full
  name stays in the link (and on hover).
- Text inputs, textareas, selects and the rich text field are `bg-card` (white in light
  mode), so they stay white on the page background. Dark mode keeps the translucent input fill.

## Cards

**Forms in the main content area are in a card. Never a card inside a card.**

All surfaces share one corner radius, `rounded-lg` (the theme's `--radius`): cards, list
tables (in their card), data grids, file rows. Controls inside them are `rounded-md`.

- Plain fields of a form share a card (on a page: the title).
- Field groups (ProcessWire fieldsets, FieldsetPages like `seo`, a block's button group)
  are their own cards, the small card, with their title in the card header and a tight gap
  between the fields. A group that is the only field of its tab has no header: the tab
  names it (the SEO tab).
- Lists of items that are edited one by one are not in a card: a page's blocks, the block
  builder's field list.
- Small side panels (page status, URL, settings in the page sidebar) are cards.
- Dialogs and sheets don't wrap their form in a card.

The page editor does this with `FieldList grouped` (`components/fields/field-list.tsx`).

## Charts

`components/charts.tsx`, for dashboard widgets: `ColumnChart` (counts over time; hover, tap or arrow keys
show a value). One color, the accent; text stays in the text colors.

## Text

- A single page reference (Link to page) is a combobox. It loads nothing until it opens,
  then searches as you type. A reference that allows several pages stays a checkbox list.
- Rich text (`RichTextEditor`, `components/fields/richtext-field.tsx`): links are underlined
  in the primary colour. With the cursor in a link, a bar under the toolbar shows its address
  with Open, Edit and Remove; Edit and the toolbar's Link button open an inline form (address,
  Open in a new tab), never a browser prompt. Ctrl/Cmd+click opens a link from the text.
  The toolbar and link bar are sticky within the editor: they stay at its top (under the
  top bar on a page, `--sticky-top`; at the top of a dialog's scroll area) until the editor
  ends. The editor and cards (`components/ui/card.tsx`) clip with `overflow-clip`, not
  `overflow-hidden`: `overflow-hidden` on any parent stops sticky.
  The HTML view (`html-source-editor.tsx`) highlights the HTML with line numbers, as the Code
  Block does; long lines wrap. It loads only when opened (React.lazy, Shiki on first use).
- Field descriptions and notes show under the label in small text (`FieldDescription`:
  `text-xs`, muted).
- A yes/no setting (toggle fields, e.g. "Image on the right", "Open in a new tab") is a
  **switch choice card** (`SwitchCard`, `components/switch-card.tsx`): the whole card is the
  label, its title and instruction (description, notes) on the left, the switch on the
  right. Not Yes / No buttons. A toggle with a third answer ("other") stays a toggle group.
- Image and file fields list their files as rows (`FileRow`, `components/fields/file-row.tsx`),
  always white (`bg-card`, also the drop zone and "Add images"): a 4:3 thumbnail with the
  whole image (never cropped) on a checkerboard that opens the lightbox
  (`ImageLightbox`: the image on white over a dark backdrop, no dialog frame), the
  name and details (extension tag, size), the alternative text under them, and Replace (outline) above Remove
  (destructive) on the right. "Add images" is a dashed bar under the list; an empty field
  is a drop zone.
- Spacing inside a field is 5px between the label and the control, including a legend
  (repeaters, images, checkbox groups). A description sits in that same gap. The space
  between fields stays larger.

## Tabs

- Default shadcn tabs, not the `line` variant. The active tab is white (`bg-card`), also in
  repeaters' vertical tabs.
- Tabs that switch a whole form or view (a template's Content | SEO, the block builder's
  Fields | Preview) go **above** the content, outside the cards, with one action bar for all
  tabs. A tab with errors gets a red dot; after a failed save the tab of the first error opens.
- Pages and documents have a **Revisions** tab after the template's tabs (Content | SEO |
  Revisions), as the ProcessWire page editor: the revisions as a list (when, who, what
  changed, Current badge) with Restore… for the others: a wide dialog comparing the content
  now with the revision's (Now | This revision, blocks with a status badge), then Restore.
  Superusers also get a Delete icon button on each revision (destructive, asks first).
- A page's **Settings** (name, parent, template) are a tab after the template's tabs, before
  Revisions (Content | SEO | Settings | Revisions): a card with its own Save settings, not a
  card in the sidebar, then Delete (see "Actions and feedback"). Collection items
  (Content | Settings) and documents (Content | SEO | Settings | Revisions) do the same with
  Name (slug).
- A template's top-level tabs show above its fields on the edit screen: fields before the first
  tab are its Content tab (Content | SEO). A dialog shows only the main content fields (those
  before the first tab), without tabs; SEO and the other tabs are edited on the screen. Tabs
  inside a field group stay in the group.
- A number on a tab (how many submissions, activities) is a badge after its name (`TabCount`,
  `components/tab-count.tsx`), not in parentheses.
- Several things of one kind on one screen get a tab each above it, with its own URL: the
  Menus screen (one sidebar item under Pages) has a tab per menu.

## Languages

On websites with several languages, the language being edited is **one choice for the whole
website**: a select in the top bar (language icon, before the API button), kept in the URL as
`?lang=es` (none: the default language) while moving between screens. Not a language tab on
every field.

- **Another language than the default stands out on every screen** (the default language
  looks as usual), in the warning badge's style but the primary colour (light fill, primary
  text): the top bar's language switch, with a border and the language's code ("ES Español"),
  and a strip under the top bar without a border, not sticky: it scrolls away with the page
  while the top bar stays (`LanguageBar`). It says
  "Editing Spanish · changes are saved to the Spanish content" with a "Switch to default"
  button (`components/language-switcher.tsx`).
- **The language being edited is always visible** where content is edited: a badge with the
  language icon and name next to the title of edit screens (a page, a collection item, a
  global, a data table; `PageHeader language`; screens with a banner, such as menus and
  website settings, have the top bar's language switch) and of dialogs that edit content (a
  block, a menu item), `EditingLanguage` (`components/editing-language.tsx`). Another
  language than the default is a primary badge, the default an outline one. Forms that
  always write the default language (Quick edit, New page: a plain title) show the default
  language, whatever the switch says.
- **A page inactive in the language being edited** gets a warning badge ("Inactive",
  orange: light fill, orange border and text, alert icon; the language in its tooltip) next to the language badge (`PageHeader page`,
  `InactiveLanguage`), and in its row of the page list, a menu's items, a collection's items and the documents list
  (Status column).
- **Active languages** (`ActiveLanguages`: page sidebar; a submenu of a menu item's row menu, like Move): a checkbox per language. The default language's is the
  page's `default_inactive` field (ProcessWire has no Active status for it), so a page can be
  on the website in Spanish only; it is never shown in the page form. Published still applies
  to every language. The home page can't be turned off in the default language.
- Multi-language fields (text, textarea, rich text, file descriptions, block text) show the
  value in that language. An empty translation shows the default language's text under the
  field in small muted text, as a hint; it is never copied into the field on its own. Whether
  the website shows the default text for a blank translation is the field's Blank behavior in
  ProcessWire: remain blank for every multi-language field but `title` and `link_url`.
- **Copy from the default language**: while another language than the default is edited, a
  ghost button in the top bar next to the language switch ("Copy from English", copy icon,
  `CopyLanguageButton`) fills that language's **empty** translations with the default
  language's text. Text already translated is kept. Nothing is saved: the form shows unsaved
  changes, the editor translates and saves (`lib/copy-language.ts`). A copied text no longer
  follows the default language (Blank behavior applies to blanks only). On:
  - pages, collection items and documents (`PageEditor copyLanguage`): fields, file
    descriptions, repeaters, field groups and blocks;
  - a global's Content tab (not Fields): its values, not file descriptions (saved right away);
  - a data table: translated cells and column labels, not the title (saved right away).
  Dialogs and website settings don't have it.
- The language shows once per screen or dialog, not on every field. While another language
  than the default is edited, only fields that aren't translated get a badge next to their
  label, **All languages** (changing them changes every language); fields that hold other
  fields (repeaters, field groups) have none. File and image descriptions name the language
  in their placeholder (the files are shared, their descriptions translated).
- Lists and block summaries show text in the language being edited (the default language's
  when it's empty).
- A page's Status card has an **Active languages** dropdown (outline button with "8 of 10")
  with a checkbox per language (`DropdownMenuCheckboxItem`; ProcessWire's "Active" checkbox
  next to the language's page name), each saved right away; the menu stays open. The default
  language is listed checked and disabled: it follows Published. Never a switch per
  language in the card itself: a website may have many languages.
- A block's row menu has **Show in** (a checkbox per language; the item's `languages`
  field, none = all), saved with the page. A block limited to some languages has a badge
  with them ("English only"); one that doesn't show in the language being edited is muted.

## Repeaters

Repeaters (ProcessWire repeater fields, lists inside blocks) use `ItemTabs`
(`components/item-tabs.tsx`):

- Default shadcn **vertical tabs** on the left, one per item, labelled with the item's first
  text (or "Card 2"); the selected item's fields in a bordered panel on the right. Stacked on
  small screens. Labels are left aligned, with padding in each tab and space between the
  tabs. A tab label stays on one line and ends in an ellipsis when it doesn't fit;
  the full text stays in the tab, and the item's fields show it in full.
- Only the open item's fields are rendered. The other items load when their tab is opened,
  in place, so the dialog doesn't resize through an empty state.
- **Add New** is a dashed outline button at the bottom of the tabs, so it doesn't look like a
  tab. It adds an item and selects it.
- The panel's header ("Card 2 of 3") moves the item up or down and removes it.
- A tab with errors inside its item gets an alert icon; new (unsaved) items say "New".

## Blocks

- A page's blocks are a list (drag by the handle, or Move in the row menu), not in a card.
- A block's row shows its type and, under it, its first text as plain text: at most 100
  characters, cut at a word with "…" (`blockSummary()` in `lib/blocks.ts`), on one line.
  Long text never widens the form: fieldsets around fields are `min-w-0`.
- Each block is edited in a **wide dialog** (`sm:max-w-3xl lg:max-w-5xl`) of a fixed height,
  set down from the top of the window. The title stays at the top and Cancel and Done stay
  in a footer at the bottom; the fields scroll between them. Opening a repeater item doesn't
  move the dialog. It closes only with Done, Cancel or Escape: a click beside it doesn't
  close it (edits would be lost).
- Add block adds the block to the page form ("New" until the page is saved). Its images and
  files upload to the page at once.
- A block can be unpublished from its row menu (Unpublish / Publish): it stays in the list
  with an "Unpublished" badge, the public API leaves it out. Saved with the page.
- A block type may split its fields into **tabs** (a `tab` entry in the schema, layout only,
  like a ProcessWire tab): the block dialog shows default tabs at its top, fields before the
  first tab on "Content". Not saved with the content.

## Status in lists

- Wherever pages are listed (page tree, collections, menus, a page's blocks), an
  **unpublished** item's title is crossed out and a **hidden** one is muted
  (`statusClass` in `src/lib/status.ts`), next to its Unpublished / Hidden badge.
- Row menus have Publish / Unpublish (ban and circle-check icons) and Hide / Unhide (eye
  icons), saved right away. Hidden means not on the website: only requests with `?env=dev`
  (or an `Env: dev` header), in development, get hidden content.

## Public API links

- Screens of public content (pages, a page, a menu, a collection, an item, blocks, the
  website) have an **API** button (outline) in the top bar, on the right. It opens a wide
  floating drawer with the endpoint (copy, open the JSON), `fetch` examples (a page: by id
  and by path), the `?lang` values, `?schema=1` for field definitions (endpoints with values:
  `ApiTarget.schema`), the website's OpenAPI spec for generating types (the `npx
  openapi-typescript` command, a link to its docs) and how to get hidden content in development
  (`?env=dev`). Endpoints aren't written in page text.
- Code is shown with the shadcn Code Block (highlighted, copy button, line numbers; no line
  numbers for one-line values such as a URL).

## Dialogs

- A dialog's title is `text-lg`, semibold, with no divider under it (`DialogTitle` in
  `components/ui/dialog.tsx`). Confirmations (`AlertDialog`) use the same title size, with
  the title, description and actions centered (equal-width buttons). Their tone follows the
  action's variant on its own (`destructive`: red, `warning`: amber, otherwise the accent): a
  round icon above the title (warning triangle or question mark).
- Side panels are a floating drawer (`Sheet` `variant="floating"`): inset from the window
  edge, rounded, with a border. Not a sheet flush to the screen edge.
- A description under the title only when it tells something the title and the form don't:
  context ("In About."), a consequence (what a delete removes), a reason (can't edit). Not
  instructions like "Choose what the field holds" or "You fill in its content next".

## Actions and feedback

- A screen's form actions (Discard changes, Save) are in the sticky `ActionBar` at the bottom
  (`components/page-editor`); Ctrl/Cmd+S saves.
- Edit screens with a sidebar (`EditLayout`: pages, documents, collection items) have them at
  the **bottom of the sidebar** (it stays in view while scrolling): a line saying whether there
  are unsaved changes, then Save above Discard, full width. Only on the fields' tabs: Settings
  and Revisions have their own. Not in the top bar, not under the fields. Screens without a
  sidebar (new item, website settings) keep the bottom bar.
- A data table has them in its grid card's footer, opposite Add row and Add column.
- Deleting the edited thing (pages, documents, collection items) is at the **bottom of its
  Settings tab** (`DeleteCard`): an outlined `Item` (trash icon, "Delete page", what deleting
  does in muted text: to the trash, with N pages under it; off the website and the API; a
  superuser can restore it) with a small **Delete page…** (`destructive`) on the right, which
  asks first (`DeletePageDialog`). Only the button is red. Not in the
  sidebar or the top bar: out of the way so nothing is deleted by accident. The home page shows
  why it can't be deleted instead of the button.
- Leaving with unsaved changes asks first.
- Results are toasts (`components/ui/toast`); Core's field errors show on their fields.
  A toast is a card tinted with its type's color (`primary`/`info`, `success`, `warning`,
  `danger`/`error`; plain toasts stay white), with a round icon in that color and a thin bar at the bottom that runs down until it
  closes (paused while hovered).
- Empty states use `Empty` with a short explanation of what to do.

## Pickers

- Choosing one of several kinds of thing to add (a block on a page) is a **command
  palette**: shadcn `Command` in a dialog (`PickerDialog`, `components/picker-dialog.tsx`).
  Type to filter, ↑/↓ and Enter to choose, or click. Rows have an icon and a name, plus a
  short description where it helps choose; block types are icon and title. Sections are the
  list's groups. Choosing one adds it and closes the palette.
- When there are many to choose from, in kinds of their own (Add field), it is a **tabbed
  picker**: a dialog with a title, a search, tabs and the open tab's list
  (`TabbedPickerDialog`, `components/tabbed-picker-dialog.tsx`). The search filters every
  tab; while searching, each tab shows its number of matches, and when the open tab has none
  the first tab with matches opens. Tabs with nothing to choose aren't shown. Rows as in the
  command palette; choosing one adds it and closes the dialog.

## Creating pages

- Two steps: **New page** opens a small dialog with the title, the template (when the
  website has several) and the name (URL segment, from the title until edited). OK creates
  the page, unpublished, and opens it in the editor, where its content is filled in and it
  is published. If the name is taken, Core makes it unique and the toast says so.
- **Custom page**: developers create it from scratch (optional **Fields from**). Everyone else
  must pick **Copy of**, an existing custom page, copied with its content; without one to copy,
  the template isn't offered.

## Block builder

- "Add field" (block types, globals and collections: `features/field-builder/add-field-dialog.tsx`)
  is a tabbed picker with, in this order: **Custom fields** (field types,
  `features/blocks/kind-info.ts`), **Field groups** and **Layout** (tab; not inside a repeater).
- The field list shows each field's kind with its icon.
- A field with content keeps its name; its kind changes only between text, textarea and rich
  text (the Kind select offers just those), with a line under it saying what happens to the
  content (the server converts it).

## Network

- **Network** is on top of the website switcher, larger than a website and above the search box, for superusers and
  network administrators. It has its own sidebar items (Websites, Users, Settings) in the same sidebar.
- Only what belongs to no single website goes there. A website's own things (snapshots, modules,
  settings) stay on the website; Network links to them.
- **Websites** are cards in a grid (`WebsiteCard`, `features/network/website-card.tsx`): the logo
  (the website's Logo field; a globe without one) on a light gray area, title, name, badges only
  when unpublished or hidden. The whole card opens the website; the row menu has its settings and
  status (Publish, Hide) and Delete (asks first, to the trash). **New website** is a dialog (name, API name, languages, page templates);
  the website starts unpublished and its Website settings open.
- **Users** are a table (`/network/users`): name and email, role, websites, badges only for You and
  Inactive. New user is a dialog, which also asks how they log in (a login link by email, or a
  password); then the user's screen opens (`/network/users/{id}`) with tabs **Details** (`UserForm`)
  and **Sign-in** (`UserSignIn`: password, login email, passkeys, API keys; your own sign-in and
  anyone's 2FA are in their Account; every change there asks first). Websites are chosen as chips with search (`WebsitesPicker`). A
  password someone chooses is `NewPasswordFields`: strength meter, show / hide, and typed twice;
  weak ones are refused. Users you may not change
  have no row menu. Delete asks first and is for good (users have no trash).

## Dashboard

- A website opens on its **Dashboard** (`/$site/`), the first sidebar item, above Content.
- Widgets are cards in a **grid** (one column, three from `xl`); a `wide` one takes two places. Each has a
  header bar (`Widget`): title, a small outline button with an icon to its screen, a line below.
  Website info (address, languages, status, role; Website settings for admins), then the widgets of
  the website's modules (Inbox).
- Which widgets show is the website's **Hidden dashboard widgets** (`dashboard_hidden` options
  on the website template), in ProcessWire and in Website settings. Website admins also change
  it from the settings menu in the top bar (`HeaderActions`; gear icon, outline button): a checkbox per
  widget, saved right away; the menu stays open. Editors don't get the menu. With every widget
  hidden, an `Empty` says how to turn them on.
- A new widget: its option in `site/modules/Multisite/migrations/fields/dashboard_hidden.php` and its
  component (`Widget`, `features/dashboard/widget.tsx`), in `dashboardWidgets()` (`features/dashboard/api.ts`)
  or, a module's, as `widget` in its `module.ts`.

## Documents

- A website module (`src/modules/documents/`): one sidebar item, **Documents**, in Modules. Not
  shown when the website's documents are off (its `documents` page deleted or unpublished in
  ProcessWire).
- **The list** is a collection's items table (`ItemsTable`): title (up to half the table
  width, then an ellipsis), PDF, status badges, modified, row menu, search, bulk actions,
  drag and drop in manual order. The table scrolls sideways when the columns don't fit.
  Page controls sit on the left and the row count on the right. **New document** in the
  header.
- **A document** is edited like a collection item: the document template's form (Content |
  SEO tabs: title, summary, rich text, PDF), status and details in the sidebar, Name (slug) and Delete in a Settings tab.
- **A PDF per language:** the PDF field follows the language switch (its language alternate
  field, `pdf_es`, in Spanish, labelled "PDF version (Spanish)"); while it's empty a hint names
  the default language's file the website uses. Generic: any `{field}_{language}` alternate
  (`FieldList`).

## Globals

- One sidebar item, **Globals**, in Content below Menus: shown once the website has a
  global, and always to developers (they add them).
- The list is like the data tables' (title and name, fields, modified, status badges, row
  menu), with search by title or name on the left and New global on the right. New global and
  Delete are for developers only.
- A global: its header (title, status badges, language switch), then for developers
  **Content | Fields** tabs above (`?tab=fields`; both stay mounted, unsaved values survive).
  Editors get the Content form only. Content is the global's fields in a card (the block form,
  `BlockFields`) with Discard / Save in the action bar; Fields is the block builder's form
  without Preview (Content is the real form). Names of fields that have a value are locked.

## Inbox

A CMS module (`src/modules/inbox/`): what the website's forms sent. Nothing of it is public.

- No dashboard of its own: it opens on Submissions, as an email inbox. The number of new submissions is a
  badge on its sidebar item (`count` in `module.ts`, `SidebarCount`; nothing at 0).
- **Widget** on the website's dashboard, `wide`: on the left new, high priority and last 30 days as figures
  and submissions per day, on the right the latest ones with avatars; Open inbox next to the title.
- **Submissions**: tabs for All, New and Spam above the table, opening on All; status, priority and form
  selects on the right of the tabs, in one row with the search (Read is only in the status select, under All). New has its number (`TabCount`, the sidebar's request). New ones are bold (name
  and message), the others normal, here and in the widget. High priority is the primary
  badge, normal an outline one, low a gray one: no other colors, no icons. Row menu and bulk bar mark
  as new, read or spam; website admins also delete and, on Spam, **Delete all spam…** (asks
  first, shows its progress, can be stopped).
- Opening a submission marks it as read, for everyone; spam stays spam, and one set back to New stays new
  until it is opened again.
- **A submission** has the tabs Content | Activity | JSON (`?tab=`): Content is read-only (Message, Details:
  what else the form sent), JSON is the stored `json_data`, for superusers only. The sidebar stays next to
  all of them: status and priority (selects, saved right away), the contact with its avatar (no card
  title), the source.
- **Contacts** have an avatar with their initials (`PersonAvatar`).
- **A contact** has the tabs Contact (a form for website admins, read-only for editors), Submissions (10 at a
  time, website admins select rows to delete them) and Activity (notes about the person, anyone's). The sidebar has a card with who it is, the
  number of submissions by status, last and first sent, forms, created and modified.
- **Export** (submissions, contacts; CSV) is a card in Settings, right of the settings, whose
  Discard / Save are in their own card's footer (`actionsInCard`; only here). Not a button on the lists. It asks first: it says what is in the file and that it holds personal data.
- **Erase a person** (website admins) finds what is stored about an email address and shows it before
  deleting. Entries of other people that mention the address are listed, deleted only when ticked.
- **Activity log** (`ActivityLog`, `components/activity-log.tsx`): the note field, then a timeline, newest
  first, under the day it happened: notes as cards with the author's avatar, recorded changes as one line
  with an icon and the badges the lists use (`look`). For any page with activities (PageActivity).

## Data tables

- One sidebar item, **Data tables**, below Pages and Menus. Not shown when the website's data
  tables are off (its `data-tables` page unpublished in ProcessWire).
- **The list** is like a collection's items: a table in a card (title and name, columns,
  rows, modified, status badges) with a row menu (Edit, Publish / Unpublish, Hide / Unhide,
  Delete), with search by title or name on the left of the header. **New table** (website
  admins) on its right is a small dialog with title and name,
  like New page; the table starts unpublished.
- **A table** opens on its own screen. The header has its title (in the language being
  edited) with a settings menu right after it (gear icon, outline button), **Edit title and name** (editors: Edit title): a
  dialog saved right away; a new name moves to the table's new URL and says that front ends
  need the new API path.
- The grid shows **10 rows per page**. Under it (only with more than one page): Previous, the
  page numbers (first, last, the current one and its neighbours, … between) and Next on the
  left, "Rows 11–20 of 85" on the right. Row numbers count the whole table. The header
  checkbox selects the rows on the page; changing page clears the selection (as in
  collections). Add row, an import, Move to top / bottom and a failed save (its first bad cell)
  show the page concerned. Paging is in the browser: the table is saved as one document.
- The **grid** is in a card. Its footer has Add row and Add column (admins) on the left,
  **Discard changes** and **Save changes** on the right (not in the bottom action bar).
  The grid: a checkbox, the row number, a header with each column's type icon and label (its
  menu: Edit column / Edit label, Move left / right, Remove column). Rows have no menu of their
  own: what is done to rows is a bulk action. Add row adds one at the end. Ctrl/Cmd+S saves
  the grid.
- The grid looks like the sheet and costs' (`components/grid.ts`): a plain table with 1px
  borders and no padding between cells, the header row (type icon, label, column menu) on a light
  gray background (`muted`, never the accent), white gutters. Column widths follow the type (checkbox narrow, textarea
  wide), not equal widths. **Cells are edited in place**: a borderless input (text, number, link;
  numbers right-aligned) or growing textarea (textarea) fills the cell, the focused cell gets an
  inset ring in the text color (never the accent: a red accent would look like an error), a
  cell with an error a red one (also when focused) with its message under it; checkbox cells hold a
  centered checkbox. A click anywhere in a cell edits it.
- The settings menu also has the table's **Publish / Unpublish** and **Hide / Unhide** (saved
  right away) and **Delete table** (destructive, last). Unpublished / Hidden badges show next
  to the title. Nothing of the table's is in the top bar.
- **Bulk actions** on selected rows (checkboxes, shift-click for a range) in the floating bar:
  Duplicate, Move up, Move down, Move to top, Move to bottom, Delete, as icon buttons with
  their name in a tooltip (`BulkActionButton`; six actions with labels make the bar too
  wide). Collections keep labelled buttons. They change the grid; Save keeps them,
  Discard undoes them.
- Text cells show the language being edited; an empty translation shows the default
  language's text as a placeholder. Columns that aren't translated get **All languages** in
  their header while another language is edited.
- Cells copied from a spreadsheet are pasted from the focused cell on, adding rows as needed
  (cells with line breaks stay one cell; plain lines pasted into a textarea are its text).
- The title's menu has **Import CSV…** and **Export CSV** (export: anyone who
  can open the table; import: who can edit it). Import is a dialog: the file (comma, semicolon
  or tab, detected), "The first row holds the column names", Add after the existing rows or
  Replace all rows, and a target per CSV column (matched by label or name; admins also New
  column, its type guessed from the values; Don't import). It fills the grid: Save keeps it,
  Discard changes undoes it. Exports are what the grid shows, unsaved changes included: CSV
  with labels as header, text in the language being edited, checkboxes yes / no, UTF-8 with a
  byte order mark for Excel.
- Core's errors show under their cells; column errors in an alert above the card.


## Modules

- The sidebar's **Modules** group lists the website modules that are on for the website (below
  Collections). A module's name links to its first screen. A module with more screens (`screens` in its
  `module.ts`) also has a chevron on the right of its item (`SidebarMenuAction` as the
  Collapsible's trigger) that shows and hides all its screens, the first one included
  (`SidebarMenuSub`), without navigating, as WordPress's admin menu (Posts → All Posts); it
  opens on one of its screens and closes when another sidebar item's screen is shown. The name is active on all its screens (the usual active item); a sub-item on its own, by its
  font color only (`sidebar-accent-foreground`: white on a dark sidebar; no background).
- A module's first screen is a dashboard of cards, each leading to a screen, or its main list when
  a dashboard would have nothing to show; its
  Settings screen (website admins) is its settings form in a card, as a global's Content.

## Sheet and costs

- One sidebar item, **Sheet and costs**, in the Modules group (a CMS module). Not shown when the
  website's sheet and costs are off (its `sheet-and-costs` page deleted or unpublished in ProcessWire).
- **The list** is the collection items table (`ItemsTable`): title, status badges, row menu,
  drag and drop in manual order (the order of the front end's tabs). **New table** (website
  admins) is the data tables' dialog; the table starts unpublished and empty.
- **A table** is a spreadsheet like TablePress, not a data grid of inputs: one plain table with
  1px borders, no padding or gaps between cells, **equal column widths** (at least 7rem; it
  scrolls sideways when wider than the card). Columns are lettered A, B, C… in the top row
  (click a letter: insert left / right, move, delete); row numbers on the left; a checkbox
  column for row selection (duplicate, move up / down, delete in the floating bar). Gutters
  and cells are white; only **row 1, the header row** (the CSV's headers), has a light gray
  background (`muted`), smaller bold text.
- **Cells are edited in place**: a borderless textarea fills each cell and grows with its text
  (line breaks allowed); the focused cell gets an inset ring in the text color. A click anywhere in a cell edits it.
- **50 rows per page**; under the grid: Previous, page numbers, Next on the left, "Rows 2–51
  of 120" on the right.
- **Discard changes** and **Save changes** in the header (right, opposite the title) and again
  on the right of the card's footer, with Add row and Add column on its left.
- The gear menu next to the title: Edit title (and name), Publish / Hide, Import CSV (replaces
  the language's grid), Export CSV, Delete. Each language has its own CSV; a language without
  one says the website shows no table there, and starts from the default's with "Copy from …" or an
  import.
## Collection builder

- Developers only (sidebar: Website → Collections; the screen is titled Collections too). It is
  the block builder's form (`SchemaBuilder`) with **Fields | Settings** tabs (Settings: title,
  item label, label of the title, table columns), saved together.
- New collection: title, item label and **Start with** (no fields, key and value, or any website's
  collection). **Copy fields from**, above the field list, replaces the fields, unsaved.
- Names and kinds of fields with content in an item are locked, as a block type's; removing one
  asks first.

## Snapshots

- Superusers only (Website → Snapshots), the same snapshots as Setup → Website snapshots in
  ProcessWire. A list like the block types (note, or the date, as the title; date, who, pages,
  files under it; size on the right) with **Take snapshot** in the header (a dialog with a
  note).
- The row menu: **Restore…**, Download, then Delete (destructive). Restore is an
  `AlertDialog` that shows the dry run first (pages after, removed, back again, files;
  warnings as an `Alert`). A snapshot that can't be restored shows why and disables Restore.
  The toast after a restore says how to undo it (the "Before restoring" snapshot).

## Bulk actions

- Tables whose rows can be changed together (collections) have a checkbox column: select all
  on the page in the header, shift-click for a range. The selection resets with the page,
  search or sort.
- While rows are selected, a **floating bar at the bottom center** (`BulkActionBar`,
  `components/bulk-actions.tsx`) shows the count, the actions (ghost buttons; Delete in the
  destructive color) and Clear; Escape clears too.
- Each action applies to the selected rows it fits and the user may change; it's disabled
  when it fits none. Delete asks first. A toast reports how many worked (and failed).

## Sorting

- Lists in a manual order can be reordered by drag and drop: a grip handle first in each
  row (`DataTable reorder`, `SortableTree` for menus and blocks). A line (tables) or a dashed
  placeholder the other rows make room for (`SortableTree`) shows where the row lands, Escape
  cancels; without a mouse, a table's handle moves the row with ↑/↓ and a tree's row menu has
  Move (announced to screen readers). The new order shows at once and is saved right away
  (blocks: with the page).
- Menus nest: dragging an item right puts it into the item above, left takes it out; the
  placeholder has the level and names the parent. Items with a submenu are **collapsed at
  first** and show their number of items in a badge. Dropping into a collapsed item opens it,
  and so does holding a dragged item there.
- Collections and documents: only in their manual order (ProcessWire's "Children sorted by" of
  the collection or the website's documents page is manual) and without a search or column
  sort; otherwise there are no handles.

## Search

- Lists have a search box above them (`InputGroup` with a search icon, `max-w-sm`); the text
  is kept in the URL (`?q=`). Pages: filters the loaded tree by title, name or URL and shows a
  flat list of matches with their parents ("in About › Team"); clearing it shows the tree
  again. The tree and the search results show 12 rows at a time (`?page=`); the controls sit
  on the left and the row count on the right. Block types: title or name, the same 12 rows
  and the same controls. Collections: searched by Core (title); 25 rows at a time, controls
  on the left and the row count on the right. The title column is at most half the table
  width. The table scrolls sideways when the columns don't fit.

## Loading

- A refresh shows a **full-page spinner** (a centred ring) until the app can show the
  screen: `index.html` shows it while the JavaScript loads, and `FullPageSpinner`
  (`components/full-page-spinner.tsx`, same styles) while the session and websites load
  (`pendingComponent` of the signed-in layout, login and no-access routes). The saved theme
  is applied in `index.html` first, so dark mode doesn't flash white.
- Within the app, lists and forms show `Skeleton`s or a small `Spinner` while they load.
