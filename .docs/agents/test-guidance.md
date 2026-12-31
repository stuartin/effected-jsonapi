# Test guidance

Read this before adding a test, a feature, or a jsonapi.org link in `JsonApi`. Tests use `@effect/vitest` (`it.effect`, `it.layer`), following `.references/effect/ai-docs/src/09_testing/`. Run them with `bun run test`; type tests (`*.test-d.ts`) run under `bun run check`.

## Each fact has one home

Test a fact in exactly one place: the first row that matches it.

| The fact                                                          | Its home                                        |
| ----------------------------------------------------------------- | ----------------------------------------------- |
| A `JsonApi` symbol whose JSDoc links to a jsonapi.org anchor      | Conformance, under that anchor                  |
| Anything the spec requires of a request and response              | Conformance                                     |
| Library behaviour seen in a response that no spec rule covers     | `src/<Module>.test.ts`, against the fixture     |
| A build-time failure (`Definition.validate`, `Registry.make`)     | `src/<Module>.test.ts`                          |
| An input matrix of one function (codec, header parser, paging)    | `src/<Module>.test.ts`                          |
| A type: narrowing, inference, a rejected option                   | `src/<Module>.test-d.ts`                        |
| A `TypeId` model                                                  | One guard test in its module                    |

When a fact is reachable both ways, conformance asserts the contract (status, `source`, document) and the module test asserts the input matrix. Each side keeps to its own assertions.

## Conformance

Conformance tests live in `packages/lib/test/conformance/`. They send raw `Request`s to the fixture API in `test/fixture/`, which is built from public modules only (`effected-jsonapi/<Module>`). Every response body is decoded against the `JsonApi` document schemas by `test/utils.ts`.

When a test needs something the fixture lacks, extend the fixture; a different middleware configuration is an option of `make` in `test/fixture/layer.ts`. Don't test against `apps/example`: it's a demo and keeps changing.

Group the tests by the spec:

- Folder: the spec chapter (`document/`, `fetching/`, `crud/`, `errors/`).
- File: the section.
- `describe("#<anchor>")`: one block per jsonapi.org anchor.
- Nested `describe("<Symbol>")`: one block per `JsonApi` symbol that links to that anchor. Put `/** {@link JsonApi.<Symbol>} */` above it, with `import type * as JsonApi` from `src/JsonApi`.

A symbol linked to several anchors gets a block under each one, testing what that anchor's section requires. A rule enforced at build time, such as `MemberNames`, is still conformance: assert that `Registry.make` throws.

How a `JsonApiBehaviour` doc says the rule is enforced decides its test:

| Enforcement            | Test                                                                         |
| ---------------------- | ---------------------------------------------------------------------------- |
| The library enforces it | `it.effect` against the fixture                                              |
| Opt-in                 | `it.effect` with the option on, and again with it off                        |
| Left to the handler    | The fixture handler throws the library's error class; assert the response    |
| Not enforced yet       | `it.effect.fails`; when it starts passing, change it to `it.effect`          |

`test/conformance/coverage.test.ts` enforces the grouping. It turns red when an anchor-linked symbol has no block under its anchor, or when a block links a symbol to an anchor its JSDoc doesn't name.

## Module and type tests

Module tests sit next to their module, as `src/<Module>.test.ts` and `src/<Module>.test-d.ts`. They cover only the facts conformance can't see. Use `it.effect.prop` with Schema arbitraries for codec round-trips.

When a type depends on the registry's shape (`Serializer`, `QueryParameters`, `Relationship`), check it in `.test-d.ts` with `expectTypeOf` and `@ts-expect-error`, against the fixture registry.

## README

Each `// <file>.ts` code block in `packages/lib/README.md` is a file in `packages/lib/test/readme/`, which `bun run check` type-checks. `test/readme.test.ts` keeps them equal, runs the client against the README's own server, and checks the logged response and the query parameters notes. Change a block and its file together; regenerate a documented response from the test's output.

## With every change

- A new or changed `JsonApi` anchor link: add or move its conformance block.
- A new `JsonApiBehaviour` type: add its test, chosen by its enforcement.
- A new public export: add a module or type test only for what conformance can't see.
- A new `TypeId` model: add its guard test.
- Finish with `bun run test` and `bun run check` both green.
