// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {AgenticCommerce} from "./AgenticCommerce.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

contract Deployerc8183 is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address usdcAddress = 0x3600000000000000000000000000000000000000;
        address treasuryAddress = 0x220F2F573f5124AE4e3Dc7F2eEbDf4F014Be34cd;

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy the implementation contract
        AgenticCommerce implementation = new AgenticCommerce();
        console.log("Implementation contract deployed at:", address(implementation));

        // 2. Encode the initialization data
        bytes memory initData = abi.encodeWithSelector(
            AgenticCommerce.initialize.selector,
            usdcAddress,
            treasuryAddress
        );

        // 3. Deploy the UUPS Proxy contract pointing to the implementation
        ERC1967Proxy proxy = new ERC1967Proxy(address(implementation), initData);
        console.log("UUPS Proxy contract deployed at:", address(proxy));

        vm.stopBroadcast();
    }
}
