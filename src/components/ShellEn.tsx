import { en as texts } from '../i18n/en.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellEn(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
