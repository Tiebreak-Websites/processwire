import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
import { useForm, useWatch } from "react-hook-form"

import { FormDialog, FormSelect, useFormMutation } from "@/components/custom-form"
import { NewPasswordFields } from "@/components/new-password-fields"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { UserFields, userSchema, type UserValues } from "@/features/network/user-fields"
import { NETWORK_ROLE, addNetworkUser, networkUsersKey } from "@/features/network/users-api"
import { loginMethodsQueryOptions } from "@/lib/login"
import { checkNewPassword } from "@/lib/password"

/** "New user": a dialog; then the user's screen opens. `roles`: those you may give */
export function NewUserButton({ roles, aiAgents }: { roles: string[]; aiAgents: boolean }) {
  const [open, setOpen] = useState(false)
  const { data: methods } = useQuery(loginMethodsQueryOptions)
  return (
    <>
      <Button disabled={!methods} onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        New user
      </Button>
      {open && methods && <NewUserDialog roles={roles} aiAgents={aiAgents} links={methods.links} onClose={() => setOpen(false)} />}
    </>
  )
}

const schema = userSchema.superRefine((v, ctx) => {
  if (v.loginWith === "password") checkNewPassword(v, ctx, [v.name, v.email])
})

function NewUserDialog({ roles, aiAgents, links, onClose }: { roles: string[]; aiAgents: boolean; links: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const form = useForm<UserValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      name: "",
      role: "",
      websites: [],
      aiAgent: false,
      active: true,
      loginWith: links ? "link" : "password",
      password: "",
      confirm: "",
    },
  })
  const [loginWith, name, email] = useWatch({ control: form.control, name: ["loginWith", "name", "email"] })
  const save = useFormMutation({
    form,
    mutationFn: ({ email, name, role, websites, aiAgent, loginWith, password }: UserValues) =>
      addNetworkUser({
        email,
        name,
        role,
        aiAgent,
        websites: role === NETWORK_ROLE ? [] : websites,
        ...(loginWith === "password" ? { password, invite: false } : { invite: true }),
      }),
    successMessage: "User added",
    errorMessage: "Couldn't add the user",
    invalidates: [networkUsersKey],
    onSuccess: async (user) => {
      if (form.getValues("loginWith") === "link" && !user.invited) {
        toast.add({ title: `Couldn't email ${user.email}`, description: "Send the login email again under Sign-in.", type: "error" })
      }
      onClose()
      await navigate({ to: "/network/users/$userId", params: { userId: String(user.id) } })
    },
  })
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title="New user"
      submitLabel="Add user"
      pending={save.isPending}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="max-h-[90svh] overflow-y-auto sm:max-w-2xl"
    >
      <UserFields form={form} user={null} roles={roles} aiAgents={aiAgents} />
      {links && (
        <FormSelect
          control={form.control}
          name="loginWith"
          label="How they log in"
          required
          options={[
            { value: "link", label: "With a login link by email" },
            { value: "password", label: "With a password you give them" },
          ]}
          description={
            loginWith === "link" ? "We email them where to log in. No password needed." : "Pass it on safely: nobody can look it up later."
          }
        />
      )}
      {loginWith === "password" && <NewPasswordFields control={form.control} context={[name, email]} />}
    </FormDialog>
  )
}
