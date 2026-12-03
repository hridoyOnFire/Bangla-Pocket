// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GiftEnvelopes} from "../GiftEnvelopes.sol";
import {GiftEnvelopesTestBase} from "./GiftEnvelopes.Base.t.sol";

contract GiftEnvelopesFuzzTest is GiftEnvelopesTestBase {
    function testFuzz_CreateThenClaimMovesExactAmount(uint256 amount, uint256 duration, uint256 claimAt) public {
        amount = bound(amount, 1, FUNDS);
        duration = bound(duration, 1 hours, 365 days);
        uint64 exp = _expiryIn(duration);
        claimAt = bound(claimAt, block.timestamp, uint256(exp) - 1);

        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);

        vm.prank(alice);
        uint256 id = gift.createEnvelope(bob, amount, exp, 1, "x");
        assertEq(usdc.balanceOf(alice), aliceBefore - amount);
        assertEq(usdc.balanceOf(address(gift)), amount);

        vm.warp(claimAt);
        vm.prank(bob);
        gift.claim(id);

        assertEq(usdc.balanceOf(bob), bobBefore + amount);
        assertEq(usdc.balanceOf(alice), aliceBefore - amount);
        assertEq(usdc.balanceOf(address(gift)), 0);
    }

    function testFuzz_CreateThenRefundRestoresSender(uint256 amount, uint256 duration, uint256 extra) public {
        amount = bound(amount, 1, FUNDS);
        duration = bound(duration, 1 hours, 365 days);
        extra = bound(extra, 0, 1000 days);
        uint64 exp = _expiryIn(duration);
        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        uint256 id = gift.createEnvelope(bob, amount, exp, 0, "");

        vm.warp(uint256(exp) + extra);
        vm.prank(alice);
        gift.refund(id);

        assertEq(usdc.balanceOf(alice), aliceBefore);
        assertEq(usdc.balanceOf(address(gift)), 0);
    }

    function testFuzz_ExpiryWindowEnforced(uint256 delta) public {
        delta = bound(delta, 0, 400 days);
        uint256 target = block.timestamp + delta;
        vm.prank(alice);
        if (delta < 1 hours || delta > 365 days) {
            vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        }
        gift.createEnvelope(bob, 1, uint64(target), 0, "");
    }

    function testFuzz_ClaimRefundTimeExclusive(uint256 t) public {
        uint64 exp = _expiryIn(DAY);
        vm.prank(alice);
        uint256 id = gift.createEnvelope(bob, AMOUNT, exp, 0, "");
        t = bound(t, block.timestamp, uint256(exp) + 30 days);
        vm.warp(t);

        if (t < exp) {
            vm.prank(alice);
            vm.expectRevert(GiftEnvelopes.EnvelopeNotExpired.selector);
            gift.refund(id);
            vm.prank(bob);
            gift.claim(id);
        } else {
            vm.prank(bob);
            vm.expectRevert(GiftEnvelopes.EnvelopeExpired.selector);
            gift.claim(id);
            vm.prank(alice);
            gift.refund(id);
        }
    }

    function testFuzz_MessageLengthBoundary(uint256 len) public {
        len = bound(len, 0, 300);
        bytes memory m = new bytes(len);
        for (uint256 i; i < len; ++i) m[i] = "z";
        vm.prank(alice);
        if (len > 140) vm.expectRevert(GiftEnvelopes.MessageTooLong.selector);
        gift.createEnvelope(bob, 1, _expiryIn(DAY), 0, string(m));
    }

    function testFuzz_ThemeBoundary(uint8 theme) public {
        vm.prank(alice);
        if (theme >= 3) vm.expectRevert(GiftEnvelopes.InvalidTheme.selector);
        gift.createEnvelope(bob, 1, _expiryIn(DAY), theme, "");
    }

    function testFuzz_OnlyRecipientCanClaim(address caller) public {
        vm.assume(caller != bob);
        uint256 id = _create(alice, bob, AMOUNT);
        vm.prank(caller);
        vm.expectRevert(GiftEnvelopes.NotRecipient.selector);
        gift.claim(id);
    }

    function testFuzz_OnlySenderCanRefund(address caller) public {
        vm.assume(caller != alice);
        uint256 id = _create(alice, bob, AMOUNT);
        vm.warp(block.timestamp + DAY);
        vm.prank(caller);
        vm.expectRevert(GiftEnvelopes.NotSender.selector);
        gift.refund(id);
    }

    function testFuzz_Pagination(uint8 n, uint256 offset, uint256 limit) public {
        n = uint8(bound(n, 0, 12));
        for (uint256 i; i < n; ++i) _create(alice, bob, 1);
        offset = bound(offset, 0, 20);
        limit = bound(limit, 0, 20);

        uint256[] memory page = gift.sentIds(alice, offset, limit);
        uint256[] memory rpage = gift.receivedIds(bob, offset, limit);

        uint256 expected = offset >= n ? 0 : n - offset;
        if (limit < expected) expected = limit;
        assertEq(page.length, expected);
        assertEq(rpage.length, expected);
        for (uint256 i; i < expected; ++i) {
            assertEq(page[i], offset + i + 1); // ids are 1..n in creation order
            assertEq(rpage[i], offset + i + 1);
        }
    }
}
