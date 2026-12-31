/**
 * {@link Serializer.make}'s `baseUrl`, and {@link Serializer.isSerializer}.
 * The documents a serializer builds are in the conformance suite; its types
 * in `Serializer.test-d.ts`.
 */
import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";
import { serializer } from "../test/fixture/serializer";
import * as Registry from "./Registry";
import * as Serializer from "./Serializer";

const registry = Registry.make({
    user: {
        model: Schema.Struct({ id: Schema.String }),
        document: { links: { self: true, describedby: true } },
        resource: { links: { self: true } },
    },
});

// The links of a document built with `baseUrl`.
const linksWith = (baseUrl: string | undefined) => {
    const { links, data } = Serializer.make(registry, {
        baseUrl,
        resources: {
            user: {
                document: { links: { describedby: { href: "/schemas/user.json", title: "User" } } },
                resource: { links: { self: ({ model }) => `/users/${model.id}` } },
            },
        },
    }).user.toDocument({ id: "1" }, {}, { url: "http://localhost/users/1?sort=name" });
    return { document: links, resource: data!.links };
};

describe("Serializer.make", () => {
    it("joins baseUrl to every link path, and to a link object's href, with one /", () => {
        for (const baseUrl of ["https://api.example.com/v1", "https://api.example.com/v1/"]) {
            assert.deepStrictEqual(linksWith(baseUrl), {
                document: {
                    self: "https://api.example.com/v1/users/1?sort=name",
                    describedby: { href: "https://api.example.com/v1/schemas/user.json", title: "User" },
                },
                resource: { self: "https://api.example.com/v1/users/1" },
            });
        }
    });

    it("sends the paths alone without baseUrl", () => {
        assert.deepStrictEqual(linksWith(undefined), {
            document: { self: "/users/1?sort=name", describedby: { href: "/schemas/user.json", title: "User" } },
            resource: { self: "/users/1" },
        });
    });
});

describe("Serializer.isSerializer", () => {
    it("is true for a serializer, false for a plain object", () => {
        assert.isTrue(Serializer.isSerializer(serializer));
        assert.isFalse(Serializer.isSerializer({ ...serializer }));
    });
});
