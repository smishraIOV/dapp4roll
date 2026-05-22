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

    // Custom errors for modern Solidity
    error ZeroAddress();
    error InvalidOrder();
    error AmountsMustBeGreaterThanZero();
    error TransferFromFailed();
    error TransferFailed();
    error InvalidReservesOrAmount();
    error SlippageExceeded();

    event Mint(address indexed sender, uint256 amount0, uint256 amount1);
    event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out);

    constructor(address _token0, address _token1) {
        if (_token0 == address(0) || _token1 == address(0)) revert ZeroAddress();
        if (_token0 >= _token1) revert InvalidOrder();
        token0 = IERC20(_token0);
        token1 = IERC20(_token1);
    }

    function addLiquidity(uint256 amount0, uint256 amount1) external {
        if (amount0 == 0 || amount1 == 0) revert AmountsMustBeGreaterThanZero();
        if (!token0.transferFrom(msg.sender, address(this), amount0) || !token1.transferFrom(msg.sender, address(this), amount1)) {
            revert TransferFromFailed();
        }
        reserve0 += amount0;
        reserve1 += amount1;
        emit Mint(msg.sender, amount0, amount1);
    }

    /// @dev Swap token0 for token1. `amount0In` pulled from caller; `min1Out` slippage bound.
    function swap0For1(uint256 amount0In, uint256 min1Out) external returns (uint256 amount1Out) {
        if (amount0In == 0 || reserve0 == 0 || reserve1 == 0) revert InvalidReservesOrAmount();
        amount1Out = (amount0In * reserve1) / (reserve0 + amount0In);
        if (amount1Out < min1Out) revert SlippageExceeded();
        if (!token0.transferFrom(msg.sender, address(this), amount0In)) revert TransferFromFailed();
        if (!token1.transfer(msg.sender, amount1Out)) revert TransferFailed();
        reserve0 += amount0In;
        reserve1 -= amount1Out;
        emit Swap(msg.sender, amount0In, 0, 0, amount1Out);
    }

    /// @dev Swap token1 for token0.
    function swap1For0(uint256 amount1In, uint256 min0Out) external returns (uint256 amount0Out) {
        if (amount1In == 0 || reserve0 == 0 || reserve1 == 0) revert InvalidReservesOrAmount();
        amount0Out = (amount1In * reserve0) / (reserve1 + amount1In);
        if (amount0Out < min0Out) revert SlippageExceeded();
        if (!token1.transferFrom(msg.sender, address(this), amount1In)) revert TransferFromFailed();
        if (!token0.transfer(msg.sender, amount0Out)) revert TransferFailed();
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

    /// @notice A simple check function to intentionally execute PUSH0 opcode.
    /// @dev Uses inline assembly Yul literal 0 which compiles directly to the PUSH0 opcode under Shanghai/Cancun.
    /// If the rollup's EVM execution layer does not support PUSH0, calling this will revert.
    function checkPush0() external pure returns (uint256 result) {
        assembly {
            result := 0
        }
    }
}
