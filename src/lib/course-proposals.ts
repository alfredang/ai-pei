/**
 * The registered course structure, copied from the PEI course write-ups
 * ("Course Write-Up (for Courses other than External Degree Programmes)") in
 * the numbered course folders at the repository root, and from the 11 Jul 2025
 * write-up for the Advanced Certificate in Cyber Security.
 *
 * The write-ups give each module a title, one learning objective and its
 * number of sessions. They list no topics: the three topics of each module
 * (one lesson each, over several sessions) are in course-topics.ts. Developers
 * add notes and videos to each lesson in the course editor. Generated from the write-ups: change the write-up first, then this.
 */
import { splitSessions } from "@/lib/course-topics";

export type ProposalModule = {
  title: string;
  learningObjective: string;
  teachingSessions: number;
  assessmentSessions: number;
  sessionHours: number;
  /** Hours of the assessment session when it differs from a teaching session. */
  assessmentHours?: number;
};

export type CourseProposal = {
  slug: string;
  folder: string;
  title: string;
  qualification: string;
  description: string;
  modeOfDelivery: string;
  fullOrPartTime: string;
  durationMonths: string;
  classFrequency: string;
  classTimes: string;
  totalCourseHours: number;
  entryRequirements: string;
  awardConditions: string;
  modules: ProposalModule[];
};

export const COURSE_PROPOSALS: CourseProposal[] = [
  {
    "slug": "advanced-certificate-in-ai-security-analyst",
    "folder": "01. Advanced Certificate in AI Security Analyst",
    "title": "Advanced Certificate in AI Security Analyst",
    "qualification": "Advanced Certificate in AI Security Analyst",
    "description": "The Advanced Certificate in AI Security Analyst equips cybersecurity practitioners with the specialised skills to secure AI and machine learning (ML) systems, defend against AI-driven threats, leverage AI to enhance security operations, and govern AI responsibly in line with global regulatory frameworks.\nUpon completion, learners will be able to identify and analyse AI-specific threats, implement security controls across the AI lifecycle, automate and augment security operations using AI tooling, and apply AI governance, risk and compliance (GRC) practices.\nEach module is consists of 10 sessions (9 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session).",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~3.5 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM – 10:00 PM",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 120,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Basic AI Concepts Related to Cybersecurity",
        "learningObjective": "This module develops foundational understanding of AI, machine learning, deep learning and NLP concepts as applied to cybersecurity, and the ability to recognise AI-driven threats such as adversarial attacks and malicious generative AI.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Securing AI Systems",
        "learningObjective": "This module builds advanced skills to implement security controls that protect AI systems, data and models across on-premises, cloud and hybrid environments, and to mitigate adversarial risks targeting AI models and data pipelines.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "AI-Assisted Security",
        "learningObjective": "This module develops the ability to enhance threat detection and response using AI-driven tools, automate security workflows through event triage and alert correlation, and apply AI techniques to threat modelling and continuous monitoring.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "AI Governance, Risk, and Compliance",
        "learningObjective": "This module develops competency in applying AI governance frameworks and global regulatory requirements, integrating GRC practices throughout the AI lifecycle, and ensuring responsible AI use in alignment with GDPR and the NIST AI RMF.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-agentic-ai-coding",
    "folder": "02. Advanced Certificate in Agentic AI Coding and Architecting",
    "title": "Advanced Certificate in Agentic AI Coding and Architecting",
    "qualification": "Advanced Certificate in Agentic AI Coding and Architecting",
    "description": "This Advanced Certificate develops architect-level competency in designing, building, and operating reliable AI agent systems using Claude Code. Each module is consists of 10 sessions (9 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session).",
    "modeOfDelivery": "E-learning (100% live synchronous virtual)",
    "fullOrPartTime": "part-time",
    "durationMonths": "approx. 4 months (part-time)",
    "classFrequency": "3 days per week (Mon, Wed, Fri) x 3 hours per day",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (all 5 module assessments and the capstone), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Agentic Architecture & Orchestration",
        "learningObjective": "This module develops the ability to design agentic systems — mastering the agentic loop and Messages API, multi-agent orchestration, hooks/programmatic enforcement, and session and workflow management.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Tool Design & MCP Integration",
        "learningObjective": "This module builds skills in designing effective tools — strong tool descriptions, structured error responses, tool distribution and selection, MCP server configuration, and use of built-in tools.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Claude Code Configuration & Workflows",
        "learningObjective": "This module develops mastery of Claude Code — CLAUDE.md hierarchy and configuration, custom commands and skills, Plan Mode and iterative refinement, and CI/CD integration and batch processing.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Prompt Engineering & Structured Output",
        "learningObjective": "This module develops advanced prompting — explicit criteria and instruction design, few-shot prompting, tool use for structured output, and validation-retry loops with multi-pass review.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Context Management & Reliability",
        "learningObjective": "This module builds production reliability skills — context optimization and positioning, escalation and error propagation, handling context degradation in extended sessions, and human review and information provenance.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-cybersecurity-operations-analyst",
    "folder": "03. Advanced Certificate in Cybersecurity Operations Analyst",
    "title": "Advanced Certificate in Cybersecurity Operations Analyst",
    "qualification": "Advanced Certificate in Cybersecurity Operations Analyst",
    "description": "The Advanced Certificate in Cybersecurity Operations Analyst equips learners with the practical, hands-on skills required to operate as front-line cybersecurity operations analysts.\nUpon successful completion, learners will demonstrate the ability to assess and safeguard networks, systems and applications; detect, analyse and respond to security incidents; apply principles of cybersecurity governance, risk and compliance; establish protective controls and manage vulnerabilities; and comprehend adversary behaviour in order to anticipate and counter attacks.\nThe course comprises five modules. Each module consists of 10 sessions (9 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session). The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~4 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM – 10:00 PM",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Foundations of IT and Cloud Infrastructure",
        "learningObjective": "Learners will build the technical foundation for security operations, gaining the ability to analyse computer and cloud networking, devices, ports and protocols, network segmentation and tooling; work with operating systems, databases, the command line, virtualisation/containerisation and middleware; and understand applications, APIs, automated deployment, cloud applications and scripting/coding.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Security Monitoring and Incident Handling",
        "learningObjective": "Learners will be able to detect incidents using data analytics, detection use cases, indicators of compromise/attack, logs, alerts and monitoring tools; and respond to incidents through incident handling and containment, forensic analysis, malware analysis, network traffic and packet analysis, and threat analysis.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Governance, Risk and Compliance Fundamentals",
        "learningObjective": "Learners will be able to apply cybersecurity principles including compliance, objectives, governance, risk management, roles and responsibilities and cybersecurity models; and assess cybersecurity risk across applications, cloud technology, data, networks, supply chain, systems/endpoints and web applications.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Protective Controls and Vulnerability Management",
        "learningObjective": "Learners will be able to implement protective controls including contingency planning, identity and access management, and industry best-practice frameworks and standards; and perform vulnerability management through assessment, identification, remediation and tracking.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Threat Intelligence and Adversary Analysis",
        "learningObjective": "Learners will be able to analyse the threat landscape including attack vectors, threat actors and threat intelligence sources; and understand adversary means and methods including attack types, cyber attack stages, exploit techniques and penetration testing.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-ai-audit-and-assurance",
    "folder": "04. Advanced Certificate in AI Audit and Assurance",
    "title": "Advanced Certificate in AI Audit and Assurance",
    "qualification": "Advanced Certificate in AI Audit and Assurance",
    "description": "The Advanced Certificate in AI Audit and Assurance equips professionals with the specialised skills to govern, assess and audit artificial intelligence and machine-learning systems.\nOn completing the course, learners will be equipped to guide responsible AI governance, manage AI-related risk and privacy, oversee AI operations throughout the solution lifecycle, and plan and conduct audits of AI systems using AI-specific techniques.\nThe course comprises three modules. Each module consists of 13 sessions (12 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session). The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~3.25 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM – 10:00 PM",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 117,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "AI Governance, Risk and Responsible AI",
        "learningObjective": "Learners will be able to advise stakeholders on implementing AI solutions that meet organisational strategic goals; evaluate AI models, considerations and requirements; establish AI governance and program management practices; manage AI risk; implement privacy and data governance programs; and apply leading practices, ethics, regulations and standards for responsible and ethical AI.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "AI Operations and Solution Lifecycle Management",
        "learningObjective": "Learners will be able to assess an organisation’s AI risk profile and readiness; manage data, development methodologies and the AI solution lifecycle; govern change management and the supervision of AI outputs, impacts and decisions; apply testing techniques for AI solutions; and identify threats, vulnerabilities and incident response practices specific to AI.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Auditing AI Systems – Tools and Techniques",
        "learningObjective": "Learners will be able to optimise audit outcomes for AI systems through innovation; plan and design AI audits; apply audit testing, sampling and evidence-collection techniques; assure audit data quality using data analytics; and produce effective AI audit outputs and reports.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-ai-risk-management",
    "folder": "05. Advanced Certificate in AI Risk Management",
    "title": "Advanced Certificate in AI Risk Management",
    "qualification": "Advanced Certificate in AI Risk Management",
    "description": "The Advanced Certificate in AI Risk Management equips professionals with the specialised skills to identify, assess, treat and govern the risks arising from artificial intelligence and machine-learning systems.\nBy the end of the course, learners will be equipped to embed AI risk governance within existing enterprise frameworks, oversee risk at every stage of the AI life cycle, and deliver a complete AI risk program that covers risk assessment, treatment, controls, monitoring, supply chain risk and incident response..\nThe course comprises three modules. Each module consists of 13 sessions (12 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session). The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~3.25 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM – 10:00 PM",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 117,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "AI Governance, Compliance and Ethical Risk Foundations",
        "learningObjective": "Learners will be able to integrate AI risk governance with organisational frameworks; evaluate AI models, frameworks, strategies and use cases; align AI with organisational processes; establish AI ownership, oversight and accountability; develop AI policies, procedures and training; and address regulatory compliance, legal considerations, trustworthiness and the ethical and societal implications of AI (e.g., ESG).",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Managing Risk Across the AI Life Cycle",
        "learningObjective": "Learners will be able to manage risk across the AI life cycle, including AI design, development/procurement and documentation; model training, testing and validation; implementation, maintenance and decommissioning; and AI data and asset management.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "End-to-End AI Risk Program: Controls, Monitoring and Incident Response",
        "learningObjective": "Learners will be able to manage an AI risk program end to end, including risk scenario identification and assessment (threats, vulnerabilities and attacks); risk treatment strategies; controls evaluation, selection and validation; risk metrics, monitoring and reporting; AI supply chain and third-party risk; and AI incident response, business impact analysis, business continuity and disaster recovery.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-ai-security-and-governance-management",
    "folder": "06. Advanced Certificate in AI Security and Governance Management",
    "title": "Advanced Certificate in AI Security and Governance Management",
    "qualification": "Advanced Certificate in AI Security and Governance Management",
    "description": "The Advanced Certificate in AI Security and Governance Management equips professionals with the specialised skills to govern, manage and secure artificial intelligence and machine-learning systems across the enterprise.\nBy the end of the programme, learners will be equipped to build and lead AI security governance and programmes, evaluate and mitigate AI-related risks, threats, vulnerabilities and supply chain exposures, and architect, implement and monitor security controls purpose-built for AI systems.\nThe course comprises three modules. Each module consists of 13 sessions (12 teaching + 1 assessment), conducted live online for 3 days a week, 7:00 PM – 10:00 PM (3 hours per session). The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~3.25 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM – 10:00 PM",
    "classTimes": "7:00 PM – 10:00 PM",
    "totalCourseHours": 117,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "AI Governance, Policy and Program Leadership",
        "learningObjective": "Learners will be able to advise stakeholders on implementing AI security solutions through effective policy, data governance, program management and incident response; address stakeholder considerations, industry frameworks and regulatory requirements; develop AI-related strategies, policies and procedures; manage the AI asset and data life cycle; build and manage an AI security program; and establish business continuity and incident response.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Managing AI Risks, Threats and Supply Chains",
        "learningObjective": "Learners will be able to assess and manage risks, threats, vulnerabilities and supply chain issues related to enterprise-wide AI adoption, including AI risk assessment, thresholds and treatment; AI threat and vulnerability management; and AI vendor and supply chain management.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "AI Security Architecture, Controls and Monitoring",
        "learningObjective": "Learners will be able to apply security technologies, techniques and controls tailored to AI systems, including AI security architecture and design; the AI life cycle (model selection, training and validation); data management controls; privacy, ethical, trust and safety controls; and security controls and monitoring.",
        "teachingSessions": 12,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-digital-asset-compliance-and-blockchain-risk-operations",
    "folder": "07. Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations",
    "title": "Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations",
    "qualification": "Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations",
    "description": "The Advanced Certificate in Digital Asset Compliance and Blockchain Risk Operations equips learners with practical skills to support compliance operations, AML controls, blockchain risk monitoring and investigations across cryptocurrency, fintech and Web3 environments.\nUpon successful completion, learners will be able to analyse digital asset activity, conduct customer and wallet risk reviews, monitor suspicious transaction patterns, support sanctions and regulatory controls, prepare compliance documentation, and apply automation or analytics tools responsibly in operational workflows.",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~4 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM - 10:00 PM",
    "classTimes": "7:00 PM - 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per consolidated module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Digital Asset Ecosystem, Market Infrastructure and Regulation",
        "learningObjective": "Learners will be able to explain the purpose of compliance controls in cryptocurrency, fintech and Web3 environments; describe blockchain, wallet, token, exchange and custody infrastructure; and compare key regulatory expectations affecting virtual asset service providers, including licensing, Travel Rule, custody, market conduct and consumer protection obligations.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Customer Due Diligence, AML and Sanctions Controls",
        "learningObjective": "Learners will be able to apply customer identification, verification, enhanced due diligence and ongoing review concepts to digital asset activity; recognise money laundering, fraud, scams, sanctions and high-risk exposure indicators; and operate screening, escalation, case management and quality assurance workflows for compliance alerts.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "On-Chain Monitoring, Wallet Exposure Review and Investigations",
        "learningObjective": "Learners will be able to set up and triage monitoring scenarios for deposits, withdrawals, swaps, bridges and high-risk transaction patterns; assess wallet risk using clustering, attribution, exposure tracing and counterparty analysis; and prepare defensible investigation summaries that map fund flows and support compliance, fraud and enforcement decisions.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "DeFi, Token Risk, RegTech and AI-Assisted Monitoring",
        "learningObjective": "Learners will be able to identify compliance risks associated with decentralised exchanges, lending protocols, mixers, bridges, smart contracts and collectible token marketplaces; use analytics, automation and AI-assisted tools to support alert routing, risk scoring and case prioritisation; and define governance controls for model outputs, human review, limitations and auditability.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Governance, Reporting and Applied Compliance Projects",
        "learningObjective": "Learners will be able to apply secure handling, privacy, confidentiality and professional conduct practices for customer records, wallet data and evidence files; prepare compliance reports, investigation memos, dashboards, management summaries and audit trails; and complete applied case projects covering onboarding review, alert triage, wallet investigation, sanctions escalation and final recommendations.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-enterprise-blockchain-solution-architecture",
    "folder": "08. Advanced Certificate in Enterprise Blockchain Solution Architecture",
    "title": "Advanced Certificate in Enterprise Blockchain Solution Architecture",
    "qualification": "Advanced Certificate in Enterprise Blockchain Solution Architecture",
    "description": "The Advanced Certificate in Enterprise Blockchain Solution Architecture equips learners with practical skills to analyse business requirements, design decentralised and permissioned ledger solutions, operate blockchain network components, and evaluate platform choices for enterprise use cases.\nUpon successful completion, learners will demonstrate the ability to explain distributed ledger concepts; design secure, scalable blockchain architectures; select suitable development tools, node infrastructure, consensus models and storage patterns; compare major enterprise blockchain platforms; apply governance and risk controls; and produce an implementation-ready blockchain solution blueprint.\nThe course comprises five modules. Each module consists of 10 sessions: 9 teaching sessions and 1 assessment session. The modules are delivered through live online classes, guided demonstrations, hands-on labs and applied design activities. The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~17 weeks / ~4 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM — 10:00 PM",
    "classTimes": "7:00 PM — 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per consolidated module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Distributed Ledger and Blockchain Core Concepts",
        "learningObjective": "Learners will be able to explain the purpose of distributed ledgers in enterprise environments; describe blocks, transactions, hashing, consensus, wallets, tokens and smart contracts; compare public, private and consortium network models; and identify common enterprise blockchain use cases across finance, supply chain, identity, records management and digital assets.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Blockchain Architecture and Enterprise Solution Design",
        "learningObjective": "Learners will be able to describe the responsibilities of a blockchain solution architect; gather stakeholder, business, technical and governance requirements; design network topology, identity, access control, consensus, data flow and integration patterns; evaluate scalability and performance considerations; and produce an implementation-ready enterprise blockchain solution blueprint.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Blockchain Development Infrastructure and Node Operations",
        "learningObjective": "Learners will be able to identify suitable blockchain tools, frameworks, wallets, explorers, APIs, SDKs and deployment utilities; set up and configure blockchain network nodes; explain node synchronisation, connectivity, monitoring and resilience requirements; and apply operational practices for maintaining distributed ledger infrastructure.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Governance, Security, Risk and Decentralised Data Controls",
        "learningObjective": "Learners will be able to identify technical, operational, regulatory and project risks in blockchain deployments; define security and governance controls; compare off-chain, decentralised and hybrid storage approaches; explain data integrity, privacy, retrieval and cost considerations; and recommend mitigation measures for responsible enterprise implementation.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Enterprise Blockchain Platform Architectures",
        "learningObjective": "Learners will be able to evaluate Ethereum-based architectures, Hyperledger Fabric permissioned ledgers, Corda workflow networks, Cardano ecosystem architecture and Quorum private Ethereum networks; compare platform-specific identity, permissioning, privacy, consensus, smart contract and workflow models; assess design trade-offs; and recommend suitable platform and integration approaches for enterprise use cases.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-enterprise-information-security-leadership",
    "folder": "09. Advanced Certificate in Enterprise Information Security Leadership",
    "title": "Advanced Certificate in Enterprise Information Security Leadership",
    "qualification": "Advanced Certificate in Enterprise Information Security Leadership",
    "description": "This Advanced Certificate develops enterprise-level competency in governing, designing, validating and operating secure information systems. Each of the 5 modules consists of 10 sessions (9 teaching + 1 assessment), conducted live online for 3 sessions per week, 7:00 PM - 10:00 PM (3 hours per session). The full course comprises 50 live online sessions and 150 total course hours.\nUpon successful completion, learners will demonstrate the ability to govern information security and risk while protecting information assets; design secure architecture, cryptographic controls and protected network communications; manage digital identity, access control and security assurance activities; coordinate cyber defence operations, incident response, continuity and recovery; and embed secure development, software supply chain and application security practices into delivery workflows.",
    "modeOfDelivery": "E-learning (100% live synchronous virtual)",
    "fullOrPartTime": "part-time",
    "durationMonths": "approx. 3.9 months / 16.7 weeks (part-time)",
    "classFrequency": "3 sessions per week (Mon, Wed, Fri), 7:00 PM - 10:00 PM (3 hours per session)",
    "classTimes": "7:00 PM - 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience\nLearners should be comfortable with basic IT concepts, operating systems, networking and common business technology environments. Prior cybersecurity exposure is helpful but not mandatory.",
    "awardConditions": "To be awarded the certificate, participants must: Achieve at least 75% attendance; Complete all required module assignments, practical exercises and assessments; Pass the required assessments; and Settle all outstanding course fees, where applicable.",
    "modules": [
      {
        "title": "Enterprise Security Governance, Risk and Information Asset Protection",
        "learningObjective": "Learners will be able to apply professional ethics, governance structures, policy frameworks and accountability models; analyse legal, privacy, compliance, investigation and third-party risk considerations; identify information assets, owners, custodians and usage requirements; and apply classification, handling, retention, disposal and lifecycle protection practices.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Secure Architecture, Engineering, Cryptography and Communications",
        "learningObjective": "Learners will be able to apply secure design principles such as least privilege, defence in depth, secure defaults and zero-trust thinking; evaluate system, cloud, container, embedded, IoT and virtualisation risks; select suitable cryptographic and lifecycle controls; and recommend secure network, protocol, segmentation, wireless/mobile, cloud networking and remote-access designs.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Digital Identity, Access Control and Security Assurance",
        "learningObjective": "Learners will be able to design identification, authentication, federation, credential, single sign-on and access lifecycle controls across information, systems, devices, facilities, applications and services; plan internal, external and third-party assessment, testing and audit strategies; and analyse validation evidence to report remediation priorities.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Cyber Defence Operations, Incident Response and Resilience",
        "learningObjective": "Learners will be able to support investigations, evidence handling, monitoring, threat intelligence and SIEM/IDPS operations; apply configuration, patch, vulnerability, incident, change and resource protection practices; and coordinate recovery, continuity and safety activities.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Secure Software Lifecycle, DevSecOps and Application Protection",
        "learningObjective": "Learners will be able to integrate security into development methodologies, DevOps/DevSecOps and operational maintenance; assess development ecosystems, CI/CD pipelines, repositories and application testing; and evaluate acquired software, open-source components and secure coding standards.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-applied-quantum-computing-and-qiskit-programming",
    "folder": "10. Advanced Certificate in Applied Quantum Computing",
    "title": "Advanced Certificate in Applied Quantum Computing",
    "qualification": "Advanced Certificate in Quantum Computing",
    "description": "The Advanced Certificate in Applied Quantum Computing equips learners with practical, hands-on capability to understand quantum computing concepts, build quantum circuits using quantum computing software, and interpret circuit behaviour across simulation and selected hardware or cloud-based environments. Upon successful completion, learners will be able to explain qubits and quantum states; apply logic gates and circuit construction methods; describe selected quantum algorithms; explain quantum cryptography concepts; and discuss quantum error correction and fault-tolerant quantum computers.\nThe course comprises five modules. Each module consists of 10 sessions (9 instructional sessions + 1 assessment session), conducted live online for 3 nights per week, 7:00 PM - 10:00 PM (3 hours per session). The learning objective for each module is as follows:",
    "modeOfDelivery": "E-learning (100% synchronous live virtual classes)",
    "fullOrPartTime": "part-time",
    "durationMonths": "~4 months (part-time)",
    "classFrequency": "3 days per week x 3 hours per day (part-time), 7:00 PM - 10:00 PM",
    "classTimes": "7:00 PM - 10:00 PM",
    "totalCourseHours": 150,
    "entryRequirements": "Age: At least 21 years old\nAcademic: At least C6 at GCE O-Level in any 3 subjects, or equivalent; or Mature candidate who is at least 25 years old with at least 4 years of working experience",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments (one per module), and Maintain a minimum attendance of 75% throughout the course.",
    "modules": [
      {
        "title": "Overview of Quantum Computing",
        "learningObjective": "Learners will explain the fundamentals of quantum computing, including qubits, superposition, measurement, quantum hardware concepts and the practical role of quantum computing software.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Logic Gates and Quantum Circuits",
        "learningObjective": "Learners will build and interpret basic quantum circuits, apply single-qubit and multi-qubit logic gates, configure measurements and compare simulated circuit behaviour.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Quantum Algorithms",
        "learningObjective": "Learners will describe the structure and purpose of selected quantum algorithms, implement introductory algorithm patterns and analyse how quantum computation differs from classical approaches.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Quantum Cryptography",
        "learningObjective": "Learners will explain quantum cryptography concepts, including quantum key distribution, secure communication principles and the cybersecurity implications of quantum technologies.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      },
      {
        "title": "Quantum Error Correction and Fault-Tolerant Quantum Computers",
        "learningObjective": "Learners will describe common sources of quantum error, explain error-correction concepts and discuss why fault tolerance is essential for reliable quantum computing systems.",
        "teachingSessions": 9,
        "assessmentSessions": 1,
        "sessionHours": 3
      }
    ]
  },
  {
    "slug": "advanced-certificate-in-cyber-security",
    "folder": "Client PEI Projects/TERTIARY INFOTECH ACADEMY PTE LTD/6. Courses",
    "title": "Advanced Certificate in Cyber Security",
    "qualification": "Advanced Certificate in Cyber Security",
    "description": "",
    "modeOfDelivery": "Face-to-face",
    "fullOrPartTime": "full-time",
    "durationMonths": "1.5 months (full-time)",
    "classFrequency": "5 days per week x 4 hours per day (full-time)",
    "classTimes": "",
    "totalCourseHours": 129,
    "entryRequirements": "Age: 21 years old\nLanguage proficiency: At least C6 for GCE “O” Level English\nAcademic: At least C6 for GCE “O” Level in any 3 subjects",
    "awardConditions": "To be awarded the certificate, participants must: Achieve a pass in all required assessments, and Maintain a minimum attendance of 75% throughout the course",
    "modules": [
      {
        "title": "CompTIA Security+",
        "learningObjective": "This module aims to develop essential skills in threat assessment, network and system security, and the application of risk management principles to protect organizational assets.",
        "teachingSessions": 10,
        "assessmentSessions": 1,
        "sessionHours": 4,
        "assessmentHours": 3
      },
      {
        "title": "CompTIA CySA+",
        "learningObjective": "This module focuses on developing advanced skills in threat detection, incident response, vulnerability management, and proactive cybersecurity defence using behavioral analytics.",
        "teachingSessions": 10,
        "assessmentSessions": 1,
        "sessionHours": 4,
        "assessmentHours": 3
      },
      {
        "title": "CompTIA PenTest+",
        "learningObjective": "This module is designed to build hands-on skills in planning, conducting, analyzing, and reporting ethical penetration tests to identify and address security vulnerabilities.",
        "teachingSessions": 10,
        "assessmentSessions": 1,
        "sessionHours": 4,
        "assessmentHours": 3
      }
    ]
  }
];

export function proposalFor(slug: string): CourseProposal | undefined {
  return COURSE_PROPOSALS.find((p) => p.slug === slug);
}

/** The lessons of one module: its teaching sessions, then its assessment. */
export function proposalLessons(m: ProposalModule, topics?: string[]): { title: string; durationMinutes: number; body: string | null }[] {
  const minutes = m.sessionHours * 60;
  const assessment = Array.from({ length: m.assessmentSessions }, () => ({
    title: "Module assessment",
    durationMinutes: (m.assessmentHours ?? m.sessionHours) * 60,
    body: "Assessment for this module. A pass is required for the module certificate.",
  }));
  // A topic is one lesson over several sessions (src/lib/course-topics.ts).
  if (topics?.length) {
    const counts = splitSessions(m.teachingSessions, topics.length);
    return [...topics.map((title, i) => ({ title, durationMinutes: counts[i] * minutes, body: null })), ...assessment];
  }
  return [
    ...Array.from({ length: m.teachingSessions }, (_, i) => ({
      title: `Session ${i + 1}`,
      durationMinutes: minutes,
      body: i === 0 && m.learningObjective ? `Learning objective: ${m.learningObjective}` : null,
    })),
    ...assessment,
  ];
}

/** "Module 2: Securing AI Systems". */
export function moduleTitle(index: number, m: ProposalModule): string {
  return `Module ${index + 1}: ${m.title}`;
}
