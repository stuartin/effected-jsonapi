import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Api } from "../api";
import { db } from "../database";
import { pagination } from "../resources";
import { serializer } from "../serializer";
import * as JsonApiError from "effected-jsonapi/Errors";
import * as QueryParameters from "effected-jsonapi/QueryParameters";

const notFound = (id: string) => new JsonApiError.NotFound({ detail: `Post "${id}" was not found.` })

export const PostsHandlers = HttpApiBuilder.group(Api, "posts", (handlers) =>
    Effect.gen(function* () {
        return handlers
            .handle(
                "get",
                Effect.fn("posts.get")(function* ({ params, query, request }) {
                    const include = {
                        author: QueryParameters.hasInclude(query, "author") && {
                            include: { posts: QueryParameters.hasInclude(query, "author.posts") },
                        },
                    }
                    const post = db.query.posts.findFirst({ where: { id: params.id }, include })
                    if (!post) return yield* notFound(params.id)

                    return serializer.post.toDocument(post, query, { url: request.url })
                }),
            )
            .handle(
                "list",
                Effect.fn("posts.list")(function* ({ query, request }) {
                    const { number, size } = query.page ?? pagination.defaultPage
                    const include = {
                        author: QueryParameters.hasInclude(query, "author") && {
                            include: { posts: QueryParameters.hasInclude(query, "author.posts") },
                        },
                    }
                    const posts = db.query.posts.findMany({ where: query.filter, limit: size, offset: (number - 1) * size, include })
                    return serializer.post.toDocumentCollection(posts, query, { url: request.url, pagination: { total: db.query.posts.count(query.filter) } })
                }),
            )
            .handle(
                "create",
                Effect.fn("posts.create")(function* ({ payload, query, request }) {
                    const include = {
                        author: QueryParameters.hasInclude(query, "author") && {
                            include: { posts: QueryParameters.hasInclude(query, "author.posts") },
                        },
                    }
                    const { attributes, relationships } = payload.data
                    // `author` is required, so the relationship sets `authorId`.
                    const post = db.mutation.posts
                        .insert({ ...attributes, authorId: relationships.author.data.id })
                        .return({ include })

                    return serializer.post.toDocument(post, query, { url: request.url })
                }),
            )
            .handle(
                "update",
                Effect.fn("posts.update")(function* ({ params, payload, query, request }) {
                    const include = {
                        author: QueryParameters.hasInclude(query, "author") && {
                            include: { posts: QueryParameters.hasInclude(query, "author.posts") },
                        },
                    }
                    const { attributes, relationships } = payload.data
                    // Not sent: unchanged. A required `author` can't be removed.
                    const [post] = db.mutation.posts
                        .update({ where: { id: params.id }, set: { ...attributes, authorId: relationships?.author?.data.id ?? attributes?.authorId } })
                        .return({ include })
                    if (!post) return yield* notFound(params.id)

                    return serializer.post.toDocument(post, query, { url: request.url })
                }),
            )
            .handle(
                "delete",
                Effect.fn("posts.delete")(function* ({ params }) {
                    if (db.mutation.posts.delete({ where: { id: params.id } }).length === 0) return yield* notFound(params.id)
                }),
            );
    }),
);

export const PostsLayer = Layer.provideMerge(
    PostsHandlers,
);
