import type { PostSchema, UserSchema } from "./registry";

type User = typeof UserSchema.Type;
type Post = typeof PostSchema.Type;

/** The fixture's rows. Each test file gets its own copy, as Vitest isolates files. User 3 has no posts. */
export const data: {
    readonly users: Array<User>;
    readonly posts: Array<Post>;
} = {
    users: [
        { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
        { id: "2", name: "Alan Turing", email: "alan@example.com" },
        { id: "3", name: "Grace Hopper", email: "grace@example.com" },
    ],
    posts: [
        { id: "1", title: "Notes on the Analytical Engine", authorId: "1" },
        { id: "2", title: "On Computable Numbers", authorId: "2" },
        { id: "3", title: "Computing Machinery and Intelligence", authorId: "2" },
    ],
};

const postsBy = (user: User) => data.posts.filter((post) => post.authorId === user.id);
const authorOf = (post: Post) => data.users.find((user) => user.id === post.authorId)!;

/** A user with its posts, and each post's author: every path `include` can name. */
export const loadUser = (user: User) => ({
    ...user,
    posts: postsBy(user).map((post) => ({ ...post, author: authorOf(post) })),
});

/** A post with its author, and the author's posts: every path `include` can name. */
export const loadPost = (post: Post) => {
    const author = authorOf(post);
    return { ...post, author: { ...author, posts: postsBy(author) } };
};
