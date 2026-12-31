/**
 * The compile-time checks of {@link Registry.make}: each type's `idKey` and
 * link names.
 */
import { Schema } from "effect";
import { describe, it } from "vitest";
import * as Registry from "./Registry";

const User = Schema.Struct({ id: Schema.String, slug: Schema.String, age: Schema.Number, nickname: Schema.optionalKey(Schema.String) });

describe("Registry.make", () => {
    it("takes an idKey that is a required string field", () => {
        Registry.make({ user: { model: User, idKey: "slug" } });
        // @ts-expect-error: encodes to a number
        Registry.make({ user: { model: User, idKey: "age" } });
        // @ts-expect-error: optional
        Registry.make({ user: { model: User, idKey: "nickname" } });
        // @ts-expect-error: without idKey, the model needs a string `id`
        Registry.make({ user: { model: Schema.Struct({ slug: Schema.String }) } });
    });

    it("takes only the link names each object can have", () => {
        Registry.make({ user: { model: User, document: { links: { self: true, describedby: true } }, resource: { links: { self: true } } } });
        // @ts-expect-error: a document has no `related` link
        Registry.make({ user: { model: User, document: { links: { related: true } } } });
        // @ts-expect-error: a resource object has no `describedby` link
        Registry.make({ user: { model: User, resource: { links: { describedby: true } } } });
    });
});
