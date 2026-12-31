/**
 * JSON:API relationships: to-one and to-many links between resource types.
 *
 * See {@link JsonApi.JsonApiRelationship}.
 *
 * @since 0.1.0
 */
import { Predicate, Schema } from "effect";
import type * as Definition from "./Definition";
import type * as JsonApi from "./JsonApi";

const TypeId = "~jsonapi/Relationship";

// =============================================================================
// Options
// =============================================================================

/**
 * The `links` and `meta` a relationship object declares, e.g.
 * `{ links: { related: true }, meta: Schema.Struct({ count: Schema.Number }) }`,
 * and whether responses send its `data`. The values come from the `Serializer`.
 *
 * See {@link JsonApi.JsonApiRelationship}.
 *
 * @category options
 * @since 0.1.0
 */
export interface Options extends Definition.ObjectOptions<JsonApi.JsonApiRelationshipLinkName["Type"]> {
    /**
     * Set to `false` to leave the resource linkage out of responses: the
     * relationship object has only its `links` and `meta`, e.g. a large to-many
     * fetched through its `related` link.
     *
     * @remarks
     * Defaults to `true`. With `false`, it must declare `links` or `meta` (see
     * {@link JsonApi.JsonApiBehaviour.RelationshipObjectMembers}), `include`
     * can't name it, and models needn't hold it. Requests still set it with `data`.
     */
    readonly data?: boolean | undefined;
}

/**
 * The options of a to-one relationship: {@link Options}, and `required`.
 *
 * @category options
 * @since 0.1.0
 */
export interface OneOptions extends Options {
    /**
     * A to-one that is never empty: it must be sent when creating a resource,
     * an update can't remove it, and its linkage is never `null`.
     *
     * @remarks Defaults to `false`. A to-many has no `required`: its linkage is an array, never `null`.
     */
    readonly required?: boolean | undefined;
}

// =============================================================================
// Models
// =============================================================================

/**
 * A to-one relationship.
 *
 * @category models
 * @since 0.1.0
 */
export interface ToOne<Target extends string = string, O extends OneOptions = {}> {
    readonly _tag: "ToOne";
    readonly target: Target;
    readonly options: O;
}

/**
 * A to-many relationship.
 *
 * @category models
 * @since 0.1.0
 */
export interface ToMany<Target extends string = string, O extends Options = {}> {
    readonly _tag: "ToMany";
    readonly target: Target;
    readonly options: O;
}

/**
 * A to-one or to-many relationship to `Target`.
 *
 * @category models
 * @since 0.1.0
 */
export type Relationship<Target extends string = string> = ToOne<Target, OneOptions> | ToMany<Target, Options>;

/**
 * Named relationships of a resource.
 *
 * @category models
 * @since 0.1.0
 */
export type Relationships = { readonly [name: string]: Relationship };

/**
 * The {@link one} and {@link many} constructors, narrowed to the registered
 * types, `Targets`: the `r` of `Registry`'s `relationships`.
 *
 * @category models
 * @since 0.1.0
 */
export interface Builder<Targets extends string> {
    // Overloads, not an optional `options` with a `= {}` default: editors
    // complete an options object from the default, which offers nothing.
    readonly one: {
        /** Declares a to-one relationship to `target`, e.g. `r.one("user")`. */
        <const Target extends Targets>(
            /** The resource type it points to, e.g. `"user"`. */
            target: Target,
        ): ToOne<Target>;
        /** Declares a to-one relationship to `target`, e.g. `r.one("user", { required: true })`. */
        <const Target extends Targets, const O extends OneOptions>(
            /** The resource type it points to, e.g. `"user"`. */
            target: Target,
            /** The relationship object's `links` and `meta`, `data: false` to leave its linkage out of responses, and `required` for a to-one that is never empty: see {@link OneOptions}. */
            options: O & OneOptions & StrictOneOptions<O>,
        ): ToOne<Target, O>;
    };
    readonly many: {
        /** Declares a to-many relationship to `target`, e.g. `r.many("post")`. */
        <const Target extends Targets>(
            /** The resource type it points to, e.g. `"user"`. */
            target: Target,
        ): ToMany<Target>;
        /** Declares a to-many relationship to `target`, e.g. `r.many("post", { links: { related: true } })`. */
        <const Target extends Targets, const O extends Options>(
            /** The resource type it points to, e.g. `"user"`. */
            target: Target,
            /** The relationship object's `links` and `meta`, and `data: false` to leave its linkage out of responses: see {@link Options}. */
            options: O & Options & StrictOptions<O>,
        ): ToMany<Target, O>;
    };
}

// Makes a link name other than `self` and `related` a type error.
type StrictOptions<O> = Definition.StrictObjectOptions<Omit<O, "data">, JsonApi.JsonApiRelationshipLinkName["Type"]>;

// `StrictOptions`, with `required` allowed too.
type StrictOneOptions<O> = StrictOptions<Omit<O, "required">>;

// =============================================================================
// Type-level utilities
// =============================================================================

/**
 * The type that relationship `K` of type `T` points to, e.g. `"user"` for
 * `post`'s `author: ToOne<"user">`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Target<
    D extends Definition.Definitions,
    T extends keyof D,
    K extends keyof D[T]["relationships"]
> = D[T]["relationships"][K] extends Relationship<infer U extends keyof D & string> ? U : never;

/**
 * Whether relationship `R` is a required to-one: see {@link OneOptions}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type IsRequired<R> = R extends ToOne<string, { readonly required: true }> ? true : false;

/**
 * Whether responses send the linkage of relationship `R`: `false` only when
 * it sets `data: false`. See {@link Options}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type HasData<R> = R extends { readonly options: { readonly data: false } } ? false : true;

/**
 * The names of the relationships whose linkage responses send, and so that
 * `include` can name: all but those with `data: false`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type DataNames<Rs> = { [K in keyof Rs]: HasData<Rs[K]> extends true ? K : never }[keyof Rs];

/**
 * The linkage schema of relationship `R`, from the `Identifier` schema of its
 * target: an array for a to-many; for a to-one, the identifier, or `null`
 * too unless `R` is required. See {@link toLinkage}.
 *
 * See {@link JsonApi.JsonApiRelationship}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Linkage<R, Identifier extends Schema.Top> =
    R extends ToMany ? Schema.$Array<Identifier>
    : IsRequired<R> extends true ? Identifier
    : Schema.NullOr<Identifier>;

/**
 * What relationship `R` holds of `A`, by the same rule as {@link Linkage}:
 * `ReadonlyArray<A>` for a to-many; for a to-one, `A`, or `null` too unless
 * `R` is required.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Related<R, A> =
    R extends ToMany ? ReadonlyArray<A>
    : IsRequired<R> extends true ? A
    : A | null;

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is a {@link Relationship}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isRelationship = (u: unknown): u is Relationship => Predicate.hasProperty(u, TypeId);

/**
 * Returns `true` if the relationship is a {@link ToOne}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isToOne = <Target extends string>(self: Relationship<Target>): self is ToOne<Target, OneOptions> => self._tag === "ToOne";

/**
 * Returns `true` if the relationship is a {@link ToMany}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isToMany = <Target extends string>(self: Relationship<Target>): self is ToMany<Target, Options> => self._tag === "ToMany";

/**
 * Returns `true` if the relationship is a required {@link ToOne}: see
 * {@link OneOptions}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isRequired = <Target extends string>(self: Relationship<Target>): boolean =>
    isToOne(self) && self.options.required === true;

/**
 * Returns `true` if responses send the relationship's linkage: unless it sets
 * `data: false`. See {@link HasData}.
 *
 * @category guards
 * @since 0.1.0
 */
export const hasData = <Target extends string>(self: Relationship<Target>): boolean => self.options.data !== false;

// =============================================================================
// Utilities
// =============================================================================

/**
 * The linkage schema of a relationship, from the `identifier` schema of its
 * target. See {@link Linkage}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toLinkage = <R extends Relationship, Identifier extends Schema.Top>(self: R, identifier: Identifier): Linkage<R, Identifier> =>
    // The guards narrow `self`, not `R`, so the branch can't select `Linkage`.
    (isToMany(self) ? Schema.Array(identifier) : isRequired(self) ? identifier : Schema.NullOr(identifier)) as Linkage<R, Identifier>;

// =============================================================================
// Constructors
// =============================================================================

const Proto = { [TypeId]: TypeId };

/**
 * Creates a {@link ToOne} relationship to `target`, with the `links` and
 * `meta` its relationship object declares, and whether it is `required`: see
 * {@link OneOptions}.
 *
 * @example
 * ```ts
 * Relationship.one("user", { required: true, links: { related: true } })
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const one: Builder<string>["one"] = (target: string, options?: OneOptions) =>
    Object.setPrototypeOf({ _tag: "ToOne", target, options: options ?? {} }, Proto);

/**
 * Creates a {@link ToMany} relationship to `target`, with the `links` and
 * `meta` its relationship object declares.
 *
 * @example
 * ```ts
 * Relationship.many("post", { meta: Schema.Struct({ count: Schema.Number }) })
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const many: Builder<string>["many"] = (target: string, options?: Options) =>
    Object.setPrototypeOf({ _tag: "ToMany", target, options: options ?? {} }, Proto);

/**
 * The {@link Builder} of any types: {@link one} and {@link many}. `Registry`
 * passes it to `relationships`, typed to the registered types.
 *
 * @category constructors
 * @since 0.1.0
 */
export const builder: Builder<string> = { one, many };
