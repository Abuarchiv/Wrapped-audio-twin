import type { View } from './hash-route.ts';
import type { Messages } from '../i18n/index.ts';

/** What names a view in the tab, in history and in lists of windows: the views behind the "#" share one document. */
export function viewTitle(view: View, t: Messages): string {
  switch (view) {
    case 'add': return t.qPick;
    case 'key': return t.keyTitle;
    case 'pulse': return t.state.title;
    case 'peek': return t.peek.title;
    case 'you': return t.recTitle;
    case 'compare': case 'compare/card': return t.cmpTitle;
    case 'compare/taste': return t.tasteTitle;
    case 'imprint': return t.imprint;
    case 'privacy': return t.privacy;
    case 'edit': case 'card': return t.manage;
    // The tabs of a search are named as the tab bar names them: one view, one name.
    case 'people': case 'profile': return t.tabPeople;
    case 'messages': return t.tabMessages;
    case 'me': return t.tabTwin;
    case 'saved': return t.mine;
    case 'mail': return '';
  }
}
