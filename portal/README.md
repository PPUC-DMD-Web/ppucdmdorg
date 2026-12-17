# The author portal and the firmware look-up

Two small Cloudflare Workers do what the static site cannot:

- **The author portal** (`portal/worker.js`): authors of Serum colorizations sign in with GitHub at
  `/serum/authors/edit/` and change their profile and colorizations.
- **The firmware look-up** (`portal/firmware-worker.js`): customers type their device's Product ID on
  `/docs/firmware/` and download the firmware made for it.

They are separate on purpose: the look-up is public and needs no account, so it never holds the portal's
GitHub keys.

## The author portal

```
 the portal page ──────► portal worker (Cloudflare) ──────► GitHub
 (static, on the site)    · sign-in with GitHub              · draft release with the .cROMc file
                          · file upload                      · branch portal/<login> + pull request
                                                                        │
                          .github/workflows/portal.yml ◄────────────────┘
                          · tools/portal_apply.py applies the change to data/serum/authors/<id>.yml
                          · builds the site to check it
                          · verified author: merges, and the site is deployed
                          · anyone else: labelled "portal: review"; a reviewer adds "portal: approved"
                            and .github/workflows/portal-approve.yml merges it
```

An author is **verified** when their file in `data/serum/authors/` has `github: <their login>`. A first
submission (a new author, or claiming an existing profile) is always reviewed, and merging it verifies
them. After that, their changes to their own profile and colorizations go live by themselves. Removing a
colorization or changing its authors is always reviewed.

An uploaded `.cROMc` file waits in a draft release and is published when its pull request is merged, or
deleted when it is closed.

### Reviewing

Reviewers need the **Triage** role on the repo, not Write: they can label and close pull requests, but not
push or merge.

- **Publish:** add the label `portal: approved` to a pull request that has the label `portal: review`. The
  workflow builds the site with it and merges it. If that fails, it takes the label off again and says why
  in a comment.
- **Refuse:** close the pull request.

If nothing happens, the pull request conflicts with a newer change on the site: the author has to send it
again from the portal.

Reload the page before approving: the label approves what the author sent last. It does nothing on a pull
request that is not from the portal.

### Files

| File | What it is |
| --- | --- |
| `theme/partials/portal.html`, `theme/assets/js/portal.js` | The portal page |
| `hooks/serum.py` | Writes `/serum/portal-data.json`, the data the portal page starts from |
| `portal/worker.js` | The worker |
| `.github/workflows/portal.yml` | Applies, checks and merges a submission |
| `.github/workflows/portal-approve.yml` | Merges a submission a reviewer approved |
| `tools/portal_apply.py` | Applies a submission, and decides if it needs a review |
| `tools/serum_data.py` | Reads and writes the author files |

### What keeps it safe

- **Who someone is** comes only from the GitHub sign-in, never from the page: the worker signs the session
  and writes the login and GitHub account number into the submission itself.
- **What they may change** is decided by `tools/portal_apply.py`: only the profile linked to their GitHub
  account number, and only colorizations they are an author of. Links to the GitHub account, file
  addresses, picture paths and page names cannot be set through the portal. A profile that is already
  linked cannot be claimed.
- **What a submission may contain:** the workflow refuses a portal branch that touches anything but
  `portal/request.json` and `portal/uploads/`, and merges only the exact commit it checked.
- **Uploaded files:** a submission can only name draft releases the portal made for that same author. At
  most 10 uploads per author a day.
- **Texts** are escaped by every template, so a name or description can never become HTML or a script.
- The GitHub App has no *Workflows* permission, and its key is kept only in Cloudflare and the repo
  secrets.

### Configuration

The GitHub App needs these repository permissions: Contents, Pull requests and Issues *Read and write*,
Metadata *Read-only*. Its callback URL is `<worker address>/callback`.

Worker settings:

| Name | Type | Value |
| --- | --- | --- |
| `REPO` | Text | the site's repo, `owner/ppucdmdorg` |
| `ALLOWED_ORIGINS` | Text | `https://ppucdmd.org` |
| `GITHUB_APP_ID`, `GITHUB_CLIENT_ID` | Text | of the GitHub App |
| `GITHUB_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY` | Secret | of the GitHub App (the whole `.pem` file) |
| `SESSION_SECRET` | Secret | a long random text |

Repo: the variables `PORTAL_APP_ID` and `PORTAL_API` (the worker address), and the secret
`PORTAL_APP_PRIVATE_KEY`.

## Firmware downloads

```
 the PPUC/DMD team ─────► POST /firmware/links ──► FIRMWARE (KV storage)
                          (with FIRMWARE_TOKEN)           │
                                                          ▼
 /docs/firmware/ ───────► POST /firmware/find ───► the device's download links
 · the visitor types       (limited per visitor)
   the Product ID
```

- Customers do not sign in. Only the team's token can change the links.
- Limits per IP address, found or not: one look-up every 25 seconds, 10 an hour, and 3 different
  early-device numbers a day (those are guessable; Product IDs are not). A refused look-up is not counted.
- Stored: per device, under a hash of its ID, its download links; and per IP address, under a hash, the
  times of its look-ups and the early-device numbers it tried, for at most a day. The links are never in this repo.

The page part is `theme/docs-section.html` and `theme/assets/js/firmware-find.js`.

### Configuration

| Name | Type | Value |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | Text | `https://ppucdmd.org` |
| `FIRMWARE_TOKEN` | Secret | a long random text |
| `FIRMWARE` | KV namespace binding | where the links are kept |

Repo: the variable `FIRMWARE_API` (the worker address) shows the look-up on `/docs/firmware/`.
