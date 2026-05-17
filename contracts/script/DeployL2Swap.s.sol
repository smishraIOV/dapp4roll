// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockSwap} from "../src/MockSwap.sol";

/// @notice Deploy only MockSwap when L2 mintable tokens already exist (e.g. after an L2 reset wiped the pool).
/// @dev Set L2_TOKEN_A and L2_TOKEN_B in repo-root `.env` (same addresses as VITE_L2_TOKEN_*).
contract DeployL2Swap is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address l2A = vm.envAddress("L2_TOKEN_A");
        address l2B = vm.envAddress("L2_TOKEN_B");

        (address t0, address t1) = l2A < l2B ? (l2A, l2B) : (l2B, l2A);

        vm.startBroadcast(pk);
        MockSwap swap = new MockSwap(t0, t1);
        vm.stopBroadcast();

        console2.log(string.concat("VITE_MOCK_SWAP=", vm.toString(address(swap))));
    }
}
