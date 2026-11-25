import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import homeServicesImage from "@/assets/home-services.webp.asset.json";
import proImage from "@/assets/become-a-pro.webp.asset.json";
import verifiedImage from "@/assets/verified-professionals.webp.asset.json";
import homeCareImage from "@/assets/home-care.webp.asset.json";

const slides = [
  {
    eyebrow: "Home services",
    title: "Your Home, Our Responsibility.",
    description: "Book trusted professionals for every home need.",
    cta: "Explore Services",
    to: "/services",
    image: homeServicesImage,
    imageAlt: "A home-service professional greeting a homeowner in a bright apartment.",
    copySide: "left",
    imageFocus: "right",
  },
  {
    eyebrow: "For professionals",
    title: "Turn Your Skills Into Income.",
    description: "Join ProService and connect with customers near you.",
    cta: "Become a Pro",
    to: "/become-pro",
    image: proImage,
    imageAlt: "A skilled home-services professional standing with her tool bag.",
    copySide: "right",
    imageFocus: "left",
  },
  {
    eyebrow: "Trust and care",
    title: "Quality You Can Trust.",
    description: "Find skilled and verified professionals for your home.",
    cta: "Find Experts",
    to: "/services",
    image: verifiedImage,
    imageAlt: "A home-repair professional carefully working on a kitchen fixture.",
    copySide: "left",
    imageFocus: "right",
  },
  {
    eyebrow: "Home care",
    title: "Make Your Home Care Easier.",
    description: "Discover convenient and affordable home services.",
    cta: "Book Now",
    to: "/services",
    image: homeCareImage,
    imageAlt: "A couple relaxing at home while a professional finishes a household task.",
    copySide: "right",
    imageFocus: "left",
  },
] as const;

export function PromoCarousel() {
  const [api, setApi] = useState<CarouselApi>();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updateMotionPreference();
    mediaQuery.addEventListener("change", updateMotionPreference);

    return () => mediaQuery.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (!api) return;

    const updateActiveIndex = () => setActiveIndex(api.selectedScrollSnap());
    updateActiveIndex();
    api.on("select", updateActiveIndex);
    api.on("reInit", updateActiveIndex);

    return () => {
      api.off("select", updateActiveIndex);
      api.off("reInit", updateActiveIndex);
    };
  }, [api]);

  useEffect(() => {
    if (!api || isHovered || isFocused || prefersReducedMotion) return;

    const timer = window.setInterval(() => api.scrollNext(), 4500);
    return () => window.clearInterval(timer);
  }, [api, isHovered, isFocused, prefersReducedMotion]);

  return (
    <section className="mx-auto mt-8 max-w-6xl px-6" aria-label="ProService promotions">
      <Carousel
        data-testid="promo-carousel"
        aria-label="Promotional banners"
        className="relative"
        opts={{ loop: true, align: "start" }}
        setApi={setApi}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={(event) => {
          const nextFocus = event.relatedTarget;
          if (!(nextFocus instanceof Node) || !event.currentTarget.contains(nextFocus)) {
            setIsFocused(false);
          }
        }}
      >
        <CarouselContent className="ml-0">
          {slides.map((slide, index) => (
            <CarouselItem key={slide.title} className="pl-0">
              <article
                className={`relative isolate grid overflow-hidden rounded-lg bg-foreground shadow-card lg:h-[400px] ${
                  slide.imageFocus === "left"
                    ? "lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)]"
                    : "lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]"
                }`}
              >
                <div
                  className={`relative aspect-[3/2] w-full bg-muted lg:aspect-auto lg:h-full ${
                    slide.imageFocus === "left" ? "lg:order-1" : "lg:order-2"
                  }`}
                >
                  <img
                    src={slide.image.url}
                    alt={slide.imageAlt}
                    width={1536}
                    height={1024}
                    loading="eager"
                    fetchPriority={index === 0 ? "high" : "auto"}
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                </div>

                <div
                  className={`flex min-h-[300px] flex-col justify-center px-6 py-7 text-left sm:px-12 md:min-h-[280px] lg:min-h-0 lg:px-10 ${
                    slide.copySide === "left"
                      ? "lg:order-1 lg:text-left"
                      : "lg:order-2 lg:text-right"
                  }`}
                >
                  <div className="w-full max-w-xl">
                    <span className="inline-flex rounded-full bg-success px-3 py-1 text-xs font-semibold uppercase text-success-foreground">
                      {slide.eyebrow}
                    </span>
                    <h2 className="mt-4 text-3xl font-bold leading-tight text-primary-foreground sm:text-4xl md:text-5xl">
                      {slide.title}
                    </h2>
                    <p className="mt-3 max-w-lg text-base leading-relaxed text-primary-foreground/90 sm:text-lg">
                      {slide.description}
                    </p>
                    <Button
                      asChild
                      variant="secondary"
                      className="mt-6 h-12 rounded-lg px-5 text-foreground shadow-soft"
                    >
                      <Link to={slide.to}>
                        {slide.cta}
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </article>
            </CarouselItem>
          ))}
        </CarouselContent>
        <div className="mt-1 flex items-center justify-center gap-2 sm:mt-3">
          <CarouselPrevious
            aria-label="Previous banner"
            className="static left-auto top-auto h-10 w-10 translate-y-0 border-border bg-surface text-foreground shadow-soft hover:bg-secondary"
          />
          <div
            role="group"
            aria-label="Choose a promotional banner"
            className="flex items-center gap-0.5"
          >
            {slides.map((slide, index) => (
              <Button
                key={slide.title}
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-full p-0"
                aria-label={`Show banner ${index + 1}: ${slide.title}`}
                aria-pressed={activeIndex === index}
                onClick={() => api?.scrollTo(index)}
              >
                <span
                  className={`block h-2.5 rounded-full transition-[width,background-color] ${
                    activeIndex === index ? "w-6 bg-success" : "w-2.5 bg-muted-foreground/40"
                  }`}
                />
              </Button>
            ))}
          </div>
          <CarouselNext
            aria-label="Next banner"
            className="static right-auto top-auto h-10 w-10 translate-y-0 border-border bg-surface text-foreground shadow-soft hover:bg-secondary"
          />
        </div>
      </Carousel>
    </section>
  );
}