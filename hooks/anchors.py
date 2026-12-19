"""Anchors that templates add to a page, made known to MkDocs' link check.

MkDocs only knows the anchors in a page's Markdown, so a link such as
`distributors.md#retrocity` is reported as broken although theme/distributors.html gives
each distributor card that id. This adds those ids to the page's known anchors.
"""


def on_page_content(html, page, config, files):
    if page.file.src_uri == "distributors.md" and page.present_anchor_ids is not None:
        page.present_anchor_ids.update(d["id"] for d in config.extra["distributors"])
    # The firmware look-up box on the PPUC/DMD firmware update guide page of the docs (theme/docs-section.html). Without
    # FIRMWARE_API the box is left out and a link to it simply opens the top of that page.
    if page.file.src_uri == "docs/firmware/index.md" and page.present_anchor_ids is not None:
        page.present_anchor_ids.add("get-your-files")
    return html
