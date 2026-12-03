// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {BatchPay} from "../BatchPay.sol";
import {BPMockUSDC} from "./BatchPay.Base.t.sol";

contract BatchPayHandler is Test {
    BatchPay public pay;
    BPMockUSDC public usdc;

    address public payer = address(0xA11CE);
    uint256 public constant START = 1e15;
    uint256 public constant POOL = 6;

    uint256 public ghostPaid;
    uint256 public ghostBatches;

    constructor(BatchPay pay_, BPMockUSDC usdc_) {
        pay = pay_;
        usdc = usdc_;
        usdc.mint(payer, START);
    }

    function recipient(uint256 i) public pure returns (address) {
        return address(uint160(0xB000 + (i % POOL)));
    }

    /// Valid random batch (duplicates likely); approves total + random slack.
    function send(uint256 n, uint256 seed, uint256 slack) external {
        n = bound(n, 1, 100);
        slack = bound(slack, 0, 1e6);
        address[] memory r = new address[](n);
        uint256[] memory a = new uint256[](n);
        uint256 total;
        for (uint256 i; i < n; ++i) {
            r[i] = recipient(uint256(keccak256(abi.encode(seed, i))));
            a[i] = bound(uint256(keccak256(abi.encode(i, seed))), 1, 1e9);
            total += a[i];
        }
        if (usdc.balanceOf(payer) < total) return;
        vm.startPrank(payer);
        usdc.approve(address(pay), total + slack);
        pay.batchTransfer(r, a);
        vm.stopPrank();
        ghostPaid += total;
        ghostBatches++;
    }

    /// Batch that must fail (blacklisted recipient at the end); state must not change.
    function sendWithBlockedRecipient(uint256 seed) external {
        address blocked = address(0xDEAD);
        usdc.setBlocked(blocked, true);
        address[] memory r = new address[](2);
        uint256[] memory a = new uint256[](2);
        r[0] = recipient(seed);
        r[1] = blocked;
        a[0] = 1e6;
        a[1] = 1e6;
        vm.startPrank(payer);
        usdc.approve(address(pay), 2e6);
        try pay.batchTransfer(r, a) {
            revert("blocked batch should not succeed");
        } catch {}
        vm.stopPrank();
    }
}

contract BatchPayInvariantTest is Test {
    BPMockUSDC internal usdc;
    BatchPay internal pay;
    BatchPayHandler internal handler;

    function setUp() public {
        usdc = new BPMockUSDC();
        pay = new BatchPay(address(usdc));
        handler = new BatchPayHandler(pay, usdc);
        targetContract(address(handler));
    }

    /// The contract never custodies funds.
    function invariant_ContractBalanceAlwaysZero() public view {
        assertEq(usdc.balanceOf(address(pay)), 0);
    }

    /// Value conservation: payer debit == sum of recipient credits == ghost total.
    function invariant_ConservationOfFunds() public view {
        uint256 received;
        for (uint256 i; i < handler.POOL(); ++i) {
            received += usdc.balanceOf(handler.recipient(i));
        }
        assertEq(received, handler.ghostPaid());
        assertEq(usdc.balanceOf(handler.payer()), handler.START() - handler.ghostPaid());
        assertEq(usdc.totalSupply(), handler.START());
    }
}
