import type { z } from "zod"

/** How hard a password is to guess, for whoever chooses one. Core checks the ProcessWire admin's requirements again */

export type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string; hint?: string }

const COMMON = /pass(word|wort)?|qwert|asdf|letmein|welcome|admin|login|iloveyou|monkey|dragon|abc123|contrase|lozinka/gi

/** Length without what adds little: repeats ("aaa") and runs ("123", "abc") */
function effectiveLength(value: string) {
  let length = 0
  for (let i = 0; i < value.length; i++) {
    const step = i ? value.charCodeAt(i) - value.charCodeAt(i - 1) : null
    length += step !== null && Math.abs(step) <= 1 ? 0.3 : 1
  }
  return length
}

/** `context`: what is easy to guess for this person, such as their user name and email address */
export function passwordStrength(password: string, context: string[] = []): PasswordStrength {
  if (!password) return { score: 0, label: "" }
  if (password.length < 6 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    return { score: 1, label: "Weak", hint: "Use at least 6 characters, with a letter and a digit." }
  }
  // Whole first ("ana-perez"), then its parts
  const parts = context
    .map((text) => text.toLowerCase().split("@")[0])
    .flatMap((text) => [text, ...text.split(/[^\p{L}\d]+/u)])
    .filter((part) => part.length > 2)
  let rest = password.toLowerCase()
  const guessable = parts.filter((part) => rest.includes(part))
  for (const part of guessable) rest = rest.replaceAll(part, "")
  rest = rest.replace(COMMON, "")

  const pool =
    (/\p{Ll}/u.test(password) ? 26 : 0) +
    (/\p{Lu}/u.test(password) ? 26 : 0) +
    (/\d/.test(password) ? 10 : 0) +
    (/[^\p{L}\d]/u.test(password) ? 33 : 0)
  // A known word counts as one character
  const words = rest.length < password.length ? 1 : 0
  const bits = (effectiveLength(rest) + words) * Math.log2(pool || 1)
  if (bits < 40)
    return {
      score: 1,
      label: "Weak",
      hint: guessable.length ? "Leave out the user name and email address." : "Make it longer, or add other characters.",
    }
  if (bits < 60) return { score: 2, label: "Fair", hint: "Longer is stronger." }
  if (bits < 80) return { score: 3, label: "Good" }
  return { score: 4, label: "Strong" }
}

/** For a form's `superRefine`: not weak, and typed the same twice */
export function checkNewPassword({ password, confirm }: { password: string; confirm: string }, ctx: z.RefinementCtx, context: string[] = []) {
  const { score, hint } = passwordStrength(password, context)
  if (score === 0) ctx.addIssue({ code: "custom", path: ["password"], message: "Enter a password" })
  else if (score === 1) ctx.addIssue({ code: "custom", path: ["password"], message: `Too weak. ${hint}` })
  if (score && confirm !== password) ctx.addIssue({ code: "custom", path: ["confirm"], message: "The passwords don't match" })
}
