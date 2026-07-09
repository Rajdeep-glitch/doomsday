-- ═══════════════════════════════════════════════════════════════
-- Meow Platform — Development Seed Data
-- Inserts: core technology definitions + one dev API key
-- ═══════════════════════════════════════════════════════════════

-- ── Dev API Key ────────────────────────────────────────────────
INSERT INTO api_keys (key, name) VALUES
  ('meow-dev-key-local-2024', 'Local Development Key')
ON CONFLICT (key) DO NOTHING;

-- ── ATS Technologies ───────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Greenhouse',  'ATS', '["greenhouse.io","boards.greenhouse.io","Greenhouse ATS"]'),
  ('Lever',       'ATS', '["lever.co","jobs.lever.co","Lever ATS"]'),
  ('Ashby',       'ATS', '["ashbyhq.com","jobs.ashbyhq.com","Ashby HQ"]'),
  ('Workable',    'ATS', '["workable.com","apply.workable.com","Workable ATS"]'),
  ('Teamtailor',  'ATS', '["teamtailor.com","career.teamtailor.com"]'),
  ('Personio',    'ATS', '["personio.com","personio.de","Personio"]'),
  ('SmartRecruiters', 'ATS', '["smartrecruiters.com","SmartRecruiters"]'),
  ('BambooHR',    'ATS', '["bamboohr.com","BambooHR"]'),
  ('Workday',     'ATS', '["myworkdayjobs.com","workday.com","Workday ATS"]'),
  ('iCIMS',       'ATS', '["icims.com","iCIMS"]'),
  ('Jobvite',     'ATS', '["jobvite.com","Jobvite"]'),
  ('JazzHR',      'ATS', '["jazzhr.com","JazzHR"]'),
  ('Recruitee',   'ATS', '["recruitee.com","Recruitee"]')
ON CONFLICT (name) DO NOTHING;

-- ── Cloud & Infrastructure ─────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('AWS',           'Cloud',    '["Amazon Web Services","AWS","amazon web","EC2","S3","EKS","ECS","Lambda","CloudFront","RDS","DynamoDB","SQS","SNS","Cognito","Bedrock"]'),
  ('Google Cloud',  'Cloud',    '["Google Cloud","GCP","GKE","BigQuery","Cloud Run","Vertex AI","Firebase"]'),
  ('Azure',         'Cloud',    '["Microsoft Azure","Azure","Azure DevOps","Azure Kubernetes","AKS","Cosmos DB"]'),
  ('Cloudflare',    'Cloud',    '["Cloudflare","Cloudflare Workers","Cloudflare Pages","Cloudflare R2"]'),
  ('Vercel',        'Cloud',    '["Vercel","vercel.com"]'),
  ('Fly.io',        'Cloud',    '["Fly.io","fly.io"]'),
  ('Railway',       'Cloud',    '["Railway","railway.app"]'),
  ('Render',        'Cloud',    '["Render","render.com"]'),
  ('Heroku',        'Cloud',    '["Heroku","heroku.com"]'),
  ('DigitalOcean',  'Cloud',    '["DigitalOcean","digital ocean","App Platform"]'),
  ('Kubernetes',    'DevOps',   '["Kubernetes","kubectl","Helm","k8s","EKS","GKE","AKS","pod","cluster"]'),
  ('Docker',        'DevOps',   '["Docker","Dockerfile","docker-compose","containerization"]'),
  ('Terraform',     'DevOps',   '["Terraform","Terragrunt","IaC","infrastructure as code"]')
ON CONFLICT (name) DO NOTHING;

-- ── Databases ─────────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('PostgreSQL',  'Database', '["PostgreSQL","Postgres","psql","pg","Neon","Supabase","PlanetScale","CockroachDB","pg_","pgvector"]'),
  ('MySQL',       'Database', '["MySQL","MariaDB","Aurora MySQL","mysql"]'),
  ('MongoDB',     'Database', '["MongoDB","Mongoose","Atlas","mongo"]'),
  ('Redis',       'Database', '["Redis","Upstash","redis-py","ioredis","Redis Cluster","Redis Sentinel"]'),
  ('Elasticsearch','Database',  '["Elasticsearch","Opensearch","elastic","kibana"]'),
  ('Snowflake',   'Database', '["Snowflake","snowflake-connector","snowflake.com"]'),
  ('BigQuery',    'Database', '["BigQuery","bigquery","bq"]'),
  ('DynamoDB',    'Database', '["DynamoDB","dynamodb"]'),
  ('Cassandra',   'Database', '["Cassandra","DataStax","cassandra"]'),
  ('ClickHouse',  'Database', '["ClickHouse","clickhouse","clickhouse-driver"]'),
  ('Supabase',    'Database', '["Supabase","supabase.com","supabase-js"]'),
  ('PlanetScale', 'Database', '["PlanetScale","planetscale.com"]'),
  ('Neon',        'Database', '["Neon Database","neon.tech","neondb"]')
ON CONFLICT (name) DO NOTHING;

-- ── Languages & Frameworks ─────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Python',      'Language', '["Python","Django","FastAPI","Flask","SQLAlchemy","Pydantic","asyncio","pip","Poetry","pyproject.toml"]'),
  ('Go',          'Language', '["Golang","Go lang","go.mod","goroutine"]'),
  ('Rust',        'Language', '["Rust","cargo.toml","Tokio","axum"]'),
  ('TypeScript',  'Language', '["TypeScript","tsconfig","tsx","ts-node"]'),
  ('Java',        'Language', '["Java","Spring Boot","Maven","Gradle","JVM","Kotlin"]'),
  ('Scala',       'Language', '["Scala","Akka","sbt","Play Framework"]'),
  ('Elixir',      'Language', '["Elixir","Phoenix Framework","LiveView","Mix","OTP"]'),
  ('React',       'Frontend', '["React","ReactJS","Next.js","Remix","Gatsby","React Native","JSX","useState","useEffect"]'),
  ('Vue',         'Frontend', '["Vue.js","Nuxt","Vuetify","Vue 3","Composition API"]'),
  ('Angular',     'Frontend', '["Angular","NgRx","Angular CLI","TypeScript Angular"]'),
  ('Svelte',      'Frontend', '["Svelte","SvelteKit","Svelte Store"]')
ON CONFLICT (name) DO NOTHING;

-- ── AI / ML ────────────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('OpenAI',        'AI/ML', '["OpenAI","GPT-4","GPT-3","ChatGPT","Whisper","DALL-E","OpenAI API","openai-python"]'),
  ('LangChain',     'AI/ML', '["LangChain","LangGraph","langchain","LLMChain","RAG pipeline"]'),
  ('Hugging Face',  'AI/ML', '["Hugging Face","transformers","huggingface","diffusers","datasets"]'),
  ('PyTorch',       'AI/ML', '["PyTorch","torch","CUDA","torchvision","torchaudio"]'),
  ('TensorFlow',    'AI/ML', '["TensorFlow","Keras","TF","tf.keras"]'),
  ('Anthropic',     'AI/ML', '["Anthropic","Claude","claude-3","claude-2"]'),
  ('Mistral',       'AI/ML', '["Mistral AI","Mistral","mistral-7b","mixtral"]'),
  ('Pinecone',      'AI/ML', '["Pinecone","vector database","pinecone.io"]'),
  ('Weaviate',      'AI/ML', '["Weaviate","weaviate.io","vector search"]'),
  ('Llama',         'AI/ML', '["LLaMA","Meta AI","Llama 2","Llama 3","llama.cpp","Ollama"]')
ON CONFLICT (name) DO NOTHING;

-- ── Payments ───────────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Stripe',      'Payments', '["Stripe","stripe.com","stripe-python","stripe-js","Stripe Checkout","Stripe Connect","payment intent"]'),
  ('PayPal',      'Payments', '["PayPal","Braintree","paypal.com"]'),
  ('Adyen',       'Payments', '["Adyen","adyen.com"]'),
  ('Paddle',      'Payments', '["Paddle","paddle.com","PaddleSDK"]'),
  ('Recurly',     'Payments', '["Recurly","recurly.com"]')
ON CONFLICT (name) DO NOTHING;

-- ── Observability ─────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Datadog',     'Observability', '["Datadog","datadog-agent","ddtrace","DD_API_KEY","datadoghq.com"]'),
  ('Sentry',      'Observability', '["Sentry","sentry.io","sentry-sdk","@sentry/","DSN sentry","SENTRY_DSN"]'),
  ('Grafana',     'Observability', '["Grafana","Loki","Prometheus","Tempo","grafana.com"]'),
  ('New Relic',   'Observability', '["New Relic","newrelic","newrelic.com","NR_LICENSE"]'),
  ('Datadog',     'Observability', '["Datadog","datadoghq.com","ddtrace"]')
ON CONFLICT (name) DO NOTHING;

-- ── Communication ─────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Slack',       'Communication', '["Slack","slack-sdk","Slack Bolt","slack.com","SLACK_TOKEN","Slack API"]'),
  ('Twilio',      'Communication', '["Twilio","twilio.com","twilio-python","SMS","WhatsApp Business","TWILIO_"]'),
  ('SendGrid',    'Communication', '["SendGrid","sendgrid.com","@sendgrid/","SENDGRID_API"]'),
  ('Mailchimp',   'Communication', '["Mailchimp","mailchimp.com","Mandrill"]'),
  ('Intercom',    'Communication', '["Intercom","intercom.com","intercomSettings"]'),
  ('Zendesk',     'Communication', '["Zendesk","zendesk.com","Zendesk SDK"]')
ON CONFLICT (name) DO NOTHING;

-- ── Auth ───────────────────────────────────────────────────────
INSERT INTO technologies (name, category, keywords) VALUES
  ('Auth0',       'Auth', '["Auth0","auth0.com","@auth0/","AUTH0_DOMAIN","AUTH0_CLIENT"]'),
  ('Okta',        'Auth', '["Okta","okta.com","OKTA_DOMAIN","Okta SAML"]'),
  ('Clerk',       'Auth', '["Clerk","clerk.com","@clerk/","CLERK_SECRET"]'),
  ('Firebase',    'Auth', '["Firebase","Firebase Auth","firebaseapp.com","FIREBASE_"]')
ON CONFLICT (name) DO NOTHING;
