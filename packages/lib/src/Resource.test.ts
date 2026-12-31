/**
 * The OpenAPI output of {@link Resource.fromDefinitions}, and
 * {@link Resource.isResource}. The documents a server sends are in the
 * conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { OpenApi } from "effect/http-api";
import { Api } from "../test/fixture/api";
import { registry } from "../test/fixture/registry";
import * as Resource from "./Resource";

const schemas = Object.keys(OpenApi.fromApi(Api).components.schemas);

describe("Resource OpenAPI schemas", () => {
    it.each(["Identifier", "ResourceObject", "Document", "DocumentCollection", "DocumentCreate", "DocumentUpdate"])(
        "names each type's %s after the type",
        (name) => {
            assert.includeMembers(schemas, [`user.${name}`, `post.${name}`]);
        },
    );

    it("shares each schema, so OpenAPI has no numbered copies", () => {
        assert.deepStrictEqual(schemas.filter((name) => /_\d+$/.test(name)), []);
    });
});

describe("Resource.isResource", () => {
    it("is true for a resource, false for a plain object", () => {
        assert.isTrue(Resource.isResource(registry.resources.user));
        assert.isFalse(Resource.isResource({ ...registry.resources.user }));
    });
});
