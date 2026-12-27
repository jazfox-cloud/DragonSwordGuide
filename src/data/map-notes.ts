import { update110 } from './sources';

// Map effects only. An announcement can identify a landmark without validating its pin.
export const notesReviewed = '2026-12-26';
export const patch120 = 'https://steamcommunity.com/games/4570720/announcements/detail/671762808035082378?l=english';
export const patch110 = update110.href + '?l=english';
export const pointNotes = [
  {
    marker: 'marker:organa-statue:a-forgotten-haven',
    version: '1.2.1', released: '2026-12-23',
    href: 'https://steamcommunity.com/games/4570720/announcements/detail/661629802033186787?l=english',
    en: 'Logan could get stuck in the ground after warping to the Statue of Organa at A Forgotten Haven. This update fixed that problem.',
    ja: 'A Forgotten Haven の Organa Statue へワープした後に、Logan が地形に埋まって動けなくなる不具合が修正されました。',
  },
  {
    marker: 'marker:boss:hagen-the-dark-necromancer',
    version: '1.1.0', released: '2026-10-15', href: patch110,
    en: 'Some obstacles were removed from Hagen’s battle area to make movement easier. Older videos may show those obstacles.',
    ja: 'Hagen との戦闘エリアで移動を妨げていた一部の障害物が撤去されました。古い動画には撤去前の障害物が映っている場合があります。',
  },
] as const;
