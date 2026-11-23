import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CircleHelp,
  FileCheck2,
  HeartHandshake,
  Home,
  Mail,
  ReceiptText,
  ShieldCheck,
  UserRoundCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export type InfoPageKey = "about" | "contact" | "help" | "trust" | "refunds";

type PageLink = {
  label: string;
  to?: "/services" | "/become-pro" | "/dashboard";
  href?: string;
};

type PageContent = {
  eyebrow: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  items: { title: string; body: string; Icon: LucideIcon }[];
  action: PageLink;
};

const pages: Record<InfoPageKey, PageContent> = {
  about: {
    eyebrow: "About ProService",
    title: "Home services, made easier.",
    description:
      "Find home-service professionals, compare real profiles, and keep booking updates together in one place.",
    Icon: Home,
    items: [
      {
        title: "Browse what you need",
        body: "Explore service categories and available professional profiles without creating an account.",
        Icon: BookOpen,
      },
      {
        title: "Book with clarity",
        body: "Choose a professional, share the service details, and follow the request as it moves through its status updates.",
        Icon: CalendarCheck2,
      },
      {
        title: "Built for professionals too",
        body: "Eligible professionals can create a profile and submit identity documents for review.",
        Icon: UserRoundCheck,
      },
    ],
    action: { label: "Find services", to: "/services" },
  },
  contact: {
    eyebrow: "Contact",
    title: "How can we help?",
    description:
      "For questions about a booking or your account, use the support options already available in ProService.",
    Icon: Mail,
    items: [
      {
        title: "Email support",
        body: "Send your question to support@proservice.app. Include a booking reference when your question is about a service.",
        Icon: Mail,
      },
      {
        title: "Need help with a booking?",
        body: "Open your dashboard to review its status, message the professional, or submit a report.",
        Icon: CalendarCheck2,
      },
    ],
    action: { label: "Email support", href: "mailto:support@proservice.app" },
  },
  help: {
    eyebrow: "Help center",
    title: "Answers for your next step.",
    description:
      "A quick guide to finding a service, managing a booking, or setting up a professional profile.",
    Icon: CircleHelp,
    items: [
      {
        title: "Can I browse before signing in?",
        body: "Yes. Service listings and professional profiles are available to browse; booking and account tools require sign-in.",
        Icon: BookOpen,
      },
      {
        title: "What happens after I request a booking?",
        body: "The request appears as pending until the professional accepts or rejects it. Follow the status in your dashboard.",
        Icon: CalendarCheck2,
      },
      {
        title: "How do professionals get verified?",
        body: "Professionals submit an identity document for admin review and can see their application status in the app.",
        Icon: UserRoundCheck,
      },
      {
        title: "Where can I report a problem?",
        body: "Open the relevant booking and use its report action to share details with the review team.",
        Icon: HeartHandshake,
      },
    ],
    action: { label: "Open dashboard", to: "/dashboard" },
  },
  trust: {
    eyebrow: "Trust & safety",
    title: "Clear steps. Accountable service.",
    description:
      "ProService keeps platform booking records together and provides a place to report and follow booking-related issues.",
    Icon: ShieldCheck,
    items: [
      {
        title: "Identity review",
        body: "Professional identity documents are submitted for admin review. A verification update does not replace an active document until approved.",
        Icon: FileCheck2,
      },
      {
        title: "Booking visibility",
        body: "Customers and professionals can follow booking statuses and use booking-specific communication tools.",
        Icon: CalendarCheck2,
      },
      {
        title: "Report a concern",
        body: "Customers and professionals can submit a report with supporting details for admin review.",
        Icon: HeartHandshake,
      },
      {
        title: "Service history",
        body: "Completed services appear in the customer dashboard. Completion dates are shown only when recorded.",
        Icon: CalendarCheck2,
      },
      {
        title: "Protection eligibility",
        body: "Eligible confirmed or completed bookings can show the configured support period. This is not insurance, a warranty, or a guaranteed refund.",
        Icon: ShieldCheck,
      },
    ],
    action: { label: "Browse services", to: "/services" },
  },
  refunds: {
    eyebrow: "Payment questions",
    title: "Need help with a payment?",
    description:
      "Payment questions are best reviewed with the details of the related booking. This page does not add refund terms or timing beyond the information shown in your booking.",
    Icon: ReceiptText,
    items: [
      {
        title: "Open the booking",
        body: "Review the booking status and payment information from your dashboard.",
        Icon: CalendarCheck2,
      },
      {
        title: "Share the details",
        body: "For a payment question, contact support and include the booking reference so the team can review it.",
        Icon: Mail,
      },
    ],
    action: { label: "Email support", href: "mailto:support@proservice.app" },
  },
};

export function InfoPage({ page }: { page: InfoPageKey }) {
  const content = pages[page];
  const HeroIcon = content.Icon;

  return (
    <>
      <section className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
          <div className="max-w-3xl">
            <div className="flex items-center gap-3 text-primary">
              <span className="grid h-11 w-11 place-items-center rounded-lg bg-accent">
                <HeroIcon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold uppercase text-primary">{content.eyebrow}</span>
            </div>
            <h1 className="mt-6 text-4xl font-bold leading-tight text-foreground sm:text-5xl">
              {content.title}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {content.description}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-12 md:py-16">
        <div className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {content.items.map(({ title, body, Icon }, index) => (
            <article key={title} className="border-t border-border py-6">
              <div className="flex items-center justify-between">
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  0{index + 1}
                </span>
              </div>
              <h2 className="mt-5 text-lg font-semibold text-foreground">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </article>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-border pt-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Information reflects the current ProService experience.
          </div>
          {content.action.to ? (
            <Button asChild>
              <Link to={content.action.to}>
                {content.action.label}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : content.action.href ? (
            <Button asChild>
              <a href={content.action.href}>
                {content.action.label}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          ) : null}
        </div>
      </section>
    </>
  );
}