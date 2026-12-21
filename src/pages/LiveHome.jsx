import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Hero from "../components/v2/Hero";
import NowSection from "../components/v2/NowSection";
import Impact from "../components/v2/Impact";
import Section from "../components/v2/Section";
import ExperienceUptime from "../components/v2/ExperienceUptime";
import WorkList from "../components/v2/WorkList";
import Skills, { Marquee } from "../components/v2/Skills";
import Contact from "../components/v2/Contact";
import LiveArchitecture from "../components/live/LiveArchitecture";

// Old multi-page URLs land on the matching section.
const LEGACY = {
  "/experience": "experience",
  "/projects": "work",
  "/system-design": "stack",
  "/achievements": "work",
  "/skills": "skills",
  "/contact": "contact",
};

export default function LiveHome() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const id = LEGACY[pathname] ?? hash.replace("#", "");
    if (!id) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 400);
    return () => clearTimeout(t);
  }, [pathname, hash]);

  return (
    <>
      <Hero />
      <Impact />
      <NowSection />
      <Section
        id="stack"
        index="02"
        label="playground · simulated stack"
        title={<>Don't take my word for it. <span className="font-serif italic font-normal text-signal">Send a request.</span></>}
      >
        <LiveArchitecture />
      </Section>
      <ExperienceUptime />
      <Marquee />
      <WorkList />
      <Skills />
      <Contact />
    </>
  );
}
