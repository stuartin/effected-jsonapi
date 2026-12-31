import type { PostSchema, UserSchema } from "./registry";

type User = typeof UserSchema.Type;
type Post = typeof PostSchema.Type;

/**
 * The fixture's rows. Each test file gets its own copy, as Vitest isolates
 * files. User 3 has no posts and no friends; user 1 is their own friend.
 * Only post 1 has an editor.
 */
export const data: {
    readonly users: Array<User>;
    readonly posts: Array<Post>;
    /** The friend ids of each user. */
    readonly friends: Record<string, ReadonlyArray<string>>;
    /** The editor id of each post that has one. */
    readonly editors: Record<string, string | undefined>;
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
    friends: { "1": ["1", "2"], "2": ["3"] },
    editors: { "1": "3" },
};

const postsBy = (user: User) => data.posts.filter((post) => post.authorId === user.id);
const authorOf = (post: Post) => data.users.find((user) => user.id === post.authorId)!;
const friendsOf = (user: User) => data.users.filter((friend) => data.friends[user.id]?.includes(friend.id));
const editorOf = (post: Post) => data.users.find((user) => user.id === data.editors[post.id]) ?? null;

// A related user with its own relationships: the second segment of a path.
const loadRelated = (user: User) => ({ ...user, posts: postsBy(user), friends: friendsOf(user) });

/** A user with its posts and friends, and theirs: every path `include` can name. */
export const loadUser = (user: User) => ({
    ...user,
    posts: postsBy(user).map((post) => ({ ...post, author: authorOf(post), editor: editorOf(post) })),
    friends: friendsOf(user).map(loadRelated),
});

/** A post with its author and editor, and theirs: every path `include` can name. */
export const loadPost = (post: Post) => {
    const editor = editorOf(post);
    return { ...post, author: loadRelated(authorOf(post)), editor: editor && loadRelated(editor) };
};

/** The editor of a post, loaded as `loadUser` loads a user, or `null`. */
export const loadEditor = (post: Post) => {
    const editor = editorOf(post);
    return editor && loadUser(editor);
};

type Filter = { readonly [key: string]: unknown } | undefined;

// Whether a row matches `filter`: each attribute equals its value, and a
// relationship matches when any related row does.
const matches = <A extends { readonly [key: string]: unknown }>(row: A, filter: Filter, related: (name: string, filter: Filter) => boolean) =>
    Object.entries(filter ?? {}).every(([key, value]) =>
        value === undefined || (typeof value === "object" && value !== null ? related(key, value as Filter) : row[key] === value));

/** Whether a user matches a decoded `filter`, e.g. `{ posts: { title } }`. */
export const userMatches = (user: User, filter: Filter): boolean =>
    matches(user, filter, (name, sub) =>
        name === "posts" ? postsBy(user).some((post) => postMatches(post, sub))
        : name === "friends" && friendsOf(user).some((friend) => userMatches(friend, sub)));

/** Whether a post matches a decoded `filter`, e.g. `{ author: { name } }`. */
export const postMatches = (post: Post, filter: Filter): boolean =>
    matches(post, filter, (name, sub) => {
        const user = name === "author" ? authorOf(post) : name === "editor" ? editorOf(post) : null;
        return user !== null && userMatches(user, sub);
    });

/** Rows sorted by each field in turn, as a decoded `sort` lists them. See `JsonApiBehaviour.SortOrder`. */
export const sortBy = <A>(rows: ReadonlyArray<A>, sort: ReadonlyArray<{ readonly field: string; readonly direction: "asc" | "desc" }> = []) =>
    [...rows].sort((a, b) => {
        for (const { field, direction } of sort) {
            const x = String(a[field as keyof A]);
            const y = String(b[field as keyof A]);
            if (x !== y) return (x < y ? -1 : 1) * (direction === "desc" ? -1 : 1);
        }
        return 0;
    });

/** Page `number` of `rows`, `size` rows a page. */
export const byNumber = <A>(rows: ReadonlyArray<A>, { number, size }: { readonly number: number; readonly size: number }) =>
    rows.slice((number - 1) * size, number * size);

/** The page of `rows` after `cursor`, an offset, and the cursors of the pages beside it. */
export const byCursor = <A>(rows: ReadonlyArray<A>, { cursor, size }: { readonly cursor?: string | undefined; readonly size: number }) => {
    const offset = Number(cursor ?? 0);
    return {
        rows: rows.slice(offset, offset + size),
        next: offset + size < rows.length ? String(offset + size) : null,
        prev: offset > 0 ? String(Math.max(0, offset - size)) : null,
    };
};
