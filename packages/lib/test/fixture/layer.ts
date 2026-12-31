import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import * as Middleware from "effected-jsonapi/Middleware";
import { Client } from "../utils";
import { Api } from "./api";
import { HandlersLayer } from "./handlers";

export interface Options {
    /** Adds `Middleware.layerAcceptJson`. */
    readonly acceptJson?: boolean;
    /** `layerContentNegotiation`'s `allowCharset`. */
    readonly allowCharset?: boolean;
    /** `layerErrorDocument`'s `includeDetails`. */
    readonly includeDetails?: boolean;
}

/** The fixture API as a `Client`, with the middleware configured by `options`. */
export const make = (options: Options = {}): Layer.Layer<Client> => {
    const ApiLayer = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
        Layer.provide(HandlersLayer),
        Layer.provide(Middleware.layerErrorDocument({ includeDetails: options.includeDetails })),
        Layer.provide(Middleware.layerContentNegotiation({ allowCharset: options.allowCharset })),
    );
    const App = options.acceptJson ? Layer.mergeAll(ApiLayer, Middleware.layerAcceptJson) : ApiLayer;

    return Layer.effect(
        Client,
        Effect.acquireRelease(
            Effect.sync(() => HttpRouter.toWebHandler(App.pipe(Layer.provide(HttpServer.layerServices)), { disableLogger: true })),
            ({ dispose }) => Effect.promise(dispose),
        ).pipe(Effect.map(({ handler }) => Client.of({ fetch: (request) => handler(request) }))),
    );
};

/** The fixture with the default middleware options. */
export const layer = make();
