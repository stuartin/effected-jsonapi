import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import { Api } from "./api";
import { data } from "./data";
import { serializer } from "./serializer";
import type { UserSchema } from "./registry";

// A user with `posts` loaded when `include` asks for them.
const withPosts = (user: typeof UserSchema.Type, query: QueryParameters.DecodedAny) =>
    QueryParameters.hasInclude(query, "posts")
        ? { ...user, posts: data.posts.filter((post) => post.authorId === user.id) }
        : user;

export const UsersHandlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.gen(function* () {
                    const user = data.users.find((user) => user.id === params.id);
                    if (user === undefined) return yield* new Errors.NotFound({ detail: `User "${params.id}" was not found.` });
                    return serializer.user.toDocument(withPosts(user, query), query, { url: request.url });
                }))
            .handle("list", ({ query, request }) =>
                Effect.sync(() => {
                    const { number, size } = query.page;
                    const users = data.users.slice((number - 1) * size, number * size).map((user) => withPosts(user, query));
                    return serializer.user.toDocumentCollection(users, query, {
                        url: request.url,
                        pagination: { total: data.users.length },
                    });
                }))
            .handle("create", ({ payload, query, request }) =>
                Effect.sync(() => {
                    const user = { id: String(data.users.length + 1), ...payload.data.attributes };
                    data.users.push(user);
                    return serializer.user.toDocument(withPosts(user, query), query, { url: request.url });
                })),
    ));
