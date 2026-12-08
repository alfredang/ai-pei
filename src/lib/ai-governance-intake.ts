import { GST_RATE } from "./course-fee";

export const AI_GOVERNANCE_SLUG = "advanced-certificate-in-ai-security-and-governance-management";
export const AI_GOVERNANCE_COURSE_CODE = "TGS-2026065022";
export const AI_GOVERNANCE_GOBUSINESS_APPLICATION_REF = "FU265498016";
export const AI_GOVERNANCE_PERMISSION_DIRECTORY =
  "https://www.tpgateway.gov.sg/resources/information-for-private-education-institutions-%28peis%29/pei-listing#:~:text=Permitted%20Courses%20Offered%20by%20PEIs";
export const AI_GOVERNANCE_IMAGE = {
  url: "/images/programmes/ai-governance-launch-review.webp",
  width: 1480,
  height: 987,
  alt: "Illustration of an AI governance lead reviewing a system in a Singapore office",
};
export const AI_GOVERNANCE_BROCHURE = "/brochures/ai-security-and-governance-january-2027.pdf";
/** "AI security" keyword link (owner, 8 Dec 2026), also used in the 2027 promotion blog post. */
export const WSQ_AI_SECURITY_PROFESSIONAL = "https://www.tertiarycourses.com.sg/wsq-ai-security-professional.html";

/** Class format (owner, 8 Dec 2026). 39 sessions of 3 hours = 13 weeks of 3 evenings. */
export const AI_GOVERNANCE_CLASSES = {
  delivery: "Live online, led by an instructor",
  schedule: "3 evenings a week, 7pm to 10pm",
  timeZone: "Singapore time (SGT, GMT+8)",
  style: "Highly hands-on and practical",
};

const startsAt = Date.parse("2027-01-01T00:00:00+08:00");
const januaryEndsAt = Date.parse("2027-02-01T00:00:00+08:00");
const endsAt = Date.parse("2028-01-01T00:00:00+08:00");
const beforeGst = 1000;
const includingGst = Math.round(beforeGst * (1 + GST_RATE) * 100) / 100;

export const AI_GOVERNANCE_OFFER = {
  beforeGst,
  includingGst,
  instalment: includingGst / 2,
  startsOn: "2027-01-01",
  endsOn: "2027-12-31",
  dates: "1 Jan to 31 Dec 2027",
};

export function aiGovernanceOfferStatus(now = Date.now()) {
  if (now < startsAt) return "upcoming";
  if (now < endsAt) return "active";
  return "ended";
}

export function aiGovernanceJanuaryIntake(now = Date.now()) {
  return now < januaryEndsAt ? "January 2027 intake" : undefined;
}
