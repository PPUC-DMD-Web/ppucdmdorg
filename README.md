# ppucdmd.org

Source of [ppucdmd.org](https://ppucdmd.org), the website of PPUC/DMD: a full-colour replacement dot
matrix display for real and virtual pinball machines. It uses libraries maintained by
[PPUC](https://ppuc.org), the open-source Pinball Power-Up Controller project, which is not involved in
selling the displays.

## Structure

| URL | Page |
| --- | --- |
| `/` | Home: hero, specifications and the display line-up (`pages/index.md`, `theme/home.html`) |
| `/displays/` | The display line-up (`pages/displays/index.md`, `theme/displays.html`) |
| `/displays/<id>/` | One display: where to buy it and its colorizations (generated, `theme/display.html`) |
| `/serum/` | Serum (`pages/serum/index.md`, `theme/serum.html`) |
| `/serum/colorizations/` | All colorizations (`pages/serum/colorizations.md`, `theme/serum-list.html`) |
| `/serum/colorizations/<slug>/` | One colorization with its screenshots (generated, `theme/serum-colorization.html`) |
| `/serum/authors/`, `/serum/authors/<id>/` | Colorization authors and their profiles (generated, `theme/serum-author*.html`) |
| `/serum/authors/edit/` | The author portal; without `PORTAL_API` a form that opens a GitHub issue (`theme/serum-edit.html`, [portal/README.md](portal/README.md)) |
| `/about/` | About with the storyline (`pages/about.md`, `theme/story.html`, pictures in `pages/img/`); the old `/idea/` redirects here (`pages/idea/index.html`) |
| `/distributors/` | Distributors (`pages/distributors.md`, `theme/distributors.html`) |
| `/firmware/` | Docs: firmware & updates, with `rev3/` and `legacy/` guides (`pages/firmware/`, `theme/firmware.html`) |
| `/imprint/`, `/privacy/`, `/terms/` | Imprint, Privacy policy and Terms of use (`pages/*.md`, `theme/legal.html`) |

The site is run by a business, so it needs an Imprint (article 3:15d of the Dutch Civil Code) and a
Privacy policy (GDPR). The Terms of use are optional. All three pages share the operator details in
`mkdocs.yml` under `extra.legal`. A value starting with `TODO` shows a warning on the pages, and the deploy
fails on one starting with `"TODO:`. When the Privacy or Terms text changes, update `extra.legal.updated`.

Keep the site free of third-party requests (web fonts, embeds, analytics): fonts are served from
`theme/assets/fonts/`, so the Privacy page can say that only the host, GitHub Pages, receives data while
someone browses. Adding an external service, or a new kind of outbound link, means updating that page. The
author portal is the one exception; the Privacy page describes it while `PORTAL_API` is set.

The site is built with [MkDocs](https://www.mkdocs.org/) and its own small theme in `theme/`. Pages are
Markdown files in `pages/`. The display variants, the distributors and the header navigation are data in
`mkdocs.yml` under `extra:`, so adding a distributor or a display size only needs a change there.
Distributor logos go into `theme/assets/img/distributors/`, dot matrix frames (`.raw`) into
`theme/assets/dmd/`.

Each Serum author has a file `data/serum/authors/<id>.yml` with their profile and the colorizations they are
the main author of; `data/serum.yml` explains the fields and holds the licenses and defaults. `hooks/serum.py`
reads them (through `tools/serum_data.py`) and generates the author, colorization and display pages
(`hooks/anchors.py` only tells the link check about anchors that templates add). Authors change their own
file through the author portal, see [portal/README.md](portal/README.md); author pictures and banners are in
`theme/assets/img/authors/`. A colorization's backglass picture is
`theme/assets/img/serum/backglass/<name>.webp` (sources in `data/backglass.yml`), its screenshots are
`theme/assets/img/serum/shots/<slug>/*.webp`, and `displays:` says which displays it is made for.

`source/` holds working files for the artwork (photos, cutouts), on your own computer only: it is not in
the repo (`.gitignore`) and not part of the built site.

## Build / run locally

1. `python3 -m venv venv`
2. `source venv/bin/activate` or `.\venv\Scripts\activate`
3. `pip install -r requirements.txt`
4. `mkdocs serve` and open `http://localhost:8000`, or `mkdocs build` to build into `site/`

## Deployment

The `main` branch is built and deployed to GitHub Pages by `.github/workflows/deploy.yml`. In the repo's
Settings > Pages, the source is "GitHub Actions" and the custom domain is `ppucdmd.org`. The repo variable
`PORTAL_API` turns the author portal on. Its submissions arrive as pull requests that
`.github/workflows/portal.yml` applies and, for verified authors, merges, which deploys the site.
