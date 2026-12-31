# TODO

Spec features the library doesn't implement yet are in [jsonapi-todo.md](jsonapi-todo.md).

## Features

- A reverse of `toDocument` for requests, e.g. `fromDocumentUpdate(payload)`, that turns a create / update document into a partial model (`{ title?, authorId?: string | null, … }`). It would handle the three cases for each relationship in one place: not sent (unchanged), `data: null` (removed) and an identifier (set), so handlers don't repeat that check.
- Relationship links without `data`: a relationship that isn't loaded is left out, links included, so `data` stays required. Sending `links` without `data` would need a response relationship schema with `data` optional (at least one of `links`, `data`, `meta`), separate from the request one.
- Encoding outside HttpApi: the serializer returns a document's `Type`, which HttpApi encodes. In another framework (Hono, Express, …) the handler must encode it, e.g. `Schema.encodeSync(registry.resources.user.Document)(document)`, or values like a `Date` attribute or a `NumberFromString` id are sent unencoded. Document this, or add an encoding builder to the serializer.
- Move the JSON:API media type out of `Resource`, so its schemas don't import `effect/http-api`. Today `Resource` applies `MediaType.asJsonApi` to every document schema. `Middleware.ContentNegotiation` (payload type matching), `layerAcceptJson` and OpenAPI all rely on the request schemas declaring `application/vnd.api+json`. A middleware that only sets the response header would break those, so the payload matching and OpenAPI need reworking too. The other option is an HttpApi adapter that applies `asJsonApi` in the contracts. Deferred from the links / meta refactor.
- Resource identity uses the decoded id (`${type}:${id}`), so an id that decodes to an object would collide (`[object Object]`). Key on the encoded id if such ids are ever needed.
- `included` can miss resources when copies of one resource are loaded differently. The serializer follows each include subtree once per resource (its `walked` set), assuming every copy is loaded alike. If a copy without a relationship loaded reaches a subtree first, the resources only a later, loaded copy reaches are never included, though the merged linkage still points at them. Follow each copy instead, or walk the merged model once all copies are added. Add a conformance test in `fetching/includes.test.ts`, under `#fetching-includes` (`JsonApiBehaviour.IncludedResources`), with a fixture model that loads one copy and not the other.

## Notes

- Checking a nested model literal in `toDocument` stays fast: it must not be contextually typed while `Q` is inferred (see `Serializer`'s `ModelOf`). Keep it in mind when changing `ModelOf`.
