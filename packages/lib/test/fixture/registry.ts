import { Schema } from "effect";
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

const queryParameters = QueryParameters.make({
    include: { depth: 2 },
    fields: true,
    sort: true,
    filter: { depth: 2 },
    page: true,
});

/**
 * The fixture's contract: `user` and `post`, related both ways. `user` also
 * has a `describedby` link, relationship `meta` on `posts`, and `followers`,
 * a relationship with `data: false`.
 */
export const registry = Registry.make({
    user: {
        model: UserSchema,
        queryParameters,
        document: { links: { self: true, describedby: true } },
        resource: { links: { self: true } },
    },
    post: {
        model: PostSchema,
        queryParameters,
        document: { links: { self: true } },
        resource: { links: { self: true } },
    },
}, { jsonapi: { version: "1.1" } }).relationships({
    user: (r) => ({
        posts: r.many("post", { links: { related: true }, meta: Schema.Struct({ count: Schema.Number }) }),
        followers: r.many("user", { data: false, links: { related: true } }),
    }),
    post: (r) => ({ author: r.one("user", { required: true, links: { related: true } }) }),
});
