---
'@onderwijsin/directus-seeder-hook': patch
---

Always omit `project_id` from `directus_settings` seed extracts, including with explicit field
selections. Keep explicit IDs on import only with exact `DEPLOYMENT_ENV=development`. Settings
updates that omit the field preserve the existing installation ID.
