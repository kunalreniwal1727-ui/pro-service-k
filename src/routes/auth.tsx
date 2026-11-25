import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthModal } from "@/components/AuthModal";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign in | ProService" },
    { name: "description", content: "Sign in to your ProService account." },
    { property: "og:title", content: "Sign in | ProService" },
    { property: "og:description", content: "Sign in to your ProService account." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SignInPage,
});

function SignInPage() {
  const navigate = useNavigate();
  return <AuthModal open onOpenChange={(open) => { if (!open) void navigate({ to: "/", replace: true }); }} onSuccess={() => { void navigate({ to: "/", replace: true }); }} />;
}