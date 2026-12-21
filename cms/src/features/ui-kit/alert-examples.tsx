import { CheckCircleIcon, InfoIcon, WarningCircleIcon, WarningIcon } from "@phosphor-icons/react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/** Every alert variant, with its icon and a typical message (the Alert section and the dialog example) */
const alertExamples = [
  { variant: "default", icon: InfoIcon, title: "Default", description: "A note on a card: plain, for neutral information." },
  { variant: "info", icon: InfoIcon, title: "Info", description: "Editing the Spanish content: changes are saved to it." },
  { variant: "muted", icon: InfoIcon, title: "Muted", description: "Only developers see this field group." },
  { variant: "success", icon: CheckCircleIcon, title: "Success", description: "The page is published and visible on the website." },
  { variant: "warning", icon: WarningIcon, title: "Warning", description: "Changing the template removes the fields it doesn't have." },
  { variant: "danger", icon: WarningCircleIcon, title: "Danger", description: "Couldn't save: the title is required." },
] as const

export function AlertExamples({ className }: { className?: string }) {
  return alertExamples.map(({ variant, icon: Icon, title, description }) => (
    <Alert key={variant} variant={variant} className={className}>
      <Icon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{description}</AlertDescription>
    </Alert>
  ))
}
