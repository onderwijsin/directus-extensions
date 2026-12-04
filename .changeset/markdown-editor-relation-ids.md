---
'@onderwijsin/directus-markdown-editor-bundle': minor
---

Support bare M2O and direct O2M fields in `dataFields` for References and Related item lists. Snapshots copy the IDs returned by Directus under the author's Studio permissions, including `null` for unset M2O fields and `[]` for empty O2M fields.
