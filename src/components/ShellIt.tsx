import { it as texts } from '../i18n/it.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellIt(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
