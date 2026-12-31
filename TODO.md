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
- `toDocument(null)` gives `{ data: null }`, with `included: []` when `include` is sent.
- A link object without `href` is rejected.
- A relationship that isn't loaded is left out of the resource object, links and all.
- Checking a nested model literal in `toDocument` stays fast: it must not be contextually typed while `Q` is inferred (see `Serializer`'s `ModelOf`). Not an assertion: keep it in mind when changing `ModelOf`.
