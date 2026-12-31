import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import { Api } from "./api";
import { data, loadPost, loadUser } from "./data";
import { serializer } from "./serializer";

const notFound = (type: string, id: string) => new Errors.NotFound({ detail: `${type} "${id}" was not found.` });

// The rows of page `number`, `size` rows a page.
const page = <A>(rows: ReadonlyArray<A>, { number, size }: { readonly number: number; readonly size: number }) =>
    rows.slice((number - 1) * size, number * size);

const UsersHandlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.gen(function* () {
                    const user = data.users.find((user) => user.id === params.id);
                    if (user === undefined) return yield* notFound("User", params.id);
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                }))
            .handle("list", ({ query, request }) =>
                Effect.sync(() =>
                    serializer.user.toDocumentCollection(page(data.users, query.page).map(loadUser), query, {
                        url: request.url,
                        pagination: { total: data.users.length },
                    })))
            .handle("create", ({ payload, query, request }) =>
                Effect.sync(() => {
                    const user = { id: String(data.users.length + 1), ...payload.data.attributes };
                    data.users.push(user);
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                })),
    ));

const PostsHandlers = HttpApiBuilder.group(Api, "posts", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.gen(function* () {
                    const post = data.posts.find((post) => post.id === params.id);
                    if (post === undefined) return yield* notFound("Post", params.id);
                    return serializer.post.toDocument(loadPost(post), query, { url: request.url });
                }))
            .handle("list", ({ query, request }) =>
                Effect.sync(() =>
                    serializer.post.toDocumentCollection(page(data.posts, query.page).map(loadPost), query, {
                        url: request.url,
                        pagination: { total: data.posts.length },
                    }))),
    ));

export const HandlersLayer = Layer.mergeAll(UsersHandlers, PostsHandlers);
