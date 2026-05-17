// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @notice Constant-product AMM between two ERC20s (reserve accounting in storage).
contract MockSwap {
    IERC20 public immutable token0;
    IERC20 public immutable token1;

    uint256 public reserve0;
    uint256 public reserve1;

    event Mint(address indexed sender, uint256 amount0, uint256 amount1);
    event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out);

    constructor(address _token0, address _token1) {
        require(_token0 != address(0) && _token1 != address(0), "zero");
        require(_token0 < _token1, "order");
        token0 = IERC20(_token0);
        token1 = IERC20(_token1);
    }

    function addLiquidity(uint256 amount0, uint256 amount1) external {
        require(amount0 > 0 && amount1 > 0, "amounts");
        require(
            token0.transferFrom(msg.sender, address(this), amount0) && token1.transferFrom(msg.sender, address(this), amount1),
            "xfer"
        );
        reserve0 += amount0;
        reserve1 += amount1;
        emit Mint(msg.sender, amount0, amount1);
    }

    /// @dev Swap token0 for token1. `amount0In` pulled from caller; `min1Out` slippage bound.
    function swap0For1(uint256 amount0In, uint256 min1Out) external returns (uint256 amount1Out) {
        require(amount0In > 0 && reserve0 > 0 && reserve1 > 0, "bad");
        amount1Out = (amount0In * reserve1) / (reserve0 + amount0In);
        require(amount1Out >= min1Out, "slippage");
        require(token0.transferFrom(msg.sender, address(this), amount0In), "in");
        require(token1.transfer(msg.sender, amount1Out), "out");
        reserve0 += amount0In;
        reserve1 -= amount1Out;
        emit Swap(msg.sender, amount0In, 0, 0, amount1Out);
    }

    /// @dev Swap token1 for token0.
    function swap1For0(uint256 amount1In, uint256 min0Out) external returns (uint256 amount0Out) {
        require(amount1In > 0 && reserve0 > 0 && reserve1 > 0, "bad");
        amount0Out = (amount1In * reserve0) / (reserve1 + amount1In);
        require(amount0Out >= min0Out, "slippage");
        require(token1.transferFrom(msg.sender, address(this), amount1In), "in");
        require(token0.transfer(msg.sender, amount0Out), "out");
        reserve1 += amount1In;
        reserve0 -= amount0Out;
        emit Swap(msg.sender, 0, amount1In, amount0Out, 0);
    }

    function getAmount1Out(uint256 amount0In) external view returns (uint256) {
        if (amount0In == 0 || reserve0 == 0 || reserve1 == 0) return 0;
        return (amount0In * reserve1) / (reserve0 + amount0In);
    }

    function getAmount0Out(uint256 amount1In) external view returns (uint256) {
        if (amount1In == 0 || reserve0 == 0 || reserve1 == 0) return 0;
        return (amount1In * reserve0) / (reserve1 + amount1In);
    }
}
