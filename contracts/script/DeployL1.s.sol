// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockERC20} from "../src/MockERC20.sol";

/// @notice Deploy two MockERC20 tokens on L1 (Rootstock regtest) and mint to deployer.
/// @dev Rootstock L1 has no EIP-1559. When using `forge script ... --broadcast`, pass **`--legacy`**
///      (or run `./deploy-l1.sh`) or the broadcaster fails with `method not found` on fee RPCs.
contract DeployL1 is Script {
    uint256 internal constant INITIAL = 1_000_000 ether;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(pk);

        MockERC20 tokenA = new MockERC20("Mock Token A", "MTKA", INITIAL);
        MockERC20 tokenB = new MockERC20("Mock Token B", "MTKB", INITIAL);

        vm.stopBroadcast();

        // Foundry `DeployL2` reads L1_TOKEN_*; Vite reads VITE_* (repo-root `.env`).
        console2.log(string.concat("L1_TOKEN_A=", vm.toString(address(tokenA))));
        console2.log(string.concat("L1_TOKEN_B=", vm.toString(address(tokenB))));
        console2.log(string.concat("VITE_L1_TOKEN_A=", vm.toString(address(tokenA))));
        console2.log(string.concat("VITE_L1_TOKEN_B=", vm.toString(address(tokenB))));
    }
}
