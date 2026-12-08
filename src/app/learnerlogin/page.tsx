// The old address of the student and teacher sign-in. It shows the same page
// (canonical /studentlogin) rather than redirecting: browsers cached the earlier
// permanent /studentlogin → /learnerlogin redirect, and the mobile apps and
// sent emails still link here.
export const dynamic = "force-dynamic";
export { default, metadata } from "../studentlogin/page";
