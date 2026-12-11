import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { PRIMARY_CTA, PRIMARY_NAV } from "../../content/site";
import { LinkButton } from "../ui/Button";
import { cn } from "../ui/cn";
import { LogoMark } from "../LogoMark";
import { playLogo } from "../../motion/logo";

function Wordmark() {
  return (
    <Link
      to="/"
      className="flex min-h-11 items-center gap-3 text-ink no-underline"
      aria-label="Solid Code Solutions, home"
      onPointerEnter={playLogo}
      onFocus={playLogo}
    >
      <LogoMark className="size-9 lg:size-10" />
      <span className="font-logo text-xl font-bold tracking-[0.01em] max-[359px]:hidden lg:text-[22px]">
        Solid Code Solutions
      </span>
    </Link>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "nav-link relative py-2 text-[15px] no-underline transition-colors duration-150",
    isActive ? "text-white" : "text-ink-soft hover:text-white",
  );

function MenuIcon() {
  return (
    // Three bars that fold into a cross (styles/motion.css, keyed off the button's aria-expanded)
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="menu-icon">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

/** Below 1024px: a full-height panel with the same links */
function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !panelRef.current) return;
      // Keep Tab inside the panel and the menu button
      const focusable = [
        ...document.querySelectorAll<HTMLElement>("#mobile-nav a, [aria-controls='mobile-nav']"),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div
      id="mobile-nav"
      ref={panelRef}
      hidden={!open}
      className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-line bg-bg/[0.97] px-4 pt-6 pb-10 backdrop-blur-md sm:px-6 lg:hidden"
    >
      <nav aria-label="Mobile">
        <ul className="m-0 flex list-none flex-col p-0">
          {PRIMARY_NAV.map((item, i) => (
            <li key={item.to} className="menu-item border-b border-line" style={{ "--i": i } as CSSProperties}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  cn("display flex min-h-16 items-center justify-between text-[28px] no-underline", isActive ? "text-white" : "text-ink-soft")
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && <span aria-hidden="true" className="size-2 rounded-[2px] bg-focus shadow-[0_0_10px_var(--color-focus)]" />}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <LinkButton to={PRIMARY_CTA.to} className="mt-8 w-full" cta="discuss_project" ctaLocation="mobile_menu">
        {PRIMARY_CTA.label}
      </LinkButton>
    </div>
  );
}

export default function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // A solid bar once the page scrolls; transparent over each page's header
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the menu when the route changes
  useEffect(() => setMenuOpen(false), [pathname]);

  // The panel is a sibling of the header, not a child: the open header has a
  // backdrop-filter, which makes it the containing block for fixed
  // descendants and would clip the panel to the header's 64px height.
  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-250",
          scrolled || menuOpen ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:h-[84px] lg:px-16">
          <Wordmark />
          <nav aria-label="Primary" className="hidden items-center gap-9 lg:flex">
            {PRIMARY_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
            <LinkButton to={PRIMARY_CTA.to} size="sm" className="min-h-[42px] px-[18px]" cta="discuss_project" ctaLocation="header">
              {PRIMARY_CTA.label}
            </LinkButton>
          </nav>
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-[10px] border border-line bg-white/[0.03] text-ink lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <MenuIcon />
          </button>
        </div>
      </header>
      <MobileNav open={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}
