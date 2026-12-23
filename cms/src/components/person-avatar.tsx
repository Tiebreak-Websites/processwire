import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { initials } from "@/lib/auth"

/** A person's initials in a circle, next to their name (so screen readers skip it) */
export function PersonAvatar({ name, size }: { name: string; size?: "default" | "sm" | "lg" }) {
  return (
    <Avatar size={size} aria-hidden="true">
      <AvatarFallback className="bg-primary/10 text-primary-text text-xs font-medium">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
