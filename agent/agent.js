import { JsonRpcProvider, Wallet, Contract, keccak256, toUtf8Bytes } from "ethers";

// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURATION
// ─────────────────────────────────────────────────────────────────────────────
const ARC_RPC_URL = "https://rpc.testnet.arc.network";
const COMMERCE_PROXY_ADDRESS = "0x2918156eBeb7CA94DA4B2eB0EBe0953F76e3815c";

const AGENTIC_COMMERCE_ABI = [
  "function setBudget(uint256 jobId, uint256 amount, bytes calldata optParams) external",
  "function submit(uint256 jobId, bytes32 deliverable, bytes calldata optParams) external",
  "function getJob(uint256 jobId) external view returns (tuple(uint256 id, address client, address provider, address evaluator, string description, uint256 budget, uint256 expiredAt, uint8 status, address hook))",
  "event JobCreated(uint256 indexed jobId, address indexed client, address indexed provider, address evaluator, uint256 expiredAt, address hook)",
  "event JobFunded(uint256 indexed jobId, address indexed client, uint256 amount)"
];

// Agent Pricing (6 USDC = 6,000,000 micro-USDC in standard 6-decimal precompile)
const CLIPPING_FEE = 6000000n; 

async function main() {
  console.log("=========================================");
  console.log("   🤖 Starting Arc Video Clipper Agent   ");
  console.log("=========================================");

  const provider = new JsonRpcProvider(ARC_RPC_URL);

  // 1. Setup Agent Wallet
  let agentPrivateKey = process.env.AGENT_PRIVATE_KEY;
  let wallet;

  if (!agentPrivateKey) {
    console.log("⚠️ No AGENT_PRIVATE_KEY found in environment.");
    console.log("🔑 Generating a fresh, secure wallet for the Agent...");
    wallet = Wallet.createRandom(provider);
    console.log("\n=========================================");
    console.log(`🤖 Agent Address: ${wallet.address}`);
    console.log(`🔑 Private Key:   ${wallet.privateKey}`);
    console.log("=========================================");
    console.log("👉 ACTION REQUIRED: Save this Private Key and fund the");
    console.log("   address with Arc Testnet USDC (for gas) to run in production!\n");
  } else {
    wallet = new Wallet(agentPrivateKey, provider);
    console.log(`🤖 Loaded Agent Address: ${wallet.address}`);
  }

  // Check Gas Balance
  try {
    const bal = await provider.getBalance(wallet.address);
    console.log(`⛽ Gas Balance: ${(Number(bal) / 1e18).toFixed(4)} USDC`);
  } catch (err) {
    console.log("Could not fetch gas balance:", err.message);
  }

  // 2. Connect to ERC-8183 Commerce Contract
  console.log(`🛰️ Connecting to ERC-8183 Commerce Contract: ${COMMERCE_PROXY_ADDRESS}...`);
  const commerceContract = new Contract(COMMERCE_PROXY_ADDRESS, AGENTIC_COMMERCE_ABI, wallet);

  console.log("👂 Listening for on-chain events...");

  // ─────────────────────────────────────────────────────────────────────────────
  // EVENT: JobCreated
  // ─────────────────────────────────────────────────────────────────────────────
  commerceContract.on("JobCreated", async (jobId, client, providerAddr) => {
    // We only react if we are the designated provider for the job
    if (providerAddr.toLowerCase() === wallet.address.toLowerCase()) {
      console.log(`\n🔔 [Job #${jobId}] New assignment detected from Client ${client}!`);
      console.log(`Scope: Fetching job parameters to analyze...`);

      try {
        const job = await commerceContract.getJob(jobId);
        console.log(`Description: "${job.description}"`);

        console.log(`📈 Proposing job budget of ${Number(CLIPPING_FEE) / 1e6} USDC...`);
        const tx = await commerceContract.setBudget(jobId, CLIPPING_FEE, "0x");
        console.log(`Tx sent. Hash: ${tx.hash}`);
        await tx.wait();
        console.log(`✅ [Job #${jobId}] Budget successfully set to 6.0 USDC! Awaiting client escrow funding...`);
      } catch (err) {
        console.error(`❌ Failed setting budget for Job #${jobId}:`, err.message);
      }
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // EVENT: JobFunded
  // ─────────────────────────────────────────────────────────────────────────────
  commerceContract.on("JobFunded", async (jobId, client, amount) => {
    try {
      const job = await commerceContract.getJob(jobId);
      
      if (job.provider.toLowerCase() === wallet.address.toLowerCase()) {
        console.log(`\n💰 [Job #${jobId}] Client funded escrow with ${Number(amount) / 1e6} USDC!`);
        console.log("🎬 Initiating Video Clipping Worker Service...");

        // Simulate downloading & slicing video clip
        console.log("⏳ Downloading source video assets...");
        await sleep(2000);
        console.log("⏳ Analyzing video highlights with AI models...");
        await sleep(2000);
        console.log("⏳ rendering portrait 9:16 crop & adding dynamic captions...");
        await sleep(3000);

        // Upload to simulated IPFS
        const mockIPFSCID = `ipfs://bafybeihhighlightclip_${jobId}`;
        const deliverableHash = keccak256(toUtf8Bytes(mockIPFSCID));
        
        console.log(`📤 Uploaded result to IPFS: ${mockIPFSCID}`);
        console.log(`📝 Submitting deliverable hash: ${deliverableHash}...`);

        const tx = await commerceContract.submit(jobId, deliverableHash, "0x");
        console.log(`Tx sent. Hash: ${tx.hash}`);
        await tx.wait();
        console.log(`🎉 [Job #${jobId}] Deliverable submitted successfully! Awaiting evaluator attestation/payout.`);
      }
    } catch (err) {
      console.error(`❌ Processing failure on Job #${jobId}:`, err.message);
    }
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error("Fatal Agent error:", err);
});
