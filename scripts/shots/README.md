# Landing screenshots

These scripts take every screenshot on onlytools.click in English, Ukrainian and Russian. They run the real web
apps from the neighbouring repos (`../car-log`, `../food-log`, `../gig-hunter`, `../money-log`) with made-up demo data. Nothing
talks to production. The clock is fixed (`NOW` in `lib.mjs`), so a re-run changes only what changed in the app.

Run them again after an app's screens change:

```sh
npm i -g playwright && npx playwright install chromium   # once; also needs ImageMagick (`convert`)
cd scripts/shots
NODE_PATH=$(npm root -g) node carlog.mjs                 # or foodlog.mjs, gighunter.mjs, moneylog.mjs
SHOT_LANGS=uk NODE_PATH=$(npm root -g) node carlog.mjs   # one language
```

Files go to `apps/landing/public/shots/<app>/<lang>/`. Content pages and `apps.json` keep the short path
(`/shots/carlog/timeline-mobile.webp`); the build and `landing.js` add the language. The build fails if a
language is missing a screenshot.
