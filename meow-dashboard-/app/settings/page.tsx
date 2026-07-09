'use client';

import { useState } from 'react';
import { NavBar } from '@/components/NavBar';
import { Key, Copy, Check, Terminal, FileCode, Server, HelpCircle, Code } from 'lucide-react';

export default function SettingsPage() {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'curl' | 'js' | 'python'>('curl');
  
  const devApiKey = 'dev-api-key-12345'; // Seeded developer key
  const apiBaseUrl = 'http://localhost:3001';

  const copyToClipboard = () => {
    navigator.clipboard.writeText(devApiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getCodeSnippet = (endpoint: 'company' | 'scan' | 'verify') => {
    if (endpoint === 'company') {
      switch (activeTab) {
        case 'js':
          return `fetch('${apiBaseUrl}/company/algolia.com')\n  .then(res => res.json())\n  .then(data => console.log(data));`;
        case 'python':
          return `import requests\n\nresponse = requests.get('${apiBaseUrl}/company/algolia.com')\ncompany_data = response.json()\nprint(company_data)`;
        default:
          return `curl -X GET "${apiBaseUrl}/company/algolia.com"`;
      }
    } else if (endpoint === 'verify') {
      switch (activeTab) {
        case 'js':
          return `fetch('${apiBaseUrl}/detections/algolia.com/stripe', {\n  headers: {\n    'X-API-Key': '${devApiKey}'\n  }\n})\n  .then(res => res.json())\n  .then(data => console.log(data));`;
        case 'python':
          return `import requests\n\nheaders = {'X-API-Key': '${devApiKey}'}\nresponse = requests.get(\n  '${apiBaseUrl}/detections/algolia.com/stripe',\n  headers=headers\n)\nprint(response.json())`;
        default:
          return `curl -X GET "${apiBaseUrl}/detections/algolia.com/stripe" \\\n  -H "X-API-Key: ${devApiKey}"`;
      }
    } else {
      switch (activeTab) {
        case 'js':
          return `fetch('${apiBaseUrl}/scan', {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json'\n  },\n  body: JSON.stringify({ domain: 'figma.com' })\n})\n  .then(res => res.json())\n  .then(data => console.log(data));`;
        case 'python':
          return `import requests\n\ndata = {'domain': 'figma.com'}\nresponse = requests.post(\n  '${apiBaseUrl}/scan',\n  json=data\n)\nprint(response.json())`;
        default:
          return `curl -X POST "${apiBaseUrl}/scan" \\\n  -H "Content-Type: application/json" \\\n  -d '{"domain":"figma.com"}'`;
      }
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', display: 'flex', flexDirection: 'column' }}>
      <NavBar />

      <main style={{
        flex: 1,
        maxWidth: 900,
        width: '100%',
        margin: '0 auto',
        padding: '40px 24px 80px',
        display: 'flex',
        flexDirection: 'column',
        gap: 36,
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 'var(--radius-md)',
            background: 'var(--accent-blue-bg)', border: '1px solid rgba(79,142,247,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-blue)',
          }}>
            <Server size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', marginBottom: 2 }}>
              Developer API &amp; Settings
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Integrate technographic lookup capabilities directly into your workflows.
            </p>
          </div>
        </div>

        {/* API Credentials Box */}
        <div className="card-glass" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Key size={16} color="var(--accent-blue)" /> Access Credentials
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
            Use the developer API key below to query protected verification endpoints. Include this key in the request headers as <code className="mono" style={{ color: 'var(--accent-amber)', background: 'var(--bg-elevated)', padding: '2px 6px', borderRadius: 4, fontSize: 11 }}>X-API-Key</code>.
          </p>

          <div style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '12px 18px', background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
            justifyContent: 'space-between',
          }}>
            <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '0.02em' }}>
              {devApiKey}
            </span>
            <button
              onClick={copyToClipboard}
              style={{
                background: 'none', border: 'none', color: copied ? 'var(--accent-green)' : 'var(--text-secondary)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600,
              }}
            >
              {copied ? (
                <>
                  <Check size={14} /> Copied!
                </>
              ) : (
                <>
                  <Copy size={14} /> Copy Key
                </>
              )}
            </button>
          </div>
        </div>

        {/* REST Documentation Jumbotron */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Code size={16} color="var(--accent-blue)" /> REST Endpoint Reference
            </h3>
            {/* Snippet Tabs switcher */}
            <div style={{
              display: 'flex', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
              borderRadius: 8, padding: 3, gap: 2,
            }}>
              {(['curl', 'js', 'python'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    padding: '4px 12px', border: 'none', borderRadius: 6,
                    background: activeTab === tab ? 'var(--bg-base)' : 'transparent',
                    color: activeTab === tab ? 'var(--accent-blue)' : 'var(--text-secondary)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                    textTransform: 'uppercase', transition: 'all 0.15s',
                  }}
                >
                  {tab === 'js' ? 'Fetch API' : tab}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* GET Company Profile */}
            <div className="card-glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-green)', background: 'var(--accent-green-bg)', padding: '2px 8px', borderRadius: 4, marginRight: 8, textTransform: 'uppercase' }}>
                  GET
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-primary)' }}>/company/:domain</span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                Retrieve a company details payload, including general info, location metadata, and all crawled technologies. No authentication required.
              </p>
              <pre className="mono" style={{
                background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)', padding: 16, fontSize: 12, color: 'var(--text-primary)',
                overflowX: 'auto', margin: 0, lineHeight: 1.45,
              }}>
                {getCodeSnippet('company')}
              </pre>
            </div>

            {/* GET Verified Detection Details */}
            <div className="card-glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-green)', background: 'var(--accent-green-bg)', padding: '2px 8px', borderRadius: 4, marginRight: 8, textTransform: 'uppercase' }}>
                  GET
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-primary)' }}>/detections/:domain/:technology</span>
                <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--accent-amber)', border: '1px solid rgba(245,158,11,0.3)', background: 'var(--accent-amber-bg)', padding: '2px 6px', borderRadius: 4, marginLeft: 8, textTransform: 'uppercase' }}>
                  Secure
                </span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                Query specific detection evidence, source codes (e.g. website keywords, job descriptions), and timestamps. Requires API Key.
              </p>
              <pre className="mono" style={{
                background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)', padding: 16, fontSize: 12, color: 'var(--text-primary)',
                overflowX: 'auto', margin: 0, lineHeight: 1.45,
              }}>
                {getCodeSnippet('verify')}
              </pre>
            </div>

            {/* POST Trigger Crawl Scan */}
            <div className="card-glass" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-blue)', background: 'var(--accent-blue-bg)', padding: '2px 8px', borderRadius: 4, marginRight: 8, textTransform: 'uppercase' }}>
                  POST
                </span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 650, color: 'var(--text-primary)' }}>/scan</span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
                Schedule a background technographic crawl job for a specific domain name. Returns a queue job reference.
              </p>
              <pre className="mono" style={{
                background: 'var(--bg-base)', border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)', padding: 16, fontSize: 12, color: 'var(--text-primary)',
                overflowX: 'auto', margin: 0, lineHeight: 1.45,
              }}>
                {getCodeSnippet('scan')}
              </pre>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
