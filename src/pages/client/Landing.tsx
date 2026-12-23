import { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Coffee,
  Menu,
  MessageCircle,
  Package,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getActiveProducts, getCategories, formatMoney } from "@/utils/store";
import { photo } from "@/utils/photo";
import { useApp } from "@/contexts/AppContext";
import CategoryIcon from "@/components/CategoryIcon";
import { useT } from "@/i18n/I18nProvider";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import InstallAppButton from "@/components/InstallAppButton";

const slides = ["cappuccino", "espresso", "iced"];
const copy = {
  en: ["Home", "Where every cup", "tells a story."],
  fr: ["Accueil", "Où chaque tasse", "raconte une histoire."],
  es: ["Inicio", "Donde cada taza", "cuenta una historia."],
  it: ["Home", "Dove ogni tazza", "racconta una storia."],
  ar: ["الرئيسية", "حيث كل فنجان", "يروي قصة."],
};
const ease = [0.19, 1, 0.22, 1] as const;

export default function Landing() {
  const navigate = useNavigate();
  const { t, lang } = useT();
  const { syncTick, orders } = useApp();
  const [products, setProducts] = useState(getActiveProducts);
  const [categories, setCategories] = useState(getCategories);
  const [category, select] = useState("All");
  const [open, toggle] = useState(false);
  const [slide, show] = useState(0);
  const { scrollY } = useScroll();
  const drift = useTransform(scrollY, [0, 850], [0, 115]);
  const reduced = useReducedMotion();
  const [solid, setSolid] = useState(false);
  useEffect(() => scrollY.on("change", (v) => setSolid(v > 40)), [scrollY]);
  useEffect(() => {
    setProducts(getActiveProducts());
    setCategories(getCategories());
  }, [syncTick, orders]);
  const filtered = products.filter(
    (p) => category === "All" || p.category === category,
  );
  const [home, first, last] = copy[lang];
  const go = (path: string) => {
    toggle(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    navigate(path);
  };
  const brand = (
    <button className="brand" dir="ltr" onClick={() => go("/")}>
      <img alt="" src="/mark.png" />
      HEBLI
    </button>
  );
  const staff = (
    <button className="staff" onClick={() => go("/staff")}>
      <ShieldCheck size={17} />
      {t("nav.staff")}
    </button>
  );
  const links = (
    <>
      {[
        [home, "/"],
        [t("nav.menu"), "/client/menu"],
        [t("nav.track"), "/client/track"],
        [t("nav.support"), "/client/support"],
      ].map(([label, path]) => (
        <button
          key={path}
          aria-current={path === "/" ? "page" : undefined}
          onClick={() => go(path)}
        >
          {label}
        </button>
      ))}
    </>
  );
  return (
    <div className="house">
      <nav className={solid || open ? "solid" : ""}>
        <div className="frame topbar">
          {brand}
          <div className="links">{links}</div>
          <div className="tools">
            <InstallAppButton />
            <LanguageSwitcher />
            {staff}
            <button
              className="hamb"
              aria-label="Navigation"
              aria-expanded={open}
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div
              className="drawer"
              initial={{ height: 0 }}
              animate={{ height: "auto" }}
              exit={{ height: 0 }}
              transition={{ duration: 0.35, ease }}
            >
              {links}
              {staff}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
      <section className="hero">
        <motion.div className="scenery" style={{ y: reduced ? 0 : drift }}>
          <AnimatePresence initial={false}>
            {slides.map(
              (src, i) =>
                i === slide && (
                  <motion.img
                    key={src}
                    src={`/${src}.jpg`}
                    alt=""
                    initial={{ opacity: 0, scale: 1.09 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{
                      opacity: { duration: 0.65 },
                      scale: { duration: 1.6, ease },
                    }}
                  />
                ),
            )}
          </AnimatePresence>
        </motion.div>
        <div className="frame stage">
          <div className="intro">
            <div className="eyebrow">{t("landing.tagline")}</div>
            <h1 key={lang}>
              <span>
                <b>{first}</b>
              </span>
              <span>
                <em>{last}</em>
              </span>
            </h1>
            <p>
              {lang === "fr"
                ? "Découvrez l’art du café de spécialité, préparé avec passion et précision."
                : t("landing.hero.subtitle")}
            </p>
            <div className="actions">
              <button className="primary" onClick={() => go("/client/menu")}>
                {t("landing.browse")}
                <ArrowRight size={20} />
              </button>
              <button className="outline" onClick={() => go("/client/track")}>
                <Package size={19} />
                {t("nav.track")}
              </button>
            </div>
          </div>
          <div className="baseline">
            <div className="stats">
              {[
                {
                  Icon: Coffee,
                  n: products.length + "+",
                  label: t("landing.stats.drinks"),
                },
                { Icon: Star, n: "4.9", label: t("landing.stats.rating") },
                { Icon: Clock3, n: "24/7", label: t("landing.stats.service") },
              ].map(({ Icon, n, label }) => (
                <div key={label}>
                  <Icon size={24} />
                  <div>
                    <strong dir="ltr">{n}</strong>
                    <small>{label}</small>
                  </div>
                </div>
              ))}
            </div>
            <div className="carousel" dir="ltr">
              <span aria-live="polite">0{slide + 1}</span>
              <div className="meter">
                <i style={{ transform: `translateX(${slide * 100}%)` }} />
              </div>
              <span>03</span>
              <button
                aria-label="Previous photo"
                onClick={() => show((slide + 2) % 3)}
              >
                <ArrowLeft size={20} />
              </button>
              <button
                aria-label="Next photo"
                onClick={() => show((slide + 1) % 3)}
              >
                <ArrowRight size={20} />
              </button>
            </div>
          </div>
        </div>
      </section>
      <main className="frame collection">
        <div className="eyebrow">{t("landing.collection")}</div>
        <div className="sectionHead">
          <h2>
            {t("landing.signature")} <em>{t("landing.creations")}</em>
          </h2>
          <button onClick={() => go("/client/menu")}>
            {t("landing.start")}
            <ArrowUpRight size={19} />
          </button>
        </div>
        <div className="categories scrollbar-hide">
          {["All", ...categories.map((c) => c.name)].map((name) => (
            <button
              key={name}
              aria-pressed={name === category}
              onClick={() => select(name)}
            >
              {name === category && (
                <motion.div
                  layoutId="filter"
                  transition={{ type: "spring", bounce: 0.14, duration: 0.45 }}
                />
              )}
              <span>
                {name !== "All" && (
                  <CategoryIcon category={name} className="size-4" />
                )}
                {name === "All" ? t("menu.all") : name}
              </span>
            </button>
          ))}
        </div>
        <div className="catalog" key={category}>
          {filtered.map((p, i) => (
            <motion.button
              className="drink"
              key={p.id}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, ease, delay: (i % 4) * 0.06 }}
              onClick={() => go("/client/menu")}
            >
              <div className="photo">
                {photo(p) ? (
                  <img loading="lazy" src={photo(p)} alt={p.name} />
                ) : (
                  <CategoryIcon category={p.category} className="size-14" />
                )}
              </div>
              <div className="detail">
                <small>{p.category}</small>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                <div>
                  {formatMoney(p.price)}
                  <ArrowUpRight size={19} />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
        {!filtered.length && <p>{t("menu.noResults")}</p>}
        <button
          className="primary mx-auto mt-12"
          onClick={() => go("/client/menu")}
        >
          {t("landing.start")} <ArrowRight size={20} />
        </button>
      </main>
      <footer className="frame">
        {brand}
        <span>{t("landing.tagline")} © 2026</span>
        <a
          href="https://www.instagram.com/ysn.bnt/"
          target="_blank"
          rel="noreferrer"
        >
          {t("landing.footer.createdWith")} ♥ {t("landing.footer.by")} Yassine
          Bentoumia
        </a>
      </footer>
      <button
        className="support"
        aria-label={t("landing.help")}
        title={t("landing.help")}
        onClick={() => go("/client/support")}
      >
        <MessageCircle size={23} />
      </button>
    </div>
  );
}
