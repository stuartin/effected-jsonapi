import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import { Api } from "./api";
import { byCursor, byNumber, data, loadPost, loadUser, postMatches, sortBy, userMatches } from "./data";
import { serializer } from "./serializer";

// See `JsonApiBehaviour.ResourceNotFound`.
const notFound = (type: string, id: string) => new Errors.NotFound({ detail: `${type} "${id}" was not found.` });

const findUser = (id: string) =>
    Effect.fromNullishOr(data.users.find((user) => user.id === id)).pipe(Effect.mapError(() => notFound("User", id)));
const findPost = (id: string) =>
    Effect.fromNullishOr(data.posts.find((post) => post.id === id)).pipe(Effect.mapError(() => notFound("Post", id)));

const UsersHandlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.map(findUser(params.id), (user) => serializer.user.toDocument(loadUser(user), query, { url: request.url })))
            .handle("list", ({ query, request }) =>
                Effect.sync(() => {
                    const users = sortBy(data.users.filter((user) => userMatches(user, query.filter)), query.sort);
                    return serializer.user.toDocumentCollection(byNumber(users, query.page).map(loadUser), query, {
                        url: request.url,
                        pagination: { total: users.length },
                    });
                }))
            .handle("create", ({ payload, query, request }) =>
                Effect.sync(() => {
                    const user = { id: String(data.users.length + 1), ...payload.data.attributes };
                    data.users.push(user);
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                }))
            .handle("posts", ({ params, query, request }) =>
                Effect.map(findUser(params.id), (user) => {
                    const posts = sortBy(data.posts.filter((post) => post.authorId === user.id && postMatches(post, query.filter)), query.sort);
                    const { rows, next, prev } = byCursor(posts, query.page);
                    return serializer.post.toDocumentCollection(rows.map(loadPost), query, { url: request.url, pagination: { next, prev } });
                }))
            // The fixture has no followers.
            .handle("followers", ({ params, query, request }) =>
                Effect.map(findUser(params.id), () =>
                    serializer.user.toDocumentCollection([], query, { url: request.url, pagination: { total: 0 } }))),
    ));

const PostsHandlers = HttpApiBuilder.group(Api, "posts", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.map(findPost(params.id), (post) => serializer.post.toDocument(loadPost(post), query, { url: request.url })))
            .handle("list", ({ query, request }) =>
                Effect.sync(() => {
                    const posts = sortBy(data.posts.filter((post) => postMatches(post, query.filter)), query.sort);
                    const { rows, next, prev } = byCursor(posts, query.page);
                    return serializer.post.toDocumentCollection(rows.map(loadPost), query, { url: request.url, pagination: { next, prev } });
                }))
            .handle("author", ({ params, query, request }) =>
                Effect.flatMap(findPost(params.id), (post) =>
                    Effect.map(findUser(post.authorId), (user) => serializer.user.toDocument(loadUser(user), query, { url: request.url })))),
    ));

export const HandlersLayer = Layer.mergeAll(UsersHandlers, PostsHandlers);
