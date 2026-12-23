# 4. A theme may bring its own layout

A theme could change the names, colours, logo and overview picture, but every theme kept the same row of tabs. A side
rail with its own pages needs more than a stylesheet: parts of the page have to move. A second page file would do it,
but ADR 0002 keeps one look because two pages drift apart.

We decide that a theme may carry three optional files: `page.css`, `page.js` and `heading.ttf`. The one page loads
them last. `page.js` moves the page's own parts into the theme's layout and may draw pages from the data the page
already reads. It adds no route that changes anything and keeps no second copy of a control: a button it draws presses
the page's own. A theme without these files gets empty ones, so the other themes do not change.

The cost is that `page.js` leans on the page's element ids and functions, so a change to the page can break a theme's
layout. A browser test opens every page of the shipped layout in both languages and at phone and desktop widths, and
fails on any script error.
