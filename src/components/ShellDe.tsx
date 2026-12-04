import { de as texts } from '../i18n/de.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellDe(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
