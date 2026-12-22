import { zodResolver } from "@hookform/resolvers/zod"
import { useBlocker } from "@tanstack/react-router"
import { Controller, useForm } from "react-hook-form"

import { useFormMutation } from "@/components/custom-form"
import { SwitchCard } from "@/components/switch-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { UserFields, userSchema, type UserValues } from "@/features/network/user-fields"
import { NETWORK_ROLE, networkUsersKey, updateNetworkUser, type NetworkUser } from "@/features/network/users-api"
import { meQueryOptions } from "@/lib/auth"
import { cmsKeys } from "@/lib/cms"

const valuesOf = (user: NetworkUser): UserValues => ({
  email: user.email,
  name: user.name,
  role: user.role ?? "",
  websites: user.websites,
  aiAgent: user.aiAgent,
  active: user.active,
  loginWith: "link",
  password: "",
  confirm: "",
})

/** A user's details on their screen, in a card with Save */
export function UserForm({ user, roles, aiAgents }: { user: NetworkUser; roles: string[]; aiAgents: boolean }) {
  const form = useForm<UserValues>({ resolver: zodResolver(userSchema), defaultValues: valuesOf(user) })
  const dirty = form.formState.isDirty
  const save = useFormMutation({
    form,
    mutationFn: ({ email, name, role, websites, aiAgent, active }: UserValues) =>
      updateNetworkUser(user.id, { email, name, role, websites: role === NETWORK_ROLE ? [] : websites, aiAgent, active }),
    successMessage: "User saved",
    errorMessage: "Couldn't save the user",
    invalidates: [networkUsersKey, ...(user.self ? [meQueryOptions.queryKey, cmsKeys.all] : [])],
    onSuccess: (saved) => form.reset(valuesOf(saved)),
  })
  useBlocker({
    shouldBlockFn: ({ current, next }) =>
      dirty && current.pathname !== next.pathname && !window.confirm("You have unsaved changes. Leave without saving?"),
    enableBeforeUnload: () => dirty,
  })
  return (
    <form noValidate onSubmit={form.handleSubmit((values) => save.mutate(values))}>
      <Card>
        <CardContent>
          <FieldGroup>
            <UserFields form={form} user={user} roles={roles} aiAgents={aiAgents} />
            {!user.self && (
              <Controller
                control={form.control}
                name="active"
                render={({ field, fieldState }) => (
                  <SwitchCard
                    id="user-active"
                    title="Active"
                    description="When off, they can't log in and their API keys stop working."
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    error={fieldState.error?.message}
                  />
                )}
              />
            )}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button type="button" variant="outline" disabled={!dirty || save.isPending} onClick={() => form.reset()}>
            Discard changes
          </Button>
          <Button type="submit" disabled={!dirty || save.isPending}>
            {save.isPending && <Spinner data-icon="inline-start" />}
            Save changes
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
