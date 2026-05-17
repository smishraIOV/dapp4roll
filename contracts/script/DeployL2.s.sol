// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockSwap} from "../src/MockSwap.sol";

/// @notice OP Stack: create L2 mintable ERC20s linked to L1 remote tokens, then deploy MockSwap.
/// @dev Factory predeploy may differ by rollup version — override OPTIMISM_MINTABLE_ERC20_FACTORY.
///      If your L2 RPC does not support EIP-1559 fee methods, broadcast with **`--legacy`** (see `./deploy-l2.sh`).
interface IOptimismMintableERC20Factory {
    function createOptimismMintableERC20(address remoteToken, string memory name, string memory symbol)
        external
        returns (address);
}

contract DeployL2 is Script {
    address internal constant DEFAULT_FACTORY = 0x4200000000000000000000000000000000000012;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address l1A = vm.envAddress("L1_TOKEN_A");
        address l1B = vm.envAddress("L1_TOKEN_B");
        address factoryAddr = vm.envOr("OPTIMISM_MINTABLE_ERC20_FACTORY", DEFAULT_FACTORY);

        IOptimismMintableERC20Factory factory = IOptimismMintableERC20Factory(factoryAddr);

        vm.startBroadcast(pk);

        address l2A = factory.createOptimismMintableERC20(l1A, "Mock Token A (L2)", "MTKA-L2");
        address l2B = factory.createOptimismMintableERC20(l1B, "Mock Token B (L2)", "MTKB-L2");

        (address t0, address t1) = l2A < l2B ? (l2A, l2B) : (l2B, l2A);
        MockSwap swap = new MockSwap(t0, t1);

        vm.stopBroadcast();

        console2.log(string.concat("VITE_L2_TOKEN_A=", vm.toString(l2A)));
        console2.log(string.concat("VITE_L2_TOKEN_B=", vm.toString(l2B)));
        console2.log(string.concat("VITE_MOCK_SWAP=", vm.toString(address(swap))));
    }
}
