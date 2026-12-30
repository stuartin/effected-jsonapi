import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { apiRegistry } from "../resources";
import * as JsonApiError from "effected-jsonapi/Errors";
export class UsersGroup extends HttpApiGroup.make("users")
    .add(
        HttpApiEndpoint.get("get", "/:id", {
            params: { id: apiRegistry.resources.user.Id },
            query: apiRegistry.resources.user.QueryParameters,
            success: apiRegistry.resources.user.Document,
            error: [JsonApiError.NotFound, JsonApiError.InternalServerError],
        })
    )
    .add(
        HttpApiEndpoint.get("list", "/", {
            query: apiRegistry.resources.user.QueryParametersCollection,
            success: apiRegistry.resources.user.DocumentCollection,
            error: [],
        })
    )
    .add(
        HttpApiEndpoint.post("create", "/", {
            query: apiRegistry.resources.user.QueryParameters,
            payload: apiRegistry.resources.user.DocumentCreate,
            success: apiRegistry.resources.user.Document.pipe(HttpApiSchema.status(201)),
            error: [],
        })
    )
    .add(
        HttpApiEndpoint.patch("update", "/:id", {
            params: { id: apiRegistry.resources.user.Id },
            query: apiRegistry.resources.user.QueryParameters,
            payload: apiRegistry.resources.user.DocumentUpdate,
            success: apiRegistry.resources.user.Document,
            error: [JsonApiError.NotFound],
        })
    )
    .add(
        HttpApiEndpoint.delete("delete", "/:id", {
            params: { id: apiRegistry.resources.user.Id },
            success: HttpApiSchema.NoContent,
            error: [JsonApiError.NotFound],
        })
    )
    .prefix("/users") { }