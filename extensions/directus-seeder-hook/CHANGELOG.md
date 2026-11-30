# @onderwijsin/directus-seeder-hook

## 1.0.3

### Patch Changes

- 5a48af9: Always omit the Mapbox key, AI provider keys, and OpenAI-compatible headers from settings
  extracts, even when explicitly selected. Accept explicit values for these fields on import only
  with exact `DEPLOYMENT_ENV=development`. In every other environment, omit them from import
  payloads, including values set to `null`.

## 1.0.2

### Patch Changes

- 80a9a71: Always omit `project_id` from `directus_settings` seed extracts, including with explicit
  field selections. Keep explicit IDs on import only with exact `DEPLOYMENT_ENV=development`.
  Settings updates that omit the field preserve the existing installation ID.

## 1.0.1

### Patch Changes

- 546f2bf: Delete managed system roles through Directus after selected user and access imports
  succeed. Directus detaches child roles and suspends users assigned to the deleted roles, including
  records outside Seeder management, while protecting the last active administrator.

## 1.0.0

### Major Changes

- 56a4a15: Release the Seeder as `1.0.0` for Directus 12 and Node.js 24.10 or newer.

  - Import system records and configured application collections with `seed system` and `seed core`.
    Choose insert-missing, insert-update, or full-idempotent per collection or command; destructive
    synchronization requires explicit opt-in and supports ID-range, relation, and manifest
    boundaries.
  - Configure collection queries, management, and dependency order through optional JSON
    configuration; inspect effective settings with read-only `seed config`. Core supports
    live-schema primary keys with UUID, string, or safe-integer values.
  - Extract JSON into separate `system/` and `core/` directories with development-only
    `seed extract`. System extraction can also export binary assets. Enable automatic extraction
    independently per scope, with a shared debounce and optional collection allowlist.

  Validate required inputs before mutations, retain managed-ID history across exports, and report
  mutation failures through nonzero CLI exit codes. Review cleanup, destructive scope, secrets, and
  partial-failure recovery before use. Imports remain explicit: no startup seeding or schema
  changes.

Initial standalone package. Releases are recorded by Changesets.
