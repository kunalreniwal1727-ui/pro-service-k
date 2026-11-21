import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/InfoPage";
export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About ProService" }, { name: "description", content: "Home services, made easier for customers and professionals." }, { property: "og:title", content: "About ProService" }, { property: "og:description", content: "Home services, made easier for customers and professionals." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <InfoPage page="about" />,
});
