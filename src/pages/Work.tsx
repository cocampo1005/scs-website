import SEO from "../components/SEO";
import JsonLd from "../components/JsonLd";
import { PageHeader } from "../components/layout/PageHeader";
import { ClosingCta } from "../components/ClosingCta";
import { FeaturedProject } from "../components/work/FeaturedProject";
import { WebsiteCard } from "../components/work/WebsiteCard";
import { Bento } from "../components/ui/Bento";
import { Container, SectionHeading } from "../components/ui/Section";
import { SOFTWARE_CASES, WEBSITE_CASES, workPath } from "../content/work";
import { ORIGIN } from "../constants/seo";
import { useScrollToHash } from "../hooks/useScrollToHash";
import { revealGroup } from "../motion/reveal";

export default function Work() {
  useScrollToHash();
  return (
    <>
      <SEO
        title="Work: Custom Software Case Studies"
        description="Custom software in daily use: a records management platform, a scheduling platform and our own financial management platform, each built around a real business process, plus custom-coded websites with working functionality built in."
        path="/work"
      >
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Work by Solid Code Solutions",
            url: `${ORIGIN}/work`,
            hasPart: [...SOFTWARE_CASES, ...WEBSITE_CASES].map((c) => ({
              "@type": "Article",
              headline: c.title,
              url: `${ORIGIN}${workPath(c.slug)}`,
            })),
          }}
        />
      </SEO>

      <PageHeader
        eyebrow="Work"
        title="Real systems, built around real processes."
        lead="Each software project below started with a process that generic tools couldn't handle. The custom-coded websites that follow are the secondary service, each with working functionality built in."
      />

      <section aria-labelledby="software" className="pb-16 lg:pb-24">
        <Container className="flex flex-col gap-8">
          <SectionHeading id="software" eyebrow="Custom software" title="Case studies" size="md" />
          <div className="flex flex-col gap-6 lg:gap-8">
            {SOFTWARE_CASES.map((c, i) => (
              <FeaturedProject key={c.slug} study={c} index={i} reverse={i % 2 === 1} />
            ))}
          </div>
        </Container>
      </section>

      <section id="websites" aria-labelledby="websites-heading" className="scroll-mt-28 pb-16 lg:pb-24">
        <Container className="flex flex-col gap-6">
          <SectionHeading
            id="websites-heading"
            eyebrow="Custom-coded websites"
            title="Websites that do more than inform"
            size="md"
            lead="Our secondary service: websites written from scratch, with the working parts a business needs built in. Live property data, a subscriber system, guided forms and content the client can manage."
          />
          <Bento ref={revealGroup("drop")}>
            {WEBSITE_CASES.map((c) => (
              <WebsiteCard key={c.slug} study={c} />
            ))}
          </Bento>
        </Container>
      </section>

      <ClosingCta
        eyebrow="Your project"
        title="Have a process that should be simpler?"
        text="Tell us what slows your team down. We'll reply with questions and a practical first version to discuss."
        secondary={{ label: "Our services", to: "/services" }}
      />
    </>
  );
}
