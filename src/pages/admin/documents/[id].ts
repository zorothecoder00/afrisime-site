// Documents privés joints aux demandes (B2B, fournisseurs, réclamations) : équipe uniquement,
// et seulement pour les demandes des pays rattachés au membre de l'équipe (src/lib/admin-scope.ts).
import type { APIRoute } from 'astro';
import { sql } from 'drizzle-orm';
import { leads } from '../../../db/schema';
import { adminScope, inScope } from '../../../lib/admin-scope';
import { audit } from '../../../lib/audit';
import { db } from '../../../lib/db';
import { readFile } from '../../../lib/media';
import { can } from '../../../lib/roles';

export const GET: APIRoute = async ({ params, locals, clientAddress, cookies }) => {
  const me = locals.user;
  if (!me || !can(me.role, { lead: ['read'] })) return new Response('Accès refusé.', { status: 403 });
  const id = params.id ?? '';
  if (!/^[\w-]{1,40}$/.test(id)) return new Response('Document introuvable.', { status: 404 });
  // Demande à laquelle le document est joint : son pays doit être visible par ce membre de l'équipe.
  const [lead] = await db
    .select({ country: leads.country })
    .from(leads)
    .where(sql`${leads.attachments} @> ${JSON.stringify([id])}::jsonb`)
    .limit(1);
  if (lead && !inScope(adminScope(me, cookies), lead.country)) return new Response('Document d’un pays qui ne vous est pas rattaché.', { status: 403 });
  const file = await readFile(id);
  if (!file) return new Response('Document introuvable.', { status: 404 });
  await audit({ actorId: me.id, action: 'document-consulte', target: file.id, ipAddress: clientAddress });
  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mime,
      'Content-Disposition': `attachment; filename="${file.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
