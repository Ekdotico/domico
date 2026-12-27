---
'@ekdotico/domico': patch
---

`useModalSurface`, and so `NavDrawer`: a native modal dialog opened over the surface keeps its own Tab and Escape. Before, Tab stayed on the dialog's first stop in Chromium and Firefox, so its buttons could not be reached by keyboard, and one Escape also closed the drawer.
