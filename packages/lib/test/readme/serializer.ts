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
