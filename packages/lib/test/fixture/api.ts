import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as Middleware from "effected-jsonapi/Middleware";
import { registry } from "./registry";

const { user } = registry.resources;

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
        }),
    )
    .prefix("/users") { }

export class Api extends HttpApi.make("fixture")
    .add(UsersGroup)
    .middleware(Middleware.ErrorDocument)
    .middleware(Middleware.ContentNegotiation) { }
