# POIDH Oracle — The Pixel Court (ChatEVM x POIDH #1601)

An Ace-Attorney-inspired onchain evidence courtroom built for poidh Bounty #1601:
https://poidh.xyz/base/bounty/1601

## How It Integrates Both Projects
- poidh (https://poidh.xyz): Loads live bounty & claim data from https://poidh.xyz/base/bounty/1601/data, parses bounty requirements, extracts participant evidence links (live site, GitHub repo, docs, visual proof), and verifies reachability.
- ChatEVM (https://chatevm.abxfs.app by @RyleyOh): Distills each claim's title into ChatEVM's 12-token BPE window and calls card(), chat(bytes), and replay(bytes,bytes32) directly on Ethereum Mainnet (0x3165Ad535cFde975687fcB1999a7b6F8E9b1C6D0) via free eth_call, returning verbatim testimony, L1 block number, seed, and a copyable Foundry cast call proof.

## Contracts Referenced
- ChatEVM (Ethereum Mainnet): 0x3165Ad535cFde975687fcB1999a7b6F8E9b1C6D0
- poidh v3 (Base): 0x5555Fa783936C260f77385b4E153B9725feF1719

## Local Development
    npm install
    npm run dev
    npm run build

## License
MIT
