// Lecture du catalogue (produits, catégories, marques) administré dans le back-office.
// Les objets gardent la forme { id, data } utilisée par les pages et composants.
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { brands, categories, media, orderLines, orders, products, type ProductFeature, type ProductVariant, type ShowcaseVideo } from '../db/schema';
import { cached, invalidate } from './cache';
import { db } from './db';
import { currencyOf, DEFAULT_COUNTRY, isCountry, type CountryCode } from './countries';
import { convertFromXof, type Rates } from './currencies';
import { getRates } from './rates';
import { allOffers, grosTiers, offerFor, type Offer, type SaleMode } from './sale-modes';
import { ratingSummaries, type RatingSummary } from './reviews';

export type ImageRef = { id: string; alt: string; width: number | null; height: number | null; credit?: string | null; creditUrl?: string | null };

export type Category = {
  id: string;
  data: {
    name: string;
    description: string;
    icon: string;
    color: string;
    order: number;
    image: ImageRef | null;
    /** Catégorie parente (un seul niveau de sous-catégories) ; null pour un rayon principal. */
    parentId: string | null;
  };
};

export type Brand = { id: string; data: { name: string; description: string; logo: ImageRef | null } };

export type ProductStatus = (typeof products.$inferSelect)['status'];

export type Product = {
  id: string;
  slug: string;
  data: {
    sku: string;
    name: string;
    category: { id: string };
    brand: { id: string };
    summary: string;
    description: string;
    features: ProductFeature[];
    origin: 'local' | 'importe';
    variants: ProductVariant[];
    status: ProductStatus;
    stock: number | null;
    badges: ('nouveau' | 'promotion' | 'populaire' | 'rupture' | 'b2b' | 'sur-commande')[];
    popularity: number;
    createdAt: Date;
    related: string[];
    images: ImageRef[];
    /** Vidéos de la fiche (fichiers envoyés ou liens). */
    videos: ShowcaseVideo[];
    leadTime: string | null;
    /** Quantité vendue (commandes non annulées), affichée « N vendus » sur les cartes. */
    sold: number;
    /** Note moyenne et nombre d'avis publiés (null : pas encore d'avis). */
    rating: RatingSummary | null;
    /** Tous les pays où le produit est disponible (pays de vente et autres pays du catalogue, codes ISO). */
    availability: string[];
    published: boolean;
    seoTitle: string | null;
    seoDescription: string | null;
    /** Pays où le produit est vendu. */
    countries: CountryCode[];
  };
};

async function loadImages(ids: string[]) {
  if (!ids.length) return new Map<string, ImageRef>();
  const rows = await db
    .select({ id: media.id, alt: media.alt, width: media.width, height: media.height, credit: media.credit, creditUrl: media.creditUrl })
    .from(media)
    .where(and(inArray(media.id, ids), eq(media.private, false)));
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * Quantités vendues par produit (« N vendus » sur les cartes). Le calcul parcourt toutes les lignes
 * de commande : il est gardé 10 minutes, à part du catalogue (rechargé toutes les 30 secondes et à
 * chaque commande), un chiffre de ventes n'ayant pas besoin d'être exact à la minute.
 */
function soldCounts() {
  return cached('stats:ventes', 10 * 60_000, async () => {
    const rows = await db
      .select({ productId: orderLines.productId, sold: sql<number>`sum(${orderLines.quantity})`.mapWith(Number) })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(ne(orders.status, 'annulee'))
      .groupBy(orderLines.productId);
    return new Map(rows.map((r) => [r.productId, r.sold]));
  });
}

async function loadCatalog(includeUnpublished: boolean) {
  const [productRows, categoryRows, brandRows] = await Promise.all([
    db
      .select()
      .from(products)
      .where(includeUnpublished ? undefined : eq(products.published, true))
      .orderBy(asc(products.name)),
    db.select().from(categories).orderBy(asc(categories.position), asc(categories.name)),
    db.select().from(brands).orderBy(asc(brands.position), asc(brands.name)),
  ]);
  const imageIds = [
    ...productRows.flatMap((p) => p.imageIds),
    ...categoryRows.flatMap((c) => (c.imageId ? [c.imageId] : [])),
    ...brandRows.flatMap((b) => (b.logoId ? [b.logoId] : [])),
  ];
  const [images, soldById, ratings] = await Promise.all([loadImages([...new Set(imageIds)]), soldCounts(), ratingSummaries()]);

  const categoryList: Category[] = categoryRows.map((c) => ({
    id: c.id,
    data: {
      name: c.name,
      description: c.description,
      icon: c.icon,
      color: c.color,
      order: c.position,
      image: (c.imageId && images.get(c.imageId)) || null,
      parentId: c.parentId,
    },
  }));
  const brandList: Brand[] = brandRows.map((b) => ({
    id: b.id,
    data: { name: b.name, description: b.description, logo: (b.logoId && images.get(b.logoId)) || null },
  }));
  const productList: Product[] = productRows.map((p) => ({
    id: p.id,
    slug: p.slug,
    data: {
      sku: p.sku,
      name: p.name,
      category: { id: p.categoryId },
      brand: { id: p.brandId ?? '' },
      summary: p.summary,
      description: p.description,
      features: p.features,
      origin: p.origin === 'local' ? 'local' : 'importe',
      variants: p.variants,
      status: p.status,
      stock: p.stock,
      badges: p.badges as Product['data']['badges'],
      popularity: p.popularity,
      createdAt: p.createdAt,
      related: p.related,
      images: p.imageIds.map((id) => images.get(id)).filter((i): i is ImageRef => !!i),
      videos: p.videos ?? [],
      leadTime: p.leadTime,
      sold: soldById.get(p.id) ?? 0,
      rating: ratings.get(p.id) ?? null,
      published: p.published,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      countries: (p.countries ?? [DEFAULT_COUNTRY]).filter(isCountry),
      availability: p.countries ?? [DEFAULT_COUNTRY],
    },
  }));
  return { products: productList, categories: categoryList, brands: brandList };
}

/**
 * Prix d'un format dans un pays, calculés à partir des prix saisis pour le Togo (en FCFA) :
 * - Togo, et pays du franc CFA (UEMOA, CEMAC, à parité) : prix du Togo tels quels ;
 * - Bénin : prix du Bénin s'il est saisi (prix et paliers), sinon ceux du Togo ;
 * - tous les autres pays (Ghana compris) : prix du Togo convertis automatiquement dans la monnaie du
 *   pays au taux de Paramètres › Devises (src/lib/currencies.ts, taux `rates`) : prix, prix barré,
 *   prix pro, paliers de gros et types de prix (crédit…). Au Ghana, un prix en cedis saisi dans la
 *   fiche (format ou palier) remplace le prix converti.
 */
export function variantForCountry(v: ProductVariant, country: CountryCode, rates: Rates = {}): ProductVariant | null {
  const { byCountry, ...base } = v;
  if (country === DEFAULT_COUNTRY) return base;
  const currency = currencyOf(country);
  if (country !== 'BJ' && (currency === 'XOF' || currency === 'XAF')) return base;

  if (country === 'BJ') {
    const local = byCountry?.BJ;
    if (!local) return base;
    const baseGros = base.sale?.gros;
    const tiers = baseGros?.tiers?.length
      ? baseGros.tiers.map(({ byCountry: tierPrices, ...t }) => ({ ...t, price: tierPrices?.BJ ?? t.price }))
      : local.grosPrice
        ? [{ min: grosTiers(baseGros)[0]?.min ?? 1, price: local.grosPrice }]
        : grosTiers(baseGros);
    const gros = tiers.length ? { tiers, ...(baseGros?.max ? { max: baseGros.max } : {}) } : undefined;
    return {
      ...base,
      price: local.price,
      compareAtPrice: local.compareAtPrice,
      proPrice: undefined,
      prices: undefined,
      sale: { ...(base.sale?.unite ? { unite: base.sale.unite } : {}), ...(gros ? { gros } : {}) },
    };
  }

  // Conversion depuis le FCFA ; au Ghana, les prix en cedis saisis passent devant.
  const convert = (n: number | undefined) => (n === undefined ? undefined : convertFromXof(n, currency, rates));
  const local = country === 'GH' ? byCountry?.GH : undefined;
  const gros = base.sale?.gros;
  const localGros = local?.grosPrice;
  const tiers = gros?.tiers?.length
    ? gros.tiers.map(({ byCountry: tierPrices, ...t }) => ({ ...t, price: (country === 'GH' ? tierPrices?.GH : undefined) ?? convert(t.price)! }))
    : localGros
      ? [{ min: grosTiers(gros)[0]?.min ?? 1, price: localGros }]
      : undefined;
  return {
    ...base,
    price: local?.price ?? convert(base.price)!,
    compareAtPrice: local ? local.compareAtPrice : convert(base.compareAtPrice),
    proPrice: convert(base.proPrice),
    prices: base.prices ? Object.fromEntries(Object.entries(base.prices).map(([k, n]) => [k, convert(n)!])) : undefined,
    sale: {
      ...(base.sale?.unite ? { unite: base.sale.unite } : {}),
      ...(gros
        ? {
            gros: {
              ...gros,
              ...(tiers ? { tiers } : {}),
              ...(gros.price !== undefined ? { price: convert(gros.price) } : {}),
            },
          }
        : {}),
    },
  };
}

/** Le produit tel qu'il est vendu dans un pays (formats et prix du pays) ; null s'il n'y est pas vendu. */
export function productForCountry(p: Product, country: CountryCode, rates: Rates = {}): Product | null {
  if (!p.data.countries.includes(country)) return null;
  const variants = p.data.variants.map((v) => variantForCountry(v, country, rates)).filter((v): v is ProductVariant => !!v);
  return variants.length ? { ...p, data: { ...p.data, variants } } : null;
}

/**
 * Catalogue public (produits publiés). Avec `country`, seulement les produits vendus dans ce pays,
 * à ses prix. Avec `includeUnpublished`, pour le back-office (tous pays, prix de base).
 */
export async function getCatalog(options: { includeUnpublished?: boolean; country?: CountryCode } = {}) {
  const all = !!options.includeUnpublished;
  const country = options.country;
  const base = await cached(`catalog:${all}`, 30_000, () => loadCatalog(all));
  const { categories, brands } = base;
  const products = country
    ? await cached(`catalog:${all}:${country}`, 30_000, async () => {
        const rates = await getRates();
        return base.products.map((p) => productForCountry(p, country, rates)).filter((p): p is Product => !!p);
      })
    : base.products;
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const fallbackCategory: Category = { id: '', data: { name: '—', description: '', icon: 'box', color: '#56665f', order: 0, image: null, parentId: null } };
  // Produit sans marque : nom vide, la marque n'est alors pas affichée.
  const fallbackBrand: Brand = { id: '', data: { name: '', description: '', logo: null } };
  return {
    products,
    categories,
    brands,
    categoryOf: (p: Product) => categoryById.get(p.data.category.id) ?? fallbackCategory,
    brandOf: (p: Product) => brandById.get(p.data.brand.id) ?? fallbackBrand,
  };
}

/** Rayons principaux (sans parent), dans l'ordre d'affichage. */
export function topCategories(categories: Category[]) {
  const ids = new Set(categories.map((c) => c.id));
  // Une catégorie dont le parent a disparu est traitée comme un rayon principal.
  return categories.filter((c) => !c.data.parentId || !ids.has(c.data.parentId));
}

/** Sous-catégories d'une catégorie. */
export function childCategories(categories: Category[], parentId: string) {
  return categories.filter((c) => c.data.parentId === parentId && c.id !== parentId);
}

/** La catégorie et ses sous-catégories : un produit d'une sous-catégorie apparaît aussi dans son rayon. */
export function categoryFamily(categories: Category[], id: string) {
  return [id, ...childCategories(categories, id).map((c) => c.id)];
}

/** Nom affiché dans les listes du back-office : « Rayon › Sous-catégorie ». */
export function categoryPath(categories: Category[], c: Category) {
  const parent = c.data.parentId ? categories.find((x) => x.id === c.data.parentId) : undefined;
  return parent ? `${parent.data.name} › ${c.data.name}` : c.data.name;
}

/** Catégories triées pour une liste : chaque rayon suivi de ses sous-catégories. */
export function categoryTree(categories: Category[]) {
  return topCategories(categories).flatMap((top) => [top, ...childCategories(categories, top.id)]);
}

export function invalidateCatalog() {
  invalidate('catalog:');
}

export function productUrl(p: Product) {
  return `/boutique/${p.slug}`;
}

/** Prix « à partir de » : la variante la moins chère. */
export function lowestVariant(p: Product) {
  return p.data.variants.reduce((min, v) => (v.price < min.price ? v : min));
}

export function canBuyOnline(p: Product) {
  return p.data.status === 'disponible' || p.data.status === 'sur-commande';
}

/** Prix appliqué à un client : prix pro pour un compte professionnel validé, sinon prix public. */
export function unitPriceFor(variant: ProductVariant, isPro: boolean) {
  return isPro && variant.proPrice && variant.proPrice < variant.price ? variant.proPrice : variant.price;
}

/** Offres d'un produit dans un mode de vente (unité, gros), de la moins chère à la plus chère. */
export function modeOffers(p: Product, mode: SaleMode): Offer[] {
  return p.data.variants.flatMap((v) => offerFor(v, mode) ?? []).sort((a, b) => a.price - b.price);
}

/**
 * Données passées au bouton « Ajouter au panier » : toutes les offres du produit (unité, gros, avec
 * ses paliers). Le bouton ajoute l'offre du mode `mode` pour le format choisi (le moins cher par défaut).
 */
export function cartPayload(p: Product, color: string, options: { mode?: SaleMode; defaultVariant?: string } = {}) {
  const mode = options.mode ?? 'unite';
  return JSON.stringify({
    productId: p.id,
    name: p.data.name,
    slug: p.slug,
    color,
    image: p.data.images[0]?.id ?? null,
    mode,
    defaultVariant: options.defaultVariant ?? modeOffers(p, mode)[0]?.variantId ?? lowestVariant(p).id,
    variants: allOffers(p.data.variants).map(({ id, variantId, mode, label, price, min, max, tiers, unitKey }) => ({ id, variantId, mode, label, price, min, max, ...(tiers ? { tiers, unitKey } : {}) })),
  });
}
