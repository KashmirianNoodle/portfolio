// Single source of truth for the site's content (mirrors public/mir_shafeeq_resume.pdf).

export const profile = {
  name: "Mir Shafeeq",
  role: "Senior Backend Engineer",
  tagline: "Node.js · TypeScript · AWS serverless · LLM systems",
  summary:
    "4+ years building scalable, cloud-native backends: REST APIs, event-driven platforms, real-time systems and LLM-powered clinical workflows. Currently in healthcare; before that, payments and CRM.",
  email: "xackfaizu@gmail.com",
  linkedin: "https://linkedin.com/in/kashmirinoodle",
  github: "https://github.com/KashmirianNoodle",
  githubUser: "KashmirianNoodle",
  resume: "/mir_shafeeq_resume.pdf",
  timezone: "Asia/Kolkata",
  home: { label: "India", lat: 32.7, lon: 74.9 },
  careerStart: "2022-09-01",
};

export const impact = [
  { value: 100, suffix: "+", label: "REST endpoints shipped in ~11 weeks" },
  { value: 8, suffix: "+", label: "services moved to EU data residency" },
  { value: 11, suffix: "", label: "event types migrated with zero downtime" },
  { value: 25, suffix: "%", label: "fewer redundant reminders" },
  { value: 100, prefix: "₹", suffix: " Cr+", label: "capital through a payments system I built" },
];

export const experience = [
  {
    company: "Playback Health",
    kind: "Clinical documentation platform",
    role: "Senior Backend Developer",
    start: "2026-02",
    end: null,
    location: "Remote",
    stack: ["Node.js", "Express", "Lambda", "Serverless v4", "PostgreSQL", "Redis", "SNS", "EventBridge", "Bedrock", "Groq", "ElevenLabs"],
    points: [
      "Architected a greenfield REST API (Express on AWS Lambda, Serverless v4, PostgreSQL, Redis) replacing a legacy GraphQL backend: 100+ endpoints in about 11 weeks, with a GraphQL parity test suite.",
      "Designed an event-driven notification platform (SNS, Lambda) for email, SMS and push across US/EU; migrated 11 event types with zero-downtime dual routing and idempotency guards.",
      "Launched a serverless reminder platform on EventBridge Scheduler, cutting redundant reminders by 25%.",
      "Built realtime transcription over WebSockets (ElevenLabs) and a resumable chunked audio upload pipeline on S3.",
      "Modernized LLM clinical-note generation (Bedrock, Groq): containerized Lambdas, AWS SDK v2 → v3, After Visit Summary drafting and automated PDF translation.",
      "Led the EU data-residency rollout (eu-central-1) across 8+ services, with a geo-aware service-discovery API using CloudFront viewer-country routing. Hardened multi-tenancy, security and EHR integrations (ModMed, Epic).",
    ],
  },
  {
    company: "Atomic House",
    kind: "Bookmark management startup",
    role: "Backend Developer",
    start: "2025-05",
    end: "2025-11",
    location: "Remote",
    stack: ["Node.js", "DynamoDB", "Redis", "Zod", "AWS"],
    points: [
      "Added a Redis caching layer in front of hot endpoints.",
      "Migrated services from SQL (Prisma) to DynamoDB (Dynamoose) and tuned data models and indexes.",
      "Introduced Zod schema validation at API boundaries and refactored legacy code into modules.",
    ],
  },
  {
    company: "Zithara",
    kind: "Jewelry retail CRM",
    role: "Software Development Engineer",
    start: "2024-03",
    end: "2024-10",
    location: "Hyderabad",
    stack: ["Node.js", "PostgreSQL", "EventBridge", "WebSockets", "Redis", "Cognito"],
    points: [
      "Created a filter-driven query builder that generates SQL at runtime for leads, customers and campaigns.",
      "Automated recurring and delayed campaigns with AWS EventBridge.",
      "Built real-time chat on WebSockets and Redis Pub/Sub, processing social media webhooks with low latency.",
      "Implemented custom authentication and MFA (email & SMS) on AWS Cognito.",
      "Engineered loyalty and referral programs and integrated a third-party wallet and payment system.",
    ],
  },
  {
    company: "Growpital",
    kind: "Fintech / agritech investment platform",
    role: "Junior Software Engineer",
    start: "2022-09",
    end: "2024-02",
    location: "Remote",
    stack: ["Node.js", "AWS", "Cognito", "Pub/Sub", "Jest"],
    points: [
      "Designed a publish-subscribe payment processing system that handled transactions as the platform grew to ₹100 Cr+ in capital.",
      "Introduced user impersonation with AWS Cognito tokens, cutting customer-issue debugging time.",
      "Integrated Zoho and Digio for e-signing and contacts, reducing document processing time by 40%.",
      "Added API validation and Jest unit tests, raising test coverage by 30%.",
    ],
  },
];

export const work = [
  {
    title: "GraphQL → REST, in 11 weeks",
    org: "Playback Health",
    year: "2026",
    blurb: "Greenfield serverless REST API replacing a legacy GraphQL backend, shipped endpoint-for-endpoint behind a parity test suite.",
    stack: ["Express", "Lambda", "Serverless v4", "PostgreSQL", "Redis", "OpenAPI"],
    metric: "100+ endpoints",
  },
  {
    title: "Multi-region notifications",
    org: "Playback Health",
    year: "2026",
    blurb: "Event-driven email, SMS and push across US and EU. Dual routing during migration, idempotent consumers, reminders on EventBridge Scheduler.",
    stack: ["SNS", "Lambda", "EventBridge Scheduler"],
    metric: "0 downtime",
  },
  {
    title: "Live transcription & LLM notes",
    org: "Playback Health",
    year: "2026",
    blurb: "Realtime transcription over WebSockets, resumable chunked uploads to S3, and LLM-drafted clinical notes, visit summaries and translations.",
    stack: ["WebSockets", "ElevenLabs", "Bedrock", "Groq", "S3"],
    metric: "realtime",
  },
  {
    title: "EU data residency",
    org: "Playback Health",
    year: "2026",
    blurb: "Region-isolated rollout to eu-central-1 and a geo-aware service-discovery API routing clients by CloudFront viewer country.",
    stack: ["AWS", "CloudFront", "Lambda"],
    metric: "8+ services",
  },
  {
    title: "Runtime SQL query builder",
    org: "Zithara",
    year: "2024",
    blurb: "Filter-driven segmentation engine that turns nested AND/OR conditions into safe SQL for leads, customers and campaigns.",
    stack: ["Node.js", "Sequelize", "PostgreSQL"],
    metric: "runtime SQL",
  },
  {
    title: "Pub/sub payments",
    org: "Growpital",
    year: "2023",
    blurb: "Publish-subscribe payment processing that carried the platform as it grew past ₹100 Cr in capital.",
    stack: ["Node.js", "AWS", "Pub/Sub"],
    metric: "₹100 Cr+",
  },
];

export const skills = {
  languages: ["JavaScript (ES6+)", "TypeScript"],
  backend: ["Node.js", "Express", "REST / OpenAPI", "GraphQL", "Sequelize", "Socket.io"],
  data: ["PostgreSQL", "DynamoDB", "Redis"],
  aws: ["Lambda", "API Gateway", "S3", "SNS", "SQS", "EventBridge", "Cognito", "CloudFront", "EC2", "ECS", "ECR", "SSM", "VPC", "CodeBuild", "CodePipeline"],
  ai: ["Bedrock", "Groq", "LangChain", "ElevenLabs", "Textract", "Translate"],
  ops: ["Serverless Framework", "Docker", "CI/CD", "Git", "Jest", "Postman"],
};
