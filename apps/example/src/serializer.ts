import * as Serializer from "effected-jsonapi/Serializer";
import { apiRegistry } from "./resources"

/** The implementation of the contract: the value of each link and meta it declares. */
export const serializer = Serializer.make(apiRegistry, {
    resources: {
        user: {
            resource: { links: { self: ({ model }) => `/users/${model.id}` } },
            relationships: {
                posts: {
                    links: { related: ({ model }) => `/posts?filter[authorId]=${model.id}` },
                    meta: ({ related }) => ({ count: related.length }),
                },
            },
        },
        post: {
            resource: { links: { self: ({ model }) => `/posts/${model.id}` } },
            relationships: {
                author: { links: { related: ({ related }) => `/users/${related.id}` } },
            },
        },
    },
})
