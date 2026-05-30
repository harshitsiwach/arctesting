import { JsonRpcProvider, Wallet, Contract, parseAbiItem } from "ethers";

const ARC_RPC_URL = "https://rpc.testnet.arc.network";
const IDENTITY_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e";

const ERC8004_ABI = [
  "function register(string calldata metadataURI) external",
  "function ownerOf(uint256 tokenId) external view returns (address)",
  "function tokenURI(uint256 tokenId) external view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];

// Example pre-uploaded ERC-8004 IPFS Metadata URI representing the Video Clipping Agent
const AGENT_METADATA_URI = "ipfs://bafkreibdi6623n3xpf7ymk62ckb4bo75o3qemwkpfvp5i25j66itxvsoei";

async function main() {
  console.log("=========================================");
  console.log("   🤖 Registering AI Agent on ERC-8004   ");
  console.log("=========================================");

  const provider = new JsonRpcProvider(ARC_RPC_URL);

  const agentPrivateKey = process.env.AGENT_PRIVATE_KEY;
  if (!agentPrivateKey) {
    console.error("❌ Error: AGENT_PRIVATE_KEY environment variable is required to register!");
    console.log("👉 Please run the agent first to generate a private key, or supply your own.");
    process.exit(1);
  }

  const wallet = new Wallet(agentPrivateKey, provider);
  console.log(`🤖 Agent Address: ${wallet.address}`);

  const registryContract = new Contract(IDENTITY_REGISTRY, ERC8004_ABI, wallet);

  console.log(`📡 Calling register("${AGENT_METADATA_URI}") on IdentityRegistry...`);
  try {
    const tx = await registryContract.register(AGENT_METADATA_URI);
    console.log(`Tx sent. Hash: ${tx.hash}`);
    console.log("⛏️ Waiting for transaction to confirm on Arc...");
    const receipt = await tx.wait();
    console.log(`✅ Confirmed in block ${receipt.blockNumber}!`);

    // Parse logs to find standard ERC-721 Transfer event representing the minted NFT
    let agentId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = registryContract.interface.parseLog(log);
        if (parsed && parsed.name === "Transfer") {
          agentId = parsed.args.tokenId;
          break;
        }
      } catch (err) {}
    }

    if (agentId !== null) {
      console.log("\n=========================================");
      console.log(`🎉 SUCCESS: Agent Registered on Arc Testnet!`);
      console.log(`🆔 Agent Token ID (Agent ID): ${agentId.toString()}`);
      console.log(`🔑 Owner Wallet:              ${wallet.address}`);
      console.log(`📄 Metadata URI:              ${AGENT_METADATA_URI}`);
      console.log("=========================================");
    } else {
      console.log("⚠️ Transaction succeeded, but Transfer event could not be parsed. Check on explorer.");
    }
  } catch (err) {
    console.error("❌ Registration failed:", err.message);
  }
}

main().catch((err) => {
  console.error("Fatal registry error:", err);
});
