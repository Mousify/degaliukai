import { FuelType } from './types';

export interface LoyaltyCardOption {
  id: string;
  label: string;
  brandMatch: string; // lowercase substring match against station.brand
  discountPerLiter: number; // EUR/L
  color: string;
}

export const LOYALTY_CARDS: LoyaltyCardOption[] = [
  { id: 'none', label: 'Be kortelės', brandMatch: '', discountPerLiter: 0, color: '#64748b' },
  { id: 'circle-k', label: 'Circle K (-3 ct)', brandMatch: 'circle', discountPerLiter: 0.03, color: '#e11414' },
  { id: 'neste', label: 'Neste (-3 ct)', brandMatch: 'neste', discountPerLiter: 0.03, color: '#005ea5' },
  { id: 'viada', label: 'Viada (-3 ct)', brandMatch: 'viada', discountPerLiter: 0.03, color: '#e5a200' },
  { id: 'emsi', label: 'Emsi (-4 ct)', brandMatch: 'emsi', discountPerLiter: 0.04, color: '#8b5cf6' },
  { id: 'saurida', label: 'Saurida (-2 ct)', brandMatch: 'saurida', discountPerLiter: 0.02, color: '#ea580c' },
];

export const QUICK_CITIES = ['Vilnius', 'Kaunas', 'Klaipėda', 'Šiauliai', 'Panevėžys', 'Alytus'];

/**
 * Returns the effective price discount (EUR/L) for a station if the selected loyalty card matches.
 */
export function getCardDiscount(
  brand: string,
  fuelType: FuelType,
  cardId: string
): number {
  if (!cardId || cardId === 'none' || fuelType === 'ev') return 0;
  const card = LOYALTY_CARDS.find((c) => c.id === cardId);
  if (!card || !card.brandMatch) return 0;
  return brand.toLowerCase().includes(card.brandMatch) ? card.discountPerLiter : 0;
}
