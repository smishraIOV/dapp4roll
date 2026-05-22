// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {MockSwap} from "../src/MockSwap.sol";

contract MockSwapTest is Test {
    MockERC20 internal tokenLow;
    MockERC20 internal tokenHigh;
    MockSwap internal swap;

    function setUp() public {
        MockERC20 a = new MockERC20("T0", "T0", 1_000 ether);
        MockERC20 b = new MockERC20("T1", "T1", 1_000 ether);
        (tokenLow, tokenHigh) = address(a) < address(b) ? (a, b) : (b, a);
        swap = new MockSwap(address(tokenLow), address(tokenHigh));
        tokenLow.approve(address(swap), type(uint256).max);
        tokenHigh.approve(address(swap), type(uint256).max);
        swap.addLiquidity(100 ether, 200 ether);
    }

    function test_swap0For1_movesReserves() public {
        uint256 out = swap.getAmount1Out(10 ether);
        assertGt(out, 0);
        uint256 highBefore = tokenHigh.balanceOf(address(this));
        swap.swap0For1(10 ether, (out * 99) / 100);
        assertGt(tokenHigh.balanceOf(address(this)), highBefore);
    }

    function test_checkPush0() public {
        uint256 val = swap.checkPush0();
        assertEq(val, 0);
    }
}
