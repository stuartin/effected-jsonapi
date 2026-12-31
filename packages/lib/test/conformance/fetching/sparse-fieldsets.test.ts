import { assert, describe, layer } from "@effect/vitest";
import { Effect } from "effect";
import type * as JsonApi from "../../../src/JsonApi";
import * as Fixture from "../../fixture/layer";
import { registry } from "../../fixture/registry";
import { request, sourceOf } from "../../utils";

const { user } = registry.resources;

type UserDocument = typeof user.Document.Type;

const getUser = (query: string) =>
    Effect.map(request("GET", `/users/1?${query}`, { schema: user.Document }), (res) => res.body as UserDocument);

layer(Fixture.layer)((it) => {
    describe("#fetching-sparse-fieldsets", () => {
        /** {@link JsonApi.JsonApiResourceObject} */
        describe("JsonApiResourceObject", () => {
            it.effect("leaves out attributes and relationships when the fieldset is empty", () =>
                Effect.gen(function* () {
                    assert.deepStrictEqual(Object.keys((yield* getUser("fields[user]=")).data!), ["type", "id", "links"]);
                }));
        });

        /** {@link JsonApi.JsonApiQueryFields} */
        describe("JsonApiQueryFields", () => {
            it.effect.each(["fields[user]=name", "fields[user]=posts", "fields[post]=title,author", "fields[user]=name&fields[post]=title"])(
                "accepts %s",
                (query) =>
                    Effect.gen(function* () {
                        assert.strictEqual((yield* request("GET", `/users?${query}`, { schema: user.DocumentCollection })).status, 200);
                    }),
            );

            it.effect.each([
                ["an unknown field", "fields[user]=bogus", "fields[user]"],
                ["a type the resource can't include", "fields[comment]=title", "fields[comment]"],
            ])("rejects %s with 400", ([, query, parameter]) =>
                Effect.gen(function* () {
                    const res = yield* request("GET", `/users?${query}`);
                    assert.strictEqual(res.status, 400);
                    assert.deepStrictEqual(sourceOf(res.body), { parameter });
                }));
        });

        /** {@link JsonApi.JsonApiBehaviour.SparseFieldsets} */
        describe("JsonApiBehaviour.SparseFieldsets", () => {
            it.effect("sends only the attributes asked for", () =>
                Effect.gen(function* () {
                    const { data } = yield* getUser("fields[user]=name");
                    assert.deepStrictEqual(data!.attributes, { name: "Ada Lovelace" });
                    assert.isUndefined(data!.relationships);
                }));

            it.effect("sends only the relationships asked for", () =>
                Effect.gen(function* () {
                    const { data } = yield* getUser("fields[user]=posts");
                    assert.isUndefined(data!.attributes);
                    assert.deepStrictEqual(Object.keys(data!.relationships ?? {}), ["posts"]);
                }));

            it.effect("applies each type's fieldset to the included resources", () =>
                Effect.gen(function* () {
                    const { included } = yield* getUser("include=posts&fields[post]=title");
                    assert.deepStrictEqual(included?.map(({ attributes, relationships }) => ({ attributes, relationships })), [
                        { attributes: { title: "Notes on the Analytical Engine" }, relationships: undefined },
                    ]);
                }));

            it.effect("applies the fieldset to every resource of a collection", () =>
                Effect.gen(function* () {
                    const res = yield* request("GET", "/users?fields[user]=email", { schema: user.DocumentCollection });
                    for (const resource of (res.body as typeof user.DocumentCollection.Type).data) {
                        assert.deepStrictEqual(Object.keys(resource.attributes ?? {}), ["email"]);
                    }
                }));
        });
    });
});
