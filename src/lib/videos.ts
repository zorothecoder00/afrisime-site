// Vidéos des fiches produit et des contenus Média : fichiers MP4 / WebM envoyés (4 Mo maximum,
// servis par /video/<id>) ou liens YouTube, Vimeo ou https vers un MP4 / WebM.
// Côté public : lecteur avec commandes (VideoPlayer.astro). Côté back-office : bloc VideosField.astro.
import type { ShowcaseVideo } from '../db/schema';
import { rows, str } from './admin';
import { videoEmbedUrl } from './content';
import { storeVideo, UploadError } from './media';

export type { ShowcaseVideo };
export const MAX_ITEM_VIDEOS = 6;

/** Source lisible d'une vidéo : fichier (<video>) ou lecteur intégré (<iframe>), avec commandes. */
export function playableSource(v: Pick<ShowcaseVideo, 'mediaId' | 'url'>): { kind: 'file' | 'embed'; src: string } | null {
  if (v.mediaId) return { kind: 'file', src: `/video/${v.mediaId}` };
  const url = v.url?.trim();
  if (!url) return null;
  if (/^https:\/\/.+\.(mp4|webm)(\?.*)?$/i.test(url)) return { kind: 'file', src: url };
  const embed = videoEmbedUrl(url);
  return embed ? { kind: 'embed', src: embed } : null;
}

/** Vidéos lisibles uniquement (liens non reconnus écartés). */
export function playableVideos(videos: ShowcaseVideo[] | null | undefined) {
  return (videos ?? []).flatMap((v) => {
    const source = playableSource(v);
    return source ? [{ ...v, source }] : [];
  });
}

/**
 * Lit le bloc « Vidéos » d'un formulaire du back-office : vidéos gardées (<prefix>[i][…], case
 * « Retirer »), puis nouvelle vidéo (<prefix>File ou <prefix>Url, titre <prefix>Title).
 */
export async function readVideosForm(form: FormData, prefix: string, uploadedBy: string | null, max = MAX_ITEM_VIDEOS) {
  const errors: string[] = [];
  const videos: ShowcaseVideo[] = rows(form, prefix)
    .filter((r) => r.remove !== 'on' && (r.mediaId || r.url))
    .map((r) => ({ title: (r.title ?? '').slice(0, 120), mediaId: (r.mediaId ?? '').slice(0, 40), url: (r.url ?? '').slice(0, 500) }));
  const file = form.get(`${prefix}File`);
  const url = str(form, `${prefix}Url`, 500);
  const title = str(form, `${prefix}Title`, 120);
  if (file && typeof file !== 'string' && file.size > 0) {
    try {
      videos.push({ title, mediaId: await storeVideo(file, uploadedBy), url: '' });
    } catch (err) {
      errors.push(err instanceof UploadError ? err.message : "La vidéo n'a pas pu être enregistrée.");
    }
  } else if (url) {
    if (!playableSource({ mediaId: '', url })) errors.push('Lien vidéo non reconnu : collez un lien YouTube, Vimeo, ou l’adresse https d’un fichier MP4 / WebM.');
    else videos.push({ title, mediaId: '', url });
  }
  if (videos.length > max) errors.push(`${max} vidéos maximum.`);
  return { videos: videos.slice(0, max), errors };
}

/** Vidéos lisibles d'un contenu Média : ses vidéos, précédées de l'ancien lien unique s'il n'y figure pas. */
export function contentVideos(c: { videos?: ShowcaseVideo[] | null; videoUrl?: string | null }) {
  const list: ShowcaseVideo[] = [...(c.videos ?? [])];
  if (c.videoUrl && !list.some((v) => v.url === c.videoUrl)) list.unshift({ title: '', mediaId: '', url: c.videoUrl });
  return playableVideos(list);
}
