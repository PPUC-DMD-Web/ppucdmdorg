# ppucdmd.org

Source of [ppucdmd.org](https://ppucdmd.org), the website of PPUC/DMD: a full-colour replacement dot
matrix display for real and virtual pinball machines. The open-source [PPUC](https://ppuc.org) project is
not involved in anything commercial.

The site is built with [MkDocs](https://www.mkdocs.org/) and its own theme in `theme/`.

## Pages

| URL | Source |
| --- | --- |
| `/` | `pages/index.md`, `theme/home.html` |
| `/displays/`, `/displays/<id>/` | `pages/displays/`, `theme/displays.html`, `theme/display.html` |
| `/serum/` and below | `pages/serum/`, `theme/serum*.html`, generated from `data/serum/` |
| `/serum/authors/edit/` | The author portal ([portal/README.md](portal/README.md)) |
| `/about/` | `pages/about.md`, `theme/story.html` |
| `/distributors/` | `pages/distributors.md`, `theme/distributors.html` |
| `/docs/` | `pages/docs/index.md`, `theme/docs.html`: a card per docs section |
| `/docs/<section>/` | `pages/docs/<section>/index.md`, `theme/docs-section.html`: the section's pages, with `lookup: true` on the section the firmware look-up below them ([portal/README.md](portal/README.md#firmware-downloads)) |
| `/docs/<section>/<page>/` | `pages/docs/<section>/`, `theme/doc.html`; `<!-- firmware-find -->` in a guide places the firmware look-up there (`theme/partials/firmware-find.html`) |
| `/firmware/` and below | `pages/firmware/`: the old firmware pages, now `theme/redirect.html` pages that send visitors on to `/docs/firmware/` |
| `/imprint/`, `/privacy/`, `/terms/` | `pages/*.md`, `theme/legal.html` |

## Where things are

- **Display variants, distributors, the docs pages and the header navigation** are data in `mkdocs.yml` under
  `extra:`. A new docs page goes into the folder of its section in `pages/docs/`
  with `template: doc.html`, and into `pages:` of that section in `extra.docs`, so the docs pages, the sidebar and the
  previous/next links show it.
- **ZeDMD firmware** for the firmware picker on `/docs/virtual-pinball/zedmd/` goes in
  `pages/docs/virtual-pinball/files/`: unpack the `ZeDMD-RP2350_*_PPUCDMD` artifacts of the ZeDMD build there, so
  each has its folder with `firmware.uf2` and `firmware-update.uf2`. Then set the new version in
  `pages/docs/virtual-pinball/zedmd.md`, in two places: the firmware picker (`zf-version`, with
  the link to the build) and the menu (`data-version`).
- **DMDreader firmware** for the download in the REV 1A & REV 1B guide goes in `pages/docs/firmware/files/`:
  `dmdreader-rp2040.uf2`, the RP2040 `.uf2` file of a DMDreader build (github.com/PPUC/dmdreader). Then set the new
  version in `pages/docs/firmware/rev1.md`, in the version line (`zf-version`: version, release link and
  release date) and the download's file name.
  Distributor logos go into `theme/assets/img/distributors/`, dot matrix frames (`.raw`) into
  `theme/assets/dmd/`.
- **Serum authors and colorizations:** one file per author, `data/serum/authors/<id>.yml`;
  `data/serum.yml` explains the fields. `hooks/serum.py` generates the author, colorization and display
  pages from them. Pictures are in `theme/assets/img/authors/` and `theme/assets/img/serum/`.
- **Operator details** for the Imprint, Privacy and Terms pages are in `mkdocs.yml` under `extra.legal`.
  When the Privacy or Terms text changes, update `extra.legal.updated`.

The site loads nothing from other websites: fonts and pictures are served from the site itself, and there
is no tracking. The author portal and the firmware look-up are the only parts that talk to another
service; the Privacy page describes them. Adding an external service means updating that page too.

## Build and run locally

1. `python3 -m venv venv`
2. `source venv/bin/activate` (Windows: `.\venv\Scripts\activate`)
3. `pip install -r requirements.txt`
4. `mkdocs serve` and open http://localhost:8000, or `mkdocs build` to build into `site/`

## Deployment

`.github/workflows/deploy.yml` builds `main` and publishes it to GitHub Pages. The repo variables
`PORTAL_API` and `FIRMWARE_API` turn on the author portal and the firmware look-up.

## License

The [MIT License](LICENSE.md) covers only the source code of this website. It does not cover the PPUC/DMD
firmware or any firmware file offered for download, and it does not cover the Serum colorizations: each
colorization comes with the license its author chose, shown on its page.
