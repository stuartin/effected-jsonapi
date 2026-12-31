/**
 * The types {@link QueryParameters.make} checks, the decoded and encoded
 * query types, and {@link QueryParameters.hasInclude}'s narrowing, checked
 * against the fixture registry.
 */
import { Schema } from "effect";
import { describe, expectTypeOf, it } from "vitest";
import { registry } from "../test/fixture/registry";
import { serializer } from "../test/fixture/serializer";
import * as Pagination from "./Pagination";
import * as QueryParameters from "./QueryParameters";
import * as Registry from "./Registry";
import * as Serializer from "./Serializer";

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
    it("has only the parameters the options set, each optional", () => {
        expectTypeOf<keyof QueryParameters.Decoded<D, "user", {}>>().toEqualTypeOf<never>();
        expectTypeOf<keyof QueryParameters.Decoded<D, "user", { sort: true; page: true }>>().toEqualTypeOf<"sort" | "page">();
        expectTypeOf<QueryParameters.Decoded<D, "user", { page: true }>["page"]>()
            .toEqualTypeOf<typeof Pagination.defaultStrategy.Page.Type | undefined>();
    });

    it("follows data relationships up to depth in include", () => {
        // Not `followers`, which has `data: false`.
        expectTypeOf<QueryParameters.IncludePath<QueryParameters.Include<D, "user", 1>>>().toEqualTypeOf<"posts" | "friends">();
        expectTypeOf<QueryParameters.IncludePath<QueryParameters.Include<D, "user", 2>>>()
            .toEqualTypeOf<"posts" | "posts.author" | "posts.editor" | "friends" | "friends.posts" | "friends.friends">();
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

describe("QueryParameters.hasInclude", () => {
    const query = {} as typeof registry.resources.post.QueryParameters.Type;
    const ada = { id: "1", name: "Ada Lovelace", email: "ada@example.com" };
    const notes = { id: "1", title: "Notes", authorId: "1" };
    const url = "/";

    it("takes only the type's include paths", () => {
        QueryParameters.hasInclude(query, "author.posts");
        // @ts-expect-error `posts` isn't a relationship of `post`.
        QueryParameters.hasInclude(query, "posts");
    });

    it("requires each segment of the path to be loaded inside the branch, and nothing in the other", () => {
        if (QueryParameters.hasInclude(query, "author")) {
            serializer.post.toDocument({ ...notes, author: ada }, query, { url });
            // @ts-expect-error `author` isn't loaded.
            serializer.post.toDocument(notes, query, { url });
        } else {
            serializer.post.toDocument(notes, query, { url });
        }
        if (QueryParameters.hasInclude(query, "author.posts")) {
            serializer.post.toDocument({ ...notes, author: { ...ada, posts: [notes] } }, query, { url });
            // @ts-expect-error `author.posts` isn't loaded.
            serializer.post.toDocument({ ...notes, author: ada }, query, { url });
        }
    });

    it("follows a cyclic registry to depth 4", () => {
        const Model = Schema.Struct({ id: Schema.String });
        const cyclic = Registry.make({
            user: { model: Model, queryParameters: QueryParameters.make({ include: { depth: 4 } }) },
            post: { model: Model },
            comment: { model: Model },
        }).relationships({
            user: (r) => ({ posts: r.many("post"), friends: r.many("user") }),
            post: (r) => ({ author: r.one("user"), comments: r.many("comment") }),
            comment: (r) => ({ author: r.one("user"), post: r.one("post") }),
        });
        type Path = QueryParameters.IncludePath<QueryParameters.Include<typeof cyclic.definitions, "user", 4>>;
        expectTypeOf<"posts.comments.author.friends">().toExtend<Path>();
        expectTypeOf<"posts.comments.author.friends.posts">().not.toExtend<Path>();

        const users = Serializer.make(cyclic, { resources: {} }).user;
        const deep = {} as typeof cyclic.resources.user.QueryParameters.Type;
        if (QueryParameters.hasInclude(deep, "posts.comments.author.friends")) {
            // Beyond depth 4, `friends.posts` takes identifiers.
            const friend = { id: "4", posts: [{ id: "5" }] };
            users.toDocument({ id: "1", posts: [{ id: "2", comments: [{ id: "3", author: { id: "1", friends: [friend] } }] }] }, deep, { url });
            // @ts-expect-error `friends` isn't loaded.
            users.toDocument({ id: "1", posts: [{ id: "2", comments: [{ id: "3", author: { id: "1" } }] }] }, deep, { url });
        }
    });
});
