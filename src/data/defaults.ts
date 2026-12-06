import { Category } from '../types';

/**
 * The starting BOQ headings of a brand-new wXp. They are only headings: no items, quantities or rates ship with the app.
 * Everything you build (items, rates, materials, quotes, projects) lives on your device and in your backups.
 */
const HEADINGS: [string, string][] = [
  ['formwork', 'A. Formwork'],
  ['foundation', 'B. Foundation Works'],
  ['walling', 'C. Walling Works'],
  ['roofing', 'D. Roofing Works'],
  ['doors', 'E. Door & Window Works'],
  ['finishing', 'F. Paint & Finishing Works'],
  ['plumbing', 'G. Plumbing & Electrical'],
];

export const getDefaultCategories = (): Category[] => HEADINGS.map(([id, label]) => ({ id, label, items: [] }));
