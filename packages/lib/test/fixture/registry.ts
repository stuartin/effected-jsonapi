import { Schema } from "effect";
import * as Pagination from "effected-jsonapi/Pagination";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import * as Registry from "effected-jsonapi/Registry";

export const UserSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    email: Schema.String,
});

export const PostSchema = Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    authorId: Schema.String,
});

const options = { include: { depth: 2 }, fields: true, sort: true, filter: { depth: 2 } } as const;

/** `post`'s pagination strategy. `user` has `Pagination.defaultStrategy`. */
export const postStrategy = Pagination.CursorStrategy();

/**
 * The fixture's contract: `user` and `post`, related both ways. `user` also
 * has a `describedby` link, relationship `meta` on `posts`, `friends`, a
 * to-many to its own type, and `followers`, a relationship with `data: false`.
 * `post` has a required `author` and an optional `editor`. `user` pages by
 * number, `post` by cursor.
 */
export const registry = Registry.make({
    user: {
        model: UserSchema,
        queryParameters: QueryParameters.make({ ...options, page: true }),
        document: { links: { self: true, describedby: true } },
        resource: { links: { self: true } },
    },
    post: {
        model: PostSchema,
        queryParameters: QueryParameters.make({ ...options, page: { strategy: postStrategy } }),
        document: { links: { self: true } },
        resource: { links: { self: true } },
    },
}, { jsonapi: { version: "1.1" } }).relationships({
    user: (r) => ({
        posts: r.many("post", { links: { related: true }, meta: Schema.Struct({ count: Schema.Number }) }),
        friends: r.many("user"),
        followers: r.many("user", { data: false, links: { related: true } }),
    }),
    post: (r) => ({
        author: r.one("user", { required: true, links: { related: true } }),
        editor: r.one("user"),
    }),
});
