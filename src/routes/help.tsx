import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/InfoPage";
export const Route = createFileRoute("/help")({
  head: () => ({ meta: [{ title: "ProService Help Center" }, { name: "description", content: "Answers about booking, professional verification, and your account." }, { property: "og:title", content: "ProService Help Center" }, { property: "og:description", content: "Answers about booking, professional verification, and your account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <InfoPage page="help" />,
});
