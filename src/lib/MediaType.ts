/**
 * The JSON:API media type.
 *
 * See {@link JsonApi.JsonApiBehaviour.MediaType}.
 *
 * @since 0.1.0
 */
import { HttpApiSchema } from "effect/http-api";
import type * as JsonApi from "./JsonApi";

/**
 * The JSON:API media type, `application/vnd.api+json`.
 *
 * @category constants
 * @since 0.1.0
 */
export const contentType = "application/vnd.api+json";

// `value` split on `separator`, except inside a quoted string, e.g. the
// `ext="a b"` of a media type.
const splitUnquoted = (value: string, separator: string): Array<string> => {
    const parts = [""];
    let quoted = false;
    for (const char of value) {
        if (char === '"') quoted = !quoted;
        if (char === separator && !quoted) parts.push("");
        else parts[parts.length - 1] += char;
    }
    return parts;
};

// A media type's `type/subtype`, lowercased, and its parameter names,
// lowercased. In an `Accept` media range, `q` and what follows it are not
// media type parameters, so they are left out.
const parse = (mediaType: string): { readonly type: string; readonly parameters: ReadonlyArray<string> } => {
    const [type = "", ...parameters] = splitUnquoted(mediaType, ";");
    const names = parameters.map((parameter) => parameter.split("=")[0]!.trim().toLowerCase()).filter((name) => name !== "");
    const q = names.indexOf("q");
    return { type: type.trim().toLowerCase(), parameters: q === -1 ? names : names.slice(0, q) };
};

/**
 * The `type/subtype` of a media type, lowercased and without its parameters,
 * e.g. `"application/json"` for `"Application/JSON; charset=utf-8"`.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toType = (mediaType: string): string => parse(mediaType).type;

/**
 * Whether a media type is plain JSON, `application/json`, in any case and with
 * any parameters, e.g. `Application/JSON; charset=utf-8`.
 *
 * @category guards
 * @since 0.1.0
 */
export const isJson = (mediaType: string): boolean => toType(mediaType) === "application/json";

/**
 * Whether a media type, e.g. a `Content-Type` header or one media range of an
 * `Accept` header, is the JSON:API media type, in any case and with any
 * parameters.
 *
 * @category guards
 * @since 0.1.0
 */
export const isJsonApi = (mediaType: string): boolean => toType(mediaType) === contentType;

/**
 * Whether a JSON:API media type has only the parameters this library
 * supports: `profile`, and `charset` with `allowCharset: true`.
 *
 * @remarks
 * No extensions are supported, so any `ext` fails. An `Accept` media range's
 * `q` is not a media type parameter, so it is ignored.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnsupportedMediaTypeParameters} and
 * {@link JsonApi.JsonApiBehaviour.NotAcceptable}.
 *
 * @category guards
 * @since 0.1.0
 */
export const isSupported = (mediaType: string, options?: { readonly allowCharset?: boolean | undefined }): boolean =>
    parse(mediaType).parameters.every((name) => name === "profile" || (name === "charset" && options?.allowCharset === true));

/**
 * The media ranges of an `Accept` header, e.g.
 * `"application/vnd.api+json, application/json;q=0.5"` ->
 * `["application/vnd.api+json", "application/json;q=0.5"]`.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toMediaRanges = (accept: string): ReadonlyArray<string> =>
    splitUnquoted(accept, ",").map((range) => range.trim()).filter((range) => range !== "");

/**
 * The response encoding of a JSON:API body, for schemas that take it as an
 * annotation, e.g. error classes. Other schemas use {@link asJsonApi}.
 *
 * @category encoding
 * @since 0.1.0
 */
export const encoding: HttpApiSchema.ResponseEncoding = { _tag: "Json", contentType };

/**
 * Sends or receives a body as JSON with the JSON:API media type.
 *
 * @category encoding
 * @since 0.1.0
 */
export const asJsonApi = HttpApiSchema.asJson({ contentType });
