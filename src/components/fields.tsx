// The form's building blocks. Fields look like rows on a Wrapped card: a small label, the value below it.
import type { InputHTMLAttributes, ReactNode } from 'react';
import { fieldId } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import type { ScanMark } from '../client/draft.ts';
import { useSite } from './app-context.ts';

export interface FieldBinding {
  path: TextPath;
  value: string;
  onChange(value: string): void;
  /** Set while the value comes from a screenshot and has not been edited. */
  mark?: ScanMark | undefined;
}

// Read from a screenshot: a quiet mark. Hard to read: the field asks for a second look until it is edited.
const inputClass = (mark: ScanMark | undefined): string => (mark ? `input scan-${mark}` : 'input');
function ScanNote({ mark }: { mark: ScanMark | undefined }) {
  const { t } = useSite();
  return mark === 'check' ? <span className="hint scan-note">{t.scanCheck}</span> : null;
}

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
export function TextField({ path, value, onChange, mark, label, optional = true, wide = false, hint, numeric = false, input }: TextFieldProps) {
  const id = fieldId(path);
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <input
        className={inputClass(mark)} id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete="off" aria-describedby={hint ? `${id}-h` : undefined} aria-invalid={mark === 'check' || undefined}
        {...(numeric ? { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 } : {})}
        {...input}
      />
      {hint && <span className="hint" id={`${id}-h`}>{hint}</span>}
      <ScanNote mark={mark} />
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
export function SelectField({ path, value, onChange, mark, label, options, optional = true, empty }: SelectFieldProps) {
  const id = fieldId(path);
  return (
    <div className="field">
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <select className={inputClass(mark)} id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={mark === 'check' || undefined}>
        <option value="">{empty}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
      <ScanNote mark={mark} />
    </div>
  );
}

export function AreaField({ path, value, onChange, mark, label, placeholder, optional = true }: FieldBinding & { label: string; placeholder: string; optional?: boolean }) {
  const id = fieldId(path);
  return (
    <div className="field wide">
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <textarea className={inputClass(mark)} id={id} data-k={path} rows={4} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={mark === 'check' || undefined} />
      <ScanNote mark={mark} />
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
