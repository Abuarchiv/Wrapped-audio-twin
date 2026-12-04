import { fr as texts } from '../i18n/fr.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellFr(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
