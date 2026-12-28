'use client';

import type { HTMLAttributes, KeyboardEvent } from 'react';

/** How far one press of an arrow moves the table, in CSS pixels. */
const STEP = 40;

// WCAG 2.1.1. Safari 18 moves no scrolling box with the arrows, so this does,
// the same way in every browser. Left and right are what the reader sees, in
// either direction of writing.
function sideways(event: KeyboardEvent<HTMLDivElement>) {
  const box = event.currentTarget;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  // A control in a cell has its own use for them, and with Alt, Control, or
  // Command the browser has: "back" in several.
  if (event.target !== box || event.altKey || event.ctrlKey || event.metaKey) return;
  // With nothing to move, the key stays the page's.
  if (box.scrollWidth <= box.clientWidth) return;
  event.preventDefault();
  box.scrollLeft += event.key === 'ArrowLeft' ? -STEP : STEP;
}

/**
 * The wrapper of a `Table` with `scroll`. It is a client component of its own
 * so that `Table` carries no handler, and a server component can render it.
 */
export function TableScrollBox(props: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} onKeyDown={sideways} />;
}
