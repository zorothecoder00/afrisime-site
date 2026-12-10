// Lecture et validation du formulaire produit du back-office.
import type { ProductFeature, ProductVariant, products } from '../db/schema';
import { bool, int, isSlug, optionalStr, rows, slugify, str } from './admin';
import { MAX_QTY, unitKey, type SaleOption } from './sale-modes';
import { COUNTRIES, COUNTRY_CODES, currencyOf, isCountry, type CountryCode } from './countries';
import { isAfricanCountry } from './africa';
import { parseAmount } from './format';

export const PRODUCT_STATUSES = ['disponible', 'sur-commande', 'indisponible', 'devis'] as const;
export const PRODUCT_BADGES = ['nouveau', 'promotion', 'populaire', 'rupture', 'b2b', 'sur-commande'] as const;

type ProductInsert = typeof products.$inferInsert;

/** Nombre entier positif saisi, undefined si vide, NaN si invalide. */
function positiveInt(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value.replace(/\s/g, ''));
  return Number.isInteger(n) && n > 0 ? n : NaN;
}

/** Nombre de paliers de prix de gros par format dans le formulaire. */
export const MAX_GROS_TIERS = 6;

/**
 * Lit la vente à l'unité (quantités min / max) et la grille des paliers de gros d'un format : pour
 * chaque palier k, à partir de (gros_min_k), unité vendue (gros_unit_k : pièce, carton, sac…), pièces
 * par unité (gros_per_k), jusqu'à (gros_max_k, facultatif), prix d'une unité (gros_price_k),
 * équivalent (gros_eq_k, texte libre), et prix du Bénin / du Ghana (gros_bj_k / gros_gh_k).
 * Renvoie un message d'erreur éventuel.
 */
function parseSale(r: Record<string, string>, variant: ProductVariant, countries: CountryCode[]): string | undefined {
  const sale: NonNullable<ProductVariant['sale']> = {};
  // Unité
  const uMin = positiveInt(r.unite_min);
  const uMax = positiveInt(r.unite_max);
  if ([uMin, uMax].some((n) => Number.isNaN(n))) return 'les quantités à l’unité doivent être des nombres entiers positifs.';
  if (uMin !== undefined && uMax !== undefined && uMin > uMax) return 'à l’unité, la quantité minimale dépasse la maximale.';
  if (uMax !== undefined && uMax > MAX_QTY) return `à l’unité, quantité maximale limitée à ${MAX_QTY}.`;
  if (uMin !== undefined || uMax !== undefined) sale.unite = Object.fromEntries(Object.entries({ min: uMin, max: uMax }).filter(([, v]) => v !== undefined));

  // Gros : grille de paliers
  const tiers: NonNullable<SaleOption['tiers']> = [];
  for (let k = 1; k <= MAX_GROS_TIERS; k++) {
    const min = positiveInt(r[`gros_min_${k}`]);
    const max = positiveInt(r[`gros_max_${k}`]);
    const price = positiveInt(r[`gros_price_${k}`]);
    const perUnitRaw = positiveInt(r[`gros_per_${k}`]);
    const unit = (r[`gros_unit_${k}`] ?? '').trim().toLowerCase().slice(0, 30);
    const equivalent = (r[`gros_eq_${k}`] ?? '').trim().slice(0, 80);
    const bj = countries.includes('BJ') ? parseAmount(r[`gros_bj_${k}`], currencyOf('BJ')) : undefined;
    const gh = countries.includes('GH') ? parseAmount(r[`gros_gh_${k}`], currencyOf('GH')) : undefined;
    if ([min, max, price, perUnitRaw, bj, gh].every((n) => n === undefined) && !equivalent) continue; // ligne vide (l'unité seule ne compte pas)
    if ([min, max, price, perUnitRaw, bj, gh].some((n) => Number.isNaN(n))) return `palier ${k} : nombres invalides (entiers positifs).`;
    if (min === undefined || price === undefined) return `palier ${k} : indiquez « À partir de » et le prix.`;
    if (max !== undefined && max < min) return `palier ${k} : « Jusqu'à » est plus petit que « À partir de ».`;
    const unitName = unit || 'pièce';
    const perUnit = unitKey(unitName) === 'piece' ? 1 : (perUnitRaw ?? 1);
    if ((bj !== undefined && !(bj > 0)) || (gh !== undefined && !(gh > 0))) return `palier ${k} : les prix doivent être positifs.`;
    const byCountry = Object.fromEntries(Object.entries({ BJ: bj, GH: gh }).filter(([, v]) => v !== undefined)) as Partial<Record<'BJ' | 'GH', number>>;
    tiers.push({
      min,
      ...(max !== undefined ? { max } : {}),
      unit: unitName,
      perUnit,
      price,
      ...(equivalent ? { equivalent } : {}),
      ...(Object.keys(byCountry).length ? { byCountry } : {}),
    });
  }
  // Par unité : même nombre de pièces, plages sans chevauchement, prix en baisse.
  const byUnit = new Map<string, typeof tiers>();
  for (const t of tiers) byUnit.set(unitKey(t.unit!), [...(byUnit.get(unitKey(t.unit!)) ?? []), t]);
  for (const list of byUnit.values()) {
    list.sort((a, b) => a.min - b.min);
    const name = list[0].unit!;
    if (list.some((t) => t.perUnit !== list[0].perUnit)) return `« ${name} » : le nombre de pièces par ${name} doit être le même dans tous ses paliers.`;
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1];
      const cur = list[i];
      if (cur.min === prev.min) return `« ${name} » : deux paliers commencent à ${cur.min}.`;
      if (prev.max !== undefined && cur.min <= prev.max) return `« ${name} » : le palier qui commence à ${cur.min} chevauche le précédent (jusqu'à ${prev.max}).`;
      if (!(cur.price < prev.price)) return `« ${name} » : le prix doit baisser quand la quantité augmente (palier à partir de ${cur.min}).`;
    }
  }
  if (tiers.length) sale.gros = { tiers };
  if (Object.keys(sale).length) variant.sale = sale;
}

/**
 * Prix d'un format au Bénin et au Ghana (champs « bj_* », « gh_* » : prix, prix barré), dans la
 * monnaie du pays. Bénin : facultatif (prix du Togo à défaut). Ghana : sans prix, le format n'y est
 * pas vendu. Les prix de gros de ces pays sont saisis dans chaque palier (parseSale).
 * Renvoie un message d'erreur éventuel.
 */
function parseCountryPrices(r: Record<string, string>, variant: ProductVariant, countries: CountryCode[]): string | undefined {
  const byCountry: NonNullable<ProductVariant['byCountry']> = {};
  for (const country of ['BJ', 'GH'] as const) {
    if (!countries.includes(country)) continue;
    const key = country.toLowerCase();
    const currency = currencyOf(country);
    const [price, compareAtPrice] = ['price', 'compare'].map((f) => parseAmount(r[`${key}_${f}`], currency));
    const name = COUNTRIES[country].name;
    if ([price, compareAtPrice].some((n) => Number.isNaN(n))) return `${name} : montants invalides.`;
    if (price === undefined) {
      if (compareAtPrice !== undefined) return `${name} : indiquez d'abord le prix d'un article.`;
      if (variant.sale?.gros?.tiers?.some((t) => t.byCountry?.[country])) return `${name} : indiquez le prix d'un article pour y vendre aussi en gros.`;
      continue;
    }
    if (!(price > 0)) return `${name} : le prix doit être positif.`;
    if (compareAtPrice !== undefined && !(compareAtPrice > price)) return `${name} : le prix barré doit être supérieur au prix.`;
    byCountry[country] = Object.fromEntries(Object.entries({ price, compareAtPrice }).filter(([, v]) => v !== undefined)) as { price: number };
  }
  if (Object.keys(byCountry).length) variant.byCountry = byCountry;
}

export function parseProductForm(form: FormData) {
  const errors: Record<string, string> = {};
  const name = str(form, 'name', 160);
  const slug = str(form, 'slug', 80) || slugify(name);
  const sku = str(form, 'sku', 40).toUpperCase();
  const status = str(form, 'status') as (typeof PRODUCT_STATUSES)[number];

  // Pays de vente (au moins un) ; prix du Bénin et du Ghana lus avec chaque format.
  // Sans la section « Pays de vente » (marqueur countries-sent absent) : Togo, comme avant l'ajout des pays.
  const countries = form.has('countries-sent') ? COUNTRY_CODES.filter((c) => form.getAll('countries').includes(c)) : (['TG'] as CountryCode[]);
  // Disponibilité catalogue dans les autres pays d'Afrique (pas encore ouverts à la vente en ligne).
  const catalogCountries = form.getAll('catalogCountries').map(String).filter((c) => isAfricanCountry(c) && !isCountry(c));
  if (!countries.length && !catalogCountries.length) errors.countries = 'Choisissez au moins un pays (de vente ou du catalogue).';

  const variants: ProductVariant[] = [];
  const seenVariantIds = new Set<string>();
  for (const [i, r] of rows(form, 'variants').entries()) {
    if (!r.label && !r.price) continue; // ligne vide
    const id = slugify(r.id || r.label) || `v${i + 1}`;
    const price = Number(r.price);
    const variant: ProductVariant = {
      id,
      label: r.label,
      price: Math.round(price),
      unit: r.unit || 'unité',
      weightKg: Number(r.weightKg) || 0,
    };
    if (r.erpRef) variant.erpRef = r.erpRef.trim().toUpperCase().slice(0, 60);
    if (r.compareAtPrice) variant.compareAtPrice = Math.round(Number(r.compareAtPrice));
    if (r.proPrice) variant.proPrice = Math.round(Number(r.proPrice));
    // Prix par type (colonnes « tp_<type> » du tableau des formats).
    const prices = Object.entries(r)
      .filter(([key, value]) => key.startsWith('tp_') && value)
      .map(([key, value]) => [key.slice(3), Math.round(Number(value))] as const);
    if (prices.some(([, value]) => !(value > 0))) errors.variants = `Format « ${r.label} » : les prix par type doivent être des montants positifs.`;
    if (prices.length) variant.prices = Object.fromEntries(prices);
    // Vente à l'unité (« unite_* ») et en gros par paliers (« gros_* »).
    const saleError = parseSale(r, variant, countries);
    if (saleError) errors.variants = `Format « ${r.label || i + 1} » : ${saleError}`;
    const countryError = parseCountryPrices(r, variant, countries);
    if (countryError) errors.variants = `Format « ${r.label || i + 1} » : ${countryError}`;
    if (!r.label || !Number.isFinite(price) || price < 0) errors.variants = `Format ${i + 1} : libellé et prix sont obligatoires.`;
    else if (seenVariantIds.has(id)) errors.variants = `Deux formats ont le même identifiant « ${id} ».`;
    else if (variant.compareAtPrice !== undefined && !(variant.compareAtPrice > variant.price)) errors.variants = `Format « ${r.label} » : le prix barré doit être supérieur au prix.`;
    else if (variant.proPrice !== undefined && !(variant.proPrice > 0 && variant.proPrice < variant.price)) errors.variants = `Format « ${r.label} » : le prix pro doit être inférieur au prix public.`;
    seenVariantIds.add(id);
    variants.push(variant);
  }
  if (!variants.length) errors.variants ??= 'Ajoutez au moins un format avec son prix.';
  if (countries.includes('GH') && !variants.some((v) => v.byCountry?.GH)) errors.variants ??= 'Ghana : indiquez le prix en cedis d’au moins un format.';

  const features: ProductFeature[] = rows(form, 'features')
    .filter((r) => r.label && r.value)
    .map((r) => ({ label: r.label.slice(0, 80), value: r.value.slice(0, 200) }));

  if (name.length < 2) errors.name = 'Nom obligatoire.';
  if (!isSlug(slug)) errors.slug = 'Adresse invalide : minuscules, chiffres et tirets uniquement.';
  if (!/^[A-Z0-9-]{3,40}$/.test(sku)) errors.sku = 'Référence (SKU) invalide : lettres, chiffres et tirets.';
  if (!str(form, 'categoryId')) errors.categoryId = 'Choisissez une catégorie.';
  if (!PRODUCT_STATUSES.includes(status)) errors.status = 'Statut invalide.';

  const values: Omit<ProductInsert, 'id' | 'imageIds'> = {
    name,
    slug,
    sku,
    categoryId: str(form, 'categoryId', 80),
    brandId: str(form, 'brandId', 80) || null,
    summary: str(form, 'summary', 300),
    description: str(form, 'description', 5000),
    features,
    origin: str(form, 'origin') === 'local' ? 'local' : 'importe',
    variants,
    status: PRODUCT_STATUSES.includes(status) ? status : 'disponible',
    stock: int(form, 'stock'),
    badges: form.getAll('badges').map(String).filter((b) => (PRODUCT_BADGES as readonly string[]).includes(b)),
    popularity: int(form, 'popularity') ?? 0,
    related: form.getAll('related').map(String).slice(0, 12),
    leadTime: optionalStr(form, 'leadTime', 80),
    published: bool(form, 'published'),
    countries: [...countries.filter(isCountry), ...catalogCountries],
    seoTitle: optionalStr(form, 'seoTitle', 70),
    seoDescription: optionalStr(form, 'seoDescription', 170),
  };
  return { values, errors };
}

/** Images conservées (dans l'ordre choisi) après le formulaire. */
export function keptImages(form: FormData, current: string[]): string[] {
  const listed = rows(form, 'images')
    .filter((r) => current.includes(r.id) && r.remove !== 'on')
    .map((r, i) => ({ id: r.id, position: Number(r.position) || i + 1 }));
  return listed.sort((a, b) => a.position - b.position).map((r) => r.id);
}
