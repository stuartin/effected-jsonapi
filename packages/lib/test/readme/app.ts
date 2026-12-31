// app.ts
import { Effect, Layer } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as Middleware from "effected-jsonapi/Middleware";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import { Api } from "./api.ts";
import { serializer } from "./serializer.ts";
import { pageStrategy } from "./registry.ts";
import { findPost, listPosts } from "./data.ts";

const PostRoutesLayer = HttpApiBuilder.group(Api, "posts", (handlers) =>
  Effect.succeed(
    handlers
      .handle("get", ({ params, query, request }) =>
        Effect.gen(function* () {
          const post = yield* findPost(params.id, {
            // hasInclude is a type guard on the Request `query`
            // i.e. /posts/1?include=author
            author: QueryParameters.hasInclude(query, "author"),
          });
          if (!post)
            return yield* new Errors.NotFound({
              detail: `Post "${params.id}" was not found.`,
            });

          // toDocument takes the post with an `author` relationship and returns
          // the full json:api Document as described in the `Api`
          return serializer.post.toDocument(post, query, { url: request.url });
        }),
      )
      .handle("list", ({ query, request }) =>
        Effect.gen(function* () {
          const { number, size } = query.page ?? pageStrategy.defaultPage;
          const { posts, total } = yield* listPosts(query.filter, number, size, {
            author: QueryParameters.hasInclude(query, "author"),
          });

          return serializer.post.toDocumentCollection(posts, query, {
            url: request.url,
            pagination: { total },
          });
        }),
      ),
  ),
);

export const ApiLayer = HttpApiBuilder.layer(Api).pipe(
  Layer.provide(PostRoutesLayer),
  // json:api specification Middleware
  Layer.provide(Middleware.layerErrorDocument()),
  Layer.provide(Middleware.layerContentNegotiation()),
);
