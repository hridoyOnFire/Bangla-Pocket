// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {BatchPay} from "../BatchPay.sol";

/// @dev 6-decimal USDC-like mock with a blacklist (reverts when `to` is blocked).
contract BPMockUSDC is ERC20 {
    mapping(address => bool) public blocked;

    constructor() ERC20("Mock USDC", "mUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setBlocked(address account, bool isBlocked) external {
        blocked[account] = isBlocked;
    }

    function _update(address from, address to, uint256 value) internal override {
        require(!blocked[to], "blacklisted");
        super._update(from, to, value);
    }
}

/// @dev Malicious token: on the first transferFrom it tries to re-enter BatchPay.batchTransfer.
contract BPReentrantToken is ERC20 {
    BatchPay public target;
    bool public armed;
    bool public propagate;
    bool public reentered;
    bool public reentrySucceeded;
    bytes public reentryError;

    address public constant LOOT = address(0xBEEF);

    constructor() ERC20("Evil USDC", "eUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function arm(BatchPay target_, bool propagate_) external {
        target = target_;
        armed = true;
        propagate = propagate_;
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        if (armed && !reentered) {
            reentered = true;
            address[] memory r = new address[](1);
            r[0] = LOOT;
            uint256[] memory a = new uint256[](1);
            a[0] = value;
            // Give the token itself funds + allowance so only the reentrancy guard can stop it.
            _mint(address(this), value);
            _approve(address(this), address(target), value);
            try target.batchTransfer(r, a) {
                reentrySucceeded = true;
            } catch (bytes memory err) {
                reentryError = err;
                if (propagate) {
                    assembly {
                        revert(add(err, 32), mload(err))
                    }
                }
            }
        }
        return super.transferFrom(from, to, value);
    }
}

abstract contract BatchPayTestBase is Test {
    BPMockUSDC internal usdc;
    BatchPay internal pay;

    address internal payer = makeAddr("payer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant FUNDS = 1_000_000e6;

    function setUp() public virtual {
        usdc = new BPMockUSDC();
        pay = new BatchPay(address(usdc));
        usdc.mint(payer, FUNDS);
    }

    // ---- helpers ----

    function _approve(address owner_, uint256 amount) internal {
        vm.prank(owner_);
        usdc.approve(address(pay), amount);
    }

    function _send(address from, address[] memory r, uint256[] memory a) internal returns (uint256) {
        vm.prank(from);
        return pay.batchTransfer(r, a);
    }

    function _one(address r, uint256 a) internal pure returns (address[] memory rs, uint256[] memory as_) {
        rs = new address[](1);
        as_ = new uint256[](1);
        rs[0] = r;
        as_[0] = a;
    }

    function _three() internal view returns (address[] memory rs, uint256[] memory as_) {
        rs = new address[](3);
        as_ = new uint256[](3);
        rs[0] = alice;
        rs[1] = bob;
        rs[2] = carol;
        as_[0] = 10e6;
        as_[1] = 20e6;
        as_[2] = 30e6;
    }

    /// @dev n valid recipients (0x1000+i), amounts 1e6*(i+1).
    function _many(uint256 n) internal pure returns (address[] memory rs, uint256[] memory as_) {
        rs = new address[](n);
        as_ = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            rs[i] = address(uint160(0x1000 + i));
            as_[i] = 1e6 * (i + 1);
        }
    }

    function _sum(uint256[] memory a) internal pure returns (uint256 t) {
        for (uint256 i; i < a.length; ++i) t += a[i];
    }
}
