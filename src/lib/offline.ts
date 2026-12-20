/** Apoio ao modo offline. Só roda no navegador. */

export const PAGES_CACHE = "pulse-pages";
export const AUDIO_CACHE = "pulse-audio";

export async function clearOfflineData() {
  if (typeof caches === "undefined") return;
  await Promise.all([PAGES_CACHE, AUDIO_CACHE, "pulse-images"].map((k) => caches.delete(k)));
}

export interface PackItem {
  id: string;
  mediaUrl: string | null;
  imageUrl: string | null;
}

export interface PackResult {
  pages: number;
  audioOk: number;
  audioTotal: number;
  bytes: number;
}

/** Guarda as páginas principais e o áudio dos podcasts salvos que a fonte deixa baixar. */
export async function prepareOfflinePack(items: PackItem[], onProgress?: (done: number, total: number) => void): Promise<PackResult> {
  const pages = await caches.open(PAGES_CACHE);
  const audio = await caches.open(AUDIO_CACHE);
  const urls = ["/", "/feed", "/library", "/tracks"];
  const audioItems = items.filter((i) => i.mediaUrl);
  const total = urls.length + audioItems.length;
  let done = 0;
  let bytes = 0;
  let pagesOk = 0;
  let audioOk = 0;

  for (const u of urls) {
    try {
      const res = await fetch(u, { credentials: "same-origin" });
      if (res.ok) {
        await pages.put(u, res.clone());
        pagesOk++;
      }
    } catch {
      /* sem rede: segue */
    }
    onProgress?.(++done, total);
  }

  for (const it of audioItems) {
    try {
      if (!(await audio.match(it.mediaUrl!))) {
        const res = await fetch(it.mediaUrl!, { mode: "cors" });
        if (res.ok) {
          const copy = res.clone();
          bytes += (await copy.arrayBuffer()).byteLength;
          await audio.put(it.mediaUrl!, res);
          audioOk++;
        }
      } else {
        audioOk++;
      }
    } catch {
      /* a fonte não permite baixar (CORS) ou caiu a rede */
    }
    onProgress?.(++done, total);
  }
  return { pages: pagesOk, audioOk, audioTotal: audioItems.length, bytes };
}
