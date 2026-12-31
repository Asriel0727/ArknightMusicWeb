const POPLOONG_HOME_URL = 'https://poploongwiki.pages.dev/';

export { POPLOONG_HOME_URL };

export function extractPoploongCatalogueUrl(html) {
  const linkTag = html.match(/<link\b[^>]*>/giu)
    ?.find((tag) => /\bid=["']catalogue-preload["']/iu.test(tag));
  const href = linkTag?.match(/\bhref=["']([^"']+)["']/iu)?.[1];
  if (!href) throw new Error('Poploong homepage does not expose a catalogue-preload URL');

  const url = new URL(href, POPLOONG_HOME_URL);
  if (url.origin !== new URL(POPLOONG_HOME_URL).origin || !url.pathname.endsWith('.json')) {
    throw new Error(`Poploong catalogue URL is invalid: ${url.href}`);
  }
  return url.href;
}
