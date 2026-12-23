# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The marketing/blog site for **forge-tech.dev**, a solo tech-consulting business (custom software, IT consulting, automation, support). It is a **Hugo static site** built on the **hermit-v2** theme (a minimal single-column blog theme), served in three languages (en / de / hr) with English as default.

## Commands

Hugo is not installed in this environment by default — install the **extended** build (Dart Sass is required because SCSS is compiled at build time). CI pins Hugo `0.172.4`, which has no built-in LibSass, so `sass` (Dart Sass) must be on `PATH`. The vendored theme still emits a few deprecation warnings; they are harmless against the pinned version. Dart Sass 2 no longer evaluates `darken()`/`lighten()`: use literal colors.

```bash
hugo server -D              # local dev server with drafts, live reload → localhost:1313
hugo server                 # dev server without drafts
hugo --gc --minify          # production build → ./public (matches CI)
hugo new content posts/my-post.md   # scaffold a post from archetypes/posts.md
```

**PR checks** (`.github/workflows/ci.yaml`, mirror these locally before pushing):
```bash
hugo --gc --minify --baseURL "https://forge-tech.dev/"   # must build clean
npx markdownlint-cli2 "content/**/*.md"                  # config: .markdownlint.jsonc
htmltest -c .htmltest.yml                                # link/asset check against ./public (build first)
npm ci && npm test                                       # reads ./public (build first, with the production baseURL)
```
`package.json` is only for the tests; markdownlint runs via `npx`, htmltest via its GitHub action. Locally,
`CHROMIUM_PATH=/usr/bin/google-chrome npm test` skips the Playwright browser download.

- `tests/general.test.mjs`, `browser.test.mjs` and `lib.mjs` are the same in all ten sites: a change to one goes in all of them.
- `tests/page.test.mjs` holds this site's own rules. `tests/site.config.mjs` holds its pages: a new page or post needs a line there.
- When a test fails, fix the page, not the test, unless the rule itself changed.

## Deployment & CI

- `.github/workflows/hugo.yaml` (deploy) builds with Hugo extended + Dart Sass and publishes `./public` to **GitHub Pages** on every push to `main` (or manual dispatch). `TZ=Europe/Vienna`.
- `.github/workflows/ci.yaml` (validation) runs on **pull requests** and non-`main` pushes: markdownlint → Hugo build → htmltest → `npm test`. Keep it green before merging.
- Actual git `origin` is **GitHub** (`Forge-Tech-Code/forge-tech-dot-dev`). **The repo is public:** no client prices, client billing status or other private notes in it. There is a `.tofu/` OpenTofu/Terraform setup referenced in `.gitignore` (not committed) — infra lives outside this repo.

## Architecture & layout resolution

Hugo resolves a template from the repo-root `layouts/` first, then falls back to `themes/hermit-v2/layouts/`. **The theme is vendored** (committed files under `themes/hermit-v2/`, *not* a git submodule — there is no `.gitmodules`). Don't hand-edit files under `themes/`; to customize a template, add/override it in root `layouts/`.

Root `layouts/` contains **only genuine overrides** (everything else is inherited from the theme):
- `_default/baseof.html` — adds `<link rel="canonical">` + `hreflang` alternates (incl. `x-default`) to `<head>`; the **early theme-setter `<script>`** in `<head>` (sets `data-theme` before paint); and the **toggle click-handler `<script>`** before `</body>`.
- `index.html` — homepage; **deliberately minimal/"mysterious"**: title + `homeSubtitle` tagline + a `#home-tools` row (projects · blog links, language switcher, theme toggle). The links are the **first two entries of the main menu**. About and the social icons are intentionally not on the homepage (the full nav lives in the header on inner pages).
- `partials/header.html` — adds the language switcher + theme toggle (desktop + mobile).
- `partials/language-switcher.html` — **local.** Renders `EN · DE · HR`, linking each language's translation of the current page (falls back to that language's home). Shown only when >1 language exists.
- `partials/theme-toggle.html` — **local.** The sun/moon light-dark button (`#theme-toggle`); icon swaps via CSS on `[data-theme]`.
- `partials/site-meta.html` — favicon/meta `<head>` block, trimmed to reference only the favicons that exist in `static/`; default `theme-color` is the dark bg.
- `partials/footer.html` — theme attribution/copyright removed.
- `partials/scroll-to-top.html`, `_default/_markup/render-heading.html` — accessibility fixes: a name for the link, no duplicate ids, no keyboard stop on hidden anchors.
- `partials/social-share.html` — email-share link uses `mailto:info@forge-tech.dev`.

When you override another theme partial, copy it from `themes/hermit-v2/layouts/partials/` into root `layouts/partials/` and edit there.

### Theming (dark default + light toggle)

Colors are **runtime CSS custom properties**, not fixed Sass values. `style.scss` defines `:root { --bg/--surface/--text/--text-muted/--border }` as the **dark default** (also the no-JS fallback) and `:root[data-theme="light"] { … }` as the paper override. The themeable Sass vars in `_colors.scss` are set to `var(--…)` (e.g. `$html-background: var(--bg)`), so **don't wrap those in Sass color functions** (`darken()`/`rgba()`) — that breaks compilation (the scrollbar vars are kept static for this reason). `baseof.html`'s inline scripts set/persist `data-theme` (default `dark`) in `localStorage` and update the `theme-color` meta. Code blocks stay dark in both themes (see below).

## Content model

- `content/` holds Markdown. `content/posts/` are blog posts (list at `/posts/`); `content/projects.md` (apps, maintained websites, side quests) and `content/about.md` are standalone pages. A new project goes into all three `projects*.md` files as a `project` card (local shortcodes in `layouts/shortcodes/`), with a 640x400 screenshot in `static/images/projects/`. Front matter is mixed TOML (`+++`) and YAML (`---`) — both are valid, match the existing file when editing.
- `content/pay*.md` (`/en/pay/`) is the client billing page: unlisted, `noindex` and out of the sitemap and RSS feed (`build.list`), linked only from client emails. Its button is the Stripe no-code customer portal login link (Dashboard → Settings → Billing → Customer portal). It must be the live link, not a sandbox one (`/login/test_…`), in all three files. The cancellation terms on it must match the portal's settings (cancels at the end of the paid period).
- Site config is **`config.toml`** (not `hugo.toml`). Theme behavior is almost entirely config-driven — see `themes/hermit-v2/hugo.toml.example` for every available `[params.*]` flag and what it does before adding template logic.
- Multilingual: `[languages]` en/de/hr in `config.toml`; UI strings live in `i18n/{en,de,hr}.toml`, menu labels in `[[languages.<lang>.menus.main]]` in `config.toml`. Any new user-facing template string must be added to all three `i18n` files, not hardcoded. `defaultContentLanguageInSubdir = true` means URLs are prefixed `/en/`, `/de/`, `/hr/`.
- **Translated content uses language-suffixed filenames** next to the English source: `about.md` → `about.de.md` / `about.hr.md`, `posts/first-post.md` → `first-post.de.md` / `.hr.md`, etc. Keep front-matter keys identical across variants and translate the values; keep `slug` the same so the language switcher can pair them. The de/hr translations are machine-translated. The owner has checked the billing page (2026-12-23); the other pages are still pending review.
- **SEO:** page titles, descriptions and structured data come from front matter (`description`), `homeTitle`/`description` per language in `config.toml`, and `layouts/partials/webschema.html`. Give every new page a `description`. `robots.txt` is `layouts/robots.txt`; the sitemap is Hugo's own, with "last changed" dates from git; tag pages are `noindex` and left out of it through the `[[cascade]]` in `config.toml`. `static/llms.txt` is written by hand: **update it when a project or main page changes.** Link previews use `static/images/social-card.png` (1200×630); `og-cover.png` is the faded homepage logo (`bgImg`). Any asset referenced by templates must live in `static/` — the repo-root `images/` dir is **not** published by Hugo.

## Styling & JS

- SCSS in `assets/scss/`, entry point `style.scss` which imports the partials (`_colors`, `_fonts`, `_syntax`, `_admonition`, `_gallery`, etc.). Compiled by Hugo Pipes at build — edit SCSS, not compiled CSS.
- **Theming is runtime (dark default / light toggle)** — see the "Theming" subsection above. Code blocks intentionally stay dark in both themes (the `$syntax-*`/`$pre-*`/`$code-background` vars are static, not themed) because `_syntax.scss` token colors are tuned for a dark background — don't flip those without retuning `_syntax.scss`.
- **Fonts** (`_fonts.scss`): `$fonts` is a clean sans system stack for body; `$display-fonts` is a restrained monospace applied to headings, the site brand, and the home tagline for a subtle typewriter voice (body stays sans for readability). `$title-font` is only for the big homepage title, self-hosted in `static/fonts/`.
- Vanilla JS in `assets/js/` (`main.js`, `gallery.js`, `code-copy.js`, `scrollwatcher.js`, `link-share.js`, `mathjax-assistant.js`) — no framework, no bundler; bundled via Hugo. `resources/_gen/` (Hugo's asset cache) is generated and now gitignored.
- Content features via theme shortcodes: `figure`, `gallery`, `admonition`; Mermaid and MathJax wire through theme partials and render hooks in `themes/hermit-v2/layouts/_default/_markup/`.
