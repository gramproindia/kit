# Changelog

## 2.9.6

### Fixed

- **The page scrolls when the pointer is over a DataGrid.** The grid's
  scrolling area contained overscroll on both axes, and Chromium applies that
  even when there is nothing to scroll. So over an `autoHeight` grid, or a
  fixed-height one with too few rows to fill it, the mouse wheel did nothing
  in Chrome and Edge. It now contains only horizontal overscroll, so a
  sideways trackpad swipe still can't trigger the browser's back gesture.
  Vertically, a grid with rows to scroll scrolls them first, then the page
  continues, as any scrolling area does. If you copied the grid before this
  release, the change is one line in `data-grid/styles.css`:
  `overscroll-behavior: contain` on `.dg-viewport` becomes
  `overscroll-behavior-x: contain`.

### Agents

- The skill's DataGrid reference says how `autoHeight` scrolls and how to spot
  and fix an older copy of the grid, so an agent working in a project with one
  can recognise the problem.

## 2.9.5

Fixes to the MCP server and the agent skill, from a user report. Components
are unchanged.

### Fixed

- **`validate_usage` no longer crashes with "rawAttrs is not defined".** Any
  component with a required prop reached a check that referred to a variable
  removed in an earlier refactor, so checking Card, DataGrid, Tabs, Skeleton,
  RadioGroup, Accordion or Dialog code failed outright. A spread (`{...rest}`)
  still counts as possibly supplying a required prop, and `children` written
  between the tags counts as present.
- **Each component is checked against its own props.** A folder that exports
  several components (Card, CardHeader and Stat; Badge and Tag; Progress and
  CircularProgress; …) has one passport, and its prop list was the union of
  all of them, with "required" and the type taken from whichever was declared
  first. So `get_component Card` listed CardHeader's `title` and required
  Stat's `label` and `value`, DataGrid required AskGrid's `agent`, and
  CircularProgress's `size` showed Progress's `sm | md | lg` instead of a
  number. `get_component` now answers for the component you name (Stat, not
  Card, for `get_component Stat`), says which other components share the
  folder, and uses each one's own types, defaults, descriptions and handler
  signatures. `validate_usage` uses the same lists.
- **The skill attaches in monorepos.** Its globs only matched `src/`, `app/`
  and `components/` at the project root, so code under `apps/*/src` or
  `packages/*/src` never loaded it. They now match at any depth, and `pages/`
  is included (`screens/` for React Native).

### Added

- **`skill --paths`** sets which files the skill attaches to, for layouts the
  defaults miss, without editing the installer-managed files:
  `npx @grampro/kit skill --paths "apps/web/**/*.tsx, packages/ui/**/*.tsx"`.
  Later updates keep them; `--paths default` resets.
- **Passports record `members`:** for a folder with several components, which
  component takes which prop, which it requires, and where its types differ.
  The schema documents it, and it is regenerated from source like `props`.
  `doctor` uses it to find a prop an update removes from one component but
  not from another in the same folder.

## 2.9.4

### Changed

- **The Figma plugin is live on the Figma Community:**
  https://www.figma.com/community/plugin/1692828324805361551. Install it from
  there in the desktop app or the browser; cloning the repository and importing
  the manifest is no longer needed. The README, the MCP server guide and the
  plugin's own README now point there, and the "in review" notes are gone.
- **Agents are told where the plugin is.** The `figma_frame` tool description,
  its "no Figma token" and "rate limited" messages, and the agent skill now
  include the plugin's link, so an agent that suggests the plugin can pass it
  on.

### Documentation

- **pnpm commands on the docs site work.** The package has two binaries, so
  `pnpm dlx @grampro/kit …` stops with `ERR_PNPM_DLX_MULTIPLE_BINS`. The docs
  now show `pnpm dlx --package=@grampro/kit grampro-kit …` (and
  `@grampro/kit@native` for React Native).
- The docs site serves every page as a static file. The header's version badge
  no longer asks npm for the latest version, which had turned every page into
  one re-rendered on the server up to hourly.

## 2.9.3

`shared` is now 1.8.1.

### Fixed

- **Sheets open on React Native for Web.** BottomSheet, and every Select,
  Menu or bottom Modal that opens as a sheet, crashed on react-native-web
  (Expo's web target, and the docs' live previews), which has no
  `Keyboard.metrics()`. Phone apps were not affected.
- **Swiss numbers read with either apostrophe.** Newer browsers (CLDR 48) group
  de-CH thousands with `'` instead of `’`; NumberInput now reads `1'234.50` and
  `1’234.50` alike.
- **Bulgarian date-times read back in newer browsers.** CLDR 48 writes
  "2:30 ч. pm", with the hours word before AM/PM; the date-time field reads it
  again.
- **Iceland's week starts on Sunday on React Native too,** following CLDR 48.
  Browsers already used their own week data; this is the table Hermes uses,
  since it has none.

### Internal

- Passports are now the same whether generated on Windows or Linux: line
  endings in doc comments are normalised, so the CI drift check no longer
  fails on passports made on Windows.
- The agent-runtime workflow installs the root package's dependencies, which
  the CLI tests need.

## 2.9.2

Fixes from a full audit of every web and native component: security,
correctness and performance. `shared` is now 1.8.0.

### Security

- **Long pasted text no longer freezes the date-time field.** Date and time
  parsing runs in linear time, refuses anything over 100 characters, and the
  inputs cap their length. Before, a few thousand pasted characters could lock
  the tab for seconds.
- **CSV, TSV and clipboard copy guard every formula-like cell.** The check is
  now made on the exported text, so a number or date column with a custom
  `format` can't produce `=HYPERLINK(...)`, while plain numbers like `-5` stay
  unchanged.
- **Saved grid views can no longer crash the grid.** `applyView` and
  `decodeGridView` check each state key, drop malformed ones and merge the rest
  over the current state, so a crafted view link is harmless.
- **Agent fields enforce `pattern` the way browsers do.** The pattern must
  match the whole value, so an agent can no longer write `abc1234567` into
  `pattern="[0-9]{6}"`.
- **The grid's AI agent follows prop changes.** New `data`, columns,
  `semantics`, `locale` or a stricter `agentPolicy` after mount now reach the
  agent; before, it kept the values it was created with.

### Fixed

**Forms**

- **Form resets and react-hook-form stick on checkboxes, switches and
  radios.** `form.reset()`, `reset()` and `setValue()` are no longer undone on
  the next render, and groups reset to their default value.
- **Input and Textarea follow resets.** The counter, clear button and
  auto-resize height update after a form reset or a direct value write.
- **Radios sharing a name deselect properly,** and `disabled={false}` on one
  radio no longer re-enables a disabled group. `clearable` works with `<Radio>`
  children.
- **Mixed checkboxes keep their dash** when a parent keeps them indeterminate
  after a click.
- **Pasted codes keep every digit on native.** Pasting "123-456" into
  OtpInput fills all six cells.
- **Accordion headers let links work.** A link or button in a title,
  description or meta no longer toggles the section, and sections the browser
  opens for find-in-page stay in step.

**Dates and numbers**

- **Typing a date no longer reports half-finished dates.** The value changes
  on blur or Enter. Invalid text keeps its error, and the value stays what it
  was before typing.
- **Dates read back in every locale.** Persian and Arabic digits, words like
  "de" or "г.", CJK dates and local AM/PM words parse, and months and years are
  always Gregorian to match the grid (Persian and Thai showed the wrong
  calendar).
- **Zoned ISO values keep their day.** `"2026-03-10T23:00:00Z"` is 10 March in
  every time zone. Years before 1000 work.
- **Percent fields are typed as they are shown.** Typing 45 in a percent
  NumberInput means 45%, not 4,500%.
- **NumberInput refuses what isn't a number.** "1e3" or "5-3" are no longer
  read as 13 or 53, a comma-only keypad works in en-US fields, and holding a
  stepper button at its limit no longer leaves a timer running.

**Overlays**

- **Toasts show above open dialogs, sheets and menus on native.** Toasts and
  tooltips render inside the top-most open overlay, so a modal no longer hides
  them.
- **Bottom sheets that can't be dismissed stay open on Android back.**
  `dismissible={false}` also blocks the back button, and a new optional
  `onBack` lets you handle back yourself.
- **Submenu arrow keys move focus once.** Keys pressed in a web submenu no
  longer also move focus in the parent menu.
- **Native menu ticks update inside submenus,** and Android back steps out one
  submenu level before closing.
- **Close reasons are reported correctly.** Android back on a bottom-sheet
  Modal follows `closeOnEscape`, and Popover and Menu report `escape` for
  Escape on the web and Android back on native.
- **Modals and dialogs respect Escape guards in Chrome.**
  `closeOnEscape={false}`, `dismissible={false}` and `onBeforeClose` hold, and
  a dialog the browser closes anyway still settles its promise.
- **Focus no longer gets lost.** One Escape closes a tooltip without also
  closing the dialog under it, focus returns to the trigger after a run of
  queued dialogs, and closing a toast no longer pauses the other toasts
  indefinitely.
- **A nested `AgentSurface` hands the page tool back cleanly.** The newest
  surface's `onCall` is used, and unmounting it restores the previous one.

**Combobox and file uploads**

- **File uploads use refreshed tokens.** `headers`, `params` and `fieldNames`
  are read when each chunk is sent, so a token refreshed mid-upload is used for
  the next chunk instead of failing with 401.
- **A throwing callback no longer fails the upload.** Errors thrown from
  `onFileSuccess`, `onFileError` or `onUploadComplete` are reported separately
  and leave the file's status alone. Callbacks stop once the uploader unmounts.
- **Unknown file sizes on React Native.** When a picker gives no size, the
  file skips size limits and shows an indeterminate bar instead of jumping to
  100%. A failed pick goes to the new `onPickError`. `accept="*/*"` accepts
  every file. The README now says type and size checks must be repeated on the
  server.
- **Combobox keyboard and screen reader fixes.** Enter that confirms Chinese,
  Japanese or Korean input no longer selects an option, a non-searchable list
  announces the active option, and `disabled` blocks `ref.open()` and
  select-all.
- **Combobox loads the next page after a new search,** and highlights are no
  longer misplaced in labels like "İstanbul".

**Data grid**

- **Row ids like `constructor` or `__proto__` work.** Selection, pending
  edits and edit errors no longer read or write the object prototype.
- **An older async cell save no longer clears or fails a newer one,** and a
  denied clipboard no longer causes an unhandled promise rejection.

**Display and mobile**

- **Avatars recover when the image URL changes,** including in recycled list
  rows.
- **BottomNavigation fits five tabs on small phones.** Labels truncate
  instead of overflowing on 360dp screens.
- **SpeedDial opens when controlled** (`open={true}`) and repositions on
  rotation.
- **Breadcrumb structured data no longer crashes on bad links.**
- **Progress never reports a value above its max,** and `aria-valuemax`
  reports the corrected max.
- **Screen readers hear urgent alerts and capped badges.** On iOS, danger and
  warning Alerts are spoken when they appear. Native Badge's "more than 99" is
  read, and translatable with the new `localeText.moreThan`.
- **Larger touch targets and steadier taps.** Breadcrumb crumbs have 44dp tap
  targets, a fast double tap on an async Button fires once, and SearchBar's
  Cancel no longer truncates and slides correctly right-to-left.

### Changed

- **Smoother native animations.** Fab extend/collapse, Accordion panels, the
  Tabs indicator and the SegmentedControl thumb now animate on the UI thread,
  so they no longer stutter while scrolling. An extended Fab no longer appears
  too narrow and then jumps.
- **Fewer re-renders.**
  - An inline `theme` or `icons` on `KitProvider` no longer rebuilds styles
    every render.
  - Reduce Motion is read through one shared listener, and closed sheets don't
    listen to the keyboard.
  - Native Tabs measurements no longer re-render every tab, and switching
    BottomNavigation tabs re-renders only the two involved.
  - Native Accordion panels mount on first open (new optional `keepMounted`).
- **Smoother data grid scrolling.** Rows and the header no longer re-render
  when only the visible row range changes, and inline `classNames`/`localeText`
  objects no longer re-render every cell.
- **Faster everywhere else.** Web popovers reposition at most once per frame
  while scrolling. Calendar day cells are memoised and format once per month.
  Combobox caches its lowercased search text. Uploader thumbnails load lazily,
  and toasts re-render less while pausing and swiping.
- **Server-mode grid search is debounced.** `onQueryChange` fires 300 ms after
  the last keystroke (new `searchDebounceMs`; `0` restores the old behaviour).
  Sorting, filtering and paging still report immediately.
- **Toast queue is capped with `maxQueue`.** At most 20 toasts wait beyond
  `limit` by default; the oldest are dropped.
- **Counters count what `maxLength` counts.** With a limit set, emoji count as
  their UTF-16 length, so the counter reads full exactly when typing stops.
- **Better mobile keyboards for negative numbers.** NumberInput fields that can
  go below zero get a keyboard with a minus key on iOS.

### Upgrading

Behaviour that changes for existing code:

- **Typed dates update on blur or Enter,** not on every keystroke.
- **Server-mode grid search waits 300 ms.** Pass `searchDebounceMs={0}` to
  keep the old timing.
- **Separators are read by position.** With a de-DE keypad in an en-US field,
  "1.5" reads as 1.5, not 15.
- **Currencies written in letters need `currency`.** A NumberInput only
  accepts a sign like "zł" or "CHF" when `currency` is passed.

## 2.9.1

React Native edition (beta). No web changes.

### Added

- **Swap Kit's built-in icons for your icon pack.** `KitProvider` takes an
  `icons` prop: render functions for `chevron` (with a direction), `close`,
  `check`, `search`, `eye`, `eyeOff`, `calendar`, `plus`, `minus`, `upload`,
  `pause`, `play` and `retry`. Missing keys keep Kit's drawn marks, and a nested
  `KitProvider` merges over the outer one. Works with `@expo/vector-icons`,
  `lucide-react-native` or anything that renders a React element. `shared` is
  now 1.7.0.
- **Agent skill:** the `gbs-native` skill gains references for NativeWind and
  Uniwind, Expo Router (Kit's BottomNavigation as the tab bar, native tabs), and
  icons.

### Fixed

- **Stat values never wrap mid-number.** A figure such as ₹12,40,000 stays on
  one line and shrinks to fit a narrow tile.
- **SegmentedControl's thumb is visible in dark mode.** It was darker than its
  track; it is now lifted towards the text colour, as on iOS.

## 2.9.0

### Added

**React Native edition (beta, may break).** The components now run on iOS and
Android as well as the web, from the same source.

- **Layout.** Each cross-platform component keeps a `native/` view beside its
  web `react/` one. Both share `core/`, so a fix there is a fix on both.
- **Mobile-only components** live in `source/native/`: AppBar,
  BottomNavigation, Fab and SpeedDial, BottomSheet, List and ListItem,
  SearchBar, SegmentedControl.
- **Pure JavaScript**, with no native modules and no dependencies. It runs in
  Expo Go, in development builds and in bare React Native (New Architecture,
  RN 0.83 or later).
- **Theming.** `shared/native` adds `KitProvider` (theme, light and dark,
  safe-area insets, an overlay host) and tokens that mirror `--gbs-*`.
- **Not on native yet:** DataGrid.
- **Releases:** the `native` npm tag points at the same release as `latest`, so `npx @grampro/kit@native` and `npx @grampro/kit` install the same version. The native edition stays beta inside it.

**`add` installs for React Native.**

- **Detection.** `npx @grampro/kit@native add Button` detects React Native from
  `react-native` or `expo` in `package.json`. `--platform native|web`
  overrides it.
- **What a native install copies:** `core/`, `native/` and `hooks/`, with the
  native entry written as `index.ts`, and a native subset of `shared/`. It
  never copies `react/`, `styles.css` or the rest of `shared/react`.
- **Theme file.** It writes `gbs.theme.ts` in place of `gbs.css`.
- **Unchanged protections.** Edit protection, `doctor` and the install
  manifests work as before. The manifests now record the platform.
- **Mixing is refused.** A folder keeps to one platform; `--force` switches it.
- **`list`** shows where each component runs.
- **MCP.** Every component tool takes an optional `platform`.
  - `get_guidance` serves the native skill's references.
  - `get_example` returns native usage from them.
  - `validate_usage` flags web-only props (`className`, `classNames`,
    `onClick`, …) on native components.
- **`skill` installs the React Native skill (`gbs-native`)** in a React Native
  project. `--platform` overrides that, and `--platform both` installs both
  skills for a monorepo. Each skill has its own `AGENTS.md` block, and
  installing one never touches the other.

**`shared` 1.6.0: `graphemes(text)`**, which splits text into the characters a
person sees.

### Fixed

**Weeks start on the right day without `Intl.Locale` week data.** That covers
Hermes (React Native) and Firefox. Before, both started every calendar on
Monday, which is wrong for India and the US (Sunday) and Egypt (Saturday).
`weekStartFromTag()` reads the CLDR 46 first-day table and is checked against
`Intl.Locale` for every region.

**Character counts and avatar initials are right without `Intl.Segmenter`.**
Hermes on Android lacks it. A close fallback keeps emoji families, flags,
combining accents and Indic conjuncts as one character each.

### Changed

**A web install no longer copies a component's `native/` view or
`shared/native`.** Those files import `react-native`, which a web project does
not have.

## 2.8.0

### Added

**`DateTimePicker`: a date and a time of day in one field.** The calendar picks
the day; a time row under it sets the hour, the minute and, with
`showSeconds`, the second. Each is a spin button the arrow keys step, typing
works, and on a 12-hour clock there is an AM/PM switch. The clock follows the
locale — 2:30 PM in `en-US`, 14:30 in `en-GB` — unless `hourCycle` says
otherwise. `minuteStep` sets how far the minute moves, `defaultTime` the time a
picked day receives, and a Now button sets the current moment.

```tsx
<DateTimePicker label="Meeting" value={at} onChange={setAt}
  min="2026-03-15T09:00" minuteStep={15} defaultTime="09:00" />
```

The value is wall-clock time: `onChange` gives a `Date` in local time, nothing
chooses or converts a time zone, and `name` posts `yyyy-mm-ddTHH:mm`, the shape a
native `datetime-local` input posts. `min` and `max` are moments rather than
days. Typed entry reads the locale's date order followed by a time —
`15/03/2026 14:30`, `Mar 15, 2026, 2:30 PM` — and ISO everywhere. It lives in
the `date-picker` folder beside DatePicker and DateRangePicker, on the same
engine and stylesheet; the new time helpers (`parseDateTime`, `formatDateTime`,
`toISODateTime` and the rest) are exported from its `core`.

Inside an `<AgentSurface>` it registers as a new field kind, `dateTime`: an
agent sends local `yyyy-mm-ddTHH:mm`, bounds are checked to the minute, and a
value with a zone or offset is refused rather than converted. `shared/` is
1.5.0.

### Fixed

**`add` accepts any name a component exports.** `npx @grampro/kit add
DateRangePicker`, `add Select` and `add MultiSelect` failed, because the
installer only knew folder names (DatePicker, Combobox). It now reads the
passports' exports, as the MCP server always has — which also means
`install_component` no longer fails when an agent asks for a component by the
name it actually wants.

## 2.7.4

### Fixed

**`passport --check` called every component stale in a project without
`@types/react`.** Without React's type definitions the inherited props —
`disabled`, `form`, `aria-*` — cannot be resolved, so the passport built in the
project lacked them and never matched the one the component shipped with. The
message then said to regenerate, and regenerating would have replaced complete
passports with hollow ones. `doctor` read the same hollow contracts.

A project without them now gets the exact `@types/react` and `@types/react-dom`
the kit generates with, fetched once and cached like TypeScript, so a
regenerated passport is byte-for-byte the shipped one. When they cannot be had
(offline, nothing cached), `--check` still fails on a changed component — the
source hash needs no types — and reports an unchanged one as not verified
rather than stale, and `passport` refuses to write.

**`passport --check` could also call a component stale over the order of a
union.** An enum's `typeText` was TypeScript's own, which lists a union's
members in the order the checker happened to create them — and that depends on
what else is in the program. A project with three components installed printed
`'single' | 'multiple'` where the kit, with all 27, printed `'multiple' |
'single'`. `typeText` is now written from the sorted values, and `--check`
compares in that form, so passports shipped before 2.7.4 do not read as stale
either. Each of the 27 components, installed alone, now checks clean.

### Playground

The demo shell's accent text — the version pill and the "Developer demo"
eyebrow — was 4.1:1 on white and 3.6:1 on the pill, below WCAG AA; it is now
5.9:1 and 5.2:1. The pill and footer said "2.0.0-beta"; they show the
library's version. The end-to-end tests waited for a tab, not for the
lazy-loaded demo inside it, so they could check — and axe could audit — the
loading skeleton; they now wait for the demo, and a warm-up pass compiles every
demo before the parallel run, which on a cold dev server stalled for a minute.

## 2.7.3

### Added

**`<AgentSurface>`: a page that describes itself to a browser agent.** Wrap a
page in it and every form field and data grid inside registers itself — what
it holds, what it accepts, which operations it supports — from its own props,
as it is rendered now. In a browser with WebMCP one tool, `operate_page`, is
registered: `describe` returns that live manifest, `operate` sends intents to
one component by id. No tool definitions are written and none can drift from
the UI, because each description is the component's own.

```tsx
<AgentSurface>
  <Input label="Name" maxLength={80} />
  <Select label="Team" options={teams} />
  <DatePicker label="Due date" min="2026-01-01" max="2026-12-31" />
  <DataGrid aria-label="Customers" data={rows} columns={columns} />
</AgentSurface>
```

Every action goes through the targeted component's own validator, with the
guarantees a single component already had: no repair, no retry, confirmation
before anything irreversible, refusals named by the layer that made them. The
surface adds addressing, not a second way in. Password, hidden and file inputs
are never offered. `useAgentSurface()` hands the same surface to an
application that runs its own agent loop, so it works without WebMCP too.

Input, Textarea, NumberInput, Checkbox, Switch, RadioGroup, Select,
MultiSelect, DatePicker, DateRangePicker and DataGrid join. A component outside
a surface pays for one `useContext`; the surface itself is about 7 KB gzip, in
an application that renders it. The browser test drives the real components
through the tool and checks the page's own state, not the DOM.

### Fixed

**An agent's write to a Checkbox or Switch reported success and changed
nothing.** The field runtime set `checked` and dispatched `change`, but React
hears a checkbox through `click`, so a controlled box flipped in the DOM while
the application's state — and `onCheckedChange` — never moved. Checkable
fields are now clicked when they are not already in the asked state, which is
what a person does. Found by the new browser test; unit tests could not see it.

**A NumberInput written by an agent depended on the field's locale.** The
number was written into the element as text, so `1.5` became `"1.5"`, which a
`de-DE` field reads as fifteen. Inside a surface a NumberInput is now written
as a number through its own commit path, with its `min`, `max` and snapping.

**A RadioGroup could not be driven as a group.** Its ref is not a group
element, so a field agent could reach at most one radio. Inside a surface it
is one choice among its options.

**`shared/` could stay behind after an update.** The installer compared
versions only, and 2.7.0 changed `shared/` without changing its version, so a
project that already had shared 1.3.0 kept the old files. It now compares the
files as well, and `shared/` is 1.4.0.

**`passport` on TypeScript 7 needed a manual step.** 2.7.2 fell back to a
TypeScript 6 installed under an alias, and asked for one otherwise.
It now works on any TypeScript, or none, with no setup. The project's
TypeScript is used when it has the compiler API; otherwise the exact version
the kit is built with (6.0.3) is fetched once and cached per user. The fetch
goes through the user's own npm, installs one pinned version with install
scripts disabled, is verified before use, and is moved into the cache only
once complete; nothing in the project changes. `GRAMPRO_KIT_OFFLINE=1` turns
it off, and then `doctor` falls back to file-level changes and says why.
Bundling TypeScript instead would have added 24 MB to every `npx` run, and a
second, simpler extractor would have disagreed with the first.

**`passport --check` failed for every component in a project, edited or not.**
The source hash was labelled with paths as they sit in the project
(`src/component-lib/…`) rather than as they sit in the kit, and each passport
was stamped with the project's own version, so no regenerated passport ever
matched the one a component shipped with. Both now use the kit's terms — the
labels through one shared function, the version from the install record — so
an untouched component passes, an edited one is reported, and the hint names
`npx @grampro/kit passport` rather than this repository's npm script.

### Changed

**The interactive picker fits any terminal, and no longer jumps.** It cleared
the screen on every key and printed all 27 components, so it needed a
full-screen terminal and flickered as you moved. It now redraws only its own
lines, shows a scrolling window that fits the terminal, and clips every line to
its width. Type to search — by name, group or purpose — space to select,
ctrl+a for everything shown, enter to install, esc or ctrl+c to cancel, which
the old one ignored. Each row shows the component's group and whether it is
already installed; the line below shows what the component is for, from its
passport. `npx @grampro/kit add` with no names now opens it in a terminal, as
`-i` does. The install log is in colour when it goes to a terminal, and plain
when piped or when `NO_COLOR` is set. The MCP server's `install_component`,
which reads that log, runs it with colour off and strips any escape codes, so a
host that sets `FORCE_COLOR` cannot hide a refused install from the agent.

**The skill, `get_guidance` and llms.txt know about `<AgentSurface>`**: the
forms and data-grid references say when to use it, and the install reference
says an agent must always name components rather than open the picker.

**A DataGrid builds its agent only when something will use it** — the `ai`
prop, as before, or now an `<AgentSurface>` around it. A grid outside a
surface and without `ai` is unchanged.

## 2.7.2

### Fixed

**`add` overwrote components you had edited, and said it had succeeded.**
Components are copied into your project so that you can change them, but
running `add` on one that was already installed replaced the whole folder
unconditionally. It printed "installed successfully" and the edits were gone.
The same happened through the MCP server: `install_component` runs `add`, so an
agent asked to "install Button" in a project with a customised Button
discarded the customisation.

Now every install records what it wrote — a hash of each file and a copy of
the component's contract, in `.install-manifest.json` beside the component —
and `add` checks that record first. An untouched component is updated. An
edited one is left in place: `add` lists the files that changed, prints how to
see more, and exits 1, while the other components in the same command still
install. Only `--force` replaces an edited component. `shared/` has worked this
way since it was introduced; components never did.

Components installed before this release have no record. An untouched one is
recognised from its passport's `sourceHash` — recomputed over your copy with
the labels the kit hashed it with, which a test holds to the shipped value for
all 27 — and is updated normally. One that differs from this version cannot be
told apart from an older untouched copy, so it is kept, not guessed at.

**`install_component` told an agent nothing when it was refused.** The
installer explains a refusal on stderr, and the tool only returned stdout — so
the agent got "Install failed" followed by stylesheet instructions. It now
returns what was installed, what was kept and why, and advice not to force it.

**`passport` crashed in any project on TypeScript 7.** TypeScript 7 is a
native rewrite whose npm package does not expose the compiler API passports
are generated with, and it is what `npm i -D typescript` installs today. The
command failed with `Cannot read properties of undefined (reading
'ReactJSX')`. It now checks for the API rather than for the package, falls
back to a TypeScript 6 installed under an alias, and otherwise says exactly
that, with the one-line fix.

**`validate_usage` invented props from inside expressions.** Attribute names
were matched anywhere in a tag, so `title={ok ? first : second}` reported
`first` and `second` as unknown props. The tag scanner now reads names only at
the top level, outside braces and quotes. It is shared with `doctor`, and stays
linear on hostile input.

### Added

**`npx @grampro/kit doctor`** — what you changed in your copies, what the new
version changes, and which call sites in your code an update would break.

It compares three versions of each component: the one you installed, your copy
now, and the one the CLI carries. It compares them as contracts — props,
accepted values, handlers, exports, agent operations — because a text diff of
`Button.tsx` shows which lines moved, not that `variant` stopped accepting
`"ghost"`. Edits from both sides to the same value set are merged rather than
called a conflict; a conflict is an incompatible pair, such as you removing a
prop that upstream changed. Then it scans your source and names the call sites
that pass something the replacement would not accept.

It never writes. `--json` gives the same report to agents and CI. The agent
skill now tells agents to run it, and never to retry `add` with `--force` on
someone else's edits. A new docs page, *Updating components*, covers all of it.

## 2.7.1

### Security

**get_guidance could read any .md file on disk.** It appended `.md` to a
caller-supplied `topic` and joined it onto the references folder with no
traversal guard, so `topic = "../../../../CHANGELOG"` returned the repo
CHANGELOG and the same trick reached any `.md` file the server process could
open. Found by a VAPT pass driving the tool with traversal payloads. The
server runs with your own authority, so it is a confused-deputy hole rather
than privilege escalation — but a tool that advertises nine fixed topics
should not become a file-exfiltration primitive for a prompt-injected agent.
It now refuses any `topic` that is not one of the shipped guidance names, with
a resolved-prefix check behind the allowlist. A regression test drives the
same payloads.

**Affected: 2.4.4 through 2.7.0** — every release that has shipped the MCP
server. Each was checked by running the same payload against its published
tarball. 2.4.3 and earlier have no MCP server and are not affected. A project
that installed the package locally needs `npm i -D @grampro/kit@latest`. One
configured with `npx -y @grampro/kit mcp` may keep running a cached copy; check
with `npx -y @grampro/kit --version`, and if it is not 2.7.1, run
`npx -y @grampro/kit@2.7.1 mcp` once to replace it.

## 2.7.0

### Added

**A design read from a URL now names its components.** An instance built
from a library is the most valuable thing a design can contain — it says
"this is a Button" instead of leaving an agent to infer it from a layer
name and a fill. The URL route recorded `instanceOf: "1:234"`, an opaque
id nothing could be done with, and discarded the maps that name it, which
Figma sends in the same response.

It resolves them now, preferring the component set's name over the
variant's: a variant is called `Size=md, Variant=primary` and its set is
called `Button`, and Button is what the agent is going to write. An
instance whose master is not in the response keeps its id rather than
guessing.

**Every component now says what it is for.** A passport had two halves: the
derived one, generated from the TypeScript, and the authored one — `purpose`,
`intentDomains`, `accessibility`, `composition`, `safeMutations`. The generator
emits empty shells for the authored half because none of it is in the types,
and only Button and DataGrid had ever been filled in. The other 25 are written
now.

`safeMutations` is the one an agent acts on: which props it may change without
altering behaviour, and which it may not, with the reason. An agent restyling a
FileUploader should be free to change `size` and `preview` and nowhere near
`endpoint`, `headers` or `transport` — that component is the one where a wrong
prop sends someone's data somewhere. `get_component` now returns all of it;
until this release it served `purpose` and dropped the rest, so the authored
half reached nobody.

Where no value in the schema's `intentDomains` enum honestly describes a
component, the list is left empty rather than filled for symmetry. Nine of them
are presentational, and a wrong routing hint is worse than none.

**A field runtime, so nine components are agent-operable instead of one.**
`setValue`, `clear`, `focus`, and `open`/`close` for the two that have
something to disclose, on Input, Textarea, NumberInput, Checkbox, Switch,
RadioGroup, Combobox and DatePicker.

The grid earned a runtime of its own because its operations are a language:
filter, sort, pin, paginate, export. A field has one verb, so the verb lives in
`shared/core/agent` once rather than eight times, and each component supplies
only a contract built from its own props. The same five layers rule on it —
schema, reference, coercion, policy, plausibility — so a write to a read-only
field is refused by name, an option that does not exist comes back with the
nearest one that does, and a number outside `min`/`max` is told which bound it
crossed rather than being silently clamped.

The open question was whether the executor abstraction generalised. A grid is
driven through an imperative API and a field is not, and the architecture notes
had flagged that as unproven. It holds: Combobox and DatePicker are driven
through their handles, the other six through the element their ref already
returns, and nothing above the executor knows which. `setValue` joins
`ComboboxHandle` and `DatePickerHandle` as a public method; the six that expose
the DOM element needed no API change at all, because the technique
`Input.clear()` has always used — the prototype setter plus a real event — is
the same write with a value in it.

`useFieldAgent` binds a contract to a ref. No component grew a prop for this.

**The authored passports had no schema of their own.** A `passport.manual.json`
pointed at `passport-v1.schema.json`, which describes the *merged* passport —
so an editor validating one reported all eight generated fields as missing
(`passportVersion`, `identity`, `source`, `props`, `events`, `slots`, `states`,
`coverage`), and `additionalProperties: false` made errors of the four keys only
an overlay has: `component`, `propNotes`, `notImplemented`, `$operationsNote`.

It was wrong on the two files that had it before and merely quiet; at
twenty-seven it is the thing that teaches people to ignore squiggles.
`schema/passport-overlay-v1.schema.json` describes what an overlay may
actually contain, referencing the merged schema for the fields they share so
the two cannot drift. A test holds every overlay to it, which also catches a
mistyped key — previously a silent no-op, since the merge only reads the names
it knows.

### Security

**A failed JSON parse quoted the file back.** V8 puts the first ten or so
characters of its input into the error it throws, so pointing `designFile` at
something that was not JSON returned a slice of it:

    That is not JSON: Unexpected token 's', "sk-proj-RE"... is not valid JSON

Ten bytes is not an extraction, but it is enough to confirm that a path
exists and what kind of file sits there, and an agent can be pointed at paths
in a loop. The server runs with your own authority and the agent could read
the file directly, so this was hygiene rather than a hole — and it cost
nothing to close. The three parse sites in `figma.cjs`, `design.cjs` and
`install.cjs` now name the file and say what was expected, without quoting
any of it.

**The package no longer installs a build toolchain.**
`@grampro/headless-helpers` declared `rollup`, its plugins and `typescript`
as runtime dependencies, so installing the kit pulled a compiler and a
bundler into `node_modules` and carried their advisories — an arbitrary file
write in Rollup and two ReDoS in picomatch, none of which any of this code
runs. Requiring `^1.0.22`, which moved them to devDependencies, removes 84
packages from a clean install and leaves the package at zero advisories.

**Mermaid rendered with sanitisation off.** The diagram component ran with
`securityLevel: "loose"`, which permits HTML in labels and click handlers,
and its output goes through `dangerouslySetInnerHTML`. Nothing was
exploitable: the only diagram text comes from our own MDX at build time, and
in fact no page renders one. But the two together are a trap for whoever
first renders a diagram from anything else, so it is `"strict"` now.

### Changed

**The docs lead with the URL route.** Pasting a Figma link is one step;
the plugin route is five, and every one is a place to stop. The reason it
was necessary for designs built from a component library is now gone, so
the page says plainly: use the URL for a screen, and the plugin when you
want a whole product in one pass, or have no token, or are rate limited.

**`figma_frame` describes the URL route first.** Its own description still
said `designFile` was "the one to use for a whole screen", which was true
only while the URL route could not resolve component names. An agent reads
that description before it picks a route, so it was steering towards the long
way round. It now leads with the URL and keeps the file export for what the
file export is actually better at: a whole product in one pass, or no usable
token. The `llms.txt` preamble said nothing about the URL route at all, and
now says it is the shortest path from a design to a screen.

**The components are out of beta.** Only the MCP server still carries the
label, and it carries it in both places that matter: the docs page and the
`figma_frame` tool description an agent reads.

The one that was doing damage was in the agent skill, which is always in an
agent's context. It said **"Always pass `--beta`"** and explained that without
it you get the 1.x set. That had inverted: `--beta` became a no-op that prints
a deprecation notice, 2.x is what `add` installs, and `--legacy` is what
reaches 1.x. An agent following the skill was passing a dead flag and being
told the opposite of what the CLI does. The flag table now documents
`--legacy` instead, and says plainly that the 1.x set is unmaintained.

Also gone from the CLI's own output ("Redesigned beta components" when a name
does not match), the `llms.txt` preamble, which told every model that read the
site that the components were beta and their APIs might change, and the README
and architecture notes. `--beta` is still accepted, because scripts use it.

### Fixed

**Headings on the translated pages had meaningless ids.** The slugger kept
only `[a-z0-9\s-]`, which leaves a Malayalam heading with nothing but its
spaces — so every heading fell through to `section` or to the `-` its spaces
became, and then took its id from the duplicate counter:

    id="-"  id="--1"  id="--2"  id="-structured-data"  id="section-2"

That counter is positional, so adding a heading renumbered every anchor below
it: no link to one could be relied on, and four prop-table links on
`ml/breadcrumb` and `ml/button` pointed at the English anchors and had never
resolved. The class keeps letters, digits and combining marks in any script
now, so those headings slug to their own text. `\p{M}` matters as much as
`\p{L}` here: Malayalam vowel signs are combining marks, and dropping them
mangles the text rather than emptying it. Every ASCII heading slugs to the
same string as before, so no existing anchor moved.

`pnpm check:anchors` in `docs-site` now checks every in-site fragment against
the headings its target page actually offers, because a dead anchor does not
404 — the page loads and ignores it.

## 2.6.3

### Fixed

**The text LLMs read was teaching a deprecated command.** `llms.txt` has a
hand-written preamble, so it lagged behind the CLI: it told every model
that reached the site to run `npx @grampro/kit -a <Component>`, a spelling
the CLI itself marks "Deprecated. Use: add". It now says `add`, and names
the Figma plugin, the whole-design export and `designFile`, none of which
it mentioned.

**The plugin's install link was invisible to every LLM.** It is rendered by
a component, and the Markdown conversion passed that through verbatim — so
`llms-full.txt` and every `.md` page carried a dangling `<FigmaPlugin />`
tag where the URL should have been, and the plugin's address appeared
nowhere a model could read it. The conversion emits a Markdown link now,
and the URL lives in one place so the button and the converter cannot
disagree about it.

**The Figma plugin's listing is in review**, which Figma is quoting at a
few weeks. Every place that links it now says so and gives the interim
path: clone the repository and import `figma-plugin/manifest.json` through
**Plugins → Development → Import plugin from manifest...** in the desktop
app. The build is committed, so there is nothing to compile.

**Six links in the docs went nowhere.** `datagrid.mdx` and
`fileuploader.mdx` pointed at `#column-options`, `#grid-api-ref`,
`#server-side-pagination`, `#upload-protocol`, `#custom-transport` and
`#server-implementation` as same-page anchors. Those sections moved to
child pages when the docs were split and the links were never updated, so
they had been doing nothing since. They point at the child pages now.

### Changed

**Every command is listed in one place.** `list` and `passport` appeared
in no user-facing documentation at all, and the rest were scattered across
three pages, so there was nowhere to look to find out what the CLI does.
The README now carries the lot in a table.

## 2.6.2

### Changed

**The agent skill now knows the MCP server exists.** It described the
component library and never mentioned the server, so an agent holding both
had nothing to tell it which to trust. The skill is a summary; the server
answers from passports generated from the source, so where they differ the
server is right and the skill is stale — and it now says so, along with
calling `get_component` before writing a component and `validate_usage`
before reporting back.

The only previous mention of "MCP" in the skill was WebMCP, the DataGrid's
browser-agent surface, which is a different thing entirely.

**Neither needs the other, and the docs now say so.** The server carries
its own copy of the guidance inside the package, so `get_guidance` answers
in a project with no `.gbs/` folder at all. What they do together is the
useful part: the skill is always in an agent's context and the server is
not, so the skill is what tells an agent to ask and the server is what it
asks.

The two pages now read in the order they are used — Theming, Agent skill,
MCP server.

## 2.6.1

### Changed

**A screen costs about half what it did to read.** Measured on a real
purchase-orders design: 42.9 KB to 23.9 KB, roughly 13,300 tokens to
7,400.

Eight table rows exported as eight sibling subtrees of identical shape
whose text differed — 48% of that screen was the same row said seven
more times. The first is now given in full, because the agent builds from
its shape, and the rest become `repeatedText`: one array of strings per
row, which is closer to what a DataGrid's `data` prop wants than the
subtrees were.

Runs are matched on structure rather than appearance. Keyed on style, the
rows never matched at all: a striped table alternates its background, so
every consecutive pair looked like a different shape and nothing
collapsed. Where the fills do vary across a run they come back as
`repeatedFills`, which is how the striping and the per-status badge
colours stay legible.

Only runs of three or more collapse, and only where there is depth to
save: two of a thing is a pair, not a list, and a row of labels has
nothing inside it worth folding.

### Fixed

**`depth` is honoured on the plugin and file routes.** The tool has always
offered it — "Lower it if the payload is large" — and only ever applied
it to a design fetched from a URL. A caller who read the schema and
lowered it to cut a large payload got the large payload back. The same
screen at `depth: 3` is now 3.5 KB, and what was dropped says so rather
than going quiet.

**Selecting several frames exports several screens.** It used to produce
one pseudo-frame called "3 selected nodes" holding all of them, which
`design` then wrote as a single file under that name — a folder whose
whole point is one file per screen, with one file for three. The screens
were in there, but nothing said where one ended and the next began.

A selection of several frames now produces the same shape the whole-file
export does, so the split, the index and `figma_frame` treat them
identically. One frame selected is still one screen.

This is also the scoping the all-screens command lacks: a file with forty
frames in it need not be exported entire to build two of them. Select the
screens you want and export those.


## 2.6.0

### Added

**A whole Figma design, exported once and built screen by screen.**

In Figma, **Grampro Kit → Export all screens for an agent** walks every page
and takes each top-level frame. Then:

```bash
npx @grampro/kit design ./design.json
```

```text
Wrote 3 screen(s) to design/
  purchase-orders.json         Purchase orders (Product) — 22 nodes
  suppliers.json               Suppliers (Product) — 16 nodes
  settings.json                Settings (Admin) — 12 nodes
  index.json                   the plan: every screen, shared theme
```

The accuracy is in the theme rather than the convenience. Derived one
frame at a time it disagrees with itself — a screen that is mostly white
names a different background from one that is mostly grey — and the agent
then themes each page differently. Read across every screen, once, it is
well founded.

`index.json` is the plan: every screen with its size, node count and the
regions whose names repeat, plus that shared theme. It is the cheap place
to be wrong. A design drawn without the component library names nothing
directly, so every component is inferred, and a guess that `Action` is a
Card rather than a Button costs one sentence there and five screens of
rework later.

**`figma_frame` reads a file.** Pass `designFile` with a path instead of
`design` with the JSON. A chat input caps at around fifty thousand
characters and a whole screen passes that; and a pasted export sits in the
conversation twice, once as the argument and again inside the tool call,
where a file appears only in the answer.

**Every prop the library declares now carries a description.** 117 did
not, and the passports are what an agent reads instead of the source, so
an undescribed prop is one it guesses at. `DataGrid`'s `columns` and
`data` had none at all. See 2.5.0's notes — this is that work, reaching
npm for the first time.

### Changed

**The Figma export costs a third of what it did.** The copy button takes
minified JSON: `JSON.parse` cannot tell the difference, and indentation
was most of the payload. Three fields that said nothing went with it —
`radius: 0` on every square frame, `padding: [0,0,0,0]` on every frame
without padding, and `align`/`justify` restating Figma's own defaults —
along with the child frame Figma wraps around every icon, whose entire
content was the word "Vector" when the frame's name (`search`, `plus`)
was the whole signal.

**It also says more about what it exports.** Node size and stroke colour
are now included, because most designs are not built from the kit's Figma
library and an agent has to infer every component from what it can see. A
36px pill with a label is a button; the same shape at 200px is a card. A
white box with a border is a secondary button; without one it is a
surface. Neither was visible before.

### Fixed

**The design system generator laid out over itself.** Variant grids were
placed by column count without measuring whether the row fitted, so 14 of
38 component sets overflowed the card holding them — Alert reached 2444px
inside a 1320px section.

**Text that was told a width kept its own.** Figma creates a text node
auto-width, and setting it to fill is quietly ignored, so 23 layers across
the file measured themselves from their own characters. NumberInput's
value layer, created empty and filled in later by a component property,
wrapped one glyph per line.

**Alert's coloured edge did not match its card**, being sized before the
card had any content and never clipped to its rounded corners. Toast drew
the same edge with the same fault.

**The uploader thumbnails and the dialog's intent badge rendered at full
saturation**, which also hid the icon drawn on them in the same colour.

**The plugin's name displayed as mojibake** in Figma's menu, and its
build was never committed despite its README saying so, so a clone could
not run it.

## 2.5.0

### Added

**Every prop this library declares now carries a description.**

117 did not, and the passports are what an agent reads instead of the
source, so an undescribed prop is one it has to guess at. The worst of them
were not obscure: `DataGrid`'s `columns` and `data` had no description at
all, and `label`, `error`, `description` and `onChange` were bare on
Checkbox, Switch and RadioGroup.

Where reading the code turned up something a type cannot say, that is in
the description now:

- `onCellEdit` fires only when the value actually changed, and returning a
  promise makes the edit optimistic - the cell reverts and shows the
  rejection's message if it fails, so reject with the reason you want read.
- `CheckboxGroup`'s values accumulate in the order they were checked, not
  the order the options are declared, so sort before comparing selections.
- `Checkbox.onCheckedChange` never fires with `"indeterminate"`.
- `FileUploader` treats name, size and last-modified time as a file's
  identity when rejecting duplicates.
- `NumberInput`'s `min` and `max` apply on blur rather than per keystroke,
  unless `clampBehavior` says otherwise.
- `DatePicker.onChange` always hands back a `Date` at local midnight, even
  though `value` accepts a string or a number.
**The Figma token belongs to your operating system now, not to a file in
your repository.**

```bash
npx @grampro/kit secret set figma
```

It prompts with the echo off and stores the token where the platform keeps
credentials: the Data Protection API on Windows, the keychain on macOS, the
Secret Service on Linux. Anywhere else it falls back to a 0600 file in your
config directory and says so rather than implying otherwise. The value is
never passed as an argument, because arguments land in shell history and in
every process listing on the machine; pipe it instead if you need to script
it.

`secret list` shows what is stored, masked, and names the backend. `secret
remove figma` deletes it.

The old `.env` route still works, so upgrading breaks nothing, but reading
from one now prints a note telling you to move it. A credential sitting in a
working tree is one `git add -A` away from being published, which is the
whole reason for the change.

**`mcp install` writes the configuration for you.**

```bash
npx @grampro/kit mcp install            # every agent it knows
npx @grampro/kit mcp install --for codex
```

Claude Code, Codex and Cursor each take the same stdio server and differ
only in where the configuration lives and what format it is in. This writes
`.mcp.json`, `.codex/config.toml` and `.cursor/mcp.json` respectively,
merging into whatever is already there and leaving other servers alone.

It is worth preferring over editing those files by hand, which is how this
goes wrong: PowerShell's `Out-File -Encoding utf8` adds a byte-order mark,
and every JSON parser then rejects the file with an error naming the first
character and explaining nothing. This writes UTF-8 without a BOM and with
LF endings, and strips a BOM from a file that already has one.

It writes to the project root — the nearest folder above you with a `.git`
or a `package.json` — and prints which one it chose. An agent reads these
files from the folder it has open, so running the command from a
subdirectory would have written somewhere nothing ever looks while still
reporting success.

It also now says what has to happen next, because writing the file is not
the same as loading the server. A `.mcp.json` server is project-scoped and
Claude Code asks before trusting one, so it sits at `Pending approval` until
you agree; and the configuration is read when a session starts, so an editor
window that was already open sees nothing until it reloads. Installing at
user scope — `claude mcp add -s user grampro -- npx -y @grampro/kit mcp` —
skips both, at the cost of not being shareable through a commit.

### Changed

**Reading a Figma design no longer downloads the whole file.**

Figma charges for file reads by the size of the response, and the frame
listing was fetching the entire document — 710 KB on the file this was
tested against — to answer a question about one screen. Two of those in a
row is what earns a 429, and the lockout is long: a `Retry-After` of 395274
was observed on a single token.

The listing now uses `depth=1`, which returns the document's outline rather
than its contents, and the chosen frame is fetched by id. A URL that already
carries a `node-id` — what Figma copies when you right-click a frame — goes
straight there in one call. Responses are still held for five minutes, so
the usual list-then-read flow costs one outline and one frame.

If a token is already rate limited, the Figma plugin export route still
works; it reads the scene graph from inside Figma and never calls the API.

**The MCP server starts in about the time an empty Node process takes.**

An agent spawns the server once per session, and it was loading the CLI's
own dependencies first — `fs-extra` and `yargs`, roughly 70ms, and of no use
to a JSON-RPC loop. The `mcp` command is now routed before they load.

The passports are also indexed on the first question rather than re-read
from disk for each one.

### Fixed

**`Select`'s `closeOnSelect` was documented backwards, in both directions.**
Its description read "Keep the list open after choosing. Default false."
while the code defaults it to `true` and closing is what the prop does. An
agent reading that passport would have had both the behaviour and the
default inverted - the failure mode that makes a wrong description worse
than a missing one. MultiSelect's was already right.

**Description coverage was measured against a denominator nobody could
move.** It counted every prop, including the HTML and ARIA attributes that
arrive through `extends ButtonHTMLAttributes` - 390 of the 507 undescribed
props were those. So Button sat at 31% with its entire own API documented
bar one prop, and eleven components stayed under the 40% threshold with
nothing left to write. A gate that cannot be satisfied by doing the work it
asks for gets ignored.

It now measures the props the library authors, excluding inherited
attributes and the handful whose meaning is library-wide (`className`,
`style`, `ref` and friends) rather than restating them 27 times. On that
measure the library is at 87% and the weakest component at 75%, so the
threshold moves from 40 to 75 - a floor rather than an aspiration.
**The rate-limit message no longer promises that waiting a minute will
help.** It said to try again shortly, which is wrong for a cost-based limit
whose window runs to tens of minutes or longer. It now passes Figma's own
`Retry-After` through as given, without asserting a unit — the value has
been seen in a range where seconds and milliseconds differ by three orders
of magnitude — and points at the plugin route, which cannot be rate limited.

## 2.4.4

### Added

**An MCP server, so an agent can ask about a component instead of recalling
it.**

```bash
npx @grampro/kit mcp
```

Seven tools: `list_components`, `get_component`, `get_example`,
`get_guidance`, `figma_frame`, `install_component` and `validate_usage`. The
catalogue is 280 KB of passports and a page needs two or three components,
which is the argument for answering on demand rather than pasting a document
into the prompt.

`validate_usage` is the one that earns its place. A page written from
passports alone compiled on the first attempt apart from a single prop the
model had remembered from elsewhere — every type, union value and handler
signature the passports carried came out right. So the remaining failure
mode is invention, and that is what this checks.

No dependencies: MCP is newline-delimited JSON-RPC over stdio, and a server
shipped inside a library every consumer installs should not drag an SDK
along with it.

Marked beta — the tools work and are tested, but their names and shapes may
change.

## 2.4.3

### Fixed

**`passport --check` reported every component as stale on a machine whose
line endings differed from the one that generated the passport.**

A passport records a hash of the source it was derived from, and that hash
was taken over the file bytes exactly as they sat on disk. A checkout on
Windows holds CRLF and one on Linux holds LF, so the same unchanged file
produced two different hashes, and the check announced that all 27
components had drifted when nothing had changed at all.

It now normalises line endings before hashing, so the hash describes the
content rather than the checkout. If you have been seeing

```
passport stale - source changed since the passport was generated
```

on components you never touched, this is why, and it stops.

Running `npm run passport` once after upgrading rewrites the hashes in your
own copies.

## 2.4.2

### Fixed

**Your own class now beats a component's variant.**

Restyling a variant used to fail silently. A rule like

```css
.btn-brand { --bt-fill: #7c3aed; }
```

worked on a plain button and was ignored the moment anyone wrote
`variant="outline"`, because the shipped rule named two things
(`.bt-root[data-variant="outline"]`) where yours named one, and the browser
prefers the more specific selector. No error, nothing in devtools -- the
colour simply did not apply.

Selectors that carry an option you chose -- `variant`, `size`, `orientation`,
`appearance`, `placement` and the rest -- are now written so they add no
weight of their own. One class from you is enough, on any variant, in any
setup:

```tsx
<Button variant="outline" className="btn-brand">Save</Button>
```

**State deliberately still wins.** Disabled, invalid, selected, loading and
the other runtime states keep their weight, because a brand colour has no
business painting over a disabled control. To restyle a state, name the
state: `.btn-brand[data-disabled] { ... }`.

215 selectors across 26 stylesheets. Verified by capturing the computed
styles of 3,716 elements across every demo in light and dark before and
after: the only differences were opacity on the shimmer and spinner, which
differ between two runs of the same build because they are mid-animation.
Nothing else moved.

Nothing in your code needs to change. If you had already worked around this
with a more specific selector, that still wins.

## 2.4.1

### Fixed

**The stylesheet import printed after an install is now one you can paste.**

2.4.0 could put the components under `src/`, and printed the path to the
barrel from the project root -- which is correct from nowhere in particular.
In a Next.js app it read:

```css
@import "./src/component-lib/gbs.css" layer(components);
```

while the file to edit was `src/app/globals.css`, two directories away. You
had to work out the `../` yourself.

The installer now finds your global stylesheet in the usual places
(`src/app/globals.css`, `app/globals.css`, `src/styles/globals.css`,
`src/index.css` and friends), names it, and writes the path from there:

```
Add this to src/app/globals.css:

  @import "tailwindcss";
  @import "../component-lib/gbs.css" layer(components);
```

Where no stylesheet is found it falls back to the path from the project root,
as before. The header inside the generated `gbs.css` follows the same rule.

Nothing about the installed components changed; this is the installer's
output only.

## 2.4.0

The first release published as **`@grampro/kit`**. `gbs-add-block` keeps
working for now and installs the same components, but new work happens here.

### The package has a new name

```bash
npx @grampro/kit add DataGrid
```

`npx gbs-add-block` still resolves, and the `gbs-add-block` binary is still
installed, so existing scripts keep running. Both will stay for a few
releases before the old name is deprecated.

### Commands read as commands

`add`, `list`, `skill` and `passport` are verbs now:

```bash
npx @grampro/kit add Button DataGrid
npx @grampro/kit list
npx @grampro/kit skill --for claude
npx @grampro/kit passport --check
```

The old flag spellings (`-a Button`, `-skill`, `-passport`) still work and
print the new spelling once. `--legacy` reaches the 1.x component set, which
is where `--beta` went: it used to opt *in* to the current components, and
there is nothing left to opt into.

### You choose where components land

The destination was fixed at `component-lib/` in the directory you ran the
command from, which put it beside `src/` rather than inside it for most
projects. Now:

- `--dest <path>` puts them wherever you want.
- Failing that, an install already in the project wins, so a second `add`
  lands beside the first. That is how a custom `--dest` is remembered; no
  config file is written into your project.
- Failing that, a project with a `src/` folder gets `src/component-lib/`,
  and everything else keeps `component-lib/` at the root.

Nothing moves on its own: if you already have `component-lib/`, that is
still where components go.

The stylesheet import printed after an install now names the path the files
actually landed at, relative to your project root.

### Fixed

- `add Button --dest app/ui` tried to install a component called `app/ui`.
  A flag's value was being read as a component name; the same was true of
  `--for`.

### Internal

The library source moved from `source/beta-components` to
`source/components`, and the 1.x set from `source/components` to
`source/legacy-components`. This changes nothing for installed components —
the files you receive and their import paths are identical — but every
`passport.json` has a new `sourceHash`, because that hash covers
repo-relative paths.

## 2.3.0

Published as a minor, but **it contains one breaking change to styling**. Read
the upgrade note below before updating.

### Breaking: component CSS is no longer in a cascade layer

Component rules used to live in `@layer gbs`, and 2.1.0 asked Tailwind v4
projects to add `@layer gbs, utilities;` to their global CSS. Both are gone.

A cascade layer loses to *any* unlayered stylesheet regardless of specificity,
and Tailwind v3's preflight and Bootstrap's Reboot are both unlayered. Measured
on 2.2.0: under Tailwind v3 the components rendered with `border: 0` and
`padding-left: 0`; under Bootstrap every button was square. No host-side
declaration could fix either, because nothing layered can outrank unlayered CSS.

Component CSS now ships unlayered and wins on ordinary specificity, so Tailwind
v3, Bootstrap and framework-free projects work with no setup at all.

**What to change:**

- Delete any `@layer gbs, utilities;` (or similar) line you added for 2.1.0.
- Import the generated barrel instead of individual stylesheets:
  `@import "./component-lib/gbs.css";`
- **Tailwind v4 only** — import it after the framework and into its components
  layer, or utilities stop overriding component rules:
  ```css
  @import "tailwindcss";
  @import "./component-lib/gbs.css" layer(components);
  ```

The installer detects which line you need and prints it.

### Added

- **`<DataGrid ai />`** — a natural-language input above the grid, driven by an
  adapter the application supplies through `<GramproAIProvider>`. No model is
  bundled, downloaded or named, and with no provider the prop renders nothing.
- **WebMCP** — `registerGridTool(agent)` exposes one tool, `operate_grid`, to a
  browser agent. Its schema is generated from the live grid. Needs no model.
- **Generated stylesheet barrel** — the CLI writes `component-lib/gbs.css` on
  every install, so the import list stays correct as you add components.
- **Thin scrollbars** across every scrolling surface, themeable from `:root`
  via `--gbs-scrollbar-width`, `--gbs-scrollbar-thumb`,
  `--gbs-scrollbar-thumb-hover` and `--gbs-scrollbar-track`. Add
  `class="gbs-scroll"` to your own scroll areas to match. Scroll containers the
  kit does not own are left alone.

### Security

- Pinned `dompurify` to `^3.4.16` via `overrides`, clearing two DOM XSS
  advisories reachable through `@grampro/headless-helpers → jspdf`. The 2.0 beta
  components never used that chain. `npm audit` is now clean.
- Removed the `path` dependency. `require("path")` resolves to Node's built-in,
  so the npm package was inert — a deprecated userland shim sitting in the
  dependency tree for no reason.

### Documentation

- Documented what leaves the page with a remote AI adapter: the runtime contract
  carries real values from low-cardinality columns. Mark personal columns
  `semantics: { email: { pii: true } }` — a PII column is denied *and* never
  summarised — or pass `stats: false`. Note that `policy.denyFilter` governs what
  may be *done* with a column, not whether it may be *described*.
- Corrected the agent skill's install instructions, which still told agents to
  import each stylesheet individually with no `layer()`.

### Packaging

- Test files are no longer published (35 files, 233 KB). They were filtered out
  at install time anyway.
- Added `repository`, `homepage` and `bugs` metadata.
