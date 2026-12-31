/**
 * JSON:API resources, built by a `Registry` from its definitions: the schemas
 * of each type. Documents are built from models by a `Serializer`.
 *
 * Their schemas are made with the {@link JsonApi} constructors, e.g.
 * {@link JsonApi.JsonApiResourceObject}.
 *
 * @since 0.1.0
 */
import { Predicate, Record, Schema } from "effect";
import * as Definition from "./Definition";
import * as JsonApi from "./JsonApi";
import * as MediaType from "./MediaType";
import type * as Pagination from "./Pagination";
import * as QueryParameters from "./QueryParameters";
import * as Relationship from "./Relationship";

const TypeId = "~jsonapi/Resource";

// =============================================================================
// Models
// =============================================================================

/**
 * A JSON:API resource of a registry: the schemas of one type.
 *
 * @category models
 * @since 0.1.0
 */
export interface Resource<D extends Definition.Definitions, T extends keyof D & string> {
    readonly type: T;
    /** The {@link JsonApi.JsonApiId | id} schema: the model's `idKey` field, e.g. for path params. */
    readonly Id: Definition.Id<D[T]>;

    readonly Identifier: JsonApi.JsonApiIdentifier<T, Definition.Id<D[T]>>;
    /** A resource object in a response, with the `links` and `meta` that `resource` declares. */
    readonly ResourceObject: JsonApi.JsonApiResourceObject<
        T,
        Definition.Id<D[T]>,
        Definition.Attributes<D[T]>,
        Relationships<D, T>,
        Definition.Links<D[T]["resource"]>,
        Definition.Meta<D[T]["resource"]>
    >;
    /**
     * A single-resource document, with the `links` and `meta` that `document`
     * declares, and the registry's `jsonapi` object, if it has one.
     */
    readonly Document: JsonApi.JsonApiCompoundDocument<
        Schema.NullOr<this["ResourceObject"]>,
        Included<D>,
        Definition.Links<D[T]["document"]>,
        Definition.Meta<D[T]["document"]>,
        Definition.Jsonapi<D[T]>
    >;
    /**
     * A collection document, with the `links` and `meta` that `document`
     * declares, and the registry's `jsonapi` object, if it has one. When
     * paginated, `links` also has the pagination links and `meta` has `page`,
     * the strategy's `Meta`.
     */
    readonly DocumentCollection: JsonApi.JsonApiCompoundDocument<
        Schema.$Array<this["ResourceObject"]>,
        Included<D>,
        CollectionLinks<D[T]>,
        CollectionMeta<D[T]>,
        Definition.Jsonapi<D[T]>
    >;
    readonly DocumentCreate: JsonApi.JsonApiDocument<
        JsonApi.JsonApiCreateResourceObject<T, Definition.Id<D[T]>, Definition.Attributes<D[T]>, CreateRelationships<D, T>>
    >;
    readonly DocumentUpdate: JsonApi.JsonApiDocument<
        JsonApi.JsonApiUpdateResourceObject<T, Definition.Id<D[T]>, Definition.Attributes<D[T]>, RequestRelationships<D, T>>
    >;
    /** The query parameters of a document (single) response: `include` and `fields`. */
    readonly QueryParameters: QueryParameters.QueryParametersSchema<
        D,
        T,
        QueryParameters.DocumentOptions<D[T]["queryParameters"]>
    >;
    /** The query parameters of a collection response. */
    readonly QueryParametersCollection: QueryParameters.QueryParametersSchema<D, T, D[T]["queryParameters"]>;
}

/**
 * A {@link Resource} of any registry and type.
 *
 * @category models
 * @since 0.1.0
 */
export type Any = Resource<any, any>;

/**
 * Every resource of the {@link Definition.Definitions}, by `type`, e.g. `resources.user`.
 *
 * @category models
 * @since 0.1.0
 */
export type Resources<D extends Definition.Definitions> = { readonly [T in keyof D & string]: Resource<D, T> };

// =============================================================================
// Type-level utilities
// =============================================================================

// The linkage of relationship `K`, of its target's `Identifier`.
type Linkage<D extends Definition.Definitions, T extends keyof D, K extends keyof D[T]["relationships"]> =
    Relationship.Linkage<D[T]["relationships"][K], Resource<D, Relationship.Target<D, T, K>>["Identifier"]>;

// The relationships of a response, each with the `links` and `meta` it
// declares, and its linkage unless it has `data: false`.
type Relationships<D extends Definition.Definitions, T extends keyof D> = {
    readonly [K in keyof D[T]["relationships"]]: JsonApi.JsonApiRelationship<
        Relationship.HasData<D[T]["relationships"][K]> extends true ? Linkage<D, T, K> : undefined,
        Definition.Links<D[T]["relationships"][K]["options"]>,
        Definition.Meta<D[T]["relationships"][K]["options"]>
    >;
};

// The relationships of a request: linkage only.
type RequestRelationships<D extends Definition.Definitions, T extends keyof D> = {
    readonly [K in keyof D[T]["relationships"]]: JsonApi.JsonApiRelationship<Linkage<D, T, K>>;
};

// The relationships of a create request: required when the relationship is.
type CreateRelationships<D extends Definition.Definitions, T extends keyof D> = {
    readonly [K in keyof D[T]["relationships"]]: Relationship.IsRequired<D[T]["relationships"][K]> extends true
    ? JsonApi.JsonApiRelationship<Linkage<D, T, K>>
    : Schema.optionalKey<JsonApi.JsonApiRelationship<Linkage<D, T, K>>>;
};

// Any resource object of the registry.
type Included<D extends Definition.Definitions> = Schema.Union<
    ReadonlyArray<{ [T in keyof D & string]: Resource<D, T>["ResourceObject"] }[keyof D & string]>
>;

// The links of a collection: the declared links, and the pagination links when paginated.
type CollectionLinks<Def extends Definition.Definition> = QueryParameters.PageStrategy<Def["queryParameters"]> extends Pagination.Strategy
    ? JsonApi.JsonApiPaginationLinks<Extract<Definition.LinkNames<Def["document"]>, JsonApi.JsonApiDocumentLinkName["Type"]>>
    : Definition.Links<Def["document"]>;

// The meta of a collection: the declared meta, and `page` when paginated.
type CollectionMeta<Def extends Definition.Definition> =
    QueryParameters.PageStrategy<Def["queryParameters"]> extends infer S extends Pagination.Strategy
    ? Schema.Struct<MetaFields<Def["document"]> & { readonly page: S["Meta"] }>
    : Definition.Meta<Def["document"]>;

// The fields of the declared meta, or none.
type MetaFields<O> = Definition.Meta<O> extends infer M extends Definition.MetaSchema ? M["fields"] : {};

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is a {@link Resource}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isResource = (u: unknown): u is Any => Predicate.hasProperty(u, TypeId);

// =============================================================================
// Constructors
// =============================================================================

const Proto = { [TypeId]: TypeId };

// The `identifier` of a schema of `type`, e.g. `user.Document`, for OpenAPI.
const annotations = (type: string, name: string, description: string) => ({ identifier: `${type}.${name}`, description });

// -----------------------------------------------------------------------------
// Schemas. Each takes `(definition, type)`, as `Record.map` passes them.
// -----------------------------------------------------------------------------

// `{ type, id }`.
const toIdentifier = (definition: Definition.Definition, type: string) =>
    JsonApi.JsonApiIdentifier(type, Definition.toId(definition))
        .annotate(annotations(type, "Identifier", `A JSON:API resource identifier object for the "${type}" resource.`));

/**
 * The relationship object of `r` in a request: only `{ data }`, with the
 * linkage of `r` (see {@link Relationship.toLinkage}), even with `data: false`.
 * Requests set relationships like responses show them: `null` removes a
 * to-one, and a to-many array replaces the whole set.
 *
 * See {@link JsonApi.JsonApiBehaviour.UpdateRelationships}.
 */
const toRequestRelationship = (r: Relationship.Relationship, target: Schema.Top) =>
    JsonApi.JsonApiRelationship(Relationship.toLinkage(r, target));

// The relationship object of `r` in a response: the `links` and `meta` that
// `r` declares, and its linkage as `data` unless it has `data: false`.
const toResponseRelationship = (r: Relationship.Relationship, target: Schema.Top) =>
    JsonApi.JsonApiRelationship(Relationship.hasData(r) ? Relationship.toLinkage(r, target) : undefined, Definition.toObjectMembers(r.options));

// The resource object of every type, its identifier, and `included`, the union
// of every resource object. Other types point to these, so each is built once:
// OpenAPI merges schemas by object, and a second copy would appear as e.g.
// `user.Identifier_1`.
interface ResourceObjectSchemas {
    readonly identifiers: Record.ReadonlyRecord<string, Schema.Top>;
    readonly resourceObjects: Record.ReadonlyRecord<string, Schema.Top>;
    // Any resource object.
    readonly included: Schema.Top;
}

const toResourceObjectSchemas = (definitions: Definition.Definitions): ResourceObjectSchemas => {
    const identifiers = Record.map(definitions, toIdentifier);
    const relationships = Record.map(definitions, (definition) =>
        Record.map(definition.relationships, (r) => toResponseRelationship(r, identifiers[r.target]!)));
    const resourceObjects = Record.map(definitions, (definition, type) =>
        JsonApi.JsonApiResourceObject(
            type,
            Definition.toId(definition),
            Definition.toAttributes(definition),
            relationships[type]!,
            Definition.toObjectMembers(definition.resource),
        ).annotate(annotations(type, "ResourceObject", `A JSON:API resource object for the "${type}" resource.`)));
    return { identifiers, resourceObjects, included: Schema.Union(Object.values(resourceObjects)) };
};

// The `links` and `meta` schemas of a collection: those `document` declares,
// with the pagination links and `meta.page` when `strategy` is given.
const toCollectionMembers = (document: Definition.Definition["document"], strategy: Pagination.Strategy | undefined) =>
    strategy === undefined ? Definition.toObjectMembers(document) : {
        links: JsonApi.JsonApiPaginationLinks(Definition.toLinkNames(document)),
        meta: Schema.Struct({ ...document.meta?.fields, page: strategy.Meta }),
    };

// -----------------------------------------------------------------------------
// Resources
// -----------------------------------------------------------------------------

// One resource: its schemas, built from its definition and the resource object schemas.
const toResource = (definitions: Definition.Definitions, schemas: ResourceObjectSchemas) => (definition: Definition.Definition, type: string): Any => {
    const { queryParameters } = definition;
    const Id = Definition.toId(definition);
    const attributes = Definition.toAttributes(definition);
    const ResourceObject = schemas.resourceObjects[type]!;
    const requestRelationships = Record.map(definition.relationships, (r) => toRequestRelationship(r, schemas.identifiers[r.target]!));

    const jsonapi = Definition.toJsonapi(definition);
    const response = (data: Schema.Top, members: ReturnType<typeof toCollectionMembers>, name: string, description: string) =>
        JsonApi.JsonApiCompoundDocument(data, schemas.included, { ...members, jsonapi })
            .annotate(annotations(type, name, description))
            .pipe(MediaType.asJsonApi);
    // Requests are received as JSON:API; `Middleware.layerAcceptJson` also
    // accepts plain JSON.
    const request = (data: Schema.Top, name: string, description: string) =>
        JsonApi.JsonApiDocument(data).annotate(annotations(type, name, description)).pipe(MediaType.asJsonApi);

    return Object.setPrototypeOf({
        type,
        Id,
        Identifier: schemas.identifiers[type]!,
        ResourceObject,
        Document: response(
            Schema.NullOr(ResourceObject),
            Definition.toObjectMembers(definition.document),
            "Document",
            `A JSON:API document with a single "${type}" resource, or \`null\` when there is none.`,
        ),
        DocumentCollection: response(
            Schema.Array(ResourceObject),
            toCollectionMembers(definition.document, QueryParameters.toPageStrategy(queryParameters)),
            "DocumentCollection",
            `A JSON:API document with a collection of "${type}" resources.`,
        ),
        DocumentCreate: request(
            JsonApi.JsonApiCreateResourceObject(
                type,
                Id,
                attributes,
                Record.map(definition.relationships, (r, name) =>
                    Relationship.isRequired(r) ? requestRelationships[name]! : Schema.optionalKey(requestRelationships[name]!)),
            ),
            "DocumentCreate",
            `A JSON:API request document for creating a "${type}" resource.`,
        ),
        DocumentUpdate: request(
            JsonApi.JsonApiUpdateResourceObject(type, Id, attributes, requestRelationships),
            "DocumentUpdate",
            `A JSON:API request document for updating a "${type}" resource.`,
        ),
        QueryParameters: QueryParameters.toSchema(definitions, type, QueryParameters.toDocumentOptions(queryParameters))
            .annotate(annotations(type, "QueryParameters", `The query parameters of a document with a single "${type}" resource.`)),
        QueryParametersCollection: QueryParameters.toSchema(definitions, type, queryParameters)
            .annotate(annotations(type, "QueryParametersCollection", `The query parameters of a document with a collection of "${type}" resources.`)),
    }, Proto);
};

/**
 * Builds every resource of the {@link Definition.Definitions}. Used by `Registry`.
 *
 * @remarks
 * The definitions must have passed {@link Definition.validate}, as `Registry` does.
 *
 * @category constructors
 * @since 0.1.0
 */
export const fromDefinitions = <D extends Definition.Definitions>(definitions: D): Resources<D> =>
    // `Record.map` only keeps `string` keys.
    Record.map(definitions, toResource(definitions, toResourceObjectSchemas(definitions))) as Resources<D>;
