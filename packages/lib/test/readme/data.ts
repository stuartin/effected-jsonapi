// The data access the README's `app.ts` imports, which the README leaves to the reader.
import { Effect } from "effect";
import { registry } from "./registry.ts";

type User = typeof registry.definitions.user.model.Type;
type Post = typeof registry.definitions.post.model.Type;
type Filter = (typeof registry.resources.post.QueryParametersCollection.Type)["filter"];

const users: ReadonlyArray<User> = [
    { id: "1", name: "Ada Lovelace" },
    { id: "2", name: "Alan Turing" },
];

const posts: ReadonlyArray<Post> = [
    { id: "1", title: "Notes on the Analytical Engine", authorId: "1" },
    { id: "2", title: "On Computable Numbers", authorId: "2" },
    { id: "3", title: "demo", authorId: "2" },
];

const authorOf = (post: Post) => users.find((user) => user.id === post.authorId)!;

// A post, with its author when `include.author` is set.
const load = (post: Post, include: { readonly author: boolean }) => (include.author ? { ...post, author: authorOf(post) } : post);

// Whether a post matches a decoded `filter`: each attribute, and its author's, equal.
const matches = (post: Post, filter: Filter = {}) => {
    const { author, ...attributes } = filter;
    return Object.entries(attributes).every(([key, value]) => post[key as keyof Post] === value)
        && Object.entries(author ?? {}).every(([key, value]) => authorOf(post)[key as keyof User] === value);
};

export const findPost = (id: string, include: { readonly author: boolean }) =>
    Effect.sync(() => {
        const post = posts.find((post) => post.id === id);
        return post && load(post, include);
    });

export const listPosts = (filter: Filter, number: number, size: number, include: { readonly author: boolean }) =>
    Effect.sync(() => {
        const matching = posts.filter((post) => matches(post, filter));
        return { posts: matching.slice((number - 1) * size, number * size).map((post) => load(post, include)), total: matching.length };
    });
