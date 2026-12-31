import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";
import * as Middleware from "effected-jsonapi/Middleware";
import { Client } from "../utils";
import { Api, ApiWithoutErrorDocument } from "./api";
import { makeHandlers } from "./handlers";

export interface Options {
    /** Adds `Middleware.layerAcceptJson`. */
    readonly acceptJson?: boolean;
    /** `layerContentNegotiation`'s `allowCharset`. */
    readonly allowCharset?: boolean;
    /** `layerErrorDocument`'s `includeDetails`. */
    readonly includeDetails?: boolean;
    /** `false` serves `ApiWithoutErrorDocument`. Defaults to `true`. */
    readonly errorDocument?: boolean;
}

/** The fixture API as a `Client`, with the middleware configured by `options`. */
export const make = (options: Options = {}): Layer.Layer<Client> => {
    const middleware = Layer.mergeAll(
        // Typed from `Api`, the handlers need it even for `ApiWithoutErrorDocument`, whose routes never run it.
        Middleware.layerErrorDocument({ includeDetails: options.includeDetails }),
        Middleware.layerContentNegotiation({ allowCharset: options.allowCharset }),
    );
    const ApiLayer = options.errorDocument === false
        // Same id and groups as `Api`, so its handlers fit; built from it, they skip `ErrorDocument`.
        ? HttpApiBuilder.layer(ApiWithoutErrorDocument, { openapiPath: "/openapi.json" }).pipe(
            Layer.provide(makeHandlers(ApiWithoutErrorDocument as unknown as typeof Api)),
            Layer.provide(middleware),
        )
        : HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(Layer.provide(makeHandlers(Api)), Layer.provide(middleware));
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
