import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Api } from "../api";
import { db } from "../database";
import { pagination } from "../resources";
import { serializer } from "../serializer";
import * as JsonApiError from "effected-jsonapi/Errors";
import * as QueryParameters from "effected-jsonapi/QueryParameters";

const notFound = (id: string) => new JsonApiError.NotFound({ detail: `User "${id}" was not found.` })

export const UsersHandlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    Effect.gen(function* () {
        return handlers
            .handle(
                "get",
                Effect.fn("users.get")(function* ({ params, query, request }) {
                    const include = {
                        posts: QueryParameters.hasInclude(query, "posts") && {
                            include: { author: QueryParameters.hasInclude(query, "posts.author") },
                        },
                    }
                    const user = db.query.users.findFirst({ where: { id: params.id }, include })
                    if (!user) return yield* notFound(params.id)

                    return serializer.user.toDocument(user, query, { url: request.url })
                }),
            )
            .handle(
                "list",
                Effect.fn("users.list")(function* ({ query, request }) {
                    const { number, size } = query.page ?? pagination.defaultPage
                    const include = {
                        posts: QueryParameters.hasInclude(query, "posts") && {
                            include: { author: QueryParameters.hasInclude(query, "posts.author") },
                        },
                    }
                    const users = db.query.users.findMany({ where: query.filter, limit: size, offset: (number - 1) * size, include })
                    return serializer.user.toDocumentCollection(users, query, { url: request.url, pagination: { total: db.query.users.count(query.filter) } })
                }),
            )
            .handle(
                "create",
                Effect.fn("users.create")(function* ({ payload, query, request }) {
                    const include = {
                        posts: QueryParameters.hasInclude(query, "posts") && {
                            include: { author: QueryParameters.hasInclude(query, "posts.author") },
                        },
                    }
                    const user = db.mutation.users.insert(payload.data.attributes).return({ include })

                    return serializer.user.toDocument(user, query, { url: request.url })
                }),
            )
            .handle(
                "update",
                Effect.fn("users.update")(function* ({ params, payload, query, request }) {
                    const include = {
                        posts: QueryParameters.hasInclude(query, "posts") && {
                            include: { author: QueryParameters.hasInclude(query, "posts.author") },
                        },
                    }
                    const [user] = db.mutation.users
                        .update({ where: { id: params.id }, set: payload.data.attributes ?? {} })
                        .return({ include })
                    if (!user) return yield* notFound(params.id)

                    return serializer.user.toDocument(user, query, { url: request.url })
                }),
            )
            .handle(
                "delete",
                Effect.fn("users.delete")(function* ({ params }) {
                    if (db.mutation.users.delete({ where: { id: params.id } }).length === 0) return yield* notFound(params.id)
                }),
            );
    }),
);

export const UsersLayer = Layer.provideMerge(
    UsersHandlers,
);
