import { tr as texts } from '../i18n/tr.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellTr(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
