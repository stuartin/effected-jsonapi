/**
 * JSON:API pagination strategies: the members of the `page` query parameter
 * family, and the `page` members of the pagination links and the `meta.page`
 * of a page of a collection. Strategies are numbers only: the `Serializer`
 * builds the URLs.
 *
 * See {@link JsonApi.JsonApiQueryPage} and
 * {@link JsonApi.JsonApiBehaviour.PaginationLinks}.
 *
 * @since 0.1.0
 */
import { Effect, Predicate, Schema } from "effect";
import * as JsonApi from "./JsonApi";

const TypeId = "~jsonapi/Pagination/Strategy";

// =============================================================================
// Constants
// =============================================================================

/**
 * The page size when the client sends none.
 *
 * @category constants
 * @since 0.1.0
 */
export const defaultPageSize = 10;

/**
 * The largest page size a client may request.
 *
 * @category constants
 * @since 0.1.0
 */
export const defaultMaxPageSize = 100;

// =============================================================================
// Options
// =============================================================================

/**
 * The page size options of a strategy.
 *
 * @category options
 * @since 0.1.0
 */
export interface StrategyOptions {
    /** The page size when the client sends none. Defaults to {@link defaultPageSize}. */
    readonly defaultPageSize?: number | undefined;
    /** The largest page size a client may request. Defaults to {@link defaultMaxPageSize}. */
    readonly maxPageSize?: number | undefined;
}

// =============================================================================
// Models
// =============================================================================

/**
 * A pagination strategy: the `page` query parameter members, and the links and
 * `meta.page` of a page. Numbers only; the `Serializer` builds the URLs.
 *
 * @remarks
 * - `Page`: the `page` family members, e.g. `{ number, size }` for
 *   `page[number]` and `page[size]`.
 * - `Meta`: the schema of `meta.page`.
 * - `toPagination`: `Input` is what only the handler knows, e.g. the `total`
 *   number of resources.
 * - Only the built-in strategies are supported: {@link PageNumberStrategy}
 *   and {@link CursorStrategy}.
 *
 * @category models
 * @since 0.1.0
 */
export interface Strategy<Members extends Schema.Struct.Fields = Schema.Struct.Fields, Input = any, Meta extends Schema.Top = Schema.Top> {
    readonly Page: JsonApi.JsonApiQueryPage<Members>;
    /**
     * The page when the request sends no `page[...]` member, e.g.
     * `{ number: 1, size: 10 }`: `Page` with every member defaulted. A
     * resource's decoded query parameters use it then, so `query.page` is
     * always set.
     */
    readonly defaultPage: JsonApi.JsonApiQueryPage<Members>["Type"];
    readonly Meta: Meta;
    toPagination(
        page: JsonApi.JsonApiQueryPage<Members>["Type"],
        input: Input,
    ): Pagination<JsonApi.JsonApiQueryPage<Members>["Type"], Meta["Type"]>;
}

/**
 * What a strategy's `toPagination` gives for a page: the `Page` of each
 * {@link JsonApi.JsonApiPaginationLinks | pagination link}, and `meta.page`.
 *
 * @remarks
 * A link's `Page` is a value of the strategy's `Page` schema, e.g.
 * `{ number: 2, size: 20 }` for `page[number]=2&page[size]=20`, or `null` when
 * the link is unavailable. A member that is `undefined` is left out of the link.
 *
 * @category models
 * @since 0.1.0
 */
export interface Pagination<Page, Meta> {
    readonly links: { readonly [Name in JsonApi.JsonApiPaginationLinkName["Type"]]: Page | null };
    readonly meta: Meta;
}

/**
 * The input of {@link PageNumberStrategy}'s `toPagination`.
 *
 * @category models
 * @since 0.1.0
 */
export interface PageNumberInput {
    /** The number of resources in the whole collection, across every page. Gives the `last` link. */
    readonly total: number;
}

/**
 * The input of {@link CursorStrategy}'s `toPagination`.
 *
 * @category models
 * @since 0.1.0
 */
export interface CursorInput {
    /** The cursor of the next page, or `null` on the last page. */
    readonly next: string | null;
    /** The cursor of the previous page, or `null` on the first page. */
    readonly prev: string | null;
}

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is a {@link Strategy}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isStrategy = (u: unknown): u is Strategy => Predicate.hasProperty(u, TypeId);

// =============================================================================
// Strategies
// =============================================================================

// The page size: an integer from 1 to `maxPageSize`, and `defaultSize`, its
// default. Throws on invalid options.
interface Size {
    readonly size: Schema.Int;
    readonly defaultSize: number;
    readonly maxPageSize: number;
}

const toSize = (options: StrategyOptions | undefined): Size => {
    const { defaultPageSize: defaultSize = defaultPageSize, maxPageSize = defaultMaxPageSize } = options ?? {};
    const size = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: maxPageSize }));
    // `defaultSize` must itself be a valid `page[size]`, which needs `maxPageSize >= 1`.
    if (!Schema.is(Schema.Int)(maxPageSize) || !Schema.is(size)(defaultSize)) {
        throw new Error(`Invalid JSON:API page size: ${defaultSize} (max ${maxPageSize})`);
    }
    return { size, defaultSize, maxPageSize };
};

// `page[size]`, `defaultSize` when missing.
const sizeMember = ({ size, defaultSize, maxPageSize }: Size) =>
    size
        .annotate({ description: `The page size, up to ${maxPageSize}. Defaults to ${defaultSize}.` })
        .pipe(Schema.withDecodingDefaultKey(Effect.succeed(defaultSize)));

const Proto = { [TypeId]: TypeId };

// A strategy from its `Page`, `Meta` and `toPagination`. `defaultPage` is
// `Page` decoded from no members, so every member's default applies. The
// members of these strategies need no services, which the generic `Members`
// can't show.
const make = <Members extends Schema.Struct.Fields, Input, Meta extends Schema.Top>(
    Page: JsonApi.JsonApiQueryPage<Members>,
    Meta: Meta,
    toPagination: Strategy<Members, Input, Meta>["toPagination"],
): Strategy<Members, Input, Meta> => Object.setPrototypeOf({
    Page,
    defaultPage: Schema.decodeUnknownSync(Page as unknown as Schema.Codec<JsonApi.JsonApiQueryPage<Members>["Type"], unknown>)({}),
    Meta,
    toPagination,
}, Proto);

// A page number, from 1.
const pageNumber = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

const pageNumberMembers = (size: Size) => ({
    number: pageNumber
        .annotate({ description: "The page number, starting at 1." })
        .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
    size: sizeMember(size),
});

// The `meta.page` of a `PageNumberStrategy` collection.
const pageNumberMeta = ({ size }: Size) => Schema.Struct({
    currPage: pageNumber.annotate({ description: "The page number of this page." }),
    nextPage: Schema.NullOr(pageNumber).annotate({ description: "The next page number; `null` on the last page." }),
    pageSize: size.annotate({ description: "The page size." }),
    prevPage: Schema.NullOr(pageNumber).annotate({ description: "The previous page number; `null` on the first page." }),
    total: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({ description: "The number of resources in the collection." }),
}).annotate({ identifier: "pagination.PageNumberMeta", description: "The page of a page-based collection." });

/**
 * Page-based pagination: `page[number]`, from `1`, and `page[size]`, with
 * `meta.page`: `currPage`, `nextPage`, `pageSize`, `prevPage` and `total`.
 *
 * @remarks
 * There is always a `last` page: page 1 when `total` is 0. See
 * {@link JsonApi.JsonApiBehaviour.PaginationLinks}. `meta.page` is checked
 * when the document is encoded: page numbers from 1, `pageSize` from 1 to
 * `maxPageSize`, and `total` from 0.
 *
 * @throws If `defaultPageSize` is not between `1` and `maxPageSize`.
 *
 * @example
 * ```ts
 * const pages = Pagination.PageNumberStrategy({ defaultPageSize: 10, maxPageSize: 100 })
 * // ?page[number]=2&page[size]=20 -> { number: 2, size: 20 }
 *
 * pages.toPagination({ number: 1, size: 20 }, { total: 30 })
 * // links: { first: page 1, last: page 2, prev: null, next: page 2 }, meta: { currPage: 1, ... }
 * ```
 *
 * @category strategies
 * @since 0.1.0
 */
export const PageNumberStrategy = (
    options?: StrategyOptions,
): Strategy<ReturnType<typeof pageNumberMembers>, PageNumberInput, ReturnType<typeof pageNumberMeta>> => {
    const size = toSize(options);
    return make(JsonApi.JsonApiQueryPage(pageNumberMembers(size)), pageNumberMeta(size), ({ number, size }, { total }) => {
        const lastPage = Math.max(1, Math.ceil(total / size));
        const nextPage = number < lastPage ? number + 1 : null;
        const prevPage = number > 1 ? Math.min(number - 1, lastPage) : null;
        const page = (n: number | null) => (n === null ? null : { number: n, size });
        return {
            links: { first: page(1), last: page(lastPage), prev: page(prevPage), next: page(nextPage) },
            meta: { currPage: number, nextPage, pageSize: size, prevPage, total },
        };
    });
};

const cursorMembers = (size: Size) => ({
    cursor: Schema.optionalKey(
        Schema.String.annotate({ description: "The cursor from the previous page; missing for the first page." }),
    ),
    size: sizeMember(size),
});

// The `meta.page` of a `CursorStrategy` collection.
const cursorMeta = ({ size }: Size) => Schema.Struct({
    currCursor: Schema.NullOr(Schema.String).annotate({ description: "The cursor of this page; `null` on the first page." }),
    nextCursor: Schema.NullOr(Schema.String).annotate({ description: "The cursor of the next page; `null` on the last page." }),
    pageSize: size.annotate({ description: "The page size." }),
    prevCursor: Schema.NullOr(Schema.String).annotate({ description: "The cursor of the previous page; `null` on the first page." }),
}).annotate({ identifier: "pagination.CursorMeta", description: "The page of a cursor-based collection." });

/**
 * Cursor-based pagination: an opaque `page[cursor]`, missing for the first
 * page, and `page[size]`, with `meta.page`: `currCursor`, `nextCursor`,
 * `pageSize` and `prevCursor`.
 *
 * @remarks
 * `last` is always `null`, since a cursor can't jump to the end. See
 * {@link JsonApi.JsonApiBehaviour.PaginationLinks}. `meta.page` is checked
 * when the document is encoded: `pageSize` from 1 to `maxPageSize`.
 *
 * @throws If `defaultPageSize` is not between `1` and `maxPageSize`.
 *
 * @example
 * ```ts
 * const cursors = Pagination.CursorStrategy({ defaultPageSize: 10, maxPageSize: 100 })
 * // ?page[cursor]=abc&page[size]=20 -> { cursor: "abc", size: 20 }
 *
 * cursors.toPagination({ cursor: "abc", size: 20 }, { next: "c2", prev: null })
 * ```
 *
 * @category strategies
 * @since 0.1.0
 */
export const CursorStrategy = (
    options?: StrategyOptions,
): Strategy<ReturnType<typeof cursorMembers>, CursorInput, ReturnType<typeof cursorMeta>> => {
    const size = toSize(options);
    return make(JsonApi.JsonApiQueryPage(cursorMembers(size)), cursorMeta(size), ({ cursor, size }, { next, prev }) => {
        const page = (c: string | null) => (c === null ? null : { cursor: c, size });
        return {
            links: { first: { cursor: undefined, size }, last: null, prev: page(prev), next: page(next) },
            meta: { currCursor: cursor ?? null, nextCursor: next, pageSize: size, prevCursor: prev },
        };
    });
};

/**
 * The strategy used when none is given: {@link PageNumberStrategy} with the
 * default sizes.
 *
 * @category strategies
 * @since 0.1.0
 */
export const defaultStrategy = PageNumberStrategy();
