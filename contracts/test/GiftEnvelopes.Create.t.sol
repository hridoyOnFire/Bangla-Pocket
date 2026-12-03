// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {GiftEnvelopes} from "../GiftEnvelopes.sol";
import {GiftEnvelopesTestBase, FeeUSDC} from "./GiftEnvelopes.Base.t.sol";

contract GiftEnvelopesCreateTest is GiftEnvelopesTestBase {
    // ---------------------------------------------------------------- deploy
    function test_ConstructorStoresToken() public view {
        assertEq(address(gift.usdc()), address(usdc));
        assertEq(gift.token(), address(usdc));
        assertEq(gift.nextId(), 1);
        assertEq(gift.THEME_COUNT(), 3);
        assertEq(gift.MAX_MESSAGE_BYTES(), 140);
        assertEq(gift.MIN_DURATION(), 1 hours);
        assertEq(gift.MAX_DURATION(), 365 days);
    }

    function test_RevertConstructorZeroToken() public {
        vm.expectRevert(GiftEnvelopes.ZeroTokenAddress.selector);
        new GiftEnvelopes(address(0));
    }

    // ---------------------------------------------------------------- happy path
    function test_CreatePullsExactlyApprovedAmount() public {
        vm.startPrank(alice);
        usdc.approve(address(gift), AMOUNT);
        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 id = gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 1, "happy birthday");
        vm.stopPrank();

        assertEq(id, 1);
        assertEq(usdc.balanceOf(alice), aliceBefore - AMOUNT);
        assertEq(usdc.balanceOf(address(gift)), AMOUNT);
        assertEq(usdc.allowance(alice, address(gift)), 0);
        assertEq(gift.nextId(), 2);
    }

    function test_CreateStoresEnvelope() public {
        uint64 exp = _expiryIn(3 days);
        vm.prank(alice);
        uint256 id = gift.createEnvelope(bob, AMOUNT, exp, 2, "reward");
        GiftEnvelopes.Envelope memory e = gift.getEnvelope(id);
        assertEq(e.sender, alice);
        assertEq(e.recipient, bob);
        assertEq(uint256(e.amount), AMOUNT);
        assertEq(uint256(e.expiry), uint256(exp));
        assertEq(uint256(e.theme), 2);
        assertEq(uint256(e.status), uint256(GiftEnvelopes.Status.Open));
        assertEq(e.message, "reward");
    }

    function test_CreateIdsIncrement() public {
        assertEq(_create(alice, bob, 1), 1);
        assertEq(_create(alice, bob, 1), 2);
        assertEq(_create(carol, bob, 1), 3);
        assertEq(gift.nextId(), 4);
    }

    function test_CreateEmitsEvent() public {
        uint64 exp = _expiryIn(DAY);
        vm.expectEmit(true, true, true, true, address(gift));
        emit GiftEnvelopes.EnvelopeCreated(1, alice, bob, AMOUNT, exp, 1, "msg");
        vm.prank(alice);
        gift.createEnvelope(bob, AMOUNT, exp, 1, "msg");
    }

    function test_CreateAllThemesAccepted() public {
        for (uint8 t; t < 3; ++t) {
            vm.prank(alice);
            gift.createEnvelope(bob, 1, _expiryIn(DAY), t, "");
        }
        assertEq(gift.nextId(), 4);
    }

    function test_CreateMessageBoundary140() public {
        bytes memory m = new bytes(140);
        for (uint256 i; i < 140; ++i) m[i] = "a";
        vm.prank(alice);
        gift.createEnvelope(bob, 1, _expiryIn(DAY), 0, string(m));
    }

    function test_CreateExpiryBoundsInclusive() public {
        vm.startPrank(alice);
        gift.createEnvelope(bob, 1, _expiryIn(1 hours), 0, "");
        gift.createEnvelope(bob, 1, _expiryIn(365 days), 0, "");
        vm.stopPrank();
    }

    function test_CreateMaxAmountUint128() public {
        uint256 big = type(uint128).max;
        usdc.mint(alice, big);
        vm.prank(alice);
        uint256 id = gift.createEnvelope(bob, big, _expiryIn(DAY), 0, "");
        assertEq(uint256(gift.getEnvelope(id).amount), big);
    }

    // ---------------------------------------------------------------- reverts
    function test_RevertCreateZeroRecipient() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidRecipient.selector);
        gift.createEnvelope(address(0), AMOUNT, _expiryIn(DAY), 0, "");
    }

    function test_RevertCreateSelfRecipient() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidRecipient.selector);
        gift.createEnvelope(alice, AMOUNT, _expiryIn(DAY), 0, "");
    }

    function test_RevertCreateContractRecipient() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidRecipient.selector);
        gift.createEnvelope(address(gift), AMOUNT, _expiryIn(DAY), 0, "");
    }

    function test_RevertCreateZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidAmount.selector);
        gift.createEnvelope(bob, 0, _expiryIn(DAY), 0, "");
    }

    function test_RevertCreateAmountOverUint128() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidAmount.selector);
        gift.createEnvelope(bob, uint256(type(uint128).max) + 1, _expiryIn(DAY), 0, "");
    }

    function test_RevertCreateBadTheme() public {
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidTheme.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 3, "");
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidTheme.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 255, "");
    }

    function test_RevertCreateMessage141Bytes() public {
        bytes memory m = new bytes(141);
        for (uint256 i; i < 141; ++i) m[i] = "a";
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.MessageTooLong.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 0, string(m));
    }

    function test_RevertCreateMultibyteMessageCountsBytes() public {
        // 71 x "é" (2 bytes each) = 142 bytes though only 71 characters.
        bytes memory m = new bytes(142);
        for (uint256 i; i < 71; ++i) {
            m[2 * i] = 0xC3;
            m[2 * i + 1] = 0xA9;
        }
        vm.prank(alice);
        vm.expectRevert(GiftEnvelopes.MessageTooLong.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 0, string(m));
    }

    function test_RevertCreateExpiryTooSoon() public {
        vm.startPrank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(1 hours - 1), 0, "");
        vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        gift.createEnvelope(bob, AMOUNT, uint64(block.timestamp), 0, "");
        vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        gift.createEnvelope(bob, AMOUNT, 0, 0, "");
        vm.stopPrank();
    }

    function test_RevertCreateExpiryTooFar() public {
        vm.startPrank(alice);
        vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        gift.createEnvelope(bob, AMOUNT, _expiryIn(365 days + 1), 0, "");
        vm.expectRevert(GiftEnvelopes.InvalidExpiry.selector);
        gift.createEnvelope(bob, AMOUNT, type(uint64).max, 0, "");
        vm.stopPrank();
    }

    function test_RevertCreateInsufficientAllowance() public {
        address dave = makeAddr("dave");
        usdc.mint(dave, AMOUNT);
        vm.startPrank(dave);
        usdc.approve(address(gift), AMOUNT - 1);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, address(gift), AMOUNT - 1, AMOUNT
            )
        );
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 0, "");
        vm.stopPrank();
        // all effects rolled back
        assertEq(gift.nextId(), 1);
        assertEq(gift.sentCount(dave), 0);
        assertEq(gift.receivedCount(bob), 0);
    }

    function test_RevertCreateInsufficientBalance() public {
        address dave = makeAddr("dave");
        vm.startPrank(dave);
        usdc.approve(address(gift), AMOUNT);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, dave, 0, AMOUNT)
        );
        gift.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 0, "");
        vm.stopPrank();
    }

    function test_RevertCreateFeeOnTransferToken() public {
        FeeUSDC fee = new FeeUSDC();
        GiftEnvelopes g2 = new GiftEnvelopes(address(fee));
        fee.mint(alice, AMOUNT);
        vm.startPrank(alice);
        fee.approve(address(g2), AMOUNT);
        vm.expectRevert(GiftEnvelopes.UnexpectedReceivedAmount.selector);
        g2.createEnvelope(bob, AMOUNT, _expiryIn(DAY), 0, "");
        vm.stopPrank();
        assertEq(g2.nextId(), 1);
    }

    function test_RevertGetEnvelopeNotFound() public {
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 0));
        gift.getEnvelope(0);
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 1));
        gift.getEnvelope(1);
        _create(alice, bob, 1);
        gift.getEnvelope(1);
        vm.expectRevert(abi.encodeWithSelector(GiftEnvelopes.EnvelopeNotFound.selector, 2));
        gift.getEnvelope(2);
    }
}
