# Writing Code

## KISS (Keep It Simple, Stupid)

- Encourages Claude to write straightforward, uncomplicated solutions
- Avoids over-engineering and unnecessary complexity
- Results in more readable and maintainable code

## YAGNI (You Aren't Gonna Need It)

- Prevents Claude from adding speculative features
- Focuses on implementing only what's currently needed
- Reduces code bloat and maintenance overhead

## SOLID Principles

- Single Responsibility Principle
- Open-Closed Principle
- Liskov Substitution Principle
- Interface Segregation Principle
- Dependency Inversion Principle

# Project instructions

Run `bun run check` from the workspace root. Before changing a feature, read its [project guide](.docs/README.md) and the README in the app or package you are changing.

This is a Bun workspace:

- [`packages/lib`](packages/lib) is the library, published as `effected-jsonapi`. Work here unless the task is about the example. Only the modules listed in the `exports` of [`packages/lib/package.json`](packages/lib/package.json) are public: to make another module public, add it there and to the `build` script's entry points.
- [`apps/example`](apps/example) is an example server that uses the library. It imports the library's public modules (`effected-jsonapi/<Module>`), never its files by relative path, and is never part of the library build.

Run `bun run build` to build the library and `bun run dev` to run the example.
Only read the `effect-jsonapi` package for inspiration, always implement how the effect library would implent things, specifically Schema

## Work with Effect

Before changing Effect code, read the [Effect guidance](.docs/agents/effect-guidance.md) and start API lookups in the version-matched `.references/effect/LLMS.md`.

## Library structure

Everything in `packages/lib/src` is built from the `Definitions`. Each fact has one owning module; other modules call it rather than re-derive it. Before adding a helper, type or schema, read the owning module's exports: it may already exist.

A helper that several modules share, and that no module in the table owns, lives in `packages/lib/src/internal/<file>.ts`, with a lowercase file name, e.g. [`internal/path.ts`](packages/lib/src/internal/path.ts). Internal files aren't public API.

```
Registry.make → .relationships → Definitions                        (the contract: schemas only)
  Definition.validate, each time
  registry.resources → Resource.fromDefinitions(definitions)
    toResourceObjectSchemas → toResource per type
                                       └─ QueryParameters.toSchema
  Serializer.make(registry, { baseUrl?, resources })                 (the implementation: link and meta values)
    toResourceSerializer per type → toCompoundDocument
```

| Module                                                   | Owns                                                                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`JsonApi`](packages/lib/src/JsonApi.ts)                 | The spec: its schemas, query parameter codecs and server rules (`JsonApiBehaviour`). The only module that links to jsonapi.org. Depends on nothing in `packages/lib/src`. |
| [`Definition`](packages/lib/src/Definition.ts)           | The configuration types and every fact about one definition, including its validation.                                                                                    |
| [`Relationship`](packages/lib/src/Relationship.ts)       | To-one and to-many relationships, and the `Builder` that `Registry` narrows to its types.                                                                                 |
| [`QueryParameters`](packages/lib/src/QueryParameters.ts) | Query parameter options, their decoded and encoded types, and their schema, from the `Definitions`.                                                                       |
| [`Pagination`](packages/lib/src/Pagination.ts)           | Strategies: the `page` members, and the links and `meta.page` of a page.                                                                                                  |
| [`Resource`](packages/lib/src/Resource.ts)               | The schemas of each resource, from the `Definitions`.                                                                                                                     |
| [`Serializer`](packages/lib/src/Serializer.ts)           | Documents built from models: links, meta, `included`, sparse fieldsets and pagination, from the `Definitions` and the functions given to `Serializer.make`.               |
| [`Registry`](packages/lib/src/Registry.ts)               | Collecting the `Definitions`. Builds its resources lazily, on first read of `resources`.                                                                                  |
| [`Errors`](packages/lib/src/Errors.ts)                   | The error class factory and the error classes.                                                                                                                            |
| [`Middleware`](packages/lib/src/Middleware.ts)           | The error document, content negotiation and `application/json` middleware.                                                                                                |
| [`MediaType`](packages/lib/src/MediaType.ts)             | The JSON:API media type, its `HttpApi` encoding (which `Resource` and `Errors` apply) and parsing media type headers.                                                     |

Imports point one way:

```
JsonApi ← Relationship ← Definition ← QueryParameters ← Resource ← Registry ← Serializer
JsonApi ← Pagination ← QueryParameters
JsonApi ← MediaType ← Errors ← Middleware
          MediaType ← Resource
```

The reverse imports are `Definition`'s `import type * as QueryParameters`, for `Definition.queryParameters`, and `Relationship`'s `import type * as Definition`, for `Definition.ObjectOptions`. Any other reverse import must also be `import type` only.

Models:

- Every model a constructor makes has a `TypeId`, a `Proto` that holds it, and an `is*` guard, as in Effect (see each module's Guards section). The `TypeId` is `"~jsonapi/<Module>"`, or `"~jsonapi/<Module>/<Model>"` when the model isn't named after its module, e.g. `"~jsonapi/Pagination/Strategy"`.
- Configuration written as a plain object (`Definition`, `QueryParameters.Options`) and schemas have none: a guard couldn't tell a plain object from one a constructor made.

The spec, in `JsonApi`:

- Only `JsonApi` links to jsonapi.org. Other modules link to the `JsonApi` symbol they implement, e.g. `{@link JsonApi.JsonApiResourceObject}`, with `import type * as JsonApi from "./JsonApi"` if the module needs nothing else from it.
- Each spec schema has an interface of the same name that types the schema, as in Effect, and a constant or constructor that is checked against it. Read a value type as `JsonApi.JsonApiLink["Type"]` rather than re-declaring it.
- Build spec schemas with the `JsonApi` constructors, e.g. `JsonApi.JsonApiResourceObject(type, id, attributes, relationships)`, rather than `Schema.Struct`, so each schema's shape is checked against its interface.
- A rule a schema can't express (a status code, uniqueness, a parameter that is rejected) is a type in the `JsonApiBehaviour` namespace, whose value is its level (`"MUST"`, `"SHOULD"` or `"MAY"`). Its doc follows the `JsonApiBehaviour` rule under [JSDocs](#jsdocs). Code that enforces a rule, and each error class for a rule, links to its type; to find that code, find the type's references.
- The wire key of a query parameter (`name` or `family[member]`) is written only in `JsonApiQueryKey`. An error's `source` comes from `Middleware`'s `toQueryKey` (`parameter`, built with `JsonApiQueryKey`) or `JsonApi.toPointer` (`pointer`).

Conventions inside `Resource`:

- A per-type function takes `(definition, type)`, the order `Record.map` passes them.
- A schema that another type references (`Identifier`, `ResourceObject`, the relationship fields, `included`) is built once for every type in `toResourceObjectSchemas` and reused. OpenAPI merges schemas by object, not by `identifier`: a second copy appears as `user.Identifier_1`.
- Annotate a resource's schemas with `annotations(type, name, description)`, giving identifiers like `user.Document`.

## Naming

The exports of `packages/lib/src` are the vocabulary: name a new type from the words its owning module already uses, e.g. a new `Resource` member after `Document` / `DocumentCollection`. Follow these conventions:

- `JsonApi*` prefix only on types defined by the JSON:API spec.
- `make`, `is*` guards, `from*`, `default*`, as in Effect; `to*` for a value built from another, e.g. `toId(definition)`, `toDocument(model)`.
- `Any` / `*Any` for the widened type, e.g. `Resource.Any`, `QueryParameters.IncludeAny`.
- `Collection` suffix for the collection variant: `Document` / `DocumentCollection`.
- Each query parameter's option and decoded types are named after the parameter: `include` → `IncludeOptions` / `Include`.

## JSDocs

Write public docs for a developer who has never read the source: what it does, how to use it, and what using it implies. Keep every comment ultra-concise, scannable, and high-signal.

### Strict Rules

1. **Public API only:** Do not add JSDocs to internal/private helpers unless they contain complex, non-obvious business logic.
2. **Focus on intent:** Summaries must be 1–2 short sentences explaining _what_ the function accomplishes, _why_ to use it, and its side effects or implications (e.g. it replaces earlier values, causes something to happen). Describe behaviour the caller sees, never how the code works internally.
3. **Edge cases under `@remarks`:** Put complicated edge cases, defaults and constraints in a short `@remarks` block after the summary, not in the summary. Leave it out when there are none.
4. **Document options of public call sites:** Any make() function and its arguments type gets a short doc (one line where possible), on the property itself, so it shows on hover: what it controls, its default and any constraint. Keep option docs out of the parent's `@remarks`. If a generic parameter hides the options type from the hover (e.g. `C & Validate<C>`), intersect the options type back in, as `Registry.make` does: the one type change a JSDoc task may make.
5. **Omit obvious tags:** Only add `@param` or `@returns` if they explain non-obvious behavior, constraints, defaults, or edge cases. If a parameter name and its TS type make it self-explanatory, leave the tag out.
6. **Never repeat TypeScript types:** Do NOT include `{type}` annotations in `@param` or `@returns` (e.g., use `@param userId - ...`, not `@param {string} userId - ...`). Let TypeScript be the single source of truth for types.
7. **Document errors and deprecations:** Always add `@throws` if the function explicitly throws errors consumers need to catch, including errors thrown by functions it calls.
8. **Add minimal `@example` blocks:** Include a brief, realistic `@example` only for primary entry points or non-obvious workflows. Keep examples preferably under 5 lines, max 10.
9. **Categorize public exports:** Add a single `@category` tag to top-level exported functions, classes, and types, named as in Effect: lowercase and by kind, e.g. `constructors`, `guards`, `models`, `schemas`, `utilities`. In `JsonApi`, prefix it with `JSON:API`, e.g. `JSON:API models`. Keep category names consistent across the library.
10. **Preserve `@since` versions:** Keep existing `@since` tags untouched. Do not invent version numbers or backfill `@since 1.0.0` on existing code unless explicitly specified.
11. **`JsonApiBehaviour` types follow their own format:** a short, succinct summary of the spec rule, a link to it on jsonapi.org, and the enforcement: whether the library enforces it, makes it opt-in, leaves it to the handler or doesn't enforce it yet. The 1–2 sentence limit doesn't apply, but keep it brief.

### Output Format

- Output only the updated code with clean JSDocs.
- Do not alter any runtime logic or TypeScript type signatures.
