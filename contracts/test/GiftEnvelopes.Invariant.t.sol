// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {GiftEnvelopes} from "../GiftEnvelopes.sol";
import {MockUSDC} from "./GiftEnvelopes.Base.t.sol";

contract GiftEnvelopesHandler is Test {
    GiftEnvelopes public gift;
    MockUSDC public usdc;
    address[3] public actors;

    uint256 public created;
    uint256 public claimed;
    uint256 public refunded;
    uint256 public ghostOpen; // sum of Open amounts, tracked independently
    uint256 public ghostTotalIn;
    uint256 public ghostTotalOut;

    constructor(GiftEnvelopes _gift, MockUSDC _usdc) {
        gift = _gift;
        usdc = _usdc;
        actors[0] = makeAddr("hAlice");
        actors[1] = makeAddr("hBob");
        actors[2] = makeAddr("hCarol");
        for (uint256 i; i < 3; ++i) {
            vm.prank(actors[i]);
            usdc.approve(address(_gift), type(uint256).max);
        }
    }

    function create(uint256 fromSeed, uint256 toSeed, uint256 amount, uint256 duration) external {
        uint256 fi = fromSeed % 3;
        address from = actors[fi];
        address to = actors[(fi + 1 + (toSeed % 2)) % 3]; // never == from
        amount = bound(amount, 1, 1_000e6);
        duration = bound(duration, 1 hours, 365 days);
        usdc.mint(from, amount);
        vm.prank(from);
        gift.createEnvelope(to, amount, uint64(block.timestamp + duration), uint8(toSeed % 3), "gift");
        created++;
        ghostOpen += amount;
        ghostTotalIn += amount;
    }

    function claim(uint256 idSeed) external {
        uint256 n = gift.nextId() - 1;
        if (n == 0) return;
        uint256 id = (idSeed % n) + 1;
        GiftEnvelopes.Envelope memory e = gift.getEnvelope(id);
        if (e.status != GiftEnvelopes.Status.Open || block.timestamp >= e.expiry) return;
        vm.prank(e.recipient);
        gift.claim(id);
        claimed++;
        ghostOpen -= e.amount;
        ghostTotalOut += e.amount;
    }

    function refund(uint256 idSeed) external {
        uint256 n = gift.nextId() - 1;
        if (n == 0) return;
        uint256 id = (idSeed % n) + 1;
        GiftEnvelopes.Envelope memory e = gift.getEnvelope(id);
        if (e.status != GiftEnvelopes.Status.Open || block.timestamp < e.expiry) return;
        vm.prank(e.sender);
        gift.refund(id);
        refunded++;
        ghostOpen -= e.amount;
        ghostTotalOut += e.amount;
    }

    function warp(uint256 dt) external {
        vm.warp(block.timestamp + bound(dt, 0, 90 days));
    }
}

contract GiftEnvelopesInvariantTest is Test {
    GiftEnvelopes internal gift;
    MockUSDC internal usdc;
    GiftEnvelopesHandler internal handler;

    function setUp() public {
        usdc = new MockUSDC();
        gift = new GiftEnvelopes(address(usdc));
        handler = new GiftEnvelopesHandler(gift, usdc);
        targetContract(address(handler));
    }

    /// Contract balance == sum of Open envelope amounts (read from the contract itself).
    function invariant_BalanceEqualsSumOfOpenAmounts() public view {
        uint256 sum;
        uint256 n = gift.nextId();
        for (uint256 id = 1; id < n; ++id) {
            GiftEnvelopes.Envelope memory e = gift.getEnvelope(id);
            if (e.status == GiftEnvelopes.Status.Open) sum += e.amount;
        }
        assertEq(usdc.balanceOf(address(gift)), sum);
    }

    /// Independent ghost accounting agrees with the on-chain balance.
    function invariant_BalanceEqualsGhostInMinusOut() public view {
        assertEq(usdc.balanceOf(address(gift)), handler.ghostTotalIn() - handler.ghostTotalOut());
        assertEq(usdc.balanceOf(address(gift)), handler.ghostOpen());
    }

    /// IDs are dense and never reused; terminal counts never exceed created.
    function invariant_IdAccounting() public view {
        assertEq(gift.nextId() - 1, handler.created());
        assertLe(handler.claimed() + handler.refunded(), handler.created());
    }

    /// Every envelope appears exactly once in its sender's and recipient's lists.
    function invariant_IndexesCoverAllEnvelopes() public view {
        uint256 sent;
        uint256 received;
        for (uint256 i; i < 3; ++i) {
            sent += gift.sentCount(handler.actors(i));
            received += gift.receivedCount(handler.actors(i));
        }
        assertEq(sent, handler.created());
        assertEq(received, handler.created());
    }
}
