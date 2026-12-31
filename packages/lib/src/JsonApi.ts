/**
 * The JSON:API specification: its document structures, as schemas with their
 * constructors (ids, links, meta, resource objects, documents and errors), its
 * query parameters, and the server behaviours it requires or allows.
 * Resources and errors are built from these.
 *
 * This is the only module that links to the spec. Other modules link to the
 * schema, query parameter or {@link JsonApiBehaviour} rule they implement,
 * e.g. `{@link JsonApi.JsonApiBehaviour.SparseFieldsets}`.
 *
 * See {@link https://jsonapi.org/format/ | JSON:API v1.1}.
 *
 * @since 0.1.0
 */
import { Effect, Record, Schema, SchemaAST, SchemaGetter, Struct } from "effect";

// =============================================================================
// JSON:API models
// =============================================================================

/**
 * The constraint on a resource `id` schema, not a schema itself: the model
 * gives the id schema. It MUST encode to a string; the decoded type is free,
 * e.g. `Schema.NumberFromString`.
 *
 * See {@link https://jsonapi.org/format/#document-resource-object-identification | JSON:API: Identification}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export type JsonApiId = Schema.Encoder<string>;

/**
 * A member name, e.g. a resource `type` or a field name: a-z, A-Z, 0-9 or
 * U+0080 and above at both ends, with `-`, `_` and space also allowed inside.
 * See {@link JsonApiBehaviour.MemberNames}.
 *
 * See {@link https://jsonapi.org/format/#document-member-names | JSON:API: Member Names}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiMemberName extends Schema.String { }

/**
 * The {@link JsonApiMemberName} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiMemberName: JsonApiMemberName = Schema.String.check(
    Schema.isPattern(
        /^[A-Za-z0-9\u{80}-\u{10FFFF}](?:[A-Za-z0-9\u{80}-\u{10FFFF}\-_ ]*[A-Za-z0-9\u{80}-\u{10FFFF}])?$/u,
    ),
).annotate({ identifier: "jsonApi.MemberName", description: "A JSON:API member name." });

/**
 * Non-standard meta-information: any members.
 *
 * See {@link https://jsonapi.org/format/#document-meta | JSON:API: Meta Information}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiMeta extends Schema.$Record<Schema.String, Schema.Unknown> { }

/**
 * The {@link JsonApiMeta} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiMeta: JsonApiMeta = Schema.Record(Schema.String, Schema.Unknown).annotate({
    identifier: "jsonApi.Meta",
    description: "Non-standard meta-information.",
});

/**
 * The top-level `jsonapi` object: the highest JSON:API version the server
 * supports, and the extensions and profiles applied to the document.
 *
 * @remarks
 * Informational only: content negotiation uses the media type's `ext` and
 * `profile` parameters, never these members. Without `version`, clients
 * assume `1.0`.
 *
 * See {@link https://jsonapi.org/format/#document-jsonapi-object | JSON:API: JSON:API Object}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiObject extends Schema.Struct<{
    readonly version: Schema.optionalKey<Schema.Literal<"1.1">>;
    readonly ext: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly profile: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly meta: Schema.optionalKey<JsonApiMeta>;
}> { }

/**
 * The {@link JsonApiObject} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiObject: JsonApiObject = Schema.Struct({
    version: Schema.optionalKey(Schema.Literal("1.1").annotate({ description: "The highest JSON:API version supported: `1.1`, the version this library implements." })),
    ext: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: "The URIs of the extensions applied." })),
    profile: Schema.optionalKey(Schema.Array(Schema.String).annotate({ description: "The URIs of the profiles applied." })),
    meta: Schema.optionalKey(JsonApiMeta),
}).annotate({ identifier: "jsonApi.JsonApiObject", description: "The server's JSON:API implementation." });

/**
 * A link: a URI string, or a link object with an `href`.
 *
 * @remarks
 * - `rel` must be a link relation type (RFC 8288): a registered name, e.g.
 *   `next`, or an absolute URI.
 * - Each `hreflang` must be a language tag (RFC 5646), e.g. `en-GB`.
 * - `describedby` is a string or a link object, one level deep: its own link
 *   object has no `describedby`.
 * - `href` is not checked as a URI-reference (RFC 3986): a link the
 *   serializer builds from a slightly-off path would otherwise fail the
 *   response with a `500`.
 *
 * See {@link https://jsonapi.org/format/#document-links | JSON:API: Links}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiLink extends Schema.Union<readonly [
    Schema.String,
    Schema.Struct<LinkObjectFields & {
        readonly describedby: Schema.optionalKey<Schema.Union<readonly [Schema.String, Schema.Struct<LinkObjectFields>]>>;
    }>,
]> { }

// The members of a link object, but `describedby`.
type LinkObjectFields = {
    readonly href: Schema.String;
    readonly rel: Schema.optionalKey<Schema.String>;
    readonly title: Schema.optionalKey<Schema.String>;
    readonly type: Schema.optionalKey<Schema.String>;
    readonly hreflang: Schema.optionalKey<Schema.Union<readonly [Schema.String, Schema.$Array<Schema.String>]>>;
    readonly meta: Schema.optionalKey<JsonApiMeta>;
};

// A link relation type (RFC 8288 section 2.1): a registered name, or an
// extension relation type, an absolute URI.
const LinkRelationType = Schema.String.check(Schema.isPattern(/^(?:[a-z][a-z0-9.-]*|[A-Za-z][A-Za-z0-9+.-]*:\S+)$/));

// A language tag (RFC 5646): its well-formed syntax, letters then subtags of
// letters and digits, e.g. `en`, `en-GB`, `zh-Hant-TW`, `x-private`.
const LanguageTag = Schema.String.check(Schema.isPattern(/^[A-Za-z]{1,8}(?:-[A-Za-z0-9]{1,8})*$/));

const linkObjectFields: LinkObjectFields = {
    href: Schema.String.annotate({ description: "The link's URI-reference." }),
    rel: Schema.optionalKey(LinkRelationType.annotate({ description: "The link's relation type, e.g. `next`." })),
    title: Schema.optionalKey(Schema.String.annotate({ description: "A human-readable label for the link." })),
    type: Schema.optionalKey(Schema.String.annotate({ description: "The media type of the link's target." })),
    hreflang: Schema.optionalKey(Schema.Union([LanguageTag, Schema.Array(LanguageTag)]).annotate({
        description: "The language tag, or tags, of the link's target, e.g. `en-GB`.",
    })),
    meta: Schema.optionalKey(JsonApiMeta),
};

/**
 * The {@link JsonApiLink} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiLink: JsonApiLink = Schema.Union([
    Schema.String,
    Schema.Struct({
        ...linkObjectFields,
        describedby: Schema.optionalKey(Schema.Union([Schema.String, Schema.Struct(linkObjectFields)]).annotate({
            description: "A link to a description document, e.g. a JSON Schema.",
        })),
    }),
]).annotate({ identifier: "jsonApi.Link" });

/**
 * The names of the links a top-level links object may have, besides the
 * pagination links: `self` and `describedby`. See
 * {@link JsonApiBehaviour.TopLevelLinks}.
 *
 * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiDocumentLinkName extends Schema.Literals<readonly ["self", "describedby"]> { }

/**
 * The {@link JsonApiDocumentLinkName} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiDocumentLinkName: JsonApiDocumentLinkName = Schema.Literals(["self", "describedby"]);

/**
 * The names of the links a resource object may have: `self`.
 *
 * See {@link https://jsonapi.org/format/#document-resource-object-links | JSON:API: Resource Links}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiResourceLinkName extends Schema.Literals<readonly ["self"]> { }

/**
 * The {@link JsonApiResourceLinkName} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiResourceLinkName: JsonApiResourceLinkName = Schema.Literals(["self"]);

/**
 * The names of the links a relationship object may have: `self`, the
 * relationship itself, and `related`, the related resource or resources.
 *
 * See {@link https://jsonapi.org/format/#document-resource-object-relationships | JSON:API: Relationships}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiRelationshipLinkName extends Schema.Literals<readonly ["self", "related"]> { }

/**
 * The {@link JsonApiRelationshipLinkName} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiRelationshipLinkName: JsonApiRelationshipLinkName = Schema.Literals(["self", "related"]);

/**
 * The names of the pagination links, in order: `first`, `last`, `prev` and
 * `next`.
 *
 * See {@link https://jsonapi.org/format/#fetching-pagination | JSON:API: Pagination}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiPaginationLinkName extends Schema.Literals<readonly ["first", "last", "prev", "next"]> { }

/**
 * The {@link JsonApiPaginationLinkName} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiPaginationLinkName: JsonApiPaginationLinkName = Schema.Literals(["first", "last", "prev", "next"]);

// The description of each link name the spec defines, for OpenAPI.
const linkDescriptions: { readonly [name: string]: string } = {
    self: "The link that generated this object.",
    related: "The related resource or resources.",
    describedby: "A description document, e.g. a JSON Schema or OpenAPI document.",
    first: "The first page of data.",
    last: "The last page of data.",
    prev: "The previous page of data.",
    next: "The next page of data.",
};

/**
 * A links object with the links `Names`, each required: a
 * {@link JsonApiLink}, or `null` when it is unavailable, e.g. `next` on the
 * last page.
 *
 * See {@link https://jsonapi.org/format/#document-links | JSON:API: Links}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiLinks<Names extends string> extends Schema.Struct<{ readonly [Name in Names]: Schema.NullOr<JsonApiLink> }> { }

/**
 * Makes a {@link JsonApiLinks} schema with the links `names`, e.g.
 * `["self", "related"]` for a relationship object.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiLinks = <const Names extends string>(names: ReadonlyArray<Names>): JsonApiLinks<Names> =>
    Schema.Struct(Object.fromEntries(names.map((name) => {
        const link = Schema.NullOr(JsonApiLink);
        const description = linkDescriptions[name];
        return [name, description === undefined ? link : link.annotateKey({ description })];
    }))).annotate({ description: "Links by name; `null` when a link is unavailable." }) as any;

/**
 * The top-level links of a paginated collection: the document links `Names`
 * it declares, e.g. `self`, then `first`, `last`, `prev` and `next`. Each is
 * required, and `null` when unavailable, e.g. `next` on the last page. See
 * {@link JsonApiBehaviour.PaginationLinks}.
 *
 * See {@link https://jsonapi.org/format/#fetching-pagination | JSON:API: Pagination}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiPaginationLinks<Names extends JsonApiDocumentLinkName["Type"] = never>
    extends JsonApiLinks<Names | JsonApiPaginationLinkName["Type"]> { }

const toPaginationLinks = (names: ReadonlyArray<JsonApiDocumentLinkName["Type"]>, identifier: string) =>
    JsonApiLinks([...names, ...JsonApiPaginationLinkName.literals]).annotate({
        identifier,
        description: "Pagination links; `null` when a link is unavailable.",
    });

// One schema per set of document links, keyed in `JsonApiDocumentLinkName`
// order, each built once so OpenAPI shares one model per set.
const paginationLinks: { readonly [names: string]: JsonApiLinks<string> } = {
    "": toPaginationLinks([], "jsonApi.PaginationLinks"),
    "self": toPaginationLinks(["self"], "jsonApi.PaginationLinksSelf"),
    "describedby": toPaginationLinks(["describedby"], "jsonApi.PaginationLinksDescribedby"),
    "self,describedby": toPaginationLinks(["self", "describedby"], "jsonApi.PaginationLinksSelfDescribedby"),
};

/**
 * The {@link JsonApiPaginationLinks} schema with the document links `names`,
 * e.g. `["self"]`.
 *
 * @remarks
 * There is one schema per set of names, shared by every collection, e.g.
 * `jsonApi.PaginationLinksSelf` in OpenAPI.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiPaginationLinks = <const Names extends JsonApiDocumentLinkName["Type"]>(
    names: ReadonlyArray<Names>,
): JsonApiPaginationLinks<Names> =>
    paginationLinks[JsonApiDocumentLinkName.literals.filter((name) => (names as ReadonlyArray<string>).includes(name)).join(",")] as any;

// The `links` and `meta` members of a response object: each one given, and
// none that isn't, as `objectMembers`.
type ObjectMembers<Links extends Schema.Top | undefined, Meta extends Schema.Top | undefined> =
    & ([Links] extends [Schema.Top] ? { readonly links: Links } : {})
    & ([Meta] extends [Schema.Top] ? { readonly meta: Meta } : {});

const objectMembers = (
    options: { readonly links?: Schema.Top | undefined; readonly meta?: Schema.Top | undefined } = {},
): Schema.Struct.Fields => ({
    ...(options.links !== undefined && { links: options.links }),
    ...(options.meta !== undefined && { meta: options.meta }),
});

/**
 * A resource identifier object: `{ type, id }`.
 *
 * See {@link https://jsonapi.org/format/#document-resource-identifier-objects | JSON:API: Resource Identifier Objects}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiIdentifier<Type extends string, Id extends JsonApiId>
    extends Schema.Struct<{
        readonly type: Schema.Literal<Type>;
        readonly id: Id;
    }> { }

/**
 * Makes a {@link JsonApiIdentifier} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiIdentifier = <Type extends string, Id extends JsonApiId>(type: Type, id: Id): JsonApiIdentifier<Type, Id> =>
    Schema.Struct({ type: Schema.Literal(type), id });

/**
 * A relationship object: its resource linkage as `data`, and its `links` and
 * `meta`, each when given. In a request, only `data`. See
 * {@link JsonApiBehaviour.RelationshipObjectMembers}.
 *
 * See {@link https://jsonapi.org/format/#document-resource-object-relationships | JSON:API: Relationships}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiRelationship<
    Linkage extends Schema.Top | undefined,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined
> extends Schema.Struct<([Linkage] extends [Schema.Top] ? { readonly data: Linkage } : {}) & ObjectMembers<Links, Meta>> { }

/**
 * Makes a {@link JsonApiRelationship} schema from its linkage, e.g.
 * `Schema.NullOr(identifier)` for a to-one relationship or
 * `Schema.Array(identifier)` for a to-many relationship.
 *
 * @remarks
 * `data`, `links` (a {@link JsonApiLinks}) and `meta` are each required when
 * given and left out when not: pass `undefined` for a relationship object
 * without linkage.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiRelationship = <
    Linkage extends Schema.Top | undefined,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined
>(data: Linkage, options?: { readonly links?: Links; readonly meta?: Meta }): JsonApiRelationship<Linkage, Links, Meta> =>
    Schema.Struct({ ...(data !== undefined && { data }), ...objectMembers(options) }) as any;

/**
 * A resource object in a response. Attributes and relationships are optional
 * to allow {@link https://jsonapi.org/format/#fetching-sparse-fieldsets | sparse fieldsets}.
 *
 * See {@link https://jsonapi.org/format/#document-resource-objects | JSON:API: Resource Objects}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiResourceObject<
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined
> extends Schema.Struct<
    & {
        readonly type: Schema.Literal<Type>;
        readonly id: Id;
        readonly attributes: Schema.optionalKey<Schema.Struct<PartialFields<Attributes>>>;
    }
    & RelationshipsMember<Relationships, Schema.optionalKey<Schema.Struct<PartialFields<Relationships>>>>
    & ObjectMembers<Links, Meta>
> { }

/**
 * Makes a {@link JsonApiResourceObject} schema. `relationships` are
 * {@link JsonApiRelationship} schemas by name.
 *
 * @remarks
 * The `relationships` member is left out when there are none. `links` (a
 * {@link JsonApiLinks}) and `meta` are required when given and left out when not.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiResourceObject = <
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined
>(
    type: Type,
    id: Id,
    attributes: Attributes,
    relationships: Relationships,
    options?: { readonly links?: Links; readonly meta?: Meta },
): JsonApiResourceObject<Type, Id, Attributes, Relationships, Links, Meta> =>
    Schema.Struct({
        type: Schema.Literal(type),
        id,
        attributes: Schema.optionalKey(partial(attributes)),
        ...relationshipsMember(relationships),
        ...objectMembers(options),
    }) as any;

/**
 * The resource object of a create request (`POST`). Attributes and
 * relationships are required or optional as the model and relationships make them.
 *
 * @remarks
 * - `attributes` may be left out when none is required; it then decodes to
 *   `{}`, with any attribute defaults applied. Likewise `relationships`.
 * - The client MAY send an `id`; the server uses it or rejects it with
 *   `403 Forbidden`: see {@link JsonApiBehaviour.UnsupportedClientId}.
 * - It MAY carry `meta`.
 *
 * See {@link https://jsonapi.org/format/#crud-creating | JSON:API: Creating Resources}
 * and {@link https://jsonapi.org/format/#crud-creating-client-ids | JSON:API: Client-Generated IDs}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiCreateResourceObject<
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields
> extends Schema.Struct<
    & {
        readonly type: Schema.Literal<Type>;
        readonly id: Schema.optionalKey<Id>;
        readonly attributes: CreateAttributes<Attributes>;
        readonly meta: Schema.optionalKey<JsonApiMeta>;
    }
    & RelationshipsMember<Relationships, CreateRelationships<Relationships>>
> { }

/**
 * Makes a {@link JsonApiCreateResourceObject} schema. Each of `relationships`
 * is required unless it is a `Schema.optionalKey`, e.g.
 * `{ author: relationship, tags: Schema.optionalKey(relationship) }`.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiCreateResourceObject = <
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields
>(type: Type, id: Id, attributes: Attributes, relationships: Relationships): JsonApiCreateResourceObject<Type, Id, Attributes, Relationships> =>
    Schema.Struct({
        type: Schema.Literal(type),
        id: Schema.optionalKey(id),
        attributes: createAttributes(attributes),
        meta: Schema.optionalKey(JsonApiMeta),
        ...(Record.isEmptyRecord(relationships) ? {} : { relationships: createRelationships(relationships) }),
    }) as any;

/**
 * The resource object of an update request (`PATCH`). Missing attributes and
 * relationships keep their current values: see {@link JsonApiBehaviour.PartialUpdate}.
 *
 * @remarks
 * It MAY carry `meta`, but not `links`, which only a server sends. See
 * {@link JsonApiBehaviour.UpdateConflict}.
 *
 * See {@link https://jsonapi.org/format/#crud-updating | JSON:API: Updating Resources}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiUpdateResourceObject<
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields
> extends JsonApiResourceObject<Type, Id, Attributes, Relationships, undefined, Schema.optionalKey<JsonApiMeta>> { }

/**
 * Makes a {@link JsonApiUpdateResourceObject} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiUpdateResourceObject = <
    Type extends string,
    Id extends JsonApiId,
    Attributes extends Schema.Struct.Fields,
    Relationships extends Schema.Struct.Fields
>(type: Type, id: Id, attributes: Attributes, relationships: Relationships): JsonApiUpdateResourceObject<Type, Id, Attributes, Relationships> =>
    JsonApiResourceObject(type, id, attributes, relationships, { meta: Schema.optionalKey(JsonApiMeta) }) as any;

/**
 * A request document with primary `data`.
 *
 * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiDocument<Data extends Schema.Top>
    extends Schema.Struct<{
        readonly data: Data;
    }> { }

/**
 * Makes a {@link JsonApiDocument} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiDocument = <Data extends Schema.Top>(data: Data): JsonApiDocument<Data> => Schema.Struct({ data });

/**
 * A response document: primary `data`, the `included` related resources, and
 * its top-level {@link JsonApiObject | jsonapi}, `links` and `meta` when
 * given. See {@link JsonApiBehaviour.TopLevelLinks}.
 *
 * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}
 * and {@link https://jsonapi.org/format/#document-compound-documents | JSON:API: Compound Documents}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiCompoundDocument<
    Data extends Schema.Top,
    Included extends Schema.Top,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined,
    Jsonapi extends Schema.Top | undefined = undefined
> extends Schema.Struct<
    & {
        readonly data: Data;
        readonly included: Schema.optionalKey<Schema.$Array<Included>>;
    }
    & ([Jsonapi] extends [Schema.Top] ? { readonly jsonapi: Jsonapi } : {})
    & ObjectMembers<Links, Meta>
> { }

/**
 * Makes a {@link JsonApiCompoundDocument} schema. `included` is the schema of
 * any one included resource object.
 *
 * @remarks
 * `jsonapi` (a {@link JsonApiObject}), `links` (a {@link JsonApiLinks}) and
 * `meta` are required when given and left out when not.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiCompoundDocument = <
    Data extends Schema.Top,
    Included extends Schema.Top,
    Links extends Schema.Top | undefined = undefined,
    Meta extends Schema.Top | undefined = undefined,
    Jsonapi extends Schema.Top | undefined = undefined
>(
    data: Data,
    included: Included,
    options?: { readonly links?: Links; readonly meta?: Meta; readonly jsonapi?: Jsonapi },
): JsonApiCompoundDocument<Data, Included, Links, Meta, Jsonapi> =>
    Schema.Struct({
        data,
        included: Schema.optionalKey(Schema.Array(included)),
        ...(options?.jsonapi !== undefined && { jsonapi: options.jsonapi }),
        ...objectMembers(options),
    }) as any;

// The `attributes` of a create request: optional on the wire, and `{}` when
// left out, when every attribute may be left out, as `createAttributes`.
type CreateAttributes<Fields extends Schema.Struct.Fields> =
    [RequiredOnTheWire<Fields>] extends [never] ? Schema.withDecodingDefaultKey<Schema.Struct<Fields>> : Schema.Struct<Fields>;

// The fields that must be sent: not optional when encoded. A field with a
// decoding default may be left out.
type RequiredOnTheWire<Fields extends Schema.Struct.Fields> = {
    [K in keyof Fields]: Fields[K] extends { readonly "~encoded.optionality": "required" } ? K : never;
}[keyof Fields];

// Whether every field may be left out on the wire, as `RequiredOnTheWire` is `never`.
const allOptionalOnTheWire = (fields: Schema.Struct.Fields): boolean =>
    Object.values(fields).every((field) => SchemaAST.isOptional(SchemaAST.toEncoded(field.ast)));

const createAttributes = (attributes: Schema.Struct.Fields) => {
    const schema = Schema.Struct(attributes);
    return allOptionalOnTheWire(attributes) ? schema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))) : schema;
};

// The `relationships` of a create request: the fields as given, and optional
// on the wire when every one is, as `createRelationships`.
type CreateRelationships<Fields extends Schema.Struct.Fields> =
    [RequiredOnTheWire<Fields>] extends [never] ? Schema.optionalKey<Schema.Struct<Fields>> : Schema.Struct<Fields>;

const createRelationships = (relationships: Schema.Struct.Fields) => {
    const schema = Schema.Struct(relationships);
    return allOptionalOnTheWire(relationships) ? Schema.optionalKey(schema) : schema;
};

// `{ relationships: S }`, or `{}` when there are none.
type RelationshipsMember<Fields extends Schema.Struct.Fields, S> =
    [keyof Fields] extends [never] ? {} : { readonly relationships: S };

// `{ relationships? }` with every relationship optional, or `{}` when there
// are none, as `RelationshipsMember`.
const relationshipsMember = (relationships: Schema.Struct.Fields): Schema.Struct.Fields =>
    Record.isEmptyRecord(relationships)
        ? {}
        : { relationships: Schema.optionalKey(partial(relationships)) };

// A struct of `fields`, each optional, as `PartialFields`.
const partial = (fields: Schema.Struct.Fields) => Schema.Struct(Struct.map(fields, Schema.optionalKey));

type PartialFields<Fields extends Schema.Struct.Fields> = {
    readonly [K in keyof Fields]: Schema.optionalKey<Fields[K]>;
};

// =============================================================================
// JSON:API error models
// =============================================================================

/**
 * Where an error came from in the request: exactly one of `pointer`,
 * `parameter` or `header`.
 *
 * See {@link https://jsonapi.org/format/#error-objects | JSON:API: Error Objects}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiErrorSource extends Schema.Struct<{
    readonly pointer: Schema.optionalKey<Schema.String>;
    readonly parameter: Schema.optionalKey<Schema.String>;
    readonly header: Schema.optionalKey<Schema.String>;
}> { }

/**
 * The {@link JsonApiErrorSource} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiErrorSource: JsonApiErrorSource = Schema.Struct({
    pointer: Schema.optionalKey(Schema.String.annotate({
        description: "A JSON Pointer to the value in the request document that caused the error, e.g. `/data/attributes/title`.",
    })),
    parameter: Schema.optionalKey(Schema.String.annotate({
        description: "The URI query parameter that caused the error.",
    })),
    header: Schema.optionalKey(Schema.String.annotate({
        description: "The name of the request header that caused the error.",
    })),
}).check(Schema.makeFilter((source) =>
    Object.keys(source).length === 1 || "Expected exactly one of `pointer`, `parameter` or `header`"))
    .annotate({ identifier: "jsonApi.ErrorSource", description: "References to the primary source of the error." });

/**
 * The `source.pointer` of a value in the request document, from its path, e.g.
 * `["data", "attributes", "title"]` -> `/data/attributes/title`.
 *
 * @remarks
 * Segments are escaped as RFC 6901 requires. For a `source.parameter`, use
 * {@link JsonApiQueryKey}.
 *
 * See {@link https://jsonapi.org/format/#error-objects | JSON:API: Error Objects}
 * and {@link https://www.rfc-editor.org/rfc/rfc6901 | RFC 6901: JSON Pointer}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const toPointer = (path: ReadonlyArray<PropertyKey>): string =>
    path.map((segment) => `/${String(segment).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");

/**
 * The links of an error object.
 *
 * See {@link https://jsonapi.org/format/#error-objects | JSON:API: Error Objects}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiErrorLinks extends Schema.Struct<{
    readonly about: Schema.optionalKey<JsonApiLink>;
    readonly type: Schema.optionalKey<JsonApiLink>;
}> { }

/**
 * The {@link JsonApiErrorLinks} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiErrorLinks: JsonApiErrorLinks = Schema.Struct({
    about: Schema.optionalKey(JsonApiLink).annotateKey({
        description: "A link to further details about this occurrence of the problem.",
    }),
    type: Schema.optionalKey(JsonApiLink).annotateKey({
        description: "A link to the type of problem this error is an occurrence of.",
    }),
}).annotate({ identifier: "jsonApi.ErrorLinks", description: "Links about the error." });

/**
 * An error object: at least one member.
 *
 * See {@link https://jsonapi.org/format/#error-objects | JSON:API: Error Objects}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiErrorObject extends Schema.Struct<{
    /** A unique identifier for this occurrence of the problem. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** The HTTP status code for this problem, as a string. */
    readonly status: Schema.optionalKey<Schema.String>;
    /** An application-specific error code. */
    readonly code: Schema.optionalKey<Schema.String>;
    /** A short summary of the problem, the same for every occurrence. */
    readonly title: Schema.optionalKey<Schema.String>;
    /** An explanation specific to this occurrence of the problem. */
    readonly detail: Schema.optionalKey<Schema.String>;
    /** Where the problem is in the request: a `pointer`, `parameter` or `header`. */
    readonly source: Schema.optionalKey<JsonApiErrorSource>;
    /** Links to more about this problem: `about` and `type`. */
    readonly links: Schema.optionalKey<JsonApiErrorLinks>;
    /** Non-standard information about the problem. */
    readonly meta: Schema.optionalKey<JsonApiMeta>;
}> { }

/**
 * The {@link JsonApiErrorObject} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiErrorObject: JsonApiErrorObject = Schema.Struct({
    id: Schema.optionalKey(Schema.String.annotate({
        description: "A unique identifier for this occurrence of the problem.",
    })),
    status: Schema.optionalKey(Schema.String.annotate({
        description: "The HTTP status code for this problem, as a string.",
    })),
    code: Schema.optionalKey(Schema.String.annotate({
        description: "An application-specific error code.",
    })),
    title: Schema.optionalKey(Schema.String.annotate({
        description: "A short summary of the problem. It does not change between occurrences, except for localization.",
    })),
    detail: Schema.optionalKey(Schema.String.annotate({
        description: "An explanation specific to this occurrence of the problem.",
    })),
    source: Schema.optionalKey(JsonApiErrorSource),
    links: Schema.optionalKey(JsonApiErrorLinks),
    meta: Schema.optionalKey(JsonApiMeta),
}).check(Schema.makeFilter((error) => Object.keys(error).length > 0 || "Expected at least one member"))
    .annotate({ identifier: "jsonApi.ErrorObject" });

/**
 * A document with top-level `errors`: at least one error object, and optional
 * `meta` and {@link JsonApiObject | jsonapi}. MUST NOT contain `data`.
 *
 * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export interface JsonApiErrorDocument extends Schema.Struct<{
    readonly errors: Schema.NonEmptyArray<JsonApiErrorObject>;
    readonly meta: Schema.optionalKey<JsonApiMeta>;
    readonly jsonapi: Schema.optionalKey<JsonApiObject>;
}> { }

/**
 * The {@link JsonApiErrorDocument} schema.
 *
 * @category JSON:API models
 * @since 0.1.0
 */
export const JsonApiErrorDocument: JsonApiErrorDocument = Schema.Struct({
    errors: Schema.NonEmptyArray(JsonApiErrorObject),
    meta: Schema.optionalKey(JsonApiMeta),
    jsonapi: Schema.optionalKey(JsonApiObject),
}).annotate({ identifier: "jsonApi.ErrorDocument" });

// =============================================================================
// JSON:API query parameters
// =============================================================================

// "a,b" <-> ["a", "b"], each `key` at most once, e.g. `sort=-name,name` fails.
const commaSeparated = <Item extends Schema.Codec<any, string>>(item: Item, key: (item: Item["Type"]) => unknown = (item) => item) =>
    Schema.String.pipe(Schema.decodeTo(Schema.Array(item).check(Schema.makeFilter(
        (items: ReadonlyArray<Item["Type"]>) => new Set(items.map(key)).size === items.length,
        { expected: "each value at most once", arbitraryConstraint: { uniqueBy: key } },
    )), {
        decode: SchemaGetter.split(),
        encode: SchemaGetter.transform((items: ReadonlyArray<Item["Type"]>) => items.join(",")),
    }));

// One of `values`, or nothing when there are none.
const oneOf = <const Value extends string>(values: ReadonlyArray<Value>): Schema.Literals<ReadonlyArray<Value>> | Schema.Never =>
    values.length === 0 ? Schema.Never : Schema.Literals(values);

/**
 * The `include` query parameter: comma-separated relationship paths, e.g.
 * `comments.author`, whose resources are returned in `included`.
 *
 * @remarks
 * A path sent twice fails to decode.
 *
 * See {@link JsonApiBehaviour.UnsupportedInclude} and
 * {@link JsonApiBehaviour.FullLinkage}.
 *
 * See {@link https://jsonapi.org/format/#fetching-includes | JSON:API: Inclusion of Related Resources}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQueryInclude<Path extends string> extends Schema.Codec<ReadonlyArray<Path>, string> { }

/**
 * Makes a {@link JsonApiQueryInclude} schema that accepts `paths`, e.g.
 * `"comments.author,tags"` <-> `["comments.author", "tags"]`.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQueryInclude = <const Path extends string>(paths: ReadonlyArray<Path>): JsonApiQueryInclude<Path> =>
    commaSeparated(oneOf(paths));

/**
 * The `fields[TYPE]` query parameter family: for each resource type, the
 * comma-separated fields (attributes and relationships) to return, e.g.
 * `fields[user]=name,posts`.
 *
 * @remarks
 * Decoded, the members are grouped by type. A field sent twice for one type
 * fails to decode. See {@link JsonApiBehaviour.SparseFieldsets}.
 *
 * See {@link https://jsonapi.org/format/#fetching-sparse-fieldsets | JSON:API: Sparse Fieldsets}
 * and {@link https://jsonapi.org/format/#query-parameters-families | JSON:API: Query Parameter Families}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQueryFields<Fieldsets extends { readonly [type: string]: string }>
    extends Schema.Struct<{
        readonly [Type in keyof Fieldsets]: Schema.optionalKey<Schema.Codec<ReadonlyArray<Fieldsets[Type]>, string>>;
    }> { }

/**
 * Makes a {@link JsonApiQueryFields} schema from the field names of each
 * type, e.g. `{ user: ["name", "posts"] }` accepts `fields[user]=name`.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQueryFields = <const Fieldsets extends { readonly [type: string]: ReadonlyArray<string> }>(
    fieldsets: Fieldsets,
): JsonApiQueryFields<{ readonly [Type in keyof Fieldsets]: Fieldsets[Type][number] }> =>
    Schema.Struct(Record.map(fieldsets, (fields, type) =>
        Schema.optionalKey(commaSeparated(oneOf(fields)).annotate({ description: `Comma-separated ${type} fields to return.` })))) as any;

/**
 * A sort field of the `sort` query parameter: a field and its direction,
 * e.g. `-name` <-> `{ field: "name", direction: "desc" }`.
 *
 * See {@link https://jsonapi.org/format/#fetching-sorting | JSON:API: Sorting}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQuerySortField<Field extends Schema.Top>
    extends Schema.Struct<{
        readonly field: Field;
        readonly direction: Schema.Literals<readonly ["asc", "desc"]>;
    }> { }

/**
 * Makes a {@link JsonApiQuerySortField} schema.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQuerySortField = <Field extends Schema.Top>(field: Field): JsonApiQuerySortField<Field> =>
    Schema.Struct({ field, direction: Schema.Literals(["asc", "desc"]) });

/**
 * The `sort` query parameter: comma-separated sort fields, applied in order,
 * each ascending or, prefixed with `-`, descending, e.g. `-created,title`.
 *
 * @remarks
 * A field sent twice, in either direction, fails to decode, e.g. `-name,name`.
 *
 * See {@link JsonApiBehaviour.UnsupportedSort}.
 *
 * See {@link https://jsonapi.org/format/#fetching-sorting | JSON:API: Sorting}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQuerySort<Field extends string>
    extends Schema.Codec<ReadonlyArray<JsonApiQuerySortField<Schema.Codec<Field>>["Type"]>, string> { }

/**
 * Makes a {@link JsonApiQuerySort} schema that accepts `fields`, e.g.
 * `"-created,title"` <-> `[{ field: "created", direction: "desc" }, { field: "title", direction: "asc" }]`.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQuerySort = <const Field extends string>(fields: ReadonlyArray<Field>): JsonApiQuerySort<Field> =>
    commaSeparated(sortFieldFromString(oneOf(fields)), ({ field }) => field) as any;

// "-name" <-> { field: "name", direction: "desc" }
const sortFieldFromString = (field: Schema.Codec<string>) =>
    Schema.String.pipe(Schema.decodeTo(JsonApiQuerySortField(field), {
        decode: SchemaGetter.transform((s) =>
            s.startsWith("-") ? { field: s.slice(1), direction: "desc" as const } : { field: s, direction: "asc" as const }),
        encode: SchemaGetter.transform(({ field, direction }) => (direction === "desc" ? `-${field}` : field)),
    }));

/**
 * The `filter[MEMBER]` query parameter family, reserved for filtering. The
 * spec leaves the strategy, and so the members, to the server.
 *
 * @remarks
 * Decoded, the members are grouped.
 *
 * See {@link https://jsonapi.org/format/#fetching-filtering | JSON:API: Filtering}
 * and {@link https://jsonapi.org/format/#query-parameters-families | JSON:API: Query Parameter Families}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQueryFilter<Members extends Schema.Struct.Fields> extends Schema.Struct<Members> { }

/**
 * Makes a {@link JsonApiQueryFilter} schema from its members.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQueryFilter = <const Members extends Schema.Struct.Fields>(members: Members): JsonApiQueryFilter<Members> =>
    Schema.Struct(members);

/**
 * The `page[MEMBER]` query parameter family, reserved for pagination. The
 * spec leaves the strategy, and so the members, e.g. `page[number]` and
 * `page[size]`, to the server.
 *
 * @remarks
 * Decoded, the members are grouped. See {@link JsonApiBehaviour.PaginationLinks}.
 *
 * See {@link https://jsonapi.org/format/#fetching-pagination | JSON:API: Pagination}
 * and {@link https://jsonapi.org/format/#query-parameters-families | JSON:API: Query Parameter Families}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQueryPage<Members extends Schema.Struct.Fields> extends Schema.Struct<Members> { }

/**
 * Makes a {@link JsonApiQueryPage} schema from its members.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQueryPage = <const Members extends Schema.Struct.Fields>(members: Members): JsonApiQueryPage<Members> =>
    Schema.Struct(members);

/**
 * The query parameters of a request: single parameters, e.g. `include` and
 * `sort`, and query parameter families, e.g. `fields`, `filter` and `page`.
 *
 * @remarks
 * - On the wire each family member is its own parameter, e.g. `page[size]`;
 *   decoded, members are grouped by family, e.g. `{ page: { size: 20 } }`.
 * - Every parameter and family is optional: `undefined` when not sent.
 * - Any other parameter is rejected: see {@link JsonApiBehaviour.UnknownQueryParameters}.
 *
 * See {@link https://jsonapi.org/format/#query-parameters | JSON:API: Query Parameters}
 * and {@link https://jsonapi.org/format/#query-parameters-families | JSON:API: Query Parameter Families}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export interface JsonApiQuery<
    Params extends { readonly [name: string]: Schema.Top },
    Families extends { readonly [name: string]: Schema.Top }
> extends Schema.Codec<
    & { readonly [Name in keyof Params]?: Params[Name]["Type"] }
    & { readonly [Name in keyof Families]?: Families[Name]["Type"] },
    & { readonly [Name in keyof Params]?: Params[Name]["Encoded"] }
    & FlatFamilies<Families>
> { }

/**
 * The wire key of a query parameter: its `Name`, or `Name[Member]` for a
 * member of a query parameter family, e.g. `sort` or `page[size]`.
 *
 * See {@link https://jsonapi.org/format/#query-parameters-families | JSON:API: Query Parameter Families}.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export type JsonApiQueryKey<Name extends string, Member extends string | undefined = undefined> =
    [Member] extends [string] ? `${Name}[${Member}]` : Name;

/**
 * Makes a {@link JsonApiQueryKey}, e.g. `("page", "size")` -> `"page[size]"`.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQueryKey = <const Name extends string, const Member extends string | undefined = undefined>(
    name: Name,
    member?: Member,
): JsonApiQueryKey<Name, Member> => (member === undefined ? name : `${name}[${member}]`) as JsonApiQueryKey<Name, Member>;

/**
 * The members of a query parameter family on the wire, each its own
 * optional {@link JsonApiQueryKey}, e.g. `("page", { size: string })` ->
 * `{ "page[size]"?: string }`.
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export type JsonApiQueryFamily<Name extends string, Members> = {
    readonly [Member in keyof Members & string as JsonApiQueryKey<Name, Member>]?: Members[Member];
};

// `{ page: { size } }` -> `{ "page[size]"?: size }`
type FlatFamilies<Families extends { readonly [name: string]: Schema.Top }> = {
    readonly [Key in FamilyMembers<Families> as JsonApiQueryKey<Key[0], Key[1]>]?: Families[Key[0]]["Encoded"][Key[1]];
};

// `[family, member]` for each member of each family.
type FamilyMembers<Families extends { readonly [name: string]: Schema.Top }> = {
    [Name in keyof Families & string]: {
        [Member in keyof Families[Name]["Encoded"] & string]: readonly [Name, Member];
    }[keyof Families[Name]["Encoded"] & string];
}[keyof Families & string];

/**
 * Makes a {@link JsonApiQuery} schema from its single parameters and its
 * families, e.g. a {@link JsonApiQuerySort} and a {@link JsonApiQueryPage}.
 * Each wire parameter keeps the description of its schema, for OpenAPI.
 *
 * @example
 * ```ts
 * const Query = JsonApiQuery(
 *   { sort: JsonApiQuerySort(["name"]) },
 *   { page: JsonApiQueryPage({ size: Schema.optionalKey(Schema.NumberFromString) }) }
 * )
 * // ?sort=-name&page[size]=20 -> { sort: [{ field: "name", direction: "desc" }], page: { size: 20 } }
 * // ?                         -> {}
 * ```
 *
 * @category JSON:API query parameters
 * @since 0.1.0
 */
export const JsonApiQuery = <
    const Params extends { readonly [name: string]: Schema.Top },
    const Families extends { readonly [name: string]: Schema.Struct<Schema.Struct.Fields> }
>(params: Params, families: Families): JsonApiQuery<Params, Families> => {
    // The wire side of a parameter, keeping its description.
    const wire = (schema: Schema.Top) => {
        const description = SchemaAST.resolveDescription(schema.ast);
        const encoded = Schema.optionalKey(Schema.toEncoded(schema));
        return description === undefined ? encoded : encoded.annotateKey({ description });
    };

    // Wire key -> [parameter or family, member]
    const keys: Array<readonly [string, string, string | undefined]> = [];
    const flat: Record<string, Schema.Top> = {};
    const grouped: Record<string, Schema.Top> = {};
    for (const [name, schema] of Object.entries(params)) {
        const key = JsonApiQueryKey(name);
        keys.push([key, name, undefined]);
        flat[key] = wire(schema);
        grouped[name] = Schema.optionalKey(schema);
    }
    for (const [name, family] of Object.entries(families)) {
        for (const [member, schema] of Object.entries(family.fields)) {
            const key = JsonApiQueryKey(name, member);
            keys.push([key, name, member]);
            flat[key] = wire(schema as Schema.Top);
        }
        grouped[name] = Schema.optionalKey(family);
    }

    // The known keys, and no other: an unknown parameter gets a `400`. See
    // `JsonApiBehaviour.UnknownQueryParameters`.
    const known: Schema.Codec<{ readonly [key: string]: unknown }, { readonly [key: string]: unknown }, unknown, unknown> =
        Schema.StructWithRest(Schema.Struct(flat), [
            Schema.Record(
                Schema.String.check(Schema.makeFilter((key: string) => !(key in flat))),
                Schema.Never.annotate({ message: "Unknown or unsupported query parameter" }),
            ),
        ]);

    return known.pipe(Schema.decodeTo(Schema.Struct(grouped), {
        decode: SchemaGetter.transform((input: { readonly [key: string]: unknown }) => {
            const out: { [name: string]: any } = {};
            for (const [key, name, member] of keys) {
                if (!(key in input)) continue;
                if (member === undefined) out[name] = input[key];
                else (out[name] ??= {})[member] = input[key];
            }
            return out;
        }),
        encode: SchemaGetter.transform((input: { readonly [name: string]: any }) => {
            const out: { [key: string]: unknown } = {};
            for (const [key, name, member] of keys) {
                const value = member === undefined ? input[name] : input[name]?.[member];
                if (value !== undefined) out[key] = value;
            }
            return out;
        }),
    })) as any;
};

// =============================================================================
// JSON:API behaviours
// =============================================================================

/**
 * The server behaviours the spec requires (`"MUST"`), recommends (`"SHOULD"`)
 * or allows (`"MAY"`) that a schema can't express, one type per rule, whose
 * value is its level.
 *
 * @remarks
 * Each doc says how this library handles the rule: enforced, opt-in, left to
 * the handler, or not enforced yet. Code that enforces a rule links to its
 * type, so finding a type's references finds that code. The types are never
 * used as values.
 *
 * See {@link https://jsonapi.org/format/ | JSON:API v1.1}.
 *
 * @category JSON:API behaviours
 * @since 0.1.0
 */
export declare namespace JsonApiBehaviour {
    /**
     * Request and response documents use `Content-Type: application/vnd.api+json`,
     * with no media type parameters but `ext` or `profile`.
     *
     * Enforced: bodies are declared with the JSON:API media type. Accepting
     * `application/json` requests as well is opt-in.
     *
     * See {@link https://jsonapi.org/format/#content-negotiation | JSON:API: Content Negotiation}.
     *
     * @since 0.1.0
     */
    export type MediaType = "MUST";
    /**
     * A request `Content-Type` of the JSON:API media type with a parameter
     * other than `ext` or `profile` gets `415 Unsupported Media Type`.
     *
     * Opt-in, with the `ContentNegotiation` middleware. No extensions are
     * supported, so any `ext` is rejected; `allowCharset` also accepts `charset`.
     *
     * See {@link https://jsonapi.org/format/#content-negotiation-servers | JSON:API: Server Responsibilities}.
     *
     * @since 0.1.0
     */
    export type UnsupportedMediaTypeParameters = "MUST";
    /**
     * An `Accept` header whose JSON:API media types all have a parameter other
     * than `ext` or `profile` gets `406 Not Acceptable`.
     *
     * Opt-in, with the `ContentNegotiation` middleware. No extensions are
     * supported, so any `ext` is rejected; `allowCharset` also accepts `charset`.
     *
     * See {@link https://jsonapi.org/format/#content-negotiation-servers | JSON:API: Server Responsibilities}.
     *
     * @since 0.1.0
     */
    export type NotAcceptable = "MUST";
    /**
     * Member names are case-sensitive, with letters, digits or U+0080 and above
     * at both ends, and `-`, `_` and space also allowed inside.
     *
     * Enforced for resource types and field names when a registry builds its
     * resources. The spec also recommends URL-safe names, without space or
     * U+0080 and above; that is not enforced, since the spec allows both.
     *
     * See {@link https://jsonapi.org/format/#document-member-names | JSON:API: Member Names}.
     *
     * @since 0.1.0
     */
    export type MemberNames = "MUST";
    /**
     * Attributes and relationships share one namespace with `type` and `id`,
     * so no field can be named `type` or `id`.
     *
     * Enforced when a registry builds its resources.
     *
     * See {@link https://jsonapi.org/format/#document-resource-object-fields | JSON:API: Fields}.
     *
     * @since 0.1.0
     */
    export type FieldNames = "MUST";
    /**
     * A relationship object has at least one of `links`, `data` or `meta`.
     *
     * Enforced when a registry builds its resources: a relationship with
     * `data: false` must declare `links` or `meta`.
     *
     * See {@link https://jsonapi.org/format/#document-resource-object-relationships | JSON:API: Relationships}.
     *
     * @since 0.1.0
     */
    export type RelationshipObjectMembers = "MUST";
    /**
     * An unknown or unsupported `include` path gets `400 Bad Request`.
     *
     * Enforced: an unknown path is rejected, and so is `include` on a resource
     * or document that doesn't enable it, and a path through a relationship
     * with `data: false`, which has no linkage to include by.
     *
     * See {@link https://jsonapi.org/format/#fetching-includes | JSON:API: Inclusion of Related Resources}.
     *
     * @since 0.1.0
     */
    export type UnsupportedInclude = "MUST";
    /**
     * An unsupported `sort` gets `400 Bad Request`.
     *
     * Enforced: an unknown sort field is rejected, and so is `sort` on a
     * resource or document that doesn't enable it, e.g. a single-resource document.
     *
     * See {@link https://jsonapi.org/format/#fetching-sorting | JSON:API: Sorting}.
     *
     * @since 0.1.0
     */
    export type UnsupportedSort = "MUST";
    /**
     * A query parameter the server doesn't know gets `400 Bad Request`.
     *
     * Enforced by {@link JsonApiQuery}: any parameter or family member it wasn't
     * given is rejected, including implementation-specific ones, e.g.
     * `searchTerm`, since no resource declares any yet.
     *
     * See {@link https://jsonapi.org/format/#query-parameters | JSON:API: Query Parameters}.
     *
     * @since 0.1.0
     */
    export type UnknownQueryParameters = "MUST";
    /**
     * A response includes only the fields that `fields[TYPE]` asks for.
     *
     * Enforced when a document is built from models.
     *
     * See {@link https://jsonapi.org/format/#fetching-sparse-fieldsets | JSON:API: Sparse Fieldsets}.
     *
     * @since 0.1.0
     */
    export type SparseFieldsets = "MUST";
    /**
     * Every included resource is identified by a resource identifier in the
     * same document, unless sparse fieldsets leave its relationship out.
     *
     * Enforced when a document is built from models: only related resources
     * are included.
     *
     * See {@link https://jsonapi.org/format/#document-compound-documents | JSON:API: Compound Documents}.
     *
     * @since 0.1.0
     */
    export type FullLinkage = "MUST";
    /**
     * A compound document has at most one resource object per `type` and `id`.
     *
     * Enforced when a document is built from models: the first copy is kept,
     * later copies are dropped.
     *
     * See {@link https://jsonapi.org/format/#document-compound-documents | JSON:API: Compound Documents}.
     *
     * @since 0.1.0
     */
    export type UniqueResourceObjects = "MUST";
    /**
     * An unavailable pagination link is left out or `null`.
     *
     * Enforced by the serializer: a paginated collection always has `first`,
     * `last`, `prev` and `next`, each `null` when unavailable.
     *
     * See {@link https://jsonapi.org/format/#fetching-pagination | JSON:API: Pagination}.
     *
     * @since 0.1.0
     */
    export type PaginationLinks = "MUST";
    /**
     * Top-level links MAY be `self`, `describedby`, the pagination links and,
     * for a relationship document, `related`.
     *
     * Enforced by the types: a document declares only `self` and `describedby`,
     * plus the pagination links when paginated. Relationship documents, and so
     * `related`, aren't supported yet.
     *
     * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}.
     *
     * @since 0.1.0
     */
    export type TopLevelLinks = "MAY";
    /**
     * A response to a request with `include` has an `included` member, even
     * when empty.
     *
     * Enforced: `included` is sent whenever `include` is. Loading the related
     * resources is left to the handler; inside `QueryParameters.hasInclude`,
     * leaving one out is a type error.
     *
     * See {@link https://jsonapi.org/format/#fetching-includes | JSON:API: Inclusion of Related Resources}.
     *
     * @since 0.1.0
     */
    export type IncludedResources = "MUST";
    /**
     * A top-level `self` link repeats every query parameter the client sent,
     * so it refetches the same data.
     *
     * Enforced by the serializer: `self` is the request `url`'s path and full
     * query, joined to `baseUrl`.
     *
     * See {@link https://jsonapi.org/format/#document-top-level | JSON:API: Top Level}.
     *
     * @since 0.1.0
     */
    export type TopLevelSelf = "SHOULD";
    /**
     * Sort fields are applied in the order given.
     *
     * Left to the handler: the decoded `sort` lists the fields in the order
     * the client sent them.
     *
     * See {@link https://jsonapi.org/format/#fetching-sorting | JSON:API: Sorting}.
     *
     * @since 0.1.0
     */
    export type SortOrder = "SHOULD";
    /**
     * The order the pagination links imply, `first` to `last`, is the
     * collection's sort order.
     *
     * Left to the handler, which pages through the sorted collection.
     *
     * See {@link https://jsonapi.org/format/#fetching-pagination | JSON:API: Pagination}.
     *
     * @since 0.1.0
     */
    export type PaginationOrder = "MUST";
    /**
     * A server supports `GET` on every top-level `self`, resource `self` and
     * relationship `related` link it sends.
     *
     * Left to the API: each link the serializer sends needs a route.
     *
     * See {@link https://jsonapi.org/format/#fetching-resources | JSON:API: Fetching Resources}.
     *
     * @since 0.1.0
     */
    export type FetchableLinks = "MUST";
    /**
     * A relationship's `related` link is a valid URL even when the
     * relationship is empty, and doesn't change when its members do.
     *
     * Left to the serializer's link functions: build it from the owner, e.g.
     * `/posts/1/author`, not from the related resource, e.g. `/users/2`.
     *
     * See {@link https://jsonapi.org/format/#document-resource-object-related-resource-links | JSON:API: Related Resource Links}.
     *
     * @since 0.1.0
     */
    export type RelatedLinks = "MUST";
    /**
     * A relationship in a `PATCH` request has a `data` member, which replaces
     * its value.
     *
     * The request schema requires `data`; replacing the value is left to the handler.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-resource-relationships | JSON:API: Updating a Resource's Relationships}.
     *
     * @since 0.1.0
     */
    export type UpdateRelationships = "MUST";
    /**
     * Fetching a single resource that doesn't exist gets `404 Not Found`,
     * unless `200 OK` with `null` data is warranted.
     *
     * Left to the handler, with `Errors.NotFound`.
     *
     * See {@link https://jsonapi.org/format/#fetching-resources-responses-404 | JSON:API: 404 Not Found}.
     *
     * @since 0.1.0
     */
    export type ResourceNotFound = "MUST";
    /**
     * An unsupported client-generated `id` in a create request gets `403 Forbidden`.
     *
     * Left to the handler: the request schema accepts an `id`, and the handler
     * responds with `Errors.Forbidden` if it doesn't support one.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-client-ids | JSON:API: Client-Generated IDs}.
     *
     * @since 0.1.0
     */
    export type UnsupportedClientId = "MUST";
    /**
     * A create request with a client-generated `id` that already exists gets
     * `409 Conflict`.
     *
     * Left to the handler, with `Errors.Conflict`.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses-409 | JSON:API: 409 Conflict}.
     *
     * @since 0.1.0
     */
    export type ClientIdConflict = "MUST";
    /**
     * A create request whose `type` isn't the endpoint's gets `409 Conflict`.
     *
     * Opt-in, with the `ErrorDocument` middleware. Without it, any other
     * `type` fails to decode with `400 Bad Request`.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses-409 | JSON:API: 409 Conflict}.
     *
     * @since 0.1.0
     */
    export type CreateConflict = "MUST";
    /**
     * An update request whose `type` or `id` doesn't match the endpoint's gets
     * `409 Conflict`.
     *
     * Opt-in for `type`, with the `ErrorDocument` middleware; without it, any
     * other `type` fails to decode with `400 Bad Request`. Comparing `id` is
     * left to the handler, with `Errors.Conflict`.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-responses-409 | JSON:API: 409 Conflict}.
     *
     * @since 0.1.0
     */
    export type UpdateConflict = "MUST";
    /**
     * An update that breaks another server-enforced constraint, e.g. a unique
     * attribute, MAY get `409 Conflict`.
     *
     * Left to the handler, with `Errors.Conflict`.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-responses-409 | JSON:API: 409 Conflict}.
     *
     * @since 0.1.0
     */
    export type ConstraintConflict = "MAY";
    /**
     * A create, update or delete request succeeds completely or fails
     * completely: no partial changes.
     *
     * Left to the handler, e.g. with a database transaction.
     *
     * See {@link https://jsonapi.org/format/#crud | JSON:API: Creating, Updating and Deleting Resources}.
     *
     * @since 0.1.0
     */
    export type AtomicRequests = "MUST";
    /**
     * An update leaves the attributes and relationships it doesn't send
     * unchanged: a missing member is never read as `null` or empty.
     *
     * The request schema makes each member optional and leaves out the missing
     * ones when decoding; keeping their values is left to the handler.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-resource-attributes | JSON:API: Updating a Resource's Attributes}.
     *
     * @since 0.1.0
     */
    export type PartialUpdate = "MUST";
    /**
     * A create that succeeds gets `201 Created` with the resource as `data`
     * when the server changed it, e.g. assigned its `id`; otherwise `201` with
     * a document, or `204 No Content`.
     *
     * Left to the handler: the endpoint declares its success status, and the
     * `Serializer` builds the document.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses | JSON:API: Creating Resources: Responses}.
     *
     * @since 0.1.0
     */
    export type CreateResponses = "MUST";
    /**
     * A `201 Created` response SHOULD have a `Location` header naming the new
     * resource; when it does, the resource's `links.self` MUST equal it.
     *
     * Left to the handler.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses-201 | JSON:API: 201 Created}.
     *
     * @since 0.1.0
     */
    export type CreatedLocation = "SHOULD";
    /**
     * An update that succeeds gets `200 OK` with the resource as `data` when
     * the server changed more than the request asked, e.g. `updatedAt`;
     * otherwise `200` with a document, or `204 No Content`.
     *
     * Left to the handler: the endpoint declares its success status, and the
     * `Serializer` builds the document.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-responses | JSON:API: Updating Resources: Responses}.
     *
     * @since 0.1.0
     */
    export type UpdateResponses = "MUST";
    /**
     * A delete that succeeds gets `204 No Content`, or `200 OK` with a
     * document of top-level `meta` only.
     *
     * Left to the handler: the endpoint declares its success status.
     *
     * See {@link https://jsonapi.org/format/#crud-deleting-responses | JSON:API: Deleting Resources: Responses}.
     *
     * @since 0.1.0
     */
    export type DeleteResponses = "MUST";
    /**
     * A create, update or delete that is accepted but not yet processed gets
     * `202 Accepted`.
     *
     * Left to the handler: the endpoint declares a `202` response.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses-202 | JSON:API: 202 Accepted}.
     *
     * @since 0.1.0
     */
    export type Accepted = "MUST";
    /**
     * An unsupported update gets `403 Forbidden`, including replacing a whole
     * to-many relationship when the server doesn't allow it. An unsupported
     * create MAY get `403` too.
     *
     * Left to the handler, with `Errors.Forbidden`.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-responses-403 | JSON:API: 403 Forbidden}.
     *
     * @since 0.1.0
     */
    export type UnsupportedRequest = "MUST";
    /**
     * A create or update that references a related resource that doesn't
     * exist gets `404 Not Found`.
     *
     * Left to the handler, with `Errors.NotFound` and a `source.pointer` to
     * the identifier.
     *
     * See {@link https://jsonapi.org/format/#crud-creating-responses-404 | JSON:API: 404 Not Found}.
     *
     * @since 0.1.0
     */
    export type RelatedResourceNotFound = "MUST";
    /**
     * Updating a resource that doesn't exist gets `404 Not Found`.
     *
     * Left to the handler, with `Errors.NotFound`.
     *
     * See {@link https://jsonapi.org/format/#crud-updating-responses-404 | JSON:API: 404 Not Found}.
     *
     * @since 0.1.0
     */
    export type UpdateNotFound = "MUST";
    /**
     * Deleting a resource that doesn't exist SHOULD get `404 Not Found`.
     *
     * Left to the handler, with `Errors.NotFound`.
     *
     * See {@link https://jsonapi.org/format/#crud-deleting-responses-404 | JSON:API: 404 Not Found}.
     *
     * @since 0.1.0
     */
    export type DeleteNotFound = "SHOULD";
    /**
     * A server MAY stop at the first problem or report several.
     *
     * The library always reports one problem: request decoding stops at the
     * first, and each `Errors` class responds with a one-error document.
     *
     * See {@link https://jsonapi.org/format/#errors-processing | JSON:API: Processing Errors}.
     *
     * @since 0.1.0
     */
    export type MultipleErrors = "MAY";
    /**
     * A response with several errors SHOULD use the most generally applicable
     * status, e.g. `400` for several `4xx` errors.
     *
     * Not applicable: the library always responds with one error, whose
     * status is the response's.
     *
     * See {@link https://jsonapi.org/format/#errors-processing | JSON:API: Processing Errors}.
     *
     * @since 0.1.0
     */
    export type MultipleErrorsStatus = "SHOULD";
}
