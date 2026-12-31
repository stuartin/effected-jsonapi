/**
 * {@link Definition.validate}: the checks no jsonapi.org anchor covers. The
 * naming, id and relationship checks are conformance tests.
 */
import { assert, describe, it } from "@effect/vitest";
import { Schema } from "effect";
import * as Definition from "./Definition";

const definition = (overrides: Partial<Definition.Definition>): Definition.Definition => ({
    model: Schema.Struct({ id: Schema.String }),
    idKey: "id",
    relationships: {},
    queryParameters: {},
    document: {},
    resource: {},
    ...overrides,
});

describe("Definition.validate", () => {
    it("rejects a paginated resource whose document meta declares page", () => {
        assert.throws(
            () => Definition.validate({ user: definition({ queryParameters: { page: true }, document: { meta: Schema.Struct({ page: Schema.Number }) } }) }),
            /pagination strategy writes it/,
        );
    });

    it("accepts page in the document meta of a resource that isn't paginated", () => {
        assert.doesNotThrow(() => Definition.validate({ user: definition({ document: { meta: Schema.Struct({ page: Schema.Number }) } }) }));
    });
});
