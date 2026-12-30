# example

An example JSON:API server built with `effected-jsonapi`, `HttpApi` and Bun. It isn't published.

It serves two resources, `user` and `post`, from an in-memory database that resets on restart.

## Run

From the repository root:

```sh
bun run dev
```

The server listens on `http://localhost:9000`. Interactive API docs (Scalar) are at [`/docs`](http://localhost:9000/docs).

Set `SERVER_PORT`, `SERVER_HOST` or `SERVER_IDLE_TIMEOUT` to change the defaults.

The `dev` script runs with `--conditions=source`, so it uses the library's TypeScript source directly. You don't need to build the library first, and changes to it reload the server.

## Try it

`-g` stops curl from reading `[` and `]` as a glob.

```sh
curl -g "http://localhost:9000/posts?include=author&fields[user]=name&page[size]=2"
curl "http://localhost:9000/users/1?include=posts"
curl -g "http://localhost:9000/posts?filter[author.name]=Grace%20Hopper"

curl -X POST http://localhost:9000/posts \
  -H "Content-Type: application/vnd.api+json" \
  -d '{"data":{"type":"post","attributes":{"title":"Hello","content":"...","authorId":"1"},"relationships":{"author":{"data":{"type":"user","id":"1"}}}}}'
```

## Files

| File | What it shows |
| --- | --- |
| [`src/resources.ts`](src/resources.ts) | The registry: resources, relationships, query parameters and pagination |
| [`src/serializer.ts`](src/serializer.ts) | The values of the links and meta the registry declares |
| [`src/api.ts`](src/api.ts) | The `HttpApi`, with the JSON:API middleware |
| [`src/*/*-contract.ts`](src/posts/posts-contract.ts) | Endpoints that use the resource schemas and error classes |
| [`src/*/*-handlers.ts`](src/posts/posts-handlers.ts) | Handlers: loading what `include` asks for, pagination and serializing |
| [`src/database.ts`](src/database.ts) | An in-memory database shaped like Drizzle's relational queries |
| [`src/index.ts`](src/index.ts) | The server and its layers |
