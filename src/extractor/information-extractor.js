/**
 * Rule-based Resume Information Extractor
 *
 * Uses local JavaScript text processing and pattern matching to convert
 * raw resume text + embedded hyperlinks into the structured ApplyMate
 * profile format. Leaves uncertain fields blank instead of inventing values.
 * Never logs resume contents.
 */

import { createEmptyProfile, normalizeProfile } from '../storage/profile.js';

const SECTION_PATTERNS = [
  {
    key: 'summary',
    regex: /^(professional\s+)?(summary|profile|objective|about(\s+me)?|career\s+objective)$/i,
  },
  {
    key: 'education',
    regex: /^(education|academic(\s+background|\s+qualifications)?|qualifications|academics)$/i,
  },
  {
    key: 'skills',
    regex: /^(technical\s+skills|skills(\s*&\s*(tools|technologies|interests))?|core\s+(competencies|skills)|technologies|tech\s+stack|key\s+skills)$/i,
  },
  {
    key: 'experience',
    regex: /^((work|professional|relevant|industry)\s+)?(experience|employment(\s+history)?|internships?)$/i,
  },
  {
    key: 'projects',
    regex: /^((personal|academic|key|selected|notable|major|software)\s+)?projects?(\s*&\s*research)?$/i,
  },
  {
    key: 'certifications',
    regex: /^(certifications?|licenses?(\s*&\s*certifications?)?|certificates?|courses?(\s*&\s*certifications?)?|training)$/i,
  },
  {
    key: 'achievements',
    regex: /^(achievements?|awards?(\s*&\s*honors?)?|honors?(\s*&\s*awards?)?|publications?|extracurricular(\s+activities)?|activities|languages|references|interests)$/i,
  },
];

const SKILL_DICTIONARY = {
  languages: [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'C', 'Go', 'Golang',
    'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R', 'SQL', 'HTML', 'HTML5',
    'CSS', 'CSS3', 'SASS', 'SCSS', 'Bash', 'Shell', 'Dart', 'MATLAB', 'Perl',
  ],
  frameworks: [
    'React', 'React.js', 'Next.js', 'Angular', 'Vue', 'Vue.js', 'Nuxt.js', 'Svelte',
    'Node.js', 'Express', 'Express.js', 'NestJS', 'Fastify', 'Django', 'Flask',
    'FastAPI', 'Spring Boot', 'Spring', 'ASP.NET', '.NET', 'Ruby on Rails', 'Laravel',
    'Tailwind CSS', 'Bootstrap', 'Flutter', 'React Native', 'Expo', 'GraphQL',
  ],
  libraries: [
    'Redux', 'Zustand', 'React Query', 'TanStack Query', 'NumPy', 'Pandas',
    'Scikit-learn', 'TensorFlow', 'PyTorch', 'Keras', 'OpenCV', 'Matplotlib',
    'Seaborn', 'jQuery', 'Lodash', 'Axios', 'Chart.js', 'D3.js', 'Prisma',
    'Mongoose', 'SQLAlchemy', 'Hibernate', 'PDF.js', 'Mammoth.js', 'LangChain',
  ],
  databases: [
    'PostgreSQL', 'Postgres', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Firebase',
    'Firestore', 'Supabase', 'DynamoDB', 'Oracle', 'SQL Server', 'MS SQL',
    'Cassandra', 'Elasticsearch', 'MariaDB', 'Neo4j', 'Neon',
  ],
  tools: [
    'Git', 'GitHub', 'GitLab', 'Bitbucket', 'Docker', 'Kubernetes', 'AWS',
    'Azure', 'GCP', 'Google Cloud', 'Vercel', 'Netlify', 'Heroku', 'Linux',
    'Postman', 'VS Code', 'Visual Studio', 'IntelliJ', 'Jira', 'Figma', 'Notion',
    'Webpack', 'Vite', 'Babel', 'ESLint', 'Jest', 'Vitest', 'Cypress', 'Playwright',
    'Selenium', 'Jenkins', 'GitHub Actions', 'CI/CD', 'Terraform', 'Nginx', 'npm',
  ],
  other: [
    'REST API', 'RESTful APIs', 'Microservices', 'WebSockets', 'OAuth', 'JWT',
    'Agile', 'Scrum', 'Machine Learning', 'Deep Learning', 'NLP', 'Data Structures',
    'Algorithms', 'OOP', 'System Design', 'Unit Testing', 'Responsive Design',
    'Chrome Extensions', 'DOM Manipulation', 'JSON', 'XML', 'YAML',
  ],
};

const KNOWN_ISSUERS = [
  'Amazon Web Services', 'AWS', 'Google Cloud', 'Google', 'Microsoft', 'Coursera',
  'Udemy', 'edX', 'Meta', 'Oracle', 'Cisco', 'IBM', 'NPTEL', 'HackerRank',
  'freeCodeCamp', 'LinkedIn Learning', 'DeepLearning.AI', 'Databricks', 'HashiCorp',
  'CompTIA', 'Salesforce', 'Stanford Online', 'MongoDB University', 'Udacity',
];

const DEGREE_REGEX =
  /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc\.?|b\.?\s?a\.?|b\.?\s?s\.?|bca|bba|b\.?\s?com|m\.?\s?tech|m\.?\s?e\.?|m\.?\s?sc\.?|m\.?\s?a\.?|m\.?\s?s\.?|mca|mba|ph\.?\s?d\.?|doctorate|bachelor(?:'s)?(?:\s+of\s+[a-z &]+)?|master(?:'s)?(?:\s+of\s+[a-z &]+)?|associate(?:'s)?(?:\s+of\s+[a-z &]+)?|diploma(?:\s+in\s+[a-z &]+)?)\b/i;

const INSTITUTION_REGEX =
  /\b(university|institute|college|school|academy|polytechnic|iit|nit|iiit|bits|mit|stanford)\b/i;

const SCORE_REGEX =
  /\b(?:cgpa|gpa|sgpa|cpi|score|grade)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?(?:\s*\/\s*(?:10|4(?:\.0)?|5(?:\.0)?|100))?)\b|\b(\d{2}(?:\.\d{1,2})?\s*%)\b/i;

const MONTH_NAME = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const DATE_RANGE_REGEX = new RegExp(
  `\\b(?:${MONTH_NAME}\\.?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(?:${MONTH_NAME}\\.?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|(?:19|20)\\d{2}|present|current|ongoing|now|till\\s+date)\\b`,
  'i',
);

const SINGLE_YEAR_REGEX = /\b(19|20)\d{2}\b/g;

const BULLET_PREFIX_REGEX = /^[\s•●▪◦‣\-*–—]+/;

const ACHIEVEMENT_CUE_REGEX =
  /\b(increased|reduced|improved|boosted|decreased|saved|achieved|delivered|scaled|accelerated|optimized|cut|grew|generated|won|awarded|ranked|top\s+\d+|led\s+\d+)\b|\d+\s*%|\$\s*\d+|\b\d+x\b/i;

const JOB_TITLE_CUE_REGEX =
  /\b(engineer|developer|intern|analyst|architect|manager|lead|consultant|designer|scientist|researcher|specialist|administrator|associate|coordinator|assistant|programmer|fellow|trainee|founder|co-founder|cto|ceo)\b/i;

const EXCLUDED_PORTFOLIO_HOSTS = [
  'linkedin.com',
  'github.com',
  'gitlab.com',
  'bitbucket.org',
  'mailto:',
  'google.com',
  'docs.google.com',
  'drive.google.com',
  'coursera.org',
  'udemy.com',
  'credly.com',
  'youtube.com',
  'youtu.be',
  'twitter.com',
  'x.com',
  'instagram.com',
  'facebook.com',
  'medium.com',
  'stackoverflow.com',
  'npmjs.com',
  'w3.org',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanLine(line) {
  return String(line || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function isBulletLine(line) {
  return /^[\s]*(?:[•●▪◦‣]|\*|\-|–|—)\s+/.test(line);
}

function stripBullet(line) {
  return line.replace(BULLET_PREFIX_REGEX, '').trim();
}

function dedupeStrings(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const trimmed = cleanLine(item);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function normalizeUrl(rawUrl) {
  if (!rawUrl) return '';
  let url = rawUrl.trim().replace(/[),.;:]+$/, '');
  if (/^mailto:/i.test(url)) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  try {
    const parsed = new URL(url);
    return parsed.href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

function extractUrlsFromText(text) {
  const urlRegex = /(?:https?:\/\/|www\.)[^\s<>()"']+|(?:linkedin\.com\/in\/|github\.com\/)[a-zA-Z0-9._\-/]+/gi;
  const matches = text.match(urlRegex) || [];
  return dedupeStrings(matches.map(normalizeUrl).filter(Boolean));
}

function detectSectionHeading(rawLine) {
  const line = cleanLine(rawLine).replace(/[:\-–—_]+$/, '').trim();
  if (!line || line.length > 48 || /\.$/.test(line)) return null;
  if (isBulletLine(rawLine)) return null;

  for (const section of SECTION_PATTERNS) {
    if (section.regex.test(line)) {
      return section.key;
    }
  }
  return null;
}

/**
 * Split raw text lines into a header block and section buckets.
 */
function splitIntoSections(rawText) {
  const rawLines = rawText.replace(/\r\n/g, '\n').split('\n');
  const sections = {
    header: [],
    summary: [],
    education: [],
    skills: [],
    experience: [],
    projects: [],
    certifications: [],
    achievements: [],
  };

  let currentSection = 'header';

  for (const rawLine of rawLines) {
    const cleaned = cleanLine(rawLine);
    if (!cleaned) continue;

    const headingKey = detectSectionHeading(rawLine);
    if (headingKey) {
      currentSection = headingKey;
      continue;
    }

    // Handle inline "Skills: Python, React, ..." style lines at top level
    const inlineSectionMatch = cleaned.match(/^(technical\s+skills|skills|certifications?|education)\s*:\s*(.+)$/i);
    if (inlineSectionMatch && cleaned.length < 180) {
      const keyWord = inlineSectionMatch[1].toLowerCase();
      if (keyWord.includes('skill')) {
        sections.skills.push(cleaned);
        continue;
      }
      if (keyWord.includes('cert')) {
        sections.certifications.push(inlineSectionMatch[2].trim());
        continue;
      }
    }

    sections[currentSection].push(isBulletLine(rawLine) ? `• ${stripBullet(rawLine)}` : cleaned);
  }

  return sections;
}

function formatNameCasing(name) {
  if (name === name.toUpperCase() && /[A-Z]{2,}/.test(name)) {
    return name
      .toLowerCase()
      .split(' ')
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
      .join(' ');
  }
  return name;
}

function extractFullName(headerLines) {
  const linesToCheck = headerLines.slice(0, 6);

  for (const line of linesToCheck) {
    if (/@|http|www\.|linkedin\.com|github\.com/i.test(line)) continue;
    if (/\d/.test(line)) continue;
    if (detectSectionHeading(line)) continue;

    // Split off inline location/role separators if present
    const candidate = cleanLine(line.split(/[|•·]/)[0]);
    if (!candidate || candidate.length < 3 || candidate.length > 50) continue;

    const words = candidate.split(' ').filter(Boolean);
    if (words.length < 1 || words.length > 4) continue;
    if (words.every((w) => /^[A-Za-z][A-Za-z'.-]*$/.test(w))) {
      // Avoid matching single generic labels or job titles
      if (words.length === 1 && candidate.length < 4) continue;
      if (JOB_TITLE_CUE_REGEX.test(candidate)) continue;
      if (/^(resume|curriculum vitae|cv)$/i.test(candidate)) continue;
      return formatNameCasing(candidate);
    }
  }

  return '';
}

function extractEmail(text) {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].trim() : '';
}

function extractPhone(text) {
  // Match common international and local phone formats
  const candidates = text.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,5})?|\+\d{10,14}|\b\d{10}\b/g) || [];

  for (const raw of candidates) {
    const candidate = raw.trim();
    const digits = candidate.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    // Skip year ranges like "2020-2024" or strings made of two years
    if (/^(19|20)\d{2}(19|20)\d{2}$/.test(digits)) continue;
    return candidate;
  }

  return '';
}

function extractLocation(headerLines) {
  for (const line of headerLines.slice(0, 8)) {
    const explicit = line.match(/(?:location|address|city|based\s+in)\s*[:\-]\s*([^|•·]+)/i);
    if (explicit) {
      return cleanLine(explicit[1]);
    }

    // Split contact bars like "Bengaluru, India | email@x.com | +91..."
    const parts = line.split(/[|•·]/).map(cleanLine);
    for (const part of parts) {
      if (!part || part.length > 48) continue;
      if (/@|http|www\.|linkedin|github/i.test(part)) continue;
      if (/\d{4,}/.test(part)) continue;
      if (JOB_TITLE_CUE_REGEX.test(part)) continue;
      if (DEGREE_REGEX.test(part)) continue;

      // Match "City, State" or "City, Country" or "City, ST 12345"
      if (/^[A-Za-z][A-Za-z .'-]{1,28},\s*[A-Za-z][A-Za-z .'-]{1,24}(?:\s+\d{5,6})?$/.test(part)) {
        return part;
      }
    }
  }
  return '';
}

function extractLinks(allText, embeddedLinks = [], projectSectionText = '') {
  const textUrls = extractUrlsFromText(allText);
  const embeddedUrls = dedupeStrings(embeddedLinks.map(normalizeUrl).filter(Boolean));
  const projectUrls = new Set(extractUrlsFromText(projectSectionText).map((u) => u.toLowerCase()));
  const allUrls = dedupeStrings([...embeddedUrls, ...textUrls]);

  let linkedinUrl = '';
  let githubUrl = '';
  let portfolioUrl = '';

  for (const url of allUrls) {
    const lower = url.toLowerCase();
    if (!linkedinUrl && lower.includes('linkedin.com/in/')) {
      linkedinUrl = url;
      continue;
    }
    if (!githubUrl && /^https?:\/\/(www\.)?github\.com\/[a-z0-9-]+$/i.test(url)) {
      githubUrl = url;
      continue;
    }
  }

  // Fallback for linkedin / github links if slightly unusual format
  if (!linkedinUrl) {
    linkedinUrl = allUrls.find((u) => u.toLowerCase().includes('linkedin.com')) || '';
  }
  if (!githubUrl) {
    const profileCandidate = allUrls.find(
      (u) =>
        /^https?:\/\/(www\.)?github\.com\/[a-z0-9-]+(\/)?$/i.test(u) ||
        (u.toLowerCase().includes('github.com/') && !projectUrls.has(u.toLowerCase())),
    );
    githubUrl = profileCandidate || '';
  }

  // Pick a portfolio URL excluding social/repo/project links
  for (const url of allUrls) {
    const lower = url.toLowerCase();
    if (url === linkedinUrl || url === githubUrl) continue;
    if (EXCLUDED_PORTFOLIO_HOSTS.some((host) => lower.includes(host))) continue;
    if (projectUrls.has(lower)) continue;
    portfolioUrl = url;
    break;
  }

  return { linkedinUrl, githubUrl, portfolioUrl, allUrls };
}

function matchSkillsFromText(text) {
  const matched = {
    languages: [],
    frameworks: [],
    libraries: [],
    databases: [],
    tools: [],
    other: [],
  };

  for (const [category, keywords] of Object.entries(SKILL_DICTIONARY)) {
    for (const keyword of keywords) {
      const escaped = escapeRegex(keyword);
      // Use non-alphanumeric boundaries so C++, C#, .NET, Node.js match accurately
      const prefix = /^[a-z0-9]/i.test(keyword) ? '(?<![a-z0-9])' : '';
      const suffix = /[a-z0-9]$/i.test(keyword) ? '(?![a-z0-9+#])' : '';
      const regex = new RegExp(`${prefix}${escaped}${suffix}`, 'i');
      if (regex.test(text)) {
        matched[category].push(keyword);
      }
    }
  }

  // Normalize overlapping matches (e.g., avoid reporting both "C" and "C++"/"C#" only if standalone C absent)
  if (matched.languages.includes('C') && !/(?<![a-z0-9.#/])C(?![a-z0-9+#.])/g.test(text)) {
    matched.languages = matched.languages.filter((s) => s !== 'C');
  }
  if (matched.languages.includes('R') && !/(?:^|[,;|:/(\s])R(?=[,;|:/)\s]|$)/.test(text)) {
    matched.languages = matched.languages.filter((s) => s !== 'R');
  }
  // Avoid duplicate React/React.js or Node/Postgres aliases
  if (matched.frameworks.includes('React.js') && matched.frameworks.includes('React')) {
    matched.frameworks = matched.frameworks.filter((s) => s !== 'React.js');
  }
  if (matched.frameworks.includes('Vue.js') && matched.frameworks.includes('Vue')) {
    matched.frameworks = matched.frameworks.filter((s) => s !== 'Vue.js');
  }
  if (matched.frameworks.includes('Express.js') && matched.frameworks.includes('Express')) {
    matched.frameworks = matched.frameworks.filter((s) => s !== 'Express.js');
  }
  if (matched.databases.includes('PostgreSQL') && matched.databases.includes('Postgres')) {
    matched.databases = matched.databases.filter((s) => s !== 'Postgres');
  }

  return matched;
}

function mapSkillCategoryLabel(label) {
  const lower = label.toLowerCase();
  if (/language/.test(lower)) return 'languages';
  if (/framework/.test(lower)) return 'frameworks';
  if (/librar/.test(lower)) return 'libraries';
  if (/database|db|storage/.test(lower)) return 'databases';
  if (/tool|cloud|devops|platform|vcs/.test(lower)) return 'tools';
  return 'other';
}

function extractSkills(skillsLines, fullText) {
  const skillsText = skillsLines.join('\n');
  // Match known skills from the dedicated skills section first, then fill from full resume
  const fromSkillsSection = matchSkillsFromText(skillsText);
  const fromFullText = matchSkillsFromText(fullText);

  const result = {
    languages: dedupeStrings([...fromSkillsSection.languages, ...fromFullText.languages]),
    frameworks: dedupeStrings([...fromSkillsSection.frameworks, ...fromFullText.frameworks]),
    libraries: dedupeStrings([...fromSkillsSection.libraries, ...fromFullText.libraries]),
    databases: dedupeStrings([...fromSkillsSection.databases, ...fromFullText.databases]),
    tools: dedupeStrings([...fromSkillsSection.tools, ...fromFullText.tools]),
    other: dedupeStrings([...fromSkillsSection.other, ...fromFullText.other]),
  };

  // Also capture explicitly labeled skill items inside the Skills section (even custom technologies)
  const knownLower = new Set(
    Object.values(result)
      .flat()
      .map((s) => s.toLowerCase()),
  );

  for (const rawLine of skillsLines) {
    const line = stripBullet(rawLine);
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1 || colonIndex > 36) continue;

    const label = line.slice(0, colonIndex).trim();
    const valuePart = line.slice(colonIndex + 1).trim();
    if (!valuePart) continue;

    const targetCategory = mapSkillCategoryLabel(label);
    const items = valuePart
      .split(/[,;|•]/)
      .map(cleanLine)
      .filter((item) => item.length > 0 && item.length <= 36);

    for (const item of items) {
      if (!knownLower.has(item.toLowerCase())) {
        result[targetCategory].push(item);
        knownLower.add(item.toLowerCase());
      }
    }
  }

  for (const key of Object.keys(result)) {
    result[key] = dedupeStrings(result[key]);
  }

  return result;
}

function extractEducation(eduLines) {
  if (eduLines.length === 0) return [];

  const blocks = [];
  let current = [];

  for (const line of eduLines) {
    const hasDegree = DEGREE_REGEX.test(line);
    const hasInstitution = INSTITUTION_REGEX.test(line);

    if (
      current.length > 0 &&
      ((hasDegree && current.some((l) => DEGREE_REGEX.test(l))) ||
        (hasInstitution && current.some((l) => INSTITUTION_REGEX.test(l))))
    ) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) blocks.push(current);

  const entries = [];

  for (const block of blocks) {
    const combined = block.join(' | ');
    let institution = '';
    let degree = '';
    let branch = '';
    let graduationYear = '';
    let score = '';

    for (const line of block) {
      const cleaned = stripBullet(line);

      const scoreMatch = cleaned.match(SCORE_REGEX);
      if (scoreMatch && !score) {
        score = cleanLine(scoreMatch[1] || scoreMatch[2]);
      }

      const degreeMatch = cleaned.match(DEGREE_REGEX);
      if (degreeMatch && !degree) {
        degree = cleanLine(degreeMatch[0]);
        // Try extracting branch after "in ..."
        const branchMatch = cleaned.match(
          /\b(?:in|of)\s+([A-Za-z][A-Za-z &/.-]{2,48}?)(?=\s*(?:\||,|–|—|-|\b(?:cgpa|gpa|20\d{2}|19\d{2})\b|$))/i,
        );
        if (branchMatch && !INSTITUTION_REGEX.test(branchMatch[1])) {
          branch = cleanLine(branchMatch[1]);
        }
      }

      if (INSTITUTION_REGEX.test(cleaned) && !institution) {
        // Remove trailing date/score fragments separated by pipes/commas
        const segments = cleaned.split(/[|•·]/).map(cleanLine);
        const instSeg = segments.find((seg) => INSTITUTION_REGEX.test(seg)) || cleaned;
        institution = instSeg.replace(DATE_RANGE_REGEX, '').replace(/\b(19|20)\d{2}\b/g, '').trim();
        institution = institution.replace(/[,;\-–—]+$/, '').trim();
      }
    }

    const years = combined.match(SINGLE_YEAR_REGEX) || [];
    if (years.length > 0) {
      graduationYear = years[years.length - 1];
    }

    if (institution || degree || branch || graduationYear || score) {
      entries.push({ institution, degree, branch, graduationYear, score });
    }
  }

  return entries;
}

function splitRoleAndCompany(headerText, duration) {
  const withoutDuration = cleanLine(headerText.replace(duration, '').replace(/^[|•·\-–—,\s]+|[|•·\-–—,\s]+$/g, ''));
  const parts = withoutDuration.split(/\s*[|•·—–]\s*|\s+at\s+/i).map(cleanLine).filter(Boolean);

  if (parts.length >= 2) {
    if (JOB_TITLE_CUE_REGEX.test(parts[0]) && !JOB_TITLE_CUE_REGEX.test(parts[1])) {
      return { title: parts[0], company: parts[1] };
    }
    if (!JOB_TITLE_CUE_REGEX.test(parts[0]) && JOB_TITLE_CUE_REGEX.test(parts[1])) {
      return { title: parts[1], company: parts[0] };
    }
    return { title: parts[0], company: parts[1] };
  }

  if (JOB_TITLE_CUE_REGEX.test(withoutDuration)) {
    return { title: withoutDuration, company: '' };
  }
  return { title: '', company: withoutDuration };
}

function extractWorkExperience(expLines) {
  if (expLines.length === 0) return [];

  const blocks = [];
  let current = [];

  for (const line of expLines) {
    const isBullet = isBulletLine(line);
    const hasDateRange = DATE_RANGE_REGEX.test(line);

    if (!isBullet && hasDateRange && current.length > 0) {
      // Check if previous line was a role/company heading belonging to this entry
      const lastLine = current[current.length - 1];
      if (!isBulletLine(lastLine) && !DATE_RANGE_REGEX.test(lastLine) && current.length === 1) {
        current.push(line);
      } else if (!isBulletLine(lastLine) && current.some((l) => isBulletLine(l))) {
        const carried = current.pop();
        blocks.push(current);
        current = [carried, line];
      } else {
        blocks.push(current);
        current = [line];
      }
      continue;
    }

    current.push(line);
  }
  if (current.length > 0) blocks.push(current);

  const entries = [];

  for (const block of blocks) {
    const headingLines = [];
    const bullets = [];
    let duration = '';

    for (const line of block) {
      if (isBulletLine(line)) {
        bullets.push(stripBullet(line));
        continue;
      }
      const dateMatch = line.match(DATE_RANGE_REGEX);
      if (dateMatch && !duration) {
        duration = cleanLine(dateMatch[0]);
      }
      headingLines.push(line);
    }

    let title = '';
    let company = '';

    if (headingLines.length >= 1) {
      const parsed = splitRoleAndCompany(headingLines[0], duration);
      title = parsed.title;
      company = parsed.company;
    }
    if (headingLines.length >= 2) {
      const second = cleanLine(headingLines[1].replace(duration, '').replace(/^[|•·\-–—,\s]+|[|•·\-–—,\s]+$/g, ''));
      if (second) {
        if (!title && JOB_TITLE_CUE_REGEX.test(second)) title = second;
        else if (!company) company = second;
        else if (!title) title = second;
      }
    }

    const responsibilities = [];
    const achievements = [];

    for (const bullet of bullets) {
      if (ACHIEVEMENT_CUE_REGEX.test(bullet)) {
        achievements.push(bullet);
      } else {
        responsibilities.push(bullet);
      }
    }

    if (title || company || duration || responsibilities.length > 0 || achievements.length > 0) {
      entries.push({
        company,
        title,
        duration,
        responsibilities: dedupeStrings(responsibilities),
        achievements: dedupeStrings(achievements),
      });
    }
  }

  return entries;
}

function isLikelyProjectHeader(line, prevLine) {
  if (isBulletLine(line)) return false;
  if (/^(tech|technologies|stack|built with)\s*:/i.test(line)) return false;
  if (/^https?:\/\//i.test(line)) return false;
  if (line.length > 110) return false;
  if (line.endsWith('.') && !line.includes('|')) return false;
  if (!prevLine) return true;
  if (isBulletLine(prevLine)) return true;
  if (prevLine.endsWith('.')) return true;
  return line.includes('|') || line.includes('—') || line.includes('–') || /^project\s*\d*/i.test(line);
}

function extractProjects(projLines, embeddedLinks = []) {
  if (projLines.length === 0) return [];

  const blocks = [];
  let current = [];

  for (let i = 0; i < projLines.length; i += 1) {
    const line = projLines[i];
    const prev = current[current.length - 1];

    if (current.length > 0 && isLikelyProjectHeader(line, prev)) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) blocks.push(current);

  const normalizedEmbedded = dedupeStrings(embeddedLinks.map(normalizeUrl).filter(Boolean));
  const entries = [];

  for (const block of blocks) {
    const header = stripBullet(block[0]);
    const headerParts = header.split(/\s*[|•·]\s*/).map(cleanLine).filter(Boolean);

    let name = headerParts[0] || '';
    let url = '';
    const extraTechParts = [];

    for (let i = 1; i < headerParts.length; i += 1) {
      const part = headerParts[i];
      const partUrls = extractUrlsFromText(part);
      if (partUrls.length > 0 && !url) {
        url = partUrls[0];
        continue;
      }
      if (!DATE_RANGE_REGEX.test(part)) {
        extraTechParts.push(part);
      }
    }

    // Also strip trailing dash description from project title if concise
    if (name.includes('—') || name.includes(' - ')) {
      const [maybeName, ...rest] = name.split(/\s*(?:—|–|\s-\s)\s*/);
      if (maybeName && maybeName.length <= 50) {
        name = maybeName.trim();
        if (rest.length > 0) extraTechParts.push(rest.join(' - ').trim());
      }
    }

    const descriptionLines = [];
    const contributions = [];
    const blockUrls = extractUrlsFromText(block.join('\n'));
    if (!url && blockUrls.length > 0) {
      url = blockUrls[0];
    }

    const techTextParts = [...extraTechParts];

    for (let i = 1; i < block.length; i += 1) {
      const rawLine = block[i];
      const techLineMatch = rawLine.match(/^(?:tech(?:\s+stack)?|technologies|tools|built\s+with)\s*[:\-]\s*(.+)$/i);
      if (techLineMatch) {
        techTextParts.push(techLineMatch[1].trim());
        continue;
      }

      if (isBulletLine(rawLine)) {
        contributions.push(stripBullet(rawLine));
      } else {
        const cleanedLine = cleanLine(rawLine.replace(/https?:\/\/\S+/g, ''));
        if (cleanedLine) descriptionLines.push(cleanedLine);
      }
    }

    // Match embedded hyperlink if project name slug appears in link URL
    if (!url && name) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (slug.length >= 4) {
        const matchedLink = normalizedEmbedded.find((link) =>
          link.toLowerCase().replace(/[^a-z0-9]/g, '').includes(slug),
        );
        if (matchedLink) url = matchedLink;
      }
    }

    const matchedTechs = Object.values(matchSkillsFromText(block.join(' '))).flat();
    const explicitTechs = techTextParts
      .flatMap((part) => part.split(/[,;/]/))
      .map(cleanLine)
      .filter((item) => item.length > 0 && item.length <= 32 && !/\s{3,}/.test(item) && item.split(' ').length <= 3);

    const technologies = dedupeStrings([...matchedTechs, ...explicitTechs]);
    const description = descriptionLines.join(' ').trim();

    if (name || description || contributions.length > 0) {
      entries.push({
        name,
        description,
        technologies,
        url,
        contributions: dedupeStrings(contributions),
      });
    }
  }

  return entries;
}

function extractCertifications(certLines) {
  if (certLines.length === 0) return [];

  const entries = [];

  for (const rawLine of certLines) {
    const line = stripBullet(rawLine);
    if (!line) continue;

    let issuer = '';
    for (const knownIssuer of KNOWN_ISSUERS) {
      const regex = new RegExp(`(?<![a-z0-9])${escapeRegex(knownIssuer)}(?![a-z0-9])`, 'i');
      if (regex.test(line)) {
        issuer = knownIssuer;
        break;
      }
    }

    const dateMatch = line.match(new RegExp(`\\b(?:${MONTH_NAME}\\.?\\s+)?(?:19|20)\\d{2}\\b`, 'i'));
    const date = dateMatch ? cleanLine(dateMatch[0]) : '';

    let name = line;
    const segments = line.split(/\s*[|•·—–]\s*|\s+-\s+/).map(cleanLine).filter(Boolean);
    if (segments.length >= 2) {
      name = segments[0];
      if (!issuer && segments[1] && !/\b(19|20)\d{2}\b/.test(segments[1])) {
        issuer = segments[1];
      }
    } else if (date) {
      name = cleanLine(line.replace(date, '').replace(/[(),\-–—]+$/, ''));
    }

    if (name || issuer || date) {
      entries.push({ name, issuer, date });
    }
  }

  return entries;
}

/**
 * Extract structured profile information from raw resume text and optional links.
 *
 * @param {string} rawText
 * @param {string[]} [embeddedLinks]
 * @returns {object} Normalized ApplyMate profile object
 */
export function extractResumeInformation(rawText, embeddedLinks = []) {
  if (!rawText || typeof rawText !== 'string') {
    return createEmptyProfile();
  }

  const sections = splitIntoSections(rawText);
  const headerText = sections.header.join('\n');
  const projectText = sections.projects.join('\n');

  const { linkedinUrl, githubUrl, portfolioUrl } = extractLinks(
    rawText,
    embeddedLinks,
    projectText,
  );

  const profile = {
    fullName: extractFullName(sections.header),
    email: extractEmail(headerText) || extractEmail(rawText),
    phone: extractPhone(headerText) || extractPhone(rawText),
    location: extractLocation(sections.header),
    linkedinUrl,
    githubUrl,
    portfolioUrl,
    education: extractEducation(sections.education),
    skills: extractSkills(sections.skills, rawText),
    workExperience: extractWorkExperience(sections.experience),
    projects: extractProjects(sections.projects, embeddedLinks),
    certifications: extractCertifications(sections.certifications),
  };

  return normalizeProfile(profile);
}
