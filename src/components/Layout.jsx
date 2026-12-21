import { Outlet } from "react-router-dom";
import { motion, useScroll, useSpring } from "framer-motion";
import StatusBar from "./v2/StatusBar";
import FloatingReactions from "./v2/FloatingReactions";
import ExperienceChatbot from "./ExperienceChatbot";
import Preloader from "./Preloader";
import CustomCursor from "./CustomCursor";
import { LiveProvider } from "./live/LiveProvider";
import GhostCursors from "./live/GhostCursors";
import { useVisitorTracking } from "../hooks/useVisitorTracking";

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 25, mass: 0.3 });
  return <motion.div style={{ scaleX }} className="fixed inset-x-0 top-12 z-[60] h-px origin-left bg-signal" />;
}

export default function Layout() {
  useVisitorTracking();

  return (
    <LiveProvider>
      <div className="relative min-h-screen bg-ink text-paper">
        <Preloader />
        <CustomCursor />
        <StatusBar />
        <ScrollProgress />
        <GhostCursors />
        <FloatingReactions />
        <ExperienceChatbot minimal />
        <main>
          <Outlet />
        </main>
      </div>
    </LiveProvider>
  );
}
