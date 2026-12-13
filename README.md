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
| `/firmware/` | `pages/firmware/`, `theme/firmware.html`, with the firmware look-up ([portal/README.md](portal/README.md#firmware-downloads)) |
| `/imprint/`, `/privacy/`, `/terms/` | `pages/*.md`, `theme/legal.html` |

## Where things are

- **Display variants, distributors and the header navigation** are data in `mkdocs.yml` under `extra:`.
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
