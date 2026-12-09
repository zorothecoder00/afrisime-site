// Envoi d'une image du back-office, une par requête (l'hébergeur limite chaque requête à 4,5 Mo) :
//   POST /api/admin/media   multipart : file (image), alt (facultatif)
//   → 201 { id, thumb }
// Utilisé par les champs « plusieurs photos » des formulaires (src/scripts/admin.ts) : le formulaire
// n'envoie ensuite que les identifiants (champ « <nom>Ids », relu par uploadedImageIds).
import type { APIRoute } from 'astro';
import { denyApi, str } from '../../../lib/admin';
import { imageUrl, storeUpload, UploadError } from '../../../lib/media';
import { json } from '../../../lib/server';

export const POST: APIRoute = async ({ request, locals }) => {
  // Même règle que la médiathèque : permission contenus ou catalogue.
  const denied = denyApi(request, locals.user, { content: ['update'] }) && denyApi(request, locals.user, { catalog: ['update'] });
  if (denied) return denied;
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!form || !file || typeof file === 'string') return json({ error: 'Aucun fichier reçu.' }, 400);
  try {
    const stored = await storeUpload(file, { uploadedBy: locals.user!.id, alt: str(form, 'alt', 300) });
    if (stored.kind !== 'image') return json({ error: 'Image attendue.' }, 422);
    return json({ id: stored.id, thumb: imageUrl(stored.id, 'mini') }, 201);
  } catch (err) {
    return json({ error: err instanceof UploadError ? err.message : `« ${file.name} » n'a pas pu être enregistrée.` }, 422);
  }
};
