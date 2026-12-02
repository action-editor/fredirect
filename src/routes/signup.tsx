import { createFileRoute } from "@tanstack/react-router";
import { FredirectSignup } from "@/app/(auth)/signup/fredirect-signup";

/** /signup: accept the terms, then the sign-in form makes the account. */
export const Route = createFileRoute("/signup")({
  component: FredirectSignup,
});
