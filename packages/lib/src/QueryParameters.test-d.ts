/**
 * The types {@link QueryParameters.make} checks and the decoded and encoded
 * query types, checked against the fixture registry.
 */
import { describe, expectTypeOf, it } from "vitest";
import { registry } from "../test/fixture/registry";
import * as Pagination from "./Pagination";
import * as QueryParameters from "./QueryParameters";

type D = typeof registry.definitions;

describe("QueryParameters.make", () => {
    it("rejects options it doesn't know", () => {
        QueryParameters.make({ include: { depth: 2 }, page: { strategy: Pagination.CursorStrategy() } });
        // @ts-expect-error: `page` has no `depth`
        QueryParameters.make({ page: { depth: 2 } });
        // @ts-expect-error: no such parameter
        QueryParameters.make({ bogus: true });
    });
});

describe("QueryParameters.Decoded", () => {
    it("has only the parameters the options set, page always set", () => {
        expectTypeOf<keyof QueryParameters.Decoded<D, "user", {}>>().toEqualTypeOf<never>();
        expectTypeOf<keyof QueryParameters.Decoded<D, "user", { sort: true; page: true }>>().toEqualTypeOf<"sort" | "page">();
        expectTypeOf<QueryParameters.Decoded<D, "user", { page: true }>["page"]>()
            .toEqualTypeOf<typeof Pagination.defaultStrategy.Page.Type>();
    });

    it("follows data relationships up to depth in include", () => {
        expectTypeOf<QueryParameters.IncludePath<QueryParameters.Include<D, "user", 1>>>().toEqualTypeOf<"posts">();
        expectTypeOf<QueryParameters.IncludePath<QueryParameters.Include<D, "user", 2>>>().toEqualTypeOf<"posts" | "posts.author">();
    });

    it("has fields for the type, and for each type it can include", () => {
        expectTypeOf<keyof NonNullable<QueryParameters.Decoded<D, "post", { fields: true }>["fields"]>>().toEqualTypeOf<"post">();
        expectTypeOf<keyof NonNullable<QueryParameters.Decoded<D, "post", { include: true; fields: true }>["fields"]>>()
            .toEqualTypeOf<"post" | "user">();
    });

    it("sorts by attributes only", () => {
        expectTypeOf<QueryParameters.Sort<D, "user">[number]["field"]>().toEqualTypeOf<"name" | "email">();
    });
});

describe("QueryParameters.Encoded", () => {
    it("has the wire keys of the parameters the options set", () => {
        type Encoded = QueryParameters.Encoded<D, "post", { include: true; fields: true; filter: true }>;
        expectTypeOf<keyof Encoded>().toEqualTypeOf<"include" | "fields[post]" | "fields[user]" | "filter[title]" | "filter[authorId]">();
    });
});
