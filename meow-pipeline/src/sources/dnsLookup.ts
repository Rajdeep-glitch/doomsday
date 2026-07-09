import { resolveMx, resolveTxt } from 'dns/promises';

export interface DirectDetection {
  technology: string;
  category: string;
  confidence: number;
  sourceType: string;
  evidence: Array<{ source: string; url: string; snippet: string; date: string }>;
}

export async function detectFromDns(domain: string): Promise<DirectDetection[]> {
  const results: DirectDetection[] = [];
  const date = new Date().toISOString();

  try {
    const mxRecords = await resolveMx(domain).catch(() => []);
    for (const mx of mxRecords) {
      const exchange = mx.exchange.toLowerCase();
      let tech = null;
      let category = 'Email';
      
      if (exchange.includes('google.com')) {
        tech = 'Google Workspace';
      } else if (exchange.includes('outlook.com') || exchange.includes('protection.outlook.com')) {
        tech = 'Microsoft 365';
      } else if (exchange.includes('zoho.com')) {
        tech = 'Zoho Mail';
      }

      if (tech) {
        // avoid duplicates if multiple MX match
        if (!results.find(r => r.technology === tech)) {
          results.push({
            technology: tech,
            category,
            confidence: 90,
            sourceType: 'dns',
            evidence: [{
              source: 'DNS MX',
              url: `dns://${domain}`,
              snippet: `MX: ${mx.exchange}`,
              date
            }]
          });
        }
      }
    }

    const txtRecords = await resolveTxt(domain).catch(() => []);
    for (const txtArray of txtRecords) {
      const txt = txtArray.join('').toLowerCase();
      let tech = null;
      let category = 'Marketing/Email';

      if (txt.includes('sendgrid')) {
        tech = 'SendGrid';
      } else if (txt.includes('mailchimp')) {
        tech = 'Mailchimp';
      } else if (txt.includes('hubspot')) {
        tech = 'HubSpot';
      }

      if (tech) {
        if (!results.find(r => r.technology === tech)) {
          results.push({
            technology: tech,
            category,
            confidence: 90,
            sourceType: 'dns',
            evidence: [{
              source: 'DNS TXT',
              url: `dns://${domain}`,
              snippet: `TXT: ${txt.substring(0, 100)}`,
              date
            }]
          });
        }
      }
    }
  } catch (error) {
    console.error(`DNS lookup error for ${domain}:`, error);
  }

  return results;
}
