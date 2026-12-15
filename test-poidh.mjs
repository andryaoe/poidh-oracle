const URL = "https://poidh.xyz/bounties/data?limit=20";

async function main() {
  console.log("=== POIDH ORACLE ===");
  console.log("Testing POIDH public bounty endpoint...\n");

  const response = await fetch(URL, {
    headers: { "Accept": "application/json" }
  });

  console.log("HTTP STATUS:", response.status);

  if (!response.ok) {
    throw new Error(`POIDH API returned HTTP ${response.status}`);
  }

  const raw = await response.text();
  const json = JSON.parse(raw);

  // Simpan respons asli agar bisa kita gunakan nanti.
  await import("node:fs/promises").then(fs =>
    fs.writeFile("data/bounties.json", JSON.stringify(json, null, 2))
  );

  console.log("DATA TYPE:", Array.isArray(json) ? "Array" : typeof json);
  console.log("TOP LEVEL KEYS:",
    json && typeof json === "object" && !Array.isArray(json)
      ? Object.keys(json)
      : "N/A"
  );

  let items = [];

  if (Array.isArray(json)) {
    items = json;
  } else if (json && typeof json === "object") {
    for (const key of ["bounties", "data", "results", "items"]) {
      if (Array.isArray(json[key])) {
        items = json[key];
        break;
      }
    }
  }

  console.log("BOUNTY COUNT:", items.length);

  if (items.length > 0) {
    console.log("\nFIRST BOUNTY FIELDS:");
    console.log(Object.keys(items[0]));

    console.log("\nFIRST BOUNTY SAMPLE:");
    console.log(JSON.stringify(items[0], null, 2).slice(0, 5000));
  } else {
    console.log("\nRAW RESPONSE SAMPLE:");
    console.log(raw.slice(0, 5000));
  }

  console.log("\nSaved: data/bounties.json");
  console.log("=== TEST COMPLETE ===");
}

main().catch(error => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
