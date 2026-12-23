// What the shared tests (general / browser) need to know about this site.
const paths = ['', 'about/', 'projects/', 'posts/', 'posts/forging-a-new-path/']

export const site = {
  origin: 'https://forge-tech.dev',
  dist: 'public',
  cname: false,
  pages: ['en', 'de', 'hr'].flatMap((lang) => [
    ...paths.map((p) => ({ path: `/${lang}/${p}`, lang, indexable: true, minText: 60, jsonLd: p !== 'posts/' })),
    { path: `/${lang}/tags/`, lang, indexable: false, minText: 60, jsonLd: false },
    { path: `/${lang}/pay/`, lang, indexable: false, minText: 60, jsonLd: true },
  ]),
  // axe rules switched off here, and why.
  axeOff: { 'color-contrast': 'the muted links are below 4.5:1; changing them is a design decision' },
}
