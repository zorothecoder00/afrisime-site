// Taux de change de la boutique (Paramètres › Devises) : unités de chaque monnaie pour 1 FCFA.
// Mis à jour chaque jour par la tâche planifiée (/api/cron/sync) depuis un service public de taux
// (open.er-api.com, sans clé, données quotidiennes), sauf les taux fixés à la main dans Paramètres.
import { CURRENCY_CODES, DEFAULT_RATES, type Currency, type Rates } from './currencies';
import { getSettings, saveSettings } from './settings';

const RATES_URL = 'https://open.er-api.com/v6/latest/XOF';

/** Taux en vigueur : ceux enregistrés, sinon les taux par défaut. */
export async function getRates(): Promise<Record<Currency, number>> {
  const { currencies } = await getSettings();
  return { ...DEFAULT_RATES, ...(currencies?.rates ?? {}) };
}

/**
 * Récupère les taux du jour et les enregistre (sauf monnaies fixées à la main). Renvoie le nombre de
 * monnaies mises à jour, ou une erreur lisible.
 */
export async function refreshRates(actorId: string | null): Promise<{ updated: number } | { error: string }> {
  let data: { result?: string; rates?: Record<string, number> };
  try {
    const res = await fetch(RATES_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { error: `Service des taux indisponible (HTTP ${res.status}).` };
    data = await res.json();
  } catch {
    return { error: 'Service des taux injoignable.' };
  }
  if (data.result !== 'success' || !data.rates) return { error: 'Réponse inattendue du service des taux.' };
  const current = (await getSettings()).currencies ?? { rates: {}, fixed: [], updatedAt: '' };
  const rates: Rates = { ...current.rates };
  let updated = 0;
  for (const c of CURRENCY_CODES) {
    const rate = data.rates[c];
    if (c === 'XOF' || current.fixed.includes(c) || !(rate > 0)) continue;
    rates[c] = rate;
    updated++;
  }
  await saveSettings('currencies', { ...current, rates, updatedAt: new Date().toISOString() }, actorId);
  return { updated };
}
