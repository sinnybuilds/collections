# Data schema

Both files are UTF-8 CSV with a header row and the same column order in every row, so they can be imported straight into Google Sheets (File > Import > Upload). Empty cells mean "not recorded yet". Lists inside one cell (tags) are separated by `;`. Photo paths are relative to the repo root.

No prices, addresses, order numbers or receipts are stored here.

## data/lego.csv

One row per figure (these are micro-block figure kits, grouped by the theme they came in).

| Column | Meaning |
|---|---|
| id | Stable id: `lego-<theme>-<name>`. Photos use the same id. |
| name | Figure name. Names tagged `name-to-confirm` were guessed from the instructions. |
| set_number | Official set/model code. Empty: codes are not tracked (the kits only print factory codes such as W2601-07). |
| theme | The group / pack the figure came in (from the instruction PDF name, numbered parts merged). Owl and the missing Penguin are under Animal; Christmas Penguin is under Others. |
| piece_count | Number of pieces. Not recorded yet. |
| status | `built`, `sealed` or `wishlist`. `sealed` here means owned but not built yet. |
| date_acquired | YYYY-MM-DD. Not recorded yet. |
| nickname | Your own name for the figure, only where you gave one. |
| tags | `missing-instructions`, `missing-figure`, `name-to-confirm`. |
| listing_url | Shop listing link. None recorded yet. |
| image_url | Main image URL from the listing. None recorded yet. |
| notes | Free text. |
| **Extra fields** | |
| group_photo | Photo of the whole theme together (`images/lego/groups/<theme>.jpg`), where one exists. |
| instruction_pdf | Which instruction PDF the figure is in (the PDFs are in the Google Drive "lego assets" folder, not in this repo). |
| instruction_pages | Page range of that figure inside the PDF. |
| photo | Your own photo of the figure (`images/lego/<id>.jpg`, about 1200 px wide). |

## data/kpop.csv

One row per item in the 2PM / Lee Junho tracker. It holds the full catalogue that was logged, not only what you own: use the `owned` column to filter to your collection.

| Column | Meaning |
|---|---|
| id | Stable id `kpop-0001` ... (numbered by release date). Photos use the same id. |
| official_name | Name exactly as on the official or seller listing. Rows whose notes start with "Descriptive name" are things you own where no listing has been found yet, so the name describes the item instead. |
| event_or_release | The album, tour, fan meeting, pop-up or collection the item belongs to. Use this to tell apart items that share a name (for example several "BAG CHARM"s). |
| group | Always `2PM`. |
| member | `Junho` for Lee Junho solo items, his member editions and Emperor PenPen (his ZooPM character); empty for whole-group items. |
| type | `album` (CD, vinyl, digital), `photocard`, `lightstick`, `merch` (goods, photobooks, season's greetings) or `other` (DVD / Blu-ray, magazines). |
| version | Edition / version as printed on the listing (e.g. 初回生産限定盤A, Regular, 6th studio album). |
| date_acquired | YYYY-MM-DD. Not recorded yet. |
| nickname | Your own name for the item, only where you gave one. None so far. |
| tags | `korea`, `japan`, `solo`, `penpen`, `dvd`, `photobook`, `with-2am`, `signed`, `to-check` (edition guessed from your photo), `to-identify` (release not found yet). |
| listing_url | Official / seller listing page. |
| image_url | The listing's main product image. |
| notes | Free text, including what still needs checking. |
| **Extra fields** | |
| owned | `yes` if it is in your collection, `no` if it is only in the catalogue. |
| quantity | How many you have, where counted. Empty means 1 (if owned). |
| category | Tracker section: Korean albums & singles, Japanese albums & singles, Korean concert DVD, Japanese concert DVD / Blu-ray, Variety & other DVDs, Photobooks & season's greetings, Light sticks, PengPeng goods, Concert merch, Magazines & other goods. |
| format | CD, CD single, CD+DVD, Vinyl, Digital, DVD, Blu-ray, Light stick, Goods, Photobook ... |
| artist_credit | Artist name as credited on the release (2PM, LEE JUNHO, JUNHO (From 2PM), 2PM (ZooPM), 2PM & 2AM). |
| release_date | YYYY-MM-DD. Where only the month or year is known, the day is set to 01 and the notes say "Approx. date". |
| region | Korea or Japan release. |
| catalog_no | Label catalogue number (or shop product code). |
| photo | Your own photo of the item (`images/kpop/<id>.jpg`). |
| photo_2 | A second photo where there is one (`images/kpop/<id>-2.jpg`). |

## Spelling conventions

- Group: `2PM`. Member: `Junho`. PenPen = Emperor PenPen / King PengPeng, Junho's ZooPM penguin (not a penlight).
- Event names keep the official spelling (including Japanese titles); curly double quotes are written as straight quotes.
