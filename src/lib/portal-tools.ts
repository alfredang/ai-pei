/**
 * The sidebar TOOLS catalogue of the student and teacher views, the same as
 * ai-lms-tms (components/toolsData.ts and the descriptions on its tools card
 * pages). Every link opens in a new tab; a group with `page` also has a card
 * page at /lms/tools/<key>. Pure data so the client sidebar can import it.
 */

export type ToolIcon =
  | "Analytics" | "Assignment" | "Award" | "BookOpen" | "Bookmark" | "Chat" | "ClipboardCheck" | "Clock"
  | "Cloud" | "Create" | "Edit" | "FileText" | "Globe" | "Help" | "Link" | "QrCode" | "Shield" | "Spinner"
  | "Sync" | "Users" | "Video" | "Warning";

export type ToolLink = { label: string; icon: ToolIcon; href: string; description?: string };
export type ToolCategory = { category: string; description?: string; items: ToolLink[] };
export type ToolGroup = { key: string; label: string; icon: ToolIcon; page: boolean } & (
  | { items: ToolLink[] }
  | { groups: ToolCategory[] }
);

export const TOOL_GROUPS: ToolGroup[] = [
  {
    key: "edTools",
    label: "Ed Tools",
    icon: "BookOpen",
    page: true,
    items: [
      { label: "Ice Breaker", icon: "Users", href: "https://alfredang.github.io/ice-breaker/", description: "Fun ice breaker activities to engage students" },
      { label: "Pinboard", icon: "Bookmark", href: "https://alfredang.github.io/pinboard/", description: "Collaborative pinboard for sharing ideas and resources" },
      { label: "Break Timer", icon: "Clock", href: "https://alfredang.github.io/musical-timer-countdown/", description: "Musical countdown timer for class breaks" },
      { label: "Word Cloud", icon: "Cloud", href: "https://alfredang.github.io/wordcloud/", description: "Generate word clouds from student responses in real time" },
      { label: "Flash Cards", icon: "FileText", href: "https://alfredang.github.io/flashcard/", description: "Interactive flash cards for student review and memorisation" },
      { label: "Live Q&A", icon: "Help", href: "https://alfredang.github.io/live-qna/", description: "Real-time question and answer board for classroom interaction" },
      { label: "Whiteboard", icon: "Edit", href: "https://alfredang.github.io/whiteboard/", description: "Interactive whiteboard for drawing and annotations" },
      { label: "QR Code Generator", icon: "QrCode", href: "https://alfredang.github.io/qrcodegenerator/", description: "Generate QR codes for links, text, and resources" },
      { label: "Padlet", icon: "Bookmark", href: "https://alfredang.github.io/padlet/", description: "Collaborative wall for posting notes, links, and media" },
      { label: "Collaborative Note", icon: "FileText", href: "https://alfredang.github.io/collabnote/", description: "Shared notes for real-time collaboration in class" },
      { label: "Collaborative Flow", icon: "Link", href: "https://alfredang.github.io/collabflow/", description: "Visual workflow and flowchart collaboration tool" },
      { label: "Collaborative Kanban", icon: "ClipboardCheck", href: "https://alfredang.github.io/kanban/", description: "Shared kanban board for organizing tasks and ideas" },
      { label: "Live Poll", icon: "ClipboardCheck", href: "https://alfredang.github.io/livepoll/", description: "Real-time polling and voting for classroom engagement" },
      { label: "MindMaps", icon: "Link", href: "https://alfredang.github.io/mindmapping/", description: "Create and collaborate on mind maps in real time" },
      { label: "Spinning Wheel", icon: "Spinner", href: "https://alfredang.github.io/spinning-wheel/", description: "Random selection spinner for classroom activities" },
    ],
  },
  {
    key: "projectMgt",
    label: "Project Mgt Tools",
    icon: "ClipboardCheck",
    page: true,
    items: [
      { label: "RACI Matrix", icon: "ClipboardCheck", href: "https://alfredang.github.io/raci/", description: "Responsibility assignment matrix (Responsible, Accountable, Consulted, Informed)" },
      { label: "Digital/AI Transformation", icon: "Analytics", href: "https://alfredang.github.io/digitaltransformation/", description: "Plan and assess digital and AI transformation initiatives" },
      { label: "Agile/Scrum", icon: "ClipboardCheck", href: "https://alfredang.github.io/scrum/", description: "Agile and Scrum framework toolkit for sprint planning and team workflows" },
      { label: "Design Thinking Studio", icon: "Create", href: "https://alfredang.github.io/designthinking/", description: "Design Thinking workspace for empathising, ideation, prototyping, and testing" },
      { label: "BMC Studio", icon: "Create", href: "https://alfredang.github.io/bcm/", description: "Business Model Canvas studio for mapping value propositions, customers, and revenue" },
    ],
  },
  {
    key: "sixSigma",
    label: "Six Sigma Tools",
    icon: "Help",
    page: true,
    items: [
      { label: "5 Whys", icon: "Help", href: "https://alfredang.github.io/5whys/", description: "Root cause analysis tool using the 5 Whys technique" },
      { label: "Fishbone Diagram", icon: "Link", href: "https://alfredang.github.io/fishbone/", description: "Cause-and-effect fishbone (Ishikawa) diagram for root cause analysis" },
      { label: "Pareto Chart", icon: "Link", href: "https://alfredang.github.io/paretochart/", description: "Pareto chart for identifying the most significant factors" },
      { label: "System Thinking", icon: "Link", href: "https://alfredang.github.io/systemloop/", description: "Visualise cause-and-effect feedback loops for systems analysis" },
      { label: "SIPOC", icon: "Link", href: "https://alfredang.github.io/sipoc/", description: "Map Suppliers, Inputs, Process, Outputs and Customers to scope a process" },
    ],
  },
  {
    key: "cyberSecurity",
    label: "Cyber Security Tools",
    icon: "Shield",
    page: true,
    items: [
      { label: "Cyber Labs", icon: "Shield", href: "https://alfredang.github.io/cybersecuritysimulator/", description: "Interactive simulator exploring common cyber threats and attack scenarios" },
      { label: "Ethical Hacking Labs", icon: "Shield", href: "https://alfredang.github.io/ethnicalhacking/", description: "Hands-on ethical hacking labs covering common attack techniques and tools" },
      { label: "Pentest Labs", icon: "Shield", href: "https://pentest-fauxbank.vercel.app/", description: "Hands-on penetration testing playground against a mock vulnerable banking app" },
      { label: "Cryptography", icon: "Shield", href: "https://alfredang.github.io/cryptography-toolkit/", description: "Interactive toolkit for exploring encryption, hashing, and cryptographic algorithms" },
    ],
  },
  {
    key: "networking",
    label: "Networking Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "IP Calculator", icon: "Analytics", href: "https://alfredang.github.io/ipcalculator/", description: "Calculate IP address ranges, subnet masks, and network details for IPv4 planning" },
      { label: "PCAP Analyzer", icon: "Analytics", href: "https://alfredang.github.io/pcapanalyzer/", description: "Inspect and analyze packet capture files to investigate network traffic and protocols" },
      { label: "Regex Generator", icon: "Analytics", href: "https://alfredang.github.io/regexgenerator/", description: "Build and test regular expressions for parsing logs, IPs, and network configuration patterns" },
    ],
  },
  {
    key: "finance",
    label: "Finance Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Tax Calculator", icon: "Analytics", href: "https://alfredang.github.io/novataxsg/", description: "Calculate income tax, deductions, and net pay across different tax brackets" },
      { label: "Financial Planning & Analysis", icon: "Analytics", href: "https://alfredang.github.io/novafinance/", description: "Access financial planning and analysis tools for budgeting, forecasting, and reporting" },
      { label: "Financial Ratio Calculators", icon: "Analytics", href: "https://alfredang.github.io/novafinancialratiocalculator/", description: "Calculate and analyze key financial ratios for profitability, liquidity, and efficiency" },
      { label: "Financial Trend Analysis", icon: "Analytics", href: "https://alfredang.github.io/financialtrend/", description: "Visualize and analyze financial trends with interactive charts and data insights" },
      { label: "Credit Loan Anal...", icon: "Analytics", href: "https://creditloananalysis.streamlit.app/", description: "Analyze credit loan scenarios with amortization schedules, interest calculations, and repayment insights" },
    ],
  },
  {
    key: "hr",
    label: "HR Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "HR Recruitment", icon: "Assignment", href: "https://alfredang.github.io/hr-recruitment/", description: "Plan and run the recruitment cycle, from role definition and sourcing through to candidate shortlisting" },
      { label: "AI Interviewing", icon: "Chat", href: "https://alfredang.github.io/AIInterviewing/", description: "Practice interview questions and receive AI-powered feedback to sharpen your responses" },
      { label: "AI Job Coaching", icon: "Chat", href: "https://alfredang.github.io/AICoaching/", description: "AI-guided coaching conversations to support career development, goal setting and performance growth" },
      { label: "MBTI", icon: "Analytics", href: "https://alfredang.github.io/mbti/#landing", description: "Myers-Briggs personality type assessment to explore preferences across 16 personality types" },
    ],
  },
  {
    key: "dataAnalytics",
    label: "Data Analytics Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Pivot Visualization", icon: "Analytics", href: "https://alfredang.github.io/novapivot/", description: "Interactive pivot tables and visualizations for exploring and analysing data" },
      { label: "Anomaly Detection", icon: "Warning", href: "https://alfredang.github.io/anamolydetection2/", description: "Detect outliers and anomalies in datasets using statistical methods and visualizations" },
      { label: "Factor Analysis", icon: "Analytics", href: "https://multifactoranalysis.streamlit.app/", description: "Identify underlying factors and relationships in multivariate datasets" },
      { label: "Mock Data Generator", icon: "FileText", href: "https://alfredang.github.io/mockdatagen/", description: "Generate realistic mock data for testing and demonstrations" },
    ],
  },
  {
    key: "ml",
    label: "ML Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Classification", icon: "Analytics", href: "https://ml-classification-888.streamlit.app/", description: "Build and evaluate machine learning classification models with interactive visualizations" },
      { label: "Clustering", icon: "Analytics", href: "https://mlclustering-888.streamlit.app/", description: "Explore unsupervised clustering algorithms to discover patterns and groupings in data" },
    ],
  },
  {
    key: "stat",
    label: "Statistical Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Probability", icon: "Analytics", href: "https://alfredang.github.io/novastats/#probability", description: "Explore probability distributions and calculate probabilities for common scenarios" },
      { label: "Descriptive", icon: "Analytics", href: "https://alfredang.github.io/novastats/#/descriptive", description: "Summary statistics including mean, median, mode, standard deviation and more" },
      { label: "Correlation", icon: "Analytics", href: "https://alfredang.github.io/novastats/#/correlation", description: "Analyse relationships between variables with correlation coefficients" },
      { label: "Regression", icon: "Analytics", href: "https://alfredang.github.io/novastats/#/regression", description: "Build and evaluate regression models to predict outcomes" },
      { label: "Hypothesis", icon: "Analytics", href: "https://alfredang.github.io/novastats/#/hypothesis", description: "Conduct hypothesis tests including t-tests and z-tests" },
      { label: "Confidence Interval", icon: "Analytics", href: "https://alfredang.github.io/novastats/#confidence", description: "Estimate population parameters with confidence intervals for means and proportions" },
      { label: "Bayesian Inference", icon: "Analytics", href: "https://alfredang.github.io/novastats/#bayesian", description: "Apply Bayes theorem to update beliefs with evidence and explore posterior distributions" },
    ],
  },
  {
    key: "doe",
    label: "DOE Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Full Factorial", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#full-factorial", description: "Test all possible combinations of factor levels for complete interaction analysis" },
      { label: "Fractional Factorial", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#fractional-factorial", description: "Efficiently study main effects using a subset of full factorial runs" },
      { label: "Taguchi", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#taguchi", description: "Robust design method using orthogonal arrays to minimise variability" },
      { label: "Central Composite", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#central-composite", description: "Response surface design with centre and axial points for quadratic modelling" },
      { label: "Box-Behnken", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#box-behnken", description: "Three-level design for estimating second-order effects without extreme corners" },
      { label: "Plackett-Burman", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#plackett-burman", description: "Screening design to identify the most important factors with minimal runs" },
      { label: "Latin Square", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#latin-square", description: "Control two blocking variables while testing one factor across multiple levels" },
      { label: "Response Surface", icon: "Analytics", href: "https://alfredang.github.io/novadoe/#response-surface", description: "Optimise response variables by exploring the relationship between factors" },
    ],
  },
  {
    key: "spc",
    label: "SPC Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "c Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#c-chart", description: "Count of defects per unit with fixed sample size" },
      { label: "u Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#u-chart", description: "Defect rate per unit with variable sample sizes" },
      { label: "np Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#np-chart", description: "Number of nonconforming units with fixed sample size" },
      { label: "p Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#p-chart", description: "Proportion of nonconforming units with variable sample sizes" },
      { label: "X-mR Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#x-mr-chart", description: "Individuals and moving range chart for single observations" },
      { label: "X̄-R Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#xbar-r-chart", description: "Sample mean and range chart for subgroup data" },
      { label: "X̄-s Chart", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#xbar-s-chart", description: "Sample mean and standard deviation chart for larger subgroups" },
      { label: "Distribution", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#distribution", description: "Analyse process distribution with histogram and normality tests" },
      { label: "Process Capability", icon: "Analytics", href: "https://alfredang.github.io/novaspc/#process-capability", description: "Calculate Cp, Cpk, Pp, Ppk indices to assess process performance" },
    ],
  },
  {
    key: "sustainability",
    label: "Sustainability Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Carbon Footprint Calculator", icon: "Analytics", href: "https://alfredang.github.io/sgcarboncalculator/", description: "Calculate and track carbon emissions for sustainability reporting" },
    ],
  },
  {
    key: "k8s",
    label: "K8s Tools",
    icon: "Analytics",
    page: true,
    items: [
      { label: "Ubuntu", icon: "Analytics", href: "https://killercoda.com/playgrounds/scenario/ubuntu", description: "Browser-based Ubuntu playground for command-line practice, package management, and shell scripting" },
      { label: "Kubernetes", icon: "Analytics", href: "https://killercoda.com/playgrounds/scenario/kubernetes", description: "Interactive Kubernetes playground for hands-on practice with pods, deployments, services, and kubectl" },
    ],
  },
  {
    key: "blockchain",
    label: "Blockchain Tools",
    icon: "Award",
    page: true,
    items: [
      { label: "Certify NFT", icon: "Award", href: "https://alfredang.github.io/certifynft/", description: "Issue and verify blockchain-based certificates as NFTs for course completions" },
      { label: "Supply Verify", icon: "Link", href: "https://alfredang.github.io/supplyverify/", description: "Track and verify supply chain provenance on the blockchain" },
      { label: "Hashing Tool", icon: "Shield", href: "https://alfredang.github.io/hashgenerator/", description: "Generate and verify cryptographic hashes for blockchain data integrity" },
    ],
  },
  {
    key: "quantum",
    label: "Quantum Tools",
    icon: "Sync",
    page: true,
    items: [
      { label: "Quantum Labs", icon: "Sync", href: "https://alfredang.github.io/quantumlabs/", description: "Hands-on quantum computing experiments and learning labs" },
      { label: "IBM Composer", icon: "Edit", href: "https://quantum.cloud.ibm.com/composer", description: "Build and run quantum circuits visually on IBM Quantum hardware" },
      { label: "Quantum Programming Studio", icon: "Create", href: "https://quantum-circuit.com/", description: "Web-based IDE for designing, simulating, and exporting quantum circuits" },
    ],
  },
  {
    key: "design",
    label: "Design Tools",
    icon: "Create",
    page: true,
    items: [
      { label: "Logo Maker", icon: "Create", href: "https://alfredang.github.io/logomaker/", description: "Generate professional logos from a text prompt and download them as PNG" },
      { label: "AR/VR Playground", icon: "Video", href: "https://alfredang.github.io/arvr-playground/", description: "Explore and experiment with augmented and virtual reality scenes in the browser" },
    ],
  },
  {
    key: "genAi",
    label: "GenAI Tools",
    icon: "Create",
    page: false,
    groups: [
      {
        category: "Text",
        items: [
          { label: "ChatGPT", icon: "Chat", href: "https://chatgpt.com/" },
          { label: "Gemini", icon: "Chat", href: "https://gemini.google.com/app" },
          { label: "Claude", icon: "Chat", href: "https://claude.ai/new" },
          { label: "Grok", icon: "Chat", href: "https://grok.com/" },
          { label: "DeepSeek", icon: "Chat", href: "https://chat.deepseek.com/" },
          { label: "Kimi", icon: "Chat", href: "https://www.kimi.com/en" },
          { label: "Qwen", icon: "Chat", href: "https://qwen.ai/home" },
          { label: "Perplexity", icon: "Chat", href: "https://www.perplexity.ai/" },
        ],
      },
      {
        category: "Image",
        items: [
          { label: "Firefly", icon: "Create", href: "https://firefly.adobe.com/" },
          { label: "Nano Banana", icon: "Create", href: "https://gemini.google.com/app" },
          { label: "Microsoft Designer", icon: "Create", href: "https://designer.microsoft.com/" },
          { label: "Leonardo", icon: "Create", href: "https://app.leonardo.ai/" },
          { label: "Face Swap", icon: "Create", href: "https://huggingface.co/spaces/alfredang/faceswap" },
        ],
      },
      {
        category: "Video",
        items: [
          { label: "Kling", icon: "Video", href: "https://kling.ai/" },
          { label: "Invideo", icon: "Video", href: "https://invideo.io/" },
          { label: "Veed", icon: "Video", href: "https://www.veed.io/" },
          { label: "Descript", icon: "Video", href: "https://www.descript.com/" },
          { label: "Pictory", icon: "Video", href: "https://pictory.ai/" },
        ],
      },
      {
        category: "Music",
        items: [
          { label: "Suno", icon: "Globe", href: "https://suno.com/" },
        ],
      },
      {
        category: "Presentation",
        items: [
          { label: "Gamma", icon: "FileText", href: "https://gamma.app/" },
          { label: "NotebookLM", icon: "FileText", href: "https://notebooklm.google/" },
          { label: "Napkin", icon: "FileText", href: "https://www.napkin.ai/" },
        ],
      },
      {
        category: "UI Design",
        items: [
          { label: "Figma", icon: "Edit", href: "https://www.figma.com/make/" },
          { label: "Stitch", icon: "Edit", href: "https://stitch.withgoogle.com/" },
        ],
      },
    ],
  },
  {
    key: "agenticAi",
    label: "Agentic AI Tools",
    icon: "Link",
    page: true,
    groups: [
      {
        category: "No Code Platforms",
        description: "Build AI agents and workflows without writing any code using drag-and-drop interfaces.",
        items: [
          { label: "AgentX", icon: "Globe", href: "https://www.agentx.so/", description: "Build AI agents and workflows without writing any code using drag-and-drop interfaces." },
          { label: "Opal", icon: "Globe", href: "https://opal.google/landing/" },
          { label: "Relevance AI", icon: "Globe", href: "https://relevanceai.com/" },
          { label: "Promptly AI", icon: "Globe", href: "https://www.promptly.fyi/" },
        ],
      },
      {
        category: "Low Code Platforms",
        description: "Create AI-powered automations and agent workflows with minimal coding using visual builders.",
        items: [
          { label: "n8n", icon: "Globe", href: "https://n8n.io/", description: "Create AI-powered automations and agent workflows with minimal coding using visual builders." },
          { label: "Langflow", icon: "Globe", href: "https://www.langflow.org/" },
          { label: "Flowise", icon: "Globe", href: "https://flowiseai.com/" },
        ],
      },
      {
        category: "Voice Agents",
        description: "Build AI-powered voice agents for phone calls, customer support, and conversational interfaces.",
        items: [
          { label: "ElevenLabs", icon: "Globe", href: "https://elevenlabs.io/", description: "Build AI-powered voice agents for phone calls, customer support, and conversational interfaces." },
          { label: "Retell AI", icon: "Globe", href: "https://www.retellai.com/" },
          { label: "Vapi", icon: "Globe", href: "https://vapi.ai/" },
        ],
      },
      {
        category: "Video Agents",
        description: "Create AI-generated video avatars and presenters for training, marketing, and communication.",
        items: [
          { label: "HeyGen", icon: "Globe", href: "https://www.heygen.com/", description: "Create AI-generated video avatars and presenters for training, marketing, and communication." },
          { label: "Synthesia", icon: "Globe", href: "https://www.synthesia.io/" },
        ],
      },
    ],
  },
  {
    key: "virtual",
    label: "Virtual Tools",
    icon: "Video",
    page: true,
    items: [
      { label: "Google Meet", icon: "Video", href: "https://meet.google.com/landing", description: "Start or join a video meeting with students" },
      { label: "Microsoft Teams", icon: "Video", href: "https://www.microsoft.com/en-sg/microsoft-teams/log-in", description: "Collaborate and host virtual meetings with Microsoft Teams" },
      { label: "Zoom", icon: "Video", href: "https://www.zoom.com/", description: "Host and join video conferences with Zoom" },
    ],
  },
];

export function toolGroup(key: string): ToolGroup | undefined {
  return TOOL_GROUPS.find((g) => g.key === key);
}
