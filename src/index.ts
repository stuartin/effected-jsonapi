import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Config, Effect, Layer } from "effect";
import { HttpRouter, HttpStaticServer } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";
import { Api } from "./example/api";
import * as Middleware from "./lib/Middleware";
import { PostsLayer } from "./example/posts/posts-handlers";
import { UsersLayer } from "./example/users/users-handlers";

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
