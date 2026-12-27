# Collections

The log of my collections (Lego, kpop merch, McDonald's toys, other collectibles) and the website that shows it.

Site: https://sinnybuilds.github.io/collections/

## Turn it on

1. **Turn on Pages**: Settings > Pages > Source: **GitHub Actions**. Then Actions > Update the website > Run workflow. The repo has to be public for this on a free account. No prices or addresses are stored here.
2. **Connect the Google Sheet**: in the Sheet, File > Share > Publish to web. Pick the **Website** tab (not "Entire document") and **CSV**, then Publish. Put that link in [data/sheet-url.txt](data/sheet-url.txt). The site then copies the Sheet every 4 hours, or at once with Run workflow.
3. **Edit from the site (optional)**: in the Sheet, Extensions > Apps Script, paste [sheet/Code.gs](sheet/Code.gs) and save. Deploy > New deployment > Web app, run as **Me**, access **Anyone**. Reload the Sheet, then Collection > Show owner key. On the site, open Owner at the bottom of the page and paste the web app link and the key.

"Anyone" in step 3 is needed for the site to reach the script. Every request without the owner key is refused.

## Day to day

- **Add something**: paste its shop link into `listing_url` in a new row of the Items tab, or use Add on the site. The name and photo are filled in from the listing if they are blank. Every field is optional. Some shops block this, and then the name and photo link go in by hand.
- **Move something**: change `collections`. For two at once write `mcs; other`. The ids are `lego`, `kpop`, `mcs`, `other`.
- **Wishlist**: `have` = `wishlist`. **Parcels**: set `tracking` to ordered, paid, shipped, at forwarder or arrived.
- **Prices, shipping, fees, amount owed and parcel numbers** are the pink columns. They stay in the Sheet. The Website tab leaves them out, and the sync drops them again in case they ever slip in.
- **Sort by swiping**: open Kpop merch on the site, then Sort by swiping (turn on editing under Owner first). Right is yes, left is no. Things with no event yet are shown next to shop listings so you can match them. With step 3 above done, answers go straight into the Sheet. Without it, press Copy as a table, paste into a new tab called `Sorted`, and choose Collection > Apply the Sorted tab (this needs the script pasted in, but not the web app).
- **More listings to match against**: add rows to [data/merch-guide.csv](data/merch-guide.csv). `fits` lists the ids of your items that a listing looks like, so it is offered first.
- **The room**: Menu > The room. Everything you own stands on a shelf, grouped by event. Plushies are drawn from the words in their name, so "strawberry" gets a strawberry hat. The looks are listed in [site/js/pixels.js](site/js/pixels.js). Swaps you make with Move things are kept in that browser.
- **Change titles, colours of a page, fields or filters**: [site/config.json](site/config.json).

Until the Sheet is connected, the site is built from `data/lego.csv` and `data/kpop.csv`. Afterwards the sync writes `data/items.csv` and only that file counts.

## Keeping it going on your own

Nothing here needs Claude or any paid service. The site is plain files on GitHub Pages, the log is a Google Sheet in your own Drive, and the updates run on GitHub Actions. All of it is free for a public repo.

- **Change items**: edit the Sheet. The site follows by itself.
- **Change wording, collections or fields**: open [site/config.json](site/config.json) on GitHub, press the pencil, edit, and commit. The site rebuilds in a few minutes.
- **Change colours**: the top of [site/styles/base.css](site/styles/base.css) lists every colour, one line per collection, dark and light.
- **Change code**: clone the repo and follow "Work on it" below. Any editor or AI assistant works. The files are small and have no framework. Start with `site/js/app.js`.
- **If the site stops updating**: open Actions. A red run says what went wrong. GitHub pauses the timed updates of a public repo after 60 days without a commit. Press "Enable workflow" on the Actions page to start them again.
- **Backups**: every sync saves the public columns to `data/items.csv`, so old versions are in the repo history. For prices, use File > Download in the Sheet now and then.
- **Photos**: put your own as `images/<collection>/<id>.jpg` and they are used automatically. Shop photos are copied each time the site is built, so one can disappear if its shop deletes it. Save the ones you care about in `images/`.

## Make your own copy

For a quick personal tracker, use "Make your own tracker" on the site. It lives in your browser and needs no account.

For your own web address: copy this repo, replace `site/config.json` with yours and put your list in `data/items.csv` (both can be downloaded from Tracker settings), then do steps 1 and 2 above. `python3 sheet/make_sheet.py data/items.csv log.xlsx` makes a Sheet to upload to Google Drive.

## Work on it

```
npm ci
npm test
npm run build            # or build:offline to skip shop photos
npm run serve            # http://localhost:4173
```

`site/` is plain HTML, CSS and JavaScript. `site/js/fields.js` lists every column, and the site, the sync and the tests all read it. `site/js/art.js` draws the scenes from the data: one brick per Lego figure, one lightstick per kpop item.

Fonts are Hanken Grotesk, Martian Mono and Baloo 2, under the Open Font License (see `site/fonts`). Not affiliated with any of the brands collected here.

## The original export (2026-12-21)


| File | Rows | Notes |
|---|---|---|
| data/lego.csv | 107 | 19 built, 88 not built yet, across 23 themes |
| data/kpop.csv | 421 | 111 owned (`owned` = yes), 310 catalogue items not owned |

Owned kpop items by type: 72 merch, 28 album, 8 other, 3 lightstick.

Photos: 19 Lego figure photos (+4 theme group shots) in `images/lego/`, 87 kpop items with photos (89 files) in `images/kpop/`. Files are named by item id, about 1200 px wide JPG.

### Files

- `data/lego.csv`, `data/kpop.csv`: one row per item, ready to import into Google Sheets.
- `data/SCHEMA.md`: what every column means, including the extra fields.
- `images/lego/`, `images/kpop/`: photos named by id.
