import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as Middleware from "effected-jsonapi/Middleware";
import { registry } from "./registry";

const { user, post } = registry.resources;

export class UsersGroup extends HttpApiGroup.make("users")
    .add(
        HttpApiEndpoint.get("get", "/:id", {
            params: { id: user.Id },
            query: user.QueryParameters,
            success: user.Document,
            error: [Errors.NotFound],
        }),
    )
    .add(
        HttpApiEndpoint.get("list", "/", {
            query: user.QueryParametersCollection,
            success: user.DocumentCollection,
        }),
    )
    .add(
        HttpApiEndpoint.post("create", "/", {
            query: user.QueryParameters,
            payload: user.DocumentCreate,
            success: user.Document.pipe(HttpApiSchema.status(201)),
            error: [Errors.NotFound, Errors.Forbidden],
        }),
    )
    .add(
        HttpApiEndpoint.patch("update", "/:id", {
            params: { id: user.Id },
            query: user.QueryParameters,
            payload: user.DocumentUpdate,
            success: user.Document,
            error: [Errors.NotFound, Errors.Forbidden, Errors.Conflict],
        }),
    )
    .add(
        HttpApiEndpoint.delete("delete", "/:id", {
            params: { id: user.Id },
            success: HttpApiSchema.NoContent,
            error: [Errors.NotFound],
        }),
    )
    .add(
        HttpApiEndpoint.get("posts", "/:id/posts", {
            params: { id: user.Id },
            query: post.QueryParametersCollection,
            success: post.DocumentCollection,
            error: [Errors.NotFound],
        }),
    )
    .add(
        HttpApiEndpoint.get("followers", "/:id/followers", {
            params: { id: user.Id },
            query: user.QueryParametersCollection,
            success: user.DocumentCollection,
            error: [Errors.NotFound],
        }),
    )
    .prefix("/users") { }

export class PostsGroup extends HttpApiGroup.make("posts")
    .add(
        HttpApiEndpoint.get("get", "/:id", {
            params: { id: post.Id },
            query: post.QueryParameters,
            success: post.Document,
            error: [Errors.NotFound],
        }),
    )
    .add(
        HttpApiEndpoint.get("list", "/", {
            query: post.QueryParametersCollection,
            success: post.DocumentCollection,
        }),
    )
    .add(
        HttpApiEndpoint.post("create", "/", {
            query: post.QueryParameters,
            payload: post.DocumentCreate,
            // See `JsonApiBehaviour.CreatedLocation`.
            success: HttpApiSchema.WithHeaders(post.Document.pipe(HttpApiSchema.status(201)), { location: Schema.String }),
            error: [Errors.NotFound, Errors.Conflict],
        }),
    )
    .add(
        HttpApiEndpoint.patch("update", "/:id", {
            params: { id: post.Id },
            query: post.QueryParameters,
            payload: post.DocumentUpdate,
            success: post.Document,
            error: [Errors.NotFound, Errors.Conflict],
        }),
    )
    .add(
        // Deletes are queued, so a delete is accepted, not yet done. See `JsonApiBehaviour.Accepted`.
        HttpApiEndpoint.delete("delete", "/:id", {
            params: { id: post.Id },
            success: HttpApiSchema.Accepted,
            error: [Errors.NotFound],
        }),
    )
    .add(
        HttpApiEndpoint.get("author", "/:id/author", {
            params: { id: post.Id },
            query: user.QueryParameters,
            success: user.Document,
            error: [Errors.NotFound],
        }),
    )
    .add(
        // `data: null` for a post without an editor. See `JsonApi.JsonApiDocument`.
        HttpApiEndpoint.get("editor", "/:id/editor", {
            params: { id: post.Id },
            query: user.QueryParameters,
            success: user.Document,
            error: [Errors.NotFound],
        }),
    )
    .prefix("/posts") { }

export class Api extends HttpApi.make("fixture")
    .add(UsersGroup)
    .add(PostsGroup)
    .middleware(Middleware.ErrorDocument)
    .middleware(Middleware.ContentNegotiation) { }

/**
 * `Api` without `Middleware.ErrorDocument`, for the rules it makes opt-in,
 * e.g. `JsonApiBehaviour.CreateConflict`. It shares `Api`'s id, so the same
 * handlers serve it.
 */
export class ApiWithoutErrorDocument extends HttpApi.make("fixture")
    .add(UsersGroup)
    .add(PostsGroup)
    .middleware(Middleware.ContentNegotiation) { }
