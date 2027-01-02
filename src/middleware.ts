import { NextRequest, NextResponse } from "next/server";
import { htmlPath, STOREFRONT_ORIGIN } from "@/lib/html-url";

// Cheap presence check only: if a session cookie exists, let the request
// through and let the server-side `auth()` in AdminLayout do the real
// validation. Edge-runtime JWT decoding was flaky and was kicking signed-in
// users back to /admin/login even when the server saw a valid session.
const SESSION_COOKIE_NAMES = [
  "ti_admin_session", // primary — our own HMAC cookie, immune to NextAuth hiccups
  "__Secure-authjs.session-token",
  "authjs.session-token",
];

// The LMS portal and the two sign-in pages live on bare paths (no .html), like
// /admin, because they are app screens rather than SEO pages.
// "/admin" or "/admin/…" only: a bare startsWith("/admin") would also catch
// "/adminlogin" and bounce the sign-in page to itself.
function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isAppPath(pathname: string): boolean {
  return (
    isAdminPath(pathname) ||
    pathname === "/lms" ||
    pathname.startsWith("/lms/") ||
    pathname === "/studentlogin" ||
    pathname === "/learnerlogin" ||
    pathname === "/adminlogin"
  );
}

// Old addresses Google still lists that have a direct match on this site (owner,
// 24 Dec 2026). Every other old storefront URL goes to the storefront: see
// isOldStorefrontPath below and the not-found branch of app/[slug]/page.tsx.
const MOVED_PAGES: Record<string, string> = {
  "/privacy-policy": "/privacy.html",
  "/pei-diploma-certifiates-courses": "/courses.html",
  "/pei-diploma-certifiates-courses/pei-advanced-certificates": "/courses.html",
};

// Copies of tertiaryinfotech.com pages that differ from the .com version by now, so
// a canonical alone might not keep them out of Google: sent to the same path
// there (owner, 2 Jan 2027). Their page files are no longer reached.
const MOVED_TO_COM = new Set([
  "/ai-solutions",
  "/ai-agent-deployment",
  "/tpqa-consultancy",
  "/wsq-course-development",
  "/edtools/whiteboard",
  "/edtools/financial-trend-analysis",
]);

// First path segments that belong to this site. A deeper path under any other
// first segment ("/adult-training-courses/x/y.html", "/customer/account/") can
// only be an old storefront address. One-segment paths are decided by
// app/[slug]/page.tsx, which knows the CMS pages.
const OWN_SEGMENTS = new Set([
  "admin",
  "api",
  "_next",
  "lms",
  "blog",
  "courses",
  "edtools",
  "certificate-view",
  "contract-sign",
  "contract-view",
  "checkin",
  ".well-known",
]);

function isOldStorefrontPath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2 || OWN_SEGMENTS.has(segments[0])) return false;
  const last = segments[segments.length - 1];
  // Pages only: a file such as /images/logo.png is left alone.
  return pathname.endsWith("/") || last.endsWith(".html") || !last.includes(".");
}

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // "/Home" (and /home, /home.html) is the homepage: Google has it indexed, and
  // the .html rule below would otherwise send it to a 404 at /Home.html.
  if (/^\/home(\.html)?$/i.test(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url, 301);
  }

  const movedTo = MOVED_PAGES[pathname.replace(/\.html$/, "")];
  if (movedTo) {
    const url = req.nextUrl.clone();
    url.pathname = movedTo;
    url.search = "";
    return NextResponse.redirect(url, 301);
  }

  const comPath = pathname.replace(/\.html$/, "");
  if (MOVED_TO_COM.has(comPath)) {
    return NextResponse.redirect(`https://www.tertiaryinfotech.com${comPath}`, 301);
  }

  if (isOldStorefrontPath(pathname)) {
    return NextResponse.redirect(`${STOREFRONT_ORIGIN}${pathname}`, 301);
  }

  const isPublicPageRequest =
    !isAppPath(pathname) &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/_next") &&
    pathname !== "/robots.txt" &&
    pathname !== "/sitemap.xml" &&
    pathname !== "/opengraph-image" &&
    !pathname.includes(".");

  if ((req.method === "GET" || req.method === "HEAD") && isPublicPageRequest) {
    const target = htmlPath(pathname);
    if (target !== pathname) {
      const url = req.nextUrl.clone();
      url.pathname = target;
      // Browsers cache bare 301s forever; force revalidation so a future
      // change to the URL scheme doesn't leave stale redirects in browsers.
      return new NextResponse(null, {
        status: 301,
        headers: { location: url.toString(), "cache-control": "no-cache" },
      });
    }
  }

  const canRewriteHtml =
    !isAppPath(pathname) &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/_next") &&
    (pathname === "/index.html" || pathname.endsWith(".html"));

  if (canRewriteHtml) {
    const url = req.nextUrl.clone();
    if (pathname === "/index.html") {
      // Serve the homepage directly — no redirect. Browsers that cached the
      // old "/" → "/index.html" 301 would otherwise visibly bounce twice.
      // HomeUrlCleanup fixes the visible URL client-side.
      url.pathname = "/";
      return NextResponse.rewrite(url);
    }
    url.pathname = pathname.slice(0, -5);
    return NextResponse.rewrite(url);
  }

  // Always forward the resolved pathname so AdminLayout (RSC) can detect the
  // login route and skip its own cookie-bounce — otherwise /admin/login loops.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  const passthrough = () =>
    NextResponse.next({ request: { headers: requestHeaders } });

  // The old staff sign-in URL moved to /adminlogin (as on tertiarycourses.com.sg).
  if (pathname === "/admin/login") {
    const url = req.nextUrl.clone();
    url.pathname = "/adminlogin";
    return NextResponse.redirect(url, 301);
  }

  // The class check-in needs no sign-in (as on ai-mms). It keeps its /lms address,
  // printed in QR codes, and is served from /checkin, outside the LMS shell.
  if (pathname.startsWith("/lms/checkin/")) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice("/lms".length);
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }

  const isLms = pathname === "/lms" || pathname.startsWith("/lms/");
  if (!isAdminPath(pathname) && !isLms) {
    return passthrough();
  }
  const hasSession = SESSION_COOKIE_NAMES.some(
    (name) => req.cookies.get(name)?.value,
  );
  if (hasSession) {
    return passthrough();
  }
  if (isLms) {
    const url = req.nextUrl.clone();
    url.pathname = "/studentlogin";
    url.search = "";
    url.searchParams.set("next", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(url);
  }
  // Diagnostic: list every cookie name the request DID send so we can spot
  // whether the session cookie was renamed, dropped, or simply never issued.
  // Logs to the Next dev server console — does not leak to the browser.
  const cookieNames = req.cookies.getAll().map((c) => c.name);
  console.warn(
    `[middleware] bouncing → /adminlogin (path=${pathname}) — cookies present: [${cookieNames.join(", ") || "(none)"}]`,
  );
  const url = req.nextUrl.clone();
  url.pathname = "/adminlogin";
  url.searchParams.set("from", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
