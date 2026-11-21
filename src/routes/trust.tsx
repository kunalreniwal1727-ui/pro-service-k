import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/InfoPage";
export const Route = createFileRoute("/trust")({
  head: () => ({ meta: [{ title: "Trust & Safety at ProService" }, { name: "description", content: "Learn about identity review, service verification, and reporting." }, { property: "og:title", content: "Trust & Safety at ProService" }, { property: "og:description", content: "Learn about identity review, service verification, and reporting." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <InfoPage page="trust" />,
});
