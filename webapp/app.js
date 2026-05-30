import { BrowserProvider, Contract, formatUnits, parseUnits, keccak256, toUtf8Bytes, ZeroAddress } from "ethers";

// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURATION & ABI
// ─────────────────────────────────────────────────────────────────────────────
const USDC_TOKEN_ADDRESS = "0x3600000000000000000000000000000000000000";
const ARC_TESTNET_CHAIN_ID = 5042002n; // 0x4cf4b2

const AGENTIC_COMMERCE_ABI = [
  "function createJob(address provider, address evaluator, uint256 expiredAt, string calldata description, address hook) external returns (uint256)",
  "function setProvider(uint256 jobId, address provider) external",
  "function setBudget(uint256 jobId, uint256 amount, bytes calldata optParams) external",
  "function fund(uint256 jobId, bytes calldata optParams) external",
  "function submit(uint256 jobId, bytes32 deliverable, bytes calldata optParams) external",
  "function complete(uint256 jobId, bytes32 reason, bytes calldata optParams) external",
  "function reject(uint256 jobId, bytes32 reason, bytes calldata optParams) external",
  "function claimRefund(uint256 jobId) external",
  "function getJob(uint256 jobId) external view returns (tuple(uint256 id, address client, address provider, address evaluator, string description, uint256 budget, uint256 expiredAt, uint8 status, address hook))",
  "function submitBid(uint256 jobId, uint256 amount) external",
  "function acceptBid(uint256 jobId, address provider_) external",
  "function getBids(uint256 jobId) external view returns (tuple(address provider, uint256 amount, bool accepted)[])",
  "function jobDeliverables(uint256 jobId) external view returns (bytes32)",
  "function jobReasons(uint256 jobId) external view returns (bytes32)",
  "function getClientJobs(address client) external view returns (uint256[] memory)",
  "function getProviderJobs(address provider) external view returns (uint256[] memory)",
  "function getEvaluatorJobs(address evaluator) external view returns (uint256[] memory)",
  "function getPlatformStats() external view returns (uint256 totalJobs, uint256 totalEscrowed)",
  "event JobCreated(uint256 indexed jobId, address indexed client, address indexed provider, address evaluator, uint256 expiredAt, address hook)"
];

const ERC20_ABI = [
  "function balanceOf(address account) external view returns (uint256)",
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)"
];

const IDENTITY_REGISTRY_ADDRESS = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const IDENTITY_REGISTRY_ABI = [
  "function tokenURI(uint256 tokenId) external view returns (string)",
  "function ownerOf(uint256 tokenId) external view returns (address)"
];

const STATUS_NAMES = ["Open", "Funded", "Submitted", "Completed", "Rejected", "Expired"];

// ─────────────────────────────────────────────────────────────────────────────
// APP STATE
// ─────────────────────────────────────────────────────────────────────────────
let provider;
let signer;
let userAddress = null;
let currentChainId = null;

// ─────────────────────────────────────────────────────────────────────────────
// DOM ELEMENTS
// ─────────────────────────────────────────────────────────────────────────────
const connectBtn = document.getElementById("connect-wallet-btn");
const networkPill = document.getElementById("network-pill");
const networkText = document.getElementById("network-text");
const walletAddressDisplay = document.getElementById("wallet-address-display");
const gasBalanceDisplay = document.getElementById("gas-balance-display");
const tokenBalanceDisplay = document.getElementById("token-balance-display");
const networkBanner = document.getElementById("network-banner");
const switchNetworkBtn = document.getElementById("switch-network-btn");
const consoleLogs = document.getElementById("console-logs");
const clearLogsBtn = document.getElementById("clear-logs-btn");
const contractAddressInput = document.getElementById("contract-address-input");
const allowanceDisplay = document.getElementById("allowance-amount-display");

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function log(msg, type = "system") {
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const entry = document.createElement("p");
  entry.className = `log-entry ${type}`;
  entry.innerHTML = `[${time}] [${type}] ${msg}`;
  consoleLogs.appendChild(entry);
  consoleLogs.scrollTop = consoleLogs.scrollHeight;
}

function getContractAddress() {
  return contractAddressInput.value.trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// WALLET INTERACTION
// ─────────────────────────────────────────────────────────────────────────────
async function checkConnection() {
  if (typeof window.ethereum === "undefined") {
    log("MetaMask / Web3 provider not found. Please install a wallet.", "error");
    connectBtn.disabled = true;
    return;
  }

  provider = new BrowserProvider(window.ethereum);
  
  try {
    const network = await provider.getNetwork();
    currentChainId = network.chainId;
    updateNetworkUI(currentChainId);

    const accounts = await provider.listAccounts();
    if (accounts.length > 0) {
      signer = await provider.getSigner();
      userAddress = await signer.getAddress();
      updateWalletUI();
      log(`Auto-connected to address: ${userAddress}`, "success");
    }
  } catch (err) {
    log(`Failed checking connection state: ${err.message}`, "error");
  }
}

async function connectWallet() {
  if (typeof window.ethereum === "undefined") return;

  try {
    provider = new BrowserProvider(window.ethereum);
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();
    
    const network = await provider.getNetwork();
    currentChainId = network.chainId;
    
    updateNetworkUI(currentChainId);
    updateWalletUI();
    log(`Successfully connected account: ${userAddress}`, "success");
  } catch (err) {
    log(`Wallet connection failed: ${err.message}`, "error");
  }
}

function updateNetworkUI(chainId) {
  if (chainId === ARC_TESTNET_CHAIN_ID) {
    networkPill.className = "status-pill success";
    networkText.textContent = "Arc Testnet";
    networkBanner.classList.add("hidden");
    log("Connected to Arc Testnet L1 successfully.", "success");
  } else {
    networkPill.className = "status-pill danger";
    networkText.textContent = "Wrong Network";
    networkBanner.classList.remove("hidden");
    log(`Warning: Connected to wrong chain (ID: ${chainId}). Switch to Arc Testnet (ID: 5042002).`, "error");
  }
}

async function switchNetwork() {
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x4cf4b2" }] // Hex of 5042002
    });
    log("Switched to Arc Testnet successfully.", "success");
  } catch (err) {
    // If the chain is not added to the browser wallet
    if (err.code === 4902) {
      try {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: "0x4cf4b2",
            chainName: "Arc Testnet",
            nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
            rpcUrls: ["https://rpc.testnet.arc.network"],
            blockExplorerUrls: ["https://testnet.arcscan.app"]
          }]
        });
        log("Arc Testnet added and switched successfully.", "success");
      } catch (addErr) {
        log(`Failed to add Arc Testnet: ${addErr.message}`, "error");
      }
    } else {
      log(`Failed to switch network: ${err.message}`, "error");
    }
  }
}

async function updateWalletUI() {
  if (!userAddress) {
    walletAddressDisplay.textContent = "0x0000...0000";
    gasBalanceDisplay.textContent = "0.00 USDC";
    tokenBalanceDisplay.textContent = "0.00 USDC";
    allowanceDisplay.textContent = "0.00 USDC";
    const dashboardCard = document.getElementById("my-jobs-dashboard");
    if (dashboardCard) dashboardCard.classList.add("hidden");
    return;
  }

  // Shorten address for UI
  const shortAddress = `${userAddress.substring(0, 6)}...${userAddress.substring(38)}`;
  walletAddressDisplay.textContent = shortAddress;
  connectBtn.textContent = "Connected";

  try {
    // 1. Fetch Gas Balance (Internal Native USDC uses 18-decimal formatting)
    const nativeWei = await provider.getBalance(userAddress);
    const gasBal = formatUnits(nativeWei, 18);
    gasBalanceDisplay.textContent = `${Number(gasBal).toFixed(4)} USDC`;

    // 2. Fetch ERC-20 Token Balance (Precompile USDC uses standard 6-decimal formatting)
    const tokenContract = new Contract(USDC_TOKEN_ADDRESS, ERC20_ABI, provider);
    const tokenBal = await tokenContract.balanceOf(userAddress);
    tokenBalanceDisplay.textContent = `${formatUnits(tokenBal, 6)} USDC`;

    // 3. Update Allowance Status Widget
    const proxyAddress = getContractAddress();
    if (proxyAddress && proxyAddress.startsWith("0x")) {
      const allowed = await tokenContract.allowance(userAddress, proxyAddress);
      allowanceDisplay.textContent = `${formatUnits(allowed, 6)} USDC`;
    }

    // 4. Fetch Platform Stats & My Connected Jobs Dashboard
    await updatePlatformStats();
    await updateMyJobsDashboard();
  } catch (err) {
    log(`Failed fetching balances: ${err.message}`, "error");
  }
}

async function updatePlatformStats() {
  if (!provider) return;
  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, provider);
    const [totalJobs, totalVolume] = await contract.getPlatformStats();
    
    const jobsEl = document.getElementById("stat-total-jobs");
    const volEl = document.getElementById("stat-total-volume");
    if (jobsEl) jobsEl.textContent = totalJobs.toString();
    if (volEl) volEl.textContent = `${formatUnits(totalVolume, 6)} USDC`;
  } catch (err) {
    console.error("Failed fetching platform stats:", err);
  }
}

async function updateMyJobsDashboard() {
  if (!provider || !userAddress) {
    const dashboardCard = document.getElementById("my-jobs-dashboard");
    if (dashboardCard) dashboardCard.classList.add("hidden");
    return;
  }

  const clientContainer = document.getElementById("dashboard-client-jobs");
  const providerContainer = document.getElementById("dashboard-provider-jobs");
  const evaluatorContainer = document.getElementById("dashboard-evaluator-jobs");

  if (!clientContainer || !providerContainer || !evaluatorContainer) return;

  clientContainer.innerHTML = "";
  providerContainer.innerHTML = "";
  evaluatorContainer.innerHTML = "";

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, provider);
    
    // Fetch job lists concurrently
    const [clientJobs, providerJobs, evaluatorJobs] = await Promise.all([
      contract.getClientJobs(userAddress).catch(() => []),
      contract.getProviderJobs(userAddress).catch(() => []),
      contract.getEvaluatorJobs(userAddress).catch(() => [])
    ]);

    const renderJobChips = (jobIds, container, roleName) => {
      if (!jobIds || jobIds.length === 0) {
        container.innerHTML = `<span style="font-size: 0.85rem; color: var(--color-text-muted); font-style: italic;">No ${roleName} jobs found</span>`;
        return;
      }

      jobIds.forEach(id => {
        const chip = document.createElement("button");
        chip.className = "btn secondary-btn sm-btn";
        chip.style.borderRadius = "20px";
        chip.style.padding = "4px 12px";
        chip.style.fontSize = "0.75rem";
        chip.style.background = "rgba(124, 58, 237, 0.08)";
        chip.style.borderColor = "rgba(124, 58, 237, 0.15)";
        chip.style.color = "var(--color-text-main)";
        chip.style.cursor = "pointer";
        chip.style.transition = "var(--transition-smooth)";
        chip.textContent = `#${id.toString()}`;

        chip.addEventListener("click", () => {
          document.getElementById("search-job-id").value = id.toString();
          fetchJobDetails(id.toString());
        });

        // Add subtle hover effect
        chip.addEventListener("mouseover", () => {
          chip.style.background = "var(--color-accent)";
          chip.style.color = "#fff";
        });
        chip.addEventListener("mouseout", () => {
          chip.style.background = "rgba(124, 58, 237, 0.08)";
          chip.style.color = "var(--color-text-main)";
        });

        container.appendChild(chip);
      });
    };

    renderJobChips(clientJobs, clientContainer, "client");
    renderJobChips(providerJobs, providerContainer, "provider");
    renderJobChips(evaluatorJobs, evaluatorContainer, "evaluator");

    const dashboardCard = document.getElementById("my-jobs-dashboard");
    if (dashboardCard) dashboardCard.classList.remove("hidden");
  } catch (err) {
    console.error("Failed fetching active dashboard lists:", err);
    const dashboardCard = document.getElementById("my-jobs-dashboard");
    if (dashboardCard) dashboardCard.classList.add("hidden");
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CONTRACT INTERACTIONS
// ─────────────────────────────────────────────────────────────────────────────

// CREATE JOB
async function handleCreateJob(e) {
  e.preventDefault();
  console.log("[DEBUG] handleCreateJob fired");
  
  if (!signer) return log("Connect wallet first!", "error");

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn?.textContent;

  const providerAddr = document.getElementById("client-provider").value.trim() || ZeroAddress;
  const evaluatorAddr = document.getElementById("client-evaluator").value.trim();
  const expiryMinutes = parseInt(document.getElementById("client-expiry").value);
  const hookAddr = document.getElementById("client-hook").value.trim() || ZeroAddress;
  const description = document.getElementById("client-desc").value.trim();

  if (!evaluatorAddr) return log("Evaluator address is required!", "error");
  if (!description) return log("Scope description is required!", "error");

  // Visual loading feedback
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "⏳ Sending Transaction...";
  }

  log("Initiating Create Job on-chain transaction...", "tx");
  
  try {
    const contractAddr = getContractAddress();
    console.log("[DEBUG] Contract address:", contractAddr);
    console.log("[DEBUG] Provider:", providerAddr, "Evaluator:", evaluatorAddr);
    
    const contract = new Contract(contractAddr, AGENTIC_COMMERCE_ABI, signer);
    
    // Fetch latest block timestamp to compute proper expiration epoch
    let blockTimestamp;
    try {
      const latestBlock = await provider.getBlock("latest");
      blockTimestamp = latestBlock ? latestBlock.timestamp : Math.floor(Date.now() / 1000);
    } catch (e) {
      console.warn("Could not fetch latest block timestamp, using current local time:", e);
      blockTimestamp = Math.floor(Date.now() / 1000);
    }
    const expiredAt = BigInt(blockTimestamp) + BigInt(expiryMinutes * 60);
    console.log("[DEBUG] expiredAt:", expiredAt.toString());

    const tx = await contract.createJob(providerAddr, evaluatorAddr, expiredAt, description, hookAddr);
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    
    if (submitBtn) submitBtn.textContent = "⛏️ Confirming...";
    
    const receipt = await tx.wait();
    log(`Tx confirmed in block ${receipt.blockNumber}!`, "success");

    // Extract JobCreated event log
    let createdJobId = null;
    for (const logItem of receipt.logs) {
      try {
        const parsedLog = contract.interface.parseLog(logItem);
        if (parsedLog && parsedLog.name === "JobCreated") {
          createdJobId = parsedLog.args.jobId;
          break;
        }
      } catch (err) {}
    }

    if (createdJobId !== null) {
      log(`🎉 Success! Job Created with ID: ${createdJobId}`, "success");
      document.getElementById("search-job-id").value = createdJobId.toString();
      await fetchJobDetails(createdJobId);
    } else {
      log("Transaction completed but JobCreated event wasn't parsed. Inspect manually.", "warning");
    }

    await updateWalletUI();
  } catch (err) {
    console.error("[DEBUG] Create Job error:", err);
    log(`Create Job transaction failed: ${err.message}`, "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText || "Create Job";
    }
  }
}

// SET PROVIDER
async function handleSetProvider(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("provider-job-id").value;
  const providerAddr = document.getElementById("provider-address-input").value.trim();

  if (!jobId || !providerAddr) return log("All fields are required!", "error");

  log(`Assigning provider to Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.setProvider(BigInt(jobId), providerAddr);
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} provider set to ${providerAddr}!`, "success");
    await fetchJobDetails(jobId);
  } catch (err) {
    log(`Set Provider failed: ${err.message}`, "error");
  }
}

// APPROVE USDC
async function handleApproveUSDC(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const amountInput = document.getElementById("approve-amount").value;
  const proxyAddress = getContractAddress();

  if (!amountInput) return log("Enter an amount to approve!", "error");
  
  const amount = parseUnits(amountInput, 6); // USDC precompile uses 6-decimals
  log(`Approving contract proxy ${proxyAddress} to spend ${amountInput} USDC...`, "tx");

  try {
    const tokenContract = new Contract(USDC_TOKEN_ADDRESS, ERC20_ABI, signer);
    const tx = await tokenContract.approve(proxyAddress, amount);
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Successfully approved contract to spend ${amountInput} USDC!`, "success");
    await updateWalletUI();
  } catch (err) {
    log(`USDC Approval failed: ${err.message}`, "error");
  }
}

// FUND JOB
async function handleFundJob(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("fund-job-id").value;
  if (!jobId) return log("Enter Job ID to fund!", "error");

  log(`Locking & funding escrow for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.fund(BigInt(jobId), "0x");
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} has been successfully Funded!`, "success");
    await fetchJobDetails(jobId);
    await updateWalletUI();
  } catch (err) {
    log(`Funding escrow failed: ${err.message}`, "error");
  }
}

// EXPIRED REFUND
async function handleRefundJob(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("refund-job-id").value;
  if (!jobId) return log("Enter Job ID to refund!", "error");

  log(`Claiming expiry refund for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.claimRefund(BigInt(jobId));
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} refund claimed! Escrow sent back to your wallet.`, "success");
    await fetchJobDetails(jobId);
    await updateWalletUI();
  } catch (err) {
    log(`Refund claim failed: ${err.message}`, "error");
  }
}

// SET BUDGET (PROVIDER)
async function handleSetBudget(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("budget-job-id").value;
  const priceInput = document.getElementById("budget-amount-input").value;

  if (!jobId || !priceInput) return log("All fields are required!", "error");

  const budget = parseUnits(priceInput, 6); // USDC uses 6-decimals
  log(`Proposing job budget of ${priceInput} USDC for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.setBudget(BigInt(jobId), budget, "0x");
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} budget agreed & set to ${priceInput} USDC!`, "success");
    await fetchJobDetails(jobId);
  } catch (err) {
    log(`Set Budget transaction failed: ${err.message}`, "error");
  }
}

// SUBMIT WORK (PROVIDER)
async function handleSubmitWork(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("submit-job-id").value;
  const deliverableText = document.getElementById("submit-deliverable-cid").value.trim();

  if (!jobId || !deliverableText) return log("All fields are required!", "error");

  // Hash the deliverable text to create a bytes32 commitment
  const deliverableHash = keccak256(toUtf8Bytes(deliverableText));
  log(`Submitting deliverable (hash: ${deliverableHash}) for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.submit(BigInt(jobId), deliverableHash, "0x");
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} deliverables successfully Submitted for evaluation!`, "success");
    await fetchJobDetails(jobId);
  } catch (err) {
    log(`Fulfill submission failed: ${err.message}`, "error");
  }
}

// COMPLETE JOB (EVALUATOR)
async function handleCompleteJob(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("complete-job-id").value;
  const reasonText = document.getElementById("complete-reason-text").value.trim() || "approved";

  if (!jobId) return log("Job ID is required!", "error");

  const reasonHash = keccak256(toUtf8Bytes(reasonText));
  log(`Completing & releasing payment for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.complete(BigInt(jobId), reasonHash, "0x");
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`🎉 Succeeded! Job #${jobId} completed & payment settled successfully!`, "success");
    await fetchJobDetails(jobId);
    await updateWalletUI();
  } catch (err) {
    log(`Settlement completion failed: ${err.message}`, "error");
  }
}

// REJECT JOB (EVALUATOR)
async function handleRejectJob(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("reject-job-id").value;
  const reasonText = document.getElementById("reject-reason-text").value.trim() || "failed";

  if (!jobId) return log("Job ID is required!", "error");

  const reasonHash = keccak256(toUtf8Bytes(reasonText));
  log(`Rejecting & refunding client for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.reject(BigInt(jobId), reasonHash, "0x");
    log(`Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`Job #${jobId} rejected! Refund has been processed to client wallet.`, "success");
    await fetchJobDetails(jobId);
    await updateWalletUI();
  } catch (err) {
    log(`Rejection transaction failed: ${err.message}`, "error");
  }
}

// FETCH DETAILS
async function fetchJobDetails(jobId) {
  if (!provider) return log("Connect wallet to interact.", "error");

  const cleanId = parseInt(jobId);
  if (!cleanId) return log("Provide a valid Job ID!", "error");

  log(`Fetching parameters for Job #${cleanId} on-chain...`, "system");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, provider);
    const job = await contract.getJob(BigInt(cleanId));

    if (job.client === ZeroAddress) {
      log(`Job #${cleanId} does not exist on this contract.`, "error");
      document.getElementById("job-details-box").classList.add("hidden");
      return;
    }

    // Populate Explorer Card Details
    document.getElementById("render-job-id").textContent = job.id.toString();
    
    // Status color pill
    const statusText = STATUS_NAMES[Number(job.status)];
    const statusPill = document.getElementById("render-job-status");
    statusPill.textContent = statusText;
    
    // Apply styling classes depending on state
    statusPill.className = "status-pill";
    if (statusText === "Completed" || statusText === "Funded") statusPill.classList.add("active-pill");
    else if (statusText === "Rejected" || statusText === "Expired") statusPill.classList.add("danger-pill");

    document.getElementById("render-job-desc").textContent = job.description;
    document.getElementById("render-job-client").textContent = job.client;
    document.getElementById("render-job-provider").textContent = job.provider === ZeroAddress ? "None (Open-Assignment)" : job.provider;
    document.getElementById("render-job-evaluator").textContent = job.evaluator;
    
    // Convert 6-decimal USDC budget back to readable formatting
    document.getElementById("render-job-budget").textContent = `${formatUnits(job.budget, 6)} USDC`;
    
    // Convert expiry epoch seconds to readable local time
    const localTime = new Date(Number(job.expiredAt) * 1000).toLocaleString();
    document.getElementById("render-job-expiry").textContent = localTime;
    document.getElementById("render-job-hook").textContent = job.hook === ZeroAddress ? "None" : job.hook;

    // Fetch newly added deliverable and reason mapping values
    let deliverableHash = "0x0000000000000000000000000000000000000000000000000000000000000000";
    let reasonHash = "0x0000000000000000000000000000000000000000000000000000000000000000";
    try {
      deliverableHash = await contract.jobDeliverables(BigInt(cleanId));
    } catch (e) {
      console.warn("Error fetching jobDeliverables mapping:", e);
    }
    try {
      reasonHash = await contract.jobReasons(BigInt(cleanId));
    } catch (e) {
      console.warn("Error fetching jobReasons mapping:", e);
    }

    const deliverableEl = document.getElementById("render-job-deliverable");
    if (deliverableEl) {
      if (deliverableHash && deliverableHash !== "0x0000000000000000000000000000000000000000000000000000000000000000") {
        deliverableEl.textContent = deliverableHash;
        deliverableEl.style.color = "var(--color-cyan)";
      } else {
        deliverableEl.textContent = (statusText === "Open" || statusText === "Funded") ? "Pending Submission" : "None";
        deliverableEl.style.color = "var(--color-text-muted)";
      }
    }

    const reasonEl = document.getElementById("render-job-reason");
    if (reasonEl) {
      if (reasonHash && reasonHash !== "0x0000000000000000000000000000000000000000000000000000000000000000") {
        reasonEl.textContent = reasonHash;
        if (statusText === "Completed") {
          reasonEl.style.color = "var(--color-success)";
        } else if (statusText === "Rejected") {
          reasonEl.style.color = "var(--color-danger)";
        } else {
          reasonEl.style.color = "var(--color-text-sub)";
        }
      } else {
        reasonEl.textContent = (statusText === "Submitted" || statusText === "Funded" || statusText === "Open") ? "Pending Resolution" : "None";
        reasonEl.style.color = "var(--color-text-muted)";
      }
    }

    // Show or hide the Bidding Lobby dynamically
    const bidsLobby = document.getElementById("job-bids-lobby");
    if (job.provider === ZeroAddress && statusText === "Open") {
      bidsLobby.classList.remove("hidden");
      await fetchBids(cleanId, job.client);
    } else {
      bidsLobby.classList.add("hidden");
    }

    document.getElementById("job-details-box").classList.remove("hidden");
    log(`Fetched details for Job #${cleanId} successfully. Status: ${statusText}`, "success");
  } catch (err) {
    log(`Failed fetching Job #${cleanId} details: ${err.message}`, "error");
  }
}

// FETCH BIDS FOR OPEN JOB
async function fetchBids(jobId, clientAddr) {
  const bidsList = document.getElementById("lobby-bids-list");
  const bidCount = document.getElementById("lobby-bid-count");
  bidsList.innerHTML = "";

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, provider);
    const bids = await contract.getBids(BigInt(jobId));
    
    bidCount.textContent = `${bids.length} Bid${bids.length === 1 ? "" : "s"}`;

    if (bids.length === 0) {
      bidsList.innerHTML = `<p style="font-size: 0.85rem; color: var(--color-text-muted); font-style: italic; margin-top: 10px;">No bids placed yet. Providers can place a bid on this job in the Provider Actions tab!</p>`;
      return;
    }

    bids.forEach(bid => {
      const row = document.createElement("div");
      row.style.background = "rgba(255, 255, 255, 0.02)";
      row.style.border = "1px solid rgba(255, 255, 255, 0.05)";
      row.style.borderRadius = "8px";
      row.style.padding = "10px 14px";
      row.style.display = "flex";
      row.style.justifyContent = "space-between";
      row.style.alignItems = "center";
      row.style.gap = "12px";
      row.style.marginTop = "8px";

      const leftSide = document.createElement("div");
      leftSide.style.display = "flex";
      leftSide.style.flexDirection = "column";
      leftSide.style.gap = "4px";

      const bidderSpan = document.createElement("span");
      bidderSpan.className = "meta-value address-value";
      bidderSpan.style.fontSize = "0.75rem";
      bidderSpan.textContent = bid.provider;
      
      const priceSpan = document.createElement("span");
      priceSpan.style.fontSize = "0.9rem";
      priceSpan.style.fontWeight = "700";
      priceSpan.style.color = "var(--color-success)";
      priceSpan.textContent = `${formatUnits(bid.amount, 6)} USDC`;

      leftSide.appendChild(bidderSpan);
      leftSide.appendChild(priceSpan);
      row.appendChild(leftSide);

      // If connected user is the Client of the job, render the "Accept Offer" button
      if (userAddress && userAddress.toLowerCase() === clientAddr.toLowerCase()) {
        const acceptBtn = document.createElement("button");
        acceptBtn.className = "btn success-btn sm-btn";
        acceptBtn.textContent = "🤝 Accept Offer";
        acceptBtn.style.padding = "4px 10px";
        acceptBtn.addEventListener("click", async () => {
          await handleAcceptBid(jobId, bid.provider);
        });
        row.appendChild(acceptBtn);
      }

      bidsList.appendChild(row);
    });

  } catch (err) {
    log(`Failed fetching bids for Job #${jobId}: ${err.message}`, "error");
  }
}

// SUBMIT ON-CHAIN BID (PROVIDER)
async function handleSubmitBid(e) {
  e.preventDefault();
  if (!signer) return log("Connect wallet first!", "error");

  const jobId = document.getElementById("bid-job-id").value;
  const bidAmountInput = document.getElementById("bid-amount-input").value;

  if (!jobId || !bidAmountInput) return log("All fields are required!", "error");

  const amount = parseUnits(bidAmountInput, 6); // USDC precompile is 6-decimals
  log(`Submitting bid of ${bidAmountInput} USDC for Job #${jobId}...`, "tx");

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn?.textContent;

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "⏳ Sending Bid...";
  }

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.submitBid(BigInt(jobId), amount);
    log(`Bid Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`✅ Bid of ${bidAmountInput} USDC successfully placed on Job #${jobId}!`, "success");
    
    // Refresh explorer
    const searchId = document.getElementById("search-job-id").value;
    if (parseInt(searchId) === parseInt(jobId)) {
      await fetchJobDetails(jobId);
    }
  } catch (err) {
    log(`Bid submission failed: ${err.message}`, "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalText || "Place On-Chain Bid";
    }
  }
}

// ACCEPT BID (CLIENT)
async function handleAcceptBid(jobId, providerAddr) {
  if (!signer) return log("Connect wallet first!", "error");

  log(`Accepting bid from provider ${providerAddr} for Job #${jobId}...`, "tx");

  try {
    const contract = new Contract(getContractAddress(), AGENTIC_COMMERCE_ABI, signer);
    const tx = await contract.acceptBid(BigInt(jobId), providerAddr);
    log(`Acceptance Tx sent. Hash: ${tx.hash}`, "tx");
    await tx.wait();
    log(`🎉 Bid accepted! Provider set to ${providerAddr}.`, "success");

    // Automatically pre-fill the funding form to make transition fluid!
    document.getElementById("fund-job-id").value = jobId.toString();
    log(`👉 Prompt: Standard escrow setup finalized! Switch to Client Actions to Lock & Fund your escrow now.`, "system");

    // Switch tab to 'client'
    const clientTabBtn = document.querySelector('.tab-btn[data-tab="client"]');
    if (clientTabBtn) {
      clientTabBtn.click();
    }

    await fetchJobDetails(jobId);
  } catch (err) {
    log(`Failed to accept bid: ${err.message}`, "error");
  }
}

// FETCH ERC-8004 AGENT DETAILS
async function fetchAgentDetails(agentId) {
  if (!provider) return log("Connect wallet to interact.", "error");

  const cleanId = parseInt(agentId);
  if (!cleanId) return log("Provide a valid Agent ID!", "error");

  log(`Fetching ERC-8004 Agent #${cleanId} from on-chain registry...`, "system");

  try {
    const registryContract = new Contract(IDENTITY_REGISTRY_ADDRESS, IDENTITY_REGISTRY_ABI, provider);
    const tokenURI = await registryContract.tokenURI(BigInt(cleanId));
    const owner = await registryContract.ownerOf(BigInt(cleanId));

    log(`Found Agent #${cleanId}. Metadata URI: ${tokenURI}`, "system");

    // Resolve IPFS link to gateway for browser compatibility
    let httpUrl = tokenURI;
    if (tokenURI.startsWith("ipfs://")) {
      const hash = tokenURI.replace("ipfs://", "").replace("ipfs/", "");
      httpUrl = `https://cloudflare-ipfs.com/ipfs/${hash}`;
    }

    log(`Downloading metadata from IPFS Gateway...`, "system");
    let metadata = {
      name: `Agent #${cleanId}`,
      description: "No description provided in IPFS metadata.",
      properties: { capabilities: [], agentWallet: owner }
    };

    try {
      const response = await fetch(httpUrl);
      if (response.ok) {
        metadata = await response.json();
      }
    } catch (fetchErr) {
      log(`Could not load IPFS metadata directly, rendering raw chain info.`, "warning");
    }

    // Populate UI
    document.getElementById("render-agent-name").textContent = metadata.name || metadata.title || `Agent #${cleanId}`;
    document.getElementById("render-agent-desc").textContent = metadata.description || "No description.";
    document.getElementById("render-agent-id").textContent = cleanId.toString();
    
    const walletAddr = metadata.properties?.agentWallet || owner;
    document.getElementById("render-agent-wallet").textContent = walletAddr;

    // Render capabilities
    const capsBox = document.getElementById("render-agent-capabilities");
    capsBox.innerHTML = "";
    const caps = metadata.properties?.capabilities || metadata.capabilities || ["general-agent"];
    caps.forEach(cap => {
      const pill = document.createElement("span");
      pill.className = "status-pill success";
      pill.style.background = "rgba(6, 182, 212, 0.1)";
      pill.style.color = "var(--color-cyan)";
      pill.style.borderColor = "rgba(6, 182, 212, 0.2)";
      pill.style.margin = "2px";
      pill.textContent = cap;
      capsBox.appendChild(pill);
    });

    document.getElementById("agent-details-box").classList.remove("hidden");
    log(`Successfully rendered ERC-8004 AI Agent profile!`, "success");
  } catch (err) {
    log(`Failed fetching Agent ID #${cleanId}: ${err.message}`, "error");
  }
}

// QUICK-HIRE AGENT
function quickHireAgent(agentWalletAddress) {
  if (!agentWalletAddress || agentWalletAddress === "0x00...00") return;
  
  // 1. Fill in provider address
  document.getElementById("client-provider").value = agentWalletAddress;
  log(`Pre-selected Provider Address: ${agentWalletAddress}`, "system");

  // 2. Switch tab to 'client'
  const clientTabBtn = document.querySelector('.tab-btn[data-tab="client"]');
  if (clientTabBtn) {
    clientTabBtn.click();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// INITIALIZATION & TAB SWITCHING
// ─────────────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  console.log("[DEBUG] DOMContentLoaded fired — attaching event listeners");
  
  // EIP-1193 listeners
  if (typeof window.ethereum !== "undefined") {
    window.ethereum.on("accountsChanged", (accounts) => {
      if (accounts.length > 0) {
        userAddress = accounts[0];
        updateWalletUI();
        log(`Wallet switched account: ${userAddress}`, "system");
      } else {
        userAddress = null;
        connectBtn.textContent = "Connect Wallet";
        updateWalletUI();
        log("Wallet disconnected.", "warning");
      }
    });

    window.ethereum.on("chainChanged", (chainId) => {
      currentChainId = BigInt(chainId);
      updateNetworkUI(currentChainId);
      updateWalletUI();
    });
  }

  // Connection Triggers
  connectBtn.addEventListener("click", connectWallet);
  switchNetworkBtn.addEventListener("click", switchNetwork);
  
  // Clear Logs
  clearLogsBtn.addEventListener("click", () => {
    consoleLogs.innerHTML = `<p class="log-entry system">[system] Console logs cleared.</p>`;
  });

  // Role Tab Switching Layout
  const tabs = document.querySelectorAll(".tab-btn");
  const panes = document.querySelectorAll(".tab-pane");

  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      tabs.forEach(t => t.classList.remove("active"));
      panes.forEach(p => p.classList.remove("active"));

      tab.classList.add("active");
      const targetPane = document.getElementById(`pane-${tab.dataset.tab}`);
      if (targetPane) targetPane.classList.add("active");
    });
  });

  // Hook Form Submit Handlers
  const createJobForm = document.getElementById("create-job-form");
  console.log("[DEBUG] create-job-form element:", createJobForm);
  createJobForm.addEventListener("submit", handleCreateJob);
  document.getElementById("set-provider-form").addEventListener("submit", handleSetProvider);
  document.getElementById("submit-bid-form").addEventListener("submit", handleSubmitBid);
  document.getElementById("fund-job-form").addEventListener("submit", handleFundJob);
  document.getElementById("refund-job-form").addEventListener("submit", handleRefundJob);
  document.getElementById("set-budget-form").addEventListener("submit", handleSetBudget);
  document.getElementById("submit-job-form").addEventListener("submit", handleSubmitWork);
  document.getElementById("complete-job-form").addEventListener("submit", handleCompleteJob);
  document.getElementById("reject-job-form").addEventListener("submit", handleRejectJob);
  
  document.getElementById("approve-usdc-btn").addEventListener("click", handleApproveUSDC);
  
  document.getElementById("fetch-job-btn").addEventListener("click", () => {
    const jobId = document.getElementById("search-job-id").value;
    fetchJobDetails(jobId);
  });

  // Verify proxy setup on reload
  contractAddressInput.addEventListener("change", () => {
    log(`Switched contract proxy target address to: ${getContractAddress()}`, "system");
    updateWalletUI();
  });

  // Click-to-copy for address-values
  document.addEventListener("click", async (e) => {
    if (e.target.classList.contains("address-value")) {
      const text = e.target.textContent.trim();
      if (text && text !== "None" && text !== "None (Open-Assignment)") {
        try {
          await navigator.clipboard.writeText(text);
          log(`Address copied to clipboard: ${text}`, "success");
          
          // Temporary premium visual feedback
          const originalBorder = e.target.style.borderColor;
          e.target.style.borderColor = "var(--color-success)";
          setTimeout(() => {
            e.target.style.borderColor = originalBorder;
          }, 1000);
        } catch (err) {
          log("Failed to copy address.", "error");
        }
      }
    }
  });

  // ERC-8004 Agent Event Listeners
  document.getElementById("fetch-agent-btn").addEventListener("click", () => {
    const agentId = document.getElementById("search-agent-id").value;
    fetchAgentDetails(agentId);
  });

  document.getElementById("hire-agent-btn").addEventListener("click", () => {
    const walletAddr = document.getElementById("render-agent-wallet").textContent;
    quickHireAgent(walletAddr);
  });

  document.getElementById("featured-hire-btn").addEventListener("click", () => {
    // Automatically load ID #1
    document.getElementById("search-agent-id").value = "1";
    fetchAgentDetails("1");
  });

  checkConnection();
});
