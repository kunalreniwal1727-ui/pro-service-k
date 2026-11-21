import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/InfoPage";
export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: "Contact ProService" }, { name: "description", content: "Find support options for your ProService account and bookings." }, { property: "og:title", content: "Contact ProService" }, { property: "og:description", content: "Find support options for your ProService account and bookings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => <InfoPage page="contact" />,
});
