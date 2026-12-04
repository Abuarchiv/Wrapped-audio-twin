import { nl as texts } from '../i18n/nl.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellNl(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
