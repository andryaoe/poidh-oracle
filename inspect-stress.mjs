import fs from "node:fs/promises";

const data = JSON.parse(
  await fs.readFile("data/stress-test.json", "utf8")
);

console.log("=== STRESS TEST DATA ===");
console.log(JSON.stringify(data, null, 2));
