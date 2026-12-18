import type { ComponentType } from "react"

import { BlocksField } from "@/components/blocks/blocks-field"
import { SchemaDataField } from "@/components/blocks/schema-data-field"
import { isBlocksField } from "@/lib/blocks"

import { CheckboxField, ToggleField } from "./checkbox-field"
import { DatetimeField } from "./datetime-field"
import { FieldsetPageField } from "./fieldset-page-field"
import { FileField } from "./file-field"
import { NumberField } from "./number-field"
import { OptionsField } from "./options-field"
import { PageRefField } from "./page-ref-field"
import { CommentsField, PageTableField, UnknownField } from "./readonly-fields"
import { RepeaterField } from "./repeater-field"
import { RichTextField } from "./richtext-field"
import { TextareaField, TextField } from "./text-field"
import type { FieldProps } from "./types"

/**
 * The component for each JsonApi field kind (site/modules/JsonApi/AGENTS.md → Field values).
 * To support a new kind (a custom fieldtype with its own JsonApi kind), add a component in
 * this folder and register it here.
 */
export const fieldComponents: Record<string, ComponentType<FieldProps>> = {
  text: TextField,
  email: TextField,
  url: TextField,
  selector: TextField,
  module: TextField,
  textarea: TextareaField,
  richtext: RichTextField,
  integer: NumberField,
  float: NumberField,
  decimal: NumberField,
  checkbox: CheckboxField,
  toggle: ToggleField,
  datetime: DatetimeField,
  options: OptionsField,
  page: PageRefField,
  file: FileField,
  image: FileField,
  repeater: RepeaterField,
  fieldsetPage: FieldsetPageField,
  pageTable: PageTableField,
  comments: CommentsField,
  /** A custom page's json_data: the form of its own schema (features/pages/custom-page.ts) */
  schemaData: SchemaDataField,
}

/** One field, rendered by the component for its kind (a page's `blocks` repeater: the block editor) */
export function FieldControl(props: FieldProps) {
  const Component = isBlocksField(props.field) ? BlocksField : (fieldComponents[props.field.kind] ?? UnknownField)
  return <Component {...props} />
}
