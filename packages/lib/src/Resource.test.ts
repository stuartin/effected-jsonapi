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

const spec = OpenApi.fromApi(Api);
const schemas = Object.keys(spec.components.schemas);

// The property names of an OpenAPI object schema, e.g. its declared links.
type ObjectSchema = { readonly properties?: { readonly [name: string]: ObjectSchema } };
const keysOf = (schema: ObjectSchema | undefined): ReadonlyArray<string> => Object.keys(schema?.properties ?? {});
const schema = (name: string) => spec.components.schemas[name] as ObjectSchema;
const relationship = (type: string, name: string) => schema(`${type}.ResourceObject`).properties!.relationships!.properties![name];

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

describe("Resource OpenAPI members", () => {
    it("lists the links and meta an object declares, and no other", () => {
        assert.deepStrictEqual(keysOf(schema("user.Document").properties!.links), ["self", "describedby"]);
        assert.deepStrictEqual(keysOf(schema("post.Document").properties!.links), ["self"]);
        assert.deepStrictEqual(keysOf(schema("user.ResourceObject").properties!.links), ["self"]);
        assert.notInclude(keysOf(schema("user.ResourceObject")), "meta");
        assert.deepStrictEqual(keysOf(relationship("user", "posts")), ["data", "links", "meta"]);
        assert.deepStrictEqual(keysOf(relationship("user", "followers")), ["links"]);
        assert.deepStrictEqual(keysOf(relationship("post", "author")), ["data", "links"]);
    });

    it("lists each filter and page member as its own optional query parameter", () => {
        const parameters = spec.paths["/users"]!.get!.parameters as ReadonlyArray<{ readonly name: string; readonly required?: boolean }>;
        const families = parameters.filter(({ name }) => /^(filter|page)\[/.test(name));
        assert.includeMembers(families.map(({ name }) => name), ["filter[name]", "filter[posts.title]", "page[number]", "page[size]"]);
        assert.isTrue(families.every(({ required }) => required === false));
    });
});

describe("Resource.isResource", () => {
    it("is true for a resource, false for a plain object", () => {
        assert.isTrue(Resource.isResource(registry.resources.user));
        assert.isFalse(Resource.isResource({ ...registry.resources.user }));
    });
});
