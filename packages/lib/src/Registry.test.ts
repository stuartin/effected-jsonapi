/**
 * {@link Registry.make}'s resources and relationships, and
 * {@link Registry.isRegistry}. Its validation is in the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";
import * as Registry from "./Registry";

const make = () => Registry.make({ user: { model: Schema.Struct({ id: Schema.String, name: Schema.String }) } });

describe("Registry.make", () => {
    it("builds its resources once, on first read", () => {
        const registry = make();
        assert.strictEqual(registry.resources, registry.resources);
    });

    it("returns a new registry from relationships, leaving the original as it was", () => {
        const original = make();
        const related = original.relationships({ user: (r) => ({ friends: r.many("user") }) });
        assert.notStrictEqual<unknown>(related, original);
        assert.deepStrictEqual(Object.keys(original.definitions.user.relationships), []);
        assert.deepStrictEqual(Object.keys(related.definitions.user.relationships), ["friends"]);
    });

    it("replaces the relationships defined before", () => {
        const registry = make()
            .relationships({ user: (r) => ({ friends: r.many("user") }) })
            .relationships({ user: (r) => ({ manager: r.one("user") }) });
        assert.deepStrictEqual(Object.keys(registry.definitions.user.relationships), ["manager"]);
    });
});

describe("Registry.isRegistry", () => {
    it("is true for a registry, false for a plain object", () => {
        assert.isTrue(Registry.isRegistry(make()));
        assert.isFalse(Registry.isRegistry({ definitions: {} }));
    });
});
