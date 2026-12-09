// Pays de la boutique pour ce visiteur (cookie posé par src/middleware.ts). Appelé par les pages
// mises en cache lors d'une première visite, pour afficher le bon pays dans l'en-tête.
import type { APIRoute } from 'astro';
import { json } from '../../lib/server';

export const GET: APIRoute = ({ locals }) => json({ country: locals.country });
