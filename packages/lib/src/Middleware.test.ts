/**
 * What {@link Middleware.layerErrorDocument} does that no spec rule covers: a
 * response that fails to encode. Everything else the middleware does is in
 * the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import * as Errors from "./Errors";
import * as MediaType from "./MediaType";
import * as Middleware from "./Middleware";
import * as Registry from "./Registry";
import * as Serializer from "./Serializer";

const registry = Registry.make({ user: { model: Schema.Struct({ id: Schema.String, age: Schema.Finite }) } });
const { user } = registry.resources;
const serializer = Serializer.make(registry, { resources: {} });

const Api = HttpApi.make("middleware").add(
    HttpApiGroup.make("users").add(HttpApiEndpoint.get("get", "/users/:id", { success: user.Document })),
).middleware(Middleware.ErrorDocument);

// A handler whose document `user.Document` can't encode: `age` isn't finite.
const Handlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    Effect.succeed(handlers.handle("get", ({ request }) =>
        Effect.succeed(serializer.user.toDocument({ id: "1", age: Number.NaN }, {}, { url: request.url })))));

const fetch = (path: string) =>
    Effect.acquireUseRelease(
        Effect.sync(() =>
            HttpRouter.toWebHandler(
                HttpApiBuilder.layer(Api).pipe(
                    Layer.provide(Handlers),
                    Layer.provide(Middleware.layerErrorDocument()),
                    Layer.provide(HttpServer.layerServices),
                ),
                { disableLogger: true },
            )),
        ({ handler }) => Effect.promise(() => handler(new Request(`http://localhost${path}`))),
        ({ dispose }) => Effect.promise(dispose),
    );

describe("Middleware.layerErrorDocument", () => {
    it.effect("responds 500 without detail to a response that fails to encode", () =>
        Effect.gen(function* () {
            const response = yield* fetch("/users/1");
            assert.strictEqual(response.status, 500);
            assert.strictEqual(response.headers.get("content-type"), MediaType.contentType);
            const { status, title } = new Errors.InternalServerError({});
            assert.deepStrictEqual(yield* Effect.promise(() => response.json()), { errors: [{ status, title }] });
        }));
});
