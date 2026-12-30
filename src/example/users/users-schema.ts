import { Schema } from "effect";

export const UserSchema = Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    email: Schema.String
})
