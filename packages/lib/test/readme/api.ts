// api.ts
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as Middleware from "effected-jsonapi/Middleware";
import { registry } from "./registry.ts";

const post = registry.resources.post;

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
  .prefix("/posts") {}

export class Api extends HttpApi.make("api")
  .add(PostsGroup)
  .middleware(Middleware.ErrorDocument)
  .middleware(Middleware.ContentNegotiation) {}
