// server.ts
import { Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { ApiLayer } from "./app.ts";

const { handler, dispose } = HttpRouter.toWebHandler(
  ApiLayer.pipe(Layer.provide(HttpServer.layerServices)),
);
export default { fetch: handler };
