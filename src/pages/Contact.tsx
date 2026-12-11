import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronDown, Mail, Phone } from "lucide-react";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import "../styles/phone-input.css";
import SEO from "../components/SEO";
import JsonLd from "../components/JsonLd";
import { TurnstileWidget, type TurnstileHandle } from "../components/contact/TurnstileWidget";
import { PageHeader } from "../components/layout/PageHeader";
import { Accordion } from "../components/ui/Accordion";
import { Button } from "../components/ui/Button";
import { Container, Eyebrow } from "../components/ui/Section";
import { cn } from "../components/ui/cn";
import { INQUIRY_SERVICES } from "../content/contactForm";
import { CONTACT } from "../content/site";
import { CONTACT_FAQ, CONTACT_NEXT_STEPS } from "../content/services";
import { findCaseStudy } from "../content/work";
import { ORIGIN } from "../constants/seo";
import { useScrollToHash } from "../hooks/useScrollToHash";
import { validateContact, type ContactErrors } from "../utils/contactValidation";
import { sendContactMessage } from "../utils/contactApi";
import { similarProjectMessage } from "../utils/similarProjectLinks";

type FormState = {
  name: string;
  email: string;
  company: string;
  service: string;
  message: string;
  confirm: boolean; // "this is an inquiry, not a solicitation"
  website: string; // honeypot
  phoneDigits: string; // full international number, digits only
  phoneDial: string;
  phoneDisplay: string; // formatted for the email, e.g. +44 7700 900123
};

type FieldErrors = ContactErrors & { verification?: string };

const EMPTY_FORM: FormState = {
  name: "",
  email: "",
  company: "",
  service: "",
  message: "",
  confirm: false,
  website: "",
  phoneDigits: "",
  phoneDial: "",
  phoneDisplay: "",
};


function sendErrorMessage(error: string) {
  switch (error) {
    case "validation":
      return "Please fix the highlighted fields.";
    case "verification":
      return "We couldn't verify your browser. Please complete the security check again, then resend.";
    case "rate_limited":
      return "Too many attempts. Please try again later or email us directly.";
    case "timeout":
      return "Network seems slow. Please try again in a moment.";
    default:
      return "Couldn't send the message right now. Please try again or email us directly.";
  }
}

const INPUT =
  "block w-full min-h-12 rounded-[var(--radius-control)] border bg-bg/60 px-3.5 font-sans text-[15px] text-ink placeholder:text-ink-subtle transition-colors focus:border-transparent focus:outline-2 focus:outline-offset-1 focus:outline-focus";

// Field outlines at 50% lavender: the 3:1 contrast WCAG asks of form controls on the tile
const BORDER = "border-[rgb(196_181_253/0.5)]";

// Guidance shown under a field, linked to it for screen readers and kept
// visible when the field has an error
const HINTS: Partial<Record<keyof FieldErrors, ReactNode>> = {
  message: "No technical details needed. Please avoid sensitive information.",
};

// The order fields appear in, so focus goes to the first one with a problem
const FIELD_ORDER = ["name", "email", "company", "phone", "service", "message", "confirm"] as const;

function Field({
  field,
  label,
  optional,
  error,
  className,
  children,
}: {
  field: keyof FieldErrors;
  label: string;
  optional?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  const hint = HINTS[field];
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label className="flex flex-col gap-2 text-sm font-medium text-ink-soft">
        <span>
          {label}
          {optional && <span className="font-normal text-ink-subtle"> (optional)</span>}
        </span>
        {children}
      </label>
      {hint && (
        <p id={`hint-${field}`} className="m-0 text-[13px] leading-normal text-ink-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={`err-${field}`} className="m-0 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function ContactDetail({ icon, label, href, value, className }: { icon: ReactNode; label: string; href: string; value: string; className?: string }) {
  return (
    <a href={href} className={cn("tile tile-interactive flex items-center gap-4 p-4 text-ink no-underline sm:p-5", className)}>
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--color-fuchsia-strong),var(--color-violet-strong))] text-white shadow-[0_10px_24px_-12px_rgb(192_38_211/0.8)]">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="label text-ink-subtle">{label}</span>
        <span className="mt-1 break-all text-[15px] font-medium sm:text-base">{value}</span>
      </span>
    </a>
  );
}

export default function Contact() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState({ sending: false, ok: false, err: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [lastSentAt, setLastSentAt] = useState(0);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  // Cloudflare Turnstile token: single use, so the widget is reset after every send
  const [token, setToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  // A second submit while one is in flight is ignored (double click, Enter held down)
  const sendingRef = useRef(false);
  // When the visitor started filling the form; the server treats near-instant sends as bots
  const startedAtRef = useRef(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  useScrollToHash();

  // "Start a similar project" links prefill the message with the project's context
  useEffect(() => {
    if (searchParams.get("intent") !== "start-similar") return;
    const study = findCaseStudy(searchParams.get("project") ?? undefined);
    const seed = similarProjectMessage(study, searchParams.get("title"));
    const service = study ? (study.kind === "software" ? "custom-software" : "website") : "";
    setForm((s) => ({ ...s, message: s.message.trim() ? s.message : seed, service: s.service || service }));
  }, [searchParams]);

  const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  const onToken = useCallback((value: string | null) => {
    setToken(value);
    if (value) setErrors((current) => ({ ...current, verification: undefined }));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sendingRef.current) return;
    setStatus((s) => ({ ...s, err: "", ok: false }));
    setErrors({});
    // The honeypot isn't checked here: autofill can fill it for a real person,
    // so the server weighs it rather than the form dropping the message

    if (Date.now() - lastSentAt < 12000) {
      setStatus({ sending: false, ok: false, err: "Please wait a moment before sending another message." });
      return;
    }

    const errs: FieldErrors = validateContact({
      name: form.name,
      email: form.email,
      company: form.company,
      service: form.service,
      message: form.message,
      phone: { digits: form.phoneDigits, dialCode: form.phoneDial },
      confirm: form.confirm,
    });
    if (Object.keys(errs).length) {
      showFieldErrors(errs);
      return;
    }
    if (!token) {
      setErrors({ verification: "Please wait for the security check to finish, then send again." });
      setStatus({ sending: false, ok: false, err: "The security check hasn't finished yet." });
      return;
    }

    const hasPhone = form.phoneDigits && form.phoneDigits !== form.phoneDial;
    sendingRef.current = true;
    setStatus({ sending: true, ok: false, err: "" });
    const result = await sendContactMessage({
      name: form.name.trim(),
      email: form.email.trim(),
      company: form.company.trim(),
      service: form.service,
      message: form.message.trim(),
      phone: hasPhone ? { digits: form.phoneDigits, dialCode: form.phoneDial, display: form.phoneDisplay } : null,
      confirm: form.confirm,
      turnstileToken: token,
      website: form.website,
      elapsedMs: Date.now() - startedAtRef.current,
    });
    sendingRef.current = false;
    // The server has spent the token whatever it answered; the next send needs a new one
    turnstileRef.current?.reset();

    // Whatever went wrong, what the visitor typed stays in the form
    if (!result.ok) {
      if (result.fields && Object.keys(result.fields).length) showFieldErrors(result.fields);
      else setStatus({ sending: false, ok: false, err: sendErrorMessage(result.error) });
      return;
    }

    setStatus({ sending: false, ok: true, err: "" });
    setLastSentAt(Date.now());
    startedAtRef.current = Date.now();
    formRef.current?.reset();
    setForm(EMPTY_FORM);
  }

  // Marks the fields, announces the problem and moves focus to the first one,
  // so keyboard and screen-reader users land where the fix is needed
  function showFieldErrors(errs: FieldErrors) {
    setErrors(errs);
    setStatus({ sending: false, ok: false, err: "Please fix the highlighted fields." });
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (first) window.setTimeout(() => formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(), 0);
  }

  // The field's hint and its error, if any, are read along with its label
  const invalid = (field: keyof FieldErrors) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": [HINTS[field] && `hint-${field}`, errors[field] && `err-${field}`].filter(Boolean).join(" ") || undefined,
  });
  const border = (field: keyof FieldErrors) => (errors[field] ? "border-danger" : BORDER);

  return (
    <>
      <SEO
        title="Contact"
        description="Tell Solid Code Solutions about the project, problem or idea you have in mind. Reach us through the form, by email or by phone."
        path="/contact"
      >
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ContactPage",
            name: "Contact Solid Code Solutions",
            url: `${ORIGIN}/contact`,
            publisher: { "@type": "Organization", name: "Solid Code Solutions LLC", url: `${ORIGIN}/` },
            contactPoint: [
              {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: CONTACT.email,
                telephone: CONTACT.phoneE164,
                areaServed: "US, CO",
                availableLanguage: ["en", "es"],
              },
            ],
          }}
        />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
              { "@type": "ListItem", position: 2, name: "Contact", item: `${ORIGIN}/contact` },
            ],
          }}
        />
      </SEO>

      <PageHeader
        eyebrow="Contact"
        title="Let's talk about what you want to build."
        lead="Have a project in mind, a recurring business challenge, or an idea you're not sure how to approach? Tell us a little about it, and we'll explore the possibilities together."
        className="lg:pb-10"
      />

      {/* One bento on the page's 12 columns: the two direct contacts across the
          top, then the form (7 columns) beside what happens next and the
          questions (5 columns). Phones and tablets stack it in the same order. */}
      <section aria-label="Ways to reach us" className="pb-16 lg:pb-[100px]">
        <Container className="grid gap-2.5 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:gap-4 lg:grid-cols-12 lg:grid-rows-[auto_auto_1fr]">
          <ContactDetail
            className="lg:col-span-7"
            icon={<Mail className="size-5" aria-hidden />}
            label="Email"
            href={`mailto:${CONTACT.email}`}
            value={CONTACT.email}
          />
          <ContactDetail
            className="lg:col-span-5"
            icon={<Phone className="size-5" aria-hidden />}
            label="Phone"
            href={CONTACT.phoneTel}
            value={CONTACT.phoneDisplay}
          />

          {/* Form */}
          <div className="tile tile-feature p-5 sm:col-span-2 sm:p-8 lg:col-span-7 lg:row-span-2 lg:self-start lg:p-9">
            <form id="form" ref={formRef} onSubmit={onSubmit} noValidate className="grid scroll-mt-28 grid-cols-1 gap-5 sm:grid-cols-2">
              {/* Honeypot: a field people never see or reach, which form-filling bots
                  complete. Off-screen rather than display:none (bots skip those),
                  inert and aria-hidden so neither keyboards nor screen readers find it,
                  and marked for password managers to leave alone. If it is filled
                  anyway, the server flags the message instead of dropping it. */}
              <div aria-hidden="true" inert className="pointer-events-none absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Leave this field empty
                  <input
                    type="text"
                    name="website"
                    value={form.website}
                    onChange={onChange}
                    tabIndex={-1}
                    autoComplete="off"
                    data-1p-ignore=""
                    data-lpignore="true"
                    data-bwignore=""
                    data-form-type="other"
                  />
                </label>
              </div>

              <Field field="name" label="Name" error={errors.name}>
                <input type="text" name="name" required value={form.name} onChange={onChange} autoComplete="name" placeholder="Jane Rivera" className={cn(INPUT, border("name"))} {...invalid("name")} />
              </Field>
              <Field field="email" label="Email" error={errors.email}>
                <input type="email" name="email" required value={form.email} onChange={onChange} autoComplete="email" placeholder="jane@company.com" className={cn(INPUT, border("email"))} {...invalid("email")} />
              </Field>
              <Field field="company" label="Company or organization" optional error={errors.company}>
                <input type="text" name="company" value={form.company} onChange={onChange} autoComplete="organization" placeholder="Rivera Dental Group" className={cn(INPUT, border("company"))} {...invalid("company")} />
              </Field>
              <Field field="phone" label="Phone" optional error={errors.phone}>
                <PhoneInput
                  country="us"
                  value={form.phoneDigits}
                  onChange={(value, country, _event, formatted) => {
                    const dial = country && "dialCode" in country ? country.dialCode : "";
                    setForm((s) => ({ ...s, phoneDigits: value, phoneDial: dial, phoneDisplay: formatted }));
                  }}
                  enableSearch
                  inputProps={{ name: "phone", autoComplete: "tel", ...invalid("phone") }}
                  containerClass="scs-phone w-full"
                  inputClass={cn(
                    "scs-phone__input !w-full !min-h-12 !rounded-[var(--radius-control)] !bg-bg/60 !pl-[4.5rem] !font-sans !text-[15px] !text-ink",
                    errors.phone ? "!border-danger" : "!border-[rgb(196_181_253/0.5)]",
                  )}
                  buttonClass="scs-phone__btn !rounded-l-[var(--radius-control)] !border-[rgb(196_181_253/0.5)]"
                  dropdownClass="scs-phone__dropdown"
                  searchClass="scs-phone__search"
                />
              </Field>
              <Field field="service" label="What do you need?" error={errors.service} className="sm:col-span-2">
                <span className="relative block">
                  <select
                    name="service"
                    required
                    value={form.service}
                    onChange={onChange}
                    className={cn(INPUT, "cursor-pointer appearance-none pr-10", !form.service && "text-ink-subtle", border("service"))}
                    {...invalid("service")}
                  >
                    <option value="" disabled>
                      Choose one…
                    </option>
                    {INQUIRY_SERVICES.map((group) =>
                      group.label ? (
                        <optgroup key={group.label} label={group.label} className="bg-surface text-ink-subtle">
                          {group.options.map((o) => (
                            <option key={o.id} value={o.id} className="bg-surface text-ink">
                              {o.label}
                            </option>
                          ))}
                        </optgroup>
                      ) : (
                        group.options.map((o) => (
                          <option key={o.id} value={o.id} className="bg-surface text-ink">
                            {o.label}
                          </option>
                        ))
                      ),
                    )}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
                </span>
              </Field>
              <Field field="message" label="What would you like to build or improve?" error={errors.message} className="sm:col-span-2">
                <textarea
                  name="message"
                  required
                  rows={6}
                  value={form.message}
                  onChange={onChange}
                  placeholder="Describe your project, goals, or business challenges..."
                  className={cn(INPUT, "min-h-[150px] resize-y py-3", border("message"))}
                  {...invalid("message")}
                />
              </Field>

              {/* Qualification: one required confirmation. The box is drawn to match the inputs. */}
              <div className="flex flex-col gap-2 sm:col-span-2">
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-ink-soft">
                  <span className="relative mt-0.5 inline-flex size-5 shrink-0">
                    <input
                      type="checkbox"
                      name="confirm"
                      required
                      checked={form.confirm}
                      onChange={(e) => setForm((s) => ({ ...s, confirm: e.target.checked }))}
                      className={cn(
                        "peer size-5 cursor-pointer appearance-none rounded-[var(--radius-tag)] border bg-bg/60 transition-colors checked:border-transparent checked:bg-[linear-gradient(135deg,var(--color-fuchsia-strong),var(--color-violet-strong))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                        errors.confirm ? "border-danger" : BORDER,
                      )}
                      {...invalid("confirm")}
                    />
                    <Check className="pointer-events-none absolute inset-0 m-auto size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
                  </span>
                  <span>I&apos;m submitting a service inquiry, not a sales or marketing offer.</span>
                </label>
                {errors.confirm && (
                  <p id="err-confirm" className="m-0 pl-8 text-[13px] text-danger">
                    {errors.confirm}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <TurnstileWidget ref={turnstileRef} onToken={onToken} error={errors.verification} />
              </div>

              {/* Always in the page, so their changes are announced: success politely, problems at once */}
              <div role="status" aria-live="polite" className="sm:col-span-2 empty:hidden">
                {status.ok && <p className="m-0 font-medium text-success">Thanks — we'll be in touch shortly.</p>}
              </div>
              <div role="alert" className="sm:col-span-2 empty:hidden">
                {status.err && <p className="m-0 text-danger">{status.err}</p>}
              </div>

              <div className="flex flex-col gap-4 sm:col-span-2">
                <Button type="submit" disabled={status.sending} aria-busy={status.sending} className="w-full">
                  {status.sending ? "Sending…" : "Send inquiry"}
                </Button>
                <p className="m-0 text-center text-[13px] leading-normal text-ink-subtle">
                  We&apos;ll only use your information to respond to and follow up on your inquiry. See our{" "}
                  <Link to="/privacy" className="text-link underline underline-offset-2 hover:text-white">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>
            </form>
          </div>

          {/* What happens next */}
          <div className="tile flex flex-col gap-5 p-5 sm:col-span-2 sm:p-7 lg:col-span-5">
            <div className="flex flex-col gap-2">
              <Eyebrow tone="fuchsia">After you send it</Eyebrow>
              <h2 className="display m-0 text-[22px] sm:text-[26px]">What happens next</h2>
            </div>
            <ol className="m-0 flex list-none flex-col gap-4 p-0">
              {CONTACT_NEXT_STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span aria-hidden="true" className="label mt-0.5 shrink-0 text-fuchsia">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="m-0 text-[15px] font-semibold text-ink sm:text-base">{s.title}</h3>
                    <p className="m-0 mt-1 text-sm leading-relaxed text-ink-muted">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Questions */}
          <aside id="faq" aria-labelledby="faq-heading" className="scroll-mt-28 flex flex-col gap-5 max-lg:pt-6 sm:col-span-2 lg:col-span-5 lg:pt-3">
            <div className="flex flex-col gap-2">
              <Eyebrow>Questions</Eyebrow>
              <h2 id="faq-heading" className="display m-0 text-[22px] sm:text-[26px]">
                Before you write
              </h2>
            </div>
            <Accordion items={CONTACT_FAQ} defaultOpen={null} />
          </aside>
        </Container>
      </section>
    </>
  );
}
