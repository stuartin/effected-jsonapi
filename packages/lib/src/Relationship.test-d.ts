/**
 * The types of {@link Relationship.Builder}, and the type-level facts about a
 * relationship.
 */
import { Schema } from "effect";
import { describe, expectTypeOf, it } from "vitest";
import * as Registry from "./Registry";
import * as Relationship from "./Relationship";

const registry = Registry.make({
    user: { model: Schema.Struct({ id: Schema.String }) },
    post: { model: Schema.Struct({ id: Schema.String }) },
});

describe("Relationship.Builder", () => {
    it("points only to the registry's types", () => {
        registry.relationships({ post: (r) => ({ author: r.one("user") }) });
        // @ts-expect-error: `comment` isn't registered
        registry.relationships({ post: (r) => ({ comments: r.many("comment") }) });
    });

    it("takes only the self and related links", () => {
        Relationship.many("post", { links: { self: true, related: true } });
        // @ts-expect-error: a relationship object has no `describedby` link
        Relationship.many("post", { links: { describedby: true } });
        // @ts-expect-error: only a to-one can be required
        Relationship.many("post", { required: true });
    });
});

describe("Relationship type-level utilities", () => {
    it("IsRequired is true only for a required to-one", () => {
        expectTypeOf<Relationship.IsRequired<Relationship.ToOne<"user", { readonly required: true }>>>().toEqualTypeOf<true>();
        expectTypeOf<Relationship.IsRequired<Relationship.ToOne<"user">>>().toEqualTypeOf<false>();
        expectTypeOf<Relationship.IsRequired<Relationship.ToMany<"user">>>().toEqualTypeOf<false>();
    });

    it("HasData is false only with data: false", () => {
        expectTypeOf<Relationship.HasData<Relationship.ToMany<"user">>>().toEqualTypeOf<true>();
        expectTypeOf<Relationship.HasData<Relationship.ToMany<"user", { readonly data: false }>>>().toEqualTypeOf<false>();
    });

    it("DataNames keeps the relationships whose linkage responses send", () => {
        type Rs = { readonly posts: Relationship.ToMany<"post">; readonly followers: Relationship.ToMany<"user", { readonly data: false }> };
        expectTypeOf<Relationship.DataNames<Rs>>().toEqualTypeOf<"posts">();
    });
});
