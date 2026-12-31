import * as Serializer from "effected-jsonapi/Serializer";
import { registry } from "./registry";

export const serializer = Serializer.make(registry, {
    resources: {
        user: {
            resource: { links: { self: ({ model }) => `/users/${model.id}` } },
            relationships: { posts: { links: { related: ({ model }) => `/users/${model.id}/posts` } } },
        },
        post: {
            resource: { links: { self: ({ model }) => `/posts/${model.id}` } },
            relationships: { author: { links: { related: ({ related }) => `/users/${related.id}` } } },
        },
    },
});
