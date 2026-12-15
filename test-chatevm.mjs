import {
  createPublicClient,
  http,
  toHex
} from "viem";

import { mainnet } from "viem/chains";

const address =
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
    name: "card",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "string" }]
  },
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
  transport: http(
    "https://ethereum-rpc.publicnode.com"
  )
});

function decode(hex) {
  return Buffer.from(
    hex.slice(2),
    "hex"
  ).toString("utf8");
}

async function main() {
  console.log("=== POIDH ORACLE ===");
  console.log("ChatEVM Mainnet Test\n");

  const card = await client.readContract({
    address,
    abi,
    functionName: "card"
  });

  console.log("MODEL:", JSON.parse(card).name);

  const prompt = toHex("hello world");

  console.log("\n[1] Calling chat()...");

  const original = await client.readContract({
    address,
    abi,
    functionName: "chat",
    args: [prompt],
    gas: 16777216n
  });

  console.log("PROMPT:", decode(original.read));
  console.log("REPLY:", decode(original.reply));
  console.log("SEED:", original.seed);

  console.log("\n[2] Calling replay()...");

  const replayed = await client.readContract({
    address,
    abi,
    functionName: "replay",
    args: [prompt, original.seed],
    gas: 16777216n
  });

  console.log("REPLAY REPLY:", decode(replayed.reply));

  console.log("\n[3] Verification...");

  const sameReply =
    original.reply.toLowerCase() ===
    replayed.reply.toLowerCase();

  const sameRead =
    original.read.toLowerCase() ===
    replayed.read.toLowerCase();

  console.log("Same prompt:", sameRead);
  console.log("Same reply:", sameReply);

  console.log("\n========================");

  if (sameReply && sameRead) {
    console.log("REPLAY VERIFIED!");
  } else {
    console.log("REPLAY VERIFICATION FAILED!");
  }

  console.log("========================");
}

main().catch((error) => {
  console.error("\nTEST FAILED:");
  console.error(error);
  process.exitCode = 1;
});

