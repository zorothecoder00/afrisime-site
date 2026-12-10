// Export CSV des commandes d'une période (tableur, comptabilité). Séparateur « ; » pour Excel en français.
import type { APIRoute } from 'astro';
import { and, desc, gte, inArray } from 'drizzle-orm';
import { adminScope } from '../../../lib/admin-scope';
import { orders } from '../../../db/schema';
import { audit } from '../../../lib/audit';
import { db } from '../../../lib/db';
import { ORDER_STATUS_LABELS } from '../../../lib/format';
import { can } from '../../../lib/roles';
import { CURRENCIES, isCurrency } from '../../../lib/currencies';

const cell = (value: unknown) => {
  const text = String(value ?? '');
  // Neutralise les formules (=, +, -, @) interprétées par les tableurs.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Montant lisible dans le tableur : FCFA entiers ; monnaies à centimes (cedis, rands…) avec deux décimales. */
const amount = (value: number, currency: string) => {
  const decimals = isCurrency(currency) ? CURRENCIES[currency].decimals : 0;
  return decimals ? (value / 10 ** decimals).toFixed(decimals).replace('.', ',') : value;
};

export const GET: APIRoute = async ({ locals, url, clientAddress, cookies }) => {
  if (!can(locals.user?.role, { order: ['read'] })) return new Response('Accès refusé.', { status: 403 });
  const days = Math.min(730, Math.max(1, Number(url.searchParams.get('periode')) || 30));
  const rows = await db
    .select()
    .from(orders)
    .where(and(gte(orders.createdAt, new Date(Date.now() - days * 86_400_000)), inArray(orders.country, adminScope(locals.user!, cookies).countries)))
    .orderBy(desc(orders.createdAt));
  const header = ['Numéro', 'Pays', 'Monnaie', 'Date', 'Statut', 'Client', 'Téléphone', 'E-mail', 'Ville', 'Livraison', 'Paiement', 'Type de prix', 'Payée le', 'Code promo', 'Sous-total', 'Remise', 'Frais de livraison', 'Total', 'Transmise ERP'];
  const lines = rows.map((o) =>
    [
      o.number,
      o.country,
      o.currency,
      o.createdAt.toISOString(),
      ORDER_STATUS_LABELS[o.status],
      o.customer.name,
      o.customer.phone,
      o.customer.email,
      o.customer.city,
      o.deliveryZone,
      o.paymentMethod,
      o.priceTypeLabel ?? '',
      o.paidAt?.toISOString() ?? '',
      o.promoCode ?? '',
      amount(o.subtotal, o.currency),
      amount(o.discount, o.currency),
      amount(o.delivery, o.currency),
      amount(o.total, o.currency),
      o.erpSyncedAt ? 'oui' : 'non',
    ]
      .map(cell)
      .join(';'),
  );
  await audit({ actorId: locals.user!.id, action: 'export-commandes', details: { jours: days, lignes: rows.length }, ipAddress: clientAddress });
  return new Response(`﻿${[header.map(cell).join(';'), ...lines].join('\r\n')}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="commandes-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
};
