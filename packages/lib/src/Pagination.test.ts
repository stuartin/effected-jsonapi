/**
 * The strategies' arithmetic and options: {@link Pagination.PageNumberStrategy},
 * {@link Pagination.CursorStrategy}, {@link Pagination.defaultStrategy} and
 * {@link Pagination.isStrategy}. The links a server sends are in the
 * conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Exit, Schema } from "effect";
import * as Pagination from "./Pagination";

const decodePage = (strategy: Pagination.Strategy, page: unknown) =>
    Schema.decodeUnknownExit(strategy.Page as unknown as Schema.Codec<unknown, unknown>)(page);

describe("Pagination.PageNumberStrategy", () => {
    const pages = Pagination.PageNumberStrategy();
    const page = (number: number | null, size = 2) => (number === null ? null : { number, size });

    it.each([
        // [number, size, total] -> [first, last, prev, next]
        [[1, 2, 0], [1, 1, null, null]],
        [[1, 2, 5], [1, 3, null, 2]],
        [[2, 2, 5], [1, 3, 1, 3]],
        [[3, 2, 5], [1, 3, 2, null]],
        [[3, 2, 6], [1, 3, 2, null]],
        // Past the last page, `prev` is the last page.
        [[9, 2, 5], [1, 3, 3, null]],
    ] as const)("links page %j to %j", ([number, size, total], [first, last, prev, next]) => {
        const { links } = pages.toPagination({ number, size }, { total });
        assert.deepStrictEqual(links, { first: page(first), last: page(last), prev: page(prev), next: page(next) });
    });

    it("sends the page numbers, size and total as meta", () => {
        assert.deepStrictEqual(pages.toPagination({ number: 2, size: 2 }, { total: 5 }).meta, {
            currPage: 2,
            nextPage: 3,
            pageSize: 2,
            prevPage: 1,
            total: 5,
        });
    });

    it("defaults to the first page of defaultPageSize", () => {
        assert.deepStrictEqual(Pagination.PageNumberStrategy({ defaultPageSize: 20 }).defaultPage, { number: 1, size: 20 });
    });

    it("accepts sizes from 1 to maxPageSize, and numbers from 1", () => {
        const strategy = Pagination.PageNumberStrategy({ defaultPageSize: 20, maxPageSize: 50 });
        assert.isTrue(Exit.isSuccess(decodePage(strategy, { number: 1, size: 1 })));
        assert.isTrue(Exit.isSuccess(decodePage(strategy, { number: 1, size: 50 })));
        assert.isTrue(Exit.isFailure(decodePage(strategy, { number: 1, size: 51 })));
        assert.isTrue(Exit.isFailure(decodePage(strategy, { number: 1, size: 0 })));
        assert.isTrue(Exit.isFailure(decodePage(strategy, { number: 0, size: 1 })));
        assert.isTrue(Exit.isFailure(decodePage(strategy, { number: 1.5, size: 1 })));
    });

    it.each([
        { defaultPageSize: 0 },
        { defaultPageSize: 20, maxPageSize: 10 },
        { maxPageSize: 0 },
        { defaultPageSize: 1.5 },
    ])("throws on %j", (options) => {
        assert.throws(() => Pagination.PageNumberStrategy(options), /Invalid JSON:API page size/);
    });
});

describe("Pagination.CursorStrategy", () => {
    const cursors = Pagination.CursorStrategy({ defaultPageSize: 5 });

    it("links to the pages beside this one, with no last page", () => {
        const { links } = cursors.toPagination({ cursor: "c2", size: 5 }, { next: "c3", prev: "c1" });
        assert.deepStrictEqual(links, {
            first: { cursor: undefined, size: 5 },
            last: null,
            prev: { cursor: "c1", size: 5 },
            next: { cursor: "c3", size: 5 },
        });
    });

    it("sends the cursors and size as meta, null on the first page", () => {
        assert.deepStrictEqual(cursors.toPagination({ size: 5 }, { next: "c2", prev: null }).meta, {
            currCursor: null,
            nextCursor: "c2",
            pageSize: 5,
            prevCursor: null,
        });
    });

    it("defaults to the first page, without a cursor", () => {
        assert.deepStrictEqual(cursors.defaultPage, { size: 5 });
    });
});

describe("Pagination.defaultStrategy", () => {
    it("pages by number, defaultPageSize at a time", () => {
        assert.deepStrictEqual(Pagination.defaultStrategy.defaultPage, { number: 1, size: Pagination.defaultPageSize });
    });
});

describe("Pagination.isStrategy", () => {
    it("is true for a strategy, false for a plain object", () => {
        assert.isTrue(Pagination.isStrategy(Pagination.CursorStrategy()));
        assert.isFalse(Pagination.isStrategy({ ...Pagination.CursorStrategy() }));
    });
});
