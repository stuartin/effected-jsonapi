import { Schema } from "effect";

export const PostSchema = Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    content: Schema.String,
    authorId: Schema.String
})
