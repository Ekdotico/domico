// Type test, run by `tsc -p tsconfig.json --noEmit` (part of `pnpm check`) and
// not part of the build. A `Listbox` submits nothing with a form, so the form
// attributes of its button are refused rather than taken and ignored.
import type { ListboxProps } from '../../src/components/Listbox.js';

const needed: ListboxProps = { label: 'Language', options: [], value: 'el', onChange: () => {} };

// What must still compile.
export const named: ListboxProps = { ...needed, id: 'language', title: 'Language', disabled: true, 'aria-label': 'Language' };

// @ts-expect-error — no form value is sent under any name.
export const byName: ListboxProps = { ...needed, name: 'language' };
// @ts-expect-error — nor joined to a form elsewhere.
export const byForm: ListboxProps = { ...needed, form: 'settings' };
// @ts-expect-error
export const action: ListboxProps = { ...needed, formAction: '/save' };
// @ts-expect-error
export const encType: ListboxProps = { ...needed, formEncType: 'multipart/form-data' };
// @ts-expect-error
export const method: ListboxProps = { ...needed, formMethod: 'post' };
// @ts-expect-error
export const noValidate: ListboxProps = { ...needed, formNoValidate: true };
// @ts-expect-error
export const target: ListboxProps = { ...needed, formTarget: '_blank' };
