import { HttpApi, HttpApiClient } from "effect/http-api";
import * as Middleware from "effected-jsonapi/Middleware";
import { PostsGroup } from "./posts/posts-contract";
import { UsersGroup } from "./users/users-contract";
import { Effect } from "effect";
import { apiRegistry } from "./resources";

export class Api extends HttpApi.make("api")
    .add(UsersGroup)
    .add(PostsGroup)
    .middleware(Middleware.ErrorDocument)
    .middleware(Middleware.ContentNegotiation)
{ }

// const client = HttpApiClient.make(Api)

// const t = Effect.gen(function* () {
//     const c = yield* client

//     const query: Parameters<typeof c.users.list>['0']['query'] = { page: { number: 1, size: 20 }, fields: { user: ["email"], post: ["title"] } }

//     const res = yield* c.users.list({ query })


//     apiResources.resources.user.toDocumentCollection(res.data, query)
// })