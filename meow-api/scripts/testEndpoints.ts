import * as dotenv from 'dotenv';
dotenv.config();

async function test() {
  console.log("--- Testing Detections Endpoint without API Key ---");
  try {
    const res = await fetch("http://localhost:3000/detections/vercel.com/AWS");
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("Data:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Failed:", err);
  }

  console.log("\n--- Testing Detections Endpoint with Valid API Key ---");
  try {
    const res = await fetch("http://localhost:3000/detections/vercel.com/AWS", {
      headers: { 'X-API-Key': 'test-key-12345' }
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("Data keys:", Object.keys(data));
    console.log("Detections length:", data.detections?.length);
    console.log("Evidence sample in detection:", JSON.stringify(data.detections?.[0]?.evidence?.[0]));
  } catch (err) {
    console.error("Failed:", err);
  }

  console.log("\n--- Testing Public Companies Endpoint (Should NOT have evidence) ---");
  try {
    const res = await fetch("http://localhost:3000/technologies/AWS/companies");
    console.log(`Status: ${res.status}`);
    const data = await res.json() as any[];
    console.log(`Returned ${data.length} companies.`);
    if (data.length > 0) {
      console.log("First company attributes:", Object.keys(data[0]));
      console.log("Is evidence present on first company?", 'evidence' in data[0]);
    }
  } catch (err) {
    console.error("Failed:", err);
  }
}

test();
