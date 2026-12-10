import { notFound } from "next/navigation";
import { db } from "@/db";
import { courses, courseModules } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { Container } from "@/components/layout/Container";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { AIGovernanceCurriculum, AIGovernanceHero, AIGovernancePillars, AIGovernanceStory } from "@/components/sections/AIGovernanceProgramme";
import { AI_GOVERNANCE_CLASSES, AI_GOVERNANCE_IMAGE, AI_GOVERNANCE_OFFER, AI_GOVERNANCE_SLUG, aiGovernanceJanuaryIntake, aiGovernanceOfferStatus } from "@/lib/ai-governance-intake";
import { CourseCareersAndTrainers, type CareerPathway, type CourseTrainer } from "@/components/sections/CourseCareersAndTrainers";
import styles from "./CoursePage.module.css";
import { CourseRegisterForm } from "@/components/sections/CourseRegisterForm";
import { InternationalStudentSupport } from "@/components/sections/InternationalStudentSupport";
import {
  KeywordFaqSection,
  KeywordIntroSection,
} from "@/components/sections/KeywordContent";
import { COURSE_KEYWORD_SEO } from "@/lib/keyword-seo";
import { courseFee, MODULE_FEE } from "@/lib/course-fee";
import { absoluteHtmlUrl, htmlPath, SITE_ORIGIN } from "@/lib/html-url";
import {
  HiAcademicCap,
  HiCheckBadge,
  HiClipboardDocumentCheck,
  HiMapPin,
} from "react-icons/hi2";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tertiaryinfotech.edu.sg";

// Shared boilerplate — identical for every course, edited here once.
const VENUE =
  "Classes are delivered primarily live online in a virtual classroom, so you can join from anywhere. Any in-person sessions are held at 12 Woodlands Square #07-85/86/87 Woods Square Tower 1, Singapore 737715 — 5 mins walk from Woodlands (NS9) MRT station. The venue is disabled-friendly.";
const CERTIFICATION_STATEMENTS = [
  "Certificate of Completion from Tertiary Infotech — upon meeting at least 75% attendance and passing the exam(s).",
  "OpenCerts (Statement of Achievement) from SkillsFuture Singapore — after passing the exam(s) and achieving at least 75% attendance.",
];
const POST_COURSE_SUPPORT =
  "We provide free consultation related to the subject matter after the course. Email your queries to enquiry@tertiaryinfotech.com and we will forward them to the subject matter experts.";
const CANCELLATION_POLICY =
  "You can register your interest without upfront payment. There is no penalty for withdrawal before the class commences. We reserve the right to cancel or re-schedule the course due to unforeseen circumstances; if cancelled, we refund 100% of any paid amount. The training venue is subject to change due to classroom availability.";

const CYBER_SECURITY_JOB_ROLES = [
  "IT Support Technician",
  "IT Helpdesk Specialist",
  "Desktop Support Engineer",
  "System Support Engineer",
  "Network Support Technician",
  "Junior System Administrator",
  "Linux System Administrator (Junior)",
  "Cybersecurity Technician",
  "Cybersecurity Executive",
  "Security Operations Center (SOC) Analyst - Level 1",
  "Cybersecurity Analyst (Junior)",
  "Threat Intelligence Assistant",
  "Incident Response Technician",
  "Vulnerability Assessment Assistant",
  "Penetration Testing Assistant (Junior Pen Tester)",
  "IT Security Compliance Assistant",
  "Information Security Administrator",
  "Network Security Technician",
  "Junior DevSecOps Support Engineer",
  "Cloud Security Support Technician",
];

const CYBER_SECURITY_MODULE_REGISTRATION_LINKS = [
  "https://www.tertiarycourses.com.sg/wsq-comptia-a-training.html",
  "https://www.tertiarycourses.com.sg/wsq-comptia-security-certification-prep.html",
  "https://www.tertiarycourses.com.sg/wsq-comptia-linux-training.html",
  "https://www.tertiarycourses.com.sg/wsq-comptia-cybersecurity-analyst-cysa-training.html",
  "https://www.tertiarycourses.com.sg/wsq-comptia-pentest-exam-prep.html",
];

const CYBER_SECURITY_TRAINERS = [
  {
    name: "Dr. Alfred Ang",
    qualification: "PhD in Electrical Engineering",
    conferredBy: "National University of Singapore",
    appointment: "Full-Time",
    programme: "Advanced Certificate in Cyber Security (E-Learning)",
    modules: ["CompTIA A+", "CompTIA Security+", "CompTIA Linux+", "CompTIA CySA+ / PenTest+"],
  },
  {
    name: "Dr. Sivanesan Sivakaruniam",
    qualification: "Graduate Diploma in Business Systems",
    conferredBy: "Monash University",
    appointment: "Part-Time",
    programme: "Advanced Certificate in Cyber Security (E-Learning)",
    modules: ["CompTIA Security+", "CompTIA CySA+ / PenTest+"],
  },
];

const CYBER_SECURITY_RECOMMENDED_COURSES = [
  {
    title: "WSQ - CompTIA Certified A+ Training (Core 1 and Core 2)",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-certified-a-training-core-1-and-core-2.html",
    reviews: "13 Review(s)",
    priceExclGst: "$2,000.00",
    priceInclGst: "$2,180.00",
  },
  {
    title: "WSQ - CompTIA Certified Linux+ Training",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-certified-linux-training.html",
    reviews: "2 Review(s)",
    priceExclGst: "$2,000.00",
    priceInclGst: "$2,180.00",
  },
  {
    title: "WSQ - CompTIA Cybersecurity Analyst (CySA+) Training",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-cybersecurity-analyst-cysa-training.html",
    priceExclGst: "$2,500.00",
    priceInclGst: "$2,725.00",
  },
  {
    title: "WSQ - CompTIA Certified SecurityX Training",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-certified-securityx-training.html",
    reviews: "10 Review(s)",
    priceExclGst: "$2,000.00",
    priceInclGst: "$2,180.00",
  },
  {
    title: "WSQ - CompTIA PenTest+ Training",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-pentest-training.html",
    priceExclGst: "$3,000.00",
    priceInclGst: "$3,270.00",
  },
  {
    title: "WSQ - CompTIA Certified Security+ Training",
    href: "https://www.tertiarycourses.com.sg/wsq-comptia-certified-security-training.html",
    reviews: "4 Review(s)",
    priceExclGst: "$2,000.00",
    priceInclGst: "$2,180.00",
  },
];

const REVIEW_QUESTIONS = [
  "Do you find the course meet your expectation?",
  "Do you find the teacher knowledgeable in this subject?",
  "How do you find the training environment?",
];

// Potential employment opportunities from the Agentic AI PEI write-up.
const AGENTIC_AI_JOB_ROLES = [
  "AI Engineer / AI Agent Developer",
  "AI Solutions Architect",
  "LLM Application Engineer",
  "Conversational / Agentic AI Engineer",
  "Machine Learning Engineer (LLMOps)",
  "AI Integration Specialist",
  "Automation Architect",
  "Technical AI Consultant",
  "Developer Experience / Platform Engineer (AI tooling)",
  "AI Product Engineer",
];

const AGENTIC_AI_TRAINERS = [
  {
    name: "Dr Ang Chew Hoe",
    qualification: "PhD in Electrical Engineering",
    conferredBy: "National University of Singapore",
    appointment: "Full-Time",
    programme:
      "Advanced Certificate in Agentic AI Coding and Architecting (E-Learning)",
    modules: [
      "Agentic Architecture & Orchestration",
      "Tool Design & MCP Integration",
      "Claude Code Configuration & Workflows",
      "Prompt Engineering & Structured Output",
      "Context Management & Reliability",
    ],
  },
];

// Agentic course is self-developed (no external stackable WSQ components), so
// "Related Courses" links the sibling AI Advanced Certificates on our own site.
const AGENTIC_AI_RECOMMENDED_COURSES = [
  {
    title: "Advanced Certificate in AI Security Analyst",
    href: "/courses/advanced-certificate-in-ai-security-analyst.html",
  },
  {
    title: "Advanced Certificate in AI Audit and Assurance",
    href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html",
  },
  {
    title: "Advanced Certificate in AI Risk Management",
    href: "/courses/advanced-certificate-in-ai-risk-management.html",
  },
  {
    title: "Advanced Certificate in AI Security and Governance Management",
    href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html",
  },
];

// Potential employment opportunities from the AI Security Analyst PEI write-up.
const AI_SECURITY_ANALYST_JOB_ROLES = [
  "AI Security Analyst",
  "AI/ML Security Engineer",
  "Security Operations Center (SOC) Analyst (AI-augmented)",
  "Cyber Threat Intelligence Analyst",
  "AI Governance, Risk & Compliance (GRC) Analyst",
  "AI Risk & Assurance Specialist",
  "Machine Learning Security Specialist",
  "Cybersecurity Analyst / Engineer",
  "Incident Response Analyst",
  "Cloud & AI Security Associate",
  "Responsible AI / AI Compliance Officer",
];

const AI_SECURITY_ANALYST_TRAINERS = [
  {
    name: "Dr Ang Chew Hoe",
    qualification: "PhD in Electrical Engineering",
    conferredBy: "National University of Singapore",
    appointment: "Full-Time",
    programme: "Advanced Certificate in AI Security Analyst (E-Learning)",
    modules: [
      "Basic AI Concepts Related to Cybersecurity",
      "Securing AI Systems",
      "AI-Assisted Security",
      "AI Governance, Risk & Compliance",
    ],
  },
];

// AI Security Analyst is self-developed, so "Related Courses" links the sibling
// AI Advanced Certificates on our own site.
const AI_SECURITY_ANALYST_RECOMMENDED_COURSES = [
  {
    title: "Advanced Certificate in Agentic AI Coding and Architecting",
    href: "/courses/advanced-certificate-in-agentic-ai-coding.html",
  },
  {
    title: "Advanced Certificate in AI Audit and Assurance",
    href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html",
  },
  {
    title: "Advanced Certificate in AI Risk Management",
    href: "/courses/advanced-certificate-in-ai-risk-management.html",
  },
  {
    title: "Advanced Certificate in AI Security and Governance Management",
    href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html",
  },
];

// ── PEI modular Advanced Certificates ──────────────────────────────────────
// Every PEI Advanced Certificate is taught by Dr Ang Chew Hoe (full-time, per the
// AEB teacher-deployment record). soloTrainer() keeps the shared fields DRY.
const DR_ANG = {
  name: "Dr Ang Chew Hoe",
  qualification: "PhD in Electrical Engineering",
  conferredBy: "National University of Singapore",
  appointment: "Full-Time",
  portraitUrl: "/images/trainers/alfred-ang.webp",
  profileUrl: htmlPath("/academic-and-examination-board") + "#members",
  summary: "Dr Ang is the Academy’s Principal and serves on its Academic and Examination Boards. His background includes AI, digital transformation and curriculum development.",
};
function soloTrainer(programme: string, modules: string[]) {
  return [{ ...DR_ANG, programme, modules }];
}

// Co-trainer for AI Security and Governance Management; cyber security record
// from his LinkedIn profile (Dec 2026) and the Academic Board entry in boards.ts.
const DR_SIRAJ = {
  name: "Dr Muhammed Siraj",
  qualification: "PhD in Computer Science",
  conferredBy: "Universiti Putra Malaysia",
  appointment: "Part-Time",
  portraitUrl: "/images/trainers/muhammed-siraj.webp",
  profileUrl: htmlPath("/academic-and-examination-board") + "#members",
  linkedinUrl: "https://www.linkedin.com/in/muhammed-siraj-phd-a941732b/",
  summary: "Dr Siraj is a cyber security practitioner and educator with about 20 years in IT. His doctoral research is in security in computing and blockchain. He is Senior Lecturer and Director of Graduate and Continuous Education at Academic City University, Ghana, has taught with the Tertiary Infotech group since 2018, and serves on the Academy’s Academic and Examination Boards.",
  highlights: [
    "Certified Ethical Hacker (CEH) and Computer Hacking Forensic Investigator (CHFI)",
    "Independent Assessor for Ghana’s Cyber Security Authority, supporting its cybersecurity audits and regulatory work",
    "Facilitator Body member of the national Cybersecurity Industry Forum under Ghana’s Cybersecurity Act, 2020",
    "Has trained police, army, customs and banking staff in cyber security, fraud investigation and cyber forensics",
    "Led university ICT policy, infrastructure, security and data protection compliance as acting ICT Director and Data Protection Supervisor",
  ],
};

// Employment opportunities (from each PEI course write-up).
const CYBERSECURITY_OPERATIONS_JOB_ROLES = [
  "Cybersecurity Operations Analyst",
  "Security Operations Center (SOC) Analyst (Tier 1 / Tier 2)",
  "Incident Detection and Response Analyst",
  "Threat Detection / Threat Monitoring Analyst",
  "Cyber Threat Intelligence Analyst",
  "Incident Response Analyst",
  "Vulnerability Management Analyst",
  "Cybersecurity Analyst / Engineer",
  "Security Monitoring Specialist",
  "Cybersecurity Governance, Risk & Compliance (GRC) Analyst",
];

const AI_AUDIT_JOB_ROLES = [
  "AI Auditor / AI Audit Specialist",
  "AI Assurance Analyst",
  "IT Auditor (AI-focused)",
  "AI Governance, Risk & Compliance (GRC) Analyst",
  "AI Risk & Assurance Specialist",
  "Responsible AI / AI Compliance Officer",
  "AI Governance Analyst",
  "Internal Auditor (Technology / AI)",
  "Data & AI Risk Analyst",
  "Technology Risk Consultant",
];

const AI_RISK_JOB_ROLES = [
  "AI Risk Analyst / AI Risk Manager",
  "AI Governance, Risk & Compliance (GRC) Analyst",
  "AI Risk & Assurance Specialist",
  "AI Governance Analyst",
  "Responsible AI / AI Compliance Officer",
  "Technology Risk Analyst / Consultant",
  "Enterprise Risk Analyst (AI-focused)",
  "IT Risk & Controls Analyst",
  "AI Audit & Assurance Analyst",
  "Model Risk Analyst",
];

const AI_SECURITY_GOVERNANCE_PATHWAYS: CareerPathway[] = [
  {
    title: "Lead AI security programmes",
    description: "Set security priorities, assign ownership and coordinate incident readiness.",
    icon: "leadership",
    roles: [
      "AI Security Manager",
      "AI Security Program Manager",
      "Information Security Manager (AI-focused)",
      "Cybersecurity Manager / Lead",
    ],
  },
  {
    title: "Assess AI risk and compliance",
    description: "Review how AI is used, assess suppliers and advise on controls.",
    icon: "governance",
    roles: [
      "AI Governance, Risk & Compliance (GRC) Analyst",
      "AI Risk & Assurance Specialist",
      "Responsible AI / AI Compliance Officer",
      "Technology Risk & Controls Analyst",
    ],
  },
  {
    title: "Design and monitor safeguards",
    description: "Build security into AI systems and monitor controls after launch.",
    icon: "engineering",
    roles: ["AI Security Architect", "AI Security Analyst / Engineer"],
  },
];

const DIGITAL_ASSET_COMPLIANCE_JOB_ROLES = [
  "Digital Asset Compliance Analyst",
  "Crypto AML Analyst",
  "Blockchain Transaction Monitoring Analyst",
  "Virtual Asset Risk Analyst",
  "Wallet Investigation Associate",
  "Financial Crime Compliance Analyst",
  "Sanctions Screening Analyst, Digital Assets",
  "Crypto Fraud and Scam Investigation Analyst",
  "Web3 Compliance Operations Executive",
  "Fintech Compliance Associate",
  "Blockchain Intelligence Analyst",
  "Compliance Automation / RegTech Analyst",
  "Digital Asset Governance and Risk Associate",
];

const ENTERPRISE_BLOCKCHAIN_JOB_ROLES = [
  "Blockchain Solution Architect",
  "Enterprise Blockchain Architect",
  "Blockchain Developer / Engineer",
  "Smart Contract Solution Designer",
  "Distributed Ledger Technology Consultant",
  "Web3 Solution Consultant",
  "Blockchain Infrastructure Engineer",
  "Blockchain Project Analyst",
  "Digital Asset Technology Analyst",
  "Enterprise Technology Consultant",
  "Innovation / Digital Transformation Analyst",
  "Technical Product Manager for Blockchain Solutions",
];

const ENTERPRISE_INFOSEC_JOB_ROLES = [
  "Information Security Analyst",
  "Cybersecurity Analyst / Engineer",
  "Security Governance, Risk and Compliance (GRC) Analyst",
  "Security Assurance Analyst",
  "Cyber Defence Monitoring Analyst",
  "Incident Response Analyst",
  "Vulnerability Management Analyst",
  "Identity and Access Control Analyst",
  "Network Security Analyst",
  "Application Security Analyst",
  "Cyber Risk Analyst",
  "Information Security Consultant",
  "Assistant Information Security Manager",
];

const APPLIED_QUANTUM_JOB_ROLES = [
  "Junior Quantum Software Developer",
  "Quantum Computing Associate",
  "Qiskit Developer / Quantum Circuit Programmer",
  "Quantum Applications Analyst",
  "Quantum Algorithm Assistant",
  "Scientific Computing Programmer",
  "Quantum Research Assistant",
  "Quantum Solutions Associate",
  "Quantum Cryptography Analyst",
  "Emerging Technology Consultant",
];

// Related-course links (all sibling PEI Advanced Certificates on our own site).
const REL_CYBERSECURITY_OPERATIONS = [
  { title: "Advanced Certificate in Enterprise Information Security Leadership", href: "/courses/advanced-certificate-in-enterprise-information-security-leadership.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in AI Security and Governance Management", href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html" },
  { title: "Advanced Certificate in AI Audit and Assurance", href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html" },
];
const REL_AI_AUDIT = [
  { title: "Advanced Certificate in AI Risk Management", href: "/courses/advanced-certificate-in-ai-risk-management.html" },
  { title: "Advanced Certificate in AI Security and Governance Management", href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in Enterprise Information Security Leadership", href: "/courses/advanced-certificate-in-enterprise-information-security-leadership.html" },
];
const REL_AI_RISK = [
  { title: "Advanced Certificate in AI Audit and Assurance", href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html" },
  { title: "Advanced Certificate in AI Security and Governance Management", href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in Enterprise Information Security Leadership", href: "/courses/advanced-certificate-in-enterprise-information-security-leadership.html" },
];
const REL_AI_SECURITY_GOVERNANCE = [
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in AI Risk Management", href: "/courses/advanced-certificate-in-ai-risk-management.html" },
  { title: "Advanced Certificate in AI Audit and Assurance", href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html" },
  { title: "Advanced Certificate in Enterprise Information Security Leadership", href: "/courses/advanced-certificate-in-enterprise-information-security-leadership.html" },
];
const REL_DIGITAL_ASSET_COMPLIANCE = [
  { title: "Advanced Certificate in Enterprise Blockchain Solution Architecture", href: "/courses/advanced-certificate-in-enterprise-blockchain-solution-architecture.html" },
  { title: "Advanced Certificate in AI Risk Management", href: "/courses/advanced-certificate-in-ai-risk-management.html" },
  { title: "Advanced Certificate in AI Audit and Assurance", href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html" },
  { title: "Advanced Certificate in Cybersecurity Operations Analyst", href: "/courses/advanced-certificate-in-cybersecurity-operations-analyst.html" },
];
const REL_ENTERPRISE_BLOCKCHAIN = [
  { title: "Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations", href: "/courses/advanced-certificate-in-digital-asset-compliance-and-blockchain-risk-operations.html" },
  { title: "Advanced Certificate in Applied Quantum Computing and Qiskit Programming", href: "/courses/advanced-certificate-in-applied-quantum-computing-and-qiskit-programming.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in Enterprise Information Security Leadership", href: "/courses/advanced-certificate-in-enterprise-information-security-leadership.html" },
];
const REL_ENTERPRISE_INFOSEC = [
  { title: "Advanced Certificate in Cybersecurity Operations Analyst", href: "/courses/advanced-certificate-in-cybersecurity-operations-analyst.html" },
  { title: "Advanced Certificate in AI Security and Governance Management", href: "/courses/advanced-certificate-in-ai-security-and-governance-management.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in AI Audit and Assurance", href: "/courses/advanced-certificate-in-ai-audit-and-assurance.html" },
];
const REL_APPLIED_QUANTUM = [
  { title: "Advanced Certificate in Enterprise Blockchain Solution Architecture", href: "/courses/advanced-certificate-in-enterprise-blockchain-solution-architecture.html" },
  { title: "Advanced Certificate in Agentic AI Coding and Architecting", href: "/courses/advanced-certificate-in-agentic-ai-coding.html" },
  { title: "Advanced Certificate in AI Security Analyst", href: "/courses/advanced-certificate-in-ai-security-analyst.html" },
  { title: "Advanced Certificate in Cybersecurity Operations Analyst", href: "/courses/advanced-certificate-in-cybersecurity-operations-analyst.html" },
];

type CourseExtras = {
  jobRoles: string[];
  careerPathways?: CareerPathway[];
  trainers: CourseTrainer[];
  recommended: {
    title: string;
    href: string;
    reviews?: string;
    priceExclGst?: string;
    priceInclGst?: string;
  }[];
  reviewSubject: string;
  reviewQuestions: string[];
  moduleRegistrationLinks?: string[];
};

// Per-course extra sections (Job Roles, Trainers, Review, Related Courses).
// Add a slug here to opt a course into the richer layout.
const COURSE_EXTRAS: Record<string, CourseExtras> = {
  "advanced-certificate-in-cyber-security": {
    jobRoles: CYBER_SECURITY_JOB_ROLES,
    trainers: CYBER_SECURITY_TRAINERS,
    recommended: CYBER_SECURITY_RECOMMENDED_COURSES,
    reviewSubject: "[MC] Advanced Certificate in Cyber Security (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
    moduleRegistrationLinks: CYBER_SECURITY_MODULE_REGISTRATION_LINKS,
  },
  "advanced-certificate-in-agentic-ai-coding": {
    jobRoles: AGENTIC_AI_JOB_ROLES,
    trainers: AGENTIC_AI_TRAINERS,
    recommended: AGENTIC_AI_RECOMMENDED_COURSES,
    reviewSubject:
      "[MC] Advanced Certificate in Agentic AI Coding and Architecting (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-ai-security-analyst": {
    jobRoles: AI_SECURITY_ANALYST_JOB_ROLES,
    trainers: AI_SECURITY_ANALYST_TRAINERS,
    recommended: AI_SECURITY_ANALYST_RECOMMENDED_COURSES,
    reviewSubject:
      "[MC] Advanced Certificate in AI Security Analyst (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-cybersecurity-operations-analyst": {
    jobRoles: CYBERSECURITY_OPERATIONS_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in Cybersecurity Operations Analyst (E-Learning)",
      [
        "IT & Cloud Infrastructure Foundations",
        "Security Monitoring & Incident Handling",
        "Governance, Risk & Compliance",
        "Protective Controls & Vulnerability Management",
        "Threat Intelligence & Adversary Analysis",
      ],
    ),
    recommended: REL_CYBERSECURITY_OPERATIONS,
    reviewSubject:
      "[MC] Advanced Certificate in Cybersecurity Operations Analyst (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-ai-audit-and-assurance": {
    jobRoles: AI_AUDIT_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in AI Audit and Assurance (E-Learning)",
      [
        "AI Governance, Risk & Responsible AI",
        "AI Operations & Solution Lifecycle Management",
        "Auditing AI Systems – Tools & Techniques",
      ],
    ),
    recommended: REL_AI_AUDIT,
    reviewSubject:
      "[MC] Advanced Certificate in AI Audit and Assurance (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-ai-risk-management": {
    jobRoles: AI_RISK_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in AI Risk Management (E-Learning)",
      [
        "AI Governance, Compliance & Ethical Risk Foundations",
        "Managing Risk Across the AI Life Cycle",
      ],
    ),
    recommended: REL_AI_RISK,
    reviewSubject:
      "[MC] Advanced Certificate in AI Risk Management (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-ai-security-and-governance-management": {
    jobRoles: AI_SECURITY_GOVERNANCE_PATHWAYS.flatMap((pathway) => pathway.roles),
    careerPathways: AI_SECURITY_GOVERNANCE_PATHWAYS,
    trainers: [
      {
        // On this course Dr Ang's card shows only his AI architecture and solutions
        // work (owner's request, 10 Dec 2026; detail from his LinkedIn profile);
        // other courses keep DR_ANG's summary.
        ...DR_ANG,
        linkedinUrl: "https://www.linkedin.com/in/angchewhoe/",
        summary: "Dr Ang is an agentic AI solution architect who builds AI agents and multi-agent systems for organisations. He takes them from design to production, covering LLM orchestration, RAG pipelines, workflow automation and the cloud platforms they run on, so organisations move from AI experiments to AI agents in daily operation.",
        highlights: [
          "Claude Certified Architect and Claude Certified Developer",
          "Builds AI agents and multi-agent systems for organisations, automating customer service, internal workflows, analytics and decision support",
          "Designs collaborative, goal-driven agent architectures with the Claude Agent SDK, OpenAI Agents SDK, Google Gemini agent SDK, Microsoft AutoGen, CrewAI, LangFlow, Flowise and n8n",
          "Deploys AI chatbots and voice and video agents, with RAG pipelines over the organisation's own data",
          "Runs AI in production on AWS and Kubernetes with security, observability and performance built in",
          "SCS Certified AI Ethics and Governance Senior Professional (CAIEG)",
          "Microsoft Certified AI Engineer Associate and Data Scientist Associate; AWS Certified Solutions Architect",
        ],
        programme: "Advanced Certificate in AI Security and Governance Management (E-Learning)",
        modules: [
          "AI Governance, Policy & Program Leadership",
          "Managing AI Risks, Threats & Supply Chains",
          "AI Security Architecture, Controls & Monitoring",
        ],
      },
      {
        ...DR_SIRAJ,
        programme: "Advanced Certificate in AI Security and Governance Management (E-Learning)",
        modules: [
          "AI Governance, Policy & Program Leadership",
          "Managing AI Risks, Threats & Supply Chains",
          "AI Security Architecture, Controls & Monitoring",
        ],
      },
    ],
    recommended: REL_AI_SECURITY_GOVERNANCE,
    reviewSubject:
      "[MC] Advanced Certificate in AI Security and Governance Management (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-digital-asset-compliance-and-blockchain-risk-operations": {
    jobRoles: DIGITAL_ASSET_COMPLIANCE_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations (E-Learning)",
      [
        "Digital Asset Ecosystem, Market Infrastructure & Regulation",
        "Customer Due Diligence, AML & Sanctions Controls",
        "On-Chain Monitoring, Wallet Exposure Review & Investigations",
        "DeFi, Token Risk, RegTech & AI-Assisted Monitoring",
        "Governance, Reporting & Applied Compliance Projects",
      ],
    ),
    recommended: REL_DIGITAL_ASSET_COMPLIANCE,
    reviewSubject:
      "[MC] Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-enterprise-blockchain-solution-architecture": {
    jobRoles: ENTERPRISE_BLOCKCHAIN_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in Enterprise Blockchain Solution Architecture (E-Learning)",
      [
        "Distributed Ledger & Blockchain Core Concepts",
        "Blockchain Architecture & Enterprise Solution Design",
        "Blockchain Development Infrastructure & Node Operations",
        "Governance, Security, Risk & Decentralised Data Controls",
        "Enterprise Blockchain Platform Architectures",
      ],
    ),
    recommended: REL_ENTERPRISE_BLOCKCHAIN,
    reviewSubject:
      "[MC] Advanced Certificate in Enterprise Blockchain Solution Architecture (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-enterprise-information-security-leadership": {
    jobRoles: ENTERPRISE_INFOSEC_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in Enterprise Information Security Leadership (E-Learning)",
      [
        "Enterprise Security Governance & Risk Stewardship",
        "Information Asset Classification & Protection",
        "Secure Architecture, Engineering & Cryptography",
        "Protected Networks & Communications",
        "Digital Identity & Access Control",
        "Security Validation, Audit & Assurance",
        "Cyber Defence Operations & Resilience",
        "Secure Software Lifecycle & Application Protection",
      ],
    ),
    recommended: REL_ENTERPRISE_INFOSEC,
    reviewSubject:
      "[MC] Advanced Certificate in Enterprise Information Security Leadership (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
  "advanced-certificate-in-applied-quantum-computing-and-qiskit-programming": {
    jobRoles: APPLIED_QUANTUM_JOB_ROLES,
    trainers: soloTrainer(
      "Advanced Certificate in Applied Quantum Computing and Qiskit Programming (E-Learning)",
      [
        "Quantum Computing Foundations & Mathematical Models",
        "Qiskit Development & Single-Qubit Circuit Programming",
        "Multi-Qubit Circuits, Entanglement & Gate Equivalences",
        "Quantum Algorithms & IBM Quantum Hardware Execution",
      ],
    ),
    recommended: REL_APPLIED_QUANTUM,
    reviewSubject:
      "[MC] Advanced Certificate in Applied Quantum Computing and Qiskit Programming (E-Learning)",
    reviewQuestions: REVIEW_QUESTIONS,
  },
};

async function getCourse(slug: string) {
  const [c] = await db
    .select()
    .from(courses)
    .where(and(eq(courses.slug, slug), eq(courses.status, "published")))
    .limit(1);
  if (!c) return null;
  const mods = await db
    .select()
    .from(courseModules)
    .where(eq(courseModules.courseId, c.id))
    .orderBy(asc(courseModules.sortOrder));
  return { course: c, modules: mods };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCourse(slug);
  if (!data) return { title: "Course not found" };
  const { course: c } = data;
  const seo = COURSE_KEYWORD_SEO[c.slug];
  // Course editor SEO meta (Developer) first; empty fields fall back as before.
  const title = c.metaTitle || seo?.title || c.seoTitle || `${c.title} in Singapore`;
  const description =
    c.metaDescription ||
    seo?.description ||
    c.seoDescription ||
    c.summary ||
    `${c.title} at Tertiary Infotech Academy — a hands-on Advanced Certificate in Singapore for international students and career switchers.`;
  const keywords = c.metaKeywords
    ? c.metaKeywords.split(",").map((k) => k.trim()).filter(Boolean)
    : seo?.keywords;
  const isAIGovernance = c.slug === AI_GOVERNANCE_SLUG;
  const canonical = isAIGovernance ? absoluteHtmlUrl(SITE_ORIGIN, `/courses/${c.slug}`) : htmlPath(`/courses/${c.slug}`);
  const socialTitle = `${c.metaTitle || seo?.title || c.title} | Tertiary Infotech Academy`;
  const images = isAIGovernance ? [AI_GOVERNANCE_IMAGE] : c.heroImage ? [{ url: c.heroImage }] : undefined;

  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: {
      canonical,
      ...(isAIGovernance ? { languages: { "en-SG": canonical, "x-default": canonical } } : {}),
    },
    openGraph: {
      type: "website",
      url: canonical,
      title: socialTitle,
      description,
      locale: "en_SG",
      siteName: "Tertiary Infotech Academy",
      ...(images ? { images } : {}),
    },
    ...(isAIGovernance ? {
      twitter: { card: "summary_large_image", title: socialTitle, description, images },
    } : {}),
  };
}

/** Split a textarea value into bullet lines. */
function lines(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

function moduleRegistrationLink(
  savedLink: string | null,
  extras: CourseExtras | null,
  index: number,
) {
  return savedLink || extras?.moduleRegistrationLinks?.[index] || null;
}

export default async function CourseDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCourse(slug);
  if (!data) notFound();
  const { course: c, modules } = data;
  const isAIGovernance = c.slug === AI_GOVERNANCE_SLUG;
  const contentWidth = isAIGovernance ? "default" : "wide";
  const now = Date.now();
  const offerStatus = aiGovernanceOfferStatus(now);
  const intake = isAIGovernance ? aiGovernanceJanuaryIntake(now) : undefined;
  const activeOffer = isAIGovernance && offerStatus === "active" ? AI_GOVERNANCE_OFFER : null;

  const outcomeItems = lines(c.outcomes);
  const enrollItems = lines(c.whoShouldEnroll);
  const extras = COURSE_EXTRAS[c.slug] ?? null;
  const seo = COURSE_KEYWORD_SEO[c.slug] ?? null;

  // Course fee is computed from the module count (modules × $1,800), shown
  // excl. and incl. GST. DB price fields are the fallback for module-less courses.
  const fee = modules.length > 0 ? courseFee(modules.length) : null;
  const feeExclText = fee?.exclText ?? c.priceExclGst;
  const feeInclText = fee?.inclText ?? c.priceInclGst;

  const schemaOrigin = isAIGovernance ? SITE_ORIGIN : BASE;
  const structuredDescription = isAIGovernance
    ? c.metaDescription || seo?.description || c.seoDescription || c.summary
    : c.seoDescription || c.summary;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: c.title,
    url: absoluteHtmlUrl(schemaOrigin, `/courses/${c.slug}`),
    ...(structuredDescription ? { description: structuredDescription } : {}),
    ...(isAIGovernance ? {
      image: new URL(AI_GOVERNANCE_IMAGE.url, schemaOrigin).href,
      about: ["AI security", "AI governance", "AI cyber security", "AI security management", "AI governance management"].map((name) => ({ "@type": "Thing", name })),
    } : {}),
    ...(c.courseCode ? { courseCode: c.courseCode } : {}),
    inLanguage: isAIGovernance ? "en-SG" : "en",
    ...(c.certificate
      ? {
          educationalCredentialAwarded: {
            "@type": "EducationalOccupationalCredential",
            credentialCategory: "Advanced Certificate",
          },
        }
      : {}),
    ...(fee || activeOffer
      ? {
          offers: {
            "@type": "Offer",
            price: (activeOffer?.includingGst ?? fee?.incl)?.toFixed(2),
            ...(activeOffer ? { validFrom: activeOffer.startsOn, priceValidUntil: activeOffer.endsOn } : {}),
            priceCurrency: "SGD",
            category: "Paid",
          },
        }
      : {}),
    provider: {
      "@type": "EducationalOrganization",
      name: "Tertiary Infotech Academy",
      url: schemaOrigin,
      sameAs: schemaOrigin,
    },
    // All programmes are delivered primarily as live online classes.
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "Online",
      ...(isAIGovernance ? {
        courseWorkload: "PT117H",
        // Live instructor-led: 3 evenings x 3 hours a week for 13 weeks (39 sessions).
        courseSchedule: { "@type": "Schedule", duration: "PT9H", repeatFrequency: "Weekly", repeatCount: 13 },
        description: `${AI_GOVERNANCE_CLASSES.delivery}, ${AI_GOVERNANCE_CLASSES.schedule} ${AI_GOVERNANCE_CLASSES.timeZone}. ${AI_GOVERNANCE_CLASSES.style}.`,
      } : {}),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${schemaOrigin}/` },
      { "@type": "ListItem", position: 2, name: "Courses", item: absoluteHtmlUrl(schemaOrigin, "/courses") },
      { "@type": "ListItem", position: 3, name: c.title, item: absoluteHtmlUrl(schemaOrigin, `/courses/${c.slug}`) },
    ],
  };

  return (
    <>
      <Navbar />
      <main className={styles.detail}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
        />

        {isAIGovernance && <AIGovernanceHero title={c.title} courseCode={c.courseCode} status={offerStatus} intake={intake} />}
        {!isAIGovernance && (
        <section className="relative pt-10 pb-12 overflow-hidden">
          <div className="grid-bg opacity-50" />
          <div
            className="glow-blob"
            style={{
              top: "-20%",
              right: "5%",
              width: 520,
              height: 520,
              background: "radial-gradient(circle, #3CE07C 0%, transparent 65%)",
              opacity: 0.1,
            }}
          />
          <Container className="relative">
            <div className="kicker mb-4">[ WSQ ADVANCED CERTIFICATE ]</div>
            <h1 className="font-display text-[clamp(2rem,5vw,3.5rem)] font-extrabold leading-[1.05] max-w-4xl">
              {c.title}
              {seo?.h1Tagline && " "}
              {seo?.h1Tagline && (
                <span className="block mt-3 text-[clamp(1.1rem,2.4vw,1.6rem)] font-bold gradient-text">
                  {seo.h1Tagline}
                </span>
              )}
            </h1>
            {c.summary && (
              <p className="mt-5 text-(--color-muted) text-lg max-w-2xl">{c.summary}</p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <span className="meta-label inline-flex items-center gap-2 font-semibold text-(--color-cyan)">
                <span className="w-1.5 h-1.5 rounded-full bg-(--color-cyan)" aria-hidden />
                Live online classes · study from anywhere
              </span>
              {c.courseCode && (
                <span className="font-mono text-white/60">
                  Course Code: <span className="text-white">{c.courseCode}</span>
                </span>
              )}
              {feeExclText && (
                <span className="text-white">
                  <span className="font-semibold">{feeExclText}</span>{" "}
                  <span className="text-white/50">excl. GST</span>
                  {feeInclText && (
                    <span className="text-white/50">
                      {" "}
                      · {feeInclText} incl. GST
                    </span>
                  )}
                </span>
              )}
            </div>

            {(c.fundingTags ?? []).length > 0 && (
              <div className="mt-5 meta-line">
                {(c.fundingTags ?? []).map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#register" className="btn-primary">
                Register Your Interest →
              </a>
              {c.brochureUrl && (
                <a
                  href={c.brochureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-5 py-2.5 rounded-lg border border-(--color-cyan)/40 text-(--color-cyan) hover:bg-(--color-cyan)/10 transition text-sm"
                >
                  Download Brochure
                </a>
              )}
            </div>
          </Container>
        </section>
        )}

        {isAIGovernance && <AIGovernanceStory />}
        {isAIGovernance && <AIGovernancePillars />}
        {isAIGovernance && <AIGovernanceCurriculum modules={modules} outcomes={outcomeItems} />}

        {/* Overview */}
        {!isAIGovernance && c.overview && (
          <section className="py-12">
            <Container width={contentWidth} className="max-w-3xl">
              <h2 className="font-display text-2xl md:text-3xl font-extrabold mb-5">
                What’s This Course About
              </h2>
              <div className="space-y-4 text-(--color-muted) leading-relaxed whitespace-pre-line">
                {c.overview}
              </div>
            </Container>
          </section>
        )}

        {seo?.intro && <KeywordIntroSection intro={seo.intro} />}

        {/* Modules */}
        {!isAIGovernance && modules.length > 0 && (
          <section className="py-12">
            <Container width={contentWidth}>
              <div className="mb-3.5">
                <h2 className="font-display text-2xl md:text-3xl font-extrabold">
                  Course <span className="gradient-text">Modules</span>
                </h2>
              </div>
              <div className="grid md:grid-cols-2 gap-5">
                {modules.map((m, i) => (
                  <div key={m.id} className="glass card-hover p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-mono text-xs text-(--color-cyan)">
                        Module {String(i + 1).padStart(2, "0")}
                      </span>
                      {m.kind && (
                        <span
                          className={`meta-label ${
                            m.kind === "elective" ? "text-(--color-amber)" : "text-(--color-cyan)"
                          }`}
                        >
                          {m.kind}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-lg text-white mb-2">
                      {m.title}
                    </h3>
                    {m.details && (
                      <p className="text-sm text-(--color-muted) leading-relaxed whitespace-pre-line flex-1">
                        {m.details}
                      </p>
                    )}
                    {(m.sessions || m.duration) && (
                      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono text-white/55">
                        {m.sessions && <span>◷ {m.sessions}</span>}
                        {m.duration && <span>⏱ {m.duration}</span>}
                      </div>
                    )}
                    <div className="mt-4 pt-3 border-t border-white/8 text-sm">
                      <span className="font-semibold text-white">
                        {MODULE_FEE.exclText}
                      </span>{" "}
                      <span className="text-white/50">excl. GST</span>
                      <span className="text-white/50">
                        {" "}
                        · {MODULE_FEE.inclText} incl. GST
                      </span>
                    </div>
                    {moduleRegistrationLink(
                      m.registrationLink,
                      extras,
                      i,
                    ) && (
                      <a
                        href={
                          moduleRegistrationLink(
                            m.registrationLink,
                            extras,
                            i,
                          ) ?? undefined
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 text-xs text-(--color-cyan) hover:underline font-mono"
                      >
                        Register for this module →
                      </a>
                    )}
                  </div>
                ))}
              </div>
              {fee && (
                <div className="mt-8 glass p-6 md:p-7 text-center">
                  <div className="kicker mb-3">[ COURSE FEE ]</div>
                  <p className="text-sm text-(--color-muted) font-mono mb-2">
                    {modules.length} module{modules.length > 1 ? "s" : ""} ×{" "}
                    {MODULE_FEE.exclText}
                  </p>
                  <p className="text-white">
                    <span className="font-display font-extrabold text-2xl md:text-3xl">
                      {fee.exclText}
                    </span>{" "}
                    <span className="text-white/50 text-sm">excl. GST</span>
                    <span className="text-white/50 text-sm">
                      {" "}
                      · {fee.inclText} incl. GST
                    </span>
                  </p>
                </div>
              )}
            </Container>
          </section>
        )}

        {/* Outcomes + Who should enroll */}
        {((!isAIGovernance && outcomeItems.length > 0) || enrollItems.length > 0) && (
          <section className="py-12">
            <Container width={contentWidth} className={isAIGovernance ? "" : "grid md:grid-cols-2 gap-6"}>
              {!isAIGovernance && outcomeItems.length > 0 && (
                <div className="glass card-hover p-7">
                  <div className="flex items-center gap-2 mb-4">
                    <HiAcademicCap className="w-5 h-5 text-(--color-cyan)" />
                    <h2 className="font-display font-bold text-xl">Program Outcomes</h2>
                  </div>
                  <ul className="space-y-2.5">
                    {outcomeItems.map((o, i) => (
                      <li key={i} className="flex gap-3 text-sm text-(--color-muted)">
                        <HiCheckBadge className="w-5 h-5 text-(--color-green) shrink-0 mt-0.5" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {enrollItems.length > 0 && (
                <div className="glass card-hover p-7">
                  <div className="flex items-center gap-2 mb-4">
                    <HiClipboardDocumentCheck className="w-5 h-5 text-(--color-purple-light)" />
                    <h2 className="font-display font-bold text-xl">Who Should Enroll</h2>
                  </div>
                  <ul className={isAIGovernance ? "grid gap-x-6 gap-y-2 sm:grid-cols-2" : "space-y-2.5"}>
                    {enrollItems.map((o, i) => (
                      <li key={i} className="flex gap-3 text-sm text-(--color-muted)">
                        <span className="text-(--color-cyan) shrink-0">→</span>
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Container>
          </section>
        )}

        {extras && (
          <CourseCareersAndTrainers
            roles={extras.jobRoles}
            pathways={extras.careerPathways}
            trainers={extras.trainers}
          />
        )}

        {/* Certification + course info */}
        <section className="py-12">
          <Container width={contentWidth} className="grid md:grid-cols-2 gap-6">
            <div className="glass card-hover p-7">
              <div className="flex items-center gap-2 mb-4">
                <HiCheckBadge className="w-5 h-5 text-(--color-green)" />
                <h2 className="font-display font-bold text-xl">Certification</h2>
              </div>
              {c.certificate ? (
                <div className="text-sm text-(--color-muted) leading-relaxed whitespace-pre-line">
                  {c.certificate}
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {CERTIFICATION_STATEMENTS.map((s, i) => (
                    <li key={i} className="flex gap-3 text-sm text-(--color-muted)">
                      <HiCheckBadge className="w-5 h-5 text-(--color-green) shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              )}
              {c.assessment && (
                <p className="mt-4 text-sm text-white/70">
                  <span className="text-white/50">Exam:</span> {c.assessment}
                </p>
              )}
            </div>
            <div className="glass card-hover p-7">
              <div className="flex items-center gap-2 mb-4">
                <HiMapPin className="w-5 h-5 text-(--color-cyan)" />
                <h2 className="font-display font-bold text-xl">Delivery &amp; Venue</h2>
              </div>
              <p className="text-sm text-(--color-muted) leading-relaxed">{isAIGovernance ? `All classes and exams are delivered live online by an instructor, ${AI_GOVERNANCE_CLASSES.schedule} ${AI_GOVERNANCE_CLASSES.timeZone}. Sessions are highly hands-on and practical. Admissions will confirm the class days and joining details.` : VENUE}</p>
            </div>
          </Container>
        </section>

        {/* Support + policy */}
        <section className="pb-12">
          <Container width={contentWidth} className="grid md:grid-cols-2 gap-6">
            <div className="glass card-hover p-7">
              <h2 className="font-display font-bold text-lg mb-3">Post-Course Support</h2>
              <p className="text-sm text-(--color-muted) leading-relaxed">
                {POST_COURSE_SUPPORT}
              </p>
            </div>
            <div className="glass card-hover p-7">
              <h2 className="font-display font-bold text-lg mb-3">
                Cancellation &amp; Reschedule Policy
              </h2>
              <p className="text-sm text-(--color-muted) leading-relaxed">
                {CANCELLATION_POLICY}
              </p>
            </div>
          </Container>
        </section>

        {/* Register */}
        <CourseRegisterForm
          courseTitle={c.title}
          courseSlug={c.slug}
          preferredIntake={intake}
          promotion={isAIGovernance && offerStatus !== "ended" ? { ...AI_GOVERNANCE_OFFER, original: courseFee(3) } : undefined}
        />

        {extras && (
          <>
            <section className="py-12">
              <Container width={contentWidth}>
                <div className="mb-3.5">
                  <h2 className="font-display text-2xl md:text-3xl font-extrabold">
                    Course <span className="gradient-text">Review</span>
                  </h2>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="glass card-hover p-7">
                    <h3 className="font-display font-bold text-lg mb-3">
                      Write Your Own Review
                    </h3>
                    <p className="text-sm text-(--color-muted) leading-relaxed mb-5">
                      You are reviewing: {extras.reviewSubject}
                    </p>
                    <div className="space-y-3">
                      {extras.reviewQuestions.map((question, i) => (
                        <div
                          key={question}
                          className="p-4 rounded-lg bg-white/3 border border-white/6"
                        >
                          <div className="text-xs font-mono text-(--color-cyan) mb-1">
                            Question {i + 1}
                          </div>
                          <p className="text-sm text-white/85">{question}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="glass card-hover p-7">
                    <h3 className="font-display font-bold text-lg mb-3">
                      Review Information
                    </h3>
                    <ul className="space-y-2.5 text-sm text-(--color-muted)">
                      <li className="flex gap-3">
                        <HiCheckBadge className="w-5 h-5 text-(--color-green) shrink-0 mt-0.5" />
                        <span>Ratings use a 1-star to 5-star scale.</span>
                      </li>
                      <li className="flex gap-3">
                        <HiCheckBadge className="w-5 h-5 text-(--color-green) shrink-0 mt-0.5" />
                        <span>Reviews include nickname, summary, and detailed feedback.</span>
                      </li>
                      <li className="flex gap-3">
                        <HiCheckBadge className="w-5 h-5 text-(--color-green) shrink-0 mt-0.5" />
                        <span>
                          Review submissions are moderated before publication.
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>
              </Container>
            </section>

            <section className="py-12">
              <Container width={contentWidth}>
                <div className="mb-3.5">
                  <h2 className="font-display text-2xl md:text-3xl font-extrabold">
                    Related <span className="gradient-text">Courses</span>
                  </h2>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {extras.recommended.map((course) => (
                    <a
                      key={course.href}
                      href={course.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass card-hover p-5"
                    >
                      <h3 className="font-display font-bold text-white leading-snug mb-3">
                        {course.title}
                      </h3>
                      {course.reviews && (
                        <p className="text-xs text-(--color-amber) mb-3">
                          {course.reviews}
                        </p>
                      )}
                      {course.priceExclGst ? (
                        <>
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                            <span className="font-semibold text-white">
                              {course.priceExclGst}
                            </span>
                            <span className="text-white/45">GST-exclusive</span>
                          </div>
                          <p className="mt-1 text-xs text-white/45">
                            {course.priceInclGst} GST-inclusive
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-(--color-cyan) font-mono">
                          View course →
                        </span>
                      )}
                    </a>
                  ))}
                </div>
              </Container>
            </section>
          </>
        )}

        {seo && <KeywordFaqSection heading={seo.faqHeading} faqs={seo.faqs} compact={isAIGovernance} />}

        {/* International student support */}
        {!isAIGovernance && <InternationalStudentSupport />}


      </main>
      <Footer />
    </>
  );
}
