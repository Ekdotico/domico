---
'@ekdotico/domico': minor
---

`DateField`, a field for one calendar date, typed or picked from a month grid, in place of `<input type="date">`. It takes and gives the same ISO `YYYY-MM-DD` string, writes the date in words ("26 December 2026"), honours `min`, `max` and a form's reset, and submits inside a plain `<form>`. The calendar follows the Authoring Practices' date picker dialog, with the week starting on Monday.

Import it from `@ekdotico/domico/components`, with `@ekdotico/domico/styles/date-field.css` and `styles/form.css`. Two icons arrive with it, `CalendarIcon` and `ChevronRightIcon`.
