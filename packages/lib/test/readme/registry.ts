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
