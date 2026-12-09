/**
 * The topics of each registered module: three per module, each taken from the
 * module's learning objective in src/lib/course-proposals.ts (the write-ups list
 * no topics). A topic is one lesson and runs over several sessions; the
 * module's teaching sessions are shared out between its topics.
 * Keyed by course slug, then module order. Developers can rename topics and add
 * notes and videos to them in the course editor.
 */
import type { CourseProposal } from "@/lib/course-proposals";

export const MODULE_TOPICS: Record<string, string[][]> = {
  "advanced-certificate-in-ai-security-analyst": [
    [
      "AI, Machine Learning and Deep Learning Fundamentals",
      "Natural Language Processing and Generative AI in Cybersecurity",
      "AI-Driven Threats: Adversarial Attacks and Malicious Generative AI",
    ],
    [
      "Security Controls for AI Systems, Data and Models",
      "Securing AI in On-Premises, Cloud and Hybrid Environments",
      "Mitigating Adversarial Risks to AI Models and Data Pipelines",
    ],
    [
      "AI-Driven Threat Detection and Response",
      "Automating Security Workflows: Event Triage and Alert Correlation",
      "AI for Threat Modelling and Continuous Monitoring",
    ],
    [
      "AI Governance Frameworks and Global Regulatory Requirements",
      "Integrating GRC Practices Across the AI Lifecycle",
      "Responsible AI with the GDPR and the NIST AI RMF",
    ],
  ],
  "advanced-certificate-in-agentic-ai-coding": [
    [
      "The Agentic Loop and the Messages API",
      "Multi-Agent Orchestration",
      "Hooks, Programmatic Enforcement and Session and Workflow Management",
    ],
    [
      "Tool Descriptions and Structured Error Responses",
      "Tool Distribution and Selection",
      "MCP Server Configuration and Built-in Tools",
    ],
    [
      "CLAUDE.md Hierarchy and Configuration",
      "Custom Commands, Skills, Plan Mode and Iterative Refinement",
      "CI/CD Integration and Batch Processing",
    ],
    [
      "Explicit Criteria and Instruction Design",
      "Few-Shot Prompting and Tool Use for Structured Output",
      "Validation-Retry Loops and Multi-Pass Review",
    ],
    [
      "Context Optimisation and Positioning",
      "Escalation, Error Propagation and Context Degradation",
      "Human Review and Information Provenance",
    ],
  ],
  "advanced-certificate-in-cybersecurity-operations-analyst": [
    [
      "Computer and Cloud Networking, Ports, Protocols and Segmentation",
      "Operating Systems, Databases, the Command Line, Virtualisation and Containers",
      "Applications, APIs, Automated Deployment and Scripting",
    ],
    [
      "Detecting Incidents: Analytics, Use Cases, Indicators, Logs and Alerts",
      "Incident Handling, Containment and Forensic Analysis",
      "Malware, Network Traffic, Packet and Threat Analysis",
    ],
    [
      "Cybersecurity Principles, Objectives and Models",
      "Governance, Compliance, Risk Management, Roles and Responsibilities",
      "Assessing Cybersecurity Risk Across Systems, Data, Cloud and Supply Chain",
    ],
    [
      "Contingency Planning and Identity and Access Management",
      "Industry Best-Practice Frameworks and Standards",
      "Vulnerability Assessment, Identification, Remediation and Tracking",
    ],
    [
      "The Threat Landscape: Attack Vectors, Threat Actors and Intelligence Sources",
      "Attack Types, Cyber Attack Stages and Exploit Techniques",
      "Penetration Testing",
    ],
  ],
  "advanced-certificate-in-ai-audit-and-assurance": [
    [
      "Aligning AI Solutions with Strategy and Evaluating AI Models",
      "AI Governance, Program Management and AI Risk",
      "Privacy, Data Governance, Ethics, Regulations and Standards",
    ],
    [
      "AI Risk Profile, Readiness and Data Management",
      "The AI Solution Lifecycle, Change Management and Supervision of AI Outputs",
      "Testing AI Solutions, AI Threats and Incident Response",
    ],
    [
      "Planning and Designing AI Audits",
      "Audit Testing, Sampling and Evidence Collection",
      "Data Analytics for Audit Quality and AI Audit Reporting",
    ],
  ],
  "advanced-certificate-in-ai-risk-management": [
    [
      "Integrating AI Risk Governance and Evaluating AI Use Cases",
      "AI Ownership, Oversight, Accountability, Policies and Training",
      "Regulatory Compliance, Trustworthiness and the Ethical and Societal Impact of AI",
    ],
    [
      "AI Design, Development, Procurement and Documentation",
      "Model Training, Testing and Validation",
      "Implementation, Maintenance, Decommissioning and AI Data and Asset Management",
    ],
    [
      "AI Risk Scenarios, Assessment and Treatment",
      "Controls, Risk Metrics, Monitoring and AI Supply Chain Risk",
      "AI Incident Response, Business Impact Analysis, Continuity and Disaster Recovery",
    ],
  ],
  "advanced-certificate-in-ai-security-and-governance-management": [
    [
      "Stakeholders, Industry Frameworks and Regulatory Requirements",
      "AI Strategies, Policies and Procedures and the AI Asset and Data Life Cycle",
      "AI Security Program, Business Continuity and Incident Response",
    ],
    [
      "AI Risk Assessment, Thresholds and Treatment",
      "AI Threat and Vulnerability Management",
      "AI Vendor and Supply Chain Management",
    ],
    [
      "AI Security Architecture and Design",
      "The AI Life Cycle and Data Management Controls",
      "Privacy, Ethical, Trust and Safety Controls and Security Monitoring",
    ],
  ],
  "advanced-certificate-in-digital-asset-compliance-and-blockchain-risk-operations": [
    [
      "Compliance Controls in Cryptocurrency, Fintech and Web3",
      "Blockchain, Wallet, Token, Exchange and Custody Infrastructure",
      "Regulating Virtual Asset Service Providers: Licensing, Travel Rule and Conduct",
    ],
    [
      "Customer Identification, Verification and Enhanced Due Diligence",
      "Money Laundering, Fraud, Scam and Sanctions Indicators",
      "Screening, Escalation, Case Management and Quality Assurance",
    ],
    [
      "Monitoring Deposits, Withdrawals, Swaps and Bridges",
      "Wallet Risk: Clustering, Attribution, Exposure Tracing and Counterparties",
      "Investigation Summaries and Fund-Flow Mapping",
    ],
    [
      "Compliance Risks in DeFi, Mixers, Bridges, Smart Contracts and Token Marketplaces",
      "Analytics, Automation and AI-Assisted Alert Routing and Risk Scoring",
      "Governance of Model Outputs, Human Review and Auditability",
    ],
    [
      "Secure Handling, Privacy, Confidentiality and Professional Conduct",
      "Compliance Reports, Investigation Memos, Dashboards and Audit Trails",
      "Applied Case Project: From Onboarding Review to Final Recommendations",
    ],
  ],
  "advanced-certificate-in-enterprise-blockchain-solution-architecture": [
    [
      "Distributed Ledgers in the Enterprise",
      "Blocks, Transactions, Hashing, Consensus, Wallets, Tokens and Smart Contracts",
      "Public, Private and Consortium Networks and Enterprise Use Cases",
    ],
    [
      "The Blockchain Solution Architect and Requirements Gathering",
      "Designing Topology, Identity, Access Control, Consensus and Integration",
      "Scalability, Performance and the Solution Blueprint",
    ],
    [
      "Blockchain Tools, Frameworks, Wallets, Explorers, APIs and SDKs",
      "Setting Up and Configuring Network Nodes",
      "Node Synchronisation, Monitoring, Resilience and Operations",
    ],
    [
      "Technical, Operational, Regulatory and Project Risks",
      "Security and Governance Controls",
      "Off-Chain, Decentralised and Hybrid Storage and Data Controls",
    ],
    [
      "Ethereum-Based Architectures and Quorum Private Networks",
      "Hyperledger Fabric, Corda and Cardano Architectures",
      "Comparing Platforms and Recommending Enterprise Approaches",
    ],
  ],
  "advanced-certificate-in-enterprise-information-security-leadership": [
    [
      "Professional Ethics, Governance, Policy and Accountability",
      "Legal, Privacy, Compliance, Investigation and Third-Party Risk",
      "Information Asset Classification, Handling and Lifecycle Protection",
    ],
    [
      "Secure Design Principles and Zero Trust",
      "Platform Risks and Cryptographic Controls",
      "Secure Network, Wireless, Cloud Networking and Remote-Access Design",
    ],
    [
      "Identification, Authentication, Federation and Single Sign-On",
      "Access Lifecycle Controls",
      "Security Assessment, Testing, Audit and Remediation Reporting",
    ],
    [
      "Investigations, Evidence Handling, Monitoring and Threat Intelligence",
      "SIEM/IDPS Operations, Configuration, Patch and Vulnerability Management",
      "Incident, Change, Recovery and Continuity Management",
    ],
    [
      "Security in Development Methodologies and DevSecOps",
      "Securing CI/CD Pipelines, Repositories and Application Testing",
      "Acquired Software, Open-Source Components and Secure Coding Standards",
    ],
  ],
  "advanced-certificate-in-applied-quantum-computing-and-qiskit-programming": [
    ["Qubits, Superposition and Measurement", "Quantum Hardware Concepts", "Quantum Computing Software"],
    ["Single-Qubit Logic Gates", "Multi-Qubit Gates and Measurement", "Building and Simulating Quantum Circuits"],
    [
      "The Structure and Purpose of Quantum Algorithms",
      "Implementing Introductory Algorithm Patterns",
      "Quantum and Classical Computation Compared",
    ],
    [
      "Quantum Cryptography Concepts",
      "Quantum Key Distribution and Secure Communication",
      "Cybersecurity Implications of Quantum Technologies",
    ],
    ["Sources of Quantum Error", "Quantum Error-Correction Concepts", "Fault-Tolerant Quantum Computers"],
  ],
  "advanced-certificate-in-cyber-security": [
    [
      "Threats, Vulnerabilities and Threat Assessment",
      "Network and System Security",
      "Risk Management and Protecting Organisational Assets",
    ],
    [
      "Threat Detection and Behavioural Analytics",
      "Vulnerability Management",
      "Incident Response and Proactive Defence",
    ],
    [
      "Planning and Scoping Penetration Tests",
      "Conducting Penetration Tests",
      "Analysing and Reporting Findings",
    ],
  ],
};

/**
 * Topics of modules whose stored titles are not the proposal's (the modules were
 * rewritten after the proposal), keyed by the bare module title. Each is taken
 * from the module's own description ("What students learn").
 */
const TOPICS_BY_MODULE_TITLE: Record<string, string[]> = {
  // Advanced Certificate in Cyber Security (CompTIA track)
  "comptia a+ — it support & infrastructure fundamentals": [
    "Hardware, Mobile Devices and Operating Systems",
    "Networking Basics and IT Infrastructure",
    "Troubleshooting, Diagnostics and Secure Device Configuration",
  ],
  "comptia security+ — core cyber security principles": [
    "Threat Intelligence and Security Controls",
    "Network Security, Cryptography and Access Management",
    "Risk Management and Incident Response",
  ],
  "comptia linux+ — linux systems & security administration": [
    "Command-Line Operations and File Permissions",
    "Shell Scripting and System Administration",
    "Network Configuration and Linux Security",
  ],
  "comptia cysa+ — cybersecurity analyst": [
    "Security Analytics, SIEM Monitoring and Threat Detection",
    "Behavioural Analysis and Incident Response",
    "Vulnerability Management and Security Automation",
  ],
  "comptia pentest+ — penetration testing & ethical hacking": [
    "Vulnerability Assessment and Reconnaissance",
    "Exploiting Network and Application Weaknesses",
    "Post-Exploitation with Industry-Standard Tools",
  ],
  // Advanced Certificate in Applied Quantum Computing
  "quantum computing foundations and mathematical models": [
    "Core Quantum Phenomena",
    "Bits, Qubits, Measurement and State Vectors",
    "Linear Algebra and Classical Logic Foundations",
  ],
  "qiskit development and single-qubit circuit programming": [
    "Setting Up Python, Anaconda and Qiskit",
    "X, Y, Z, Hadamard and Phase Gates",
    "Parameterised Circuits, Simulation and Measurement Outputs",
  ],
  "multi-qubit circuits, entanglement and gate equivalences": [
    "Multi-Qubit States and CNOT, Controlled, SWAP and Toffoli Gates",
    "Entanglement and Control-Target Behaviour",
    "Verifying Equivalent Circuit Transformations in Qiskit",
  ],
  "quantum algorithms and ibm quantum hardware execution": [
    "The Deutsch-Jozsa Algorithm",
    "Oracles and Circuit Structures",
    "Running Circuits on IBM Quantum Hardware",
  ],
  "quantum communication protocols and applied practice portfolio": [
    "Quantum Key Distribution",
    "Quantum Teleportation",
    "Applied Qiskit Practice Portfolio and Next Steps",
  ],
  // Advanced Certificate in Enterprise Information Security Leadership
  "enterprise security governance and risk stewardship": [
    "Professional Ethics, Governance, Policy and Accountability",
    "Legal, Privacy, Compliance, Investigation and Third-Party Risk",
    "Continuity, Personnel Security, Threat Modelling and Awareness",
  ],
  "information asset classification and protection": [
    "Information and System Assets, Owners and Custodians",
    "Classification, Handling, Retention and Disposal",
    "Protecting Data in Use, in Transit and at Rest",
  ],
  "secure architecture, engineering and cryptography": [
    "Secure Design Principles and Zero Trust",
    "System, Cloud, Container, Embedded and IoT Risks",
    "Cryptographic and Lifecycle Controls",
  ],
  "protected networks and communications": [
    "Network Models, Secure Protocols and Segmentation",
    "Wireless, Mobile, SDN and Cloud Networking",
    "Infrastructure, Endpoint Safeguards and Secure Remote Channels",
  ],
  "digital identity and access control": [
    "Controlling Access to Information, Systems and Facilities",
    "Identification, Authentication, Federation and Single Sign-On",
    "Access Models and the Account Lifecycle",
  ],
  "security validation, audit and assurance": [
    "Assessment, Testing and Audit Strategies",
    "Vulnerability Assessment, Penetration Testing, Log and Code Review",
    "Compliance Validation and Remediation Reporting",
  ],
  "cyber defence operations and resilience": [
    "Investigations, Evidence Handling, Monitoring and Threat Intelligence",
    "SIEM/IDPS Operations, Configuration, Patch and Vulnerability Management",
    "Incident, Change, Recovery and Continuity Management",
  ],
  "secure software lifecycle and application protection": [
    "Security in Development Methodologies and DevSecOps",
    "Securing CI/CD Pipelines, Repositories and Application Testing",
    "Acquired Software, Open-Source Components and Secure Coding Standards",
  ],
};

/** "Module 2: Securing AI Systems" → "securing ai systems". */
export const bareModuleTitle = (t: string) => t.replace(/^Module\s+\w+(\s*\([^)]*\))?\s*:\s*/i, "").trim().toLowerCase();

/**
 * The topics of a stored module: found by its title among the course's proposal
 * modules, else by the stored title itself (TOPICS_BY_MODULE_TITLE).
 */
export function topicsFor(proposal: CourseProposal | undefined, moduleTitle: string): string[] | undefined {
  const i = proposal ? proposal.modules.findIndex((m) => bareModuleTitle(m.title) === bareModuleTitle(moduleTitle)) : -1;
  return (proposal && i >= 0 ? MODULE_TOPICS[proposal.slug]?.[i] : undefined) ?? TOPICS_BY_MODULE_TITLE[bareModuleTitle(moduleTitle)];
}

/** Share `sessions` teaching sessions out between `topics` topics, the extra ones going to the first topics: 10 → 4, 3, 3. */
export function splitSessions(sessions: number, topics: number): number[] {
  const base = Math.floor(sessions / topics);
  return Array.from({ length: topics }, (_, i) => base + (i < sessions % topics ? 1 : 0));
}

/**
 * A course's lessons laid out one per session, as "Generate timetable" lays
 * them out (a topic fills as many sessions as its hours), for timetables made
 * before sessions carried a lesson id.
 */
export function lessonSlots<L extends { durationMinutes: number | null }>(lessons: L[], sessionMinutes = 180): L[] {
  return lessons.flatMap((l) => Array.from({ length: Math.max(1, Math.round((l.durationMinutes ?? 0) / sessionMinutes)) }, () => l));
}
