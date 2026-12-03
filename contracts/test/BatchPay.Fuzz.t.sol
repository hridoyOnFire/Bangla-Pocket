// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/Test.sol";
import {BatchPay} from "../BatchPay.sol";
import {BatchPayTestBase} from "./BatchPay.Base.t.sol";

contract BatchPayFuzzTest is BatchPayTestBase {
    function _build(uint256 n, uint256 seed, uint256 distinct)
        internal
        pure
        returns (address[] memory r, uint256[] memory a)
    {
        r = new address[](n);
        a = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            r[i] = address(uint160(0x1000 + (i % distinct)));
            a[i] = bound_(uint256(keccak256(abi.encode(seed, i))), 1, 1e9);
        }
    }

    function bound_(uint256 x, uint256 lo, uint256 hi) internal pure returns (uint256) {
        return lo + (x % (hi - lo + 1));
    }

    function testFuzz_BatchPaysExactAndConserves(uint256 n, uint256 seed, uint256 distinct, uint256 extraAllowance)
        public
    {
        n = bound(n, 1, 100);
        distinct = bound(distinct, 1, n);
        extraAllowance = bound(extraAllowance, 0, 1e12);
        (address[] memory r, uint256[] memory a) = _build(n, seed, distinct);
        uint256 total = _sum(a);
        assertEq(pay.totalOf(a), total);

        _approve(payer, total + extraAllowance);
        uint256 ret = _send(payer, r, a);

        assertEq(ret, total);
        assertEq(usdc.balanceOf(payer), FUNDS - total);
        assertEq(usdc.balanceOf(address(pay)), 0);
        assertEq(usdc.allowance(payer, address(pay)), extraAllowance);

        uint256 received;
        for (uint256 i; i < distinct; ++i) {
            received += usdc.balanceOf(address(uint160(0x1000 + i)));
        }
        assertEq(received, total);
    }

    function testFuzz_TotalEventMatches(uint256 n, uint256 seed) public {
        n = bound(n, 1, 100);
        (address[] memory r, uint256[] memory a) = _build(n, seed, n);
        uint256 total = _sum(a);
        _approve(payer, total);

        vm.expectEmit(true, false, false, true, address(pay));
        emit BatchPay.BatchSent(payer, n, total);
        _send(payer, r, a);
    }

    function testFuzz_ShortAllowanceRevertsAtomically(uint256 n, uint256 seed, uint256 shortBy) public {
        n = bound(n, 1, 100);
        (address[] memory r, uint256[] memory a) = _build(n, seed, n);
        uint256 total = _sum(a);
        shortBy = bound(shortBy, 1, total);
        _approve(payer, total - shortBy);

        vm.prank(payer);
        vm.expectRevert();
        pay.batchTransfer(r, a);

        assertEq(usdc.balanceOf(payer), FUNDS);
        assertEq(usdc.balanceOf(address(pay)), 0);
        for (uint256 i; i < n; ++i) {
            assertEq(usdc.balanceOf(r[i]), 0);
        }
    }

    function testFuzz_ShortBalanceRevertsAtomically(uint256 n, uint256 seed, uint256 shortBy) public {
        n = bound(n, 1, 100);
        (address[] memory r, uint256[] memory a) = _build(n, seed, n);
        uint256 total = _sum(a);
        shortBy = bound(shortBy, 1, total);
        address poor = makeAddr("poor");
        usdc.mint(poor, total - shortBy);
        _approve(poor, total);

        vm.prank(poor);
        vm.expectRevert();
        pay.batchTransfer(r, a);

        assertEq(usdc.balanceOf(poor), total - shortBy);
        for (uint256 i; i < n; ++i) {
            assertEq(usdc.balanceOf(r[i]), 0);
        }
    }

    function testFuzz_TotalOfMatchesSum(uint128[] calldata raw) public view {
        uint256[] memory a = new uint256[](raw.length);
        uint256 expected;
        for (uint256 i; i < raw.length; ++i) {
            a[i] = raw[i];
            expected += raw[i];
        }
        assertEq(pay.totalOf(a), expected);
    }

    function testFuzz_TotalOfRevertsOnOverflow(uint256 x, uint256 y) public {
        x = bound(x, 1, type(uint256).max);
        y = bound(y, type(uint256).max - x + 1, type(uint256).max); // x + y > max
        uint256[] memory a = new uint256[](2);
        a[0] = x;
        a[1] = y;
        vm.expectRevert(stdError.arithmeticError);
        pay.totalOf(a);
    }

    function testFuzz_BatchOverflowReverts(uint256 x, uint256 y) public {
        x = bound(x, 1, type(uint256).max);
        y = bound(y, type(uint256).max - x + 1, type(uint256).max);
        address[] memory r = new address[](2);
        uint256[] memory a = new uint256[](2);
        r[0] = alice;
        r[1] = bob;
        a[0] = x;
        a[1] = y;
        _approve(payer, type(uint256).max);
        vm.expectRevert(stdError.arithmeticError);
        _send(payer, r, a);
    }

    function testFuzz_TooManyRecipientsReverts(uint256 n) public {
        n = bound(n, 101, 300);
        (address[] memory r, uint256[] memory a) = _many(n);
        vm.expectRevert(BatchPay.TooManyRecipients.selector);
        _send(payer, r, a);
    }

    function testFuzz_BadRecipientIndexReported(uint256 n, uint256 badIdx, uint8 kind) public {
        n = bound(n, 1, 100);
        badIdx = bound(badIdx, 0, n - 1);
        (address[] memory r, uint256[] memory a) = _many(n);
        kind = uint8(bound(kind, 0, 2));
        r[badIdx] = kind == 0 ? address(0) : kind == 1 ? address(pay) : payer;
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidRecipient.selector, badIdx));
        _send(payer, r, a);
    }

    function testFuzz_ZeroAmountIndexReported(uint256 n, uint256 badIdx) public {
        n = bound(n, 1, 100);
        badIdx = bound(badIdx, 0, n - 1);
        (address[] memory r, uint256[] memory a) = _many(n);
        a[badIdx] = 0;
        vm.expectRevert(abi.encodeWithSelector(BatchPay.InvalidAmount.selector, badIdx));
        _send(payer, r, a);
    }
}
