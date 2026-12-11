"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { FaWhatsapp } from "react-icons/fa6";
import { HiXMark } from "react-icons/hi2";

const PHONE = "6588666375";
const PREFILL = "Hi Tertiary Infotech Academy, I'd like to know more about your Advanced Certificate courses.";
const WA_URL = `https://wa.me/${PHONE}?text=${encodeURIComponent(PREFILL)}`;
const AVATAR = "/images/chat-avatar.svg";

export function WhatsAppWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [formInView, setFormInView] = useState(false);

  useEffect(() => {
    if (!pathname?.startsWith("/courses/")) return;
    const registration = document.getElementById("register");
    if (!registration) return;

    const observer = new IntersectionObserver(([entry]) => setFormInView(entry.isIntersecting));
    observer.observe(registration);
    return () => {
      observer.disconnect();
      setFormInView(false);
    };
  }, [pathname]);

  // Customer-facing widget — never render on /admin pages.
  // Nor on the sign-in pages or inside the LMS portal (app screens).
  if (
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/lms") ||
    pathname?.startsWith("/certificate-view") ||
    pathname?.startsWith("/contract-view") ||
    pathname?.startsWith("/contract-sign") ||
    pathname === "/studentlogin" ||
    pathname === "/learnerlogin" ||
    pathname === "/adminlogin"
  )
    return null;

  return (
    <div className={`fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3 ${formInView && !open ? "max-sm:hidden" : ""}`}>
      {open && (
        <div className="glass w-[min(88vw,300px)] rounded-2xl border border-white/15 overflow-hidden shadow-[var(--shadow-glow-blue-lg)]">
          <header className="flex items-center gap-3 bg-[#075E54] px-4 py-3">
            <Image src={AVATAR} alt="" width={40} height={40} className="h-10 w-10 rounded-full ring-2 ring-white/40" />
            <div className="leading-tight">
              <p className="font-bold text-white">Course Assistant</p>
              <p className="text-xs text-white/90">Ask about any course</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="ml-auto text-white/80 hover:text-white transition"
            >
              <HiXMark className="h-5 w-5" />
            </button>
          </header>
          <div className="p-4 space-y-3 text-sm">
            <div className="rounded-2xl bg-white/5 border border-white/10 px-3 py-2 text-white/80">
              Hi there! 👋 Chat with us on WhatsApp about our Advanced Certificate courses in AI, Cyber Security & Blockchain.
            </div>
            <a
              href={WA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-full bg-[#075E54] px-4 py-2.5 font-semibold text-white hover:bg-[#054d45] transition"
            >
              <FaWhatsapp className="h-5 w-5" />
              Start Chat
            </a>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close WhatsApp chat" : "Chat on WhatsApp"}
        className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-[var(--shadow-glow-blue-lg)] ring-2 ring-white hover:scale-105 transition"
      >
        {!open && (
          <span className="wa-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#25D366]" />
        )}
        {open ? (
          <HiXMark className="relative h-7 w-7 text-[#075E54]" />
        ) : (
          <>
            <Image src={AVATAR} alt="" width={64} height={64} priority className="relative h-16 w-16 rounded-full" />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#25D366] ring-2 ring-white">
              <FaWhatsapp className="h-3.5 w-3.5 text-white" />
            </span>
          </>
        )}
      </button>
    </div>
  );
}
