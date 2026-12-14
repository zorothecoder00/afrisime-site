// Connecteurs vers les systèmes internes (ERP AfriGes, CRM). Serveur uniquement.
//
// Commandes et leads sont d'abord enregistrés en base ; tant que les variables
// d'environnement ne sont pas définies, l'envoi est seulement journalisé.
// Pour activer une intégration : CRM_API_URL, CRM_API_TOKEN, ERP_API_URL, ERP_API_TOKEN.
// Les éléments non transmis sont renvoyés automatiquement par la tâche planifiée
// (src/pages/api/cron/sync.ts).
import { CRM_API_TOKEN, CRM_API_URL, ERP_API_TOKEN, ERP_API_URL } from 'astro:env/server';

export type LeadType = 'b2b' | 'fournisseur' | 'partenaire' | 'contact' | 'newsletter' | 'investisseur' | 'candidature' | 'reclamation';

export type Lead = {
  id: string;
  type: LeadType;
  source: string;
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  need: string;
  details: Record<string, string>;
  consent: boolean;
  /** Pays du visiteur (TG, BJ, GH). */
  country?: string;
  createdAt: string;
};

export type OrderLine = {
  sku: string;
  productId: string;
  variantId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  /** Envoyés à AfriGes : référence AfriGes du format, mode de vente, pièces par unité vendue en gros (carton de 24…). */
  erpRef?: string | null;
  mode?: 'unite' | 'carton' | 'gros';
  unitsPerPack?: number | null;
};

export type Order = {
  number: string;
  status: 'en-attente-paiement' | 'a-valider' | 'confirmee' | 'en-preparation' | 'expediee' | 'livree' | 'annulee';
  customer: { name: string; phone: string; email: string; city: string; address: string };
  lines: OrderLine[];
  deliveryZone: string;
  paymentMethod: string;
  /** Type de prix choisi (ex. prix à crédit) ; absent : prix normal. */
  priceType?: { id: string; label: string } | null;
  totals: { subtotal: number; discount: number; delivery: number; total: number };
  /** Pays de la commande et monnaie des montants (XOF ; GHS en pesewas). Absents : Togo, FCFA. */
  country?: string;
  currency?: string;
  createdAt: string;
  paidAt?: string | null;
};

/** Renvoie `true` si les données ont été transmises, `false` si l'intégration n'est pas configurée. */
async function post(baseUrl: string | undefined, token: string | undefined, path: string, body: unknown, label: string) {
  if (!baseUrl) {
    console.info(`[integration:${label}] non configurée, données conservées en base.`);
    return false;
  }
  const res = await fetch(new URL(path, baseUrl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`[integration:${label}] HTTP ${res.status}`);
  return true;
}

export function crmConfigured() {
  return !!CRM_API_URL;
}

export function erpConfigured() {
  return !!ERP_API_URL;
}

/**
 * CRM AfriFlow (crm-afrisime) : CRM_API_URL est https://…/api/integrations/site-afrisime/leads
 * (clé = SITE_AFRISIME_CRM_KEY du CRM) ou l'adresse du webhook d'une intégration créée dans
 * AfriFlow (Administration › Intégrations : https://…/api/webhooks/<id>) ; CRM_API_TOKEN est la clé. Chaque demande y devient contact, organisation, opportunité et interaction ;
 * l'identifiant du lead (x-event-id) évite les doublons lors des renvois.
 * Autre CRM : POST <CRM_API_URL>/leads avec Authorization: Bearer <CRM_API_TOKEN>.
 */
export async function sendLeadToCrm(lead: Lead) {
  if (CRM_API_URL && /\/api\/(webhooks\/[^/]+|integrations\/site-afrisime\/leads)\/?$/.test(new URL(CRM_API_URL).pathname)) {
    const res = await fetch(CRM_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': CRM_API_TOKEN ?? '', 'x-event-type': 'site.lead.created', 'x-event-id': lead.id },
      body: JSON.stringify(lead),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`[integration:crm] HTTP ${res.status}`);
    return true;
  }
  return post(CRM_API_URL, CRM_API_TOKEN, '/leads', lead, 'crm');
}

/**
 * AfriGes : POST <ERP_API_URL>/api/integrations/site-afrisime/commandes (Bearer ERP_API_TOKEN) ; la
 * commande y devient un bon de commande client « WEB-<numéro> » à valider. AfriGes ne gère que le
 * Togo (FCFA) : les commandes du Bénin et du Ghana ne sont pas transmises.
 */
export async function sendOrderToErp(order: Order) {
  if ((order.country ?? 'TG') !== 'TG') return false;
  return post(ERP_API_URL, ERP_API_TOKEN, '/api/integrations/site-afrisime/commandes', order, 'erp');
}

export type ErpCancelResult = { ok: true } | { ok: false; message: string };

/**
 * Annule dans AfriGes le bon de commande d'une commande du site (POST
 * <ERP_API_URL>/api/integrations/site-afrisime/commandes/annulation). AfriGes refuse si la
 * commande est déjà prise en charge par le dépôt (validée, en préparation…) : elle ne doit
 * alors pas être annulée sur le site non plus. Une commande inconnue d'AfriGes est annulable.
 */
export async function cancelOrderInErp(number: string, reason: string): Promise<ErpCancelResult> {
  if (!ERP_API_URL) return { ok: true };
  let res: Response;
  try {
    res = await fetch(new URL('/api/integrations/site-afrisime/commandes/annulation', ERP_API_URL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ERP_API_TOKEN ?? ''}` },
      body: JSON.stringify({ number, reason }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error('[integration:erp] annulation', number, err);
    return { ok: false, message: 'AfriGes ne répond pas : la commande n’a pas été annulée. Réessayez dans quelques minutes.' };
  }
  if (res.ok || res.status === 404) return { ok: true };
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 409 || res.status === 422) {
    return { ok: false, message: body.error || 'La commande est déjà prise en charge par le dépôt : elle ne peut plus être annulée.' };
  }
  console.error('[integration:erp] annulation', number, res.status, body);
  return { ok: false, message: 'AfriGes a refusé l’annulation : la commande n’a pas été annulée. Réessayez plus tard.' };
}
