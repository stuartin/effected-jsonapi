/**
 * JSON:API query parameters: `include`, `fields`, `sort`, `filter` and `page`.
 *
 * See {@link JsonApi.JsonApiQueryInclude}, {@link JsonApi.JsonApiQueryFields},
 * {@link JsonApi.JsonApiQuerySort}, {@link JsonApi.JsonApiQueryFilter} and
 * {@link JsonApi.JsonApiQueryPage}.
 *
 * @since 0.1.0
 */
import { Record, Schema, SchemaGetter, Struct } from "effect";
import * as Definition from "./Definition";
import * as Path from "./internal/path";
import * as JsonApi from "./JsonApi";
import * as Pagination from "./Pagination";
import * as Relationship from "./Relationship";

// =============================================================================
// Options
// =============================================================================

// The `depth`s of `include` and `filter`: how many segments a path may have.
const depths = [1, 2, 3, 4] as const;

type Depth = typeof depths[number];

// The settings of a parameter that follows paths: `include` and `filter`.
interface DepthOptions {
    /** The longest path, in segments, from `1` to `4`. Defaults to `1`. */
    readonly depth?: Depth | undefined;
}

/**
 * `include`. `depth` is the longest relationship path, from `1` (the default)
 * to `4`, e.g. `2` for `posts.author`.
 *
 * @category options
 * @since 0.1.0
 */
export type IncludeOptions = true | DepthOptions;

/**
 * `fields[TYPE]`.
 *
 * @category options
 * @since 0.1.0
 */
export type FieldsOptions = true;

/**
 * `sort`.
 *
 * @category options
 * @since 0.1.0
 */
export type SortOptions = true;

/**
 * `filter[PATH]`. `depth` is the longest attribute path, from `1` (the
 * default) to `4`, e.g. `2` for `posts.title`.
 *
 * @category options
 * @since 0.1.0
 */
export type FilterOptions = true | DepthOptions;

/**
 * `page[MEMBER]`. Its members come from `strategy`,
 * {@link Pagination.defaultStrategy} when omitted.
 *
 * @category options
 * @since 0.1.0
 */
export type PageOptions = true | {
    /** The pagination strategy, e.g. {@link Pagination.CursorStrategy}. Defaults to {@link Pagination.defaultStrategy}. */
    readonly strategy?: Pagination.Strategy | undefined;
};

/**
 * The query parameters a resource accepts, by name. A parameter is accepted
 * when it is set: `true`, or its settings, e.g. `include: { depth: 2 }`.
 *
 * @category options
 * @since 0.1.0
 */
export interface Options {
    /**
     * Accepts `include`, when set to `true` or `{ depth }`: comma-separated
     * relationship paths, decoded into a tree, e.g. `posts.author` ->
     * `{ posts: { author: true } }`.
     *
     * See {@link JsonApi.JsonApiQueryInclude}.
     */
    readonly include?: IncludeOptions | undefined;
    /**
     * Accepts `fields[TYPE]`, when `true`: the comma-separated attributes and
     * relationships to return, for the resource and every type it can include.
     *
     * See {@link JsonApi.JsonApiQueryFields}.
     */
    readonly fields?: FieldsOptions | undefined;
    /**
     * Accepts `sort`, when `true`: comma-separated attributes of the resource,
     * descending when prefixed with `-`. Collections only.
     *
     * See {@link JsonApi.JsonApiQuerySort}.
     */
    readonly sort?: SortOptions | undefined;
    /**
     * Accepts `filter[PATH]`, when set to `true` or `{ depth }`: matches
     * resources whose attribute equals the value. Collections only.
     * Through a to-many relationship, any related resource may match. Decoded
     * nested by relationship, e.g. `filter[author.name]=Ada` ->
     * `{ author: { name: "Ada" } }`.
     *
     * See {@link JsonApi.JsonApiQueryFilter}.
     */
    readonly filter?: FilterOptions | undefined;
    /**
     * Accepts `page[MEMBER]`, when set to `true` or `{ strategy }`: the members
     * of the pagination strategy, e.g. `page[number]` and `page[size]`.
     * Collections only.
     *
     * See {@link JsonApi.JsonApiQueryPage}.
     */
    readonly page?: PageOptions | undefined;
}

// =============================================================================
// Models
// =============================================================================

/**
 * The query parameters schema of a resource: flat `family[member]` keys on the
 * wire, grouped by family once decoded.
 *
 * @category models
 * @since 0.1.0
 */
export interface QueryParametersSchema<D extends Definition.Definitions, T extends keyof D & string, O extends Options>
    extends Schema.Codec<Decoded<D, T, O>, Encoded<D, T, O>> { }

/**
 * A decoded `include` of any resource. See {@link Include}.
 *
 * @category models
 * @since 0.1.0
 */
export type IncludeAny = { readonly [name: string]: true | IncludeAny | undefined };

/**
 * A decoded `fields` of any resource: field names by type. See {@link Fields}.
 *
 * @category models
 * @since 0.1.0
 */
export type FieldsAny = { readonly [type: string]: ReadonlyArray<string> | undefined };

/**
 * The decoded query parameters of any resource, e.g. what a document is built
 * with, which only reads `include` and `fields`. See {@link Decoded}.
 *
 * @category models
 * @since 0.1.0
 */
export interface DecodedAny {
    readonly include?: IncludeAny | undefined;
    readonly fields?: FieldsAny | undefined;
    readonly sort?: JsonApi.JsonApiQuerySort<string>["Type"] | undefined;
    readonly filter?: { readonly [path: string]: unknown } | undefined;
    readonly page?: { readonly [member: string]: unknown } | undefined;
}

// =============================================================================
// Type-level utilities
// =============================================================================

/**
 * The options of {@link defaultOptions}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type DefaultOptions = typeof defaultOptions;

/**
 * The options that apply to a single-resource document: `include` and
 * `fields`. `sort`, `filter` and `page` only apply to collections.
 *
 * @category type-level
 * @since 0.1.0
 */
export type DocumentOptions<O extends Options> = Pick<O, Extract<keyof O, "include" | "fields">>;

/**
 * The decoded query parameters. Each is `undefined` when not sent.
 *
 * @remarks
 * Without `page`, serve the strategy's first page:
 * `query.page ?? strategy.defaultPage`, as the `Serializer` does for the
 * pagination links. See {@link Pagination.Strategy.defaultPage}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Decoded<D extends Definition.Definitions, T extends keyof D & string, O extends Options> = Struct.Simplify<
    & When<O["include"], { readonly include?: Include<D, T, DepthOf<O["include"]>> }>
    & When<O["fields"], { readonly fields?: Fields<D, T, DepthOf<O["include"]>> }>
    & When<O["sort"], { readonly sort?: Sort<D, T> }>
    & When<O["filter"], { readonly filter?: Filter<D, T, DepthOf<O["filter"]>> }>
    & When<O["page"], { readonly page?: Page<O["page"]> }>
>;

/**
 * The query parameters on the wire. Not simplified: that is too deep for
 * TypeScript in generic code.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Encoded<D extends Definition.Definitions, T extends keyof D & string, O extends Options> =
    & When<O["include"], { readonly include?: string }>
    & When<O["fields"], JsonApi.JsonApiQueryFamily<"fields", { readonly [U in FieldTypes<D, T, DepthOf<O["include"]>>]: string }>>
    & When<O["sort"], { readonly sort?: string }>
    & When<O["filter"], JsonApi.JsonApiQueryFamily<"filter", PathRecord<AttributePaths<D, T, DepthOf<O["filter"]>>, "Encoded">>>
    & When<O["page"], JsonApi.JsonApiQueryFamily<"page", StrategyOf<O["page"]>["Page"]["Encoded"]>>;

/**
 * A decoded `include`: the relationships of `T` to follow, up to `Depth` deep,
 * each `true`, or the relationships to follow from it, e.g. `posts.author` ->
 * `{ posts: { author: true } }`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Include<D extends Definition.Definitions, T extends keyof D, Depth extends number> = Depth extends 0 ? {} : {
    readonly [K in Relationship.DataNames<D[T]["relationships"]>]?:
        | true
        | (Prev[Depth] extends 0 ? never : Include<D, Relationship.Target<D, T, K>, Prev[Depth]>);
};

/**
 * A decoded `fields`: the attributes and relationships to return, for `T` and
 * the types it can include `Depth` deep.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Fields<D extends Definition.Definitions, T extends keyof D & string, Depth extends number> = {
    readonly [U in FieldTypes<D, T, Depth>]?: ReadonlyArray<(keyof Definition.Attributes<D[U]> | keyof D[U]["relationships"]) & string>;
};

/**
 * A decoded `sort`: attributes of `T`, in order, e.g. `-name` ->
 * `[{ field: "name", direction: "desc" }]`. See {@link JsonApi.JsonApiQuerySort}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Sort<D extends Definition.Definitions, T extends keyof D> = JsonApi.JsonApiQuerySort<keyof Definition.Attributes<D[T]> & string>["Type"];

/**
 * A decoded `filter`: attribute values, nested by relationship, up to `Depth`
 * segments, e.g. `filter[posts.title]=Hello` -> `{ posts: { title: "Hello" } }`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Filter<D extends Definition.Definitions, T extends keyof D, Depth extends number> = Depth extends 0 ? {} :
    & { readonly [A in keyof Definition.Attributes<D[T]>]?: Definition.Attributes<D[T]>[A]["Type"] }
    & (Prev[Depth] extends 0 ? {} : {
        readonly [K in keyof D[T]["relationships"]]?: Filter<D, Relationship.Target<D, T, K>, Prev[Depth]>;
    });

/**
 * A decoded `page`: the strategy's type, e.g. `{ number, size }`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Page<P extends PageOptions | undefined> = StrategyOf<P>["Page"]["Type"];

/**
 * The pagination strategy of options, or `undefined` when `page` is not set.
 * See {@link toPageStrategy}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type PageStrategy<O extends Options> = O["page"] extends true | object ? StrategyOf<O["page"]> : undefined;

/**
 * The relationship paths of a decoded `include`, as a client writes them,
 * e.g. `"author" | "author.posts"` for `{ author?: true | { posts?: true } }`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type IncludePath<I> = {
    readonly [K in keyof I & string]-?: [Subtree<I[K]>] extends [never] ? K : K | `${K}.${IncludePath<Subtree<I[K]>>}`;
}[keyof I & string];

/**
 * A decoded `include` with every segment of `P` required, e.g.
 * `"author.posts"` -> `{ author: { posts: true } }`. See {@link hasInclude}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type WithIncludePath<I, P extends string> = P extends `${infer K}.${infer Rest}`
    ? I & { readonly [_ in K]: WithIncludePath<Subtree<I[K & keyof I]>, Rest> }
    : I & { readonly [_ in P]: NonNullable<I[P & keyof I]> };

// The relationships to follow from an `include` node: none for `true`.
type Subtree<Node> = Exclude<NonNullable<Node>, true>;

// `Options`, narrowed to the object form of each option `O` sets: gives
// `make`'s options and their settings (`depth`, `strategy`) their hover docs.
type Documented<O> = {
    readonly [K in keyof Options]?: K extends keyof O ? O[K] extends object ? Extract<Options[K], object> : Options[K] : Options[K];
};

/**
 * Makes options unknown to {@link Options}, e.g. `depth` on `page`, a type
 * error.
 *
 * @remarks
 * Take `O & Strict<O>`, as {@link make} does.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Strict<O> = {
    readonly [K in keyof O]: K extends keyof Options
    ? O[K] extends object ? { readonly [P in Exclude<keyof O[K], keyof Extract<Options[K], object>>]: never } : unknown
    : never;
};

// `T` when the parameter is set.
type When<Option, T> = Option extends true | object ? T : {};

// The depth of `include` or `filter`: its `depth`, `1` when `true` or omitted,
// `0` when the parameter is not set.
type DepthOf<P> = P extends { readonly depth: infer D extends number } ? D : P extends true | object ? 1 : 0;

// The strategy of `PageOptions`: its `strategy`, `Pagination.defaultStrategy` otherwise.
type StrategyOf<P> = P extends { readonly strategy: infer S extends Pagination.Strategy } ? S : typeof Pagination.defaultStrategy;

// `Prev[D]` is `D - 1` for every `Depth`, from `depths`.
type Prev = [0, 0, ...typeof depths];

// The types with `fields[TYPE]`: `T`, and the types it can include `Depth` deep.
type FieldTypes<D extends Definition.Definitions, T extends keyof D & string, Depth extends number> = T | (Depth extends 0 ? never : {
    [K in Relationship.DataNames<D[T]["relationships"]>]: FieldTypes<D, Relationship.Target<D, T, K>, Prev[Depth]>;
}[Relationship.DataNames<D[T]["relationships"]>]);

// `[path, schema]` for each attribute of `T` and of related types, up to
// `Depth` segments, e.g. `posts.title`.
type AttributePaths<D extends Definition.Definitions, T extends keyof D, Depth extends number> =
    Depth extends 0 ? never :
    | { [A in keyof Definition.Attributes<D[T]> & string]: readonly [A, Definition.Attributes<D[T]>[A]] }[keyof Definition.Attributes<D[T]> & string]
    | {
        [K in keyof D[T]["relationships"] & string]: Prefixed<K, AttributePaths<D, Relationship.Target<D, T, K>, Prev[Depth]>>;
    }[keyof D[T]["relationships"] & string];

// `[path, S]` -> `[prefix.path, S]`
type Prefixed<P extends string, E> = E extends readonly [infer Path extends string, infer S] ? readonly [`${P}.${Path}`, S] : never;

// `[path, schema]` -> `{ readonly [path]?: schema[Side] }`
type PathRecord<Entries, Side extends "Type" | "Encoded"> = {
    readonly [E in Entries as E extends readonly [infer P extends string, any] ? P : never]?: E extends readonly [any, infer S extends Schema.Top] ? S[Side] : never;
};

// =============================================================================
// Constructors
// =============================================================================

const isDepth = Schema.is(Schema.Literals(depths));

// The depth of `include` or `filter`, as `DepthOf`: its `depth`, `1` when `true`
// or omitted, `0` when the parameter is not set.
const depthOf = (option: IncludeOptions | FilterOptions | undefined): number =>
    option === undefined ? 0 : option === true ? 1 : option.depth ?? 1;

/**
 * Creates the query parameter options of a resource, rejecting unknown options
 * at compile time.
 *
 * @throws If a `depth` is not between `1` and `4`.
 *
 * @example
 * ```ts
 * const UserQuery = QueryParameters.make({
 *   sort: true,
 *   filter: true,
 *   page: { strategy: Pagination.PageNumberStrategy({ defaultPageSize: 20, maxPageSize: 50 }) }
 * })
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const make = <const O extends Options>(options: O & Documented<O> & Strict<O>): O => {
    for (const name of ["include", "filter"] as const) {
        const option: IncludeOptions | FilterOptions | undefined = options[name];
        const depth = typeof option === "object" ? option.depth : undefined;
        if (depth !== undefined && !isDepth(depth)) {
            throw new Error(`Invalid JSON:API ${name} depth: ${depth}`);
        }
    }
    return options;
};

/**
 * The options used when none are given: `fields`, `sort`, `filter` and
 * `page` (with {@link Pagination.defaultStrategy}). `include` is off.
 *
 * @category constants
 * @since 0.1.0
 */
export const defaultOptions = make({
    fields: true,
    sort: true,
    filter: true,
    page: true,
});

// =============================================================================
// Utilities
// =============================================================================

/**
 * The pagination strategy of options: `page`'s `strategy`, or
 * {@link Pagination.defaultStrategy}. `undefined` when `page` is not set.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toPageStrategy = ({ page }: Options): Pagination.Strategy | undefined =>
    page ? (page === true ? undefined : page.strategy) ?? Pagination.defaultStrategy : undefined;

/**
 * Keeps the options that apply to a single-resource document: `include`
 * and `fields`.
 *
 * See {@link JsonApi.JsonApiQueryInclude} and {@link JsonApi.JsonApiQueryFields}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toDocumentOptions = <O extends Options>(options: O): DocumentOptions<O> => {
    const { include, fields } = options;
    return { include, fields } as DocumentOptions<O>;
};

// =============================================================================
// Schemas
// =============================================================================

// ["a.b", "c"] -> { a: { b: true }, c: true }: a path that goes on replaces a `true`.
const toIncludeTree = (paths: ReadonlyArray<string>): IncludeAny => {
    const tree: { [name: string]: true | IncludeAny } = {};
    for (const path of paths) {
        const names = path.split(".");
        const last = names.pop()!;
        const node = names.reduce<{ [name: string]: true | IncludeAny }>(
            (node, name) => (node[name] = typeof node[name] === "object" ? node[name] : {}) as { [name: string]: true | IncludeAny },
            tree,
        );
        node[last] ??= true;
    }
    return tree;
};

// "a.b,c" <-> { a: { b: true }, c: true }
const includeFromString = (paths: ReadonlyArray<string>) =>
    JsonApi.JsonApiQueryInclude(paths).pipe(Schema.decodeTo(Schema.Record(Schema.String, Schema.Unknown), {
        decode: SchemaGetter.transform(toIncludeTree),
        // `true`, or a relationship with nothing below it, ends a path.
        encode: SchemaGetter.transform((tree) =>
            Path.flatten(tree, (_, sub) => typeof sub !== "object" || sub === null || Record.isEmptyRecord(sub)).map(([path]) => path)),
    }));

// The paths through the resources of `definitions`, from `type`, up to
// `depth` segments.
const pathsOf = (definitions: Definition.Definitions) => {
    // `[path, target type]` for each relationship path; with `dataOnly`, only
    // through relationships whose linkage responses send, as `include` needs.
    const relationships = (type: string, depth: number, dataOnly = false): Array<readonly [string, string]> =>
        depth < 1 ? [] : Object.entries(definitions[type]!.relationships)
            .filter(([, r]) => !dataOnly || Relationship.hasData(r))
            .flatMap(([name, r]) => [
                [name, r.target] as const,
                ...relationships(r.target, depth - 1, dataOnly).map(([path, t]) => [`${name}.${path}`, t] as const),
            ]);
    // `[path, schema]` for each attribute path: the attributes of `type`, then
    // those of each type that a shorter relationship path reaches.
    const attributes = (type: string, depth: number): Array<readonly [string, Schema.Constraint]> =>
        depth < 1 ? [] : [["", type] as const, ...relationships(type, depth - 1).map(([path, t]) => [`${path}.`, t] as const)]
            .flatMap(([prefix, t]) => Object.entries(Definition.toAttributes(definitions[t]!))
                .map(([name, schema]) => [`${prefix}${name}`, schema] as const));
    return { relationships, attributes };
};

/**
 * Makes the query parameters schema of a resource. Used by `Resource`.
 *
 * @remarks
 * Only the parameters `options` enables are accepted; any other, or an
 * unknown `include` path, `sort` field or family member, fails to decode, which
 * `Middleware.ErrorDocument` renders as a `400` with `source.parameter`.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnknownQueryParameters},
 * {@link JsonApi.JsonApiBehaviour.UnsupportedInclude} and
 * {@link JsonApi.JsonApiBehaviour.UnsupportedSort}.
 *
 * @category schemas
 * @since 0.1.0
 */
export const toSchema = (definitions: Definition.Definitions, type: string, options: Options): Schema.Top => {
    const { include, fields, sort, filter } = options;
    const paths = pathsOf(definitions);
    // See `JsonApi.JsonApiBehaviour.UnsupportedInclude`.
    const included = paths.relationships(type, depthOf(include), true);
    const attributePaths = paths.attributes(type, depthOf(filter));

    // A parameter is either a single key (`sort`) or a family (`page[size]`).
    const params: Record<string, Schema.Top> = {};
    const families: Record<string, Schema.Struct<Schema.Struct.Fields>> = {};
    if (include) {
        params.include = includeFromString(included.map(([path]) => path))
            .annotate({ description: "Comma-separated relationship paths to include." });
    }
    if (fields) {
        const fieldsets: Record<string, ReadonlyArray<string>> = {};
        for (const t of new Set([type, ...included.map(([, t]) => t)])) {
            fieldsets[t] = Definition.toFieldNames(definitions[t]!);
        }
        families.fields = JsonApi.JsonApiQueryFields(fieldsets);
    }
    if (sort) {
        params.sort = JsonApi.JsonApiQuerySort(Definition.toAttributeNames(definitions[type]!))
            .annotate({ description: `Comma-separated ${type} attributes to sort by; prefix with \`-\` for descending.` });
    }
    if (filter) {
        const members: Record<string, Schema.Top> = {};
        for (const [path, schema] of attributePaths) {
            members[path] = Schema.optionalKey(schema as Schema.Top).annotateKey({
                description: `Only ${type} resources whose ${path} equals this value.`,
            });
        }
        families.filter = JsonApi.JsonApiQueryFilter(members);
    }
    const strategy = toPageStrategy(options);
    if (strategy) {
        families.page = strategy.Page;
    }

    const query = JsonApi.JsonApiQuery(params, families);
    if (!filter) return query;

    // The decoded query: as `query` decodes it, with `filter` nested by
    // relationship.
    const decoded: Record<string, Schema.Top> = {};
    for (const [name, schema] of Object.entries({ ...params, ...families })) {
        decoded[name] = Schema.optionalKey(Schema.toType(schema));
    }
    decoded.filter = Schema.optionalKey(Schema.Struct(toFilterFields(Path.nest(attributePaths))));
    const isAttributePath = new Set(attributePaths.map(([path]) => path));

    // Typed as `DecodedAny`: both schemas are built from `options`, and
    // `QueryParametersSchema` gives the real types.
    const from = query as unknown as Schema.Codec<DecodedAny, unknown>;
    const to = Schema.Struct(decoded) as unknown as Schema.Codec<DecodedAny, DecodedAny>;
    return from.pipe(Schema.decodeTo(to, {
        decode: SchemaGetter.transform((query: DecodedAny) => ({
            ...query,
            ...(query.filter !== undefined && {
                filter: Path.nest(Object.entries(query.filter).filter(([, value]) => value !== undefined)),
            }),
        })),
        encode: SchemaGetter.transform((query: DecodedAny) => ({
            ...query,
            // Stops at an attribute path, so an attribute whose value is an
            // object is kept whole.
            ...(query.filter !== undefined && {
                filter: Object.fromEntries(Path.flatten(query.filter, (path, value) =>
                    isAttributePath.has(path) || typeof value !== "object" || value === null)),
            }),
        })),
    }));
};

// The decoded `filter` fields, from the attribute schemas nested by
// relationship, e.g. `{ author: { name } }`.
const toFilterFields = (tree: Path.Tree): Schema.Struct.Fields =>
    Record.map(tree, (node) =>
        Schema.optionalKey(Schema.isSchema(node) ? Schema.toType(node) : Schema.Struct(toFilterFields(node as Path.Tree))));

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if `query` includes the relationship path `path`, e.g.
 * `"author.posts"`, which must be a path the resource accepts.
 *
 * @remarks
 * It narrows `query` so that every segment of `path` is included: a document
 * built inside the branch must then have each of those relationships loaded.
 *
 * See {@link JsonApi.JsonApiBehaviour.IncludedResources}.
 *
 * @example
 * ```ts
 * if (QueryParameters.hasInclude(query, "author")) {
 *   // `author` must be a full model, or `null`
 *   return serializer.post.toDocument({ ...post, author: loadUser(post.authorId) }, query, { url })
 * }
 * return serializer.post.toDocument(post, query, { url })
 * ```
 *
 * @category guards
 * @since 0.1.0
 */
export const hasInclude = <
    Q extends { readonly include?: IncludeAny | undefined },
    const P extends IncludePath<NonNullable<Q["include"]>>
>(query: Q, path: P): query is Q & { readonly include: WithIncludePath<NonNullable<Q["include"]>, P> } =>
    Path.get(query.include, path) !== undefined;
