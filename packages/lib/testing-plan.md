# Testing plan

How `packages/lib` is tested, where each test lives and how to keep tests from overlapping.

## The rule

**Each fact is tested in one place.** A fact visible in an HTTP response belongs to the conformance suite. Everything else is tested by the module that owns it, as listed in the [module table](../../AGENTS.md#library-structure).

| Question                                                                  | Where it goes                     |
| ------------------------------------------------------------------------- | --------------------------------- |
| Does the symbol's JSDoc link to a jsonapi.org anchor?                     | Conformance, under that anchor    |
| Can it be observed in a request and response (status, header, body)?      | Conformance                       |
| Does it fail at build time (`Definition.validate`, `Registry.make`)?      | Module test                       |
| Is it about a type (narrowing, inference, rejected options)?              | Type test (`*.test-d.ts`)         |
| Is it a matrix of inputs to one function (codec, header parser, paging)?  | Module test                       |
| Is it the OpenAPI output (identifiers, schema reuse)?                     | `Resource` module test            |

Sometimes one fact can be reached both ways, for example an invalid `include`. The conformance test then checks the **contract**: a 400 with `source.parameter` set to `include`. The module test checks the **input matrix**: which strings are invalid. Neither repeats the other's assertions.

## Runner: `@effect/vitest`

Use `@effect/vitest` (4.2.2, matching `effect` ^4.2.2) on Vitest 5, not `bun:test`:

- `it.layer(Fixture.layer)` builds the fixture API once per file and gives it to every test. `bun:test` has no equivalent.
- `it.effect` runs tests as Effects with the test services provided (`TestClock` and others), the way Effect tests its own code.
- `it.effect.prop` takes Schema arbitraries, so codec round-trips (`encode ∘ decode`) are generated from the `JsonApi` schemas themselves.
- `it.effect.fails` marks a rule the library doesn't conform to yet. Once someone fixes it, the run fails, which is the cue to change it to `it.effect`.

The costs: two dev dependencies (`vitest`, `@effect/vitest`), and Vitest starts more slowly than `bun test`. Vitest runs on Node unless started with `bunx --bun vitest`.

### Setup

- Add `vitest` and `@effect/vitest` to `packages/lib` `devDependencies`.
- In `packages/lib/package.json`, set `"test": "vitest run"`. The root `bun run test` already filters to this package.
- Add `packages/lib/vitest.config.ts`:
  - `resolve.alias` maps `effected-jsonapi/<Module>` to `src/<Module>.ts`. Without it, the package resolves its own name to a stale `dist`: `resolve.conditions` is ignored there.
  - `test.include: ["src/**/*.test.ts", "test/**/*.test.ts"]`.
  - Type tests (`*.test-d.ts`) run under `bun run check`, not Vitest: its typecheck needs `tsc`, which the workspace doesn't use, and without it reports no errors.
- Replace the `bun:test` placeholder in `src/Definition.test.ts`.

## Layout

```
packages/lib/
  vitest.config.ts
  src/
    <Module>.test.ts            # module tests
    <Module>.test-d.ts          # type tests
  test/
    fixture/                    # the fixture API: public modules only
      registry.ts  serializer.ts  api.ts  handlers.ts  data.ts  layer.ts
    utils.ts                    # Client service: request() + response decoding
    conformance/
      coverage.test.ts
      content-negotiation.test.ts
      document/
        top-level.test.ts
        resource-objects.test.ts
        compound-documents.test.ts
      fetching/
        resources.test.ts  includes.test.ts  sparse-fieldsets.test.ts
        sorting.test.ts    pagination.test.ts  filtering.test.ts
      query-parameters.test.ts
      crud/
        crud.test.ts  creating.test.ts  updating.test.ts  deleting.test.ts
      errors/
        error-objects.test.ts  processing.test.ts
```

## Conformance suite

A black-box test of a fixture API built with the library. It sends raw `Request`s and checks status, headers and body.

### Fixture

- Lives in `test/fixture/`. It imports only public modules (`effected-jsonapi/Registry`, `/Serializer`, `/Middleware`, …), as `apps/example` does. Don't reuse `apps/example`: it's a demo and will keep changing.
- Uses small, in-memory, deterministic data, chosen so that every feature is reachable:
  - a to-one relationship and a to-many relationship
  - an include path two levels deep
  - a sortable attribute and a non-sortable attribute
  - one type on `PageNumberStrategy` and one on `CursorStrategy`
  - filters
  - create, update and delete for at least one type
  - a relationship with only links or meta (no `data`)
- `layer.ts` turns the API into a web handler with `HttpRouter.toWebHandler` (no port), and disposes of it when the layer's scope closes.
- Create a second fixture only when a rule needs a different configuration, such as the `Middleware` options or no `baseUrl`. Name it after that configuration.

### `Client` (`test/utils.ts`)

- `request(method, path, { headers?, body? })` returns `{ status, headers, body }`. `Accept` and `Content-Type` default to the JSON:API media type, and a test overrides them to send a bad request.
- Every response body is decoded against the top-level document schemas from `JsonApi` (data document, compound document, error document). A body that doesn't decode fails the test. That checks the structural rules on every request, so they need no tests of their own beyond the anchor entries below.

### Grouping by anchor

Each folder is a chapter of the spec. Each file is a section, named after its anchors. Inside a file:

- one `describe` per jsonapi.org anchor, titled with the anchor, e.g. `"#fetching-includes"`
- one nested `describe` per `JsonApi` symbol that links to that anchor, titled with the symbol, and a JSDoc `{@link}` back to it

```ts
import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi"; // type-only, for the links
import { Client } from "../../utils";
import * as Fixture from "../../fixture/layer";

it.layer(Fixture.layer)((it) => {
    describe("#fetching-includes", () => {
        /** {@link JsonApi.JsonApiBehaviour.UnsupportedInclude} */
        describe("JsonApiBehaviour.UnsupportedInclude", () => {
            it.effect("responds 400 with source.parameter for an unknown path", () =>
                Effect.gen(function* () {
                    const res = yield* Client.request("GET", "/users?include=unknown");
                    assert.strictEqual(res.status, 400);
                }));
        });
    });
});
```

The `{@link}` means "Find All References" on a `JsonApi` symbol finds its tests as well as the code that enforces it. `JsonApi` isn't a public module, so tests import it by relative path, `import type` only. The fixture still imports only public modules.

If a symbol links to more than one anchor, it gets a `describe` under each. Each one tests only what that anchor's section requires, e.g. `JsonApiResourceObject` under `#document-resource-objects` and again under `#fetching-sparse-fieldsets`.

### How each rule is tested

Each `JsonApiBehaviour` doc says how the library enforces the rule. That decides the kind of test:

| Enforcement              | Test                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| The library enforces it  | `it.effect` against the fixture.                                                                                    |
| Opt-in                   | `it.effect` against the fixture with the option on, and the same request with it off.                               |
| Left to the handler      | The fixture handler applies the rule with the library's error classes; the test checks the status and error document. |
| Not enforced yet         | `it.effect.fails`, so the gap is visible and the test flags when it closes.                                          |

Schemas and interfaces (no behaviour) are tested by a response that exercises them, e.g. `JsonApiMeta` by a response that carries `meta`.

### Coverage check (`conformance/coverage.test.ts`)

It reads `src/JsonApi.ts` and the conformance files as text:

1. From `JsonApi.ts`, it collects every (symbol, anchor) pair: each exported symbol whose JSDoc links to `jsonapi.org/format/#<anchor>`. Bare `jsonapi.org/format/` links are skipped.
2. From the conformance files, it collects each `describe("#<anchor>", …)` block and the `{@link JsonApi.<symbol>}` links inside it.
3. It fails if a pair has no block containing that link (a missing test), and if a block links to a symbol that isn't linked to that anchor (a test in the wrong group).

A symbol that gains a jsonapi.org link then can't go untested.

### Anchor map

This is the current set of (anchor → symbols), taken from `JsonApi.ts`. `coverage.test.ts` is the source of truth; this table is the starting checklist.

**`content-negotiation.test.ts`**

| Anchor                          | Symbols                                                           |
| ------------------------------- | ----------------------------------------------------------------- |
| `#content-negotiation`          | `JsonApiBehaviour.MediaType`                                      |
| `#content-negotiation-servers`  | `JsonApiBehaviour.UnsupportedMediaTypeParameters`, `.NotAcceptable` |

**`document/top-level.test.ts`**

| Anchor                     | Symbols                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `#document-top-level`      | `JsonApiDocument`, `JsonApiCompoundDocument`, `JsonApiErrorDocument`, `JsonApiDocumentLinkName`, `JsonApiBehaviour.TopLevelLinks`, `.TopLevelSelf` |
| `#document-jsonapi-object` | `JsonApiObject`                                                                                                          |
| `#document-meta`           | `JsonApiMeta`                                                                                                            |
| `#document-links`          | `JsonApiLink`, `JsonApiLinks`                                                                                            |
| `#document-member-names`   | `JsonApiMemberName`, `JsonApiBehaviour.MemberNames`                                                                      |

**`document/resource-objects.test.ts`**

| Anchor                                             | Symbols                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `#document-resource-objects`                       | `JsonApiResourceObject`                                                        |
| `#document-resource-object-identification`         | `JsonApiId`                                                                    |
| `#document-resource-object-fields`                 | `JsonApiBehaviour.FieldNames`                                                  |
| `#document-resource-object-links`                  | `JsonApiResourceLinkName`                                                      |
| `#document-resource-object-relationships`          | `JsonApiRelationship`, `JsonApiRelationshipLinkName`, `JsonApiBehaviour.RelationshipObjectMembers` |
| `#document-resource-object-related-resource-links` | `JsonApiBehaviour.RelatedLinks`                                                |
| `#document-resource-identifier-objects`            | `JsonApiIdentifier`                                                            |

**`document/compound-documents.test.ts`**

| Anchor                         | Symbols                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `#document-compound-documents` | `JsonApiCompoundDocument`, `JsonApiBehaviour.FullLinkage`, `.UniqueResourceObjects` |

**`fetching/`**

| File                       | Anchor                               | Symbols                                                                                                   |
| -------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `resources.test.ts`        | `#fetching-resources`                | `JsonApiBehaviour.FetchableLinks`                                                                         |
|                            | `#fetching-resources-responses-404`  | `JsonApiBehaviour.ResourceNotFound`                                                                       |
| `includes.test.ts`         | `#fetching-includes`                 | `JsonApiQueryInclude`, `JsonApiBehaviour.UnsupportedInclude`, `.IncludedResources`                        |
| `sparse-fieldsets.test.ts` | `#fetching-sparse-fieldsets`         | `JsonApiResourceObject`, `JsonApiQueryFields`, `JsonApiBehaviour.SparseFieldsets`                         |
| `sorting.test.ts`          | `#fetching-sorting`                  | `JsonApiQuerySort`, `JsonApiQuerySortField`, `JsonApiBehaviour.UnsupportedSort`, `.SortOrder`             |
| `pagination.test.ts`       | `#fetching-pagination`               | `JsonApiQueryPage`, `JsonApiPaginationLinks`, `JsonApiPaginationLinkName`, `JsonApiBehaviour.PaginationLinks`, `.PaginationOrder` |
| `filtering.test.ts`        | `#fetching-filtering`                | `JsonApiQueryFilter`                                                                                      |

**`query-parameters.test.ts`**

| Anchor                       | Symbols                                                                                      |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `#query-parameters`          | `JsonApiQuery`, `JsonApiBehaviour.UnknownQueryParameters`                                    |
| `#query-parameters-families` | `JsonApiQuery`, `JsonApiQueryKey`, `JsonApiQueryFields`, `JsonApiQueryFilter`, `JsonApiQueryPage` |

**`crud/`**

| File               | Anchor                                  | Symbols                                                                |
| ------------------ | --------------------------------------- | ---------------------------------------------------------------------- |
| `crud.test.ts`     | `#crud`                                 | `JsonApiBehaviour.AtomicRequests`                                      |
| `creating.test.ts` | `#crud-creating`                        | `JsonApiCreateResourceObject`                                          |
|                    | `#crud-creating-client-ids`             | `JsonApiCreateResourceObject`, `JsonApiBehaviour.UnsupportedClientId`  |
|                    | `#crud-creating-responses`              | `JsonApiBehaviour.CreateResponses`                                     |
|                    | `#crud-creating-responses-201`          | `JsonApiBehaviour.CreatedLocation`                                     |
|                    | `#crud-creating-responses-202`          | `JsonApiBehaviour.Accepted`                                            |
|                    | `#crud-creating-responses-404`          | `JsonApiBehaviour.RelatedResourceNotFound`                             |
|                    | `#crud-creating-responses-409`          | `JsonApiBehaviour.ClientIdConflict`, `.CreateConflict`                 |
| `updating.test.ts` | `#crud-updating`                        | `JsonApiUpdateResourceObject`                                          |
|                    | `#crud-updating-resource-attributes`    | `JsonApiBehaviour.PartialUpdate`                                       |
|                    | `#crud-updating-resource-relationships` | `JsonApiBehaviour.UpdateRelationships`                                 |
|                    | `#crud-updating-responses`              | `JsonApiBehaviour.UpdateResponses`                                     |
|                    | `#crud-updating-responses-403`          | `JsonApiBehaviour.UnsupportedRequest`                                  |
|                    | `#crud-updating-responses-404`          | `JsonApiBehaviour.UpdateNotFound`                                      |
|                    | `#crud-updating-responses-409`          | `JsonApiBehaviour.UpdateConflict`, `.ConstraintConflict`               |
| `deleting.test.ts` | `#crud-deleting-responses`              | `JsonApiBehaviour.DeleteResponses`                                     |
|                    | `#crud-deleting-responses-404`          | `JsonApiBehaviour.DeleteNotFound`                                      |

**`errors/`**

| File                     | Anchor               | Symbols                                                                       |
| ------------------------ | -------------------- | ----------------------------------------------------------------------------- |
| `error-objects.test.ts`  | `#error-objects`     | `JsonApiErrorObject`, `JsonApiErrorSource`, `JsonApiErrorLinks`, `toPointer`  |
| `processing.test.ts`     | `#errors-processing` | `JsonApiBehaviour.MultipleErrors`, `.MultipleErrorsStatus`                    |

## Module tests

Module tests live next to their module as `src/<Module>.test.ts` and `src/<Module>.test-d.ts`. They cover only facts the conformance suite can't see. Each test file starts with a JSDoc that links to the module's exports it covers.

| Module            | Runtime tests (`.test.ts`)                                                                                             | Type tests (`.test-d.ts`)                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `JsonApi`         | Query codec matrix (`include`, `fields[x]`, `sort=-a`, empty values, trailing commas); `it.effect.prop` round-trips of the codecs; `JsonApiQueryKey` | —                                                                                                               |
| `Definition`      | Each `validate` failure                                                                                                | —                                                                                                               |
| `Relationship`    | —                                                                                                                      | `Builder` narrowing to registered types; to-one vs to-many                                                      |
| `Registry`        | `resources` is built lazily and only once; `isRegistry`                                                                | Relationship targets must be registered types; `make` rejects invalid configuration                             |
| `QueryParameters` | `toSchema` combinations: include depth, allowed fields per type, page strategy chosen                                  | `Decoded` / `Encoded` per options; `Strict` rejects unknown keys; `IncludePath`, `WithIncludePath`              |
| `Pagination`      | Strategy arithmetic: first, last, prev and next at the edges, `meta.page`, the defaults and the maximum page size      | `Page` type per strategy                                                                                        |
| `Resource`        | OpenAPI output: identifiers such as `user.Document`, no `_1` duplicates (schema reuse)                                 | —                                                                                                               |
| `Serializer`      | `isSerializer`                                                                                                         | See below                                                                                                       |
| `MediaType`       | Header parsing matrix: parameters, q-values, letter case, `ext` and `profile`                                          | —                                                                                                               |
| `Errors`          | The factory: status, `code` and `TypeId` of each class                                                                 | —                                                                                                               |
| `Middleware`      | Library behaviour no spec rule covers, against the fixture: a response that fails to encode gives a 500 | —                                                                                                               |

Every model with a `TypeId` gets one guard test in its module: true for a value built by its constructor, false for a plain object with the same shape.

### `Serializer` type tests

`Serializer`'s interface depends on the shape of the registry, so `Serializer.test-d.ts` uses the fixture registry to check:

- `Serializer.make`'s `resources` accepts only the registry's types; an unknown type is a `@ts-expect-error`.
- The link and meta functions are allowed only where the definitions declare those links and meta.
- Link and meta function arguments are typed per type: `model` is that type's `Model`, and `related` is one model for a to-one relationship and an array for a to-many.
- `serializer.<type>.toDocument(model, options)` requires each included relationship to be present on the model (`Model<D, T, Include>`).
- `ToDocumentOptions` accepts only that type's `include` paths and `fields`.
- `toDocumentCollection`'s pagination input follows the type's strategy (`PageNumberInput` or `CursorInput`).
- The type of the returned document matches the schema in `registry.resources.<type>`.
- The serializer exposes one `ResourceSerializer` per registered type, and no others.

## Order of work

1. Runner setup (`vitest.config.ts`, dependencies, scripts) and `src/Definition.test.ts` rewritten as a real module test.
2. `test/fixture/` and `Client`, with response decoding.
3. `content-negotiation.test.ts`, to prove the fixture, `Client` and grouping work end to end.
4. `coverage.test.ts`. It fails at first and lists every missing pair: that list is the backlog.
5. The remaining conformance files, one spec chapter at a time.
6. Module and type tests (done): `src/<Module>.test.ts` for every module; and `.test-d.ts` for `Serializer`, `Registry`, `Relationship` and `QueryParameters`.
7. The remaining tests, below.

## Remaining tests

From `TODO.md`'s test list. Each row is placed by `.docs/agents/test-guidance.md`: the first matching row wins.

| Test | Spec rule | Home | Needs |
| --- | --- | --- | --- |
| `include` through a relationship to the same type: a resource that is its own friend doesn't loop, and each resource is in `included` once | `#document-compound-documents`, `UniqueResourceObjects` | `document/compound-documents.test.ts` | `user.friends` |
| A required to-one rejects `data: null` in a create and an update | `#crud-creating`, `#crud-updating` | `crud/creating.test.ts`, `crud/updating.test.ts` | — (`post.author`) |
| An update accepts `data: null` for an optional to-one and `data: []` for a to-many, and rejects a to-one sent as an array | `#crud-updating-resource-relationships`, `UpdateRelationships` | `crud/updating.test.ts` | `post.editor`, `user.friends` |
| `toDocument(null)` gives `{ data: null }`, with `included: []` when `include` is sent | `#document-top-level`, `JsonApiDocument` | `document/top-level.test.ts` | `GET /posts/:id/editor` |
| A relationship that isn't loaded is left out, links and all | `#document-resource-object-relationships`, `RelationshipObjectMembers` | `document/resource-objects.test.ts` | — (the posts in `/posts/1?include=author.posts` have no `author` loaded) |
| A link object without `href` is rejected | `#document-links`, `JsonApiLink` | `document/top-level.test.ts`, decoding the schema | — |

Order:

1. The module and type tests (done).
2. The fixture (done): `user.friends` (to-many, to `user`; user 1 is their own friend; replaced by an update) and `post.editor` (optional to-one, only post 1 has one; `GET /posts/:id/editor`).
3. The conformance tests.

When a row is done, remove it here and from `TODO.md`.
