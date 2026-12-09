// Logos des partenaires, affichés en bas de la page Partenaires et gérés dans le back-office
// (Logos partenaires). Enregistrés dans la ligne `partner-logos` de la table `settings` : aucun par défaut.
import { eq } from 'drizzle-orm';
import { settings } from '../db/schema';
import { cached, invalidate } from './cache';
import { db } from './db';

export type PartnerLogo = {
  id: string;
  /** Nom du partenaire (texte alternatif du logo). */
  name: string;
  /** Image du logo (médiathèque). */
  imageId: string;
  /** Site du partenaire, facultatif : le logo devient un lien. */
  url: string;
  position: number;
  published: boolean;
};

const KEY = 'partner-logos';

function isPartnerLogo(value: unknown): value is PartnerLogo {
  const l = value as PartnerLogo;
  return !!l && typeof l.id === 'string' && typeof l.name === 'string' && typeof l.imageId === 'string';
}

/** Tous les logos (back-office), par ordre d'affichage. */
export function listPartnerLogos(): Promise<PartnerLogo[]> {
  return cached('partner-logos', 60_000, async () => {
    const [row] = await db.select().from(settings).where(eq(settings.key, KEY));
    const logos = Array.isArray(row?.value) ? (row.value as unknown[]).filter(isPartnerLogo) : [];
    return logos.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  });
}

/** Logos visibles sur la page publique. */
export async function listPublishedPartnerLogos() {
  return (await listPartnerLogos()).filter((l) => l.published && l.imageId);
}

export async function savePartnerLogos(logos: PartnerLogo[], actorId: string) {
  await db
    .insert(settings)
    .values({ key: KEY, value: logos, updatedBy: actorId })
    .onConflictDoUpdate({ target: settings.key, set: { value: logos, updatedBy: actorId, updatedAt: new Date() } });
  invalidate('partner-logos');
}

/** Nombre de logos qui utilisent une image (une image utilisée ne peut pas être supprimée des Médias). */
export async function partnerLogoUsage(mediaId: string) {
  return (await listPartnerLogos()).filter((l) => l.imageId === mediaId).length;
}
