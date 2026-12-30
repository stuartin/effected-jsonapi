import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { Config, Effect, Layer } from "effect";
import { HttpRouter, HttpStaticServer } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";
import { Middleware } from "effect-jsonapi";
import { Api } from "./lib/api-contract";
import { UsersApiHandlers } from "./lib/api-handlers";

const ApiLayer = HttpApiBuilder.layer(Api).pipe(
    Layer.provide(UsersApiHandlers),
    Layer.provide(Middleware.layer()),
);

const DocsLayer = HttpApiScalar.layerCdn(Api, {
    path: "/docs",
});


const AllRouteLayers = Layer.mergeAll(
    ApiLayer,
    DocsLayer,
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
