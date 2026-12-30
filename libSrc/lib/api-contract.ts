import { Schema } from "effect";
import { Query, Page, JsonApiError, Document, Middleware } from "effect-jsonapi";
import { HttpApiGroup, HttpApiEndpoint, HttpApi } from "effect/http-api";
import { PostSchema, UserResource, UserSchema } from "./schema";

const ListUsersQuery = Query.schema(UserResource, {
    page: Page.numberSize({ defaultSize: 10, maxSize: 100 }),
    sort: ["name", "email"],
    filter: true,
});

// Docs examples. The generated schemas list every optional JSON:API member
// (jsonapi, links, meta, included, ...), so Scalar's auto-generated samples
// are noisy. An explicit example replaces that sample with a realistic payload.
// Define each annotated schema once and reuse it: an annotated and a plain copy
// of the same schema become two separate OpenAPI components.
const exampleUser = {
    type: "user",
    id: UserSchema.fields.id.make("123"),
    attributes: { name: "Ada Lovelace", email: "ada@example.com" },
    relationships: { posts: { data: [{ type: "post", id: PostSchema.fields.id.make("123") }] } },
} as const;

// A related resource as it appears in `included` when requested with ?include=posts.
const examplePost = {
    type: "post",
    id: PostSchema.fields.id.make("123"),
    attributes: {
        userId: UserSchema.fields.id.make("123"),
        title: "Notes on the Analytical Engine",
        content: "...",
    },
    relationships: { user: { data: { type: "user", id: UserSchema.fields.id.make("123") } } },
} as const;

const UserDocument = UserResource.Document.annotate({
    examples: [{ data: exampleUser, included: [examplePost] }],
});

const UserCollectionDocument = UserResource.CollectionDocument.annotate({
    examples: [{ data: [exampleUser], included: [examplePost] }],
});

const UserCreateDocument = UserResource.CreateDocument.annotate({
    examples: [{
        data: {
            type: "user",
            attributes: { name: "Ada Lovelace", email: "ada@example.com" },
        },
    }],
});

const UsersApiGroup = HttpApiGroup.make("users")
    .add(
        HttpApiEndpoint.get("list", "/", {
            query: ListUsersQuery,
            success: UserCollectionDocument,
        }),
        HttpApiEndpoint.get("get", "/:id", {
            params: { id: Schema.String },
            query: Query.schema(UserResource),
            success: UserDocument,
            error: JsonApiError.NotFound,
        }),
        HttpApiEndpoint.post("create", "/", {
            payload: UserCreateDocument,
            success: Document.successResponse(201)(UserDocument),
        }),
    )
    .prefix("/users");


export class Api extends HttpApi.make("api")
    .add(UsersApiGroup)
    .middleware(Middleware.ContentNegotiation)
    .middleware(Middleware.SchemaErrors)
{ }