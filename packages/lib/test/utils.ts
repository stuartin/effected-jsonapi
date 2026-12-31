import { Context, Effect, Predicate, Schema } from "effect";
import * as Registry from "effected-jsonapi/Registry";
import * as JsonApi from "../src/JsonApi";

/** The JSON:API media type, sent by default on every request. */
export const jsonApi = "application/vnd.api+json";

/** The fixture API as a web handler. Provided by `fixture/layer.ts`. */
export class Client extends Context.Service<Client, {
    readonly fetch: (request: Request) => Promise<Response>;
}>()("test/Client") { }

export interface RequestOptions {
    /** Replaces the default `Accept` and `Content-Type`; `undefined` removes a header. */
    readonly headers?: { readonly [name: string]: string | undefined };
    /** Sent as JSON. */
    readonly body?: unknown;
    /** The document a success body must decode to, e.g. `registry.resources.user.Document`. */
    readonly schema?: Schema.Top;
}

export interface Result {
    readonly status: number;
    readonly headers: Headers;
    readonly body: unknown;
}

// Decodes `body` against `schema`, rejecting members the schema doesn't declare.
const decode = (schema: Schema.Top, body: unknown) =>
    Schema.decodeUnknownEffect(schema as Schema.Codec<unknown>, { onExcessProperty: "error" })(body).pipe(Effect.orDie);

/**
 * Sends a request to the fixture API. An error body is decoded as a
 * `JsonApiErrorDocument`, a success body as `options.schema`: a body that
 * doesn't decode fails the test.
 */
export const request = Effect.fn("request")(function* (method: string, path: string, options: RequestOptions = {}) {
    const { fetch } = yield* Client;
    const headers = new Headers();
    const defaults = { accept: jsonApi, ...(options.body !== undefined && { "content-type": jsonApi }) };
    for (const [name, value] of Object.entries({ ...defaults, ...options.headers })) {
        if (value !== undefined) headers.set(name, value);
    }
    const response = yield* Effect.promise(() =>
        fetch(new Request(`http://localhost${path}`, {
            method,
            headers,
            ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
        })));
    const text = yield* Effect.promise(() => response.text());
    const body: unknown = text === "" ? undefined : JSON.parse(text);

    if (Predicate.hasProperty(body, "errors")) {
        yield* decode(JsonApi.JsonApiErrorDocument, body);
    } else if (body !== undefined) {
        if (options.schema === undefined) return yield* Effect.die(`${method} ${path}: pass the schema its ${response.status} body must decode to`);
        yield* decode(options.schema, body);
    }
    return { status: response.status, headers: response.headers, body } satisfies Result;
});

/**
 * A thunk that makes a registry from `resources` and `relationships`, typed
 * loosely so a test can pass what the types reject, e.g. an invalid name.
 */
export const makeRegistry = (
    resources: { readonly [type: string]: unknown },
    relationships?: { readonly [type: string]: (r: any) => unknown },
) => () => {
    const registry = Registry.make(resources as never) as { relationships: (input: unknown) => unknown };
    return relationships === undefined ? registry : registry.relationships(relationships);
};

/** The `source` of an error document's first error. */
export const sourceOf = (body: unknown): unknown => (body as { readonly errors: ReadonlyArray<{ readonly source?: unknown }> }).errors[0]?.source;

/** The ids of a document's primary data, in order. */
export const idsOf = (body: unknown): ReadonlyArray<string> =>
    ([] as ReadonlyArray<{ readonly id: string }>).concat((body as { readonly data: never }).data).map(({ id }) => id);
