/**
 * {@link Serializer.isSerializer}. The documents a serializer builds are in
 * the conformance suite; its types in `Serializer.test-d.ts`.
 */
import { assert, describe, it } from "@effect/vitest";
import { serializer } from "../test/fixture/serializer";
import * as Serializer from "./Serializer";

describe("Serializer.isSerializer", () => {
    it("is true for a serializer, false for a plain object", () => {
        assert.isTrue(Serializer.isSerializer(serializer));
        assert.isFalse(Serializer.isSerializer({ ...serializer }));
    });
});
