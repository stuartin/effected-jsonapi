import { PostSchema } from "./posts/posts-schema"
import { UserSchema } from "./users/users-schema"

/**
 * An in-memory stand-in for a database, shaped like Drizzle v2's relational
 * queries: `db.query.<table>.findMany / findFirst / count` and
 * `db.mutation.<table>.insert / update / delete`, with `.return({ include })` to
 * read back what an insert or update wrote, and `include` in place of
 * Drizzle's `with`, as JSON:API names it. Resets on restart.
 *
 * @example
 * ```ts
 * db.query.posts.findFirst({
 *   where: { id: "1", author: { name: "Ada Lovelace" } },
 *   columns: { id: true, title: true },
 *   orderBy: { title: "asc" },
 *   limit: 4,
 *   offset: 20,
 *   include: { author: { columns: { id: true, name: true }, include: { posts: true } } },
 * })
 * ```
 */

// =============================================================================
// Schema
// =============================================================================

type Tables = {
    readonly users: typeof UserSchema.Type
    readonly posts: typeof PostSchema.Type
}

type TableName = keyof Tables

type Row<T extends TableName> = Tables[T]

interface Relation {
    readonly table: TableName
    readonly many: boolean
    // For a to-one: whether it may be missing, e.g. from a nullable foreign key.
    readonly nullable?: boolean
    // `row[from] === other[to]`
    readonly from: string
    readonly to: string
}

const relations = {
    users: {
        posts: { table: "posts", many: true, from: "id", to: "authorId" },
    },
    posts: {
        author: { table: "users", many: false, nullable: false, from: "authorId", to: "id" },
    },
} as const satisfies { readonly [T in TableName]: { readonly [name: string]: Relation } }

type Relations = typeof relations

type Target<T extends TableName, R extends keyof Relations[T]> = Relations[T][R] extends { readonly table: infer U extends TableName } ? U : never

const data: { [T in TableName]: Array<Row<T>> } = {
    users: [
        { id: "1", name: "Ada Lovelace", email: "ada@example.com" },
        { id: "2", name: "Alan Turing", email: "alan@example.com" },
        { id: "3", name: "Grace Hopper", email: "grace@example.com" },
    ],
    posts: [
        { id: "1", title: "Notes on the Analytical Engine", content: "...", authorId: "1" },
        { id: "2", title: "On Computable Numbers", content: "...", authorId: "2" },
        { id: "3", title: "Computing Machinery and Intelligence", content: "...", authorId: "2" },
        { id: "4", title: "The First Compiler", content: "...", authorId: "3" },
        { id: "5", title: "A Bug in the Relay", content: "...", authorId: "3" },
        { id: "6", title: "Sketch of the Analytical Engine", content: "...", authorId: "1" },
        { id: "6", title: "demo", content: "...", authorId: "2" },
    ],
}

// =============================================================================
// Options
// =============================================================================

/** Equality on columns, and on related rows: a to-many relation matches when any related row does. `undefined` is ignored. */
export type Where<T extends TableName> =
    & { readonly [K in keyof Row<T>]?: Row<T>[K] | undefined }
    & { readonly [R in keyof Relations[T]]?: Where<Target<T, R>> | undefined }

export interface FindOptions<T extends TableName> {
    readonly where?: Where<T> | undefined
    /** Only the columns set to `true`. Every column when left out. */
    readonly columns?: { readonly [K in keyof Row<T>]?: boolean } | undefined
    /** Sorted by each column in turn. */
    readonly orderBy?: { readonly [K in keyof Row<T>]?: "asc" | "desc" } | undefined
    readonly limit?: number | undefined
    readonly offset?: number | undefined
    /** The related rows to load, by relation: `true` for every column, or their own options. `false` loads none. */
    readonly include?: { readonly [R in keyof Relations[T]]?: boolean | FindOptions<Target<T, R>> } | undefined
}

/**
 * A row as `O` selects it: its `columns`, and each relation in `include`. A
 * relation that may be `false` or `undefined` in `include`, e.g.
 * `{ author: QueryParameters.hasInclude(query, "author") && {} }`, may be left out.
 */
export type Result<T extends TableName, O> =
    & Columns<T, O>
    & { readonly [R in keyof Include<O> as MaybeSkipped<Include<O>[R]> extends true ? never : R]: Loaded<T, R, Include<O>[R]> }
    & { readonly [R in keyof Include<O> as MaybeSkipped<Include<O>[R]> extends true ? R : never]?: Loaded<T, R, Include<O>[R]> }

type MaybeSkipped<Options> = [Extract<Options, false | undefined>] extends [never] ? false : true

// The rows of relation `R`, loaded with `options`.
type Loaded<T extends TableName, R, Options> = R extends keyof Relations[T]
    ? Relations[T][R] extends { readonly many: true }
    ? Array<Result<Target<T, R>, Exclude<Options, false | undefined>>>
    : Relations[T][R] extends { readonly nullable: false }
    ? Result<Target<T, R>, Exclude<Options, false | undefined>>
    : Result<Target<T, R>, Exclude<Options, false | undefined>> | null
    : never

type Columns<T extends TableName, O> = O extends { readonly columns: infer C }
    ? Pick<Row<T>, { [K in keyof C]: C[K] extends true ? K : never }[keyof C] & keyof Row<T>>
    : Row<T>

type Include<O> = O extends { readonly include: infer I } ? NonNullable<I> : {}

// =============================================================================
// Queries
// =============================================================================

type AnyRow = { readonly [column: string]: unknown }
type AnyOptions = {
    readonly where?: { readonly [key: string]: unknown } | undefined
    readonly columns?: { readonly [column: string]: boolean | undefined } | undefined
    readonly orderBy?: { readonly [column: string]: "asc" | "desc" | undefined } | undefined
    readonly limit?: number | undefined
    readonly offset?: number | undefined
    readonly include?: { readonly [relation: string]: boolean | AnyOptions | undefined } | undefined
}

const rowsOf = (table: TableName): Array<AnyRow> => data[table]
const relationOf = (table: TableName, name: string): Relation | undefined => (relations[table] as { readonly [name: string]: Relation })[name]

// The rows of `relation` that `row` points to.
const relatedOf = (relation: Relation, row: AnyRow): Array<AnyRow> =>
    rowsOf(relation.table).filter((other) => other[relation.to] === row[relation.from])

const matches = (table: TableName, row: AnyRow, where: AnyOptions["where"] = {}): boolean =>
    Object.entries(where).every(([key, value]) => {
        if (value === undefined) return true
        const relation = relationOf(table, key)
        if (relation === undefined) return row[key] === value
        return relatedOf(relation, row).some((other) => matches(relation.table, other, value as AnyOptions["where"]))
    })

const compare = (orderBy: AnyOptions["orderBy"] = {}) => (a: AnyRow, b: AnyRow): number => {
    for (const [column, direction] of Object.entries(orderBy)) {
        const x = a[column] as any
        const y = b[column] as any
        const order = x < y ? -1 : x > y ? 1 : 0
        if (order !== 0) return direction === "desc" ? -order : order
    }
    return 0
}

// A row with only its `columns`, and each relation in `include` loaded.
const select = (table: TableName, row: AnyRow, options: AnyOptions): AnyRow => {
    const { columns, include = {} } = options
    const out: { [key: string]: unknown } = columns === undefined
        ? { ...row }
        : Object.fromEntries(Object.entries(columns).filter(([, selected]) => selected).map(([column]) => [column, row[column]]))
    for (const [name, sub] of Object.entries(include)) {
        const relation = relationOf(table, name)
        if (relation === undefined || !sub) continue
        const related = find(relation.table, relatedOf(relation, row), sub === true ? {} : sub)
        out[name] = relation.many ? related : related[0] ?? null
    }
    return out
}

const find = (table: TableName, rows: Array<AnyRow>, options: AnyOptions): Array<AnyRow> => {
    const { offset = 0, limit } = options
    return rows
        .filter((row) => matches(table, row, options.where))
        .sort(compare(options.orderBy))
        .slice(offset, limit === undefined ? undefined : offset + limit)
        .map((row) => select(table, row, options))
}

interface TableQuery<T extends TableName> {
    readonly findMany: <const O extends FindOptions<T> = {}>(options?: O) => Array<Result<T, O>>
    readonly findFirst: <const O extends FindOptions<T> = {}>(options?: O) => Result<T, O> | undefined
    /** The number of rows `where` matches, e.g. the `total` of a page. */
    readonly count: (where?: Where<T>) => number
}

const makeQuery = <T extends TableName>(table: T): TableQuery<T> => ({
    findMany: (options = {} as any) => find(table, rowsOf(table), options) as any,
    findFirst: (options = {} as any) => find(table, rowsOf(table), { ...options, limit: 1 })[0] as any,
    count: (where) => rowsOf(table).filter((row) => matches(table, row, where)).length,
})

// =============================================================================
// Mutations
// =============================================================================

/** The `columns` and `include` of the rows a mutation wrote, as in a query. */
export type ReturnOptions<T extends TableName> = Pick<FindOptions<T>, "columns" | "include">

/** The rows a mutation wrote: `return` reads them, shaped like a query's. The mutation runs whether or not it is called. */
interface Returning<T extends TableName, Out extends "one" | "many"> {
    readonly return: <const O extends ReturnOptions<T> = {}>(options?: O) => Out extends "one" ? Result<T, O> : Array<Result<T, O>>
}

interface TableMutation<T extends TableName> {
    /** Adds a row, with a new `id` unless one is given. */
    readonly insert: (values: Omit<Row<T>, "id"> & { readonly id?: string | undefined }) => Returning<T, "one">
    /** Changes the rows `where` matches. A value that is `undefined` in `set` is left unchanged. */
    readonly update: (options: { readonly where: Where<T>; readonly set: Partial<Omit<Row<T>, "id">> }) => Returning<T, "many">
    /** Removes the rows `where` matches, and returns them. */
    readonly delete: (options: { readonly where: Where<T> }) => Array<Row<T>>
}

const makeMutation = <T extends TableName>(table: T): TableMutation<T> => {
    const rows = data[table] as Array<AnyRow>
    // Reads back `written` rows with `options`, as `find` does.
    const returning = (written: Array<AnyRow>, one: boolean) => ({
        return: (options: AnyOptions = {}) => {
            const result = find(table, written, options)
            return one ? result[0] : result
        },
    })
    return {
        insert: (values) => {
            const row = { id: crypto.randomUUID(), ...values }
            rows.push(row)
            return returning([row], true) as any
        },
        update: ({ where, set }) => {
            const changes = Object.fromEntries(Object.entries(set).filter(([, value]) => value !== undefined))
            const updated = rows.flatMap((row, i) => {
                if (!matches(table, row, where)) return []
                rows[i] = { ...row, ...changes }
                return [rows[i]!]
            })
            return returning(updated, false) as any
        },
        delete: ({ where }) => {
            const removed = rows.filter((row) => matches(table, row, where))
            for (const row of removed) rows.splice(rows.indexOf(row), 1)
            return removed as any
        },
    }
}

export const db = {
    query: { users: makeQuery("users"), posts: makeQuery("posts") },
    mutation: { users: makeMutation("users"), posts: makeMutation("posts") },
}
