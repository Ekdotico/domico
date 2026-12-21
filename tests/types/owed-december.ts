// The options of the December slice: `tsc --noEmit` fails if the types stop saying what each one allows.
import { createElement as h } from 'react';
import { Button } from '../../src/components/Button.js';
import { TrashIcon } from '../../src/components/icons.js';
import { TextField } from '../../src/components/TextField.js';
import { PasswordField } from '../../src/components/PasswordField.js';
import { Toolbar, ToggleButton } from '../../src/components/Toolbar.js';
import { Checkbox, Switch } from '../../src/components/Choice.js';
import { TextArea } from '../../src/components/TextArea.js';
import { SyncStatus } from '../../src/components/SyncStatus.js';

h(Button, { variant: 'quiet', size: 'small', icon: TrashIcon, label: 'Merge', unavailable: true, keyHint: 'M' });

// A placeholder stands only where the label is hidden, and the name stays required.
h(TextField, { label: 'Find', labelHidden: true, compact: true, placeholder: 'Find in the text' });
// @ts-expect-error a visible label is the hint, a placeholder beside it is a second one
h(TextField, { label: 'Find', placeholder: 'Find in the text' });
// @ts-expect-error a field with its label hidden still needs the name
h(TextField, { labelHidden: true, placeholder: 'Find in the text' });
// @ts-expect-error a password box takes no placeholder
h(PasswordField, { label: 'Password', labelHidden: true, placeholder: 'Password' });

h(Toolbar, { label: 'Table', categories: [], narrow: true, children: null });

h(ToggleButton, { label: 'Bold', pressed: true, onClick: () => {}, children: null });
h(ToggleButton, { label: 'Match case', pressed: null, onClick: () => {}, children: null });
// @ts-expect-error the state is still a thing the application must say, even if it says nothing
h(ToggleButton, { label: 'Bold', onClick: () => {}, children: null });

h(Checkbox, { name: 'x', label: 'Whole word', row: true });

h(SyncStatus, { state: 'synced', label: 'Saved', short: 'Saved', compact: true });

h(Switch, { label: 'Focus on the line', checked: true, onChange: () => {} });
// @ts-expect-error a switch is found by its name, and its name is seen
h(Switch, { label: 'Focus on the line', labelHidden: true });
// @ts-expect-error a switch is always a valid answer
h(Switch, { label: 'Focus on the line', error: 'No' });
// @ts-expect-error the role is the switch's own
h(Switch, { label: 'Focus on the line', role: 'checkbox' });

h(TextArea, { label: 'Alt text', maxLength: 125 });
