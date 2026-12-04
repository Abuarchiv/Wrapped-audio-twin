import { es as texts } from '../i18n/es.ts';
import { Shell } from './Shell.tsx';
import type { ShellProps } from './Shell.tsx';

export default function ShellEs(props: Omit<ShellProps, 't'>) {
  return <Shell {...props} t={texts} />;
}
