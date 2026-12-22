import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Controller, useWatch, type UseFormReturn } from "react-hook-form"
import { z } from "zod"

import { FormInput, FormSelect } from "@/components/custom-form"
import { SwitchCard } from "@/components/switch-card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { NETWORK_ROLE, ROLE_LABELS, type NetworkUser } from "@/features/network/users-api"
import { WebsitesPicker } from "@/features/network/websites-picker"
import { toPageName } from "@/lib/blocks"
import { websitesQueryOptions } from "@/lib/cms"

export const userSchema = z.object({
  email: z.email("Enter an email address"),
  name: z.string().regex(/^[a-z0-9][a-z0-9._-]*$/, "Use lowercase letters, numbers, - _ and . only"),
  role: z.string().min(1, "Choose a role"),
  websites: z.array(z.string()),
  aiAgent: z.boolean(),
  active: z.boolean(),
  loginWith: z.enum(["link", "password"]),
  password: z.string(),
  confirm: z.string(),
})
export type UserValues = z.infer<typeof userSchema>

const ROLE_HELP: Record<string, string> = {
  [NETWORK_ROLE]: "Works on every website and manages the network.",
  "website-admin": "Edits content and changes the website's settings.",
  "website-editor": "Edits content.",
}

/** Who a user is and what they may do: email, user name, role, websites, AI apps. For New user and a user's screen */
export function UserFields({
  form,
  user,
  roles,
  aiAgents,
}: {
  form: UseFormReturn<UserValues>
  /** Null: a new user */
  user: NetworkUser | null
  /** Roles you may give */
  roles: string[]
  aiAgents: boolean
}) {
  const { data: websites = [] } = useQuery(websitesQueryOptions)
  // A new user's name follows the address until it is changed
  const [nameEdited, setNameEdited] = useState(!!user)
  const role = useWatch({ control: form.control, name: "role" })
  // The user's own role shows also when you couldn't give it
  const options = [...new Set([...(user?.role ? [user.role] : []), ...roles])].map((value) => ({ value, label: ROLE_LABELS[value] ?? value }))
  return (
    <>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <FormInput
          control={form.control}
          name="email"
          label="Email"
          type="email"
          required
          autoFocus={!user}
          autoComplete="off"
          maxLength={255}
          onInput={(event) => {
            const local = event.currentTarget.value.split("@")[0].trim()
            if (!nameEdited) form.setValue("name", local ? toPageName(local) : "")
          }}
        />
        <FormInput
          control={form.control}
          name="name"
          label="User name"
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={128}
          description="To log in with, like the email address"
          onInput={() => setNameEdited(true)}
        />
      </div>
      <FormSelect
        control={form.control}
        name="role"
        label="Role"
        required
        disabled={user?.self}
        options={options}
        description={user?.self ? "You can't change your own role." : ROLE_HELP[role]}
      />
      {role !== NETWORK_ROLE && (
        <Controller
          control={form.control}
          name="websites"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid || undefined}>
              <FieldLabel htmlFor="user-websites">Websites</FieldLabel>
              <WebsitesPicker id="user-websites" websites={websites} value={field.value} onChange={field.onChange} invalid={fieldState.invalid} />
              <FieldDescription>They see and work on these only.</FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      )}
      {aiAgents && (
        <Controller
          control={form.control}
          name="aiAgent"
          render={({ field }) => (
            <SwitchCard
              id="user-ai"
              title="Can connect AI apps"
              description="Such as Claude or ChatGPT. The app can do what the user can."
              checked={field.value}
              onCheckedChange={field.onChange}
            />
          )}
        />
      )}
    </>
  )
}
