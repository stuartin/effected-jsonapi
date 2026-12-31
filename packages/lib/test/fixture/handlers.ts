import { Effect, Layer } from "effect";
import * as Pagination from "effected-jsonapi/Pagination";
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import { Api } from "./api";
import { byCursor, byNumber, data, loadEditor, loadPost, loadUser, postMatches, sortBy, userMatches } from "./data";
import { postStrategy } from "./registry";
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

// A user a request's relationship names, which must exist. See `JsonApiBehaviour.RelatedResourceNotFound`.
const findRelated = (id: string, pointer: string) =>
    data.users.some((user) => user.id === id)
        ? Effect.succeed(id)
        : Effect.fail(new Errors.NotFound({ detail: `User "${id}" was not found.`, source: { pointer } }));

// The ids of a to-many relationship's linkage, each of which must exist.
const findFriends = (linkage: ReadonlyArray<{ readonly id: string }>) =>
    Effect.forEach(linkage, ({ id }, index) => findRelated(id, `/data/relationships/friends/data/${index}`));

const usersHandlers = (api: typeof Api) => HttpApiBuilder.group(api, "users", (handlers) =>
    Effect.succeed(
        handlers
            .handle("get", ({ params, query, request }) =>
                Effect.map(findUser(params.id), (user) => serializer.user.toDocument(loadUser(user), query, { url: request.url })))
            .handle("list", ({ query, request }) =>
                Effect.sync(() => {
                    const users = sortBy(data.users.filter((user) => userMatches(user, query.filter)), query.sort);
                    return serializer.user.toDocumentCollection(byNumber(users, query.page ?? Pagination.defaultStrategy.defaultPage).map(loadUser), query, {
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
                    const friends = yield* findFriends(payload.data.relationships?.friends?.data ?? []);
                    const user = { id: crypto.randomUUID(), ...payload.data.attributes };
                    data.users.push(user);
                    data.friends[user.id] = friends;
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
                    // Checked before anything changes. See `JsonApiBehaviour.AtomicRequests`.
                    const friends = relationships?.friends === undefined ? undefined : yield* findFriends(relationships.friends.data);
                    // Missing attributes keep their values. See `JsonApiBehaviour.PartialUpdate`.
                    const user = { ...current, ...attributes };
                    data.users[data.users.indexOf(current)] = user;
                    // See `JsonApiBehaviour.UpdateRelationships`.
                    if (friends !== undefined) data.friends[user.id] = friends;
                    return serializer.user.toDocument(loadUser(user), query, { url: request.url });
                }))
            .handle("delete", ({ params }) =>
                Effect.map(findUser(params.id), (user) => {
                    data.users.splice(data.users.indexOf(user), 1);
                }))
            .handle("posts", ({ params, query, request }) =>
                Effect.map(findUser(params.id), (user) => {
                    const posts = sortBy(data.posts.filter((post) => post.authorId === user.id && postMatches(post, query.filter)), query.sort);
                    const { rows, next, prev } = byCursor(posts, query.page ?? postStrategy.defaultPage);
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
                    const { rows, next, prev } = byCursor(posts, query.page ?? postStrategy.defaultPage);
                    return serializer.post.toDocumentCollection(rows.map(loadPost), query, { url: request.url, pagination: { next, prev } });
                }))
            .handle("create", ({ payload, query, request }) =>
                Effect.gen(function* () {
                    const { id, attributes, relationships } = payload.data;
                    // See `JsonApiBehaviour.ClientIdConflict`.
                    if (id !== undefined && data.posts.some((post) => post.id === id)) {
                        return yield* new Errors.Conflict({ detail: `Post "${id}" already exists.`, source: { pointer: "/data/id" } });
                    }
                    const authorId = yield* findRelated(relationships.author.data.id, "/data/relationships/author/data");
                    const editor = relationships.editor?.data;
                    const editorId = editor == null ? undefined : yield* findRelated(editor.id, "/data/relationships/editor/data");
                    const post = { id: id ?? crypto.randomUUID(), ...attributes, authorId };
                    data.posts.push(post);
                    data.editors[post.id] = editorId;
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
                    const authorId = relationships?.author === undefined
                        ? current.authorId
                        : yield* findRelated(relationships.author.data.id, "/data/relationships/author/data");
                    // `data: null` removes the editor. See `JsonApiBehaviour.UpdateRelationships`.
                    const editor = relationships?.editor?.data;
                    const editorId = editor == null ? undefined : yield* findRelated(editor.id, "/data/relationships/editor/data");
                    const post = { ...current, ...attributes, authorId };
                    data.posts[data.posts.indexOf(current)] = post;
                    if (relationships?.editor !== undefined) data.editors[post.id] = editorId;
                    return serializer.post.toDocument(loadPost(post), query, { url: request.url });
                }))
            .handle("delete", ({ params }) => Effect.asVoid(findPost(params.id)))
            .handle("author", ({ params, query, request }) =>
                Effect.flatMap(findPost(params.id), (post) =>
                    Effect.map(findUser(post.authorId), (user) => serializer.user.toDocument(loadUser(user), query, { url: request.url }))))
            .handle("editor", ({ params, query, request }) =>
                Effect.map(findPost(params.id), (post) => serializer.user.toDocument(loadEditor(post), query, { url: request.url }))),
    ));

/**
 * The handlers of `api`: `Api`, or a variant with the same groups. Routes are
 * built from `api`, so they run its middleware.
 */
export const makeHandlers = (api: typeof Api) => Layer.mergeAll(usersHandlers(api), postsHandlers(api));
