/**
 * A registry of JSON:API resources: the contract of an API. It declares the
 * schemas only: each type's model, query parameters and the `links` and
 * `meta` of its objects, then the relationships between types. The values of
 * the links and meta come from a `Serializer`.
 *
 * @since 0.1.0
 */
import { Predicate, Record, Struct } from "effect";
import * as Definition from "./Definition";
import type * as JsonApi from "./JsonApi";
import * as QueryParameters from "./QueryParameters";
import * as Relationship from "./Relationship";
import * as Resource from "./Resource";

const TypeId = "~jsonapi/Registry";

// =============================================================================
// Options
// =============================================================================

/**
 * How {@link make} configures one type. Only `model` is required.
 *
 * @category options
 * @since 0.1.0
 */
export interface ResourceOptions {
    /** The `Schema.Struct` of the resource: its id, attributes and relationship keys. */
    readonly model: Definition.ModelSchema;
    /**
     * The model field used as the id: required, and encoded as a string.
     *
     * @remarks Defaults to `"id"`. See {@link Definition.IdKeys}.
     */
    readonly idKey?: string | undefined;
    /**
     * The query parameters the type accepts, from {@link QueryParameters.make}.
     *
     * @remarks Defaults to {@link QueryParameters.defaultOptions}.
     */
    readonly queryParameters?: QueryParameters.Options | undefined;
    /** The `links` and `meta` of the top level of its `Document` and `DocumentCollection`. */
    readonly document?: Definition.ObjectOptions<JsonApi.JsonApiDocumentLinkName["Type"]> | undefined;
    /** The `links` and `meta` of each of its resource objects, in `data` and `included`. */
    readonly resource?: Definition.ObjectOptions<JsonApi.JsonApiResourceLinkName["Type"]> | undefined;
}

/**
 * How {@link make} configures the whole API.
 *
 * @category options
 * @since 0.1.0
 */
export interface Options {
    /**
     * The top-level `jsonapi` object of every document, e.g. `{ version: "1.1" }`.
     *
     * @remarks Without it, documents and their schemas have no `jsonapi` member.
     */
    readonly jsonapi?: JsonApi.JsonApiObject["Type"] | undefined;
}

// =============================================================================
// Models
// =============================================================================

/**
 * A registry of resources: the contract of an API, with its resources by
 * `type`, e.g. `registry.resources.user.Document`.
 *
 * @remarks
 * `relationships` returns a new registry with the change applied.
 *
 * @category models
 * @since 0.1.0
 */
export interface Registry<D extends Definition.Definitions> {
    /** Every definition, by `type`. */
    readonly definitions: D;
    /** Every resource, by `type`, built on first read. */
    readonly resources: Resource.Resources<D>;

    /**
     * Defines the relationships of each type, replacing any defined before.
     *
     * @throws If a relationship name is not a valid field name; see {@link Definition.validate}.
     *
     * @example
     * ```ts
     * registry.relationships({
     *   user: (r) => ({ posts: r.many("post", { links: { related: true } }) }),
     *   post: (r) => ({ author: r.one("user") })
     * })
     * ```
     */
    relationships<
        const R extends {
            readonly [T in keyof D & string]?: (r: Relationship.Builder<keyof D & string>) => Relationship.Relationships;
        }
    >(relationships: R): Registry<{
        readonly [T in keyof D]: With<D[T], {
            readonly relationships: T extends keyof R ? R[T] extends (r: any) => infer F ? F : {} : {};
        }>;
    }>;
}

// A type error on each type whose `idKey`, or `"id"` when it has none, isn't
// a valid id: required, and encoded as a string (see `Definition.IdKeys`).
// Also on any link name that its object can't have.
type Validate<C extends { readonly [type: string]: ResourceOptions }> = {
    readonly [T in keyof C]:
    & (IdKeyOf<C[T]> extends Definition.IdKeys<C[T]["model"]> ? unknown : { readonly idKey: Definition.IdKeys<C[T]["model"]> })
    & {
        readonly document?: Definition.StrictObjectOptions<C[T]["document"], JsonApi.JsonApiDocumentLinkName["Type"]>;
        readonly resource?: Definition.StrictObjectOptions<C[T]["resource"], JsonApi.JsonApiResourceLinkName["Type"]>;
    };
};

// The `Definition` of a type's options, with their defaults, and the API's `jsonapi`.
type ToDefinition<C extends ResourceOptions, O extends Options> = {
    readonly model: C["model"];
    readonly idKey: IdKeyOf<C>;
    readonly relationships: {};
    readonly queryParameters: C extends { readonly queryParameters: infer O extends QueryParameters.Options } ? O : QueryParameters.DefaultOptions;
    readonly document: C extends { readonly document: infer O extends Definition.ObjectOptions<JsonApi.JsonApiDocumentLinkName["Type"]> } ? O : {};
    readonly resource: C extends { readonly resource: infer O extends Definition.ObjectOptions<JsonApi.JsonApiResourceLinkName["Type"]> } ? O : {};
    readonly jsonapi: O extends { readonly jsonapi: infer J extends JsonApi.JsonApiObject["Type"] } ? J : undefined;
};

type IdKeyOf<C> = C extends { readonly idKey: infer K extends string } ? K : "id";

// `Definition` with some members replaced.
type With<Definition, Changes> = Struct.Simplify<Omit<Definition, keyof Changes> & Changes>;

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is a {@link Registry}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isRegistry = (u: unknown): u is Registry<Definition.Definitions> => Predicate.hasProperty(u, TypeId);

// =============================================================================
// Constructors
// =============================================================================

const Proto = { [TypeId]: TypeId };

// Checks the definitions once, here. Resources are built on first access, so
// later steps can still add relationships.
const makeProto = (definitions: Definition.Definitions): Registry<any> => {
    Definition.validate(definitions);
    let resources: Resource.Resources<Definition.Definitions> | undefined;
    return Object.setPrototypeOf({
        definitions,
        relationships: (input: { readonly [type: string]: (r: Relationship.Builder<string>) => Relationship.Relationships }) =>
            makeProto(Record.map(definitions, (definition, type) =>
                ({ ...definition, relationships: input[type]?.(Relationship.builder) ?? {} }))),
        get resources() {
            return (resources ??= Resource.fromDefinitions(definitions));
        },
    }, Proto);
};

/**
 * Creates a registry from {@link ResourceOptions} by `type`, and the API's
 * {@link Options}: the entry point for declaring an API's resources.
 *
 * @remarks
 * Each model needs a required `idKey` field, `id` by default, that encodes to
 * a string (see {@link Definition.IdKeys}).
 *
 * @throws If a definition is invalid; see {@link Definition.validate}.
 *
 * @example
 * ```ts
 * const registry = Registry.make({
 *   user: { model: User, resource: { links: { self: true } } },
 *   post: { model: Post, idKey: "slug", queryParameters: QueryParameters.make({ include: true }) }
 * }, { jsonapi: { version: "1.1" } }).relationships({
 *   user: (r) => ({ posts: r.many("post") }),
 *   post: (r) => ({ author: r.one("user") })
 * })
 *
 * registry.resources.user.Document
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const make = <const C extends { readonly [type: string]: ResourceOptions }, const O extends Options = {}>(
    // `ResourceOptions` gives each option its hover docs; `C` alone has none.
    resources: C & { readonly [T in keyof C]: ResourceOptions } & Validate<C>,
    // Likewise `Options`.
    options?: O & Options,
): Registry<{ readonly [T in keyof C]: ToDefinition<C[T], O> }> =>
    makeProto(Record.map(resources as { readonly [type: string]: ResourceOptions }, (resource): Definition.Definition => ({
        model: resource.model,
        idKey: resource.idKey ?? "id",
        relationships: {},
        queryParameters: resource.queryParameters ?? QueryParameters.defaultOptions,
        document: resource.document ?? {},
        resource: resource.resource ?? {},
        ...(options?.jsonapi !== undefined && { jsonapi: options.jsonapi }),
    })));
