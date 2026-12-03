// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {BatchPay} from "../BatchPay.sol";
import {BPReentrantToken} from "./BatchPay.Base.t.sol";

contract BatchPayReentrancyTest is Test {
    BPReentrantToken internal evil;
    BatchPay internal pay;

    address internal payer = makeAddr("payer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public {
        evil = new BPReentrantToken();
        pay = new BatchPay(address(evil));
        evil.mint(payer, 1_000e6);
        vm.prank(payer);
        evil.approve(address(pay), 100e6);
    }

    function _batch() internal view returns (address[] memory r, uint256[] memory a) {
        r = new address[](2);
        a = new uint256[](2);
        r[0] = alice;
        r[1] = bob;
        a[0] = 40e6;
        a[1] = 60e6;
    }

    /// Token swallows the reentrancy failure: batch still pays exactly once, reentry is blocked.
    function test_Reentrancy_BlockedAndNoDoubleSpend() public {
        (address[] memory r, uint256[] memory a) = _batch();
        evil.arm(pay, false);

        vm.prank(payer);
        pay.batchTransfer(r, a);

        assertTrue(evil.reentered());
        assertFalse(evil.reentrySucceeded());
        assertEq(bytes4(evil.reentryError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);

        assertEq(evil.balanceOf(alice), 40e6);
        assertEq(evil.balanceOf(bob), 60e6);
        assertEq(evil.balanceOf(evil.LOOT()), 0);
        assertEq(evil.balanceOf(payer), 900e6);
        assertEq(evil.balanceOf(address(pay)), 0);
        assertEq(evil.allowance(payer, address(pay)), 0);
    }

    /// Token propagates the reentrancy revert: the whole batch reverts, nobody is paid.
    function test_Reentrancy_PropagatedRevertRevertsWholeBatch() public {
        (address[] memory r, uint256[] memory a) = _batch();
        evil.arm(pay, true);

        vm.prank(payer);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        pay.batchTransfer(r, a);

        assertEq(evil.balanceOf(alice), 0);
        assertEq(evil.balanceOf(bob), 0);
        assertEq(evil.balanceOf(evil.LOOT()), 0);
        assertEq(evil.balanceOf(payer), 1_000e6);
        assertEq(evil.allowance(payer, address(pay)), 100e6);
    }

    /// The guard resets after a batch: a later normal batch works.
    function test_Reentrancy_GuardResetsAfterBatch() public {
        (address[] memory r, uint256[] memory a) = _batch();
        vm.prank(payer);
        pay.batchTransfer(r, a);

        vm.prank(payer);
        evil.approve(address(pay), 100e6);
        vm.prank(payer);
        pay.batchTransfer(r, a);
        assertEq(evil.balanceOf(alice), 80e6);
    }
}
