/**
 * The input matrix of the query parameter codecs:
 * {@link JsonApi.JsonApiQueryInclude}, {@link JsonApi.JsonApiQuerySort},
 * {@link JsonApi.JsonApiQueryFields}, {@link JsonApi.JsonApiQuery} and
 * {@link JsonApi.JsonApiQueryKey}. What a server answers to an invalid value is
 * in the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit, Schema } from "effect";
import * as JsonApi from "./JsonApi";

// Decodes `input` with `codec`: its value, or `undefined` when it fails.
const decode = (codec: Schema.Top, input: unknown): unknown => {
    const exit = Schema.decodeUnknownExit(codec as Schema.Codec<unknown, unknown>)(input);
    return Exit.isSuccess(exit) ? exit.value : undefined;
};

// Encodes `value` with `codec`, then decodes the result: `value` again.
const roundTrip = (codec: Schema.Top, value: unknown) =>
    Effect.gen(function* () {
        const c = codec as Schema.Codec<unknown, unknown>;
        const encoded = yield* Schema.encodeUnknownEffect(c)(value);
        assert.deepStrictEqual(yield* Schema.decodeUnknownEffect(c)(encoded), value);
    });

const include = JsonApi.JsonApiQueryInclude(["posts", "posts.author"]);
const sort = JsonApi.JsonApiQuerySort(["name", "email"]);
const fields = JsonApi.JsonApiQueryFields({ user: ["name", "email"], post: ["title"] });
const query = JsonApi.JsonApiQuery(
    { include, sort },
    { fields, page: JsonApi.JsonApiQueryPage({ size: Schema.optionalKey(Schema.String) }) },
);

// Inputs every comma-separated codec rejects.
const malformed = (value: string) => [`${value},`, `,${value}`, ` ${value}`, `${value} `, `${value},,${value}`];

describe("JsonApiQueryInclude", () => {
    it.each([
        ["posts", ["posts"]],
        ["posts,posts.author", ["posts", "posts.author"]],
        ["", []],
    ] as const)("decodes %j", (input, expected) => {
        assert.deepStrictEqual(decode(include, input), expected);
    });

    it.each(["Posts", "author", "posts.author.posts", "posts.", "posts,posts", ...malformed("posts")])("rejects %j", (input) => {
        assert.isUndefined(decode(include, input));
    });

    it.effect.prop("encodes every value back to it", [Schema.toType(include)], ([value]) => roundTrip(include, value));
});

describe("JsonApiQuerySort", () => {
    it.each([
        ["name", [{ field: "name", direction: "asc" }]],
        ["-name", [{ field: "name", direction: "desc" }]],
        ["name,-email", [{ field: "name", direction: "asc" }, { field: "email", direction: "desc" }]],
        ["", []],
    ] as const)("decodes %j", (input, expected) => {
        assert.deepStrictEqual(decode(sort, input), expected);
    });

    it.each(["Name", "posts", "-", "--name", "+name", "name,name", "-name,name", ...malformed("name")])("rejects %j", (input) => {
        assert.isUndefined(decode(sort, input));
    });

    it.effect.prop("encodes every value back to it", [Schema.toType(sort)], ([value]) => roundTrip(sort, value));
});

describe("JsonApiQuerySortField", () => {
    it("decodes a field and its direction", () => {
        const field = JsonApi.JsonApiQuerySortField(Schema.Literal("name"));
        assert.deepStrictEqual(decode(field, { field: "name", direction: "desc" }), { field: "name", direction: "desc" });
        assert.isUndefined(decode(field, { field: "name", direction: "down" }));
    });
});

describe("JsonApiQueryFields", () => {
    it.each([
        [{ user: "name" }, { user: ["name"] }],
        [{ user: "name,email", post: "title" }, { user: ["name", "email"], post: ["title"] }],
        [{ user: "" }, { user: [] }],
        [{}, {}],
    ] as const)("decodes %j", (input, expected) => {
        assert.deepStrictEqual(decode(fields, input), expected);
    });

    it.each([{ user: "title" }, { post: "name" }, { user: "name,name" }, ...malformed("name").map((user) => ({ user }))])("rejects %j", (input) => {
        assert.isUndefined(decode(fields, input));
    });

    it.effect.prop("encodes every value back to it", [Schema.toType(fields)], ([value]) => roundTrip(fields, value));
});

describe("JsonApiQuery", () => {
    it.each([
        [{}, {}],
        [{ sort: "-name" }, { sort: [{ field: "name", direction: "desc" }] }],
        [{ "page[size]": "2", "fields[user]": "name" }, { page: { size: "2" }, fields: { user: ["name"] } }],
    ] as const)("groups the family members of %j", (input, expected) => {
        assert.deepStrictEqual(decode(query, input), expected);
    });

    it.each([{ searchTerm: "ada" }, { "page[number]": "1" }, { "fields[comment]": "title" }, { page: "2" }, { "include[posts]": "" }])(
        "rejects the unknown parameter in %j",
        (input) => {
            assert.isUndefined(decode(query, input));
        },
    );

    // A family without members, e.g. `{ page: {} }`, has no wire form: it encodes to `{}`, the same request as no family.
    const hasNoEmptyFamily = Schema.makeFilter((value: { readonly [name: string]: unknown }) =>
        Object.values(value).every((member) => Array.isArray(member) || typeof member !== "object" || Object.keys(member as object).length > 0));

    it.effect.prop("encodes every value without an empty family back to it", [Schema.toType(query).check(hasNoEmptyFamily)], ([value]) =>
        roundTrip(query, value));
});

describe("JsonApiQueryKey", () => {
    it.each([
        [["sort"], "sort"],
        [["page", "size"], "page[size]"],
        [["filter", "author.name"], "filter[author.name]"],
    ] as const)("makes the wire key of %j", ([name, member], expected) => {
        assert.strictEqual(JsonApi.JsonApiQueryKey(name, member), expected);
    });
});
