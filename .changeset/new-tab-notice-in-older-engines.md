---
'@ekdotico/domico': patch
---

Firefox 120 to 127 and Safari 17.0 to 17.3 are given the new-tab notice of a
link in a document again. They drop the alternative text of generated content,
and since 0.53.0 read no notice. In those versions only (`@supports not`), the
notice is on the link's `::before`, hidden as `.sr-only` hides it, and is read
before the link's words: "(opens in a new tab) the source". The arrow, the line
breaks and every current browser are unchanged. In Firefox of those versions an
edited link is likely to take one more arrow-key press at its start (seen with
them imitated in a current Firefox).
