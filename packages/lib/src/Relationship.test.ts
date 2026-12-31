/**
 * {@link Relationship.one}, {@link Relationship.many}, their guards and
 * {@link Relationship.toLinkage}. The linkage a server sends is in the
 * conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { Exit, Schema } from "effect";
import * as JsonApi from "./JsonApi";
import * as Relationship from "./Relationship";

const identifier = JsonApi.JsonApiIdentifier("user", Schema.String);
const decode = (schema: Schema.Top, input: unknown) => Schema.decodeUnknownExit(schema as Schema.Codec<unknown, unknown>)(input);

describe("Relationship guards", () => {
    it("isRelationship is true for one and many, false for a plain object", () => {
        assert.isTrue(Relationship.isRelationship(Relationship.one("user")));
        assert.isTrue(Relationship.isRelationship(Relationship.many("user")));
        assert.isFalse(Relationship.isRelationship({ ...Relationship.one("user") }));
    });

    it("isToOne and isToMany tell one from many", () => {
        assert.isTrue(Relationship.isToOne(Relationship.one("user")));
        assert.isFalse(Relationship.isToOne(Relationship.many("user")));
        assert.isTrue(Relationship.isToMany(Relationship.many("user")));
    });

    it("isRequired is true only for a required to-one", () => {
        assert.isTrue(Relationship.isRequired(Relationship.one("user", { required: true })));
        assert.isFalse(Relationship.isRequired(Relationship.one("user")));
        assert.isFalse(Relationship.isRequired(Relationship.many("user")));
    });

    it("hasData is false only with data: false", () => {
        assert.isTrue(Relationship.hasData(Relationship.many("user")));
        assert.isFalse(Relationship.hasData(Relationship.many("user", { data: false, links: { related: true } })));
    });
});

describe("Relationship.toLinkage", () => {
    it("is an identifier or null for a to-one", () => {
        const linkage = Relationship.toLinkage(Relationship.one("user"), identifier);
        assert.isTrue(Exit.isSuccess(decode(linkage, { type: "user", id: "1" })));
        assert.isTrue(Exit.isSuccess(decode(linkage, null)));
    });

    it("is never null for a required to-one", () => {
        assert.isTrue(Exit.isFailure(decode(Relationship.toLinkage(Relationship.one("user", { required: true }), identifier), null)));
    });

    it("is an array of identifiers for a to-many", () => {
        const linkage = Relationship.toLinkage(Relationship.many("user"), identifier);
        assert.isTrue(Exit.isSuccess(decode(linkage, [])));
        assert.isTrue(Exit.isSuccess(decode(linkage, [{ type: "user", id: "1" }])));
        assert.isTrue(Exit.isFailure(decode(linkage, null)));
    });
});
