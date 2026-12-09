---
'@onderwijsin/directus-loops-bundle': minor
---

Allow campaign archiving without recipients using `LOOPS_CAMPAIGN_RECIPIENTS_ENABLED=false`. In this mode the bundle skips recipient schema and persistence, shares campaign claims, and caches completed archives within each Directus process.
