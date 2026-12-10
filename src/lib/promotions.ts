// Codes promo et campagnes administrés dans le back-office (§10 Promotions).
import { and, asc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { campaigns, promoCodes } from '../db/schema';
import { cached } from './cache';
import { db } from './db';
import type { PromoRule } from './pricing';
import { COUNTRIES, currencyOf, type CountryCode, type Currency } from './countries';
import { CURRENCIES, CURRENCY_CODES } from './currencies';
import { formatPrice } from './format';

export type PromoCheck = { ok: true; rule: PromoRule; description: string } | { ok: false; message: string };

export function normalizeCode(code: unknown) {
  return typeof code === 'string' ? code.trim().toUpperCase().slice(0, 40) : '';
}

/**
 * Où un code est valable : sa monnaie fixe l'unité des montants (FCFA, cedis en pesewas, nairas…).
 * « FCFA (UEMOA) » = monnaie XOF, tous ses pays ; « FCFA : Togo » = XOF limité au Togo ; une zone par
 * autre monnaie (tous les pays de cette monnaie : « Franc CFA (CEMAC) : Cameroun, Gabon… »).
 */
const FIXED_ZONES = {
  XOF: { label: 'FCFA (UEMOA) : tous ses pays', currency: 'XOF', countries: [] },
  'XOF-TG': { label: 'FCFA : Togo seulement', currency: 'XOF', countries: ['TG'] },
  'XOF-BJ': { label: 'FCFA : Bénin seulement', currency: 'XOF', countries: ['BJ'] },
} as const satisfies Record<string, { label: string; currency: Currency; countries: CountryCode[] }>;

/** Zones : FCFA de l'UEMOA (tous ses pays, Togo seul, Bénin seul), puis une par autre monnaie. */
export const PROMO_ZONES: Record<string, { label: string; currency: Currency; countries: readonly CountryCode[] }> = {
  ...FIXED_ZONES,
  ...Object.fromEntries(
    CURRENCY_CODES.filter((c) => c !== 'XOF').flatMap((currency) => {
      const names = (Object.keys(COUNTRIES) as CountryCode[]).filter((k) => currencyOf(k) === currency).map((k) => COUNTRIES[k].name);
      return names.length ? [[currency, { label: `${CURRENCIES[currency].name} : ${names.join(', ')}`, currency, countries: [] }]] : [];
    }),
  ),
};
export type PromoZone = string;

export function promoZoneOf(c: { currency: string; countries: string[] }): PromoZone {
  if (c.currency !== 'XOF') return PROMO_ZONES[c.currency] ? c.currency : 'XOF';
  if (c.countries.length === 1 && (c.countries[0] === 'TG' || c.countries[0] === 'BJ')) return `XOF-${c.countries[0]}`;
  return 'XOF';
}

/** Pays où un code est accepté : ceux de sa monnaie, limités à sa liste de pays si elle est renseignée. */
export function promoCountries(c: { currency: string; countries: readonly string[] }): CountryCode[] {
  return (Object.keys(COUNTRIES) as CountryCode[]).filter((k) => currencyOf(k) === c.currency && (!c.countries.length || c.countries.includes(k)));
}

/**
 * Vérifie un code : actif, dans ses dates, accepté dans le pays de la boutique (monnaie et pays),
 * sous sa limite d'utilisation, montant minimum atteint.
 */
export async function checkPromo(rawCode: unknown, subtotal: number, country: CountryCode = 'TG'): Promise<PromoCheck | null> {
  const code = normalizeCode(rawCode);
  if (!code) return null;
  const [row] = await db.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  const now = new Date();
  if (!row || !row.active || (row.startsAt && row.startsAt > now) || (row.endsAt && row.endsAt < now)) {
    return { ok: false, message: "Ce code promo n'est pas valide." };
  }
  if (!promoCountries(row).includes(country)) return { ok: false, message: `Ce code promo n'est pas valable au ${COUNTRIES[country].name}.` };
  if (row.usageLimit !== null && row.usedCount >= row.usageLimit) return { ok: false, message: 'Ce code promo a atteint sa limite d’utilisation.' };
  if (subtotal < row.minSubtotal) {
    return { ok: false, message: `Ce code s'applique dès ${formatPrice(row.minSubtotal, row.currency as Currency)} d'achats.` };
  }
  return {
    ok: true,
    description: row.description,
    rule: { code: row.code, kind: row.kind === 'montant' ? 'montant' : 'pourcentage', value: row.value, maxDiscount: row.maxDiscount, minSubtotal: row.minSubtotal },
  };
}

/**
 * Compte une utilisation. Renvoie false si la limite a été atteinte entre-temps
 * (deux commandes simultanées ne peuvent pas dépasser la limite).
 */
export async function consumePromo(tx: Pick<typeof db, 'update'>, code: string) {
  const updated = await tx
    .update(promoCodes)
    .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
    .where(and(eq(promoCodes.code, code), or(isNull(promoCodes.usageLimit), gt(promoCodes.usageLimit, promoCodes.usedCount))))
    .returning({ code: promoCodes.code });
  return updated.length > 0;
}

export type Campaign = typeof campaigns.$inferSelect;

/** Campagnes actives aujourd'hui pour un emplacement. */
export function activeCampaigns(placement: string): Promise<Campaign[]> {
  return cached(`campaigns:${placement}`, 60_000, () => {
    const now = new Date();
    return db
      .select()
      .from(campaigns)
      .where(
        and(
          eq(campaigns.placement, placement),
          eq(campaigns.active, true),
          or(isNull(campaigns.startsAt), lte(campaigns.startsAt, now)),
          or(isNull(campaigns.endsAt), gt(campaigns.endsAt, now)),
        ),
      )
      .orderBy(asc(campaigns.position));
  });
}

export const PLACEMENTS = {
  'accueil-offres': 'Accueil : bloc « Offres du moment »',
  bandeau: 'Bandeau en haut de toutes les pages',
} as const;
