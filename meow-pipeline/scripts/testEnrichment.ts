import { db } from '../src/db/client';
import { companies } from '../src/db/schema';
import { enrichCompanyCountry, enrichCompanyName } from '../src/sources/enrichCompany';
import { eq } from 'drizzle-orm';

async function testEnrich() {
  console.log("Fetching companies from database...");
  const companyList = await db.select().from(companies);

  console.log(`Found ${companyList.length} companies.`);

  for (const c of companyList) {
    console.log(`\nCompany: ${c.domain}`);
    
    // Test Country
    if (!c.country) {
      console.log("  Fetching country...");
      const country = await enrichCompanyCountry(c.domain);
      console.log(`  -> Result country: ${country}`);
      if (country) {
        await db.update(companies).set({ country }).where(eq(companies.id, c.id));
      }
    } else {
      console.log(`  Existing country: ${c.country}`);
    }

    // Test Name (force update to apply new heuristics)
    console.log("  Fetching name/title...");
    const name = await enrichCompanyName(c.domain);
    console.log(`  -> Result name: ${name}`);
    if (name) {
      await db.update(companies).set({ name }).where(eq(companies.id, c.id));
    }
  }

  console.log("\nEnrichment test completed successfully!");
  process.exit(0);
}

testEnrich().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
