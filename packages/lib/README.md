<h1 align="center">effected-jsonapi</h1>

<p align="center"><a href="https://jsonapi.org">json:api</a> implementation using <a href="https://effect.website">effect</a></p>

<p align="center">
  <a href="https://www.npmjs.com/package/effected-jsonapi"><img alt="npm" src="https://img.shields.io/npm/v/effected-jsonapi?label=effected-jsonapi"></a>
</p>

> **Pre-1.0.** The API may change between minor versions.

## Install

```sh
bun add effected-jsonapi effect
```

`effect` (v4) is a peer dependency.

## Quick start

### 1. Declare the resources

A registry holds information about each resource type and their relationships.

QueryParameters decide what features each type will support (filters, fields, pagination, sorting etc.) and are optional.

```ts
// registry.ts
import { Schema } from "effect";
import * as Pagination from "effected-jsonapi/Pagination";
import * as QueryParameters from "effected-jsonapi/QueryParameters";
import * as Registry from "effected-jsonapi/Registry";

const User = Schema.Struct({ id: Schema.String, name: Schema.String });
const Post = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  authorId: Schema.String,
});

export const pageStrategy = Pagination.PageNumberStrategy({
  defaultPageSize: 10,
  maxPageSize: 100,
});

const queryParameters = QueryParameters.make({
  include: { depth: 2 },
  fields: true,
  sort: true,
  filter: { depth: 2 },
  page: { strategy: pageStrategy },
});

export const registry = Registry.make({
  user: { model: User, queryParameters, resource: { links: { self: true } } },
  post: { model: Post, queryParameters, resource: { links: { self: true } } },
}).relationships({
  user: (r) => ({ posts: r.many("post") }),
  post: (r) => ({ author: r.one("user", { required: true }) }),
});
```

### 2. Build the `HttpApi` contract

```ts
// api.ts
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import * as Errors from "effected-jsonapi/Errors";
import * as Middleware from "effected-jsonapi/Middleware";
import { registry } from "./registry.ts";

const post = registry.resources.post;

export class PostsGroup extends HttpApiGroup.make("posts")
  .add(
    HttpApiEndpoint.get("get", "/:id", {
      params: { id: post.Id },
      query: post.QueryParameters,
      success: post.Document,
      error: [Errors.NotFound],
    }),
  )
  .add(
    HttpApiEndpoint.get("list", "/", {
      query: post.QueryParametersCollection,
      success: post.DocumentCollection,
    }),
  )
  .prefix("/posts") {}

export class Api extends HttpApi.make("api")
  .add(PostsGroup)
  .middleware(Middleware.ErrorDocument)
  .middleware(Middleware.ContentNegotiation) {}
```

### 3. Create a serializer

A serializer adds additional server/request only information to the registry.
It is also used to easily return the correct `Response` object based on the `Api`

```ts
// serializer.ts
import * as Serializer from "effected-jsonapi/Serializer";
import { registry } from "./registry.ts";

export const serializer = Serializer.make(registry, {
  baseUrl: "https://api.example.com",
  resources: {
    user: {
      resource: { links: { self: ({ model }) => `/users/${model.id}` } },
    },
    post: {
      resource: { links: { self: ({ model }) => `/posts/${model.id}` } },
    },
  },
});
```

### 4. Write your `Api` handlers

```ts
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
```

> `data.ts` stands for your own data access: `findPost` and `listPosts` load posts, and each post's author when asked.
>
> For a full server, with create, update, delete and an in-memory drizzle-esque database, see the [example app](https://github.com/stuartin/effected-jsonapi/tree/main/apps/example).

### Create a client

You can use the normal Effect HttpApiClient wrapped in a Service

```ts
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
```

## Outside Effect

You may want to use the API outside Effect, currently the library only supports writing handlers using Effect and mounting the full API as a normal fetch handler

### Creating a fetch handler

Most frameworks and libraries allow mounting a fetch handler, refer to their documentation

```ts
// server.ts
import { Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { ApiLayer } from "./app.ts";

const { handler, dispose } = HttpRouter.toWebHandler(
  ApiLayer.pipe(Layer.provide(HttpServer.layerServices)),
);
export default { fetch: handler };
```

### Standard Schema

Effect Schema natively supports [standard schema](https://standardschema.dev/)

```ts
// hono.ts
import { Schema } from "effect";
import { sValidator } from "@hono/standard-validator";
import { registry } from "./registry.ts";

const post = registry.resources.post;

app.post(
  "/author",
  sValidator("json", Schema.toStandardSchemaV1(post.DocumentCreate)),
  (c) => {
    const { data } = c.req.valid("json");

    return c.json({
      success: true,
      message: `${data.type} === "post"`,
      attributes: data.attributes,
    });
  },
);
```

## Notes

### Query parameters

On the wire they're flat. Once decoded they're grouped and typed from your registry:

```
GET /posts
  ?include=author
  &fields[post]=title
  &sort=-title
  &filter[author.name]=Ada
  &page[number]=2
  &page[size]=20
```

```ts
{
  include: { author: true },
  fields: { post: ["title"] },
  sort: [{ field: "title", direction: "desc" }],
  filter: { author: { name: "Ada" } },
  page: { number: 2, size: 20 },
}
```
