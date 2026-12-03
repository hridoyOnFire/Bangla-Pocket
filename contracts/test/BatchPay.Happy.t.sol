// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/Test.sol";
import {BatchPay} from "../BatchPay.sol";
import {BatchPayTestBase} from "./BatchPay.Base.t.sol";

contract BatchPayHappyTest is BatchPayTestBase {
    function test_Constructor_StoresToken() public view {
        assertEq(address(pay.usdc()), address(usdc));
        assertEq(pay.MAX_RECIPIENTS(), 100);
    }

    function test_Constructor_RevertsOnZeroToken() public {
        vm.expectRevert(BatchPay.ZeroTokenAddress.selector);
        new BatchPay(address(0));
    }

    function test_BatchTransfer_PaysEachRecipientExactly() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6);

        uint256 total = _send(payer, r, a);

        assertEq(total, 60e6);
        assertEq(usdc.balanceOf(alice), 10e6);
        assertEq(usdc.balanceOf(bob), 20e6);
        assertEq(usdc.balanceOf(carol), 30e6);
        assertEq(usdc.balanceOf(payer), FUNDS - 60e6);
    }

    function test_BatchTransfer_ContractBalanceStaysZero() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6);
        _send(payer, r, a);
        assertEq(usdc.balanceOf(address(pay)), 0);
    }

    function test_BatchTransfer_ConsumesAllowanceExactlyEqualToTotal() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 100e6);
        _send(payer, r, a);
        assertEq(usdc.allowance(payer, address(pay)), 100e6 - 60e6);
    }

    function test_BatchTransfer_ExactApprovalLeavesZeroAllowance() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6);
        _send(payer, r, a);
        assertEq(usdc.allowance(payer, address(pay)), 0);
    }

    function test_BatchTransfer_SingleRecipient() public {
        (address[] memory r, uint256[] memory a) = _one(alice, 1);
        _approve(payer, 1);
        assertEq(_send(payer, r, a), 1);
        assertEq(usdc.balanceOf(alice), 1);
    }

    function test_BatchTransfer_MaxRecipientsAllowed() public {
        (address[] memory r, uint256[] memory a) = _many(100);
        uint256 total = _sum(a);
        _approve(payer, total);
        assertEq(_send(payer, r, a), total);
        for (uint256 i; i < 100; ++i) {
            assertEq(usdc.balanceOf(r[i]), a[i]);
        }
        assertEq(usdc.balanceOf(address(pay)), 0);
    }

    function test_BatchTransfer_DuplicatesAllowedAndPaidPerEntry() public {
        address[] memory r = new address[](3);
        uint256[] memory a = new uint256[](3);
        r[0] = alice;
        r[1] = bob;
        r[2] = alice;
        a[0] = 5e6;
        a[1] = 7e6;
        a[2] = 11e6;
        _approve(payer, 23e6);

        _send(payer, r, a);

        assertEq(usdc.balanceOf(alice), 16e6);
        assertEq(usdc.balanceOf(bob), 7e6);
    }

    function test_BatchTransfer_EmitsPaidPerIndexThenBatchSent() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6);

        vm.expectEmit(true, true, false, true, address(pay));
        emit BatchPay.Paid(payer, alice, 10e6, 0);
        vm.expectEmit(true, true, false, true, address(pay));
        emit BatchPay.Paid(payer, bob, 20e6, 1);
        vm.expectEmit(true, true, false, true, address(pay));
        emit BatchPay.Paid(payer, carol, 30e6, 2);
        vm.expectEmit(true, false, false, true, address(pay));
        emit BatchPay.BatchSent(payer, 3, 60e6);

        _send(payer, r, a);
    }

    function test_BatchTransfer_PaidIndexTracksDuplicateEntries() public {
        address[] memory r = new address[](2);
        uint256[] memory a = new uint256[](2);
        r[0] = alice;
        r[1] = alice;
        a[0] = 1e6;
        a[1] = 2e6;
        _approve(payer, 3e6);

        vm.expectEmit(true, true, false, true, address(pay));
        emit BatchPay.Paid(payer, alice, 1e6, 0);
        vm.expectEmit(true, true, false, true, address(pay));
        emit BatchPay.Paid(payer, alice, 2e6, 1);
        vm.expectEmit(true, false, false, true, address(pay));
        emit BatchPay.BatchSent(payer, 2, 3e6);
        _send(payer, r, a);
    }

    function test_BatchTransfer_CallerIsPayerNotOthers() public {
        // A different payer's funds are untouched.
        address other = makeAddr("other");
        usdc.mint(other, 50e6);
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6);
        _send(payer, r, a);
        assertEq(usdc.balanceOf(other), 50e6);
    }

    // ---- totalOf ----

    function test_TotalOf_MatchesBatchTotal() public {
        (address[] memory r, uint256[] memory a) = _three();
        assertEq(pay.totalOf(a), 60e6);
        _approve(payer, pay.totalOf(a));
        assertEq(_send(payer, r, a), pay.totalOf(a));
    }

    function test_TotalOf_EmptyIsZero() public view {
        uint256[] memory a = new uint256[](0);
        assertEq(pay.totalOf(a), 0);
    }

    function test_TotalOf_DoesNotValidateZeroOrSize() public view {
        uint256[] memory a = new uint256[](150);
        assertEq(pay.totalOf(a), 0);
    }

    function test_TotalOf_RevertsOnOverflow() public {
        uint256[] memory a = new uint256[](2);
        a[0] = type(uint256).max;
        a[1] = 1;
        vm.expectRevert(stdError.arithmeticError);
        pay.totalOf(a);
    }

    function test_TotalOf_MaxSingleValueOk() public view {
        uint256[] memory a = new uint256[](1);
        a[0] = type(uint256).max;
        assertEq(pay.totalOf(a), type(uint256).max);
    }
}
