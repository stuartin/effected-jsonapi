/**
 * JSON:API errors, as yieldable `Schema.Error` classes that encode to an
 * error document.
 *
 * See {@link JsonApi.JsonApiErrorObject} and {@link JsonApi.JsonApiErrorDocument}.
 *
 * @since 0.1.0
 */
import { Effect, ErrorReporter, Predicate, Schema, SchemaGetter, Struct, type Cause } from "effect";
import { HttpServerRespondable, HttpServerResponse } from "effect/http";
import * as JsonApi from "./JsonApi";
import * as MediaType from "./MediaType";

const TypeId = "~jsonapi/Errors/TaggedJsonApiError";

// =============================================================================
// Models
// =============================================================================

const fields = Struct.omit(JsonApi.JsonApiErrorObject.fields, ["status", "title"]);

/**
 * The error object members an error class sets per occurrence.
 *
 * @category models
 * @since 0.1.0
 */
export type ErrorFields = typeof fields;

/**
 * The schema of a {@link TaggedJsonApiError} class: {@link ErrorFields} on the
 * inside, an error document on the wire.
 *
 * @category models
 * @since 0.1.0
 */
export interface ErrorSchema extends Schema.decodeTo<Schema.Struct<ErrorFields>, JsonApi.JsonApiErrorDocument> {
    readonly fields: ErrorFields;
}

/**
 * The class returned by {@link TaggedJsonApiError}.
 *
 * @category models
 * @since 0.1.0
 */
export interface ErrorClass<Self, Tag extends string, Status extends number>
    extends Schema.Class<Self, ErrorSchema, Members<Tag, `${Status}`>> { }

// The members an error class adds to its instances.
type Members<Tag extends string, Status extends string> = Cause.YieldableError & HttpServerRespondable.Respondable & {
    readonly _tag: Tag;
    readonly status: Status;
    readonly title: string;
};

/**
 * An instance of any {@link TaggedJsonApiError} class.
 *
 * @category models
 * @since 0.1.0
 */
export type Any = Members<string, string> & Schema.Struct<ErrorFields>["Type"];

// =============================================================================
// Guards
// =============================================================================

/**
 * Returns `true` if the value is an instance of a {@link TaggedJsonApiError}
 * class.
 *
 * @category guards
 * @since 0.1.0
 */
export const isTaggedJsonApiError = (u: unknown): u is Any => Predicate.hasProperty(u, TypeId);

// =============================================================================
// Constructors
// =============================================================================

type MissingSelfGeneric = "Missing `Self` generic - use `class Self extends TaggedJsonApiError<Self>()(...)`";

// `A`, or a type error when the `Self` generic is missing.
type RequireSelf<Self, A> = [Self] extends [never] ? MissingSelfGeneric : A;

/**
 * Declares a JSON:API error as a yieldable error class. Endpoints that declare
 * the class respond with its `status` and a single-error document.
 *
 * @remarks
 * The `status` and `title` are fixed per class; the other error object
 * members are set per occurrence. Decoding takes the first error with the
 * class's `status`.
 *
 * @example
 * ```ts
 * class TooManyRequests extends TaggedJsonApiError<TooManyRequests>()("TooManyRequests", { status: 429, title: "Too Many Requests" }) {}
 *
 * new TooManyRequests({ detail: "Try again in 30 seconds" })
 * // 429 { "errors": [{ "status": "429", "title": "Too Many Requests", "detail": "Try again in 30 seconds" }] }
 * ```
 *
 * @category constructors
 * @since 0.1.0
 */
export const TaggedJsonApiError = <Self = never>() =>
    <const Tag extends string, const Status extends number>(
        tag: Tag,
        declaration: {
            /** The HTTP status code, the same for every occurrence. */
            readonly status: Status;
            /** A short summary of the problem, the same for every occurrence. */
            readonly title: string;
        },
    ): RequireSelf<Self, ErrorClass<Self, Tag, Status>> => {
        const { title } = declaration;
        const status = `${declaration.status}` as const;
        const inner = Schema.Struct(fields);
        const isStatus = (error: JsonApi.JsonApiErrorObject["Type"]) => error.status === status;
        const wire = JsonApi.JsonApiErrorDocument
            .check(Schema.makeFilter(({ errors }) => errors.some(isStatus) || `Expected an error with status "${status}"`))
            .annotate({ identifier: `error.${tag}`, description: title });
        // Only moves the fields in and out of a document; the class keeps `status` and `title`.
        const schema = Object.assign(
            wire.pipe(Schema.decodeTo(inner, {
                decode: SchemaGetter.transform(({ errors }) => {
                    const { status: _, title: __, ...error } = errors.find(isStatus)!;
                    return error;
                }),
                encode: SchemaGetter.transform((error) => ({ errors: [{ ...error, status, title }] as const })),
            })),
            { fields: inner.fields },
        );
        const encode = Schema.encodeUnknownEffect(schema);
        // `Schema.Error` only types plain structs; `schema` is one with a wire encoding.
        const Base = Schema.Error<any>(tag)(schema as unknown as Schema.Struct<ErrorFields>, {
            description: title,
            httpApiStatus: declaration.status,
            "~httpApiEncoding": MediaType.encoding,
        });
        Object.assign(Base.prototype, {
            [TypeId]: TypeId,
            _tag: tag,
            status,
            title,
            [ErrorReporter.ignore]: declaration.status < 500,
            [HttpServerRespondable.symbol](this: object) {
                return Effect.map(encode(this), (body) =>
                    HttpServerResponse.jsonUnsafe(body, { status: declaration.status, contentType: MediaType.contentType }));
            },
        });
        Object.defineProperty(Base.prototype, "message", {
            get(this: { readonly detail?: string }) {
                return this.detail ?? title;
            },
            configurable: true,
        });
        // `Schema.Error<any>` loses `Self`, and a class never matches the unresolved `RequireSelf`.
        return Base as unknown as RequireSelf<Self, ErrorClass<Self, Tag, Status>>;
    };

// =============================================================================
// Errors
// =============================================================================

/**
 * 400: the request is invalid, e.g. an unsupported `include` or `sort`. Set
 * `detail` and `source` (`parameter` for a query parameter) to say why.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnsupportedInclude},
 * {@link JsonApi.JsonApiBehaviour.UnsupportedSort} and
 * {@link JsonApi.JsonApiBehaviour.UnknownQueryParameters}.
 *
 * @category errors
 * @since 0.1.0
 */
export class BadRequest extends TaggedJsonApiError<BadRequest>()("BadRequest", {
    status: 400,
    title: "Bad Request. The request is invalid.",
}) { }

/**
 * 401: the request has no valid credentials.
 *
 * @category errors
 * @since 0.1.0
 */
export class Unauthorized extends TaggedJsonApiError<Unauthorized>()("Unauthorized", {
    status: 401,
    title: "Unauthorized. Due to missing or invalid authentication.",
}) { }

/**
 * 403: the request is understood but not allowed, e.g. a create request with
 * a client-generated `id` when the server doesn't support one.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnsupportedClientId} and
 * {@link JsonApi.JsonApiBehaviour.UnsupportedRequest}.
 *
 * @category errors
 * @since 0.1.0
 */
export class Forbidden extends TaggedJsonApiError<Forbidden>()("Forbidden", {
    status: 403,
    title: "Forbidden. The request is not allowed.",
}) { }

/**
 * 404: the resource, or a related resource a request references, does not
 * exist.
 *
 * See {@link JsonApi.JsonApiBehaviour.ResourceNotFound},
 * {@link JsonApi.JsonApiBehaviour.UpdateNotFound},
 * {@link JsonApi.JsonApiBehaviour.DeleteNotFound} and
 * {@link JsonApi.JsonApiBehaviour.RelatedResourceNotFound}.
 *
 * @category errors
 * @since 0.1.0
 */
export class NotFound extends TaggedJsonApiError<NotFound>()("NotFound", {
    status: 404,
    title: "Not Found. The requested resource was not found.",
}) { }

/**
 * 406: the `Accept` header lists the JSON:API media type, but only with
 * parameters the server does not support.
 *
 * See {@link JsonApi.JsonApiBehaviour.NotAcceptable}.
 *
 * @category errors
 * @since 0.1.0
 */
export class NotAcceptable extends TaggedJsonApiError<NotAcceptable>()("NotAcceptable", {
    status: 406,
    title: "Not Acceptable. The server cannot respond with an acceptable media type.",
}) { }

/**
 * 409: the request conflicts with the server's state, e.g. a create request
 * with a client-generated `id` that already exists, or a request whose `type`
 * or `id` does not match the endpoint's. Set `detail` and `source` to say why.
 *
 * See {@link JsonApi.JsonApiBehaviour.ClientIdConflict},
 * {@link JsonApi.JsonApiBehaviour.CreateConflict},
 * {@link JsonApi.JsonApiBehaviour.UpdateConflict} and
 * {@link JsonApi.JsonApiBehaviour.ConstraintConflict}.
 *
 * @category errors
 * @since 0.1.0
 */
export class Conflict extends TaggedJsonApiError<Conflict>()("Conflict", {
    status: 409,
    title: "Conflict. The request conflicts with the current state of the resource.",
}) { }

/**
 * 415: the request body's media type is not supported, e.g. the JSON:API
 * media type with a parameter other than `profile`.
 *
 * See {@link JsonApi.JsonApiBehaviour.UnsupportedMediaTypeParameters}.
 *
 * @category errors
 * @since 0.1.0
 */
export class UnsupportedMediaType extends TaggedJsonApiError<UnsupportedMediaType>()("UnsupportedMediaType", {
    status: 415,
    title: "Unsupported Media Type. The request body's media type is not supported.",
}) { }

/**
 * 422: the request is well-formed but can't be processed, e.g. a required
 * relationship sent as `null`. Set `detail` and `source` to say why.
 *
 * @category errors
 * @since 0.1.0
 */
export class UnprocessableEntity extends TaggedJsonApiError<UnprocessableEntity>()("UnprocessableEntity", {
    status: 422,
    title: "Unprocessable Entity. The request is well-formed but cannot be processed.",
}) { }

/**
 * 500: the server failed unexpectedly.
 *
 * @category errors
 * @since 0.1.0
 */
export class InternalServerError extends TaggedJsonApiError<InternalServerError>()("InternalServerError", {
    status: 500,
    title: "Internal Server Error. This is a problem with the server that you cannot fix.",
}) { }
