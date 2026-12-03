---
"@ekdotico/domico": minor
---

feat: thirty-six icons for the editor's table toolbar, text layout, find bar and top bar

`@ekdotico/domico/icons` gains thirty-six icons, so an application takes them from Domico and not from a second icon set. The set was 48 icons and is 84. Thirty-two are Tabler outline icons, copied verbatim and recorded in `scripts/icon-sources.json`. Four are drawn after Lucide, with its geometry unchanged and the set's stroke, where Tabler has no glyph: `WholeWordIcon`, `ReplaceAllIcon`, `TableCellsMergeIcon` and `TableCellsSplitIcon`. `THIRD-PARTY-NOTICES.md` carries Lucide's ISC licence for them.

- **Table:** `RowInsertTopIcon`, `RowInsertBottomIcon`, `ColumnInsertLeftIcon`, `ColumnInsertRightIcon`, `RowRemoveIcon`, `ColumnRemoveIcon`, `TableCellsMergeIcon`, `TableCellsSplitIcon`, `PanelTopIcon`, `BorderAllIcon`, `BorderOuterIcon`, `BorderNoneIcon` and `RotateCcwIcon`.
- **Text layout and blocks:** `AlignLeftIcon`, `AlignCenterIcon`, `AlignRightIcon`, `AlignJustifyIcon`, `IndentDecreaseIcon`, `IndentIncreaseIcon`, `TextWrapIcon`, `BanIcon`, `AsteriskIcon`, `PageBreakIcon`, `ListTreeIcon`, `CheckIcon`, `PanelRightCloseIcon` and `PanelRightOpenIcon`.
- **Find and replace:** `CaseSensitiveIcon`, `RegexIcon`, `ReplaceIcon`, `ReplaceAllIcon`, `WholeWordIcon`, `ChevronUpIcon` and `SlidersHorizontalIcon`.
- **Top bar:** `FilesIcon` and `LogOutIcon`.

Nothing existing changes. The geometry sits on the same 24-unit grid, at the same 1.5 stroke with round caps and joins, through the same `Icon` wrapper as the rest. `check:icons` holds each Tabler icon to its original, and now holds every icon, drawn or vendored, to shapes inside `<Icon {...props}>` with geometry attributes and nothing else.
