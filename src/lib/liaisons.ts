// Tableau de bord « Liaisons » : chiffres du site, d'AfriGes et du CRM AfriFlow sur la boutique en
// ligne et les demandes. AfriGes et le CRM sont interrogés en lecture seule, avec les clés déjà
// utilisées pour leurs échanges (ERP_API_URL / ERP_API_TOKEN, CRM_API_URL / CRM_API_TOKEN).
import { CRM_API_TOKEN, CRM_API_URL, ERP_API_TOKEN, ERP_API_URL } from 'astro:env/server';

export type AfrigesSummary = {
  jours: number;
  commandes: { statut: string; nombre: number; montant: number }[];
  delaiValidationHeures: number | null;
  lignesHorsCatalogue: number;
  aValider: { reference: string; client: string; montant: number; depuis: string; horsCatalogue: number }[];
};

export type CrmSummary = {
  jours: number;
  contacts: number;
  opportunites: { statut: string; nombre: number; montant: number }[];
  aTraiter: { nom: string; depuis: string }[];
};

/** Statuts AfriGes d'un bon de commande, dans l'ordre du circuit. */
export const AFRIGES_STATUTS: [string, string][] = [
  ['SOUMISE', 'Soumise'],
  ['EN_VALIDATION', 'À valider'],
  ['VALIDEE', 'Validée'],
  ['EN_PREPARATION', 'En préparation'],
  ['LIVREE', 'Expédiée'],
  ['CLOTUREE', 'Livrée'],
  ['REJETEE', 'Rejetée'],
  ['ANNULEE', 'Annulée'],
];

/** Étapes d'une opportunité dans le CRM. */
export const CRM_STATUTS: [string, string][] = [
  ['NOUVEAU', 'Nouvelle (à traiter)'],
  ['QUALIFICATION', 'Qualification'],
  ['PROPOSITION', 'Proposition'],
  ['NEGOCIATION', 'Négociation'],
  ['GAGNEE', 'Gagnée'],
  ['PERDUE', 'Perdue'],
];

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function getJson<T>(url: URL, headers: Record<string, string>): Promise<Result<T>> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, error: 'injoignable' };
  }
}

export async function afrigesSummary(jours: number): Promise<Result<AfrigesSummary>> {
  if (!ERP_API_URL || !ERP_API_TOKEN) return { ok: false, error: 'non configuré' };
  const url = new URL('/api/integrations/site-afrisime/tableau-de-bord', ERP_API_URL);
  url.searchParams.set('jours', String(jours));
  return getJson(url, { Authorization: `Bearer ${ERP_API_TOKEN}` });
}

export async function crmSummary(jours: number): Promise<Result<CrmSummary>> {
  if (!CRM_API_URL || !CRM_API_TOKEN) return { ok: false, error: 'non configuré' };
  const url = new URL('/api/integrations/site-afrisime/tableau-de-bord', CRM_API_URL);
  url.searchParams.set('jours', String(jours));
  return getJson(url, { 'x-api-key': CRM_API_TOKEN });
}
