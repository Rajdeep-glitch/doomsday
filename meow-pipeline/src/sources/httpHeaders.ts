import { DirectDetection } from './dnsLookup';
import { safeFetch, isRobotsAllowed } from '../fetch';

export async function detectFromWebsite(domain: string): Promise<DirectDetection[]> {
  const results: DirectDetection[] = [];
  const date = new Date().toISOString();

  // Check robots.txt before scraping
  const allowed = await isRobotsAllowed(domain, '/');
  if (!allowed) {
    console.log(`  ⚠️  robots.txt blocks scraping ${domain} — skipping website check`);
    return results;
  }

  try {
    const url = `https://${domain}`;
    const res = await safeFetch(url).catch(e => {
      console.error(`Website fetch failed for ${url}:`, e.message);
      return null;
    });

    if (!res) return results;

    const server = res.headers.get('server') || '';
    const xPoweredBy = res.headers.get('x-powered-by') || '';

    const addDetection = (tech: string, category: string, source: string, snippet: string) => {
      if (!results.find(r => r.technology === tech)) {
        results.push({
          technology: tech,
          category,
          confidence: 90,
          sourceType: 'website',
          evidence: [{
            source,
            url,
            snippet,
            date
          }]
        });
      }
    };

    if (server.toLowerCase().includes('cloudflare')) {
      addDetection('Cloudflare', 'CDN/Security', 'HTTP Headers', `Server: ${server}`);
    }
    if (server.toLowerCase().includes('nginx')) {
      addDetection('Nginx', 'Web Server', 'HTTP Headers', `Server: ${server}`);
    }
    if (server.toLowerCase().includes('apache')) {
      addDetection('Apache', 'Web Server', 'HTTP Headers', `Server: ${server}`);
    }
    if (xPoweredBy.toLowerCase().includes('next.js')) {
      addDetection('Next.js', 'Web Framework', 'HTTP Headers', `X-Powered-By: ${xPoweredBy}`);
    }
    if (xPoweredBy.toLowerCase().includes('express')) {
      addDetection('Express', 'Web Framework', 'HTTP Headers', `X-Powered-By: ${xPoweredBy}`);
    }
    if (xPoweredBy.toLowerCase().includes('php')) {
      addDetection('PHP', 'Programming Language', 'HTTP Headers', `X-Powered-By: ${xPoweredBy}`);
    }

    const html = await res.text();
    const lowerHtml = html.toLowerCase();

    const generatorMatch = lowerHtml.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i);
    if (generatorMatch) {
      const gen = generatorMatch[1].toLowerCase();
      if (gen.includes('wordpress')) {
        addDetection('WordPress', 'CMS', 'HTML Meta', `Generator: ${generatorMatch[1]}`);
      } else if (gen.includes('webflow')) {
        addDetection('Webflow', 'CMS', 'HTML Meta', `Generator: ${generatorMatch[1]}`);
      } else if (gen.includes('ghost')) {
        addDetection('Ghost', 'CMS', 'HTML Meta', `Generator: ${generatorMatch[1]}`);
      }
    }

    if (lowerHtml.includes('googletagmanager.com/gtm.js') || lowerHtml.includes('googletagmanager.com/gtag/js')) {
      addDetection('Google Tag Manager', 'Analytics', 'HTML Script', 'googletagmanager.com script found');
    }
    if (lowerHtml.includes('intercom.io') || lowerHtml.includes('widget.intercom.io')) {
      addDetection('Intercom', 'Customer Support', 'HTML Script', 'intercom script found');
    }
    if (lowerHtml.includes('hs-scripts.com') || lowerHtml.includes('js.hs-scripts.com')) {
      addDetection('HubSpot', 'Marketing', 'HTML Script', 'hs-scripts.com script found');
    }
    if (lowerHtml.includes('js.stripe.com')) {
      addDetection('Stripe', 'Payments', 'HTML Script', 'js.stripe.com script found');
    }

  } catch (error: any) {
    console.error(`Website lookup error for ${domain}:`, error.message);
  }

  return results;
}
