/**
 * {@link Errors.TaggedJsonApiError}, the error classes and
 * {@link Errors.isTaggedJsonApiError}. The error documents a server sends are
 * in the conformance suite.
 */
import { assert, describe, it } from "@effect/vitest";
import { ErrorReporter, Schema } from "effect";
import * as Errors from "./Errors";

class TooManyRequests extends Errors.TaggedJsonApiError<TooManyRequests>()("TooManyRequests", { status: 429, title: "Too Many Requests" }) { }

const encode = Schema.encodeUnknownSync(TooManyRequests as unknown as Schema.Codec<unknown, unknown>);
const decode = Schema.decodeUnknownSync(TooManyRequests as unknown as Schema.Codec<TooManyRequests, unknown>);

describe("Errors.TaggedJsonApiError", () => {
    it("makes a class with its tag, status and title", () => {
        const error = new TooManyRequests({});
        assert.strictEqual(error._tag, "TooManyRequests");
        assert.strictEqual(error.status, "429");
        assert.strictEqual(error.title, "Too Many Requests");
    });

    it("uses detail as the message, or the title without it", () => {
        assert.strictEqual(new TooManyRequests({ detail: "Try again in 30 seconds" }).message, "Try again in 30 seconds");
        assert.strictEqual(new TooManyRequests({}).message, "Too Many Requests");
    });

    it("encodes to a document with one error, adding its status and title", () => {
        assert.deepStrictEqual(encode(new TooManyRequests({ detail: "Slow down", code: "rate" })), {
            errors: [{ detail: "Slow down", code: "rate", status: "429", title: "Too Many Requests" }],
        });
    });

    it("decodes the first error with its status", () => {
        const error = decode({ errors: [{ status: "400", detail: "Other" }, { status: "429", detail: "Slow down" }] });
        assert.strictEqual(error.detail, "Slow down");
        assert.throws(() => decode({ errors: [{ status: "400" }] }));
    });

    it("reports only server errors", () => {
        const ignored = (error: object) => (error as { readonly [ErrorReporter.ignore]?: boolean })[ErrorReporter.ignore];
        assert.isTrue(ignored(new TooManyRequests({})));
        assert.isFalse(ignored(new Errors.InternalServerError({})));
    });
});

describe("Errors classes", () => {
    it.each([
        [Errors.BadRequest, "400"],
        [Errors.Unauthorized, "401"],
        [Errors.Forbidden, "403"],
        [Errors.NotFound, "404"],
        [Errors.NotAcceptable, "406"],
        [Errors.Conflict, "409"],
        [Errors.UnsupportedMediaType, "415"],
        [Errors.UnprocessableEntity, "422"],
        [Errors.InternalServerError, "500"],
    ] as const)("%o has status %s", (ErrorClass, status) => {
        assert.strictEqual(new ErrorClass({}).status, status);
    });
});

describe("Errors.isTaggedJsonApiError", () => {
    it("is true for an error class instance, false for other errors", () => {
        assert.isTrue(Errors.isTaggedJsonApiError(new Errors.NotFound({})));
        assert.isFalse(Errors.isTaggedJsonApiError(new Error("Not Found")));
        assert.isFalse(Errors.isTaggedJsonApiError({ status: "404", title: "Not Found" }));
    });
});
