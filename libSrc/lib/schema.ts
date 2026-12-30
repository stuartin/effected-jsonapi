import { Schema } from "effect";
import { Resource, Relationship } from "effect-jsonapi";

// JSON:API forbids `id` as an attribute: it is a top-level resource member.
const omitId = <F extends { readonly id: unknown }>({ id: _id, ...rest }: F): Omit<F, "id"> => rest;

export const UserSchema = Schema.Struct({
    id: Schema.String.pipe(Schema.brand("user")),
    name: Schema.String,
    email: Schema.String
})

export const UserResource = Resource.make("user", {
    id: UserSchema.fields.id,
    attributes: omitId(UserSchema.fields),
    relationships: {
        posts: Relationship.toMany(() => PostResource)
    }
})

export const PostSchema = Schema.Struct({
    id: Schema.String.pipe(Schema.brand("post")),
    userId: UserSchema.fields.id,
    title: Schema.String,
    content: Schema.String
})

export const PostResource = Resource.make("post", {
    id: PostSchema.fields.id,
    attributes: omitId(PostSchema.fields),
    relationships: {
        user: Relationship.toOne((): Resource.Any => UserResource, { nullable: false }),
        tags: Relationship.toMany(() => TagResource)
    }
})

export const TagSchema = Schema.Struct({
    id: Schema.String.pipe(Schema.brand("tag")),
    name: Schema.String,
})

export const TagResource = Resource.make("tag", {
    id: TagSchema.fields.id,
    attributes: omitId(TagSchema.fields),
    relationships: {
        posts: Relationship.toMany((): Resource.Any => PostResource)
    }
})


UserResource.Document