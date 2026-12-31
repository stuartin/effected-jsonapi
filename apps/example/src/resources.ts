import { Schema } from "effect"
import * as Pagination from "effected-jsonapi/Pagination";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import * as Registry from "effected-jsonapi/Registry";
import { PostSchema } from "./posts/posts-schema"
import { UserSchema } from "./users/users-schema"

export const pagination = Pagination.PageNumberStrategy({ defaultPageSize: 10, maxPageSize: 100 })

const queryParameters = QueryParameters.make({
    include: { depth: 2 },
    fields: true,
    sort: true,
    filter: { depth: 2 },
    page: { strategy: pagination },
})

/** The contract: schemas only. The values of its links and meta are in `serializer.ts`. */
export const apiRegistry = Registry.make({
    user: {
        model: UserSchema,
        queryParameters,
        document: { links: { self: true } },
        resource: { links: { self: true } },
    },
    post: {
        model: PostSchema,
        queryParameters,
        document: { links: { self: true } },
        resource: { links: { self: true } },
    },
}, {
    jsonapi: {
        version: "1.1"
    }
}).relationships({
    user: (r) => ({
        posts: r.many("post", { links: { related: true }, meta: Schema.Struct({ count: Schema.Number }) }),
    }),
    post: (r) => ({ author: r.one("user", { required: true, links: { related: true } }) }),
})
