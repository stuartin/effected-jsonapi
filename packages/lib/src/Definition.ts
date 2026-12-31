/**
 * How a registry defines its resources: each `type`'s model, the model field
 * used as the id, its relationships and its query parameters. Resources and
 * their query parameters are built from these.
 *
 * @since 0.1.0
 */
import { Schema, SchemaAST, Struct } from "effect";
import * as JsonApi from "./JsonApi";
import type * as QueryParameters from "./QueryParameters";
import * as Relationship from "./Relationship";

// =============================================================================
// Models
// =============================================================================

/**
 * The schema of a resource's model: any schema with `fields`, e.g.
 * `Schema.Struct` or `Schema.Class`.
 *
 * @category models
 * @since 0.1.0
 */
export type ModelSchema = Schema.Top & { readonly fields: Schema.Struct.Fields };

/**
 * The schema of a `meta` object: a {@link ModelSchema}, e.g.
 * `Schema.Struct({ count: Schema.Number })`, so its members can be read.
 *
 * @category models
 * @since 0.1.0
 */
export type MetaSchema = ModelSchema;

/**
 * The `links` and `meta` a response object declares: each link `Names` set
 * to `true`, and the schema of its `meta`. The values come from the `Serializer`.
 *
 * @remarks
 * A declared link is required, and `null` when unavailable; one that is left
 * out or `false` is not sent.
 *
 * @category models
 * @since 0.1.0
 */
export interface ObjectOptions<Names extends string> {
    /**
     * The links the object has, each set to `true`. The `Serializer` gives their values.
     *
     * @example
     * ```ts
     * links: { self: true }
     * ```
     */
    readonly links?: { readonly [Name in Names]?: boolean | undefined } | undefined;
    /**
     * The schema of the object's `meta`. The `Serializer` gives its value.
     *
     * @example
     * ```ts
     * meta: Schema.Struct({ count: Schema.Number })
     * ```
     */
    readonly meta?: MetaSchema | undefined;
}

/**
 * How a registry defines one resource: its model, the model field used as the
 * id, its relationships, its query parameters, and the `links` and `meta` of
 * its documents' top level and of its resource objects.
 *
 * @category models
 * @since 0.1.0
 */
export interface Definition {
    readonly model: ModelSchema;
    readonly idKey: string;
    readonly relationships: Relationship.Relationships;
    readonly queryParameters: QueryParameters.Options;
    /** The top level of its `Document` and `DocumentCollection`. See {@link JsonApi.JsonApiCompoundDocument}. */
    readonly document: ObjectOptions<JsonApi.JsonApiDocumentLinkName["Type"]>;
    /** Each of its resource objects, in `data` and `included`. See {@link JsonApi.JsonApiResourceObject}. */
    readonly resource: ObjectOptions<JsonApi.JsonApiResourceLinkName["Type"]>;
    /** The `jsonapi` object of its documents, the same for every type of a registry. See {@link JsonApi.JsonApiObject}. */
    readonly jsonapi?: JsonApi.JsonApiObject["Type"] | undefined;
}

/**
 * Every definition of a registry, by `type`. Each resource is typed from all
 * of them, since relationships and `included` name other types.
 *
 * @category models
 * @since 0.1.0
 */
export type Definitions = { readonly [type: string]: Definition };

// =============================================================================
// Type-level utilities
// =============================================================================

/**
 * The model fields of a definition that become attributes: all but the id.
 * See {@link toAttributes}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Attributes<Def extends Definition> = Struct.Simplify<Omit<Def["model"]["fields"], Def["idKey"]>>;

/**
 * The model fields that can be the id: required, and encoded as a string.
 *
 * @category type-level
 * @since 0.1.0
 */
export type IdKeys<M extends ModelSchema> = {
    [K in keyof M["fields"]]: M["fields"][K] extends JsonApi.JsonApiId & { readonly "~type.optionality": "required" } ? K : never;
}[keyof M["fields"]] & string;

/**
 * The id schema of a definition: its model's `idKey` field. See {@link toId}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Id<Def extends Definition> = Extract<Def["model"]["fields"][Def["idKey"]], JsonApi.JsonApiId>;

/**
 * A model of a definition reduced to its id, e.g. `{ id: "1" }`: enough for a
 * relationship's linkage. See {@link toModelId}.
 *
 * @remarks
 * Other properties are allowed and ignored, so a full model is one too.
 *
 * @category type-level
 * @since 0.1.0
 */
export type ModelId<Def extends Definition> = {
    readonly [K in Def["idKey"]]: Id<Def>["Type"];
};

/**
 * The link names that {@link ObjectOptions} declare: those set to `true`.
 * See {@link toLinkNames}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type LinkNames<O> = O extends { readonly links: infer L } ? {
    [Name in keyof NonNullable<L>]-?: NonNullable<L>[Name] extends true ? Name : never;
}[keyof NonNullable<L>] & string : never;

/**
 * The links schema that {@link ObjectOptions} declare, or `undefined` when
 * they declare none. See {@link toObjectMembers}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Links<O> = [LinkNames<O>] extends [never] ? undefined : JsonApi.JsonApiLinks<LinkNames<O>>;

/**
 * The meta schema that {@link ObjectOptions} declare, or `undefined`. See
 * {@link toObjectMembers}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Meta<O> = O extends { readonly meta: infer M extends MetaSchema } ? M : undefined;

/**
 * The `jsonapi` schema of a definition's documents: {@link JsonApi.JsonApiObject}
 * when it has a `jsonapi` object, or `undefined`. See {@link toJsonapi}.
 *
 * @category type-level
 * @since 0.1.0
 */
export type Jsonapi<Def extends Definition> = Def["jsonapi"] extends JsonApi.JsonApiObject["Type"] ? JsonApi.JsonApiObject : undefined;

/**
 * Makes link names other than `Names`, e.g. `related` on a resource object, a
 * type error.
 *
 * @remarks
 * Take `O & StrictObjectOptions<O, Names>`, as `QueryParameters.Strict`.
 *
 * @category type-level
 * @since 0.1.0
 */
export type StrictObjectOptions<O, Names extends string> = {
    readonly [K in keyof O]: K extends "links"
    ? { readonly [Name in keyof O[K]]: Name extends Names ? unknown : never }
    : K extends "meta" ? unknown : never;
};

// =============================================================================
// Utilities
// =============================================================================

/**
 * The id schema of a definition: its model's `idKey` field.
 *
 * @remarks
 * The definition must have passed {@link validate}, which checks that the
 * field is a {@link JsonApi.JsonApiId}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toId = ({ model, idKey }: Definition): JsonApi.JsonApiId => model.fields[idKey] as JsonApi.JsonApiId;

/**
 * The id of a model of a definition: its `idKey` field. See {@link toId} for
 * its schema.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toModelId = ({ idKey }: Definition, model: { readonly [key: string]: unknown }): unknown => model[idKey];

// Whether values of `ast` encode to a string.
const encodesToString = (ast: SchemaAST.AST): boolean => {
    const encoded = SchemaAST.toEncoded(ast);
    if (SchemaAST.isString(encoded) || SchemaAST.isTemplateLiteral(encoded)) return true;
    if (SchemaAST.isLiteral(encoded)) return typeof encoded.literal === "string";
    if (SchemaAST.isEnum(encoded)) return encoded.enums.every(([, value]) => typeof value === "string");
    if (SchemaAST.isUnion(encoded)) return encoded.types.every(encodesToString);
    return false;
};

// Whether the `idKey` field is a `JsonApi.JsonApiId`: a required schema that
// encodes to a string, as `IdKeys` requires.
const hasId = ({ model, idKey }: Definition): boolean => {
    const id = model.fields[idKey];
    return id !== undefined && Schema.isSchema(id) && !SchemaAST.isOptional(id.ast) && encodesToString(id.ast);
};

/**
 * The model fields of a definition that become attributes: all but the id.
 * See {@link Attributes}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toAttributes = ({ model, idKey }: Definition): Schema.Struct.Fields => Struct.omit(model.fields, [idKey]);

/**
 * The attribute names of a definition: its model's field names, but the id.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toAttributeNames = (definition: Definition): ReadonlyArray<string> => Object.keys(toAttributes(definition));

/**
 * The field names of a definition: its attributes, then its relationships.
 * They share one namespace.
 *
 * See {@link JsonApi.JsonApiBehaviour.FieldNames}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toFieldNames = (definition: Definition): ReadonlyArray<string> =>
    [...toAttributeNames(definition), ...Object.keys(definition.relationships)];

/**
 * The link names that {@link ObjectOptions} declare: those set to `true`.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toLinkNames = <Names extends string>(options: ObjectOptions<Names>): ReadonlyArray<Names> =>
    Object.entries(options.links ?? {}).filter(([, declared]) => declared === true).map(([name]) => name as Names);

/**
 * The `links` and `meta` schemas that {@link ObjectOptions} declare, each
 * `undefined` when not declared. See {@link Links} and {@link Meta}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toObjectMembers = (options: ObjectOptions<string>): {
    readonly links: JsonApi.JsonApiLinks<string> | undefined;
    readonly meta: MetaSchema | undefined;
} => {
    const names = toLinkNames(options);
    return { links: names.length === 0 ? undefined : JsonApi.JsonApiLinks(names), meta: options.meta };
};

/**
 * The `jsonapi` schema of a definition's documents, or `undefined` when it
 * has no `jsonapi` object. See {@link Jsonapi}.
 *
 * @category utilities
 * @since 0.1.0
 */
export const toJsonapi = (definition: Definition): JsonApi.JsonApiObject | undefined =>
    definition.jsonapi === undefined ? undefined : JsonApi.JsonApiObject;

// See {@link JsonApi.JsonApiBehaviour.MemberNames}.
const isMemberName = Schema.is(JsonApi.JsonApiMemberName);

/**
 * Checks every definition against the JSON:API naming and id rules, so an
 * invalid registry fails at startup rather than per request.
 *
 * @throws If a `type` or field name is not a valid
 * {@link JsonApi.JsonApiBehaviour.MemberNames | member name}, a field is
 * named `type` or `id` or is both an attribute and a relationship (see
 * {@link JsonApi.JsonApiBehaviour.FieldNames}), a model's id field is
 * missing, optional or not encoded as a string (see {@link JsonApi.JsonApiId}),
 * a paginated resource's `document.meta` has a `page` member, which the
 * pagination strategy writes, or a relationship with `data: false` declares
 * neither `links` nor `meta` (see
 * {@link JsonApi.JsonApiBehaviour.RelationshipObjectMembers}).
 *
 * @category utilities
 * @since 0.1.0
 */
export const validate = (definitions: Definitions): void => {
    for (const [type, definition] of Object.entries(definitions)) {
        if (!hasId(definition)) {
            throw new Error(`Resource "${type}" needs a required "${definition.idKey}" model field that encodes to a string, to use as its id`);
        }
        if (!isMemberName(type)) {
            throw new Error(`Invalid JSON:API resource type: "${type}"`);
        }
        if (definition.queryParameters.page && definition.document.meta !== undefined && "page" in definition.document.meta.fields) {
            throw new Error(`Resource "${type}" is paginated, so its document meta can't declare "page": the pagination strategy writes it`);
        }
        const fields = toFieldNames(definition);
        fields.forEach((name, i) => {
            if (!isMemberName(name) || name === "type" || name === "id" || fields.indexOf(name) !== i) {
                throw new Error(`Invalid JSON:API field name on resource "${type}": "${name}"`);
            }
        });
        // See `JsonApi.JsonApiBehaviour.RelationshipObjectMembers`.
        for (const [name, r] of Object.entries(definition.relationships)) {
            if (!Relationship.hasData(r) && toLinkNames(r.options).length === 0 && r.options.meta === undefined) {
                throw new Error(`Relationship "${name}" of resource "${type}" has \`data: false\`, so it must declare \`links\` or \`meta\``);
            }
        }
    }
};
