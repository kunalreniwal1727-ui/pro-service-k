import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/InfoPage";
export const Route = createFileRoute("/refunds")({
  head: () => ({ meta: [{ title: "ProService Payment Questions" }, { name: "description", content: "Review payment questions and support options for your booking." }, { property: "og:title", content: "ProService Payment Questions" }, { property: "og:description", content: "Review payment questions and support options for your booking." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <InfoPage page="refunds" />,
});
