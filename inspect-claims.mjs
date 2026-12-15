import fs from "node:fs/promises";

const data = JSON.parse(
  await fs.readFile("data/bounty-1601.json", "utf8")
);

console.log("=== POIDH ORACLE STRESS LAB ===");
console.log("BOUNTY:", data.title);
console.log("CLAIMS:", data.claims.length);
console.log("HUMAN WINNER:", data.winningClaim ?? "Not decided");

for (const [i, claim] of data.claims.entries()) {
  console.log("\n----------------------------");
  console.log("CLAIM:", i + 1);
  console.log("CLAIM ID:", claim.claimId);
  console.log("TITLE:", claim.title);
  console.log("ACCEPTED:", claim.isAccepted);
  console.log("AUTHOR:", claim.issuerAddress);
  console.log("CONTENT URI:", claim.uri);
  console.log("DESCRIPTION:");
  console.log(claim.description);
}
