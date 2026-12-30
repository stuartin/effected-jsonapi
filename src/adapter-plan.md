# Plan: framework adapters

> **Shelved (2026-12-29).** Not worth building now:
>
> - **Only handlers that aren't written in Effect would benefit.** Effect handlers use HttpApi,
>   which is already supported. Users who don't write handlers in Effect need a few framework-free
>   helpers (`toStandardSchemaV1`, document and error encoding, `negotiate`), not an adapter
>   abstraction.
> - **The size saving is negligible.** `effect/http` and `effect/http-api` are subpaths of the
>   `effect` package, not separate dependencies. Measured with `bun build --minify`, they add
>   about 0.13 KB gzipped to `Registry` + `Serializer`, about 1.6 KB with `Errors`, and about
>   4.7 KB with `Middleware`. An HttpApi app is about 91 KB gzipped on its own.
> - **`toWebHandler` covers mounting.** `HttpRouter.toWebHandler` runs the HttpApi app inside
>   Hono, Elysia, Next.js, Bun, Workers and similar, with no adapter.
>
> Come back to this plan if a native adapter for another framework is actually needed.

## Goal

The core library imports only from `effect`, with no `effect/http` and no `effect/http-api`.
Everything specific to a framework is in an adapter, which is passed to the registry. Everything
then comes from the one registry:

```ts
export const adapter = HttpApiAdapter.make({ includeDetails: true })

export const apiRegistry = Registry.make({ adapter }, {
  user: { … },
  post: { … },
}).relationships({ … })

apiRegistry.resources.post.Document        // carries the adapter's media type (HttpApi)
apiRegistry.errors.NotFound                // a yieldable class, with the adapter's annotations
apiRegistry.middleware.errorDocument       // whatever the adapter returns for it
Serializer.make(apiRegistry, { … })        // unchanged

// handler
return yield* new apiRegistry.errors.NotFound({ detail: `Post "${id}" was not found.` })
// contract
error: [apiRegistry.errors.NotFound]
// custom error
class TooManyRequests extends adapter.TaggedJsonApiError<TooManyRequests>()("TooManyRequests", { status: 429, title: "Too Many Requests" }) {}
```

## Dependency rule

```
core      JsonApi ← MediaType ← Errors ← Adapter ← Registry ← Serializer   (only "effect")
adapter   Adapter, Errors, MediaType ← HttpApiAdapter                       (effect/http* allowed)
```

- `Registry` takes an adapter, and depends only on the core `Adapter` module.
- An adapter never takes or imports `Registry`, `Resource` or `Serializer`.
- So the core knows no framework, and a new framework is a new module (open/closed).
- An adapter that needs a third-party package (e.g. `hono`) has its own entry point, so neither
  the core nor other adapters need that package installed.

## The adapter

Each adapter calls the core constructor, giving a name and three hooks. Its options (e.g.
`includeDetails`) go to its own `make` and the hooks close over them, so the core never types
them.

```ts
// Adapter.ts (core)
export const make = <const M extends MiddlewareHooks>(name: string, hooks: {
  /** Applied to the four document schemas. Optional: defaults to the identity. */
  readonly document?: <S extends Schema.Top>(schema: S) => S["Rebuild"]
  /** Annotations for every error class, built-in and custom, from its declaration. */
  readonly errors: (declaration: Errors.Declaration) => Schema.Annotations.Annotations
  /** Each called once, with the adapter's error classes. Each returns whatever its framework uses. */
  readonly middleware: M
}): Adapter<{ readonly [K in keyof M]: ReturnType<M[K]> }>

export interface MiddlewareHooks {
  readonly errorDocument: (errors: ErrorClasses) => unknown        // failures become error documents: 400, 500
  readonly contentNegotiation: (errors: ErrorClasses) => unknown   // unsupported Content-Type → 415, Accept → 406
  readonly contentType: (errors: ErrorClasses) => unknown          // what is read and written: JSON:API, optionally plain JSON requests
}

export interface Adapter<M> {
  readonly [TypeId]: typeof TypeId                 // "~jsonapi/Adapter", with isAdapter
  readonly name: string
  readonly document: <S extends Schema.Top>(schema: S) => S["Rebuild"]
  readonly errors: ErrorClasses                    // one class per Errors.declarations entry
  readonly TaggedJsonApiError: Errors.Factory      // for custom errors, with the same annotations
  readonly middleware: M
}
```

`make` works in this order:
1. Build `TaggedJsonApiError`: the core factory with `hooks.errors` applied.
2. Build `errors`: that factory over `Errors.declarations`.
3. Call each middleware hook **once** with `errors`.

So the middleware fails with exactly the classes `registry.errors` exposes, and everything is
built once. OpenAPI merges by object, so a second copy would appear as `error.NotFound_1`.

The rules behind each middleware are framework-free functions in `Adapter.ts`. They return plain
data, and the adapter builds the error from its own `errors`:

- `negotiate({ hasBody, contentType, accept }, declared, { allowCharset })` returns
  `Option<{ tag: "UnsupportedMediaType" | "NotAcceptable", source }>`. Its logic is the body of
  today's `layerContentNegotiation`.
- `toBadRequest(location, issue, { includeDetails })` returns `{ detail?, source? }`, with
  `location` one of `"query" | "body" | "header" | "path"`. Its logic is `formatIssues`,
  `toQueryKey` and the request side of `sides`.

Two adapters can't disagree on status codes or `source`, because neither implements these rules.

## Errors: the core builds the classes, adapters annotate them

- **Core `Errors`:**
  - `declarations`: the tag, `status` and `title` of each built-in error.
  - `Declaration`: the type of one declaration.
  - The class factory, today's `TaggedJsonApiError` minus the HTTP parts, taking extra
    annotations: a yieldable `Schema.Error` that encodes to a single-error document, with
    `ErrorReporter.ignore` below 500.
  - The `TypeId`, `isTaggedJsonApiError` and the field types.
  - It imports only `effect`.
- **Why the core builds them.** `registry.errors.NotFound` is typed exactly, as a yieldable class
  with the error fields, without type parameters from the adapter. Custom errors get the same
  treatment, through `adapter.TaggedJsonApiError`.
- **Removed from the core:**
  - The `httpApiStatus` and `~httpApiEncoding` annotations. They come from the HttpApi adapter's
    `errors` hook.
  - `HttpServerRespondable`. It's used today only to render the 500 in `errorDocument`. If
    failing with the declared `errors.InternalServerError` gives the same response and reporting,
    drop it. If not, widen the hook to return `{ annotations, prototype }`. Step 3 decides.

## Two adapters, side by side

```ts
// HttpApiAdapter.ts
export const make = (options?: { includeDetails?: boolean; allowCharset?: boolean }) =>
  Adapter.make("HttpApiAdapter", {
    document: asJsonApi,   // HttpApi reads the media type from the schema: request matching, OpenAPI, client
    errors: (declaration) => ({ httpApiStatus: declaration.status, "~httpApiEncoding": encoding }),
    middleware: {
      errorDocument:      (errors) => /* { Service, layer }: declares BadRequest + InternalServerError */,
      contentNegotiation: (errors) => /* { Service, layer }: declares UnsupportedMediaType + NotAcceptable */,
      contentType:        () => /* { layerAcceptJson } */,
    },
  })

// HonoAdapter.ts (later, own entry point)
export const make = (options?: { includeDetails?: boolean }) =>
  Adapter.make("HonoAdapter", {
    // no `document`: Hono reads no schema annotations
    errors: () => ({}),
    middleware: {
      errorDocument:      (errors) => /* ErrorHandler for app.onError: a TaggedJsonApiError → its document and status */,
      contentNegotiation: (errors) => /* MiddlewareHandler: Adapter.negotiate → new errors[tag](…) */,
      contentType:        () => /* MiddlewareHandler: after next(), set Content-Type: application/vnd.api+json */,
    },
  })
```

HttpApi services are classes declared inside the hook, with the adapter name in their key
(`~jsonapi/HttpApiAdapter/ErrorDocument`).

## Target structure

```
core
  MediaType   contentType, isJson, isJsonApi, isSupported, toMediaRanges, toType   (encoding and asJsonApi go)
  Errors      declarations, Declaration, the class factory (taking annotations), Factory, TypeId,
              isTaggedJsonApiError, the field types
  Adapter     make, Adapter, MiddlewareHooks, ErrorClasses, TypeId, isAdapter, negotiate, toBadRequest
  Resource    fromDefinitions(definitions, document): applies it to the four document schemas
  Registry    make({ adapter }, resources): resources (through adapter.document), errors and middleware
              (from the adapter); `.relationships` keeps the adapter
  Serializer  unchanged

HttpApiAdapter
  make(options) -> Adapter.make("HttpApiAdapter", { document: asJsonApi, errors, middleware })
  asJsonApi, encoding (moved from MediaType)
```

## Steps

### 1. Core Errors
- Split `Errors.ts`:
  - Keep `declarations` and `Declaration`.
  - Keep the class factory, now taking annotations, with no `httpApiStatus`,
    `~httpApiEncoding` or `Respondable`.
  - Keep `TypeId`, `isTaggedJsonApiError` and the field types.
  - Remove the `effect/http` import.
- Move the JSDoc for each built-in error, with its `JsonApiBehaviour` links, onto its
  `declarations` entry.
- The built-in classes are no longer exported from `Errors`. They come from `registry.errors`.

### 2. Core Adapter, Resource and Registry
- Create `src/lib/Adapter.ts`: `make`, the interfaces, `TypeId`, `Proto`, `isAdapter`, `negotiate`
  and `toBadRequest`.
- `MediaType`: remove `encoding` and `asJsonApi`, and with them the `effect/http-api` import.
- `Resource.fromDefinitions(definitions, document)`: replaces both `.pipe(MediaType.asJsonApi)`
  calls and removes the `MediaType` import.
- `Registry`:
  - `make({ adapter }, resources)`. `makeProto(definitions, adapter)` passes `adapter.document`
    to `Resource.fromDefinitions`, and `.relationships` keeps the adapter.
  - Add `errors` and `middleware` to `Registry<D, A extends Adapter.Any>`. `resources` keeps its
    type, because `document` returns `S["Rebuild"]`.

### 3. HttpApi adapter
- Create `src/lib/HttpApiAdapter.ts`:
  - `asJsonApi` and `encoding`, moved from `MediaType`.
  - `make(options)` built with `Adapter.make`.
  - The `errorDocument` hook maps `HttpApiSchemaError["kind"]` to a location and builds
    `errors.BadRequest` from `Adapter.toBadRequest`.
  - The `contentNegotiation` hook builds `errors[tag]` from `Adapter.negotiate`.
  - Decide the 500: either `Effect.fail(new errors.InternalServerError({}))`, or keep
    `Respondable` through the `errors` hook (see Errors).
- Delete `src/lib/Middleware.ts`.

### 4. Example
- `resources.ts`: `export const adapter = HttpApiAdapter.make({ includeDetails: true })` and
  `Registry.make({ adapter }, { … })`.
- Contracts: `error: [apiRegistry.errors.NotFound, …]`, with no import of `lib/Errors`.
- Handlers: `new apiRegistry.errors.NotFound({ detail })`.
- `api.ts`: `.middleware(apiRegistry.middleware.errorDocument.Service)`, and the same for content
  negotiation.
- `index.ts`: provide the two layers, and merge `apiRegistry.middleware.contentType.layerAcceptJson`.
  The `includeDetails` option moves to `HttpApiAdapter.make`.

### 5. Docs
- `AGENTS.md`:
  - Update the pipeline diagram (`Registry.make({ adapter })`).
  - Module table: add `Adapter` and `HttpApiAdapter`, remove `Middleware`, and change the
    `MediaType`, `Errors`, `Resource` and `Registry` rows.
  - Update the import graph.
  - Add the rules: core imports only `effect`; adapters never import `Registry`, `Resource` or
    `Serializer`; an adapter with a third-party dependency has its own entry point.
- `TODO.md`: remove the media type item.
- JSDoc on the new exports. Keep `@since 0.1.0` on the moved ones.

## Verification
- `bun run check`.
- `grep -l 'from "effect/' src/lib/*.ts` lists only `HttpApiAdapter.ts`.
- `grep -lE 'from "\./(Registry|Resource|Serializer)"' src/lib/HttpApiAdapter.ts` finds nothing.
- Unit tests for `negotiate` and `toBadRequest`.
- Regenerate the OpenAPI document and diff it against `generated-spec.json`: expect no change and
  no `_1` identifiers.
- Run the example and check:
  - `text/plain` body → 415.
  - `Accept: application/vnd.api+json; ext=x` → 406.
  - `?sort=unknown` → 400 with `source.parameter: "sort"`.
  - An unknown id → 404 document.
  - An `application/json` body → accepted.
  - A forced response encoding failure → 500 document, reported.
  - Every response has `Content-Type: application/vnd.api+json`.

## Risks and trade-offs
- **Declaration emit.** The HttpApi services are classes declared inside a hook. That compiles
  today (`noEmit`). If the library later emits `.d.ts` files, give `HttpApiAdapter.make` an
  explicit return type that names the services through exported interfaces.
- **Service keys.** Keys are per adapter name, so two adapters of the same kind in one app would
  collide. That's fine with one adapter per app, but say so in the `make` JSDoc.
- **Clients that import the registry also import the adapter.** An HttpApi client imports
  `effect/http-api` anyway. Layers are values, not running servers.
- **Custom errors come from the adapter value** (`adapter.TaggedJsonApiError`), not from `Errors`,
  so they carry the framework's annotations.

## Later
- `HonoAdapter`, with its own entry point. Its handlers are promises, so it also runs Effects with
  `runPromiseExit` and passes a `TaggedJsonApiError` from the `Cause` to `errorDocument`.
- Shared conformance tests run against each adapter.
- The Serializer encoding builder (TODO.md: "Encoding outside HttpApi").
