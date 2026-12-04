import { pl as texts } from '../i18n/pl.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellPl(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
