import { useQuery } from "@tanstack/react-query"

import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { networkTemplatesQueryOptions, type WebsiteSetup } from "@/features/network/api"
import { languagesQueryOptions } from "@/lib/pw"

/**
 * A website's languages (its default, then the others) and page templates: in the New website
 * dialog and in Website settings → Languages and templates.
 */
export function WebsiteSetupFields({
  value,
  onChange,
  errors,
}: {
  value: WebsiteSetup
  onChange: (value: WebsiteSetup) => void
  /** By `languages` and `templates` */
  errors: Record<string, string | undefined>
}) {
  const { data: languages = [] } = useQuery(languagesQueryOptions)
  const { data: templates = [] } = useQuery(networkTemplatesQueryOptions)
  const [main, ...others] = value.languages
  const items = languages.map((l) => ({ value: l.name, label: l.title || l.name }))

  return (
    <>
      <Field data-invalid={!!errors.languages || undefined}>
        <FieldLabel htmlFor="website-language">Default language</FieldLabel>
        <Select
          items={items}
          value={main ?? null}
          onValueChange={(name) => name && onChange({ ...value, languages: [name, ...others.filter((l) => l !== name)] })}
        >
          <SelectTrigger id="website-language" className="w-full" aria-invalid={!!errors.languages || undefined}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {errors.languages && <FieldError>{errors.languages}</FieldError>}
      </Field>
      {languages.length > 1 && (
        <CheckboxGroup
          id="website-languages"
          legend="Other languages"
          choices={items.filter((item) => item.value !== main)}
          selected={others}
          onChange={(names) => onChange({ ...value, languages: [...(main ? [main] : []), ...names] })}
        />
      )}
      <CheckboxGroup
        id="website-templates"
        legend="Page templates"
        description="The kinds of pages editors can add."
        choices={templates.map((t) => ({ value: t.name, label: t.label }))}
        selected={value.templates}
        onChange={(names) => onChange({ ...value, templates: names })}
        error={errors.templates}
      />
    </>
  )
}

/** Checkboxes in three columns; the chosen ones stay in the order they were chosen */
function CheckboxGroup({
  id,
  legend,
  description,
  choices,
  selected,
  onChange,
  error,
}: {
  id: string
  legend: string
  description?: string
  choices: { value: string; label: string }[]
  selected: string[]
  onChange: (selected: string[]) => void
  error?: string
}) {
  return (
    <FieldSet className="gap-2" data-invalid={!!error || undefined}>
      <FieldLegend variant="label" className={description ? "mb-1" : "mb-2"}>
        {legend}
      </FieldLegend>
      {description && <FieldDescription>{description}</FieldDescription>}
      <div data-slot="checkbox-group" className="grid gap-2 sm:grid-cols-3">
        {choices.map((choice) => (
          <Field key={choice.value} orientation="horizontal">
            <Checkbox
              id={`${id}-${choice.value}`}
              checked={selected.includes(choice.value)}
              onCheckedChange={(checked) => onChange(checked ? [...selected, choice.value] : selected.filter((v) => v !== choice.value))}
            />
            <FieldLabel htmlFor={`${id}-${choice.value}`} className="font-normal">
              {choice.label}
            </FieldLabel>
          </Field>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </FieldSet>
  )
}
