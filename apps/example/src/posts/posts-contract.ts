import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { apiRegistry } from "../resources";
import * as JsonApiError from "effected-jsonapi/Errors";

export class PostsGroup extends HttpApiGroup.make("posts")
    .add(
        HttpApiEndpoint.get("get", "/:id", {
            params: { id: apiRegistry.resources.post.Id },
            query: apiRegistry.resources.post.QueryParameters,
            success: apiRegistry.resources.post.Document,
            error: [JsonApiError.NotFound, JsonApiError.InternalServerError],
        })
    )
    .add(
        HttpApiEndpoint.get("list", "/", {
            query: apiRegistry.resources.post.QueryParametersCollection,
            success: apiRegistry.resources.post.DocumentCollection,
            error: [],
        })
    )
    .add(
        HttpApiEndpoint.post("create", "/", {
            query: apiRegistry.resources.post.QueryParameters,
            payload: apiRegistry.resources.post.DocumentCreate,
            success: apiRegistry.resources.post.Document.pipe(HttpApiSchema.status(201)),
            error: [JsonApiError.UnprocessableEntity],
        })
    )
    .add(
        HttpApiEndpoint.patch("update", "/:id", {
            params: { id: apiRegistry.resources.post.Id },
            query: apiRegistry.resources.post.QueryParameters,
            payload: apiRegistry.resources.post.DocumentUpdate,
            success: apiRegistry.resources.post.Document,
            error: [JsonApiError.NotFound, JsonApiError.UnprocessableEntity],
        })
    )
    .add(
        HttpApiEndpoint.delete("delete", "/:id", {
            params: { id: apiRegistry.resources.post.Id },
            success: HttpApiSchema.NoContent,
            error: [JsonApiError.NotFound],
        })
    )
    .prefix("/posts") { }
