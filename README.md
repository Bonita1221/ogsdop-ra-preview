# OG-SDOP RA trial

Open the trial: https://bonita1221.github.io/ogsdop-ra-preview/

This static release includes the reviewed single-writer fix and shared lexicon v0.3 retrieval.
It is for usability testing. Candidates and review hints require human assessment; the lexicon
is a candidate revision, not a frozen gold-standard release.

Annotations and uploaded PDFs stay in your browser. Export JSON backups regularly and return
them through the agreed research channel. The app does not send annotations to the project owner.
Use the same address and browser profile to resume work. Local-preview data does not transfer
automatically: upload/open the identical PDF and explicitly import the matching JSON backup.

Only one window may edit a given report/build. Other windows are read-only and can browse/export.
Close the editing window, then choose Enable editing here to load the latest saved annotations.
After updating from an older version, back up old windows, close them and reopen this site.
New JSON exports use schema-02; older app versions cannot import them. Existing queues are retained.

The built-in public APA2021 PDF is downloaded from the official APA URL during deployment and
verified against its pinned SHA-256. No private PDFs or annotation exports are included here.

Release provenance: source commit `0a96b7690ad128451fb83d67b6c0f7c325ea2028`; 116 JavaScript tests passed before release.
See `release.json` for the published source and retrieval versions.
