import * as Serializer from "effected-jsonapi/Serializer";
import { registry } from "./registry";

export const serializer = Serializer.make(registry, {
    resources: {
        user: {
            document: { links: { describedby: { href: "/openapi.json", type: "application/vnd.oai.openapi+json" } } },
            resource: { links: { self: ({ model }) => `/users/${model.id}` } },
            relationships: {
                posts: {
                    links: { related: ({ model }) => `/users/${model.id}/posts` },
                    meta: ({ related }) => ({ count: related.length }),
                },
                // `null` for user 3, to show an unavailable link.
                followers: { links: { related: ({ model }) => (model.id === "3" ? null : `/users/${model.id}/followers`) } },
            },
        },
        post: {
            resource: { links: { self: ({ model }) => `/posts/${model.id}` } },
            // From the owner, not the related user: see `JsonApiBehaviour.RelatedLinks`.
            relationships: { author: { links: { related: ({ model }) => `/posts/${model.id}/author` } } },
        },
    },
});
