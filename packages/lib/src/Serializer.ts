/**
 * Builds JSON:API documents from models: the implementation of a `Registry`'s
 * contract. The registry declares which `links` and `meta` each object has;
 * the serializer is given a function for each, and merges them, `included`,
 * sparse fieldsets and pagination into every document. A handler passes only
 * what it alone knows: the request `url`, the pagination input and the
 * top-level `meta`.
 *
 * The documents are the `Type` of the resource's `Document` and
 * `DocumentCollection` schemas: `HttpApi` encodes them.
 *
 * @since 0.1.0
 */
import { Array as Arr, Predicate, Record } from "effect";
import * as Definition from "./Definition";
import * as JsonApi from "./JsonApi";
import type * as Pagination from "./Pagination";
import * as QueryParameters from "./QueryParameters";
import * as Relationship from "./Relationship";
import type * as Registry from "./Registry";
import type * as Resource from "./Resource";

const TypeId = "~jsonapi/Serializer";

// =============================================================================
// Models
// =============================================================================

/**
 * A model of `T`, as passed to `toDocument`: a value of its
 * {@link Definition.ModelSchema}, with each relationship typed by `Include`,
 * the decoded `include` of the query.
 *
 * @remarks
 * - Required by `Include`, after {@link QueryParameters.hasInclude} or in a
 *   literal query: a full model (or `null` for a to-one).
 * - Optional in `Include`, as in a decoded query: a full model, or left out.
 * - Not in `Include`, e.g. beyond its depth: a {@link Definition.ModelId}, or
 *   left out. A full model is one too, though an object literal with more
 *   members than the id is an excess property error.
 *
 * - A relationship that is left out (`undefined`) is not sent, `links` and
 *   `meta` included. See {@link JsonApi.JsonApiBehaviour.IncludedResources}.
 * - A relationship with `data: false` isn't part of the model: its `links`
 *   and `meta` are always sent.
 *
 * @category models
 * @since 0.1.0
 */
export type Model<D extends Definition.Definitions, T extends keyof D, Include> =
    & D[T]["model"]["Type"]
    & Relationships<D, T, IncludeTree<Include>>;

// The `include` of a query type, or `undefined` when it has no `include` key,
// e.g. `{}`.
type IncludeOf<Q> = "include" extends keyof Q ? Q[keyof Q & "include"] : undefined;

// The model that `query: Q` types. Deferred on `Q`, so that `Q` is inferred
// from `query` alone before the model is checked: checking a model literal
// while `Q` is still being inferred is too slow for TypeScript.
type ModelOf<D extends Definition.Definitions, T extends keyof D, Q> = Q extends unknown ? Model<D, T, IncludeOf<Q>> : never;

// The relationships to follow from a decoded `include` node, looking through
// `undefined`; `{}` when there are none, as for `true`.
type IncludeTree<Include> = [Exclude<NonNullable<Include>, true>] extends [never] ? {} : Exclude<NonNullable<Include>, true>;

// The keys that `I` requires.
type RequiredKeys<I> = { [K in keyof I]-?: {} extends Pick<I, K> ? never : K }[keyof I];

// The relationships of a model of `T`, by `I`: see `Model`. Those with
// `data: false` aren't read from the model.
type Relationships<D extends Definition.Definitions, T extends keyof D, I> =
    & {
        readonly [K in Relationship.DataNames<D[T]["relationships"]> & RequiredKeys<I>]: Related<D, T, K, Model<D, Relationship.Target<D, T, K>, I[K & keyof I]>>;
    }
    & {
        readonly [K in Exclude<Relationship.DataNames<D[T]["relationships"]>, RequiredKeys<I>>]?: Related<D, T, K, K extends keyof I
            ? Model<D, Relationship.Target<D, T, K>, I[K]>
            // A full model is a `ModelId` too. Not `Model | ModelId`: that
            // recursive union is too slow for TypeScript to check.
            : Definition.ModelId<D[Relationship.Target<D, T, K>]>>;
    };

// What relationship `K` holds of `M`: see `Relationship.Related`.
type Related<D extends Definition.Definitions, T extends keyof D, K extends keyof D[T]["relationships"], M> =
    Relationship.Related<D[T]["relationships"][K], M>;

/**
 * The documents of one type.
 *
 * @category models
 * @since 0.1.0
 */
export interface ResourceSerializer<D extends Definition.Definitions, T extends keyof D & string> {
    /**
     * Turns a {@link Model} into a `Document`, or `null` into one with
     * `data: null`. `query` is the decoded `QueryParameters`, and types the
     * model: see {@link Model}.
     *
     * @remarks
     * Related models are added to `included` as `query.include` names them,
     * each resource once, from its first copy; `included` is present, possibly
     * empty, whenever `query.include` is given. `query.fields` applies sparse
     * fieldsets.
     *
     * @example
     * ```ts
     * serializer.post.toDocument(
     *   { id: "1", title: "Hello", author: { id: "1", name: "Ada" } },
     *   { include: { author: true } },
     *   { url: "/posts/1?include=author" }
     * )
     * // { data: { type: "post", id: "1", ..., relationships: { author: { data: { type: "user", id: "1" } } } },
     * //   included: [{ type: "user", id: "1", attributes: { name: "Ada" } }] }
     * ```
     */
    readonly toDocument: <Q extends Resource.Resource<D, T>["QueryParameters"]["Type"]>(
        model: ModelOf<D, T, Q> | null,
        query: Q,
        options: ToDocumentOptions<D, T>,
    ) => Resource.Resource<D, T>["Document"]["Type"];
    /**
     * Turns models into a `DocumentCollection`, as `toDocument` does. `query`
     * is the decoded `QueryParametersCollection`.
     *
     * @remarks
     * Only `query`'s `include`, `fields` and `page` are used. Each resource is
     * in `data` once: a later model with the same id is dropped, so remove
     * duplicates before paging if counts must match.
     */
    readonly toDocumentCollection: <Q extends Resource.Resource<D, T>["QueryParametersCollection"]["Type"]>(
        models: Iterable<ModelOf<D, T, Q>>,
        query: Q,
        options: ToDocumentCollectionOptions<D, T>,
    ) => Resource.Resource<D, T>["DocumentCollection"]["Type"];
}

/**
 * The documents of every type of a registry, by `type`, e.g.
 * `serializer.user.toDocument`.
 *
 * @category models
 * @since 0.1.0
 */
export type Serializer<D extends Definition.Definitions> = { readonly [T in keyof D & string]: ResourceSerializer<D, T> };

// =============================================================================
// Options
// =============================================================================

/**
 * The implementation of a registry's contract: the value of each link and
 * meta it declares, by `type`, under `resources`, and the `baseUrl` that
 * every link path is joined to.
 *
 * @remarks
 * Each entry is required exactly when its contract declares it, and any other
 * is a type error. A type that declares no links and no meta needs no entry.
 * A link is a path or a link object, e.g. `{ href, title }`; `baseUrl` is
 * joined to the path or `href`. A link function may return `null`, when the
 * link is unavailable.
 *
 * @example
 * ```ts
 * Serializer.make(registry, {
 *   baseUrl: "https://api.example.com/v1",
 *   resources: { user: {
 *     document: { links: { describedby: "/schemas/user.json" } },
 *     resource: { links: { self: ({ model }) => `/users/${model.id}` } },
 *     relationships: { posts: { meta: ({ related }) => ({ count: related.length }) } }
 *   } }
 * })
 * ```
 *
 * @category options
 * @since 0.1.0
 */
export interface Options<D extends Definition.Definitions> {
    /**
     * Joined to every link path with one `/`, e.g. `https://api.example.com/v1`.
     * Without it, links are the paths alone.
     */
    readonly baseUrl?: string | undefined;
    /** The links and meta of each type, by `type`. A type that declares none needs no entry. */
    readonly resources: ResourcesOptions<D>;
}

/**
 * The implementation of each type that declares links or meta.
 *
 * @category options
 * @since 0.1.0
 */
export type ResourcesOptions<D extends Definition.Definitions> = {
    readonly [T in keyof D & string as IsEmpty<ResourceOptions<D, T>> extends true ? never : T]: ResourceOptions<D, T>;
};

/**
 * The implementation of one type, mirroring its contract.
 *
 * @category options
 * @since 0.1.0
 */
export type ResourceOptions<D extends Definition.Definitions, T extends keyof D & string> =
    & Member<"document", Member<"links", { readonly [Name in Exclude<Definition.LinkNames<D[T]["document"]>, "self">]: JsonApi.JsonApiLink["Type"] }>>
    & Member<"resource", ObjectFunctions<D[T]["resource"], ResourceArgs<D, T>>>
    & Member<"relationships", {
        readonly [K in keyof D[T]["relationships"] as IsEmpty<ObjectFunctions<D[T]["relationships"][K]["options"], {}>> extends true ? never : K]:
        ObjectFunctions<
            D[T]["relationships"][K]["options"],
            // Without linkage there are no `related` identifiers.
            Relationship.HasData<D[T]["relationships"][K]> extends true ? RelationshipArgs<D, T, K> : ResourceArgs<D, T>
        >;
    }>;

/**
 * What the functions of a resource object get: the model, in full.
 *
 * @category options
 * @since 0.1.0
 */
export interface ResourceArgs<D extends Definition.Definitions, T extends keyof D> {
    /** The resource's model, in full, whether it is in `data` or `included`. */
    readonly model: Model<D, T, undefined>;
}

/**
 * What the functions of a relationship object get: the owner `model` and the
 * `related` identifiers. A relationship with `data: false` gets the
 * {@link ResourceArgs}, the `model` only.
 *
 * @category options
 * @since 0.1.0
 */
export interface RelationshipArgs<D extends Definition.Definitions, T extends keyof D, K extends keyof D[T]["relationships"]> {
    /** The model that owns the relationship, in full. */
    readonly model: Model<D, T, undefined>;
    /**
     * The related identifiers: one for a to-one, `null` when it isn't required
     * and is empty, or an array for a to-many.
     *
     * @remarks Only identifiers are guaranteed: the related models are full only along the include paths.
     */
    readonly related: Related<D, T, K, Definition.ModelId<D[Relationship.Target<D, T, K>]>>;
}

/**
 * The options of one `toDocument` call.
 *
 * @category options
 * @since 0.1.0
 */
export type ToDocumentOptions<D extends Definition.Definitions, T extends keyof D> =
    & {
        /**
         * The request URL, e.g. `request.url`. Gives the top-level `self` link.
         *
         * @remarks Only its path and query are used, joined to `baseUrl`.
         */
        readonly url: string | URL;
    }
    & (Definition.Meta<D[T]["document"]> extends infer M extends Definition.MetaSchema ? {
        /** The top-level `meta`, as the type's `document.meta` declares it. */
        readonly meta: M["Type"];
    } : {});

/**
 * The options of one `toDocumentCollection` call: those of `toDocument`, and
 * `pagination` when the type is paginated.
 *
 * @category options
 * @since 0.1.0
 */
export type ToDocumentCollectionOptions<D extends Definition.Definitions, T extends keyof D> =
    & ToDocumentOptions<D, T>
    & (QueryParameters.PageStrategy<D[T]["queryParameters"]> extends Pagination.Strategy<any, infer Input, any> ? {
        /** What the strategy needs for the pagination links and `meta.page`, e.g. `{ total }` or `{ next, prev }`. */
        readonly pagination: Input;
    } : {});

// The link and meta functions that `O` declares, from `Args`.
type ObjectFunctions<O, Args> =
    & Member<"links", { readonly [Name in Definition.LinkNames<O>]: (args: Args) => JsonApi.JsonApiLink["Type"] | null }>
    & (Definition.Meta<O> extends infer M extends Definition.MetaSchema ? {
        /** Returns the object's `meta`, as its `meta` schema declares it. */
        readonly meta: (args: Args) => M["Type"];
    } : {});

// The members `Member` can add, declared here so their docs show on hover.
interface MemberDocs {
    /** The top-level links, as constant paths. `self` comes from the request `url`. */
    readonly document: unknown;
    /** The links and meta of each resource object, in `data` and `included`. */
    readonly resource: unknown;
    /** The links and meta of each relationship object, by name. They run only for a relationship that is loaded, or one with `data: false`. */
    readonly relationships: unknown;
    /** A value for each declared link: its path or a link object with an `href`, or `null` when the link is unavailable. */
    readonly links: unknown;
}

// `{ [K]: V }`, or nothing when `V` declares nothing.
type Member<K extends keyof MemberDocs, V> = IsEmpty<V> extends true ? {} : { readonly [P in keyof Pick<MemberDocs, K>]: V };

type IsEmpty<V> = [keyof V] extends [never] ? true : false;

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is a {@link Serializer}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isSerializer = (u: unknown): u is Serializer<Definition.Definitions> => Predicate.hasProperty(u, TypeId);

// =============================================================================
// Constructors
// =============================================================================

const Proto = { [TypeId]: TypeId };

// The options of any type, as `make` reads them.
interface ObjectFunctionsAny {
    readonly links?: { readonly [name: string]: (args: any) => JsonApi.JsonApiLink["Type"] | null };
    readonly meta?: (args: any) => unknown;
}

interface ResourceOptionsAny {
    readonly document?: { readonly links?: { readonly [name: string]: JsonApi.JsonApiLink["Type"] } };
    readonly resource?: ObjectFunctionsAny;
    readonly relationships?: { readonly [name: string]: ObjectFunctionsAny };
}

// The `links` and `meta` of a document or object.
interface Members {
    readonly links?: { readonly [name: string]: JsonApi.JsonApiLink["Type"] | null };
    readonly meta?: unknown;
}

// The options of any `toDocument` or `toDocumentCollection` call.
interface ToDocumentOptionsAny {
    readonly url: string | URL;
    readonly meta?: unknown;
    readonly pagination?: unknown;
}

// Any absolute URL works: only the path and query of the request `url` are used.
const relativeBase = "http://relative.invalid";

// The path and query of `url`, e.g. `/users?sort=name`, with its `page[...]`
// members replaced by `page`, in the order given, and left out when
// `undefined`. Other query parameters, e.g. `include` and `sort`, are kept as sent.
const pagePath = (url: string | URL, page: Pagination.Strategy["defaultPage"] = {}): string => {
    const target = new URL(url, relativeBase);
    for (const member of Object.keys(page)) target.searchParams.delete(JsonApi.JsonApiQueryKey("page", member));
    for (const [member, value] of Object.entries(page)) {
        if (value !== undefined) target.searchParams.append(JsonApi.JsonApiQueryKey("page", member), String(value));
    }
    return `${target.pathname}${target.search}`;
};

// `{ [key]: value }`, or nothing when `value` is empty: a resource object's
// `attributes` and `relationships` are left out rather than sent empty, as
// `JsonApi.JsonApiResourceObject` leaves out an empty `relationships` schema.
const nonEmptyMember = <A>(key: string, value: Record.ReadonlyRecord<string, A>): Record.ReadonlyRecord<string, Record.ReadonlyRecord<string, A>> =>
    Record.isEmptyRecord(value) ? {} : { [key]: value };

// The related models of a relationship: none, one or many.
const toArray = (u: unknown): ReadonlyArray<any> => (u == null ? [] : Arr.ensure(u));

/**
 * Creates the serializer of a registry, from the implementation of its
 * contract: see {@link Options}.
 *
 * @example
 * ```ts
 * const serializer = Serializer.make(registry, {
 *   resources: { user: { resource: { links: { self: ({ model }) => `/users/${model.id}` } } } }
 * })
 *
 * serializer.user.toDocumentCollection(users, query, { url: request.url, pagination: { total } })
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const make = <D extends Definition.Definitions>(registry: Registry.Registry<D>, options: Options<D>): Serializer<D> => {
    const definitions: Definition.Definitions = registry.definitions;
    const { baseUrl } = options;
    const implementations = options.resources as { readonly [type: string]: ResourceOptionsAny | undefined };

    // `baseUrl` and `path`, with one `/` between them, or `path` alone.
    const toUrl = (path: string): string =>
        baseUrl === undefined ? path : `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;

    // A link with `baseUrl` joined to its path, or to a link object's `href`.
    const toLink = (link: JsonApi.JsonApiLink["Type"] | null): JsonApi.JsonApiLink["Type"] | null =>
        link === null ? null : typeof link === "string" ? toUrl(link) : { ...link, href: toUrl(link.href) };

    // The `links` and `meta` of an object, from the functions of the names
    // and meta its `options` declare.
    const toMembers = (options: Definition.ObjectOptions<string>, functions: ObjectFunctionsAny | undefined) => {
        const names = Definition.toLinkNames(options);
        const meta = options.meta === undefined ? undefined : functions?.meta;
        return (args: unknown): Members => ({
            ...(names.length > 0 && {
                links: Object.fromEntries(names.map((name) => [name, toLink(functions?.links?.[name]?.(args) ?? null)])),
            }),
            ...(meta !== undefined && { meta: meta(args) }),
        });
    };

    // Worked out once, for every document.
    const attributeNames = Record.map(definitions, Definition.toAttributeNames);
    const resourceMembers = Record.map(definitions, (definition, type) =>
        toMembers(definition.resource, implementations[type]?.resource));
    const relationshipMembers = Record.map(definitions, (definition, type) =>
        Record.map(definition.relationships, (r, name) => toMembers(r.options, implementations[type]?.relationships?.[name])));

    // A resource's identity: its `type` and `id` together, e.g. `user:1`.
    const identityOf = (type: string, model: any): string => `${type}:${Definition.toModelId(definitions[type]!, model)}`;

    const identifierOf = (type: string, model: any) => ({ type, id: Definition.toModelId(definitions[type]!, model) });

    /**
     * Makes the function that turns a model of a type into its resource
     * object: the attributes the model has, and the relationships it has,
     * each left out unless `fields` selects it, with their `links` and
     * `meta`.
     *
     * See {@link JsonApi.JsonApiBehaviour.SparseFieldsets}.
     */
    const toResourceObject = (fields: QueryParameters.FieldsAny | undefined) => (type: string, model: any): unknown => {
        const selected = (name: string) => fields?.[type]?.includes(name) ?? true;
        const attributes = Object.fromEntries(attributeNames[type]!
            .filter((name) => name in model && selected(name))
            .map((name) => [name, model[name]]));
        const relationships: { [name: string]: unknown } = {};
        for (const [name, r] of Object.entries(definitions[type]!.relationships)) {
            if (!selected(name)) continue;
            // No linkage: only the `links` and `meta`, whether or not the model holds it.
            if (!Relationship.hasData(r)) {
                relationships[name] = relationshipMembers[type]![name]!({ model });
                continue;
            }
            const related = model[name];
            if (related === undefined) continue;
            const data = Relationship.isToOne(r)
                ? (related === null ? null : identifierOf(r.target, related))
                : toArray(related).map((other) => identifierOf(r.target, other));
            relationships[name] = { data, ...relationshipMembers[type]![name]!({ model, related }) };
        }
        return {
            type,
            id: Definition.toModelId(definitions[type]!, model),
            ...nonEmptyMember("attributes", attributes),
            ...nonEmptyMember("relationships", relationships),
            ...resourceMembers[type]!({ model }),
        };
    };

    /**
     * Builds the `data` and `included` of a document from models of `type`.
     * Related resources are added to `included` as `query.include` names
     * them, following their includes from every path that reaches them.
     * Each resource is sent once, in `data` or `included`: its first copy,
     * with each relationship it leaves out taken from a later copy, so a
     * resource that a later copy links to stays identified by linkage.
     * `included` is sent whenever `include` is, even when empty.
     *
     * See {@link JsonApi.JsonApiBehaviour.FullLinkage},
     * {@link JsonApi.JsonApiBehaviour.UniqueResourceObjects} and
     * {@link JsonApi.JsonApiBehaviour.IncludedResources}.
     */
    const toCompoundDocument = (type: string, models: ReadonlyArray<any>, query: QueryParameters.DecodedAny) => {
        const resourceObjectOf = toResourceObject(query.fields);
        // Each resource by identity, in the order first reached.
        const resources = new Map<string, { readonly type: string; model: any }>();
        // Adds a copy of a resource: the first copy, or the relationships
        // a later copy has that the first leaves out.
        const add = (type: string, model: any): void => {
            const key = identityOf(type, model);
            const resource = resources.get(key);
            if (resource === undefined) {
                resources.set(key, { type, model });
                return;
            }
            const missing = Object.keys(definitions[type]!.relationships)
                .filter((name) => resource.model[name] === undefined && model[name] !== undefined);
            if (missing.length > 0) resource.model = { ...resource.model, ...Object.fromEntries(missing.map((name) => [name, model[name]])) };
        };
        const resourceObjects = (keys: ReadonlyArray<string>) =>
            keys.map((key) => resourceObjectOf(resources.get(key)!.type, resources.get(key)!.model));

        for (const model of models) add(type, model);
        const data = [...resources.keys()];
        if (query.include === undefined) return { data: resourceObjects(data) };

        // The include subtrees already followed from each resource. The tree
        // is finite, so cycles like `user -> friends -> user` end.
        const walked = new Map<string, Set<QueryParameters.IncludeAny>>();
        // The subtree of a `true` node: nothing to follow.
        const leaf: QueryParameters.IncludeAny = {};
        // Adds the related resources that `tree` names, then follows their
        // own includes.
        const walk = (type: string, model: any, tree: QueryParameters.IncludeAny): void => {
            const key = identityOf(type, model);
            const followed = walked.get(key) ?? new Set();
            if (followed.has(tree)) return;
            walked.set(key, followed.add(tree));
            for (const [name, r] of Object.entries(definitions[type]!.relationships)) {
                const next = tree[name];
                if (next === undefined) continue;
                for (const other of toArray(model[name])) {
                    add(r.target, other);
                    walk(r.target, other, next === true ? leaf : next);
                }
            }
        };
        for (const model of models) walk(type, model, query.include);
        // `data` holds the first keys, so its resources aren't included.
        return { data: resourceObjects(data), included: resourceObjects([...resources.keys()].slice(data.length)) };
    };

    // The documents of one type.
    const toResourceSerializer = (definition: Definition.Definition, type: string) => {
        const linkNames = Definition.toLinkNames(definition.document);
        const documentLinks = implementations[type]?.document?.links;
        const hasMeta = definition.document.meta !== undefined;
        const strategy = QueryParameters.toPageStrategy(definition.queryParameters);
        // The registry's `jsonapi` object, the same in every document.
        const jsonapi = definition.jsonapi === undefined ? {} : { jsonapi: definition.jsonapi };

        // The top-level links that `document` declares: `self` from `url`,
        // with its full query (see `JsonApi.JsonApiBehaviour.TopLevelSelf`),
        // the others from the implementation.
        const toDocumentLinks = (url: string | URL) => Object.fromEntries(linkNames.map((name) =>
            [name, toLink(name === "self" ? pagePath(url) : documentLinks?.[name] ?? null)]));

        // The top-level `links` and `meta` of a document. See
        // `JsonApi.JsonApiBehaviour.TopLevelLinks`.
        const toTopLevel = (options: ToDocumentOptionsAny): Members => ({
            ...(linkNames.length > 0 && { links: toDocumentLinks(options.url) }),
            ...(hasMeta && { meta: options.meta }),
        });

        // With pagination, the pagination links and `meta.page` too, written
        // last so the handler's `meta` can't replace `page`. See
        // `JsonApi.JsonApiBehaviour.PaginationLinks`.
        const toCollectionTopLevel = (query: QueryParameters.DecodedAny, options: ToDocumentOptionsAny): Members => {
            if (strategy === undefined) return toTopLevel(options);
            const pagination = strategy.toPagination(query.page ?? strategy.defaultPage, options.pagination);
            return {
                links: {
                    ...toDocumentLinks(options.url),
                    ...Record.map(pagination.links, (page) => (page === null ? null : toLink(pagePath(options.url, page)))),
                },
                meta: { ...(hasMeta ? options.meta as object : {}), page: pagination.meta },
            };
        };

        return {
            toDocument: (model: unknown, query: QueryParameters.DecodedAny, options: ToDocumentOptionsAny) => {
                const { data, ...included } = toCompoundDocument(type, model === null ? [] : [model], query);
                return { data: data[0] ?? null, ...included, ...jsonapi, ...toTopLevel(options) };
            },
            toDocumentCollection: (models: Iterable<unknown>, query: QueryParameters.DecodedAny, options: ToDocumentOptionsAny) => ({
                ...toCompoundDocument(type, Arr.fromIterable(models), query),
                ...jsonapi,
                ...toCollectionTopLevel(query, options),
            }),
        };
    };

    return Object.setPrototypeOf(Record.map(definitions, toResourceSerializer), Proto);
};
