// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {BatchPay} from "../BatchPay.sol";
import {BatchPayTestBase} from "./BatchPay.Base.t.sol";

contract BatchPayRevertTest is BatchPayTestBase {
    function _assertNobodyPaid() internal view {
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(carol), 0);
        assertEq(usdc.balanceOf(address(pay)), 0);
        assertEq(usdc.balanceOf(payer), FUNDS);
    }

    function test_Revert_LengthMismatch_MoreRecipients() public {
        (address[] memory r,) = _three();
        uint256[] memory a = new uint256[](2);
        a[0] = 1;
        a[1] = 1;
        _approve(payer, 100e6);
        vm.expectRevert(BatchPay.LengthMismatch.selector);
        _send(payer, r, a);
    }

    function test_Revert_LengthMismatch_MoreAmounts() public {
        (address[] memory r, uint256[] memory a) = _three();
        address[] memory r2 = new address[](2);
        r2[0] = r[0];
        r2[1] = r[1];
        _approve(payer, 100e6);
        vm.expectRevert(BatchPay.LengthMismatch.selector);
        _send(payer, r2, a);
    }

    function test_Revert_EmptyBatch() public {
        address[] memory r = new address[](0);
        uint256[] memory a = new uint256[](0);
        vm.expectRevert(BatchPay.EmptyBatch.selector);
        _send(payer, r, a);
    }

    function test_Revert_TooManyRecipients() public {
        (address[] memory r, uint256[] memory a) = _many(101);
        _approve(payer, _sum(a));
        vm.expectRevert(BatchPay.TooManyRecipients.selector);
        _send(payer, r, a);
    }

    function test_Revert_ZeroAddressRecipient() public {
        (address[] memory r, uint256[] memory a) = _three();
        r[1] = address(0);
        _approve(payer, 60e6);
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidRecipient.selector, uint256(1)));
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_ContractAddressRecipient() public {
        (address[] memory r, uint256[] memory a) = _three();
        r[2] = address(pay);
        _approve(payer, 60e6);
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidRecipient.selector, uint256(2)));
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_SenderAsRecipient() public {
        (address[] memory r, uint256[] memory a) = _three();
        r[0] = payer;
        _approve(payer, 60e6);
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidRecipient.selector, uint256(0)));
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_ZeroAmount() public {
        (address[] memory r, uint256[] memory a) = _three();
        a[2] = 0;
        _approve(payer, 60e6);
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidAmount.selector, uint256(2)));
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_TotalOverflow() public {
        address[] memory r = new address[](2);
        uint256[] memory a = new uint256[](2);
        r[0] = alice;
        r[1] = bob;
        a[0] = type(uint256).max;
        a[1] = 1;
        _approve(payer, type(uint256).max);
        vm.expectRevert(stdError.arithmeticError);
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_InsufficientAllowance_NobodyPaid() public {
        (address[] memory r, uint256[] memory a) = _three();
        _approve(payer, 60e6 - 1);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, address(pay), uint256(30e6 - 1), uint256(30e6)
            )
        );
        _send(payer, r, a);
        _assertNobodyPaid();
        assertEq(usdc.allowance(payer, address(pay)), 60e6 - 1);
    }

    function test_Revert_NoAllowanceAtAll() public {
        (address[] memory r, uint256[] memory a) = _three();
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(pay), uint256(0), uint256(10e6))
        );
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_InsufficientBalance_WholeBatchReverts() public {
        address poor = makeAddr("poor");
        usdc.mint(poor, 59e6); // short by 1e6, last transfer fails
        (address[] memory r, uint256[] memory a) = _three();
        _approve(poor, 60e6);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, poor, uint256(29e6), uint256(30e6))
        );
        _send(poor, r, a);
        _assertNobodyPaid();
        assertEq(usdc.balanceOf(poor), 59e6);
        assertEq(usdc.allowance(poor, address(pay)), 60e6);
    }

    function test_Revert_BlacklistedRecipient_RevertsWholeBatch() public {
        (address[] memory r, uint256[] memory a) = _three();
        usdc.setBlocked(carol, true);
        _approve(payer, 60e6);
        vm.expectRevert(bytes("blacklisted"));
        _send(payer, r, a);
        _assertNobodyPaid();
        assertEq(usdc.allowance(payer, address(pay)), 60e6);
    }

    function test_Revert_BlacklistedFirstRecipient() public {
        (address[] memory r, uint256[] memory a) = _three();
        usdc.setBlocked(alice, true);
        _approve(payer, 60e6);
        vm.expectRevert(bytes("blacklisted"));
        _send(payer, r, a);
        _assertNobodyPaid();
    }

    function test_Revert_NoEventsOnFailedBatch() public {
        (address[] memory r, uint256[] memory a) = _three();
        vm.recordLogs();
        vm.prank(payer);
        try pay.batchTransfer(r, a) {} catch {}
        assertEq(vm.getRecordedLogs().length, 0);
    }
}
