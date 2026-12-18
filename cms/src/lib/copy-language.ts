import { isEditable, isVisible, ordered, subFields } from "@/components/fields/rules"
import { isBlocksField, isMultilanguage, parseValues, type BlockFieldDef, type BlockGroup, type BlockSchema } from "@/lib/blocks"
import { plainText } from "@/lib/edit-language"
import type { FieldDescriptor, FieldSet } from "@/lib/pw"

/**
 * "Copy from the default language" (DESIGN.md → "Languages"): fills a form's empty
 * translations in one language with the default language's text, as a start for translating.
 * Only empty translations are filled; text already written in that language is kept. The
 * result is unsaved form values: the editor reviews them and saves.
 *
 * - Page forms (copyFromDefault): multi-language fields, file and image descriptions, and the
 *   same inside repeaters, FieldsetPages and blocks. Fields the user can't edit are left alone.
 * - Values of a block schema (copyBlockValues: blocks, globals; in page forms also a custom
 *   page's own fields): multi-language text, its lists and field groups.
 * - One translated value (copyTranslation: data table cells and column labels).
 *
 * The button: components/copy-language-button.tsx.
 */
export type Languages = {
  /** The default language's name (copied from) */
  from: string
  /** The language being edited (copied into) */
  to: string
}

/** For block schema values: the field groups they may use */
export type BlockCopy = Languages & { groups: BlockGroup[] }

export type CopyLanguage = BlockCopy & {
  /** A block type's schema by its id (null: unknown type, its block is left alone) */
  blockSchema: (blockTypeId: number) => BlockSchema | null
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v)
const refId = (v: unknown) => (isObj(v) && typeof v.id === "number" ? v.id : typeof v === "number" ? v : null)

/** Copies into the form's values; returns the new values and how many texts were filled (0: values unchanged) */
export function copyFromDefault(set: FieldSet, values: Obj, opts: CopyLanguage, editable = true): { values: Obj; count: number } {
  const state = { count: 0 }
  const next = copyFields(set, values, opts, editable, state)
  return { values: state.count ? next : values, count: state.count }
}

/** Copies into values of a block schema (a block's or a global's json_data, parsed) */
export function copyBlockValues(defs: BlockFieldDef[], values: Obj, opts: BlockCopy): { values: Obj; count: number } {
  const state = { count: 0 }
  const next = copyDefs(defs, values, opts, state)
  return { values: state.count ? next : values, count: state.count }
}

/**
 * One translated value (`{ default, es… }`, or a plain string: the default language's text)
 * with the target filled; null when there is nothing to copy (target not empty, source empty)
 */
export function copyTranslation(value: unknown, opts: Languages): Obj | null {
  const state = { count: 0 }
  const text = typeof value === "string" ? { [opts.from]: value } : isObj(value) ? value : null
  const next = text && copyText(text, opts, state)
  return state.count ? next : null
}

type State = { count: number }

function copyFields(set: FieldSet, values: Obj, opts: CopyLanguage, parentEditable: boolean, state: State): Obj {
  let out = values
  for (const field of ordered(set)) {
    if (!isVisible(field) || !isEditable(field, parentEditable) || !(field.name in values)) continue
    const before = state.count
    const value = copyField(field, values[field.name], opts, state)
    if (state.count !== before) out = { ...out, [field.name]: value }
  }
  return out
}

function copyField(field: FieldDescriptor, value: unknown, opts: CopyLanguage, state: State): unknown {
  switch (field.kind) {
    case "file":
    case "image":
      return Array.isArray(value)
        ? value.map((file) => (isObj(file) && isObj(file.description) ? { ...file, description: copyText(file.description, opts, state) } : file))
        : value
    case "repeater":
      if (!Array.isArray(value)) return value
      return value.map((item) => {
        if (!isObj(item) || !isObj(item.fields)) return item
        let fields = copyFields(subFields(field), item.fields, opts, true, state)
        if (isBlocksField(field)) fields = copyBlock(fields, opts, state)
        return fields === item.fields ? item : { ...item, fields }
      })
    case "fieldsetPage":
      if (!isObj(value) || !isObj(value.fields)) return value
      return { ...value, fields: copyFields(subFields(field), value.fields, opts, true, state) }
    case "schemaData": {
      // A custom page's json_data (JSON) by its own schema, as a global's values
      const schema = isObj(field.schemaData) ? (field.schemaData.schema as BlockSchema | undefined) : undefined
      if (!schema) return value
      const before = state.count
      const next = copyDefs(schema.fields, parseValues(value), opts, state)
      return state.count !== before ? JSON.stringify(next) : value
    }
    default:
      return field.multilanguage && isObj(value) ? copyText(value, opts, state) : value
  }
}

/** One translated text (`{ default, es… }`): the target filled when empty and the default isn't */
function copyText(value: Obj, opts: Languages, state: State): Obj {
  const source = value[opts.from]
  const target = value[opts.to]
  if (typeof source !== "string" || !plainText(source)) return value
  if (typeof target === "string" && plainText(target)) return value
  state.count++
  return { ...value, [opts.to]: source }
}

/** A block item's json_data (a JSON string), by its type's schema */
function copyBlock(fields: Obj, opts: CopyLanguage, state: State): Obj {
  const schema = refId(fields.block) === null ? null : opts.blockSchema(refId(fields.block)!)
  if (!schema) return fields
  const before = state.count
  const data = copyDefs(schema.fields, parseValues(fields.json_data), opts, state)
  return state.count === before ? fields : { ...fields, json_data: JSON.stringify(data) }
}

function copyDefs(defs: BlockFieldDef[], values: Obj, opts: BlockCopy, state: State): Obj {
  let out = values
  for (const def of defs) {
    if (!(def.name in values)) continue
    const before = state.count
    const value = copyDef(def, values[def.name], opts, state)
    if (state.count !== before) out = { ...out, [def.name]: value }
  }
  return out
}

function copyDef(def: BlockFieldDef, value: unknown, opts: BlockCopy, state: State): unknown {
  if (def.kind === "repeater") {
    return Array.isArray(value) ? value.map((row) => (isObj(row) ? copyDefs(def.fields ?? [], row, opts, state) : row)) : value
  }
  if (def.kind === "group") {
    const group = opts.groups.find((g) => g.name === def.field)
    return group && isObj(value) ? copyDefs(group.fields, value, opts, state) : value
  }
  if (!isMultilanguage(def)) return value
  // A plain string is the default language's text (stored before the field was translated)
  const copied = copyTranslation(value, opts)
  if (!copied) return value
  state.count++
  return copied
}
