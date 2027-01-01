/**
 * Skill Dictionary & Classifier
 *
 * Categorizes technical skills strictly by meaning using a longest-match-first
 * dictionary across 10 defined technical categories plus `other` for unknown
 * skills preserved verbatim from a resume's Skills section.
 *
 * Never forces concepts (e.g., Query Optimization, API Design, Data Validation)
 * into Databases or Programming Languages, and never silently discards unknown skills.
 */

export const SKILL_CATEGORY_KEYS = [
  'languages',
  'frontend',
  'backend',
  'frameworks',
  'libraries',
  'databases',
  'orm',
  'tools',
  'aiFrameworks',
  'concepts',
  'other',
];

export const TECH_STACK_CATEGORY_KEYS = new Set([
  'languages',
  'frontend',
  'backend',
  'frameworks',
  'libraries',
  'databases',
  'orm',
  'tools',
  'aiFrameworks',
]);

/**
 * Each entry is [canonicalName, ...aliases].
 * Ordered cleanly by semantic category.
 */
const SKILL_DEFINITIONS = {
  languages: [
    ['JavaScript', 'JS', 'ES6', 'ES6+'],
    ['TypeScript', 'TS'],
    ['Python'],
    ['Java'],
    ['C++'],
    ['C#'],
    ['C'],
    ['Go', 'Golang'],
    ['Rust'],
    ['Ruby'],
    ['PHP'],
    ['Swift'],
    ['Kotlin'],
    ['Scala'],
    ['Dart'],
    ['R'],
    ['SQL'],
    ['PL/SQL'],
    ['Bash', 'Shell Scripting'],
    ['Shell'],
    ['PowerShell'],
    ['MATLAB'],
    ['Perl'],
    ['Groovy'],
    ['Objective-C'],
  ],
  frontend: [
    ['HTML5', 'HTML'],
    ['CSS3', 'CSS'],
    ['Tailwind CSS', 'TailwindCSS', 'Tailwind'],
    ['Bootstrap'],
    ['SASS'],
    ['SCSS'],
    ['Less'],
    ['Material UI', 'MUI'],
    ['Chakra UI'],
    ['Shadcn UI', 'shadcn/ui'],
    ['Ant Design'],
    ['Styled Components', 'styled-components'],
    ['Responsive Design', 'Responsive Web Design'],
    ['DOM Manipulation'],
    ['Web Accessibility', 'Accessibility', 'WCAG', 'ARIA'],
    ['Web APIs'],
    ['Chrome Extensions', 'Chrome Extension Manifest V3', 'Manifest V3'],
    ['SVG'],
    ['WebGL'],
    ['JSX'],
  ],
  backend: [
    ['Node.js', 'NodeJS', 'Node'],
    ['REST API', 'REST APIs', 'RESTful API', 'RESTful APIs', 'REST'],
    ['GraphQL'],
    ['gRPC'],
    ['WebSockets', 'WebSocket', 'Socket.IO'],
    ['Server-Sent Events', 'SSE'],
    ['Microservices'],
    ['Webhooks', 'Webhook'],
    ['JWT', 'JSON Web Tokens', 'JSON Web Token'],
    ['OAuth 2.0', 'OAuth2', 'OAuth'],
    ['Session Management'],
    ['Nginx'],
    ['Apache'],
    ['Gunicorn'],
    ['Uvicorn'],
    ['RabbitMQ'],
    ['Apache Kafka', 'Kafka'],
    ['Celery'],
  ],
  frameworks: [
    ['Django REST Framework', 'DRF'],
    ['Django'],
    ['Flask'],
    ['FastAPI'],
    ['React Native'],
    ['React', 'React.js', 'ReactJS'],
    ['Next.js', 'NextJS'],
    ['Angular', 'AngularJS'],
    ['Vue.js', 'VueJS', 'Vue'],
    ['Nuxt.js', 'NuxtJS', 'Nuxt'],
    ['SvelteKit'],
    ['Svelte'],
    ['Express.js', 'ExpressJS', 'Express'],
    ['NestJS'],
    ['Fastify'],
    ['Hono'],
    ['Spring Boot'],
    ['Spring MVC'],
    ['Spring'],
    ['ASP.NET Core', 'ASP.NET'],
    ['.NET Core', '.NET'],
    ['Ruby on Rails', 'Rails'],
    ['Laravel'],
    ['Flutter'],
    ['Expo'],
    ['Electron'],
    ['Streamlit'],
    ['Gradio'],
    ['Gin'],
    ['Fiber'],
  ],
  libraries: [
    ['Redux Toolkit', 'RTK'],
    ['Redux'],
    ['Zustand'],
    ['TanStack Query', 'React Query'],
    ['Axios'],
    ['Lodash'],
    ['NumPy', 'Numpy'],
    ['Pandas'],
    ['SciPy'],
    ['Scikit-learn', 'scikit-learn', 'sklearn'],
    ['TensorFlow'],
    ['PyTorch'],
    ['Keras'],
    ['OpenCV'],
    ['Matplotlib'],
    ['Seaborn'],
    ['Plotly'],
    ['NLTK'],
    ['spaCy'],
    ['Hugging Face', 'HuggingFace'],
    ['Transformers'],
    ['BeautifulSoup', 'Beautiful Soup', 'BS4'],
    ['Requests'],
    ['Pydantic'],
    ['Zod'],
    ['Joi'],
    ['jQuery'],
    ['Chart.js'],
    ['D3.js'],
    ['Recharts'],
    ['PDF.js', 'pdfjs-dist'],
    ['Mammoth.js', 'Mammoth'],
    ['Pillow', 'PIL'],
    ['Tkinter'],
    ['Framer Motion'],
  ],
  databases: [
    ['PostgreSQL', 'Postgres'],
    ['MySQL'],
    ['SQLite'],
    ['MongoDB', 'Mongo'],
    ['Redis'],
    ['MariaDB'],
    ['Oracle Database', 'Oracle DB', 'Oracle'],
    ['SQL Server', 'MS SQL', 'MSSQL', 'Microsoft SQL Server'],
    ['DynamoDB', 'Amazon DynamoDB'],
    ['Cassandra'],
    ['Elasticsearch'],
    ['Cloud Firestore', 'Firestore'],
    ['Firebase'],
    ['Supabase'],
    ['Neon Postgres', 'Neon'],
    ['Neo4j'],
    ['CockroachDB'],
    ['InfluxDB'],
    ['Pinecone'],
    ['ChromaDB', 'Chroma'],
    ['FAISS'],
    ['Qdrant'],
    ['Weaviate'],
  ],
  orm: [
    ['SQLAlchemy'],
    ['Prisma', 'Prisma ORM'],
    ['Mongoose'],
    ['Sequelize'],
    ['TypeORM'],
    ['Drizzle ORM', 'Drizzle'],
    ['Hibernate'],
    ['Entity Framework'],
    ['Django ORM'],
    ['Peewee'],
    ['Knex.js', 'Knex'],
    ['MikroORM'],
    ['Tortoise ORM'],
    ['Beanie'],
    ['SQLModel'],
  ],
  tools: [
    ['GitHub Actions'],
    ['Docker Compose'],
    ['Visual Studio Code', 'VS Code', 'VSCode'],
    ['Google Cloud Platform', 'Google Cloud', 'GCP'],
    ['Git'],
    ['GitHub'],
    ['GitLab'],
    ['Bitbucket'],
    ['Docker'],
    ['Kubernetes', 'K8s'],
    ['AWS', 'Amazon Web Services'],
    ['Microsoft Azure', 'Azure'],
    ['Vercel'],
    ['Netlify'],
    ['Render'],
    ['Railway'],
    ['Heroku'],
    ['Linux'],
    ['Ubuntu'],
    ['Postman'],
    ['Insomnia'],
    ['Swagger'],
    ['OpenAPI'],
    ['Visual Studio'],
    ['PyCharm'],
    ['IntelliJ IDEA', 'IntelliJ'],
    ['Eclipse'],
    ['Jira'],
    ['Trello'],
    ['Figma'],
    ['Notion'],
    ['Webpack'],
    ['Vite'],
    ['Babel'],
    ['ESLint'],
    ['Prettier'],
    ['Jest'],
    ['Vitest'],
    ['Pytest'],
    ['Mocha'],
    ['Cypress'],
    ['Playwright'],
    ['Selenium'],
    ['Jenkins'],
    ['CI/CD'],
    ['Terraform'],
    ['Ansible'],
    ['npm'],
    ['pnpm'],
    ['Yarn'],
    ['pip'],
    ['Poetry'],
    ['Conda'],
    ['Jupyter Notebook', 'Jupyter'],
    ['Google Colab', 'Colab'],
    ['Power BI'],
    ['Tableau'],
    ['Excel'],
    ['Sentry'],
    ['Grafana'],
    ['Prometheus'],
  ],
  aiFrameworks: [
    ['LangChain'],
    ['LangGraph'],
    ['LlamaIndex'],
    ['CrewAI'],
    ['AutoGen'],
    ['Semantic Kernel'],
    ['Haystack'],
    ['DSPy'],
    ['OpenAI API', 'OpenAI SDK'],
    ['Anthropic API', 'Claude API', 'Anthropic SDK'],
    ['Gemini API', 'Google Gemini API'],
    ['Ollama'],
    ['vLLM'],
    ['Model Context Protocol', 'MCP'],
    ['RAG', 'Retrieval-Augmented Generation'],
  ],
  concepts: [
    ['Query Optimization'],
    ['Database Optimization'],
    ['Performance Optimization'],
    ['API Design', 'REST API Design', 'RESTful API Design'],
    ['Data Validation', 'Input Validation', 'Schema Validation'],
    ['Schema Design', 'Database Design', 'Database Schema Design'],
    ['Database Indexing', 'Indexing'],
    ['Database Normalization', 'Normalization'],
    ['Caching', 'Redis Caching'],
    ['ACID', 'ACID Transactions'],
    ['Data Structures & Algorithms', 'Data Structures and Algorithms', 'DSA'],
    ['Data Structures'],
    ['Algorithms'],
    ['Object-Oriented Programming', 'OOP', 'OOPs'],
    ['Functional Programming'],
    ['System Design'],
    ['Distributed Systems'],
    ['Design Patterns'],
    ['MVC', 'MVC Architecture'],
    ['Clean Architecture'],
    ['Event-Driven Architecture'],
    ['Authentication & Authorization', 'Auth'],
    ['Authentication'],
    ['Authorization'],
    ['RBAC', 'Role-Based Access Control'],
    ['Encryption', 'Cryptography'],
    ['Application Security', 'Web Security', 'Security'],
    ['End-to-End Testing', 'E2E Testing'],
    ['Integration Testing'],
    ['Unit Testing'],
    ['Test-Driven Development', 'TDD'],
    ['Automated Testing', 'Software Testing', 'Testing'],
    ['Debugging'],
    ['Error Handling'],
    ['Agile Methodology', 'Agile'],
    ['Scrum'],
    ['Kanban'],
    ['SDLC'],
    ['DevOps'],
    ['MLOps'],
    ['Machine Learning'],
    ['Deep Learning'],
    ['Natural Language Processing', 'NLP'],
    ['Computer Vision'],
    ['Generative AI', 'GenAI'],
    ['Large Language Models', 'LLMs', 'LLM'],
    ['Prompt Engineering'],
    ['Root Cause Analysis'],
    ['Observability'],
    ['Logging'],
    ['Monitoring'],
    ['Concurrency'],
    ['Asynchronous Programming', 'Async Programming'],
    ['Multithreading'],
    ['Pagination'],
    ['Rate Limiting'],
    ['State Management'],
    ['Full-Stack Development', 'Full Stack Development'],
    ['Backend Development'],
    ['Frontend Development'],
    ['Web Development'],
    ['Software Engineering'],
    ['ETL', 'ETL Pipelines'],
    ['Data Modeling'],
    ['Data Analysis', 'Data Analytics'],
    ['Data Visualization'],
    ['Data Engineering'],
    ['Data Science'],
    ['Cloud Computing'],
    ['Serverless'],
    ['Scalability'],
    ['Double-Entry Accounting', 'Accounting'],
    ['Problem Solving'],
    ['SOLID Principles', 'SOLID'],
    ['CRUD', 'CRUD Operations'],
    ['Version Control'],
    ['JSON'],
    ['XML'],
    ['YAML'],
  ],
};

// Phrases containing these words are almost always engineering concepts, not tools/languages/databases.
const CONCEPT_HINT_REGEX =
  /\b(optimization|design|validation|architecture|modeling|indexing|normalization|principles|patterns|methodology|analysis|analytics|visualization|lifecycle|strategy|security|management|testing|debugging|scalability|tuning|documentation|logging|monitoring|troubleshooting|authentication|authorization|engineering|development|processing|programming|computing|transactions|caching|pagination|limiting|accounting)\b/i;

// Single-token entries that require strict case-sensitive standalone matching to avoid false positives.
const STRICT_CASE_ALIASES = new Set(['C', 'R', 'Go', 'JS', 'TS', 'AI', 'ML', 'MCP', 'RAG', 'JWT', 'SQL', 'ORM', 'REST', 'API', 'DSA', 'OOP', 'TDD', 'SSE', 'PIL', 'BS4', 'MUI', 'K8s', 'RTK', 'DRF', 'Node']);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildLookupIndex() {
  const entries = [];
  const exactMap = new Map();

  for (const [category, defs] of Object.entries(SKILL_DEFINITIONS)) {
    for (const def of defs) {
      const canonical = def[0];
      for (const alias of def) {
        const lower = alias.toLowerCase();
        exactMap.set(lower, { canonical, category });
        entries.push({
          alias,
          lower,
          canonical,
          category,
          strictCase: STRICT_CASE_ALIASES.has(alias),
        });
      }
    }
  }

  // Sort longest alias first so specific phrases match before substrings.
  entries.sort((a, b) => b.alias.length - a.alias.length);
  return { entries, exactMap };
}

const { entries: SORTED_SKILL_ENTRIES, exactMap: EXACT_SKILL_MAP } = buildLookupIndex();

/**
 * Create an empty 11-category skills bucket.
 */
export function createEmptySkillBuckets() {
  const buckets = {};
  for (const key of SKILL_CATEGORY_KEYS) {
    buckets[key] = [];
  }
  return buckets;
}

/**
 * Add a skill into a category bucket without duplicates across categories.
 */
function addUnique(buckets, seenGlobal, category, value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return;
  const lower = trimmed.toLowerCase();
  if (seenGlobal.has(lower)) return;
  seenGlobal.add(lower);
  buckets[category].push(trimmed);
}

/**
 * Resolve an unambiguous category hint from a Skills line label.
 * Returns null for compound/ambiguous labels (e.g., "Databases & Optimization" or "Core Skills").
 */
export function resolveUnambiguousLabelCategory(label) {
  const cleaned = String(label || '').trim().toLowerCase();
  if (!cleaned) return null;

  // Reject compound labels containing multiple concepts/categories.
  if (/[&/,]|\band\b/.test(cleaned)) return null;

  if (/^(?:programming\s+)?languages?$/.test(cleaned)) return 'languages';
  if (/^frontend(?:\s+technologies|\s+skills|\s+development)?$/.test(cleaned)) return 'frontend';
  if (/^backend(?:\s+technologies|\s+skills|\s+development)?$/.test(cleaned)) return 'backend';
  if (/^(?:web\s+)?frameworks?$/.test(cleaned)) return 'frameworks';
  if (/^libraries?$/.test(cleaned)) return 'libraries';
  if (/^(?:databases?|db|data\s+stores?)$/.test(cleaned)) return 'databases';
  if (/^(?:orms?|object[- ]relational\s+mappers?)$/.test(cleaned)) return 'orm';
  if (/^(?:developer\s+tools?|dev\s+tools?|tools?|cloud(?:\s+tools)?|devops(?:\s+tools)?|platforms?)$/.test(cleaned)) {
    return 'tools';
  }
  if (/^(?:ai\s+frameworks?|genai\s+frameworks?|llm\s+frameworks?|ai\s*\/?\s*ml\s+frameworks?)$/.test(cleaned)) {
    return 'aiFrameworks';
  }
  if (/^(?:technical\s+concepts?|concepts?|core\s+concepts?|fundamentals?|computer\s+science\s+fundamentals?)$/.test(cleaned)) {
    return 'concepts';
  }

  return null;
}

/**
 * Build a boundary-safe regex for matching a skill alias in free-form text.
 */
function buildAliasRegex(entry) {
  const escaped = escapeRegex(entry.alias);
  const startsWord = /^[a-z0-9]/i.test(entry.alias);
  const endsWord = /[a-z0-9]$/i.test(entry.alias);

  const prefix = startsWord ? '(?<![A-Za-z0-9.#/])' : '';
  const suffix = endsWord ? '(?![A-Za-z0-9+#])' : '(?![A-Za-z0-9])';
  const flags = entry.strictCase ? 'g' : 'gi';
  return new RegExp(`${prefix}${escaped}${suffix}`, flags);
}

/**
 * Check whether an exact skill token matches the dictionary, returning { canonical, category } or null.
 */
export function lookupSkillToken(rawToken) {
  const cleaned = String(rawToken || '').trim().replace(/^[-•*–—\s]+|[,;:.]+$/g, '');
  if (!cleaned) return null;
  const hit = EXACT_SKILL_MAP.get(cleaned.toLowerCase());
  if (hit) return hit;

  // Handle simple trailing qualifiers like "Python 3" or "PostgreSQL 16"
  const strippedVersion = cleaned.replace(/\s+\d+(?:\.\d+)*$/, '').trim();
  if (strippedVersion !== cleaned) {
    const versionHit = EXACT_SKILL_MAP.get(strippedVersion.toLowerCase());
    if (versionHit) return versionHit;
  }

  return null;
}

/**
 * Match all known skills inside a block of text using longest-match-first masking
 * so composite phrases (e.g. "React Native", "SQLAlchemy", "Query Optimization",
 * "GitHub Actions") never falsely trigger shorter overlapping keywords.
 *
 * @param {string} text
 * @param {{ onlyTechStack?: boolean }} [options]
 * @returns {Record<string, string[]>}
 */
export function matchKnownSkillsInText(text, options = {}) {
  const { onlyTechStack = false } = options;
  const buckets = createEmptySkillBuckets();
  const seen = new Set();

  if (!text || typeof text !== 'string') return buckets;

  let working = text;

  for (const entry of SORTED_SKILL_ENTRIES) {
    if (onlyTechStack && !TECH_STACK_CATEGORY_KEYS.has(entry.category)) {
      // Still mask concepts so "API Design" doesn't leave stray tokens behind.
      const conceptRegex = buildAliasRegex(entry);
      if (conceptRegex.test(working)) {
        working = working.replace(conceptRegex, (m) => ' '.repeat(m.length));
      }
      continue;
    }

    const regex = buildAliasRegex(entry);
    let matched = false;
    working = working.replace(regex, (m) => {
      matched = true;
      return ' '.repeat(m.length);
    });

    if (matched) {
      addUnique(buckets, seen, entry.category, entry.canonical);
    }
  }

  return buckets;
}

/**
 * Split a raw skills list string into individual tokens while keeping parenthetical
 * annotations intact (e.g., "Python (NumPy, Pandas)" -> handled safely).
 */
function splitSkillTokens(rawValue) {
  const tokens = [];
  let current = '';
  let parenDepth = 0;

  for (const ch of String(rawValue || '')) {
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;

    if (parenDepth === 0 && /[,;|•·/]/.test(ch)) {
      // Preserve slashes inside well-known tokens like CI/CD, PL/SQL, UI/UX
      if (ch === '/') {
        const recent = current.trim().slice(-3).toLowerCase();
        if (recent === 'ci' || recent === 'pl' || recent === 'ui') {
          current += ch;
          continue;
        }
      }
      const trimmed = current.trim();
      if (trimmed) tokens.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }

  const tail = current.trim();
  if (tail) tokens.push(tail);

  // Expand "Wrapper (Inner1, Inner2)" into separate tokens cleanly.
  const expanded = [];
  for (const token of tokens) {
    const parenMatch = token.match(/^([^()]+?)\s*\(([^()]+)\)$/);
    if (parenMatch) {
      expanded.push(parenMatch[1].trim());
      for (const inner of parenMatch[2].split(/[,;]/)) {
        const cleaned = inner.trim();
        if (cleaned) expanded.push(cleaned);
      }
    } else {
      expanded.push(token);
    }
  }

  return expanded;
}

/**
 * Decide whether an unknown token from a Skills section looks like a valid skill/concept
 * (rather than a stray sentence fragment).
 */
function isPlausibleSkillToken(token) {
  if (!token) return false;
  if (token.length < 2 && token !== 'C' && token !== 'R') return false;
  if (token.length > 42) return false;
  if (/^https?:\/\//i.test(token)) return false;
  if (token.split(/\s+/).length > 5) return false;
  if (/\.$/.test(token)) return false;
  return /[a-zA-Z]/.test(token);
}

/**
 * Classify skills from the dedicated Skills section lines AND discover
 * clearly-known technology mentions across the rest of the resume.
 *
 * Unknown skills listed explicitly inside the Skills section are preserved
 * in `concepts` (if clearly conceptual) or `other` (never forced into
 * `databases` or `languages` and never silently discarded).
 *
 * @param {string[]} skillsLines
 * @param {string} fullText
 * @returns {{ skills: Record<string, string[]>, uncertainTokens: string[] }}
 */
export function extractCategorizedSkills(skillsLines, fullText) {
  const buckets = createEmptySkillBuckets();
  const seen = new Set();
  const uncertainTokens = [];

  // Pass 1: parse explicit tokens from the Skills section first.
  for (const rawLine of skillsLines || []) {
    const cleanedLine = String(rawLine || '').replace(/^[\s•●▪◦‣\-*–—]+/, '').trim();
    if (!cleanedLine) continue;

    let labelHint = null;
    let valuePart = cleanedLine;

    const colonIndex = cleanedLine.indexOf(':');
    if (colonIndex > 0 && colonIndex <= 44) {
      const candidateLabel = cleanedLine.slice(0, colonIndex).trim();
      const afterColon = cleanedLine.slice(colonIndex + 1).trim();
      if (afterColon) {
        labelHint = resolveUnambiguousLabelCategory(candidateLabel);
        valuePart = afterColon;
      }
    }

    const tokens = splitSkillTokens(valuePart);

    for (const rawToken of tokens) {
      const token = rawToken.trim().replace(/^and\s+/i, '').replace(/[.;:]+$/, '').trim();
      if (!isPlausibleSkillToken(token)) continue;

      // 1. Dictionary always wins over any line label!
      //    This guarantees Query Optimization, API Design, Data Validation -> concepts.
      const dictHit = lookupSkillToken(token);
      if (dictHit) {
        addUnique(buckets, seen, dictHit.category, dictHit.canonical);
        continue;
      }

      // 2. Check whether this token contains known dictionary terms (e.g., "React and Redux")
      const nestedMatches = matchKnownSkillsInText(token);
      const nestedFlat = Object.entries(nestedMatches).flatMap(([cat, list]) =>
        list.map((item) => ({ cat, item })),
      );
      if (nestedFlat.length > 0 && token.split(/\s+/).length >= 2 && /\band\b/i.test(token)) {
        for (const { cat, item } of nestedFlat) {
          addUnique(buckets, seen, cat, item);
        }
        continue;
      }

      // 3. Guardrail: phrases expressing concepts go to `concepts`, never databases/languages.
      if (CONCEPT_HINT_REGEX.test(token)) {
        addUnique(buckets, seen, 'concepts', token);
        continue;
      }

      // 4. Only trust unambiguous single-category labels for unknown items.
      if (labelHint) {
        addUnique(buckets, seen, labelHint, token);
      } else {
        // 5. Preserve unknown skills in `other` rather than guessing or discarding.
        addUnique(buckets, seen, 'other', token);
        uncertainTokens.push(token);
      }
    }
  }

  // Pass 2: pick up clearly-known technologies mentioned elsewhere in the resume
  // (Projects / Experience / Summary) without pulling arbitrary prose into `other`.
  const discovered = matchKnownSkillsInText(fullText || '');
  for (const key of SKILL_CATEGORY_KEYS) {
    if (key === 'other') continue;
    for (const item of discovered[key]) {
      addUnique(buckets, seen, key, item);
    }
  }

  return { skills: buckets, uncertainTokens };
}

/**
 * Extract technology stack items (excluding abstract concepts) from a project block.
 */
export function extractProjectTechnologies(text, explicitItems = []) {
  const seen = new Set();
  const result = [];

  const pushUnique = (item) => {
    const cleaned = String(item || '').trim().replace(/[.;:]+$/, '');
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  };

  // Explicit items listed after "Tech Stack:" / "Technologies:" / "|"
  for (const raw of explicitItems) {
    for (const token of splitSkillTokens(raw)) {
      const cleaned = token.trim();
      if (!isPlausibleSkillToken(cleaned)) continue;
      const dictHit = lookupSkillToken(cleaned);
      if (dictHit) {
        if (TECH_STACK_CATEGORY_KEYS.has(dictHit.category)) {
          pushUnique(dictHit.canonical);
        }
      } else if (!CONCEPT_HINT_REGEX.test(cleaned) && cleaned.split(/\s+/).length <= 3) {
        pushUnique(cleaned);
      }
    }
  }

  // Known technologies mentioned anywhere in the project text
  const matched = matchKnownSkillsInText(text, { onlyTechStack: true });
  for (const key of Object.keys(matched)) {
    if (!TECH_STACK_CATEGORY_KEYS.has(key)) continue;
    for (const item of matched[key]) {
      pushUnique(item);
    }
  }

  return result;
}
