# Extension utilities

`@onderwijsin/directus-extension-utils` provides small, reusable building blocks for Directus
extensions. Read this article before adding a local helper or importing a shared utility. The
examples below are grouped by concern so the import boundary and coordination vocabulary stay
visible.

## Choose a utility

| Need                                                                | Use                                                                               |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Adapt an async Express 4 handler or middleware                      | [`asyncHandler`](#async-express-handlers)                                         |
| Narrow Directus request accountability                              | [`isAccountability`](#accountability-helpers) and related server helpers          |
| Narrow an unknown value                                             | [Guards](guards.md)                                                               |
| Return an error instead of throwing                                 | [`attempt`](#attempts-and-retries) or [`attemptWithRetry`](#attempts-and-retries) |
| Validate extension configuration                                    | [Zod-safe extension options](#zod-safe-extension-options)                         |
| Store derived data                                                  | [`initializeCache`](#cache) and [`withCache`](#cache)                             |
| Store coordination state                                            | Directus `createKv`                                                               |
| Coordinate one [owner](extension-utils-glossary.md#owner) at a time | A lock provider                                                                   |
| Debounce and coordinate work                                        | [`createAutoTaskHandler`](#auto-task-handlers)                                    |
| Adapt a Directus logger                                             | [`createLogger`](#logging)                                                        |

## Runtime subpaths

Use public package subpaths rather than source paths:

| Subpath                                                    | Contents                                                           | Intended use                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| `@onderwijsin/directus-extension-utils`                    | Common helpers                                                     | Server and app code that does not need server-only coordination |
| `@onderwijsin/directus-extension-utils/shared`             | Common helpers                                                     | Explicit shared/runtime imports                                 |
| `@onderwijsin/directus-extension-utils/app`                | Common helpers                                                     | App extensions; no server-only utilities                        |
| `@onderwijsin/directus-extension-utils/app/iconify-picker` | Shared Vue Iconify picker from `components/`                       | Directus app bundles compiled with Vue SFC support              |
| `@onderwijsin/directus-extension-utils/app/iconify-image`  | Shared Vue Iconify image from `components/`                        | Directus app bundles compiled with Vue SFC support              |
| `@onderwijsin/directus-extension-utils/app/iconify`        | Compiled Iconify picker helpers                                    | Shared Vue components and app consumers                         |
| `@onderwijsin/directus-extension-utils/server`             | Common helpers plus locks, auto-tasks, storage, logging, and setup | Directus server extensions and server lifecycle code            |
| `@onderwijsin/directus-extension-utils/constants`          | Deployment constants                                               | Environment schemas and deployment-value validation             |
| `@onderwijsin/directus-extension-utils/sentry`             | Sentry capture and context helpers                                 | Server extensions that explicitly use Sentry                    |
| `@onderwijsin/directus-extension-utils/hook`               | Corrected Directus hook and async action-handler types             | API hooks with asynchronous action handlers                     |
| `@onderwijsin/directus-extension-utils/types`              | Corrected hook type contracts                                      | Type-only imports without hook runtime dependencies             |

The `/sentry` entry point is intentionally separate from `/server`. This prevents consumers that
only import server utilities such as `createLogger` from loading the Sentry integration.

The `/hook` entry point provides `defineHook` with corrected action-handler types. It is separate
from `/server` so consumers of server utilities do not load `@directus/extensions-sdk` through the
hook definition helper. See the
[custom `defineHook` decision record](../decisions/custom-define-hook-types.md) for the rationale
and intended usage boundary.

The `/types` entry point contains only the corrected hook types. Use it for type-only imports when
the runtime hook adapter and `@directus/extensions-sdk` are not needed.

The package also exposes an unbundled build configuration at
`@onderwijsin/directus-extension-utils/extension.config.js`. It can be imported as the default
configuration or used to add extension-specific externals with `createExtensionConfig`.

The root, `/shared`, and `/app` exports are the common browser-safe surface. The `/server` export
adds Node/server utilities and re-exports the common surface. Keep server-only imports out of app
bundles.

The `/app` entry point also exports `iconifyCollections` and `iconifyCollectionChoices`, a curated
static list for searchable Directus interface options. Only the Vue components in `components/` ship
as source; their TypeScript helpers are compiled into `dist/app/iconify`. Each consuming extension
compiles the components in its app build. They use Directus Studio's registered UI components and do
not require `@directus/ui`. The picker accepts `value`, `collections`, and `useProxy` and emits
`input`; its default proxy behavior is enabled for existing Iconify bundle fields. Other consumers
can set `useProxy` to `false` to call the public Iconify API without installing the proxy extension.
See the [source component decision](../decisions/publish-vue-components-as-source.md) for the
packaging boundary.

## Import from the right runtime

The package is for Directus extensions. It is runtime-portable within Directus, but it is not a
framework-agnostic utility package.

Use the common entry point for browser-safe helpers:

```ts
import { attempt, isRecord, isString } from '@onderwijsin/directus-extension-utils'
```

Use `/constants` for shared deployment-environment values:

```ts
import { DEPLOYMENT_ENV, deploymentEnvs } from '@onderwijsin/directus-extension-utils/constants'
import { z } from 'zod'

const defaultEnvironment: DEPLOYMENT_ENV = 'development'
const environmentSchema = z.enum(deploymentEnvs)
```

Use `/server` for locks, tasks, task storage, and logging:

```ts
import {
  createAutoTaskHandler,
  createRedisTaskHandlerStorage,
} from '@onderwijsin/directus-extension-utils/server'
```

Do not import server utilities from an app bundle. The `/app`, `/shared`, and root exports contain
only the common helper surface.

## Utility reference

| Group            | Public utilities                                                                                                                                                                                                                                | Import from       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Guards           | `isDefined`, `isRecord`, `isArray`, `isString`, `isNonEmptyString`, `isNonBlankString`, `isNumber`, `isFiniteNumber`, `isInteger`, `isBoolean`, `isFunction`, `hasKeys`, `hasKey`                                                               | Root or `/shared` |
| Attempts         | `attempt`, `attemptSync`, `attemptWithRetry`                                                                                                                                                                                                    | Root or `/shared` |
| Express adapters | `asyncHandler`                                                                                                                                                                                                                                  | `/server`         |
| Accountability   | `isAccountability`, `hasAuthenticatedUser`, `assertRequestWithAccountability`, `getAccountabilityFromRequest`                                                                                                                                   | `/server`         |
| Object helpers   | `keys`, `toEntries`, `fromEntries`                                                                                                                                                                                                              | Root or `/shared` |
| MIME and IDs     | `classifyMimeType`, `isAudioMimeType`, `isVideoMimeType`, `isImageMimeType`, `isDocumentMimeType`, `uuid`, `uuidv4`                                                                                                                             | Root or `/shared` |
| Locks            | `createMemoryLockProvider`, `createFsLockProvider`, `createRedisLockProvider`                                                                                                                                                                   | `/server`         |
| Auto-tasks       | `createAutoTaskHandler`, marker stores, and task storage factories                                                                                                                                                                              | `/server`         |
| Logging          | `createLogger`                                                                                                                                                                                                                                  | `/server`         |
| Setup            | `extensionSetup`, `validateExtensionOptions`, `createDirectusStartupCoordinator`                                                                                                                                                                | `/server`         |
| Schema fragments | `aiConfig`, `redisConfig`, `synchronizationConfig`, `cacheConfig`, `emailConfig`, `requiredEmailConfig`, `directusStartupConfig`                                                                                                                | `/server`         |
| Schema builders  | `defineExtensionOptionsSchema`, `defineAiConfigSchema`, `defineRedisConfigSchema`, `defineSynchronizationConfigSchema`, `defineCacheConfigSchema`, `defineEmailConfigSchema`, `defineRequiredEmailConfigSchema`, `defineDirectusStartupSchema`  | `/server`         |
| Builder types    | `ExtensionOptionsConfigFragment`, `ExtensionOptionsDefinition`, `ExtensionOptionsSchemaBuilder`, `ExtensionOptionsShapeBuilder`                                                                                                                 | `/server`         |
| Fragment factory | `createExtensionOptionsConfigFragment`                                                                                                                                                                                                          | `/server`         |
| Cache            | `initializeCache`, `withCache`                                                                                                                                                                                                                  | `/server`         |
| Schema/data      | `directusStartupSchema`, `validateSchemaDefinition`, `validatePolicyDefinition`, `processPolicyDefinition`, `ensureDirectusSchema`, `ensureDirectusPolicy`, `ensureDirectusDocumentation`, `getDirectusStartupStatus`, `withCollectionIdentity` | `/server`         |
| Constants        | `deploymentEnvs`, `DEPLOYMENT_ENV`                                                                                                                                                                                                              | `/constants`      |
| Sentry           | `captureException`, `captureMessage`, `addBreadcrumb`, `setUser`                                                                                                                                                                                | `/sentry`         |

### Extension setup

Use `extensionSetup` at an API or server extension boundary to log lifecycle state and honor the
`<EXTENSION_NAME>_ENABLED` environment flag. Every extension environment schema belongs in the
entrypoint's sibling `src/env.schema.ts`; import it into the entrypoint and pass it to
`validateExtensionOptions` before registering extension behavior:

```ts
import {
  extensionSetup,
  validateExtensionOptions,
} from '@onderwijsin/directus-extension-utils/server'

import { envSchema } from './env.schema'

// Extension registration (defineHook, defineEndpoint, etc)
export default defineHook(({ init, embed }, { env, logger }) => {
  const setup = extensionSetup('my-extension', env, logger)
  setup.start()
  if (!setup.isEnabled()) return

  const options = validateExtensionOptions(env, envSchema, logger)
  // Register extension behavior using options.
  setup.end()
})
```

The setup helper does not register routes or events. The caller owns Directus registration and
resource cleanup. Invalid Zod configuration is logged and throws
`Invalid extension options ☝. Exiting.`.

### Zod-safe extension options

The builder API defines opaque options with the package-owned Zod runtime. The simple builder
callback remains available for a complete consumer-owned schema:

```ts
import { defineExtensionOptionsSchema } from '@onderwijsin/directus-extension-utils/server'

export const envSchema = defineExtensionOptionsSchema((z) =>
  z.object({
    MY_EXTENSION_ENABLED: z.boolean().default(true),
  }),
)
```

Use declarative composition when extension options include package-owned fragments, form a top-level
extension shape, or both. Build extension-specific fields and constraints in `options`:

```ts
import {
  cacheConfig,
  defineExtensionOptionsSchema,
  directusStartupConfig,
} from '@onderwijsin/directus-extension-utils/server'

export const envSchema = defineExtensionOptionsSchema({
  include: [directusStartupConfig, cacheConfig],
  options: (z) => ({
    MY_EXTENSION_ENABLED: z.boolean().default(true),
    CACHE_ENABLED: z.literal(true),
  }),
})
```

The object form requires `include`, `options`, or both. `include` is optional when `options` is
present, so an extension-only object shape can use:

```ts
export const envSchema = defineExtensionOptionsSchema({
  options: (z) => ({ MY_EXTENSION_ENABLED: z.boolean().default(true) }),
})
```

The callback form remains available for a complete consumer-owned schema that is not represented as
a top-level shape.

`include` order does not affect composition. Transitive dependencies are deduplicated by fragment
identity, so startup and cache share one `redisConfig` instance in the example. Each fragment
declares a shallow top-level shape, dependencies, and its own cross-field refinement explicitly;
composition does not inspect Zod internals. Duplicate top-level keys from different fragments throw
a clear error. For an overlapping key, the shared stage—including field defaults, transforms, and
fragment cross-field refinements—completes before the `options` schema validates the parsed value.
Both constraints must succeed, but the overlapping schema's defaulted or transformed output is
discarded so the canonical shared value remains unchanged. Extension-owned keys keep normal Zod
defaults and transforms. Override and last-wins behavior remain unsupported.

| Fragment                | Shared configuration                                               | Dependency               |
| ----------------------- | ------------------------------------------------------------------ | ------------------------ |
| `aiConfig`              | Shared AI provider environment values.                             | None.                    |
| `redisConfig`           | Directus Redis values.                                             | None.                    |
| `synchronizationConfig` | Synchronization store.                                             | `redisConfig`.           |
| `cacheConfig`           | Cache values and Redis requirements.                               | `redisConfig`.           |
| `emailConfig`           | Optional email transport configuration.                            | None.                    |
| `requiredEmailConfig`   | Selected-transport email prerequisites.                            | `emailConfig`.           |
| `directusStartupConfig` | Directus startup, locking, and rate-limiter values and validation. | `synchronizationConfig`. |

The specialized builders are convenience wrappers over the same composer. They include their
matching fragment: `defineAiConfigSchema`, `defineRedisConfigSchema`,
`defineSynchronizationConfigSchema`, `defineCacheConfigSchema`, `defineEmailConfigSchema`,
`defineRequiredEmailConfigSchema`, and `defineDirectusStartupSchema`.

Every builder callback receives the package-owned `z`; use that value for every field and nested
schema. A reusable nested-schema helper must be a factory that receives that callback value, rather
than a schema created elsewhere:

```ts
import { defineExtensionOptionsSchema } from '@onderwijsin/directus-extension-utils/server'

export const envSchema = defineExtensionOptionsSchema((z) => {
  const catalogFields = (builderZ: typeof z) => ({
    CATALOG_CONNECTION: builderZ.object({
      URL: builderZ.url(),
      TIMEOUT: builderZ.number().int().positive().default(5_000),
    }),
  })

  return z.object(catalogFields(z))
})
```

The returned `ExtensionOptionsDefinition<Output>` is intentionally opaque. In ordinary extension
code, rely on inference; `ExtensionOptionsConfigFragment`, `ExtensionOptionsSchemaBuilder`, and
`ExtensionOptionsShapeBuilder` are available for helpers that need to name a public fragment or
builder callback type. Do not call schema methods on a definition. Use the supplied `z` for nested
objects, arrays, unions, and helper output so the materialized schema stays on the package-owned
runtime. The package does not traverse Zod's internal schema graph to enforce that usage contract.
`validateExtensionOptions` materializes the definition and returns its inferred, validated output.

The raw-schema overload of `validateExtensionOptions` remains fully supported for consumer-owned Zod
schemas. Passing a standalone consumer-owned schema directly does not mix Zod runtimes. The risk
arises when a consumer-owned schema is composed with a raw shared schema from extension-utils that
uses a different Zod runtime. Prefer fragment composition or the corresponding one-fragment builder
when using extension-utils-provided shared configuration because both supply the package-owned
runtime. Raw shared schemas remain exported for compatibility, and composing them across Zod
runtimes remains version-sensitive.

### Policy resolution

The server policy utilities resolve assignments for a supplied accountability, including nested
roles and `ip_access` filtering. By default, that accountability is also used for CRUD filtering
while reading `directus_access` and `directus_policies`. Consumers returning policies to a client
must keep this default and ensure the user can read the relevant records directly or through a role.

Trusted server-side consumers that need to resolve assignments without CRUD filtering may pass a
final `null` read accountability to `fetchPolicies` or `hasPolicies`. This uses system
accountability to read policy metadata and must not be used for client-facing responses unless
exposing all matching metadata is intentional.

### Cache

Use `initializeCache` to create a disposable cache that follows the configured local or Redis
backend. Use `withCache` for each operation with an explicit, stable key:

```ts
import { initializeCache, withCache } from '@onderwijsin/directus-extension-utils/server'

const cache = initializeCache(context.env, {
  ttl: 60_000,
  namespace: 'directus:extensions:my-extension:summary',
})
const summaryCacheKey = (collection: string): string => `summary:${collection}`

const summary = await withCache({ cache, key: summaryCacheKey('orders') }, () =>
  loadSummary('orders'),
)
```

`withCache` accepts a cache and an explicit key for one asynchronous operation:

```ts
withCache<TResult>(
  options: { cache: Cache | null; key: string },
  handler: () => Promise<TResult>,
): Promise<TResult>
```

The handler runs only on a miss; a `null` cache bypasses cache operations while still running the
handler. Construct keys explicitly and keep them extension-specific, for example
`fields:${collection}` or `summary:${collection}`. Publishable extensions must provide an explicit
extension-specific Redis namespace, such as `directus:extensions:my-extension:summary`; use separate
subsystem namespaces when targeted invalidation is useful. The shared `directus:extensions` default
remains available for generic consumers. Namespaces scope Redis keys and `clear()` operations. Local
cache instances are process-local with private stores, so a local namespace does not make separate
instances share state.

Use `registerCollectionCacheInvalidation` when a collection mutation makes a cached value stale. It
accepts a collection name, explicit event targets, or an object for selecting events and system
collections, and deletes the exact key derived from the mutated collection. Deletion is non-blocking
and logged on failure. Use a Redis-backed cache when invalidation must be visible across Directus
processes.

The server export also exposes `CacheEnv`, `CacheOptions` (`ttl` must be finite and positive,
`maxKeys` is an optional positive safe integer for local caches, and `namespace` is optional for
Redis), `WithCacheOptions` (`cache` plus `key`), `CollectionInput`, and
`CollectionCacheInvalidationOptions`.

Include `cacheConfig` when extension options combine cache settings with other shared configuration;
`defineCacheConfigSchema` remains the one-fragment convenience builder. `cacheConfigSchema` remains
available as a raw compatibility schema. `REDIS` takes precedence over the four component values;
component configuration requires `REDIS_ENABLED=true` (or `SYNCHRONIZATION_STORE=redis`) and all of
`REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, and `REDIS_PASSWORD`. `resolveRedisConnectionString`
only resolves the URL and never creates a client. `resolveCacheStorage` returns the public `memory`,
`redis`, or `null` value; `initializeCache` maps `memory` to `@directus/memory`'s local backend
internally.

Initialize the policy cache once during extension startup with `initializePolicyCache`, then pass
the resulting `Cache | null` to `fetchPolicies` and `hasPolicies`. Invalid or absent Redis
configuration returns `null`, so policy resolution remains uncached without creating request-path
Redis clients. The Redis-only cache uses the shared `directus:policies` namespace.

The same `/server` subpath exports the `emailConfig` and `requiredEmailConfig` fragments,
`defineEmailConfigSchema`, `defineRequiredEmailConfigSchema`, and `isEmailConfigured`. Use the
optional fragment or builder for shared email settings and the required variant at an extension
startup boundary when the selected `sendmail`, `smtp`, `mailgun`, or `ses` transport must meet the
shared minimum prerequisites. For SMTP, the shared check only requires `EMAIL_SMTP_HOST`; Directus
or the consumer owns validation of the port, credentials, and other transport options. The raw
`emailConfigSchema` and `requiredEmailConfigSchema` remain available for compatibility.

### AI configuration

Compose `aiConfig` when an API extension can use shared AI provider configuration. It adds the
optional `DIRECTUS_EXTENSIONS_AI_PROVIDER`, `DIRECTUS_EXTENSIONS_AI_MODEL`,
`DIRECTUS_EXTENSIONS_AI_API_KEY`, and `DIRECTUS_EXTENSIONS_AI_BASE_URL` fields. `resolveAiConfig`
resolves each value from extension options, extension-specific environment, shared environment, and
finally provider-matched Directus settings. Directus settings are only a credential fallback:
Directus has no general default provider or model. Pass the result through `resolvedAiConfigSchema`
to require a provider, model, and API key before invoking a provider SDK.

`readDirectusAiSettings` accepts an internal `SettingsService` created without accountability and
reads the encrypted provider keys after Directus decrypts them. Authorize the request first and
never expose the returned settings. The helper supports Directus' OpenAI, Anthropic, Google, and
OpenAI-compatible credentials and the OpenAI-compatible base URL.

### Schema changes

Include `directusStartupConfig` for new extension configuration that combines global enablement and
locking flags with other shared configuration. `defineDirectusStartupSchema` remains its
one-fragment convenience builder. Then call `ensureDirectusSchema` with the hook context's
`database`, `getSchema`, `services`, and a trusted portable definition. Existing compatible
resources are preserved; incompatible structural resources are logged and left unchanged. Register
the operation with `createDirectusStartupCoordinator` to apply the global and extension-specific
disabled checks consistently and to run schema work before data seeds. Register documentation work
with `startup.documentation()` when it must remain available while those ordinary startup gates are
disabled.

Each collection definition must include a non-blank `schema.name` and the collection's primary-key
field in its nested `fields` array. Keep that primary-key field out of the top-level `fields` array:

```json
{
  "collection": "magic_links",
  "schema": { "name": "magic_links" },
  "fields": [
    {
      "collection": "magic_links",
      "field": "id",
      "type": "uuid",
      "schema": { "is_primary_key": true }
    }
  ]
}
```

When a bundled schema supports a configurable collection name, use the shared identity helper:

```ts
import { withCollectionIdentity } from '@onderwijsin/directus-extension-utils/server'

const configuredSchema = withCollectionIdentity('custom_orders', bundledSchema)
```

The collection guard preserves malformed definitions instead of allowing Directus to create an
implicit integer primary key. The utility logs the incompatible collection and continues with the
rest of the ensure operation.

Compose the shared schema-change environment with its fragment:

```ts
import {
  defineExtensionOptionsSchema,
  directusStartupConfig,
} from '@onderwijsin/directus-extension-utils/server'

export const envSchema = defineExtensionOptionsSchema({
  include: [directusStartupConfig],
  options: (z) => ({
    ORDERS_SCHEMA_CHANGES_ENABLED: z.boolean().default(true),
  }),
})
```

The provider can then be selected entirely through environment configuration:

```dotenv
DIRECTUS_EXTENSIONS_SCHEMA_CHANGES_ENABLED=true
DIRECTUS_EXTENSIONS_LOCK_PROVIDER=redis
DIRECTUS_EXTENSIONS_LOCK_REDIS_URL=redis://redis:6379
```

Use `fs` with `DIRECTUS_EXTENSIONS_LOCK_FS_DIRECTORY` when all contenders share a filesystem, or
`memory` when all contenders run in one process. Memory providers with the same `providerId` share
state in that process; different IDs isolate lock namespaces. Redis connections created from
environment configuration are closed after schema setup. To supply a provider with custom lifecycle
or connection ownership, override the environment selection:

```ts
import {
  createRedisLockProvider,
  ensureDirectusSchema,
} from '@onderwijsin/directus-extension-utils/server'

const lockProvider = createRedisLockProvider({
  redisUrl: env.REDIS_URL,
  namespace: 'orders:schema',
})

await ensureDirectusSchema({
  id: 'orders',
  database: context.database,
  getSchema: context.getSchema,
  services: context.services,
  logger,
  definition: ordersDefinition,
  options: { lockProvider },
})
```

For a normal hook, use the startup coordinator. It runs schema callbacks during `app.before` and
data callbacks during the awaited `middlewares.before` phase, and gives nested ensures the held lock
provider:

Policy definitions may contain nested permission definitions. Directus stores permissions as
separate `directus_permissions` rows with generated integer IDs. `ensureDirectusPolicy` does not
require or accept stable permission IDs; it ensures rows by the natural key
`policy + collection + action` and preserves matching existing rows.

```ts
const startup = createDirectusStartupCoordinator(hook, logger, {
  id: 'orders',
  name: 'Orders',
  disabled: !options.ORDERS_SCHEMA_CHANGES_ENABLED,
  disabledGlobally: !options.DIRECTUS_EXTENSIONS_SCHEMA_CHANGES_ENABLED,
  dataDisabledGlobally: !options.DIRECTUS_EXTENSIONS_DATA_SEED_ENABLED,
  lockProviderConfig: { ...options, DIRECTUS_EXTENSION_ID: 'orders' },
})

startup.schema(async ({ lockProvider }) => {
  await ensureDirectusSchema({
    id: 'orders',
    database: context.database,
    getSchema: context.getSchema,
    services: context.services,
    logger,
    definition: ordersDefinition,
    options: { lockProvider },
  })
})
```

Enabled schema callbacks register on Directus's awaited `app.before` event, while enabled `data` and
`documentation` callbacks register on Directus's awaited `middlewares.before` event. This ensures
schema preparation completes before data seeding begins, and startup seeding completes before
middleware and route setup continues. Documentation callbacks are independent of the ordinary global
schema/data gates.

Register `startup.schema()`, `startup.data()`, and `startup.documentation()` callbacks synchronously
during extension setup, in any order. The coordinator registers lifecycle listeners synchronously
only for phases that are both used and enabled. Further callbacks reuse the existing listeners and
run in callback registration order within their group. Unused or disabled phases register no
listeners and perform no startup coordination. Existing lifecycle events, locking, and error
handling remain unchanged, regardless of consumer call order. Independent init listeners do not
guarantee sequential execution between groups.

During synchronous registration, `schema()` ignores callbacks when `disabled` or `disabledGlobally`
is true; `data()` also ignores callbacks when `dataDisabledGlobally` is true. Disabled callbacks are
not retained. The existing disabled-phase message is logged once per phase during registration.
`documentation()` bypasses all three switches and still registers and executes.

Treat coordinator option values as immutable for the lifetime of a coordinator. Configuration
changes take effect the next time startup work is registered with a new coordinator, typically after
a service restart or in a separate CLI invocation. Execution-time checks defensively guard
registered callbacks; they cannot re-enable callbacks discarded during registration within that same
coordinator.

`ensureDirectusDocumentation(article, context, options?)` is the server-only shared contract for
contributing articles to the fixed `studio_docs` collection. Article definitions require a stable
UUID in the `id` field, `navigation_label`, and Markdown `body`; `icon` and `archived` have
defaults. The helper honors the docs seed gate and supports `override` or `versioning`
reconciliation. Versioning writes changed content to the reserved `incoming` version and never
promotes it.

The coordinator renews its startup lease by default while callbacks run. Set `autoRenew: false` only
for callbacks guaranteed to finish within the lease duration. Nested ensures receive a borrowed
provider and cannot release the coordinator-owned lease. Documentation callbacks registered with
`startup.documentation()` are independent of the ordinary global schema/data gates. Provider and
callback failures are logged and rethrown by default after cleanup; set `abortOnError: false` only
for deliberate best-effort startup. If renewal is lost, later callbacks are skipped and the startup
failure is rethrown after cleanup. A `release()` result of `false` is also treated as lost ownership
and never reported as a successful release.

The package README and
[maintainer API reference](../../.agents/skills/directus-extension-utils/references/api-reference.md)
contain the complete signatures. This article focuses on choosing a group and using it safely.

The shared configuration and per-operation controls are:

| Option                                                         | Scope       | Default          | Notes                                                              |
| -------------------------------------------------------------- | ----------- | ---------------- | ------------------------------------------------------------------ |
| `DIRECTUS_EXTENSIONS_SCHEMA_CHANGES_ENABLED`                   | global      | `true`           | Disables every extension's schema setup when false.                |
| `DIRECTUS_EXTENSIONS_DATA_SEED_ENABLED`                        | global      | `true`           | Disables policy and future data seeds when false.                  |
| `SYNCHRONIZATION_STORE`                                        | Directus    | `memory`         | Global fallback for synchronization-related extension stores.      |
| `DIRECTUS_EXTENSIONS_LOCK_PROVIDER`                            | global      | unset            | Choose `memory`, `redis`, or `fs`; otherwise uses synchronization. |
| `DIRECTUS_EXTENSIONS_LOCK_REDIS_URL`                           | global      | —                | Optional override; otherwise uses resolved Redis settings.         |
| `DIRECTUS_EXTENSIONS_LOCK_FS_DIRECTORY`                        | global      | —                | Required when the provider is `fs`.                                |
| `DIRECTUS_EXTENSIONS_RATE_LIMITER_STORE`                       | global      | unset            | Selects the limiter store; otherwise uses synchronization.         |
| `REDIS_ENABLED`                                                | Directus    | `false`          | Enables component-based Redis configuration.                       |
| `REDIS`                                                        | Directus    | —                | Complete URL; takes precedence over component values.              |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD` | Directus    | —                | Required together for component-based Redis.                       |
| `REDIS`                                                        | Directus    | —                | Required by extension limiters when the store is `redis`.          |
| `lockProviderConfig`                                           | operation   | —                | Validated environment options for automatic provider creation.     |
| `lockProvider`                                                 | operation   | —                | Explicit consumer-owned provider; takes precedence over config.    |
| `autoRenew`                                                    | coordinator | `true`           | Renews the startup lease while callbacks run.                      |
| `abortOnError`                                                 | coordinator | `true`           | Rethrow provider, callback, and lost-lease failures after cleanup. |
| `lockLeaseMs`                                                  | operation   | provider default | Per-acquisition lease override.                                    |

The operation always acquires the configured lock. The result reports created resources by stable
identifiers in `changed`; `skipped` is true when the lock was held by another process. Existing
compatible resources are not updated. An existing field is compatible when its type matches; an
existing relation is compatible when its collection, field, and related collection endpoints match.
Other metadata—interfaces, displays, labels, icons, visibility, notes, and templates—is
intentionally non-authoritative. Each ensure emits an info-level plan and summary; per-resource and
lock lifecycle details are debug-level, while incompatible resources and failures remain logged
loudly. Keep schema definitions trusted and version-controlled; no runtime Zod schema is needed for
the definition JSON itself.

To inspect schema setup from another code path, use the read-only status query:

```ts
import { getDirectusStartupStatus } from '@onderwijsin/directus-extension-utils/server'

const { isLocked } = await getDirectusStartupStatus({
  id: 'orders',
  options: { lockProviderConfig: options },
})
```

`getDirectusStartupStatus` never acquires or changes a lock. It must resolve the same provider and
use the same extension identifier as the startup coordinator. Redis or a genuinely shared filesystem
can be queried from another process.

For test or migration extensions, make cleanup explicit and idempotent. Delete temporary collections
in a `finally` block after the ensure has completed, and let the outer Compose runner remove the
disposable database and volumes even when Vitest or Directus startup fails.

## Guards

Guards narrow `unknown` values without assertions. See the [primitive runtime guards](guards.md)
article for exact semantics and selection rules:

```ts
import { hasKey, isRecord, isString } from '@onderwijsin/directus-extension-utils'

export function getWebhookName(value: unknown): string | undefined {
  if (!isRecord(value) || !hasKey(value, 'name') || !isString(value.name)) return undefined
  return value.name.trim() || undefined
}
```

Other useful guards include `isDefined`, `isFiniteNumber`, `isNonBlankString`, and `hasKeys`.

## Async Express handlers

Use `asyncHandler` for asynchronous Express 4 route handlers and middleware. It returns a normal
Express `RequestHandler`, invokes the asynchronous callback, and forwards rejected promises to
Express through `next(error)`. This keeps Directus endpoint registration compatible with
`typescript/no-misused-promises`:

The callback request is typed as an Express request with Directus's `accountability` property, which
is `Accountability | null`.

```ts
import { asyncHandler } from '@onderwijsin/directus-extension-utils/server'

router.post(
  '/route',
  asyncHandler(async (request, response) => {
    const result = await doSomething(request)
    response.json(result)
  }),
)
```

For middleware, call `next()` explicitly after the asynchronous work completes:

```ts
router.use(
  asyncHandler(async (_request, _response, next) => {
    await checkAccess()
    next()
  }),
)
```

Keep `attempt` for operations where failures should be returned as data rather than forwarded to
Express.

## Accountability helpers

Use the server accountability helpers at Directus API boundaries when request data is typed as
`unknown` or when the request's inferred type should be narrowed:

```ts
import {
  assertRequestWithAccountability,
  hasAuthenticatedUser,
  getAccountabilityFromRequest,
  isAccountability,
} from '@onderwijsin/directus-extension-utils/server'

if (!assertRequestWithAccountability(request)) {
  next(new ForbiddenError())
  return
}

request.accountability.user

const value: unknown = request.accountability
if (!isAccountability(value) || !hasAuthenticatedUser(value)) {
  throw new ForbiddenError()
}

const accountability = getAccountabilityFromRequest(request)
```

`isAccountability` performs structural narrowing using the accountability fields required by the
utility. `hasAuthenticatedUser` additionally requires a non-blank string `user`.
`assertRequestWithAccountability` narrows the request property in place, while
`getAccountabilityFromRequest` returns an accountability or `null` without changing the request
type. These are type guards, not complete schema validators; use Zod when complete external
validation is required.

## Attempts and retries

Use `attempt` when a failure is expected and the caller should handle a result:

```ts
import { attempt } from '@onderwijsin/directus-extension-utils'

const result = await attempt(() => client.items('orders').readOne(orderId))

if (result.error) {
  logger.error('Could not load order', { cause: result.error })
  return
}

return result.data
```

Use `attemptWithRetry` for bounded transient failures. `attempts` is the total number of calls, not
the number of retries after the first call:

```ts
import { attemptWithRetry } from '@onderwijsin/directus-extension-utils'

const result = await attemptWithRetry(() => syncSearchIndex(), {
  attempts: 3,
  delayMs: 250,
  exponentialBackoff: true,
})

if (result.error) throw result.error
```

For cache and KV guidance, see [Cache and KV](patterns-and-conventions.md#cache-and-kv).

## Locks

A [lock](extension-utils-glossary.md#lock) acquisition returns an owner-bound
[lease](extension-utils-glossary.md#lease). If another [owner](extension-utils-glossary.md#owner)
holds the lock, `tryAcquire` returns `null`; use `isLocked` for a read-only check. Always release an
acquired lease in `finally`.

### Process-local lock

Use memory locks only when every contender is in the same process:

```ts
import { createMemoryLockProvider } from '@onderwijsin/directus-extension-utils/server'

const locks = createMemoryLockProvider({
  providerId: 'orders',
  defaultLeaseMs: 30_000,
})

const lease = await locks.tryAcquire('orders:rebuild', { leaseMs: 10_000 })
if (!lease) return // another execution owns the lock

try {
  await rebuildOrders()
} finally {
  await lease.release()
}
```

### Redis lock with all consumer options

Use Redis when multiple Directus processes or replicas can contend:

```ts
import { createRedisLockProvider } from '@onderwijsin/directus-extension-utils/server'

const locks = createRedisLockProvider({
  redisUrl: process.env.REDIS_URL!,
  namespace: 'my-extension:locks', // defaults to directus:locks
  defaultLeaseMs: 30_000, // default lease when tryAcquire omits leaseMs
  isContentionError: (error) => error instanceof Error && error.name === 'ExecutionError',
})

const lease = await locks.tryAcquire('orders:rebuild', { leaseMs: 60_000 })
if (!lease) return

const renewal = setInterval(() => {
  void lease.renew()
}, 20_000)

try {
  await rebuildOrders()
} finally {
  clearInterval(renewal)
  await lease.release()
  await locks.dispose()
}
```

The provider creates and owns the Redis connection. `leaseMs` is the
[lease duration](extension-utils-glossary.md#lease-duration):
[renew](extension-utils-glossary.md#renew) it while long work is running, and
[release](extension-utils-glossary.md#release) it when the work ends. A
[token](extension-utils-glossary.md#token) prevents an old owner from releasing a newer lock
generation.

### Filesystem lock

Use the filesystem provider when contenders share a reliable directory, such as a mounted volume:

```ts
import { createFsLockProvider } from '@onderwijsin/directus-extension-utils/server'

const locks = createFsLockProvider({
  directory: '/var/lib/my-extension/locks',
})

const lease = await locks.tryAcquire('orders:rebuild', { leaseMs: 30_000 })
if (!lease) return

try {
  await rebuildOrders()
} finally {
  await lease.release()
}
```

Filesystem locks do not coordinate containers unless the directory is genuinely shared between them.
Use Redis for normal multi-replica deployments. After a filesystem lease is released, its owner
metadata is removed immediately; the claim marker is reclaimed atomically by the next contender so a
late old owner cannot remove a replacement claim.

## Auto-task handlers

Successful tasks clear their matching marker. If a task throws or rejects, the handler reports the
failure through `onError`, releases the lease, and keeps the marker pending for a later trigger; it
does not automatically retry the task. Lease loss also keeps the marker pending after aborting the
task signal. Tasks should cooperate with the signal and be safe to run again after a failure.

### Marker stores and concurrent triggers

Standalone marker stores are available from the server entry point:

```ts
import {
  createFsMarkerStore,
  createMemoryMarkerStore,
  createRedisMarkerStore,
} from '@onderwijsin/directus-extension-utils/server'
```

Each trigger writes the newest [marker](extension-utils-glossary.md#marker)
[generation](extension-utils-glossary.md#generation); a burst is not silently deduplicated because
the latest generation and timestamp must remain observable. Memory updates are process-local and
synchronous, Redis updates are serialized by the backend KV lock, and filesystem updates are queued
per identifier within one store instance and protected by the shared filesystem lock. Use Redis for
cross-replica coordination.

An [auto-task handler](extension-utils-glossary.md#auto-task-handler) turns repeated triggers into
one debounced execution. The marker records the latest trigger; the
[task lease](extension-utils-glossary.md#task-lease) elects one owner to run it.

### Process-local auto-task

```ts
import {
  createAutoTaskHandler,
  createMemoryTaskHandlerStorage,
} from '@onderwijsin/directus-extension-utils/server'

const storage = createMemoryTaskHandlerStorage({
  lockTimeoutMs: 5 * 60_000,
})

const handleSchemaChange = createAutoTaskHandler({
  taskId: 'schema:snapshot',
  storage,
  debounceMs: 15_000,
  markerLeaseMs: 5 * 60_000,
  taskLeaseMs: 5 * 60_000,
  retryMs: 30_000,
  renewalIntervalMs: 60_000,
  task: async (signal) => {
    await writeSchemaSnapshot({ signal })
  },
  onError: (error) => logger.error('Schema snapshot failed', { cause: error }),
})

await handleSchemaChange() // call this from each relevant Directus event

// During extension shutdown:
handleSchemaChange.dispose()
await storage.dispose()
```

`markerLeaseMs` limits how long an unprocessed trigger remains useful. `taskLeaseMs` controls the
[owner lease](extension-utils-glossary.md#lease) while the task runs. They are separate because a
pending trigger and active work have different lifetimes; in many extensions, setting them to the
same value is still reasonable.

### Redis auto-task for multiple replicas

Use one [storage](extension-utils-glossary.md#storage) factory so locks and markers share the same
backend and namespace:

```ts
import {
  createAutoTaskHandler,
  createRedisTaskHandlerStorage,
} from '@onderwijsin/directus-extension-utils/server'

const storage = createRedisTaskHandlerStorage({
  redisUrl: process.env.REDIS_URL!,
  namespace: 'my-extension:auto-tasks', // defaults to directus:task-handler
  lockTimeoutMs: 5 * 60_000,
  isContentionError: (error) => error instanceof Error && error.name === 'ExecutionError',
})

const handleOrderChange = createAutoTaskHandler({
  taskId: 'orders:reindex',
  storage,
  debounceMs: 10_000,
  markerLeaseMs: 10 * 60_000,
  taskLeaseMs: 5 * 60_000,
  retryMs: 30_000,
  renewalIntervalMs: 60_000,
  task: async (signal) => reindexOrders({ signal }),
  onError: (error) => logger.error('Order reindex failed', { cause: error }),
})

await handleOrderChange()

handleOrderChange.dispose()
await storage.dispose()
```

### Filesystem auto-task

Locks and markers use the same directory. All coordinating processes must be able to read and
atomically write it:

```ts
import {
  createAutoTaskHandler,
  createFsTaskHandlerStorage,
} from '@onderwijsin/directus-extension-utils/server'

const storage = createFsTaskHandlerStorage({
  directory: '/var/lib/my-extension/auto-tasks',
  lockTimeoutMs: 30_000,
})

const handleImport = createAutoTaskHandler({
  taskId: 'catalog:import',
  storage,
  task: (signal) => importCatalog({ signal }),
})
```

For tests, the storage factories also accept injectable clocks and
[token](extension-utils-glossary.md#token) factories where exposed. For production code, use the
defaults.

## Object helpers, MIME, and UUIDs

The common entry point also includes typed object helpers, MIME classification, and UUID helpers.
Use these for small reusable transformations; keep domain-specific parsing at the owning boundary.

### Typed object helpers

```ts
import { fromEntries, keys, toEntries } from '@onderwijsin/directus-extension-utils'

const options = { retries: 3, timeoutMs: 5_000 }
const names = keys(options)
const doubled = fromEntries(toEntries(options).map(([key, value]) => [key, value * 2] as const))
```

`keys` and `toEntries` preserve the input key and value types for typed iteration. `fromEntries`
uses the standard last-entry-wins behavior for duplicate keys.

### MIME classification

```ts
import { classifyMimeType } from '@onderwijsin/directus-extension-utils'

const category = classifyMimeType(upload.mimeType)
if (category === 'image') await createImagePreview(upload)
```

Classification trims and compares case-insensitively. Unknown values return `'unknown'`; pass
`documentMimeTypes` when an extension supports additional document types.

### UUIDs

Use UUID v7 for new sortable identifiers. Use v4 when you specifically need an unsorted random ID,
or pass an input when the ID must be deterministic:

```ts
import { uuid, uuidv4 } from '@onderwijsin/directus-extension-utils'

const sortableId = uuid() // UUID v7; default
const randomId = uuidv4() // UUID v4
const stableId = uuid('external-item') // UUID v5, using the default namespace
const namespacedId = uuid('external-item', customNamespace) // UUID v5
```

## Logging

Server utilities accept a small structured logger contract. Adapt the logger supplied by the
Directus runtime, or use the console-backed default:

```ts
import { createLogger } from '@onderwijsin/directus-extension-utils/server'

const logger = createLogger(context.logger)

logger.info('Extension started', { extension: 'orders' })
logger.error('Import failed', { cause: error instanceof Error ? error.message : error })
```

When supplied, the Pino logger is returned unchanged. Without one, `createLogger` provides a
Pino-like API backed by the corresponding console methods.

## Shutdown

Dispose resources owned by your extension during Directus shutdown:

```ts
handler.dispose() // cancels pending debounce timers
await storage.dispose() // closes provider resources, such as Redis
await locks.dispose() // only for a standalone Redis lock provider
```

[`dispose()`](extension-utils-glossary.md#handler-disposal) does not delete markers and does not
abort a task that is already running. The task should honor its
[`AbortSignal`](extension-utils-glossary.md#abort-signal) when the lease is lost. Dispose the
handler before the [storage](extension-utils-glossary.md#storage) that owns its resources.

## More detail

- [Glossary](extension-utils-glossary.md) — locks, leases, markers, tokens, renewal, and disposal.
- [API reference](../../.agents/skills/directus-extension-utils/references/api-reference.md) — full
  export and option reference for maintainers.
- [Package README](../../packages/extension-utils/README.md) — package-level contract and exports.

### Provider-bound configuration

Provider-sensitive inheritance is restricted to matching providers. A layer without a provider
belongs to the provider inherited from lower layers; lower-layer models, API keys, and base URLs
never acquire an overridden provider from above. When changing provider, supply a matching model and
credentials in that layer, another matching layer, or provider-matched Directus settings. Unbound
lower-layer credentials are not inherited.

An empty or whitespace-only `DIRECTUS_EXTENSIONS_AI_API_KEY` environment value is treated as unset,
allowing startup without an AI key and provider-matched credential fallback. Generation still
requires a complete resolved configuration.
