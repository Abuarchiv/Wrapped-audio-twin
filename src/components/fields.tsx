// The form's building blocks. Fields look like rows on a Wrapped card: a small label, the value below it.
import { useMemo } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { canonicalArtist, didYouMean, suggestArtists } from '../client/artists.ts';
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
  /** The last save was refused because of this field: it is marked invalid. */
  invalid?: boolean | undefined;
  /** Why, said right under the field, where the cursor lands, instead of under the buttons. */
  error?: string | undefined;
}

// Read from a screenshot: a quiet mark. Hard to read: the field asks for a second look until it is edited.
const inputClass = (mark: ScanMark | undefined): string => (mark ? `input scan-${mark}` : 'input');
function ScanNote({ mark }: { mark: ScanMark | undefined }) {
  const { t } = useSite();
  return mark === 'check' ? <span className="hint scan-note">{t.scanCheck}</span> : null;
}
/** The ids a field is described by: its hint, and the reason a save was refused, once there is one. */
const describedBy = (id: string, hint: boolean, error: string | undefined): string | undefined => [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined;
function FieldError({ id, error }: { id: string; error: string | undefined }) {
  return error ? <span className="error field-error" id={`${id}-e`}>{error}</span> : null;
}

/** `sr` is read after the visible words and not shown: for a label that alone does not name the field ("to"). */
export function FieldLabel({ text, optional, sr }: { text: string; optional: boolean; sr?: string }) {
  const { t } = useSite();
  return <>{text}{sr && <span className="sr"> – {sr}</span>}{optional && <> <span className="opt">({t.optional})</span></>}</>;
}

interface TextFieldProps extends FieldBinding {
  label: string;
  /** Words only a screen reader hears after the label. */
  srLabel?: string;
  optional?: boolean;
  wide?: boolean;
  hint?: string;
  /** Digits only, e.g. an age or a count. */
  numeric?: boolean;
  input?: InputHTMLAttributes<HTMLInputElement>;
}
export function TextField({ path, value, onChange, mark, invalid, error, label, srLabel, optional = true, wide = false, hint, numeric = false, input }: TextFieldProps) {
  const id = fieldId(path);
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}><FieldLabel text={label} optional={optional} {...(srLabel ? { sr: srLabel } : {})} /></label>
      <input
        className={inputClass(mark)} id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete="off" aria-describedby={describedBy(id, Boolean(hint), error)} aria-invalid={invalid || mark === 'check' || undefined}
        {...(numeric ? { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 } : {})}
        {...input}
      />
      <FieldError id={id} error={error} />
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
  /** One short line under the field: what the field wants. */
  hint?: string;
}
export function SelectField({ path, value, onChange, mark, invalid, error, label, options, optional = true, empty, hint }: SelectFieldProps) {
  const id = fieldId(path);
  return (
    <div className="field">
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <select className={inputClass(mark)} id={id} data-k={path} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || mark === 'check' || undefined} aria-describedby={describedBy(id, Boolean(hint), error)}>
        <option value="">{empty}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
      <FieldError id={id} error={error} />
      {hint && <span className="hint" id={`${id}-h`}>{hint}</span>}
      <ScanNote mark={mark} />
    </div>
  );
}

interface ArtistFieldProps extends FieldBinding {
  label: string;
  /** Words only a screen reader hears after the label. */
  srLabel?: string;
  /** The artists the site's cards name often enough to suggest. */
  known: readonly string[];
  /** The save was refused because of this field. */
  invalid?: boolean;
}
/**
 * An artist of the connection card. Both twins have to write the name alike, so the field suggests the spellings other
 * cards use, takes the listed spelling over once the person leaves the field (capitals, accents, "the"), and offers the
 * listed artist a slip of a letter away. A name nobody listed stays as typed: the list only helps.
 */
export function ArtistField({ path, value, onChange, label, srLabel, known, invalid }: ArtistFieldProps) {
  const { t } = useSite();
  const id = fieldId(path);
  const options = useMemo(() => suggestArtists(known, value), [known, value]);
  const mean = useMemo(() => didYouMean(known, value), [known, value]);
  return (
    <div className="field wide">
      <label htmlFor={id}><FieldLabel text={label} optional={false} {...(srLabel ? { sr: srLabel } : {})} /></label>
      <input
        className="input" id={id} data-k={path} value={value} list={`${id}-l`} autoComplete="off" autoCapitalize="words" spellCheck={false}
        aria-invalid={invalid || undefined} aria-describedby={mean ? `${id}-h` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => { const listed = canonicalArtist(known, value); if (listed !== value) onChange(listed); }}
      />
      <datalist id={`${id}-l`}>{options.map((name) => <option key={name} value={name} />)}</datalist>
      {mean && <button type="button" className="textlink did-mean" id={`${id}-h`} data-mean onClick={() => onChange(mean)}>{t.didMean(mean)}</button>}
    </div>
  );
}

export function AreaField({ path, value, onChange, mark, invalid, error, label, placeholder, optional = true }: FieldBinding & { label: string; placeholder: string; optional?: boolean }) {
  const id = fieldId(path);
  return (
    <div className="field wide">
      <label htmlFor={id}><FieldLabel text={label} optional={optional} /></label>
      <textarea className={inputClass(mark)} id={id} data-k={path} rows={4} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || mark === 'check' || undefined} aria-describedby={describedBy(id, false, error)} />
      <FieldError id={id} error={error} />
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
