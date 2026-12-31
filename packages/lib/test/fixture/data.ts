import type { PostSchema, UserSchema } from "./registry";

/** The fixture's rows. Each test file gets its own copy, as Vitest isolates files. */
export const data: {
    readonly users: Array<typeof UserSchema.Type>;
    readonly posts: Array<typeof PostSchema.Type>;
} = {
    users: [
        { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
        { id: "2", name: "Alan Turing", email: "alan@example.com" },
    ],
    posts: [
        { id: "1", title: "Notes on the Analytical Engine", authorId: "1" },
        { id: "2", title: "On Computable Numbers", authorId: "2" },
        { id: "3", title: "Computing Machinery and Intelligence", authorId: "2" },
    ],
};
