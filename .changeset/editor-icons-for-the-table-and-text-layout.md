---
"@ekdotico/domico": minor
---

feat: thirty-four icons for the editor's table toolbar, text layout, find bar and top bar

`@ekdotico/domico/icons` gains thirty-four Tabler outline icons, copied verbatim and recorded in `scripts/icon-sources.json`, so an application takes them from Domico and not from a second icon set. The set was 48 icons and is 82.

- **Table:** `RowInsertTopIcon`, `RowInsertBottomIcon`, `ColumnInsertLeftIcon`, `ColumnInsertRightIcon`, `RowRemoveIcon`, `ColumnRemoveIcon`, `CellsMergeIcon`, `CellsSplitIcon`, `HeaderRowIcon`, `BorderAllIcon`, `BorderOuterIcon`, `BorderNoneIcon` and `RotateCcwIcon`.
- **Text layout and blocks:** `AlignLeftIcon`, `AlignCenterIcon`, `AlignRightIcon`, `AlignJustifyIcon`, `IndentDecreaseIcon`, `IndentIncreaseIcon`, `TextWrapIcon`, `BanIcon`, `AsteriskIcon`, `SeparatorHorizontalIcon`, `TableOfContentsIcon`, `CheckIcon`, `PanelRightCloseIcon` and `PanelRightOpenIcon`.
- **Find and replace:** `CaseSensitiveIcon`, `RegexIcon`, `ReplaceIcon`, `ChevronUpIcon` and `SlidersHorizontalIcon`.
- **Top bar:** `FilesIcon` and `LogOutIcon`.

Nothing existing changes. The geometry sits on the same 24-unit grid, at the same 1.5 stroke with round caps and joins, through the same `Icon` wrapper as the rest. `check:icons` holds each new icon to its Tabler original.
