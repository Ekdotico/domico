// `holdWidth` is the quiet button's alone: `tsc --noEmit` fails if the types stop saying so.
import { createElement as h } from 'react';
import { Button, ButtonLink } from '../../src/components/Button.js';

h(Button, { variant: 'quiet', holdWidth: false, pendingLabel: 'Signing out…', children: 'Sign out' });

// @ts-expect-error a bordered button draws its box at rest, and the box would be seen to change
h(Button, { variant: 'secondary', holdWidth: false, children: 'Save' });

// @ts-expect-error the default variant is bordered
h(Button, { holdWidth: false, children: 'Save' });

// @ts-expect-error a link has no pending label
h(ButtonLink, { variant: 'quiet', holdWidth: false, href: '/x', children: 'Open' });
