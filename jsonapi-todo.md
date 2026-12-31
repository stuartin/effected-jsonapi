# JSON:API v1.1: what's left

This lists the parts of the [JSON:API v1.1 spec](https://jsonapi.org/format/) that `effected-jsonapi` doesn't implement or document yet. Rules the library already enforces, or documents as left to the handler, are in `JsonApiBehaviour` in [`packages/lib/src/JsonApi.ts`](packages/lib/src/JsonApi.ts). Use "find all references" on a type to see the code that handles it.

Each item gives the spec level, what's missing and a suggested approach. When you finish one, add a `JsonApiBehaviour` type for any rule a schema can't express, and remove the item from this file.

## Features

### Relationship endpoints

[Fetching relationships](https://jsonapi.org/format/#fetching-relationships), [updating relationships](https://jsonapi.org/format/#crud-updating-relationships)

Today a relationship's `self` link can be declared, but no schemas exist for the URL it points to.

| Level | Rule |
|---|---|
| MUST | `GET` on a relationship `self` link returns `200` with the linkage as primary data. |
| MUST | An empty relationship returns `200` with `data: null` or `data: []`. A missing relationship URL returns `404`. |
| MAY | A relationship document's top-level `links` has `self` and `related`. `JsonApiDocumentLinkName` has no `related` yet: see `TopLevelLinks`. |
| MUST | `PATCH` on a to-one relationship takes `data` set to an identifier or `null`. |
| MUST | `PATCH`, `POST` and `DELETE` on a to-many relationship take `data` set to an array of identifiers. `PATCH` replaces every member, `POST` adds the missing ones, `DELETE` removes the given ones, or each returns `403`. |
| MUST | Responses: `200` with the linkage when the server changed more than requested, otherwise `200` or `204`; `202` while processing; `403` when unsupported. |

Suggested approach: add `Relationship`, `RelationshipUpdate` and similar schemas to `Resource` for each relationship, built with a new `JsonApi` relationship-document constructor. Add `toRelationshipDocument` to the `Serializer`.

### `lid`: local ids

[Identification](https://jsonapi.org/format/#document-resource-object-identification), [resource identifier objects](https://jsonapi.org/format/#document-resource-identifier-objects)

| Level | Rule |
|---|---|
| MAY | A resource created by the client may carry `lid` in place of `id`. |
| MUST | An identifier of a new resource has `lid` when it has no `id`. |
| MUST | A `lid` is a string, and is the same in every representation of the resource in the document. |

This only matters when one request creates several linked resources, such as the Atomic Operations extension. Skip it until an extension needs it.

### Pagination links on to-many relationship objects

[Relationships](https://jsonapi.org/format/#document-resource-object-relationships)

| Level | Rule |
|---|---|
| MAY | A to-many relationship object's `links` may have `first`, `last`, `prev` and `next`. |
| MUST | They paginate the relationship data, not the related resources. |

`JsonApiRelationshipLinkName` is only `self` and `related`.

### Identifier `meta`

[Resource identifier objects](https://jsonapi.org/format/#document-resource-identifier-objects)

| Level | Rule |
|---|---|
| MAY | An identifier may have `meta`, e.g. a role on each member of `team.members`. |

This was skipped on purpose. Each type's `Identifier` schema is built once and shared, so OpenAPI doesn't duplicate it, but identifier `meta` belongs to one relationship. That relationship would need its own identifier schema, plus a `meta` function in the `Serializer` for each related model.

### Documents without primary data

[Top level](https://jsonapi.org/format/#document-top-level)

| Level | Rule |
|---|---|
| MAY | A `200` response to a delete, a create or an update may be a document with top-level `meta` and no `data`. |
| MAY | A request document may carry top-level `meta` and `jsonapi`. Today `JsonApiDocument` is `{ data }`, so both are silently dropped. |

### `jsonapi` and `links` on error documents

[Top level](https://jsonapi.org/format/#document-top-level)

| Level | Rule |
|---|---|
| MAY | An error document may have `jsonapi` and `links`, as well as `errors`. |

`JsonApiErrorDocument` accepts optional `meta` and `jsonapi`, but the error classes only send `{ errors }`. Sending the registry's `jsonapi` would mean the `ErrorDocument` middleware and the error classes knowing about it. Error-document `links` were left out because nothing would produce them.

`JsonApiObject.version` is the literal `"1.1"`. That means an error class can't decode an error response from a server that reports `"1.0"`. Loosen this if the error classes are used as a client.

## Content negotiation

[Server responsibilities](https://jsonapi.org/format/#content-negotiation-servers)

| Level | Rule | Status |
|---|---|---|
| MUST | A request `Content-Type` with an unsupported `ext` gets `415`. | Enforced by `ContentNegotiation`, which rejects every `ext`, but documented only inside `UnsupportedMediaTypeParameters`. Give it its own type. |
| MUST | An `Accept` header whose JSON:API media types all have an unsupported `ext` gets `406`. | As above, inside `NotAcceptable`. |
| MUST | Ignore any requested profile the server doesn't recognise. | Probably handled, since `profile` is accepted. Add a type and a test. |
| SHOULD | Try to apply the requested profiles. | No profiles are supported. |
| SHOULD | A server that supports `ext` or `profile` sends `Vary: Accept`. | Not sent. Needed once profiles or extensions are supported. |
| MUST | Send `Content-Type` with the `ext` and `profile` parameters that were applied. | Not applicable until extensions or profiles are supported. |

## Extensions and profiles

[Extensions](https://jsonapi.org/format/#extensions), [profiles](https://jsonapi.org/format/#profiles)

None are supported. Supporting them would need:

| Level | Rule |
|---|---|
| MUST | An extension's members and query parameters carry its namespace prefix, e.g. `atomic:operations`. |
| MUST | A namespace is 1 or more characters of `a-z`, `A-Z` or `0-9`. The query parameter name after the prefix is `a-z` only. |
| MUST | Extensions and profiles don't loosen or change any spec rule. |
| MUST | `@`-members are ignored when applying the spec. This already holds, because `Schema.Struct` drops unknown keys. |

## Query parameters

| Level | Rule | Status |
|---|---|---|
| MUST | A [custom query parameter](https://jsonapi.org/format/#query-parameters-custom) name is a legal member name with at least one character outside `a-z`, e.g. `camelCase`. Any other name gets `400`. | Not needed yet: `UnknownQueryParameters` rejects every custom parameter. Validate the name once custom parameters are allowed. |
| SHOULD / MUST | [Unencoded `[` and `]`](https://jsonapi.org/format/#appendix-query-details-square-brackets) in parameter names are accepted and treated as encoded. | Probably handled by the URL parser. Add a test. |
| none | [Family](https://jsonapi.org/format/#query-parameters-families) names may use `[]` or repeated brackets, e.g. `filter[a][b]`. | `JsonApiQueryKey` supports one bracket level. Fine until someone needs more. |
