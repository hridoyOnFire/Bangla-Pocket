// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {GiftEnvelopes} from "../GiftEnvelopes.sol";
import {GiftEnvelopesTestBase} from "./GiftEnvelopes.Base.t.sol";

contract GiftEnvelopesLifecycleTest is GiftEnvelopesTestBase {
    uint256 internal id;
    uint64 internal exp;

    function setUp() public override {
        super.setUp();
        exp = _expiryIn(DAY);
        id = _create(alice, bob, AMOUNT);
    }

    function _notOpen(uint256 i) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotOpen.selector, i);
    }

    // ---------------------------------------------------------------- claim
    function test_ClaimByRecipientPaysOutAndMarksClaimed() public {
        uint256 before = usdc.balanceOf(bob);
        vm.prank(bob);
        gift.claim(id);
        assertEq(usdc.balanceOf(bob), before + AMOUNT);
        assertEq(usdc.balanceOf(address(gift)), 0);
        assertEq(uint256(_status(id)), uint256(GiftEnvelopes.Status.Claimed));
    }

    function test_ClaimEmitsEvent() public {
        vm.expectEmit(true, true, false, true, address(gift));
        emit GiftEnvelopes.EnvelopeClaimed(id, bob, AMOUNT);
        vm.prank(bob);
        gift.claim(id);
    }

    function test_ClaimOneSecondBeforeExpirySucceeds() public {
        vm.warp(exp - 1);
        vm.prank(bob);
        gift.claim(id);
        assertEq(uint256(_status(id)), uint256(GiftEnvelopes.Status.Claimed));
    }

    function test_RevertClaimNonRecipient() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.NotRecipient.selector);
        gift.claim(id);
        vm.prank(carol);
        vm.expectRevert(GiftEnvelopes.NotRecipient.selector);
        gift.claim(id);
    }

    function test_RevertClaimAtExpiry() public {
        vm.warp(exp);
        vm.prank(bob);
        vm.expectRevert(GiftEnvelopes.EnvelopeExpired.selector);
        gift.claim(id);
    }

    function test_RevertClaimAfterExpiry() public {
        vm.warp(uint256(exp) + 10 days);
        vm.prank(bob);
        vm.expectRevert(GiftEnvelopes.EnvelopeExpired.selector);
        gift.claim(id);
    }

    function test_RevertDoubleClaim() public {
        vm.prank(bob);
        gift.claim(id);
        vm.prank(bob);
        vm.expectRevert(_notOpen(id));
        gift.claim(id);
    }

    function test_RevertClaimAfterRefund() public {
        vm.warp(exp);
        vm.prank(alice);
        gift.refund(id);
        vm.warp(exp - 1); // even if time were rewound the status blocks it
        vm.prank(bob);
        vm.expectRevert(_notOpen(id));
        gift.claim(id);
    }

    function test_RevertClaimUnknownId() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 0));
        gift.claim(0);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 99));
        gift.claim(99);
    }

    // ---------------------------------------------------------------- refund
    function test_RefundAtExpiryReturnsFundsToSender() public {
        uint256 before = usdc.balanceOf(alice);
        vm.warp(exp);
        vm.prank(alice);
        gift.refund(id);
        assertEq(usdc.balanceOf(alice), before + AMOUNT);
        assertEq(usdc.balanceOf(address(gift)), 0);
        assertEq(uint256(_status(id)), uint256(GiftEnvelopes.Status.Refunded));
    }

    function test_RefundAfterExpiry() public {
        vm.warp(uint256(exp) + 100 days);
        vm.prank(alice);
        gift.refund(id);
        assertEq(uint256(_status(id)), uint256(GiftEnvelopes.Status.Refunded));
    }

    function test_RefundEmitsEvent() public {
        vm.warp(exp);
        vm.expectEmit(true, true, false, true, address(gift));
        emit GiftEnvelopes.EnvelopeRefunded(id, alice, AMOUNT);
        vm.prank(alice);
        gift.refund(id);
    }

    function test_RevertRefundBeforeExpiry() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.EnvelopeNotExpired.selector);
        gift.refund(id);
        vm.warp(exp - 1);
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.EnvelopeNotExpired.selector);
        gift.refund(id);
    }

    function test_RevertRefundNonSender() public {
        vm.warp(exp);
        vm.prank(bob);
        vm.expectRevert(GiftEnvelopes.NotSender.selector);
        gift.refund(id);
        vm.prank(carol);
        vm.expectRevert(GiftEnvelopes.NotSender.selector);
        gift.refund(id);
    }

    function test_RevertDoubleRefund() public {
        vm.warp(exp);
        vm.prank(alice);
        gift.refund(id);
        vm.prank(alice);
        vm.expectRevert(_notOpen(id));
        gift.refund(id);
    }

    function test_RevertRefundAfterClaim() public {
        vm.prank(bob);
        gift.claim(id);
        vm.warp(exp);
        vm.prank(alice);
        vm.expectRevert(_notOpen(id));
        gift.refund(id);
    }

    function test_RevertRefundUnknownId() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 99));
        gift.refund(99);
    }

    function test_ClaimOneEnvelopeDoesNotAffectAnother() public {
        uint256 id2 = _create(alice, bob, 7e6);
        vm.prank(bob);
        gift.claim(id);
        assertEq(uint256(_status(id2)), uint256(GiftEnvelopes.Status.Open));
        assertEq(usdc.balanceOf(address(gift)), 7e6);
    }

    // ---------------------------------------------------------------- pagination
    function _seed() internal {
        // id 1 already exists: alice -> bob. Add 2: alice->carol, 3: alice->bob, 4: carol->bob, 5: alice->carol
        _create(alice, carol, 1);
        _create(alice, bob, 1);
        _create(carol, bob, 1);
        _create(alice, carol, 1);
    }

    function test_Counts() public {
        _seed();
        assertEq(gift.sentCount(alice), 4);
        assertEq(gift.sentCount(carol), 1);
        assertEq(gift.sentCount(bob), 0);
        assertEq(gift.receivedCount(bob), 3);
        assertEq(gift.receivedCount(carol), 2);
        assertEq(gift.receivedCount(alice), 0);
    }

    function test_SentIdsOrderedAndPaged() public {
        _seed();
        uint256[] memory all = gift.sentIds(alice, 0, 10);
        assertEq(all.length, 4);
        assertEq(all[0], 1);
        assertEq(all[1], 2);
        assertEq(all[2], 3);
        assertEq(all[3], 5);

        uint256[] memory page = gift.sentIds(alice, 1, 2);
        assertEq(page.length, 2);
        assertEq(page[0], 2);
        assertEq(page[1], 3);
    }

    function test_ReceivedIdsOrderedAndPaged() public {
        _seed();
        uint256[] memory all = gift.receivedIds(bob, 0, 10);
        assertEq(all.length, 3);
        assertEq(all[0], 1);
        assertEq(all[1], 3);
        assertEq(all[2], 4);

        uint256[] memory page = gift.receivedIds(bob, 2, 5);
        assertEq(page.length, 1);
        assertEq(page[0], 4);
    }

    function test_PaginationLimitClampedAndZero() public {
        _seed();
        assertEq(gift.sentIds(alice, 3, 100).length, 1);
        assertEq(gift.sentIds(alice, 0, 0).length, 0);
        assertEq(gift.receivedIds(bob, 1, 1).length, 1);
        assertEq(gift.receivedIds(bob, 1, 1)[0], 3);
    }

    function test_PaginationPastTheEndIsEmpty() public {
        _seed();
        assertEq(gift.sentIds(alice, 4, 10).length, 0); // offset == length
        assertEq(gift.sentIds(alice, 5, 10).length, 0);
        assertEq(gift.sentIds(alice, type(uint256).max, type(uint256).max).length, 0);
        assertEq(gift.receivedIds(bob, 3, 1).length, 0);
        assertEq(gift.receivedIds(bob, 100, 1).length, 0);
    }

    function test_PaginationUnknownAddressIsEmpty() public view {
        assertEq(gift.sentIds(address(0xdead), 0, 10).length, 0);
        assertEq(gift.receivedIds(address(0xdead), 0, 10).length, 0);
    }

    function test_PaginationIncludesClosedEnvelopes() public {
        vm.prank(bob);
        gift.claim(id);
        uint256[] memory s = gift.sentIds(alice, 0, 10);
        uint256[] memory r = gift.receivedIds(bob, 0, 10);
        assertEq(s.length, 1);
        assertEq(r.length, 1);
        assertEq(s[0], id);
        assertEq(r[0], id);
    }
}
