import { pt as texts } from '../i18n/pt.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellPt(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
