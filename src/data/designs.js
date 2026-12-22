// The stack playground's built-in designs.
// MIR_STACK is the system Mir actually runs. LIBRARY holds hand-written designs used for the
// example chips (instant, free) and as the fallback whenever the AI is unavailable.
// Latencies and costs are estimates for illustration.

const h = (id, ms, note) => ({ id, ms, note });
const n = (id, label, kind) => ({ id, label, kind });

export const MIR_STACK = {
  id: "mir",
  title: "The system I actually run",
  summary: "",
  nodes: [
    n("client", "Client", "client"),
    n("gateway", "API Gateway", "gateway"),
    n("lambda", "Lambda · Express", "compute"),
    n("redis", "Redis", "cache"),
    n("postgres", "PostgreSQL", "db"),
    n("bedrock", "Bedrock LLM", "llm"),
    n("sns", "SNS", "pubsub"),
    n("sqs", "SQS", "queue"),
    n("worker", "Notify Lambda", "worker"),
  ],
  flows: [
    { name: "Read a record", method: "GET", path: "/v1/patients/:id", hops: [h("client", 0, "Request leaves the browser"), h("gateway", 6, "Auth and throttling"), h("lambda", 3, "Express handler, warm"), h("redis", 2, "Cache hit")] },
    { name: "List visits", method: "GET", path: "/v1/visits", hops: [h("client", 0, "Request leaves the browser"), h("gateway", 6, "Auth and throttling"), h("lambda", 3, "Express handler, warm"), h("postgres", 38, "Indexed query")] },
    { name: "Draft a note", method: "POST", path: "/v1/notes/generate", hops: [h("client", 0, "Request leaves the browser"), h("gateway", 6, "Auth and throttling"), h("lambda", 4, "Validate the request"), h("postgres", 22, "Load the visit context"), h("bedrock", 1600, "Generate the draft note")] },
    { name: "Send reminders", method: "POST", path: "/v1/reminders", async: true, hops: [h("client", 0, "Request leaves the browser"), h("gateway", 6, "Auth and throttling"), h("lambda", 4, "Validate and publish"), h("sns", 12, "Fan out by channel"), h("sqs", 6, "Buffer the work"), h("worker", 30, "Send email, SMS or push")] },
  ],
  failure: {
    node: "redis",
    title: "Redis goes down",
    effect: "Reads fall through to PostgreSQL. Slower, but nothing breaks.",
    hops: [h("client", 0, "Request leaves the browser"), h("gateway", 6, "Auth and throttling"), h("lambda", 3, "Cache unreachable, skip it"), h("postgres", 48, "Read straight from the database")],
  },
};

export const LIBRARY = [
  {
    id: "url",
    keywords: ["url", "link", "shorten", "bitly", "redirect", "short "],
    title: "URL shortener",
    summary: "Redirects are served from cache at the edge; creating a link is one conditional write. Click counting is async so it never slows a redirect.",
    nodes: [n("client", "Browser", "client"), n("cdn", "CloudFront", "cdn"), n("api", "API Gateway", "gateway"), n("fn", "Redirect Lambda", "compute"), n("cache", "Redis", "cache"), n("db", "DynamoDB", "db"), n("stream", "Kinesis", "stream"), n("counter", "Click counter", "worker")],
    flows: [
      { name: "Follow a link", method: "GET", path: "/:slug", hops: [h("client", 0, "Someone clicks a short link"), h("cdn", 4, "Edge miss for this slug"), h("api", 5, "Route to the redirect handler"), h("fn", 3, "Look up the slug"), h("cache", 2, "Hit: slug → long URL")] },
      { name: "Create a link", method: "POST", path: "/links", hops: [h("client", 0, "Paste a long URL"), h("api", 6, "Auth and rate limit"), h("fn", 4, "Generate a 7-char slug"), h("db", 9, "Conditional put, never collides")] },
      { name: "Count the click", method: "EVENT", path: "click", async: true, hops: [h("fn", 1, "Fire and forget"), h("stream", 15, "Buffer click events"), h("counter", 40, "Batch-update counts")] },
    ],
    failure: { node: "cache", title: "Redis goes down", effect: "Lookups fall back to DynamoDB: a few ms slower, redirects keep working.", hops: [h("client", 0, "Someone clicks a short link"), h("cdn", 4, "Edge miss"), h("api", 5, "Route"), h("fn", 3, "Cache unreachable"), h("db", 8, "Read the slug from DynamoDB")] },
    tradeoffs: ["DynamoDB over SQL: lookups by key only, scales without tuning", "Counts are eventually consistent, a few seconds behind", "301 vs 302: permanent redirects cache better but hide clicks"],
    cost: "~$60/mo at 10M redirects/month",
    breaksFirst: "Hot links: one viral slug hammers a single cache key, so put it on the CDN with a short TTL.",
  },
  {
    id: "marketplace",
    keywords: ["uber", "ride", "walker", "walk", "delivery", "driver", "courier", "taxi", "booking", "book ", "marketplace", "dog", "nearby", "gig"],
    title: "On-demand marketplace",
    summary: "Matching uses a geo index in Redis; providers stream their location over WebSockets. Payment and notifications run off the request path.",
    nodes: [n("client", "App", "client"), n("api", "API Gateway", "gateway"), n("match", "Matching service", "compute"), n("geo", "Redis GEO", "cache"), n("db", "PostgreSQL", "db"), n("ws", "WebSocket gateway", "realtime"), n("queue", "SQS", "queue"), n("pay", "Stripe", "external"), n("push", "Push worker", "worker")],
    flows: [
      { name: "Request a job", method: "POST", path: "/bookings", hops: [h("client", 0, "Customer taps Book"), h("api", 6, "Auth"), h("match", 5, "Score nearby providers"), h("geo", 3, "GEOSEARCH within 3 km"), h("db", 14, "Reserve with a row lock")] },
      { name: "Live location", method: "WS", path: "location", async: true, hops: [h("client", 0, "Provider app sends position"), h("ws", 8, "Persistent connection"), h("geo", 2, "GEOADD, expires in 30 s")] },
      { name: "Charge and notify", method: "EVENT", path: "booking.accepted", async: true, hops: [h("match", 2, "Publish accepted booking"), h("queue", 6, "Buffer"), h("pay", 420, "Authorise the card"), h("push", 60, "Notify both sides")] },
    ],
    failure: { node: "pay", title: "Stripe times out", effect: "The booking stays held; the queue retries the charge with backoff and the customer sees 'confirming'.", hops: [h("match", 2, "Publish accepted booking"), h("queue", 6, "Message stays in the queue"), h("push", 60, "Tell the customer it's confirming")] },
    tradeoffs: ["Redis GEO is fast but in-memory: positions are disposable, bookings are not", "Row lock prevents double-booking at the cost of brief contention", "Charging async keeps booking fast but needs a 'pending' state"],
    cost: "~$300/mo at 50k bookings/month",
    breaksFirst: "WebSocket connections: one gateway handles tens of thousands, then you shard by region.",
  },
  {
    id: "notify",
    keywords: ["sms", "notif", "email", "alert", "payment fail", "failed payment", "reminder", "push", "webhook", "twilio"],
    title: "SMS when a payment fails",
    summary: "The payment provider's webhook is acknowledged in milliseconds; everything else is queued, deduplicated and retried, so no customer gets two texts.",
    nodes: [n("psp", "Payment provider", "external"), n("hook", "Webhook endpoint", "gateway"), n("fn", "Webhook Lambda", "compute"), n("bus", "EventBridge", "pubsub"), n("queue", "SQS", "queue"), n("sender", "SMS worker", "worker"), n("keys", "Idempotency keys", "db"), n("sms", "Twilio", "external"), n("dlq", "Dead-letter queue", "queue")],
    flows: [
      { name: "payment.failed", method: "EVENT", path: "webhook", async: true, hops: [h("psp", 0, "Provider sends payment.failed"), h("hook", 5, "Verify the signature"), h("fn", 4, "Return 200 immediately"), h("bus", 10, "Route by event type"), h("queue", 6, "Buffer"), h("sender", 3, "Build the message"), h("keys", 6, "Already sent? Skip"), h("sms", 280, "Send the SMS")] },
    ],
    failure: { node: "sms", title: "Twilio is down", effect: "The worker retries 3 times with backoff, then parks the message in a dead-letter queue to replay later.", hops: [h("queue", 6, "Message redelivered"), h("sender", 3, "Retry 3 of 3 fails"), h("dlq", 5, "Parked for replay")] },
    tradeoffs: ["Ack fast, work later: providers retry webhooks that take too long", "Idempotency table costs a write per message but stops duplicate texts", "EventBridge lets email or push subscribe later without touching this code"],
    cost: "~$25/mo at 100k events, plus SMS fees",
    breaksFirst: "SMS provider rate limits: throttle the worker's concurrency before they do.",
  },
  {
    id: "chat",
    keywords: ["chat", "messag", "whatsapp", "slack", "discord", "dm", "realtime", "real-time", "telegram"],
    title: "Real-time chat",
    summary: "Messages go over WebSockets, are written once, and fan out through pub/sub to every connected device. Offline users get a push.",
    nodes: [n("client", "App", "client"), n("ws", "WebSocket API", "realtime"), n("fn", "Message handler", "compute"), n("db", "DynamoDB", "db"), n("fanout", "Redis pub/sub", "pubsub"), n("push", "Push notifier", "worker"), n("apns", "APNs / FCM", "external"), n("media", "S3 media", "storage")],
    flows: [
      { name: "Send a message", method: "WS", path: "message", hops: [h("client", 0, "Hit send"), h("ws", 6, "Existing connection"), h("fn", 4, "Validate, assign an ID"), h("db", 8, "Write to the conversation"), h("fanout", 2, "Publish to the room")] },
      { name: "Notify offline users", method: "EVENT", path: "message.created", async: true, hops: [h("fanout", 1, "Recipient isn't connected"), h("push", 5, "Pick their devices"), h("apns", 180, "Deliver the push")] },
      { name: "Send a photo", method: "PUT", path: "presigned URL", hops: [h("client", 0, "Pick a photo"), h("fn", 5, "Issue a presigned URL"), h("media", 350, "Upload direct to S3")] },
    ],
    failure: { node: "fanout", title: "Pub/sub node fails", effect: "Messages are still saved; clients reconnect and fetch anything newer than their last ID.", hops: [h("client", 0, "Reconnect"), h("ws", 6, "New connection"), h("fn", 4, "Since last message ID"), h("db", 10, "Fetch the gap")] },
    tradeoffs: ["Partition by conversation: fast reads, but cross-chat search needs another index", "At-least-once delivery, so clients dedupe by message ID", "Presigned uploads keep big files off the API"],
    cost: "~$200/mo at 1M messages/day",
    breaksFirst: "Very large group chats: fan-out per message grows with members, so batch it.",
  },
  {
    id: "video",
    keywords: ["video", "youtube", "upload", "transcod", "tiktok", "netflix", "media", "photo", "image", "stream "],
    title: "Video upload and playback",
    summary: "Uploads go straight to storage, a queue drives transcoding into several qualities, and playback is served from the CDN.",
    nodes: [n("client", "App", "client"), n("api", "API", "gateway"), n("fn", "Upload service", "compute"), n("raw", "S3 uploads", "storage"), n("queue", "SQS", "queue"), n("tx", "MediaConvert", "worker"), n("out", "S3 renditions", "storage"), n("db", "PostgreSQL", "db"), n("cdn", "CloudFront", "cdn")],
    flows: [
      { name: "Upload", method: "PUT", path: "presigned URL", hops: [h("client", 0, "Choose a video"), h("api", 6, "Auth"), h("fn", 5, "Issue a presigned URL"), h("raw", 4000, "Multipart upload")] },
      { name: "Transcode", method: "EVENT", path: "object.created", async: true, hops: [h("raw", 1, "Upload finished"), h("queue", 8, "Job queued"), h("tx", 9000, "Encode 1080p, 720p, 480p"), h("out", 30, "Store HLS segments"), h("db", 10, "Mark as ready")] },
      { name: "Watch", method: "GET", path: "/v/:id.m3u8", hops: [h("client", 0, "Press play"), h("cdn", 12, "Segments from the edge"), h("out", 40, "First request only")] },
    ],
    failure: { node: "tx", title: "Transcoder backs up", effect: "Uploads still succeed; videos show 'processing' longer while the queue drains.", hops: [h("raw", 1, "Upload finished"), h("queue", 8, "Waits its turn"), h("db", 10, "Status: processing")] },
    tradeoffs: ["Presigned uploads bypass the API, so the API never handles gigabytes", "Managed transcoding costs more per minute than self-hosted ffmpeg, with no ops", "HLS segments cache perfectly at the CDN"],
    cost: "~$400/mo at 1,000 hours uploaded, CDN egress extra",
    breaksFirst: "CDN egress cost, long before any server is busy.",
  },
  {
    id: "rag",
    keywords: ["ai", "gpt", "llm", "assistant", "lawyer", "legal", "rag", "docs", "document", "chatbot", "copilot", "knowledge", "pdf"],
    title: "AI assistant over your documents",
    summary: "Questions are answered from retrieved passages, not memory: embed the question, search a vector index, then have the model answer with citations.",
    nodes: [n("client", "Web app", "client"), n("api", "API Gateway", "gateway"), n("orch", "Orchestrator", "compute"), n("cache", "Answer cache", "cache"), n("vec", "Vector index", "search"), n("llm", "LLM", "llm"), n("docs", "Document store", "storage"), n("ingest", "Ingest pipeline", "worker")],
    flows: [
      { name: "Ask a question", method: "POST", path: "/ask", hops: [h("client", 0, "Type a question"), h("api", 6, "Auth and quota"), h("orch", 40, "Embed the question"), h("vec", 35, "Top 8 passages"), h("llm", 2200, "Answer with citations")] },
      { name: "Add a document", method: "EVENT", path: "doc.uploaded", async: true, hops: [h("docs", 1, "New PDF lands"), h("ingest", 3000, "Parse, chunk, embed"), h("vec", 40, "Upsert vectors")] },
    ],
    failure: { node: "llm", title: "The model is unavailable", effect: "The assistant returns the matching passages with links instead of a written answer.", hops: [h("client", 0, "Type a question"), h("api", 6, "Auth and quota"), h("orch", 40, "Embed the question"), h("vec", 35, "Top 8 passages")] },
    tradeoffs: ["Retrieval keeps answers grounded and citable, but quality depends on chunking", "Caching common questions cuts model cost sharply", "Per-tenant indexes isolate data at the cost of more indexes"],
    cost: "~$500/mo at 50k questions, mostly model tokens",
    breaksFirst: "Model rate limits and token cost, well before the database.",
  },
  {
    id: "shop",
    keywords: ["shop", "store", "ecommerce", "e-commerce", "checkout", "cart", "order", "amazon", "inventory", "sell"],
    title: "Online store checkout",
    summary: "Stock is reserved briefly while the customer pays; confirmation emails and fulfilment hang off an event, not the checkout request.",
    nodes: [n("client", "Browser", "client"), n("cdn", "CDN", "cdn"), n("api", "API", "gateway"), n("orders", "Order service", "compute"), n("inv", "Stock reservations", "cache"), n("db", "PostgreSQL", "db"), n("pay", "Stripe", "external"), n("bus", "Event bus", "pubsub"), n("email", "Email worker", "worker")],
    flows: [
      { name: "Check out", method: "POST", path: "/checkout", hops: [h("client", 0, "Press Pay"), h("api", 6, "Auth"), h("orders", 5, "Price the cart"), h("inv", 3, "Hold stock for 10 min"), h("pay", 600, "Charge the card"), h("db", 15, "Write the order")] },
      { name: "After the order", method: "EVENT", path: "order.paid", async: true, hops: [h("db", 2, "Order committed"), h("bus", 10, "Publish order.paid"), h("email", 250, "Send the receipt")] },
      { name: "Browse", method: "GET", path: "/products", hops: [h("client", 0, "Open the shop"), h("cdn", 15, "Cached product pages")] },
    ],
    failure: { node: "pay", title: "Payment provider is slow", effect: "The stock hold expires on its own, so nothing is oversold; the customer is asked to retry.", hops: [h("client", 0, "Press Pay"), h("api", 6, "Auth"), h("orders", 5, "Price the cart"), h("inv", 3, "Hold expires in 10 min")] },
    tradeoffs: ["Short-lived holds avoid overselling without locking rows", "Idempotency key on checkout so a double click can't charge twice", "Static product pages on the CDN take most traffic off the API"],
    cost: "~$150/mo at 20k orders/month",
    breaksFirst: "Flash sales: one product's stock becomes a hot key, so queue those checkouts.",
  },
  {
    id: "analytics",
    keywords: ["analytics", "tracking", "metrics", "events", "logs", "iot", "sensor", "telemetry", "dashboard", "clickstream", "monitor"],
    title: "Event analytics pipeline",
    summary: "Events are accepted cheaply at the edge, streamed, aggregated in small batches and stored in a columnar database for fast dashboards.",
    nodes: [n("client", "SDK", "client"), n("edge", "Ingest endpoint", "gateway"), n("stream", "Kinesis", "stream"), n("proc", "Stream processor", "worker"), n("lake", "S3 data lake", "storage"), n("olap", "ClickHouse", "db"), n("dash", "Dashboard API", "compute")],
    flows: [
      { name: "Track an event", method: "POST", path: "/e", async: true, hops: [h("client", 0, "Batch of 50 events"), h("edge", 4, "Validate, 202 Accepted"), h("stream", 20, "Durable buffer"), h("proc", 900, "Enrich and aggregate"), h("olap", 60, "Insert a batch")] },
      { name: "Load a dashboard", method: "GET", path: "/stats", hops: [h("client", 0, "Open dashboard"), h("dash", 5, "Build the query"), h("olap", 120, "Scan a billion rows")] },
      { name: "Archive", method: "EVENT", path: "hourly", async: true, hops: [h("stream", 1, "Hourly flush"), h("lake", 300, "Parquet files")] },
    ],
    failure: { node: "proc", title: "Processor falls behind", effect: "Nothing is lost: the stream keeps 24 hours of events and the processor catches up.", hops: [h("client", 0, "Batch of 50 events"), h("edge", 4, "Still accepted"), h("stream", 20, "Backlog grows")] },
    tradeoffs: ["Accepting with 202 keeps the SDK fast, so dashboards lag by seconds", "Columnar storage makes aggregations fast but single-row updates painful", "Raw events in S3 let you re-process when the logic changes"],
    cost: "~$350/mo at 500M events/month",
    breaksFirst: "Stream shards: each takes about 1,000 events/s, so add shards as traffic grows.",
  },
  {
    id: "generic",
    keywords: [],
    title: "Web app backend",
    summary: "A sensible default: static front end on a CDN, a stateless API, a cache in front of a relational database, and a queue for slow work.",
    nodes: [n("client", "Browser", "client"), n("cdn", "CDN", "cdn"), n("api", "API Gateway", "gateway"), n("svc", "API service", "compute"), n("cache", "Redis", "cache"), n("db", "PostgreSQL", "db"), n("queue", "Queue", "queue"), n("worker", "Worker", "worker")],
    flows: [
      { name: "Read", method: "GET", path: "/items/:id", hops: [h("client", 0, "Open a page"), h("api", 6, "Auth"), h("svc", 4, "Handler"), h("cache", 2, "Cache hit")] },
      { name: "Write", method: "POST", path: "/items", hops: [h("client", 0, "Submit a form"), h("api", 6, "Auth"), h("svc", 5, "Validate"), h("db", 12, "Insert in a transaction")] },
      { name: "Background job", method: "EVENT", path: "item.created", async: true, hops: [h("svc", 1, "Enqueue"), h("queue", 8, "Buffer"), h("worker", 200, "Emails, thumbnails, webhooks")] },
    ],
    failure: { node: "cache", title: "Cache goes down", effect: "Reads hit the database directly; slower, still correct.", hops: [h("client", 0, "Open a page"), h("api", 6, "Auth"), h("svc", 4, "Cache unreachable"), h("db", 25, "Read from PostgreSQL")] },
    tradeoffs: ["Stateless API scales horizontally with no coordination", "Cache-aside is simple but needs invalidation on writes", "Queue keeps slow work off user requests"],
    cost: "~$100/mo at 1M requests/day",
    breaksFirst: "Database connections: add a pooler before adding servers.",
  },
];

// Example chips: instant and free, they open a pre-built design.
export const EXAMPLES = [
  ["a URL shortener", "url"],
  ["Uber for dog walkers", "marketplace"],
  ["SMS when a payment fails", "notify"],
  ["ChatGPT for lawyers", "rag"],
];
