import {
  createPublicClient,
  http,
  toHex
} from "viem";

import { mainnet } from "viem/chains";
import fs from "node:fs/promises";

const ADDRESS =
  "0x3165Ad535cFde975687fcB1999a7b6F8E9b1C6D0";

const answerType = {
  type: "tuple",
  components: [
    { name: "read", type: "bytes" },
    { name: "reply", type: "bytes" },
    { name: "seed", type: "bytes32" }
  ]
};

const abi = [
  {
    type: "function",
    name: "chat",
    stateMutability: "view",
    inputs: [{ name: "prompt", type: "bytes" }],
    outputs: [answerType]
  },
  {
    type: "function",
    name: "replay",
    stateMutability: "view",
    inputs: [
      { name: "prompt", type: "bytes" },
      { name: "seed", type: "bytes32" }
    ],
    outputs: [answerType]
  }
];

const client = createPublicClient({
  chain: mainnet,
  transport: http("https://ethereum-rpc.publicnode.com")
});

function decode(hex) {
  return Buffer.from(hex.slice(2), "hex").toString("utf8");
}

// Prompt pendek untuk pengujian awal.
// Kontrak tetap menjadi penentu valid/tidaknya prompt.
const prompts = [
  "hello",
  "judge",
  "good",
  "bad",
  "creative"
];

async function main() {
  console.log("=== POIDH ORACLE ===");
  console.log("PROMPT STRESS LAB\n");

  console.log("[1] Generating seed...");

  const initial = await client.readContract({
    address: ADDRESS,
    abi,
    functionName: "chat",
    args: [toHex("hello")],
    gas: 16777216n
  });

  const seed = initial.seed;
  console.log("SEED:", seed);

  const results = [];

  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];

    console.log(`\n[${i + 1}/${prompts.length}] ${prompt}`);

    try {
      const answer = await client.readContract({
        address: ADDRESS,
        abi,
        functionName: "replay",
        args: [toHex(prompt), seed],
        gas: 16777216n
      });

      const result = {
        prompt,
        reply: decode(answer.reply),
        read: decode(answer.read),
        seed: answer.seed,
        verified: answer.seed.toLowerCase() === seed.toLowerCase(),
        status: "success"
      };

      results.push(result);

      console.log("REPLY:", result.reply);
      console.log("VERIFIED:", result.verified);

    } catch (error) {
      const result = {
        prompt,
        status: "failed",
        error: error.shortMessage || error.message
      };

      results.push(result);
      console.log("FAILED:", result.error);
    }
  }

  await fs.mkdir("data", { recursive: true });

  await fs.writeFile(
    "data/stress-test.json",
    JSON.stringify({
      model: "ChatEVM",
      network: "Ethereum Mainnet",
      contract: ADDRESS,
      seed,
      experiment: "prompt-sensitivity",
      total: results.length,
      successful: results.filter(x => x.status === "success").length,
      results
    }, null, 2)
  );

  console.log("\n==========================");
  console.log("EXPERIMENT COMPLETE");
  console.log("TOTAL:", results.length);
  console.log(
    "SUCCESS:",
    results.filter(x => x.status === "success").length
  );
  console.log("SAVED: data/stress-test.json");
  console.log("==========================");
}

main().catch(error => {
  console.error("\nFATAL ERROR:", error);
  process.exitCode = 1;
});
