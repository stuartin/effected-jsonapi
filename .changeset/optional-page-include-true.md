---
"effected-jsonapi": minor
---

Breaking: decoded query parameters changed shape.

- `page` is optional. A request without `page[...]` decodes to no `page`, so an `HttpApiClient` no longer has to send one. Handlers serve the first page with `query.page ?? strategy.defaultPage`; the `Serializer` already does this for the pagination links.
- A decoded `include` ends each path in `true` instead of `{}`, e.g. `posts.author` -> `{ posts: { author: true } }`. Any value other than `true` or a nested include is now a type error.
