/**
 * The media type parsing matrix: {@link MediaType.toType},
 * {@link MediaType.isJson}, {@link MediaType.isJsonApi},
 * {@link MediaType.isSupported} and {@link MediaType.toMediaRanges}. How a
 * server answers each header is in the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import * as MediaType from "./MediaType";

const jsonApi = MediaType.contentType;

describe("MediaType.toType", () => {
    it.each([
        ["application/json", "application/json"],
        ["Application/JSON; charset=utf-8", "application/json"],
        [`  ${jsonApi} ;profile="a"`, jsonApi],
    ])("reads %j as %j", (mediaType, type) => {
        assert.strictEqual(MediaType.toType(mediaType), type);
    });
});

describe("MediaType.isJson and isJsonApi", () => {
    it.each([
        ["application/json", true, false],
        ["APPLICATION/JSON; charset=utf-8", true, false],
        [jsonApi, false, true],
        [`Application/Vnd.Api+Json; ext="a"`, false, true],
        ["text/plain", false, false],
    ] as const)("%j", (mediaType, json, jsonApiType) => {
        assert.strictEqual(MediaType.isJson(mediaType), json);
        assert.strictEqual(MediaType.isJsonApi(mediaType), jsonApiType);
    });
});

describe("MediaType.isSupported", () => {
    it.each([
        jsonApi,
        `${jsonApi}; profile="https://example.com/a"`,
        `${jsonApi}; Profile="https://example.com/a"`,
        `${jsonApi}; profile="a;ext=b"`,
        // `q` and what follows it aren't media type parameters.
        `${jsonApi}; q=0.5`,
        `${jsonApi}; q=0.5; ext="a"`,
    ])("accepts %j", (mediaType) => {
        assert.isTrue(MediaType.isSupported(mediaType));
    });

    it.each([`${jsonApi}; ext="https://example.com/ext"`, `${jsonApi}; version=1`, `${jsonApi}; charset=utf-8`, `${jsonApi}; profile="a"; ext="b"`])(
        "rejects %j",
        (mediaType) => {
            assert.isFalse(MediaType.isSupported(mediaType));
        },
    );

    it("accepts charset with allowCharset", () => {
        assert.isTrue(MediaType.isSupported(`${jsonApi}; charset=utf-8`, { allowCharset: true }));
        assert.isFalse(MediaType.isSupported(`${jsonApi}; ext="a"`, { allowCharset: true }));
    });
});

describe("MediaType.toMediaRanges", () => {
    it.each([
        ["", []],
        [`${jsonApi}, application/json;q=0.5`, [jsonApi, "application/json;q=0.5"]],
        [` ${jsonApi} ,, text/plain `, [jsonApi, "text/plain"]],
        [`${jsonApi}; ext="a,b", text/plain`, [`${jsonApi}; ext="a,b"`, "text/plain"]],
    ] as const)("splits %j", (accept, ranges) => {
        assert.deepStrictEqual(MediaType.toMediaRanges(accept), ranges);
    });
});
