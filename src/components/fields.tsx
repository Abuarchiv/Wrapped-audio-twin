// The form's building blocks. Fields look like rows on a Wrapped card: a small label, the value below it.
import type { InputHTMLAttributes, ReactNode } from 'react';
import { fieldId } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { useSite } from './app-context.ts';

export interface FieldBinding { path: TextPath; value: string; onChange(value: string): void }

export function FieldLabel({ text, optional }: { text: string; optional: boolean }) {
  const { t } = useSite();
  return <>{text}{optional && <> <span className="opt">({t.optional})</span></>}</>;
}

interface TextFieldProps extends FieldBinding {
  label: string;
  optional?: boolean;
  wide?: boolean;
  hint?: string;
  /** Digits only, e.g. an age or a count. */
  numeric?: boolean;
  input?: InputHTMLAttributes<HTMLInputElement>;
}
export function TextField({ path, value, onChange, label, optional = true, wide = false, hint, numeric = false, input }: TextFieldProps) {
  const id = fieldId(path);
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <input
        className="input" id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete="off" aria-describedby={hint ? `${id}-h` : undefined}
        {...(numeric ? { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 } : {})}
        {...input}
      />
      {hint && <span className="hint" id={`${id}-h`}>{hint}</span>}
    </div>
  );
}

interface SelectFieldProps extends FieldBinding {
  label: string;
  options: readonly (readonly [value: string, label: string])[];
  optional?: boolean;
  /** Text of the empty choice. */
  empty: string;
}
export function SelectField({ path, value, onChange, label, options, optional = true, empty }: SelectFieldProps) {
  const id = fieldId(path);
  return (
    <div className="field">
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <select className="input" id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}

export function AreaField({ path, value, onChange, label, placeholder }: FieldBinding & { label: string; placeholder: string }) {
  const id = fieldId(path);
  return (
    <div className="field wide">
      <label htmlFor={id}><FieldLabel text={label} optional /></label>
      <textarea className="input" id={id} data-k={path} rows={4} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function CheckField({ name, checked, onChange, children }: { name: string; checked: boolean; onChange(checked: boolean): void; children: ReactNode }) {
  return (
    <label className="check wide">
      <input type="checkbox" data-k={name} checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span>
    </label>
  );
}
