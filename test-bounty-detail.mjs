const URL = "https://poidh.xyz/base/bounty/1601/data";

async function main() {
  console.log("=== POIDH BOUNTY DETAIL ===");
  console.log("Bounty ID: 1601\n");

  const response = await fetch(URL, {
    headers: { Accept: "application/json" }
  });

  console.log("HTTP STATUS:", response.status);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const raw = await response.text();
  const data = JSON.parse(raw);

  const fs = await import("node:fs/promises");
  await fs.writeFile(
    "data/bounty-1601.json",
    JSON.stringify(data, null, 2)
  );

  console.log("\nTOP LEVEL TYPE:",
    Array.isArray(data) ? "Array" : typeof data
  );

  if (data && typeof data === "object") {
    console.log("TOP LEVEL KEYS:", Object.keys(data));
  }

  console.log("\nFULL DATA SAMPLE:");
  console.log(JSON.stringify(data, null, 2).slice(0, 12000));

  console.log("\nSaved: data/bounty-1601.json");
  console.log("=== COMPLETE ===");
}

main().catch(error => {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
});
