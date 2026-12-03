// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title GiftEnvelopes
/// @notice Escrows USDC gifts until recipient claim or sender refund after expiry.
/// @dev Amounts use the token's base units (6 decimals for Arc USDC). No admin or fees.
/// Direct ERC-20 donations cannot be prevented and are not recoverable here.
contract GiftEnvelopes is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { None, Open, Claimed, Refunded }

    struct Envelope {
        address sender;
        address recipient;
        uint128 amount;
        uint64 expiry;
        uint8 theme;
        Status status;
        string message;
    }

    /// @notice Themes: 0 = festival/salami, 1 = birthday, 2 = reward box.
    uint8 public constant THEME_COUNT = 3;
    uint256 public constant MAX_MESSAGE_BYTES = 140;
    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 365 days;

    /// @notice Immutable escrow token, configured at construction.
    IERC20 public immutable usdc;
    /// @notice Next envelope ID; IDs begin at one and are never reused.
    uint256 public nextId = 1;

    mapping(uint256 => Envelope) private envelopes;
    mapping(address => uint256[]) private _sentIds;
    mapping(address => uint256[]) private _receivedIds;

    error ZeroTokenAddress();
    error InvalidRecipient();
    error InvalidAmount();
    error InvalidTheme();
    error MessageTooLong();
    error InvalidExpiry();
    error UnexpectedReceivedAmount();
    error EnvelopeNotFound(uint256 id);
    error EnvelopeNotOpen(uint256 id);
    error NotRecipient();
    error NotSender();
    error EnvelopeExpired();
    error EnvelopeNotExpired();

    event EnvelopeCreated(
        uint256 indexed id,
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        uint64 expiry,
        uint8 theme,
        string message
    );
    event EnvelopeClaimed(uint256 indexed id, address indexed recipient, uint256 amount);
    event EnvelopeRefunded(uint256 indexed id, address indexed sender, uint256 amount);

    /// @param usdc_ Arc USDC: 0x3600000000000000000000000000000000000000.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroTokenAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Creates a gift, pulling exactly amount from the caller.
    /// @dev Approve amount on USDC before calling. All effects roll back if funding fails.
    /// @param recipient The only address permitted to claim.
    /// @param amount USDC base units, between one and type(uint128).max inclusive.
    /// @param expiry Unix timestamp, between one hour and 365 days from now inclusive.
    /// @param theme One of the three supported theme indices.
    /// @param message Public message, at most 140 bytes (not Unicode characters).
    /// @return id The newly created envelope ID.
    function createEnvelope(
        address recipient,
        uint256 amount,
        uint64 expiry,
        uint8 theme,
        string calldata message
    ) external nonReentrant returns (uint256 id) {
        if (recipient == address(0) || recipient == msg.sender || recipient == address(this)) {
            revert InvalidRecipient();
        }
        if (amount == 0 || amount > type(uint128).max) revert InvalidAmount();
        if (theme >= THEME_COUNT) revert InvalidTheme();
        if (bytes(message).length > MAX_MESSAGE_BYTES) revert MessageTooLong();
        if (expiry < block.timestamp + MIN_DURATION || expiry > block.timestamp + MAX_DURATION) {
            revert InvalidExpiry();
        }

        id = nextId++;
        envelopes[id] = Envelope({
            sender: msg.sender,
            recipient: recipient,
            amount: uint128(amount),
            expiry: expiry,
            theme: theme,
            status: Status.Open,
            message: message
        });
        _sentIds[msg.sender].push(id);
        _receivedIds[recipient].push(id);

        uint256 balanceBefore = usdc.balanceOf(address(this));
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        uint256 balanceAfter = usdc.balanceOf(address(this));
        if (balanceAfter < balanceBefore || balanceAfter - balanceBefore != amount) {
            revert UnexpectedReceivedAmount();
        }

        emit EnvelopeCreated(id, msg.sender, recipient, amount, expiry, theme, message);
    }

    /// @notice Claims an open gift; callable only by its recipient strictly before expiry.
    function claim(uint256 id) external nonReentrant {
        Envelope storage envelope = _openEnvelope(id);
        if (msg.sender != envelope.recipient) revert NotRecipient();
        if (block.timestamp >= envelope.expiry) revert EnvelopeExpired();

        envelope.status = Status.Claimed;
        usdc.safeTransfer(envelope.recipient, envelope.amount);
        emit EnvelopeClaimed(id, envelope.recipient, envelope.amount);
    }

    /// @notice Refunds an open gift; callable only by its sender at or after expiry.
    function refund(uint256 id) external nonReentrant {
        Envelope storage envelope = _openEnvelope(id);
        if (msg.sender != envelope.sender) revert NotSender();
        if (block.timestamp < envelope.expiry) revert EnvelopeNotExpired();

        envelope.status = Status.Refunded;
        usdc.safeTransfer(envelope.sender, envelope.amount);
        emit EnvelopeRefunded(id, envelope.sender, envelope.amount);
    }

    /// @notice Returns an existing envelope, including its message and terminal status.
    function getEnvelope(uint256 id) external view returns (Envelope memory) {
        _requireExists(id);
        return envelopes[id];
    }

    /// @notice Returns the configured USDC address.
    function token() external view returns (address) {
        return address(usdc);
    }

    /// @notice Returns the number of gifts ever sent by who.
    function sentCount(address who) external view returns (uint256) {
        return _sentIds[who].length;
    }

    /// @notice Returns the number of gifts ever received by who.
    function receivedCount(address who) external view returns (uint256) {
        return _receivedIds[who].length;
    }

    /// @notice Returns a creation-ordered page of sent IDs, including closed gifts.
    /// @dev Clamps limit to the remaining length; an out-of-range offset returns empty.
    function sentIds(address who, uint256 offset, uint256 limit) external view returns (uint256[] memory) {
        return _page(_sentIds[who], offset, limit);
    }

    /// @notice Returns a creation-ordered page of received IDs, including closed gifts.
    /// @dev Clamps limit to the remaining length; an out-of-range offset returns empty.
    function receivedIds(address who, uint256 offset, uint256 limit) external view returns (uint256[] memory) {
        return _page(_receivedIds[who], offset, limit);
    }

    function _requireExists(uint256 id) private view {
        if (id == 0 || id >= nextId) revert EnvelopeNotFound(id);
    }

    function _openEnvelope(uint256 id) private view returns (Envelope storage envelope) {
        _requireExists(id);
        envelope = envelopes[id];
        if (envelope.status != Status.Open) revert EnvelopeNotOpen(id);
    }

    function _page(uint256[] storage ids, uint256 offset, uint256 limit)
        private
        view
        returns (uint256[] memory result)
    {
        uint256 length = ids.length;
        if (offset >= length) return new uint256[](0);
        uint256 count = length - offset;
        if (limit < count) count = limit;
        result = new uint256[](count);
        for (uint256 i; i < count; ++i) {
            result[i] = ids[offset + i];
        }
    }
}
