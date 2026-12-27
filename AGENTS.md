# Domico — instructions for an agent working in a consuming repository

This file ships inside `@ekdotico/domico`. If you are an AI agent editing a
repository that depends on this package, these are the rules that govern
anything you write which renders — every `.css`, `.module.css`, `.tsx`, and
every SVG or font decision.

Read it before your first styling edit, not after.

From a consuming repository this file is at:

```
node_modules/@ekdotico/domico/AGENTS.md
```

and the two documents it sends you to are:

```
node_modules/@ekdotico/domico/docs/design-tokens.md    the token catalogue
node_modules/@ekdotico/domico/docs/visual-ruleset.md   the eighteen rules, with the failures behind them
```

**Read the copy in `node_modules`, never a copy in the repository you are
editing.** If the repository has its own token catalogue or its own restatement
of these rules, that file is a fork and it is wrong to trust it — see rule 15
below, which exists because this exact thing happened in three repositories at
once.

## Why this ships in the package rather than in each repository

Because every previous arrangement drifted. Three applications migrated onto
this package; not one updated its own written account of the design system
afterwards. The written accounts then told agents to read deleted files, cite
guards that never existed, and default to the architecture that had just been
replaced. The most likely "corrective" action an agent could take was to undo
the correct code.

A document that travels with the version of the package it describes cannot
drift from it. That is the whole design. It is also why you must not copy this
file into the repository you are working on: a copy is a snapshot, and a
snapshot is the defect.

## The four hard rules

**1 — Read the catalogue before writing a style.** `docs/design-tokens.md` is
the authoritative list of every custom property that exists, with when-to-use
and when-not-to-use notes. Values live in `@ekdotico/domico/tokens.css`,
imported once per application.

**2 — Tokens only, for every design property.** Colour, type, spacing, radius,
shadow, and motion come from custom properties. Never a literal.

```css
/* wrong */                      /* right */
color: #5a4a7a;                  color: var(--accent);
border-radius: 10px;             border-radius: var(--radius-lg);
font-size: 15px;                 font-size: var(--fs-base);
transition: 140ms ease;          transition: var(--dur-fast) var(--ease-crisp);
```

A `px` font size is a defect on its own terms: the scale is `rem` so that a
reader who raised their browser font size scales the whole interface with it.

Type that grows with the viewport takes a fluid token: `--fs-display` for a
page's display heading (a marketing hero's title) and `--fs-lede` for the
paragraph under it, and `--fs-title` for a site's name on its title page. The
text of a document a person writes or reads, in the editor and the reader view,
takes `--fs-writing`, its title size `--fs-writing-title` and its three heading
sizes, `--fs-writing-h1` to `--fs-writing-h3`; every other long-form text stays
at `--fs-md`.
Never write a `clamp()` for a font size in an application. A size the tokens
above do not cover is a new fluid token, proposed under rule 4.

**3 — Never declare a token in an application.** A custom property defined in
an app stylesheet shadows the package in one theme and not the others, so it
resolves correctly in the palette you tested and silently wrongly in the other
seven. There are eight. The one exception is the three chrome dimensions,
`--sidebar-w`, `--topbar-h` and `--table-sticky-offset`, which an application
re-declares on `:root` and nothing else (see the catalogue). A property the
package documents as an optional hook, which no palette defines and which has
no value to shadow, is set as the README says: `--ekd-editor-placeholder-offset`
on the editor, for a prompt that starts after a control, and
`--ekd-margin-gutter` on an ancestor of the text column, for margin notes that
stand in a gutter, `--ekd-text-scale` and `--ekd-leading-scale` on the editor or
an ancestor, for the reader's own setting for the size and the leading of a
document's text (each is 1 unset), and `--ekd-sheet-margin` on the sheet or an
ancestor, for the room at its end edge where notes stand. The `--ekd-table-*`
properties are the package's own, written by each table block for its lines,
and so is `--ekd-rise`, the distance a floating toolbar and an option list
rise or drop as they come in, which the stylesheet sets for itself, and so are
`--ekd-origin-x` and `--ekd-origin-sign`, the two offsets of a dialog's entry,
which the stylesheet sets and the dialog writes itself when it is given an
`origin`, and so are `--ekd-area-line`, the line of a ruled or numbered text
area, and `--ekd-area-rows`, its least height in lines, which the component
writes, and so is `--ekd-logo-size`, which `Logo` writes from its `size`. An
application never sets one of them. A table's lines are chosen with
`data-frame`, `data-line-style` and `data-borders`, which the editor writes. A
table's states are attributes too, and the editor writes them and the package
draws them: `data-table-current` on the figure of the table that has the
cursor, or on the element that holds it (its caption included), `data-row-resize`
on the `tr` whose border is under the pointer or dragged, with
`data-row-resizing` on the root for the drag, `data-caption-empty` on a caption
with no text, and, on an image block, the crop marks follow `data-node-selected`,
focus and `data-state="uploading"`. An application writes none of the rules for
them. It never sets an `--ekd-table-*` property and never declares on a selector
that names a class the package draws: `check:discipline` refuses both in an
application's stylesheets, and does not see a class of the application's own on
the package's element, which is the same override.

**4 — Stop and recommend; do not improvise.** If a change cannot be made with
the tokens that exist: stop, name the closest existing token, and recommend
exactly one of — extend an existing pattern, reimplement with a different
documented one, or add a token with a one-paragraph proposal (name, value in all
eight palettes, when to use, when not to, tokens considered). **Then wait.** A
token is added to this package, by proposal, and released before an application
can consume it. That is slower on purpose. Most design-system damage arrives as
a small fix that improvised one value.

## The ten things an agent breaks first

Each of these has been broken at least once, in real code, by someone who had
read the rules. They are listed because knowing the rule has not been enough.

**Auto is the absence of `data-mode`, not a value of it.** `:not([data-mode])`
is what arms the `prefers-color-scheme` block, and what stops a dark operating
system from overriding an explicit Light choice. Writing `data-mode="auto"`
breaks both directions at once.

**Never write a fallback into `var()`.** `var(--sp-12, 4rem)` is a second source
of truth with nothing keeping it honest, and it is worse than it looks: `var()`
reaches its fallback only when the property is **unset**, and the token layer
sets all of them. So a stale fallback never renders — it is a false statement
about the design system that no pixel is able to contradict, waiting to become
true the day a token is renamed. Reference the token alone. Font stacks belong
in the token definition, where they are authored once.

**Greek glyphs never come from `--font-serif`.** Crimson Pro publishes no Greek
subset, so Greek set in the serif does not fail loudly — it falls through to
whatever the operating system substitutes, which is a different face on macOS,
Windows, and Linux. Use `--font-sans`; Commissioner ships Greek, as does Fira
Code. This binds Greek in prose, in headings, and in any product-name
derivation. It is not licence to mix roles elsewhere. One exception, by the
owner's decision of 3 December 2026: `--font-serif` names Gentium Book Plus
after Crimson Pro, for Greek. An application that sets a writer's text loads it
(README, "Consuming the package"), and Greek in that text then comes from the
serif in one known face. The package does not limit it to a writer's text: the
application does, by where it loads the companion and what it sets in the
serif. Everything else in this rule stands, the sans route for headings and
interface included, and where the companion is not loaded the rule is as it was.

**Reduced motion is a flat `transition: none` prohibition, not a `0.01ms`
duration ceiling.** The ceiling is the common idiom and it is wrong here: it
sets how long a transition takes but does not stop an animation already running,
so a blinking caret freezes at whatever opacity the frame caught. **Nothing may
gate an unmount on `transitionend`** — under the prohibition it never fires, so
the element is stranded on screen, for exactly the readers least able to work
around it. Keep the surface mounted and toggle a class.

**Never transition `visibility` with a duration.** `visibility` is a discrete
property: under a transition it does not interpolate, it flips when the easing
output passes 0.5 — roughly 15ms into a 220ms `--ease-soft` transition, inside
the first frame. Anything that runs on open, `focus()` above all, runs while the
element still computes `visibility: hidden`, and is silently ignored. Use
`visibility 0s linear var(--dur-base)` closing and `visibility 0s linear 0s`
opening.

**No coloured edge stripe, by any mechanism.** The prohibition is on the
pattern, not on the property: a 3px tinted `::before` evades the letter of a ban
written about `border-left` while being precisely what the ban exists to
prevent. A card that needs to signal tone gets a full hairline and a background
wash. That includes a callout in a document: the prototype draws one with a
line in the tone's colour beside the text, and Domico does not. A chosen or
current row, menu item or option is the same: Domico's frame and wash, on every
side (the owner's decision of 3 December 2026). An underline under the label of
a control in a row of controls (the active tab, the pressed toggle) is not an
edge stripe: it is inset from both ends and marks a control's state, not a row,
a card or a list item. The toolbar's bar comes from the owner's answers of 3
December 2026 on the shared controls (`v4-shared-controls`, option a, which
brings the prototype's pressed toggle) and on motion (`v4-motion`, option a,
which makes it appear and not draw in). A resize handle on a border (a column's
line, a row's line along its foot) is not an edge stripe either: it is the
border under the pointer that can be dragged, drawn only while it can be, and
it marks no row's state.

**Contrast is owed by all eight palettes, not the default one.** A check that
samples the default theme, or only the light modes, will report one failure
where three exist. And never differentiate text by transparency on a saturated
field — composite an opacity onto an accent and it fails in every palette at
once. Differentiate by size and weight.

**Case is authored, never applied.** `text-transform` is the one design property
that overwrites copy: it changes what the string says, not merely how it looks,
and it does so in a layer no copy guard reads. The Expression Guidelines require
sentence case for every label and heading, universally, and give `"PROVENANCE
RECORD"` as the counter-example — which is precisely what `uppercase` produces
from a correctly authored string. All three values are refused; the property has
no compliant value here. A label is already carried by size, weight, tracking,
and a receding foreground. Small caps are not the escape route: no house family
ships `smcp`, so the browser scales capitals and you have traded a copy defect
for rule 5's typographic one. A capitals value of `font-variant-caps`, of
`font-variant` or of `font` is refused in an application's stylesheets for the
same reason: it sets the case from a stylesheet. (The package keeps its own `.smallcaps`
role, `type.css`, for the day a family carries the glyphs; `check:styles` names
that one rule as the exception.)

**A component used twice comes from the package.** Every shared component with
styles of its own ships a stylesheet entry, so an application imports only the
CSS for what it renders, and two more ride on entries it already takes:
`SkipLink` on the reset, `StickyTableHead` on the table. Reimplementing one
locally is a defect, not a shortcut — and that includes the appearance control,
which is one shared component and not three, and the skip link, which the three
applications once wrote three different ways. It includes the chrome, too: the
passcode page is `AccessGate`, the mobile drawer `NavDrawer`, the rows inside it
`NavTree`, the quick find `CommandDialog`, the heading rail
`OnThisPage`, and the intro `OpeningSequence`. Each takes its copy from you and
imports no router, so pass the route as `closeKey` or `rescanKey` rather than
writing a wrapper that reads it. `ekdotico-check discipline` reports a local
copy under the name it had before, not only under the package's.

**`role="img"` prunes everything inside it from the accessibility tree.** A
diagram wrapped in that role reaches a screen reader as its `aria-label` and
nothing else — twelve diagrams across five pages once arrived as the single word
`Diagram`, because no call site passed a title. Put the text alternative on the
wrapper, through `aria-label` and `aria-describedby`, and author it in the fence
with Mermaid's own `accTitle:` and `accDescr:` so it travels with the diagram.
Never put `tabIndex` on a non-operable role: keep the pan surface a
`role="group"` wrapping the `role="img"` stage.

## External links open in a new tab

Every link that leaves the site opens in a new tab: `http:` and `https:` to any
other origin, sister sites such as `docs.ekdoti.co` included, and `mailto:` and
`tel:`. The owner decided this on 2026-11-23, after an email link on
deree.ekdoti.co replaced the page it was on. Write all three parts every time:

```tsx
<a href="mailto:name@example.org" target="_blank" rel="noopener noreferrer">
  name@example.org<span className="sr-only"> (opens in a new tab)</span>
</a>
```

The `rel` stops the new page reaching back through `window.opener`. The hidden
text tells a screen-reader user the tab is about to change, which sighted users
learn from the browser (WCAG 3.2.5). On an icon-only link, say it in the
`aria-label` instead. Internal links (`/path`, `#anchor`) stay in the same tab
and go through `next/link`. A Markdown or MDX renderer applies the rule in its
`a` component, so prose authors never write it by hand.

## Labels above titles

Do not put a small label above a heading: no "The platform" over "One tab.
Every tool.", no site name over a page title. The owner decided this on
2026-11-19. A heading says what its section is, and a label above it says the
same thing twice in a smaller voice.

The pieces remain in the package and are not to be reached for by default:
the `.eyebrow` role in `type.css`, the `eyebrow` prop of `AccessGate`, and the
`.ekd-label` class of `editor.css`, which is for a running head and for a
table's head cells (those take it without a class, on their paragraph) and
never for a line above a heading. Use
one only where a heading cannot carry what the label says and you can state
why, and say so in the pull request. Do not write a local copy under another
name (`.section-eyebrow`, `.doc-eyebrow`) to get the same effect.

A heading that names a region of the interface is not such a label: "On this
page" above the heading rail stays, because it is the name of that navigation.

## The appearance control

One trigger, top right, disclosing the full optionset: `AppearanceMenu` from
`@ekdotico/domico/theme`, with `@ekdotico/domico/styles/appearance.css`.

It is a **disclosure**, not a menu and not a dialog. A reader picks a theme by
comparing it against the page, so the panel stays open through every activation
and never seals the page off behind a focus trap. Accordingly it takes no
`aria-modal` and no focus trap. The inverse holds for anything that *does*
claim `aria-modal="true"`: it owes a Tab cycle and an inert background, both,
every time. Claiming the role without keeping its promise is worse than not
claiming it. `useModalSurface` from `@ekdotico/domico/a11y` keeps both, with
Escape and the focus return, so a modal surface does not need its own.

Do not pass `label` or `triggerLabel`, and do not wrap it — an application
supplies placement and nothing else. Two instances on one page means two
elements claiming the same accessible name.

Where an application opens it from a control of its own, an item in its account
menu, it passes `open`, `onOpenChange` and `anchorRef` (the owner's answer on the
top bar, `v4-top-bar`), and the component draws only the panel: it is placed
under the anchor, and the application writes no `.appearance-*` rule, hides no
trigger and clicks none from a script, which is what the prototype did. It sets
`aria-expanded` and `aria-controls` (the panel's `id`) on the control that opens
it. There is still one instance on a page, and no second store of the choice.

## Key hints, tooltips, and the bars they keep clear of

A shortcut shown beside a control is the package's `Kbd`, in the control's
tooltip or its menu, and never a `<kbd>` of the application's own with a
rule on it. The chip is a picture and is hidden from a screen reader, so the
control it belongs to carries the shortcut too: `aria-keyshortcuts` with
`shortcutAria` from `@ekdotico/domico/a11y`, which names both platforms and
reads none, so it can be written during render, or `useShortcutAria` in a
component that renders in the browser, which writes the pair for the server and
the platform's own once hydrated (on Windows the first of the pair is the
Windows key, which does nothing). `shortcutLabel` reads the
platform and belongs to an effect or an event handler.

A tooltip, a menu's list, and a list at the text cursor, open on the side that
has room. An application that keeps a bar over its content (a top bar, a sticky
row, a status line) writes `data-page-bar` once on each, where the bar is drawn,
and every tooltip, menu and list reads it: no call names a bar, and the
application does not write a position, a `z-index` or a flip of its own. A
tooltip's box and an option list are drawn in the top layer in viewport
coordinates, and a menu's list is placed beside its button; a rule an
application writes on `.ekd-tooltip-content`, `.ekd-option-list` or
`.ekd-menu-list` is the override the discipline check refuses. A panel
that a toolbar opens is marked `data-toolbar-panel`, which takes its controls out of
the row's roving focus and is all the package asks of it.

## Rule 15, stated plainly, because it is the one that compounds

**Documentation that contradicts the code is a defect with a severity.** It
ranks above a wrong colour, because enforcement hooks feed these files to agents
on every edit, so a stale document does not merely mislead a reader — it
instructs a machine to reintroduce the fault.

Two obligations follow, and they are yours:

- When you change behaviour the documents describe, change the documents in the
  same commit. Not afterwards.
- When a document in the repository you are editing disagrees with this file,
  **this file is newer and the code is the authority.** Do not act on the local
  document. Report the contradiction.

## Verify, do not assert

The package ships its own guards and they run from a consuming repository:

```bash
pnpm exec ekdotico-check              # every guard a consumer can run, except decay
pnpm exec ekdotico-check discipline   # literals, var() fallbacks, Greek in the serif, local reimplementation
pnpm exec ekdotico-check --list       # the full set, and which one the bare command runs
```

The guards that audit your repository (`discipline`, `a11y`, `copy`, `styles`
and `decay`) default to the working directory; the rest, `contrast` and
`appearance` among them, check the package's own tokens and components, so a
pass there says nothing about colours you set. Run the bare command
before you report a styling or copy change as complete: it is derived from the
guard table, so it covers whatever this version ships rather than whatever a
document once listed. A passing guard is not proof of good design, but a failing
one is proof of a defect, and it is cheaper than a review.

`decay` is the exception and takes its own invocation. It reads instruction
documents, which do not change on most commits, so it belongs to a scheduled
audit rather than to every change.

Where a rule here says a value was measured, it was measured. Do the same:
read contrast off resolved colours in all eight palettes rather than reasoning
about them, and read styling off painted pixels rather than off serialised
markup — emitted SVG in particular retains presentation attributes that a
stylesheet overrides and that never render.
