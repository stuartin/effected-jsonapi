import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Config, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";
import { Api } from "./api";
import * as Middleware from "effected-jsonapi/Middleware";
import { PostsLayer } from "./posts/posts-handlers";
import { UsersLayer } from "./users/users-handlers";

const ApiLayer = HttpApiBuilder.layer(Api).pipe(
    UsersLayer,
    PostsLayer,
    Layer.provide(Middleware.layerErrorDocument({ includeDetails: true })),
    Layer.provide(Middleware.layerContentNegotiation()),
);

const DocsLayer = HttpApiScalar.layerCdn(Api, {
    path: "/docs",
});


const AllRouteLayers = Layer.mergeAll(
    ApiLayer,
    DocsLayer,
    Middleware.layerAcceptJson,
);

const ServerConfig = Config.all({
    port: Config.Number("SERVER_PORT").pipe(Config.withDefault(9000)),
    hostname: Config.String("SERVER_HOST").pipe(Config.withDefault("localhost")),
    idleTimeout: Config.Number("SERVER_IDLE_TIMEOUT").pipe(
        Config.withDefault(120),
    ),
});

const ServerLayers = Layer.mergeAll(BunHttpServer.layerConfig(ServerConfig));

const main = HttpRouter.serve(AllRouteLayers).pipe(
    Layer.provide(ServerLayers),
    Layer.launch,
);

BunRuntime.runMain(main);



import { Context, Effect } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

export class ApiClient extends Context.Service<ApiClient>()("ApiClient", {
    make: HttpApiClient.make(Api, {
        baseUrl: "http://localhost:3000",
    }),
}) {
    static readonly layer = Layer.effect(this, this.make).pipe(
        Layer.provide(FetchHttpClient.layer),
    );
}

const program = Effect.gen(function* () {

    const api = yield* ApiClient

    // Find post titled `demo`
    // Include the author of the post
    const posts = yield* api.posts.list({
        query: {
            include: { author: true },
            filter: { title: "demo" }
        }
    })

    console.log(posts)
    // {
    //   "data": [
    //     {"type": "post", "id": "6", "attributes": {"title": "demo", "content": "...", "authorId": "2"}, "relationships": {"author": {"data": {"type": "user", "id": "2"}, "links": {"related": "/users/2"}}}, "links": {"self": "/posts/6"}}
    //   ],
    //   "included": [
    //     {"type": "user", "id": "2", "attributes": {"name": "Alan Turing", "email": "alan@example.com"}, "links": {"self": "/users/2"}}
    //   ],
    //   "jsonapi": {"version": "1.1"},
    //   "links": {"self": "/posts?include=author&filter%5Btitle%5D=demo", "first": "/posts?include=author&filter%5Btitle%5D=demo&page%5Bnumber%5D=1&page%5Bsize%5D=10", "last": "/posts?include=author&filter%5Btitle%5D=demo&page%5Bnumber%5D=1&page%5Bsize%5D=10", "prev": null, "next": null},
    //   "meta": {"page": {"currPage": 1, "nextPage": null, "pageSize": 10, "prevPage": null, "total": 1}}
    // }
}).pipe(
    Effect.provide(ApiClient.layer)
)