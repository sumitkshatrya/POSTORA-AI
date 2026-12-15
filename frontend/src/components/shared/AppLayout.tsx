import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Outlet } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { TopNavigation } from "./TopNavigation";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      <AppSidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="lg:pl-64 flex min-h-screen min-w-0 flex-col">
        <TopNavigation onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 min-w-0 px-3.5 py-5 sm:px-6 sm:py-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
