import fs from "node:fs/promises";

const source = await fs.readFile("test-chatevm.mjs", "utf8");
const match = source.match(/0x[a-fA-F0-9]{40}/);

if (!match) {
  throw new Error("Alamat kontrak tidak ditemukan di test-chatevm.mjs");
}

const address = match[0];

const file = await fs.readFile("stress-test.mjs", "utf8");

const updated = file.replace(
  /0x[a-fA-F0-9]{40}/,
  address
);

await fs.writeFile("stress-test.mjs", updated);

console.log("Contract address synchronized:");
console.log(address);
console.log("\nRunning stress test...\n");
