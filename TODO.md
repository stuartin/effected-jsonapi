# TODO

Spec features the library doesn't implement yet are in [jsonapi-todo.md](jsonapi-todo.md).

## Features

- A reverse of `toDocument` for requests, e.g. `fromDocumentUpdate(payload)`, that turns a create / update document into a partial model (`{ title?, authorId?: string | null, … }`). It would handle the three cases for each relationship in one place: not sent (unchanged), `data: null` (removed) and an identifier (set), so handlers don't repeat that check.
- Relationship links without `data`: a relationship that isn't loaded is left out, links included, so `data` stays required. Sending `links` without `data` would need a response relationship schema with `data` optional (at least one of `links`, `data`, `meta`), separate from the request one.
- Encoding outside HttpApi: the serializer returns a document's `Type`, which HttpApi encodes. In another framework (Hono, Express, …) the handler must encode it, e.g. `Schema.encodeSync(registry.resources.user.Document)(document)`, or values like a `Date` attribute or a `NumberFromString` id are sent unencoded. Document this, or add an encoding builder to the serializer.
- Move the JSON:API media type out of `Resource`, so its schemas don't import `effect/http-api`. Today `Resource` applies `MediaType.asJsonApi` to every document schema. `Middleware.ContentNegotiation` (payload type matching), `layerAcceptJson` and OpenAPI all rely on the request schemas declaring `application/vnd.api+json`. A middleware that only sets the response header would break those, so the payload matching and OpenAPI need reworking too. The other option is an HttpApi adapter that applies `asJsonApi` in the contracts. Deferred from the links / meta refactor.
- Resource identity uses the decoded id (`${type}:${id}`), so an id that decodes to an object would collide (`[object Object]`). Key on the encoded id if such ids are ever needed.

## Tests

Not covered yet. Where each one goes follows [the test guidance](.docs/agents/test-guidance.md).

- `include` through a relationship to the same type (`user -> friends -> user`): a resource that is its own friend doesn't loop, and each resource is in `included` once.
- Request relationships: a required to-one rejects `data: null` in `DocumentCreate` and `DocumentUpdate`; `DocumentUpdate` accepts `data: null` for an optional to-one and `data: []` for a to-many; a to-one sent as an array is rejected.
- The serializer's model and `related` are never `null` for a required to-one (types).
- `Middleware.ErrorDocument`: a response that fails to encode gives a 500.
- `toDocument(null)` gives `{ data: null }`, with `included: []` when `include` is sent.
- A link object without `href` is rejected.
- OpenAPI: a declared link or meta is in the schema, one that isn't declared is not; `filter[...]` and `page[...]` are listed as flat, optional keys.
- Serializer `baseUrl`: joined with a base path (`/v1`), and links stay paths without it.
- A relationship that isn't loaded is left out of the resource object, links and all.
- Types (as `// @ts-expect-error` cases):
  - With the decoded query of `include: { depth: 1 }`, an identifier for a direct relationship is a type error, `undefined` is accepted, and an identifier one level deeper is accepted. With a literal `{ include: { author: {} } }`, other relationships accept identifiers. An identifier with extra properties (not a fresh literal) is accepted.
  - `hasInclude`: a path that isn't an include path is a type error; inside `hasInclude(query, "author")`, leaving out `author` is a type error and a full model is accepted, and in the `else` branch leaving it out is accepted; inside `"author.posts"`, `author.posts` is required.
  - Recursion at the maximum depth: a cyclic registry (`user <-> post <-> comment`, `user.friends`) with `include: { depth: 4 }`: `IncludePath` accepts a depth-4 path and rejects a depth-5 one; `hasInclude(query, "posts.comments.author.friends")` requires every segment and accepts identifiers beyond the depth; no "excessively deep" errors.
- Checking a nested model literal in `toDocument` stays fast: it must not be contextually typed while `Q` is inferred (see `Serializer`'s `ModelOf`). Not an assertion: keep it in mind when changing `ModelOf`.
