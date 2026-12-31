/**
 * HttpApi middleware for JSON:API.
 *
 * @since 0.1.0
 */
import { Cause, Effect, ErrorReporter, Layer, Predicate, SchemaIssue } from "effect";
import { Headers, HttpMethod, HttpRouter, HttpServerRequest, HttpServerRespondable } from "effect/http";
import { HttpApiMiddleware, type HttpApiEndpoint, type HttpApiError } from "effect/http-api";
import * as Errors from "./Errors";
import * as JsonApi from "./JsonApi";
import * as MediaType from "./MediaType";

// =============================================================================
// Services
// =============================================================================

/**
 * Middleware that renders request decoding and response encoding failures as
 * JSON:API error documents, like `HttpApiMiddleware.ProblemDetails` does for
 * RFC 9457 problems. Provide it with {@link layerErrorDocument}.
 *
 * @remarks
 * It declares {@link Errors.BadRequest} at 400, {@link Errors.Conflict} at 409
 * and {@link Errors.InternalServerError} at 500, so the OpenAPI document knows
 * these responses.
 *
 * See {@link JsonApi.JsonApiErrorDocument}.
 *
 * @example
 * ```ts
 * const Api = HttpApi.make("api").add(Users).middleware(Middleware.ErrorDocument)
 *
 * const ApiLayer = HttpApiBuilder.layer(Api).pipe(
 *   Layer.provide(Middleware.layerErrorDocument())
 * )
 * // GET /users?sort=unknown
 * // 400 { "errors": [{ "status": "400", "title": "Bad Request. ...", "source": { "parameter": "sort" } }] }
 * ```
 *
 * @category services
 * @since 0.1.0
 */
export class ErrorDocument extends HttpApiMiddleware.Service<ErrorDocument>()("~jsonapi/Middleware/ErrorDocument", {
    error: [Errors.BadRequest, Errors.Conflict, Errors.InternalServerError],
}) { }

/**
 * Middleware that rejects requests whose media types this library can't
 * handle, before the query and body are decoded. Provide it with
 * {@link layerContentNegotiation}.
 *
 * @remarks
 * - `415` {@link Errors.UnsupportedMediaType} when a body's `Content-Type` is
 *   not one the endpoint declares, or is the JSON:API media type with a
 *   parameter other than `profile`.
 * - `406` {@link Errors.NotAcceptable} when `Accept` lists the JSON:API media
 *   type, but every listing has a parameter other than `profile`.
 * - No extensions are supported, so an `ext` parameter is rejected too.
 * - Like `HttpApi`, a body with no `Content-Type` is read as `application/json`.
 * - Every `415` is a JSON:API error document, rather than `HttpApi`'s plain text.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnsupportedMediaTypeParameters} and
 * {@link JsonApi.JsonApiBehaviour.NotAcceptable}.
 *
 * @example
 * ```ts
 * const Api = HttpApi.make("api").add(Users).middleware(Middleware.ContentNegotiation)
 *
 * const ApiLayer = HttpApiBuilder.layer(Api).pipe(
 *   Layer.provide(Middleware.layerContentNegotiation())
 * )
 * // GET /users with `Accept: application/vnd.api+json; version=1`
 * // 406 { "errors": [{ "status": "406", "title": "Not Acceptable. ...", "source": { "header": "Accept" } }] }
 * ```
 *
 * @category services
 * @since 0.1.0
 */
export class ContentNegotiation extends HttpApiMiddleware.Service<ContentNegotiation>()("~jsonapi/Middleware/ContentNegotiation", {
    error: [Errors.UnsupportedMediaType, Errors.NotAcceptable],
}) { }

// =============================================================================
// Layers
// =============================================================================

const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

type Source = JsonApi.JsonApiErrorSource["Type"];

// The wire key of a query value that failed to decode, from the path of its
// issue, or `undefined` for an empty path. A path through the wire keys
// starts with the key, e.g. `["page[size]"]` -> `page[size]`. A path through
// the decoded query starts with the parameter or family, then the member, as
// `JsonApi.JsonApiQuery` groups them, e.g. `["fields", "user", 0]` ->
// `fields[user]`; an array index is not a member, e.g. `["sort", 1]` -> `sort`.
const toQueryKey = ([name, member]: ReadonlyArray<PropertyKey>): string | undefined =>
    name === undefined ? undefined : JsonApi.JsonApiQueryKey(String(name), typeof member === "string" ? member : undefined);

// Which side failed, for each kind: a request that failed to decode, which
// is the client's fault, or a response that failed to encode, the server's.
// A request failure's `source` is where its first issue is: `parameter` for
// the query, `pointer` for the body, `header` for headers, none for path
// params, which have no source member in the spec.
const sides: {
    readonly [Kind in HttpApiError.HttpApiSchemaError["kind"]]:
    | { readonly side: "request"; readonly toSource: (path: ReadonlyArray<PropertyKey>) => Source | undefined }
    | { readonly side: "response" };
} = {
    Query: {
        side: "request",
        toSource: (path) => {
            const parameter = toQueryKey(path);
            return parameter === undefined ? undefined : { parameter };
        },
    },
    Payload: { side: "request", toSource: (path) => ({ pointer: JsonApi.toPointer(path) }) },
    Headers: { side: "request", toSource: ([header]) => (header === undefined ? undefined : { header: String(header) }) },
    Params: { side: "request", toSource: () => undefined },
    Body: { side: "response" },
    ResponseHeaders: { side: "response" },
};

// Whether a body failed at `/data/type` because it names another resource
// type: a string, so well-formed, but not the endpoint's. See
// `JsonApi.JsonApiBehaviour.CreateConflict` and `UpdateConflict`.
const isTypeConflict = (path: ReadonlyArray<PropertyKey>) =>
    path.length === 2 && path[0] === "data" && path[1] === "type"
        ? HttpServerRequest.HttpServerRequest.pipe(
            Effect.flatMap((request) => request.json),
            Effect.map((body) =>
                Predicate.hasProperty(body, "data")
                && Predicate.hasProperty(body.data, "type")
                && Predicate.isString(body.data.type)),
            Effect.orElseSucceed(() => false),
        )
        : Effect.succeed(false);

/**
 * Provides the {@link ErrorDocument} middleware: request decoding failures
 * become `400` {@link Errors.BadRequest}, response encoding failures `500`
 * {@link Errors.InternalServerError}.
 *
 * @remarks
 * - A `400`'s `source` points at the first invalid value: `parameter`,
 *   `pointer` or `header`. Only the first problem is reported: see
 *   {@link JsonApi.JsonApiBehaviour.MultipleErrors}.
 * - A body whose `data.type` is another resource type gets `409`
 *   {@link Errors.Conflict} instead, with `source.pointer` `/data/type`: see
 *   {@link JsonApi.JsonApiBehaviour.CreateConflict} and
 *   {@link JsonApi.JsonApiBehaviour.UpdateConflict}.
 * - A `500` has no detail, and the failure is sent to the error reporters.
 *
 * @category layers
 * @since 0.1.0
 */
export const layerErrorDocument = (options?: {
    /**
     * Adds the decoding issue's message to a `400` as `detail`.
     *
     * @remarks Defaults to `false`: the message can describe your schemas to clients.
     */
    readonly includeDetails?: boolean | undefined;
}): Layer.Layer<ErrorDocument> => {
    const includeDetails = options?.includeDetails === true;
    return HttpApiMiddleware.layerSchemaErrorTransform(ErrorDocument, (error) => {
        const failure = sides[error.kind];
        if (failure.side === "response") {
            return Effect.andThen(
                ErrorReporter.report(Cause.fail(error)),
                HttpServerRespondable.toResponse(new Errors.InternalServerError({})),
            );
        }
        const issue = formatIssues(error.cause.issue).issues[0];
        const path = (issue?.path ?? []).map((segment) => (typeof segment === "object" ? segment.key : segment));
        const source = failure.toSource(path);
        const fields = {
            ...(includeDetails && issue !== undefined ? { detail: issue.message } : {}),
            ...(source === undefined ? {} : { source }),
        };
        return Effect.flatMap(
            error.kind === "Payload" ? isTypeConflict(path) : Effect.succeed(false),
            (conflict) => Effect.fail(conflict ? new Errors.Conflict(fields) : new Errors.BadRequest(fields)),
        );
    });
};

// Whether `endpoint` declares a body of `contentType`'s media type, as
// `HttpApi` checks before it decodes the body.
const accepts = (endpoint: HttpApiEndpoint.Top, contentType: string): boolean => {
    const type = MediaType.toType(contentType);
    return Array.from(endpoint.payload.keys()).some((declared) => MediaType.toType(declared) === type);
};

/**
 * Provides the {@link ContentNegotiation} middleware.
 *
 * @example
 * ```ts
 * Layer.provide(Middleware.layerContentNegotiation({ allowCharset: true }))
 * ```
 *
 * @category layers
 * @since 0.1.0
 */
export const layerContentNegotiation = (options?: {
    /**
     * Accepts a `charset` parameter on the JSON:API media type, for clients that add one to every request.
     *
     * @remarks Defaults to `false`. Departs from the spec, which requires a `415` / `406`; bodies are read as UTF-8 whatever the `charset` says.
     */
    readonly allowCharset?: boolean | undefined;
}): Layer.Layer<ContentNegotiation> => {
    const isSupported = (mediaType: string) => MediaType.isSupported(mediaType, options);
    return Layer.succeed(ContentNegotiation, (httpEffect, { endpoint }) =>
        Effect.gen(function* () {
            const { headers, method } = yield* HttpServerRequest.HttpServerRequest;
            const contentType = headers["content-type"];
            if (
                (HttpMethod.hasBody(method) && endpoint.payload.size > 0 && !accepts(endpoint, contentType ?? "application/json"))
                || (contentType !== undefined && MediaType.isJsonApi(contentType) && !isSupported(contentType))
            ) {
                return yield* new Errors.UnsupportedMediaType({ source: { header: "Content-Type" } });
            }
            const jsonApiRanges = MediaType.toMediaRanges(headers["accept"] ?? "").filter(MediaType.isJsonApi);
            if (jsonApiRanges.length > 0 && !jsonApiRanges.some(isSupported)) {
                return yield* new Errors.NotAcceptable({ source: { header: "Accept" } });
            }
            return yield* httpEffect;
        }));
};

/**
 * Accepts request bodies sent as plain `application/json` as if they were
 * `application/vnd.api+json`, for every route, for clients that can't send
 * the JSON:API media type.
 *
 * @remarks
 * Endpoints keep declaring only the JSON:API media type, so the OpenAPI
 * document shows one request model. Responses are always JSON:API. See
 * {@link JsonApi.JsonApiBehaviour.MediaType}.
 *
 * @example
 * ```ts
 * const App = Layer.mergeAll(ApiLayer, Middleware.layerAcceptJson)
 * HttpRouter.serve(App)
 * ```
 *
 * @category layers
 * @since 0.1.0
 */
export const layerAcceptJson = HttpRouter.middleware(
    (httpEffect) =>
        Effect.updateService(httpEffect, HttpServerRequest.HttpServerRequest, (request) => {
            const contentType = request.headers["content-type"];
            return contentType !== undefined && MediaType.isJson(contentType)
                ? request.modify({ headers: Headers.set(request.headers, "content-type", MediaType.contentType) })
                : request;
        }),
    { global: true },
);
