import { Effect, Layer } from "effect";
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api";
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

// See `JsonApiBehaviour.UpdateConflict`.
const checkId = (id: string, expected: string) =>
    id === expected
        ? Effect.void
        : Effect.fail(new Errors.Conflict({ detail: `The id "${id}" isn't this resource's, "${expected}".`, source: { pointer: "/data/id" } }));

// The author a request names, which must exist. See `JsonApiBehaviour.RelatedResourceNotFound`.
const findAuthor = (id: string) =>
    data.users.some((user) => user.id === id)
        ? Effect.succeed(id)
        : Effect.fail(new Errors.NotFound({ detail: `User "${id}" was not found.`, source: { pointer: "/data/relationships/author/data" } }));

const usersHandlers = (api: typeof Api) => HttpApiBuilder.group(api, "users", (handlers) =>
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
                Effect.gen(function* () {
                    // See `JsonApiBehaviour.UnsupportedClientId`.
                    if (payload.data.id !== undefined) {
                        return yield* new Errors.Forbidden({
                            code: "client-id-unsupported",
                            detail: "Users don't take a client-generated id.",
                            source: { pointer: "/data/id" },
                            links: { about: "/docs/errors/client-id-unsupported" },
                        });
                    }
                    const user = { id: crypto.randomUUID(), ...payload.data.attributes };
                    data.users.push(user);
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                }))
            .handle("update", ({ params, payload, query, request }) =>
                Effect.gen(function* () {
                    const current = yield* findUser(params.id);
                    const { id, attributes, relationships } = payload.data;
                    yield* checkId(id, params.id);
                    // See `JsonApiBehaviour.UnsupportedRequest`.
                    if (relationships?.posts !== undefined) {
                        return yield* new Errors.Forbidden({ detail: "A user's posts can't be replaced.", source: { pointer: "/data/relationships/posts" } });
                    }
                    // See `JsonApiBehaviour.ConstraintConflict`.
                    if (attributes?.email !== undefined && data.users.some((user) => user.email === attributes.email && user.id !== params.id)) {
                        return yield* new Errors.Conflict({ detail: "The email is taken.", source: { pointer: "/data/attributes/email" } });
                    }
                    // Missing attributes keep their values. See `JsonApiBehaviour.PartialUpdate`.
                    const user = { ...current, ...attributes };
                    data.users[data.users.indexOf(current)] = user;
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                }))
            .handle("delete", ({ params }) =>
                Effect.map(findUser(params.id), (user) => {
                    data.users.splice(data.users.indexOf(user), 1);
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

const postsHandlers = (api: typeof Api) => HttpApiBuilder.group(api, "posts", (handlers) =>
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
            .handle("create", ({ payload, query, request }) =>
                Effect.gen(function* () {
                    const { id, attributes, relationships } = payload.data;
                    // See `JsonApiBehaviour.ClientIdConflict`.
                    if (id !== undefined && data.posts.some((post) => post.id === id)) {
                        return yield* new Errors.Conflict({ detail: `Post "${id}" already exists.`, source: { pointer: "/data/id" } });
                    }
                    const authorId = yield* findAuthor(relationships.author.data.id);
                    const post = { id: id ?? crypto.randomUUID(), ...attributes, authorId };
                    data.posts.push(post);
                    const body = serializer.post.toDocument(loadPost(post), query, { url: request.url });
                    // `Location` is the new resource's `self` link. See `JsonApiBehaviour.CreatedLocation`.
                    return HttpApiSchema.withHeaders({ body, headers: { location: `/posts/${post.id}` } });
                }))
            .handle("update", ({ params, payload, query, request }) =>
                Effect.gen(function* () {
                    const current = yield* findPost(params.id);
                    const { id, attributes, relationships } = payload.data;
                    yield* checkId(id, params.id);
                    // Checked before anything changes. See `JsonApiBehaviour.AtomicRequests`.
                    const authorId = relationships?.author === undefined ? current.authorId : yield* findAuthor(relationships.author.data.id);
                    const post = { ...current, ...attributes, authorId };
                    data.posts[data.posts.indexOf(current)] = post;
                    return serializer.post.toDocument(loadPost(post), query, { url: request.url });
                }))
            .handle("delete", ({ params }) => Effect.asVoid(findPost(params.id)))
            .handle("author", ({ params, query, request }) =>
                Effect.flatMap(findPost(params.id), (post) =>
                    Effect.map(findUser(post.authorId), (user) => serializer.user.toDocument(loadUser(user), query, { url: request.url })))),
    ));

/**
 * The handlers of `api`: `Api`, or a variant with the same groups. Routes are
 * built from `api`, so they run its middleware.
 */
export const makeHandlers = (api: typeof Api) => Layer.mergeAll(usersHandlers(api), postsHandlers(api));
