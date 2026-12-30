import { Effect, Schema } from "effect";
import { Document, JsonApiError, Page } from "effect-jsonapi";
import { HttpApiBuilder } from "effect/http-api";
import { Api } from "./api-contract";
import { UserResource, UserSchema } from "./schema";

export const UsersApiHandlers = HttpApiBuilder.group(Api, "users", (handlers) =>
    handlers
        .handle("list", ({ query, request }) =>
            Effect.gen(function* () {
                return Document.fromCollection(
                    UserResource,
                    []
                )
            }),
        )
        .handle("get", ({ params, query }) =>
            Effect.gen(function* () {
                return Document.fromResource(
                    UserResource,
                    {
                        id: UserSchema.fields.id.make("12345"),
                        attributes: {
                            email: "",
                            name: ""
                        },
                        relationships: {
                            posts: []
                        },
                    },
                    { query },
                );
            }),
        )
        .handle("create", ({ payload }) =>
            Effect.gen(function* () {
                return Document.fromResource(
                    UserResource,
                    {
                        id: UserSchema.fields.id.make("12345"),
                        attributes: {
                            email: "",
                            name: ""
                        },
                    },
                );
            }),
        ),
);