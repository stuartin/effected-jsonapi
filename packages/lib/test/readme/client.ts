// client.ts
import { Context, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Api } from "./api.ts";

export class ApiClient extends Context.Service<ApiClient>()("ApiClient", {
  make: HttpApiClient.make(Api, {
    baseUrl: "http://localhost:3000",
  }),
}) {
  static readonly layer = Layer.effect(this, this.make).pipe(
    Layer.provide(FetchHttpClient.layer),
  );
}

export const program = Effect.gen(function* () {
  const api = yield* ApiClient;

  // Find posts titled `demo`
  // Include the author of the posts
  const posts = yield* api.posts.list({
    query: {
      include: { author: true },
      filter: { title: "demo" },
    },
  });

  console.log(posts);
  // {
  //   "data": [
  //     {
  //       "type": "post",
  //       "id": "3",
  //       "attributes": {"title": "demo", "authorId": "2"},
  //       "relationships": {"author": {"data": {"type": "user", "id": "2"}}},
  //       "links": {"self": "https://api.example.com/posts/3"}
  //     }
  //   ],
  //   "included": [
  //     {
  //       "type": "user",
  //       "id": "2",
  //       "attributes": {"name": "Alan Turing"},
  //       "links": {"self": "https://api.example.com/users/2"}
  //     }
  //   ],
  //   "links": {
  //     "first": "https://api.example.com/posts?include=author&filter%5Btitle%5D=demo&page%5Bnumber%5D=1&page%5Bsize%5D=10",
  //     "last": "https://api.example.com/posts?include=author&filter%5Btitle%5D=demo&page%5Bnumber%5D=1&page%5Bsize%5D=10",
  //     "prev": null,
  //     "next": null
  //   },
  //   "meta": {
  //     "page": {"currPage": 1, "nextPage": null, "pageSize": 10, "prevPage": null, "total": 1}
  //   }
  // }
}).pipe(Effect.provide(ApiClient.layer));
