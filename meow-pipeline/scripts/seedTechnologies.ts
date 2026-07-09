import { db } from '../src/db/client';
import { technologies } from '../src/db/schema';
import { sql } from 'drizzle-orm';

interface ManualTech {
  name: string;
  category: string;
  keywords: string[];
}

const MANUAL_TECHS: ManualTech[] = [
  // --- TIER 1 ---
  // Cloud
  { name: 'AWS', category: 'Cloud', keywords: ['AWS', 'Amazon Web Services', 'EC2', 'S3', 'RDS'] },
  { name: 'Microsoft Azure', category: 'Cloud', keywords: ['Azure', 'Microsoft Azure'] },
  { name: 'Google Cloud Platform', category: 'Cloud', keywords: ['Google Cloud', 'GCP', 'Google Cloud Platform'] },
  // DevOps
  { name: 'Kubernetes', category: 'DevOps', keywords: ['Kubernetes', 'k8s', 'EKS', 'GKE', 'AKS'] },
  { name: 'Docker', category: 'DevOps', keywords: ['Docker', 'Docker containers'] },
  { name: 'Terraform', category: 'DevOps', keywords: ['Terraform'] },
  // Databases
  { name: 'PostgreSQL', category: 'Databases', keywords: ['PostgreSQL', 'Postgres', 'psql'] },
  { name: 'MySQL', category: 'Databases', keywords: ['MySQL', 'my-sql'] },
  { name: 'MongoDB', category: 'Databases', keywords: ['MongoDB', 'Mongo'] },
  { name: 'Redis', category: 'Databases', keywords: ['Redis'] },
  { name: 'Oracle Database', category: 'Databases', keywords: ['Oracle Database', 'Oracle DB', 'Oracle SQL', 'PL/SQL'] },
  { name: 'Microsoft SQL Server', category: 'Databases', keywords: ['SQL Server', 'MSSQL', 'Microsoft SQL Server'] },
  { name: 'Snowflake', category: 'Databases', keywords: ['Snowflake'] },
  { name: 'Elasticsearch', category: 'Databases', keywords: ['Elasticsearch', 'Elastic search', 'ELK'] },
  // CRM
  { name: 'Salesforce', category: 'CRM', keywords: ['Salesforce', 'SFDC'] },
  { name: 'HubSpot', category: 'CRM', keywords: ['HubSpot'] },
  { name: 'Microsoft Dynamics 365', category: 'CRM', keywords: ['Dynamics 365', 'Microsoft Dynamics'] },
  { name: 'Zoho CRM', category: 'CRM', keywords: ['Zoho CRM', 'Zoho'] },
  // ERP
  { name: 'SAP', category: 'ERP', keywords: ['SAP', 'SAP ERP'] },
  { name: 'Oracle NetSuite', category: 'ERP', keywords: ['NetSuite', 'Oracle NetSuite'] },
  { name: 'Workday', category: 'ERP', keywords: ['Workday'] },
  { name: 'Microsoft Dynamics ERP', category: 'ERP', keywords: ['Dynamics ERP', 'Dynamics AX', 'Dynamics NAV'] },
  // Analytics/BI
  { name: 'Tableau', category: 'Analytics/BI', keywords: ['Tableau'] },
  { name: 'Power BI', category: 'Analytics/BI', keywords: ['Power BI', 'PowerBI', 'Microsoft Power BI'] },
  { name: 'Looker', category: 'Analytics/BI', keywords: ['Looker'] },
  { name: 'Google Analytics', category: 'Analytics/BI', keywords: ['Google Analytics', 'GA4'] },
  // Communication
  { name: 'Slack', category: 'Communication', keywords: ['Slack'] },
  { name: 'Microsoft Teams', category: 'Communication', keywords: ['Microsoft Teams', 'MS Teams'] },
  { name: 'Zoom', category: 'Communication', keywords: ['Zoom', 'Zoom Video'] },
  { name: 'Jira', category: 'Communication', keywords: ['Jira', 'Atlassian'] },
  { name: 'Confluence', category: 'Communication', keywords: ['Confluence'] },
  // Payments
  { name: 'Stripe', category: 'Payments', keywords: ['Stripe'] },
  { name: 'PayPal', category: 'Payments', keywords: ['PayPal'] },
  { name: 'Razorpay', category: 'Payments', keywords: ['Razorpay'] },
  { name: 'PayU', category: 'Payments', keywords: ['PayU'] },
  // DevOps/CI
  { name: 'Jenkins', category: 'DevOps', keywords: ['Jenkins'] },
  { name: 'GitHub Actions', category: 'DevOps', keywords: ['GitHub Actions', 'GitHub Action'] },
  { name: 'GitLab CI', category: 'DevOps', keywords: ['GitLab CI', 'GitLab-CI'] },
  { name: 'CircleCI', category: 'DevOps', keywords: ['CircleCI'] },
  // Frameworks
  { name: 'React', category: 'Frameworks', keywords: ['React', 'ReactJS', 'React.js'] },
  { name: 'Angular', category: 'Frameworks', keywords: ['Angular', 'AngularJS', 'Angular.js'] },
  { name: 'Vue.js', category: 'Frameworks', keywords: ['Vue.js', 'VueJS', 'Vue'] },
  { name: 'Node.js', category: 'Frameworks', keywords: ['Node.js', 'NodeJS', 'Node js'] },
  { name: 'Django', category: 'Frameworks', keywords: ['Django'] },
  { name: 'Spring Boot', category: 'Frameworks', keywords: ['Spring Boot', 'SpringBoot'] },
  { name: '.NET', category: 'Frameworks', keywords: ['.NET', 'dotnet', '.NET Core'] },

  // --- TIER 2 ---
  // Marketing/Email
  { name: 'Mailchimp', category: 'Marketing/Email', keywords: ['Mailchimp'] },
  { name: 'SendGrid', category: 'Marketing/Email', keywords: ['SendGrid'] },
  { name: 'Marketo', category: 'Marketing/Email', keywords: ['Marketo'] },
  { name: 'Braze', category: 'Marketing/Email', keywords: ['Braze'] },
  // Customer Support
  { name: 'Zendesk', category: 'Customer Support', keywords: ['Zendesk'] },
  { name: 'Intercom', category: 'Customer Support', keywords: ['Intercom'] },
  { name: 'Freshdesk', category: 'Customer Support', keywords: ['Freshdesk'] },
  // HR/Recruiting
  { name: 'Greenhouse', category: 'HR/Recruiting', keywords: ['Greenhouse'] },
  { name: 'Lever', category: 'HR/Recruiting', keywords: ['Lever'] },
  { name: 'Workday HCM', category: 'HR/Recruiting', keywords: ['Workday HCM', 'Workday Human Capital'] },
  { name: 'BambooHR', category: 'HR/Recruiting', keywords: ['BambooHR'] },
  // Data/ML
  { name: 'Databricks', category: 'Data/ML', keywords: ['Databricks'] },
  { name: 'Apache Spark', category: 'Data/ML', keywords: ['Apache Spark', 'Spark'] },
  { name: 'Airflow', category: 'Data/ML', keywords: ['Airflow', 'Apache Airflow'] },
  { name: 'TensorFlow', category: 'Data/ML', keywords: ['TensorFlow'] },
  { name: 'PyTorch', category: 'Data/ML', keywords: ['PyTorch'] },
  // Security
  { name: 'Okta', category: 'Security', keywords: ['Okta'] },
  { name: 'Auth0', category: 'Security', keywords: ['Auth0'] },
  { name: 'CrowdStrike', category: 'Security', keywords: ['CrowdStrike'] },
  { name: 'Palo Alto Networks', category: 'Security', keywords: ['Palo Alto Networks', 'Palo Alto'] },
  // Design
  { name: 'Figma', category: 'Design', keywords: ['Figma'] },
  { name: 'Adobe Creative Cloud', category: 'Design', keywords: ['Adobe', 'Creative Cloud', 'Photoshop', 'Illustrator'] },
  { name: 'Sketch', category: 'Design', keywords: ['Sketch app', 'Sketch'] },

  // --- TIER 3 ---
  // India-market specific
  { name: 'Tally', category: 'ERP', keywords: ['Tally', 'Tally Prime', 'Tally.ERP'] },
  { name: 'Zoho Books', category: 'ERP', keywords: ['Zoho Books'] },
  { name: 'Freshworks', category: 'Customer Support', keywords: ['Freshworks'] },
  { name: 'Instahyre', category: 'HR/Recruiting', keywords: ['Instahyre'] },
  { name: 'Naukri', category: 'HR/Recruiting', keywords: ['Naukri'] },
  { name: 'CCAvenue', category: 'Payments', keywords: ['CCAvenue'] }
];

const CATEGORY_MAP: Record<string, string> = {
  "1": "CMS",
  "2": "Message boards",
  "3": "Database managers",
  "4": "Documentation",
  "5": "Widgets",
  "6": "Web shops",
  "7": "Photo galleries",
  "8": "Wikis",
  "9": "Hosting panels",
  "10": "Analytics/BI",
  "11": "Blogs",
  "12": "Frameworks",
  "13": "Cache tools",
  "14": "Video players",
  "15": "Comment systems",
  "16": "Captchas",
  "17": "Font scripts",
  "18": "Frameworks",
  "19": "Miscellaneous",
  "20": "Editors",
  "21": "LMS",
  "22": "Web servers",
  "23": "Cache tools",
  "24": "Rich text editors",
  "25": "JavaScript graphics",
  "26": "Mobile frameworks",
  "27": "Programming languages",
  "28": "Operating systems",
  "29": "Search engines",
  "30": "Web mail",
  "31": "CDN",
  "32": "Marketing automation",
  "33": "Web server extensions",
  "34": "Databases",
  "35": "Maps",
  "36": "Advertising",
  "37": "Network devices",
  "38": "Media servers",
  "39": "Webcams",
  "40": "Printers",
  "41": "Payments",
  "42": "Shared libraries",
  "43": "Search appliances",
  "44": "DevOps",
  "45": "Control systems",
  "46": "Remote access",
  "47": "Link shortening",
  "48": "DevOps",
  "49": "Network storage",
  "50": "Feed readers",
  "51": "Document management",
  "52": "E-commerce",
  "53": "Video players",
  "54": "Static site generators",
  "55": "User onboarding",
  "56": "Security",
  "57": "Communication",
  "58": "Customer data platform",
  "59": "Tag managers",
  "60": "A/B testing",
  "61": "Cookie compliance",
  "62": "Cloud",
  "63": "Cloud",
  "64": "Reverse proxy",
  "65": "Load balancer",
  "66": "Cloud WAF",
  "67": "Cookie compliance",
  "68": "Accessibility",
  "69": "Social networks",
  "70": "SSL/TLS certificates",
  "71": "Web acceleration",
  "72": "Hosting",
  "73": "DNS",
  "74": "Email",
  "75": "CRM",
  "76": "Personalisation",
  "77": "Customer support",
  "78": "Translation",
  "79": "RUM",
  "80": "Communication",
  "81": "APM",
  "82": "Cloud",
  "83": "Cloud",
  "84": "Cloud",
  "85": "Cloud",
  "86": "Cloud",
  "87": "Cloud",
  "88": "Cloud",
  "89": "Cloud",
  "90": "Cloud",
  "91": "Cloud",
  "92": "Cloud",
  "93": "Cloud",
  "94": "Cloud",
  "95": "Cloud",
  "96": "Cloud",
  "97": "Cloud",
  "98": "DevOps",
  "99": "DevOps",
  "100": "Other"
};

async function seed() {
  console.log("Migrating database keywords column...");
  // Drop keywords column if exists and create it as jsonb
  await db.execute(sql`ALTER TABLE technologies DROP COLUMN IF EXISTS keywords`);
  await db.execute(sql`ALTER TABLE technologies ADD COLUMN keywords jsonb`);
  console.log("Migration complete.");

  const allTechsToInsert: { name: string; category: string; keywords: string[] }[] = [];
  const lowercaseNamesSeen = new Set<string>();

  // Add all manual Tiers 1-3 first
  for (const tech of MANUAL_TECHS) {
    allTechsToInsert.push({
      name: tech.name,
      category: tech.category,
      keywords: tech.keywords
    });
    lowercaseNamesSeen.add(tech.name.toLowerCase());
  }
  console.log(`Prepared ${MANUAL_TECHS.length} curated manual technologies.`);

  // Pull Wappalyzer definitions
  console.log("Fetching Wappalyzer technologies.json from mirror...");
  try {
    const res = await fetch("https://raw.githubusercontent.com/rverton/webanalyze/master/technologies.json");
    if (!res.ok) {
      throw new Error(`Failed to fetch technologies.json: ${res.status}`);
    }
    const data = (await res.json()) as { technologies: Record<string, any> };
    const wappalyzerTechs = data.technologies;

    let mergedCount = 0;
    for (const [name, techData] of Object.entries(wappalyzerTechs)) {
      const lowercaseName = name.toLowerCase();
      if (lowercaseNamesSeen.has(lowercaseName)) {
        continue; // Keep the richer manual definition
      }

      // Map category
      let category = "Other";
      if (techData.cats && Array.isArray(techData.cats) && techData.cats.length > 0) {
        const catId = String(techData.cats[0]);
        category = CATEGORY_MAP[catId] || "Other";
      }

      allTechsToInsert.push({
        name: name,
        category: category,
        keywords: [name]
      });
      lowercaseNamesSeen.add(lowercaseName);
      mergedCount++;
    }

    console.log(`Fetched and merged ${mergedCount} technologies from Wappalyzer.`);
  } catch (e: any) {
    console.error("Error fetching Wappalyzer technologies:", e.message);
    console.log("Will proceed with manual technologies only.");
  }

  // Insert technologies into the DB
  console.log(`Inserting ${allTechsToInsert.length} total technologies into the database...`);
  
  let insertedCount = 0;
  // Insert in batches to prevent hitting SQL variable limits
  const BATCH_SIZE = 100;
  for (let i = 0; i < allTechsToInsert.length; i += BATCH_SIZE) {
    const chunk = allTechsToInsert.slice(i, i + BATCH_SIZE);
    
    await db.insert(technologies)
      .values(chunk)
      .onConflictDoUpdate({
        target: technologies.name,
        set: {
          category: sql`EXCLUDED.category`,
          keywords: sql`EXCLUDED.keywords`
        }
      });
      
    insertedCount += chunk.length;
  }

  console.log(`🎉 Successfully seeded ${insertedCount} technologies into the database.`);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed script failed:", err);
  process.exit(1);
});
