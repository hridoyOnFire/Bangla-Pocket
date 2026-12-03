// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {GiftEnvelopes} from "../GiftEnvelopes.sol";

/// @dev Small 6-decimal mock standing in for Arc USDC.
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev Fee-on-transfer token (1% burned on every transfer) to exercise UnexpectedReceivedAmount.
contract FeeUSDC is MockUSDC {
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

abstract contract GiftEnvelopesTestBase is Test {
    GiftEnvelopes internal gift;
    MockUSDC internal usdc;

    address internal alice = makeAddr("alice"); // sender
    address internal bob = makeAddr("bob"); // recipient
    address internal carol = makeAddr("carol");

    uint256 internal constant FUNDS = 1_000_000e6;
    uint256 internal constant AMOUNT = 25e6;
    uint64 internal constant DAY = 1 days;

    function setUp() public virtual {
        usdc = new MockUSDC();
        gift = new GiftEnvelopes(address(usdc));
        usdc.mint(alice, FUNDS);
        usdc.mint(carol, FUNDS);
        vm.prank(alice);
        usdc.approve(address(gift), type(uint256).max);
        vm.prank(carol);
        usdc.approve(address(gift), type(uint256).max);
    }

    function _expiryIn(uint256 secs) internal view returns (uint64) {
        return uint64(block.timestamp + secs);
    }

    /// @dev Creates a default envelope from `from` to `to`, expiring in one day.
    function _create(address from, address to, uint256 amount) internal returns (uint256 id) {
        vm.prank(from);
        id = gift.createEnvelope(to, amount, _expiryIn(DAY), 0, "hello");
    }

    function _status(uint256 id) internal view returns (GiftEnvelopes.Status) {
        return gift.getEnvelope(id).status;
    }
}
