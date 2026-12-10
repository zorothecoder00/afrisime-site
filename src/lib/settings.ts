// Paramètres du site administrables (coordonnées, réseaux, menus, livraison, paiement, SEO).
// Chaque groupe est une ligne de la table `settings` ; en son absence, les valeurs par défaut
// de src/data/site.ts s'appliquent.
import { settings } from '../db/schema';
import { DELIVERY_ZONES, FREE_DELIVERY_THRESHOLD, NAV, PAYMENT_METHODS, SITE, type DeliveryZone, type NavItem, type PaymentMethod } from '../data/site';
import { cached, invalidate } from './cache';
import { DEFAULT_COUNTRY, type CountryCode } from './countries';
import type { Currency, Rates } from './currencies';
import { db } from './db';
import { getPaymentProvider } from './payments/providers';

/** Moyens de paiement réglés en ligne chez le prestataire. */
export const ONLINE_METHODS = ['mobile-money', 'carte'];

export type Settings = {
  identity: {
    name: string;
    tagline: string;
    description: string;
    topBar: string;
  };
  contact: {
    phone: string;
    /** Numéro WhatsApp au format international sans « + » (ex. 22890000000). */
    whatsapp: string;
    email: string;
    address: string;
    hours: string;
  };
  social: { label: string; href: string }[];
  navigation: NavItem[];
  /** Livraison et paiement du Togo (pays d'origine). Autres pays : `countries`. */
  delivery: { zones: DeliveryZone[]; freeThreshold: number };
  payments: { methods: PaymentMethod[] };
  /** Livraison et paiement des autres pays (frais et seuil dans la monnaie du pays ; cedis en pesewas). */
  countries: Partial<Record<Exclude<CountryCode, 'TG'>, CountryCommerce>>;
  /**
   * Taux de change (unités de chaque monnaie pour 1 FCFA, src/lib/currencies.ts) : mis à jour chaque
   * jour par la tâche planifiée, sauf les monnaies de `fixed` (taux saisi à la main).
   */
  currencies: { rates: Rates; fixed: Currency[]; updatedAt: string };
  /** Mot de bienvenue du dirigeant (page Qui sommes-nous › Notre histoire). */
  welcome: {
    enabled: boolean;
    title: string;
    name: string;
    role: string;
    /** Photo (médiathèque) ; vide : initiales. */
    photoId: string;
    /** Paragraphes séparés par une ligne vide. */
    message: string;
  };
  /** Vidéos vitrines de l'accueil (lecture automatique, muette, non cliquable). */
  showcase: {
    enabled: boolean;
    /** Vidéo envoyée (médiathèque) ou lien YouTube / Vimeo / fichier MP4. */
    videos: { title: string; mediaId: string; url: string }[];
  };
  seo: {
    /** Identifiant Google Tag Manager (GTM-XXXX), chargé uniquement après consentement. */
    gtmId: string;
    /** Code de vérification Google Search Console (balise meta). */
    googleVerification: string;
  };
};

export type CountryCommerce = { delivery: Settings['delivery']; payments: Settings['payments'] };

export type SettingsKey = keyof Settings;

const PICKUP: DeliveryZone = { id: 'retrait', label: 'Retrait au dépôt AfriSime (gratuit)', fee: 0, delay: 'Dès 2 h après confirmation', freeAbove: false, active: true };

/**
 * Pays ouverts sans réglage propre : expédition depuis le Togo, frais et délai confirmés par l'équipe,
 * paiement à la commande confirmée (le paiement en ligne n'est proposé qu'au Togo et au Bénin).
 */
const OTHER_COUNTRY: CountryCommerce = {
  delivery: {
    zones: [{ id: 'expedition', label: 'Expédition depuis le Togo', fee: 0, delay: 'Frais et délai confirmés par notre équipe', freeAbove: false, active: true }],
    freeThreshold: 0,
  },
  payments: {
    methods: [{ id: 'livraison', label: 'Paiement après confirmation', description: 'Notre équipe vous contacte pour les frais de livraison et le paiement.', enabled: true }],
  },
};

export const DEFAULT_SETTINGS: Settings = {
  identity: { name: SITE.name, tagline: SITE.tagline, description: SITE.description, topBar: SITE.topBar },
  contact: { ...SITE.contact },
  social: SITE.social,
  navigation: NAV,
  delivery: { zones: DELIVERY_ZONES, freeThreshold: FREE_DELIVERY_THRESHOLD },
  payments: { methods: PAYMENT_METHODS },
  // Bénin et Ghana : retrait au dépôt au départ, zones à compléter dans Paramètres › Livraison et paiement.
  countries: {
    BJ: {
      delivery: { zones: [PICKUP], freeThreshold: FREE_DELIVERY_THRESHOLD },
      payments: {
        methods: [
          { id: 'mobile-money', label: 'Mobile Money (MTN, Moov)', description: 'Paiement sécurisé via notre prestataire.', enabled: true },
          { id: 'carte', label: 'Carte bancaire', description: 'Visa, Mastercard.', enabled: true },
          { id: 'livraison', label: 'Paiement à la livraison', description: 'En espèces ou Mobile Money à la réception.', enabled: true },
        ],
      },
    },
    GH: {
      delivery: { zones: [PICKUP], freeThreshold: 0 },
      payments: {
        methods: [
          { id: 'mobile-money', label: 'Mobile Money (MTN, Telecel, AirtelTigo)', description: 'Bientôt disponible.', enabled: false },
          { id: 'carte', label: 'Carte bancaire', description: 'Visa, Mastercard.', enabled: false },
          { id: 'livraison', label: 'Paiement à la livraison', description: 'En espèces ou Mobile Money à la réception.', enabled: true },
        ],
      },
    },
  },
  seo: { gtmId: '', googleVerification: '' },
  // Vide : taux par défaut de src/lib/currencies.ts, jusqu'à la première mise à jour.
  currencies: { rates: {}, fixed: [], updatedAt: '' },
  showcase: { enabled: true, videos: [] },
  welcome: {
    enabled: true,
    title: 'Le mot du Directeur général',
    name: 'Le Directeur général',
    role: 'Directeur général, AfriSime',
    photoId: '',
    message: [
      'Chers clients, chers partenaires,',
      "Bienvenue chez AfriSime. Notre ambition est simple : que chaque famille, chaque commerçant et chaque entreprise du Togo trouve les produits du quotidien au bon prix, au bon moment et en bonne quantité.",
      "Depuis nos débuts à Lomé, nous avançons avec une conviction : la distribution alimentaire peut être plus fiable, plus proche et plus juste. C'est pourquoi nous travaillons main dans la main avec les producteurs locaux, nos fournisseurs et nos équipes, et que nous investissons dans des outils modernes comme ce site.",
      "Que vous achetiez pour votre maison ou pour votre commerce, vous pouvez compter sur notre engagement : des produits de qualité, un service à l'écoute et des prix transparents.",
      'Merci de votre confiance, et à très bientôt chez AfriSime.',
    ].join('\n\n'),
  },
};

export function getSettings(): Promise<Settings> {
  return cached('settings', 60_000, async () => {
    const rows = await db.select().from(settings);
    const merged = structuredClone(DEFAULT_SETTINGS) as Record<string, unknown>;
    for (const row of rows) {
      if (!(row.key in merged)) continue;
      const base = merged[row.key];
      merged[row.key] = Array.isArray(base) ? row.value : { ...(base as object), ...(row.value as object) };
    }
    return merged as Settings;
  });
}

export async function saveSettings<K extends SettingsKey>(key: K, value: Settings[K], actorId: string | null) {
  await db
    .insert(settings)
    .values({ key, value, updatedBy: actorId })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: actorId, updatedAt: new Date() } });
  invalidate('settings');
}

/** Liens dérivés des coordonnées. */
export function contactLinks(contact: Settings['contact']) {
  return {
    phoneHref: `tel:${contact.phone.replace(/[^\d+]/g, '')}`,
    whatsappHref: `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`,
  };
}

/** Livraison et paiement d'un pays. */
export function commerceOf(s: Settings, country: CountryCode = DEFAULT_COUNTRY): CountryCommerce {
  if (country === DEFAULT_COUNTRY) return { delivery: s.delivery, payments: s.payments };
  const other = country as Exclude<CountryCode, 'TG'>;
  return s.countries?.[other] ?? DEFAULT_SETTINGS.countries[other] ?? OTHER_COUNTRY;
}

export function activeZones(s: Settings, country: CountryCode = DEFAULT_COUNTRY) {
  return commerceOf(s, country).delivery.zones.filter((z) => z.active);
}

export function enabledPaymentMethods(s: Settings, country: CountryCode = DEFAULT_COUNTRY) {
  return commerceOf(s, country).payments.methods.filter((m) => m.enabled);
}

/**
 * Moyens proposés à la commande : Mobile Money et carte seulement si un prestataire de paiement est
 * configuré, et dans un pays en FCFA (FedaPay ne traite pas les cedis).
 */
export function checkoutPaymentMethods(s: Settings, country: CountryCode = DEFAULT_COUNTRY) {
  // Le prestataire (FedaPay) ne couvre que le Togo et le Bénin.
  const online = !!getPaymentProvider() && (country === 'TG' || country === 'BJ');
  return enabledPaymentMethods(s, country).filter((m) => online || !ONLINE_METHODS.includes(m.id));
}
