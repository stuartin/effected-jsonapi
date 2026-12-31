/**
 * The types {@link Serializer.make} and {@link Serializer.ResourceSerializer}
 * derive from a registry's shape, checked against the fixture registry.
 */
import { describe, expectTypeOf, it } from "vitest";
import { registry } from "../test/fixture/registry";
import { serializer } from "../test/fixture/serializer";
import type * as JsonApi from "./JsonApi";
import type * as Serializer from "./Serializer";

type D = typeof registry.definitions;
type UserOptions = Serializer.ResourceOptions<D, "user">;
type PostOptions = Serializer.ResourceOptions<D, "post">;

// The argument of a link or meta function.
type ArgsOf<F> = F extends (args: infer A) => unknown ? A : never;

const { user, post } = registry.resources;
const url = "/";
const ada = { id: "1", name: "Ada Lovelace", email: "ada@example.com" };
const notes = { id: "1", title: "Notes", authorId: "1" };

describe("Serializer.make", () => {
    it("takes an implementation for the registry's types only", () => {
        expectTypeOf<keyof Serializer.ResourcesOptions<D>>().toEqualTypeOf<"user" | "post">();
    });

    it("takes the document links a type declares, but self, which comes from the url", () => {
        expectTypeOf<UserOptions["document"]["links"]>().toEqualTypeOf<{ readonly describedby: JsonApi.JsonApiLink["Type"] }>();
        // `post` declares only `self`, so it takes no document links.
        expectTypeOf<keyof PostOptions>().toEqualTypeOf<"resource" | "relationships">();
    });

    it("takes link and meta functions only where the contract declares them", () => {
        expectTypeOf<keyof UserOptions["resource"]>().toEqualTypeOf<"links">();
        expectTypeOf<keyof UserOptions["relationships"]["posts"]>().toEqualTypeOf<"links" | "meta">();
        expectTypeOf<keyof PostOptions["relationships"]["author"]>().toEqualTypeOf<"links">();
        expectTypeOf<ReturnType<UserOptions["relationships"]["posts"]["meta"]>>().toEqualTypeOf<{ readonly count: number }>();
    });

    it("gives a resource's functions its model", () => {
        expectTypeOf<ArgsOf<UserOptions["resource"]["links"]["self"]>["model"]>().toExtend<typeof ada>();
    });

    it("gives a relationship's functions the owner and the related identifiers", () => {
        type Posts = ArgsOf<UserOptions["relationships"]["posts"]["links"]["related"]>;
        type Author = ArgsOf<PostOptions["relationships"]["author"]["links"]["related"]>;
        expectTypeOf<Posts["model"]>().toExtend<typeof ada>();
        // A to-many is an array; a required to-one is never `null`.
        expectTypeOf<Posts["related"]>().toExtend<ReadonlyArray<{ readonly id: string }>>();
        expectTypeOf<Author["related"]>().toExtend<{ readonly id: string }>();
        expectTypeOf<null>().not.toExtend<Author["related"]>();
    });

    it("gives a relationship with data: false the owner only", () => {
        expectTypeOf<ArgsOf<UserOptions["relationships"]["followers"]["links"]["related"]>>().toEqualTypeOf<Serializer.ResourceArgs<D, "user">>();
    });

    it("makes one ResourceSerializer per type", () => {
        expectTypeOf<keyof typeof serializer>().toEqualTypeOf<"user" | "post">();
        expectTypeOf(serializer.user).toEqualTypeOf<Serializer.ResourceSerializer<D, "user">>();
    });
});

describe("ResourceSerializer.toDocument", () => {
    it("returns the type's Document", () => {
        expectTypeOf(serializer.user.toDocument(ada, {}, { url })).toEqualTypeOf<typeof user.Document.Type>();
    });

    it("requires each relationship the query includes to be loaded", () => {
        serializer.user.toDocument({ ...ada, posts: [notes] }, { include: { posts: true } }, { url });
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: ada }] }, { include: { posts: { author: true } } }, { url });
        // @ts-expect-error `posts` isn't loaded.
        serializer.user.toDocument(ada, { include: { posts: true } }, { url });
        // @ts-expect-error each post's `author` isn't loaded.
        serializer.user.toDocument({ ...ada, posts: [notes] }, { include: { posts: { author: true } } }, { url });
    });

    it("never takes null for a required to-one", () => {
        serializer.post.toDocument({ ...notes, author: { id: "1" } }, {}, { url });
        // @ts-expect-error `author` is required.
        serializer.post.toDocument({ ...notes, author: null }, {}, { url });
    });

    it("takes a full model, or nothing, for a relationship a decoded query may include", () => {
        const query = {} as typeof user.QueryParameters.Type;
        serializer.user.toDocument(ada, query, { url });
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: ada }] }, query, { url });
        // @ts-expect-error an identifier isn't a full post.
        serializer.user.toDocument({ ...ada, posts: [{ id: "1" }] }, query, { url });
        // Beyond the include depth, `author.posts` takes identifiers.
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: { ...ada, posts: [{ id: "1" }] } }] }, query, { url });
    });

    it("takes identifiers for the relationships a literal include doesn't name", () => {
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: { id: "1" } }] }, { include: { posts: true } }, { url });
        // An identifier that isn't a fresh literal may have more members.
        const author = { id: "1", name: "Ada Lovelace" };
        serializer.post.toDocument({ ...notes, author }, {}, { url });
        // @ts-expect-error a fresh literal has only the id.
        serializer.post.toDocument({ ...notes, author: { id: "1", name: "Ada Lovelace" } }, {}, { url });
    });

    it("never takes null for a required to-one", () => {
        serializer.post.toDocument({ ...notes, author: { id: "1" } }, {}, { url });
        // @ts-expect-error `author` is required.
        serializer.post.toDocument({ ...notes, author: null }, {}, { url });
    });

    it("takes a full model, or nothing, for a relationship a decoded query may include", () => {
        const query = {} as typeof user.QueryParameters.Type;
        serializer.user.toDocument(ada, query, { url });
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: ada }] }, query, { url });
        // @ts-expect-error an identifier isn't a full post.
        serializer.user.toDocument({ ...ada, posts: [{ id: "1" }] }, query, { url });
        // Beyond the include depth, `author.posts` takes identifiers.
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: { ...ada, posts: [{ id: "1" }] } }] }, query, { url });
    });

    it("takes identifiers for the relationships a literal include doesn't name", () => {
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: { id: "1" } }] }, { include: { posts: {} } }, { url });
        // An identifier that isn't a fresh literal may have more members.
        const author = { id: "1", name: "Ada Lovelace" };
        serializer.post.toDocument({ ...notes, author }, {}, { url });
        // @ts-expect-error a fresh literal has only the id.
        serializer.post.toDocument({ ...notes, author: { id: "1", name: "Ada Lovelace" } }, {}, { url });
    });

    it("takes only the type's include paths and fields", () => {
        // @ts-expect-error `bogus` isn't a relationship.
        serializer.user.toDocument(ada, { include: { bogus: true } }, { url });
        // @ts-expect-error an include path ends in `true`.
        serializer.user.toDocument({ ...ada, posts: [notes] }, { include: { posts: 1 } }, { url });
        // @ts-expect-error `author` is as deep as `include` goes: only `true`.
        serializer.user.toDocument({ ...ada, posts: [{ ...notes, author: ada }] }, { include: { posts: { author: {} } } }, { url });
        // @ts-expect-error `bogus` isn't a field of `user`.
        serializer.user.toDocument(ada, { fields: { user: ["bogus"] } }, { url });
    });

    it("requires the request url", () => {
        // @ts-expect-error `url` is missing.
        serializer.user.toDocument(ada, {}, {});
    });
});

describe("ResourceSerializer.toDocumentCollection", () => {
    it("returns the type's DocumentCollection", () => {
        expectTypeOf(serializer.user.toDocumentCollection([ada], { page: { number: 1, size: 10 } }, { url, pagination: { total: 1 } }))
            .toEqualTypeOf<typeof user.DocumentCollection.Type>();
    });

    it("takes the pagination input of the type's strategy", () => {
        serializer.user.toDocumentCollection([ada], { page: { number: 1, size: 10 } }, { url, pagination: { total: 1 } });
        serializer.post.toDocumentCollection([notes], { page: { size: 10 } }, { url, pagination: { next: null, prev: null } });
        // @ts-expect-error `user` pages by number: it needs `total`.
        serializer.user.toDocumentCollection([ada], { page: { number: 1, size: 10 } }, { url, pagination: { next: null, prev: null } });
        // @ts-expect-error `post` pages by cursor: it needs `next` and `prev`.
        serializer.post.toDocumentCollection([notes], { page: { size: 10 } }, { url, pagination: { total: 1 } });
    });
});

