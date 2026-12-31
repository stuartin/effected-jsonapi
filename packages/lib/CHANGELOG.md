# effected-jsonapi

## 0.1.0

### Minor Changes

- 725e510: Breaking: decoded query parameters changed shape.
  
  - `page` is optional. A request without `page[...]` decodes to no `page`, so an `HttpApiClient` no longer has to send one. Handlers serve the first page with `query.page ?? strategy.defaultPage`; the `Serializer` already does this for the pagination links.
  - A decoded `include` ends each path in `true` instead of `{}`, e.g. `posts.author` -> `{ posts: { author: true } }`. Any value other than `true` or a nested include is now a type error.

### Patch Changes

- 65884a5: Fix `included` dropping linkage: a resource reached through several include paths is now sent with the relationships of every copy, not only its first, so each included resource stays identified by linkage.

## 0.0.4

### Patch Changes

- 5c84780: - add conformance and module tests
  - add jsonapi document

## 0.0.3

### Patch Changes

- d432014: update README.md files

## 0.0.2

### Patch Changes

- ee7d072: npm provenance

## 0.0.1

### Patch Changes

- e9b2734: initial version
