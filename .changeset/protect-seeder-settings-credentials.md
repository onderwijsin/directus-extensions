---
'@onderwijsin/directus-seeder-hook': patch
---

Always omit the Mapbox key, AI provider keys, and OpenAI-compatible headers from settings
extracts, even when explicitly selected. Accept explicit values for these fields on import only
with exact `DEPLOYMENT_ENV=development`. In every other environment, omit them from import
payloads, including values set to `null`.
