// Dotted paths, e.g. `author.name`, and the nested trees they make, e.g.
// `{ author: { name } }`. A member name has no `.`, so splitting is safe.

export interface Tree {
    readonly [name: string]: unknown;
}

// [["a.b", 1], ["c", 2]] -> { a: { b: 1 }, c: 2 }. An existing node is kept, so
// `["a", {}]` doesn't replace the subtree of an earlier `a.b`.
export const nest = (entries: Iterable<readonly [string, unknown]>): Tree => {
    const tree: { [name: string]: any } = {};
    for (const [path, value] of entries) {
        const names = path.split(".");
        const last = names.pop()!;
        names.reduce((node, name) => (node[name] ??= {}), tree)[last] ??= value;
    }
    return tree;
};

// { a: { b: 1 }, c: 2 } -> [["a.b", 1], ["c", 2]], stopping where `isLeaf` says.
export const flatten = (
    tree: Tree,
    isLeaf: (path: string, value: unknown) => boolean,
    prefix = "",
): Array<readonly [string, unknown]> =>
    Object.entries(tree).flatMap(([name, value]) => {
        const path = `${prefix}${name}`;
        return isLeaf(path, value) ? [[path, value] as const] : flatten(value as Tree, isLeaf, `${path}.`);
    });

// The node at `path`, or `undefined` when a segment is missing.
export const get = (tree: Tree | undefined, path: string): unknown =>
    path.split(".").reduce<unknown>((node, name) => (node as Tree | undefined)?.[name], tree);
